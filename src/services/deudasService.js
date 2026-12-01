// src/services/deudasService.js
// v2.154.0: deudas del hogar — préstamos bancarios y deudas con entidades.
// v2.155.0: cada deuda tiene un PLAN DE CUOTAS con el detalle real. En los
// préstamos con tasa variable (Naranja X, bancos con UVA) cada cuota tiene su
// propio monto y su fecha, así que no alcanza con "12 cuotas de X".
//
// El estado de cada cuota sale de dos lugares:
//   1. Un pago registrado en la app (comprobante con `deuda_id` + `deuda_cuota`)
//   2. La marca manual `pagadaManual`, para las cuotas que ya pagaste antes de
//      usar la app y no tienen movimiento
// Así el avance nunca queda desincronizado de los movimientos reales.

import {
  collection, addDoc, updateDoc, deleteDoc,
  doc, getDocs, query, where, serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase'
import { auditarEdicion, auditarBorrado } from './bitacoraService' // v2.334.0
import { hoyISO } from '../utils/fechas' // v2.440.0
import { limpiar } from './escribir' // v2.441.0

const COLLECTION = 'deudas'

export const TIPOS_DEUDA = [
  { value: 'prestamo', label: '🏦 Préstamo en cuotas', icono: '🏦' },
  // v2.157.0: boleta vencida (patente, CISI, cochera): un solo importe que crece
  // con el tiempo, no un plan de cuotas
  { value: 'boleta',   label: '🧾 Boleta vencida',     icono: '🧾' },
  { value: 'entidad',  label: '🏢 Entidad / comercio', icono: '🏢' },
]

/** ¿Es una boleta vencida (un importe único con intereses) y no un plan de cuotas? */
export const esBoleta = (d) => d?.tipo === 'boleta'

const hoyIso = () => hoyISO()

const aDate = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return null
  const dt = new Date(y, m - 1, d)
  return isNaN(dt.getTime()) ? null : dt
}

/** Meses transcurridos entre dos fechas (con decimales). */
export function mesesEntre(isoDesde, isoHasta) {
  const a = aDate(isoDesde), b = aDate(isoHasta)
  if (!a || !b) return 0
  return (b - a) / (1000 * 60 * 60 * 24) / 30.4375
}

export const nuevaBoletaId = () =>
  `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`

/** Limpia las boletas para guardarlas. */
const boletasLimpias = (arr) => (Array.isArray(arr) ? arr : []).map(b => ({
  id:               b.id || nuevaBoletaId(),
  concepto:         (b.concepto || '').trim(),
  montoOriginal:    Number(b.montoOriginal) || 0,
  fechaVenc:        b.fechaVenc || '',
  montoActual:      Number(b.montoActual) || 0,
  fechaMontoActual: b.fechaMontoActual || '',
  pagadaManual:     !!b.pagadaManual,
}))

/**
 * v2.158.0: una deuda de tipo boleta AGRUPA varias boletas del mismo concepto
 * (todas las patentes del auto, todas las del CISI...). Cada una tiene su
 * vencimiento y su interés propio, y se pagan por separado.
 *
 * Compatibilidad: las deudas creadas en v2.157.0 guardaban UNA sola boleta en
 * los campos del nivel de arriba; se leen como una boleta del grupo.
 */
export function boletasDeDeuda(deuda) {
  if (Array.isArray(deuda?.boletas) && deuda.boletas.length > 0) {
    return deuda.boletas.map(b => ({ ...b }))
      .sort((a, b) => (a.fechaVenc || '').localeCompare(b.fechaVenc || ''))
  }
  // Legado v2.157.0: boleta única en el nivel de arriba
  if (Number(deuda?.montoOriginal) > 0 || deuda?.fechaVencOriginal) {
    return [{
      id: 'legado',
      concepto: '',
      montoOriginal:    Number(deuda.montoOriginal) || 0,
      fechaVenc:        deuda.fechaVencOriginal || '',
      montoActual:      Number(deuda.montoActual) || 0,
      fechaMontoActual: deuda.fechaMontoActual || '',
      pagadaManual:     false,
    }]
  }
  return []
}

/**
 * v2.157.0: deduce el interés de una boleta vencida a partir de dos datos que
 * el usuario sí tiene: el importe original con su vencimiento, y el importe que
 * la web del organismo le muestra HOY.
 *
 * Se usa interés SIMPLE sobre el importe original, que es como cobran el
 * resarcitorio/punitorio Rentas y ARCA: el recargo no se capitaliza, y devenga
 * por día (por eso el aumento por mes calendario varía unos pesos).
 *
 *   interés total = actual − original
 *   tasa mensual  = (interés / original) / meses transcurridos
 */
export function interesBoleta(b) {
  const orig = Number(b?.montoOriginal) || 0
  const act  = Number(b?.montoActual)   || 0
  // Acepta tanto una boleta del grupo (fechaVenc) como el formato legado
  const fv   = b?.fechaVenc || b?.fechaVencOriginal
  if (!(orig > 0) || !fv) return null
  const fRef = b?.fechaMontoActual || hoyIso()
  const mesesRef = Math.max(mesesEntre(fv, fRef), 0)
  const interes = act > orig ? act - orig : 0
  const tasaMensual = (mesesRef > 0.03 && interes > 0) ? (interes / orig) / mesesRef : 0
  return {
    orig, act, mesesRef, interes, tasaMensual,
    porMes: orig * tasaMensual,
    porDia: orig * tasaMensual / 30.4375,
    // Sin importe actual mayor al original no se puede deducir nada
    estimable: tasaMensual > 0,
  }
}

/** Importe de una boleta a una fecha dada, proyectando el mismo interés. */
export function montoBoletaAl(b, iso) {
  const i = interesBoleta(b)
  const act = Number(b?.montoActual) || Number(b?.montoOriginal) || 0
  if (!i || !i.estimable) return act
  const fv = b?.fechaVenc || b?.fechaVencOriginal
  const meses = Math.max(mesesEntre(fv, iso), 0)
  return i.orig * (1 + i.tasaMensual * meses)
}

/**
 * Proyección de lo que van a salir las boletas impagas en los próximos meses.
 * Acepta una boleta sola o un array (para ver el total del grupo).
 */
export function proyeccionBoleta(boletaOArray, meses = 4) {
  const lista = Array.isArray(boletaOArray) ? boletaOArray : [boletaOArray]
  const hoy = new Date()
  const out = []
  for (let k = 0; k < meses; k++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + k, hoy.getDate())
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    out.push({
      iso,
      monto: lista.reduce((s, b) => s + montoBoletaAl(b, iso), 0),
      esHoy: k === 0,
      mesesAdelante: k,
    })
  }
  return out
}

export const ICONOS_DEUDA = [
  '🏦', '🏢', '💰', '🏠', '🚗', '📄', '⚖️', '🧾',
  '💳', '🛠️', '🎓', '🏥', '📱', '🛒', '⛽', '💼',
]

/**
 * v2.559.0: el orden de la lista, exportado para que la escucha lo aplique.
 *
 * ⚠️ Sin un orden fijo, cada snapshot puede traer los documentos en otro orden
 * y la lista se reacomoda sola delante del usuario. Es la misma razón por la
 * que existen `ordenComprobantes` y compañía.
 */
export const ordenDeudas = (a, b) =>
  String(a?.nombre || '').localeCompare(String(b?.nombre || ''))

/**
 * ⚠️ v2.559.0: lee la colección ENTERA del servidor y la cobra entera —
 * `getDocs` no usa la caché del disco—. Las pantallas piden las deudas a
 * `useDeudas()` (DeudasContext), que las escucha una sola vez para toda la app.
 * Esto queda para los usos sueltos fuera de React.
 */
export async function obtenerDeudas(hogarId) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}

/**
 * Limpia el plan para guardarlo (sin campos calculados).
 * v2.206.0: se conservan `concepto`, `esAnticipo` y `medio`. En un plan de
 * refinanciación la primera fila es el ANTICIPO, que no es una cuota más: se
 * paga al firmar y muchas veces con otro medio (efectivo) que el resto. Sin
 * estos campos la fila se guardaba como "cuota 1" y perdía su identidad.
 */
const planLimpio = (plan) => (Array.isArray(plan) ? plan : []).map((c, i) => ({
  nro:          Number(c.nro) || i + 1,
  fecha:        c.fecha || '',
  monto:        Number(c.monto) || 0,
  pagadaManual: !!c.pagadaManual,
  concepto:     (c.concepto || '').trim(),
  esAnticipo:   c.esAnticipo === true,
  pctAnticipo:  Number(c.pctAnticipo) || 0,   // v2.323.0
  esHonorarios: c.esHonorarios === true,      // v2.325.0: gastos del estudio
  medio:        c.medio || '',
}))

export async function crearDeuda(datos, hogarId, user) {
  const ref = await addDoc(collection(db, COLLECTION), limpiar({
    hogarId,
    creadoPor:          user.uid,
    nombre:             datos.nombre?.trim() || '',
    tipo:               datos.tipo || 'prestamo',
    acreedor:           datos.acreedor?.trim() || '',
    icono:              datos.icono || '🏦',
    color:              datos.color || '#e11d48',
    // Capital que te dieron. Informativo: el total a pagar sale del plan
    // (capital + intereses), y casi nunca coincide con esto.
    montoSolicitado:    Number(datos.montoSolicitado) || 0,
    fechaOtorgado:      datos.fechaOtorgado || '',
    cuotas:             Number(datos.cuotas) || 1,
    montoCuota:         Number(datos.montoCuota) || 0,
    // v2.206.0: datos del plan de refinanciación (anticipo + saldo en cuotas).
    // Son informativos: lo que se cobra sale siempre del `plan`.
    anticipo:           Number(datos.anticipo) || 0,
    interesPct:         Number(datos.interesPct) || 0,
    diaVencimiento:     Number(datos.diaVencimiento) || null,
    primeraCuotaMes:    datos.primeraCuotaMes || '',
    plan:               planLimpio(datos.plan),
    // v2.158.0: las boletas del grupo (cada una con su vencimiento e interés)
    boletas:            boletasLimpias(datos.boletas),
    // Servicio al que se imputa el pago (patente, cochera, CISI...)
    servicioImputar:    datos.servicioImputar || null,
    moneda:             datos.moneda || 'ARS',
    categoria:          datos.categoria || 'otro',
    cuentaPagoSugerida: datos.cuentaPagoSugerida || null,
    activa:             datos.activa !== false,
    notas:              datos.notas || '',
    creadoEn:           serverTimestamp(),
    actualizadoEn:      serverTimestamp(),
  }))
  return ref.id
}

export async function actualizarDeuda(id, datos) {
  const limpios = { ...datos }
  if ('plan' in limpios)    limpios.plan    = planLimpio(limpios.plan)
  if ('boletas' in limpios) limpios.boletas = boletasLimpias(limpios.boletas)
  return auditarEdicion(COLLECTION, id, limpios,   // v2.334.0
    () => updateDoc(doc(db, COLLECTION, id), { ...limpios, actualizadoEn: serverTimestamp() }),
    (antes) => antes?.nombre || antes?.entidad || 'deuda')
}

export async function eliminarDeuda(id) {
  return auditarBorrado(COLLECTION, id,     // v2.334.0
    () => deleteDoc(doc(db, COLLECTION, id)),
    (antes) => antes?.nombre || antes?.entidad || 'deuda')
}

const isoDe = (y, m0, dia) => {
  // Si el día no existe en ese mes (31 en febrero) se usa el último
  const ultimo = new Date(y, m0 + 1, 0).getDate()
  const d = new Date(y, m0, Math.min(dia, ultimo))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * Arma un plan parejo a partir de los datos base (N cuotas del mismo monto,
 * una por mes). Es el punto de partida: después se ajusta cuota por cuota.
 */
export function generarPlan({ cuotas, montoCuota, primeraCuotaMes, diaVencimiento }) {
  const n = Math.max(Number(cuotas) || 0, 0)
  const monto = Number(montoCuota) || 0
  const dia = Number(diaVencimiento)
  const base = String(primeraCuotaMes || '')
  const [y, m] = base.length === 7 ? base.split('-').map(Number) : [null, null]
  const puedeFechar = !!y && !!m && dia >= 1 && dia <= 31
  const out = []
  for (let k = 1; k <= n; k++) {
    out.push({
      nro: k,
      fecha: puedeFechar ? isoDe(y, m - 1 + (k - 1), dia) : '',
      monto,
      pagadaManual: false,
    })
  }
  return out
}

/**
 * Plan efectivo de la deuda. Si no tiene uno guardado (deudas viejas) se genera
 * al vuelo, respetando el `cuotasPagadasPrevias` del modelo anterior.
 */
export function planDeDeuda(deuda) {
  if (Array.isArray(deuda?.plan) && deuda.plan.length > 0) {
    return [...deuda.plan].sort((a, b) => (Number(a.nro) || 0) - (Number(b.nro) || 0))
  }
  const previas = Number(deuda?.cuotasPagadasPrevias) || 0
  return generarPlan(deuda || {}).map(c => c.nro <= previas ? { ...c, pagadaManual: true } : c)
}

/** Estado de una cuota ya resuelta: 'pagada' | 'vencida' | 'pendiente'. */
function estadoCuota(cuota) {
  if (cuota.pagada) return 'pagada'
  if (!cuota.fecha) return 'pendiente'
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const [y, m, d] = cuota.fecha.split('-').map(Number)
  if (!y || !m || !d) return 'pendiente'
  return new Date(y, m - 1, d) < hoy ? 'vencida' : 'pendiente'
}

/**
 * Avance de la deuda: resuelve el estado de cada cuota del plan y los totales.
 * Los porcentajes se calculan como pagado / (pagado + falta), igual que lo
 * muestran las apps de los bancos.
 */
export function progresoDeuda(deuda, comprobantes = []) {
  const pagos = comprobantes
    .filter(c => c.deuda_id === deuda.id)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))

  // v2.158.0: una deuda de boletas agrupa varias, cada una con su propio
  // vencimiento e interés. Cada boleta se paga por separado.
  if (esBoleta(deuda)) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
    const hIso = hoyIso()
    // Los pagos se atan a la boleta por su id
    const porBoleta = new Map()
    pagos.forEach(p => {
      const k = p.deuda_boleta
      if (k && !porBoleta.has(k)) porBoleta.set(k, p)
    })
    const sueltos = pagos.filter(p => !p.deuda_boleta)

    const boletas = boletasDeDeuda(deuda).map(b => {
      const pago = porBoleta.get(b.id) || null
      const pagada = !!pago || !!b.pagadaManual
      const estimado = montoBoletaAl(b, hIso)
      const venc = aDate(b.fechaVenc)
      return {
        ...b,
        pago,
        pagada,
        interes: interesBoleta(b),
        estimado,
        montoReal: pago ? (Number(pago.monto) || 0) : estimado,
        estado: pagada ? 'pagada' : (venc && venc < hoy ? 'vencida' : 'pendiente'),
      }
    })

    const pagadas = boletas.filter(b => b.pagada)
    const impagas = boletas.filter(b => !b.pagada)
    const pagado = pagadas.reduce((s, b) => s + b.montoReal, 0)
                   + sueltos.reduce((s, p) => s + (Number(p.monto) || 0), 0)
    const restante = impagas.reduce((s, b) => s + b.estimado, 0)
    const base = pagado + restante
    // Interés que suma por mes el conjunto de las impagas
    const porMes = impagas.reduce((s, b) => s + (b.interes?.porMes || 0), 0)
    const porDia = impagas.reduce((s, b) => s + (b.interes?.porDia || 0), 0)

    return {
      esBoleta: true,
      plan: [], boletas, pagos, pagosSueltos: sueltos,
      cuotasPagadas: pagadas.length,
      cuotasRestantes: impagas.length,
      cuotasTotal: boletas.length,
      estimado: restante,
      pagado,
      restante,
      total: base,
      pct: base > 0 ? Math.min(Math.round((pagado / base) * 100), 100) : 0,
      saldada: boletas.length > 0 && impagas.length === 0,
      proxima: impagas[0] || null,
      vencidas: impagas.filter(b => b.estado === 'vencida').length,
      interes: { porMes, porDia, estimable: porMes > 0 },
      ultimoPago: pagos[0] || null,
    }
  }

  // Pagos con nº de cuota → resuelven esa cuota puntual
  const porCuota = new Map()
  pagos.forEach(p => {
    const n = Number(p.deuda_cuota)
    if (n && !porCuota.has(n)) porCuota.set(n, p)
  })
  // Pagos sin nº de cuota (cargados a mano sin elegirla): suman al pagado
  const sueltos = pagos.filter(p => !Number(p.deuda_cuota))

  const plan = planDeDeuda(deuda).map(c => {
    const pago = porCuota.get(Number(c.nro)) || null
    const pagada = !!pago || !!c.pagadaManual
    const cuota = {
      ...c,
      pago,
      pagada,
      // Si hay pago real se usa ese monto (puede traer intereses por mora)
      montoReal: pago ? (Number(pago.monto) || 0) : (Number(c.monto) || 0),
    }
    return { ...cuota, estado: estadoCuota(cuota) }
  })

  const pagadas = plan.filter(c => c.pagada)
  const impagas = plan.filter(c => !c.pagada)
  const pagado = pagadas.reduce((s, c) => s + c.montoReal, 0)
                 + sueltos.reduce((s, p) => s + (Number(p.monto) || 0), 0)
  const restante = impagas.reduce((s, c) => s + (Number(c.monto) || 0), 0)
  const base = pagado + restante

  return {
    plan,
    pagos,
    pagosSueltos: sueltos,
    cuotasPagadas: pagadas.length,
    cuotasRestantes: impagas.length,
    cuotasTotal: plan.length,
    pagado,
    restante,
    total: base,
    pct: base > 0 ? Math.min(Math.round((pagado / base) * 100), 100) : 0,
    saldada: plan.length > 0 && impagas.length === 0,
    proxima: impagas[0] || null,
    vencidas: impagas.filter(c => c.estado === 'vencida').length,
    ultimoPago: pagos[0] || null,
  }
}

/** Total del plan (capital + intereses). */
export const totalDeuda = (d) => planDeDeuda(d).reduce((s, c) => s + (Number(c.monto) || 0), 0)

/** Fecha (Date) de la próxima cuota impaga, o null. */
export function proximoVencimientoDeuda(deuda, progreso) {
  const f = progreso?.proxima?.fecha
  if (!f) return null
  const [y, m, d] = String(f).split('-').map(Number)
  if (!y || !m || !d) return null
  const dt = new Date(y, m - 1, d)
  return isNaN(dt.getTime()) ? null : dt
}
