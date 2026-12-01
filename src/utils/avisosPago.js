// src/utils/avisosPago.js
// v2.261.0: todo lo que vence pronto, en un solo lado.
//
// Los vencimientos estaban repartidos: los servicios en su lista, los cargos de
// "A pagar" adentro de cada servicio, el vencimiento de cada tarjeta en la
// pestaña Tarjeta y las cuotas de préstamos en Deudas. Para saber qué se te
// viene había que entrar a cuatro lugares y acordarte de los cuatro.
//
// Acá se juntan todos en una sola lista ordenada por urgencia. Cada aviso trae
// lo mismo —qué es, cuánto, cuándo vence y a cuántos días— sin importar de
// dónde salió, así se pueden mezclar y ordenar juntos.
//
// Las funciones caras se INYECTAN (el estimado de un servicio, el progreso de
// una deuda, las fechas del resumen de una tarjeta), igual que en proyeccion.js:
// este archivo es aritmética de fechas y no depende de nada.

import { debitoDelResumen, hayQueAvisar, textoDebito } from './pagoMinimo' // v2.504.0

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Hoy en YYYY-MM-DD, hora LOCAL (con toISOString a la tarde ya es mañana). */
export const hoyISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Días desde hoy hasta una fecha ISO. Negativo = ya venció. */
export function diasHasta(iso, hoy = new Date()) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return null
  const f = new Date(y, m - 1, d)
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  return Math.round((f - h) / 86400000)
}

/**
 * Los tramos de urgencia. El orden importa: es el orden en que se muestran.
 * `hasta` es el máximo de días para caer en ese tramo.
 */
export const TRAMOS = [
  { id: 'vencido', hasta: -1,       titulo: '🔴 Vencido',        nota: 'Se te pasó la fecha' },
  { id: 'hoy',     hasta: 0,        titulo: '🟠 Vence hoy',      nota: 'Último día' },
  // v2.749.0: mañana va aparte — es lo que se paga HOY para no llegar tarde
  { id: 'manana',  hasta: 1,        titulo: '🟠 Vence mañana',   nota: 'Pagalo hoy si podés' },
  { id: 'pronto',  hasta: 3,        titulo: '🟡 En 2 o 3 días',  nota: 'Preparate' },
  { id: 'semana',  hasta: 7,        titulo: '🔵 Esta semana',    nota: '' },
  { id: 'mes',     hasta: 31,       titulo: '⚪ Más adelante',   nota: '' },
]

const tramoDe = (dias) =>
  dias === null ? null : (TRAMOS.find(t => dias <= t.hasta) || TRAMOS[TRAMOS.length - 1]).id

/** "Vencido hace 3 días" / "Vence hoy" / "En 5 días" */
export function labelDias(dias) {
  if (dias === null) return ''
  if (dias < -1) return `Vencido hace ${Math.abs(dias)} días`
  if (dias === -1) return 'Venció ayer'
  if (dias === 0) return 'Vence hoy'
  if (dias === 1) return 'Vence mañana'
  return `En ${dias} días`
}

const aviso = (o) => ({ ...o, dias: o.dias, tramo: tramoDe(o.dias), label: labelDias(o.dias) })

// ── De dónde salen los avisos ──────────────────────────────────────────────

/**
 * Cargos de "A pagar" de los servicios: son los que YA sabés cuánto son porque
 * te llegó la boleta. Van primero porque son los más concretos.
 */
export function avisosDePendientes(servicios = [], importeDe, hoy = new Date()) {
  const out = []
  ;(Array.isArray(servicios) ? servicios : []).forEach(sv => {
    if (!sv || sv.activo === false) return
    ;(Array.isArray(sv.pendientes) ? sv.pendientes : []).forEach(p => {
      if (!p || num(p.monto) <= 0) return
      const vig = importeDe(p)
      const vence = vig.vence || p.vence
      const dias = diasHasta(vence, hoy)
      if (dias === null) return
      out.push(aviso({
        clave: `pend_${sv.id}_${p.id}`,
        tipo: 'pendiente',
        icono: sv.icono || '📅',
        titulo: p.concepto || sv.nombre,
        sub: sv.nombre,
        monto: r2(vig.monto),
        moneda: p.moneda || sv.moneda || 'ARS',
        vence, dias,
        conRecargo: !!vig.conRecargo,
        servicio: sv,
        pendiente: p,
      }))
    })
  })
  return out
}

/**
 * Servicios que vencen y todavía no pagaste este mes. El monto es estimado
 * (el promedio de lo que venís pagando), y se marca como tal.
 */
export function avisosDeServicios(servicios = [], {
  montoDe, yaPagado, hoy = new Date(), dias: horizonte = 31,
}) {
  const out = []
  ;(Array.isArray(servicios) ? servicios : []).forEach(sv => {
    if (!sv || sv.activo === false) return
    if (!sv.diaVencimiento || sv.sinVencimiento === true) return
    // Si ya tiene un cargo cargado en "A pagar", ese manda: no se duplica
    if (Array.isArray(sv.pendientes) && sv.pendientes.some(p => num(p?.monto) > 0)) return
    if (yaPagado(sv)) return

    // El próximo vencimiento: este mes si todavía no pasó, si no el siguiente
    const dOrig = Number(sv.diaVencimiento)
    let f = new Date(hoy.getFullYear(), hoy.getMonth(), dOrig)
    if (diasHasta(hoyISO(f), hoy) < 0) f = new Date(hoy.getFullYear(), hoy.getMonth() + 1, dOrig)
    const vence = hoyISO(f)
    const dias = diasHasta(vence, hoy)
    if (dias === null || dias > horizonte) return

    const est = montoDe(sv)
    out.push(aviso({
      clave: `serv_${sv.id}`,
      tipo: 'servicio',
      icono: sv.icono || '📅',
      titulo: sv.nombre,
      sub: sv.periodicidad || 'mensual',
      monto: r2(num(est?.monto)),
      moneda: est?.moneda || sv.moneda || 'ARS',
      estimado: true,
      vence, dias,
      servicio: sv,
    }))
  })
  return out
}

/** Resúmenes de tarjeta que vencen y todavía no están saldados. */
export function avisosDeTarjetas(tarjetas = [], {
  fechasDe, pendienteDe, hoy = new Date(), dias: horizonte = 31,
}) {
  const out = []
  ;(Array.isArray(tarjetas) ? tarjetas : []).forEach(t => {
    if (!t) return
    const debe = r2(num(pendienteDe(t)))
    if (debe <= 0) return
    const f = fechasDe(t)
    const vence = f?.vence
    const dias = diasHasta(vence, hoy)
    if (dias === null || dias > horizonte) return
    out.push(aviso({
      clave: `tarj_${t.id}`,
      tipo: 'tarjeta',
      icono: t.icono || '💳',
      titulo: `Resumen ${t.nombre}`,
      sub: t.banco || 'Tarjeta de crédito',
      monto: debe,
      moneda: t.moneda || 'ARS',
      vence, dias,
      tarjeta: t,
    }))
  })
  return out
}

/**
 * v2.504.0: EL DÉBITO DEL MÍNIMO, ANTES DE QUE PASE.
 *
 * Es un aviso distinto al del resumen y por eso va aparte. El del resumen dice
 * "vence tal día y debés tanto"; éste dice "tal día te SACAN esta plata de la
 * cuenta, tengas o no". Con débito automático adherido es lo que de verdad
 * ordena la semana: si ese día no está el mínimo, el banco lo debita igual y
 * puede dejar la cuenta en descubierto.
 *
 * No avisa si ya cubriste el mínimo —pagar antes es justamente lo que uno
 * quiere hacer— ni cuando el débito ya pasó hace días: ahí lo que queda es el
 * saldo, y eso ya tiene su propio aviso.
 *
 * @param o.datosDe(t)   lo guardado en la tarjeta para el mes de ese resumen
 * @param o.pagadoDe(t)  cuánto se pagó ya de ese resumen
 * @param o.totalDe(t)   el total de ese resumen
 */
export function avisosDeDebitoMinimo(tarjetas = [], {
  datosDe, pagadoDe, totalDe, hoy = '', dias: horizonte = 10,
} = {}) {
  const out = []
  ;(Array.isArray(tarjetas) ? tarjetas : []).forEach(t => {
    if (!t) return
    const d = debitoDelResumen({
      datos: datosDe?.(t), total: totalDe?.(t) || 0, pagado: pagadoDe?.(t) || 0, hoy,
    })
    if (!hayQueAvisar(d, { horizonte })) return
    out.push(aviso({
      clave: `debito_${t.id}`,
      tipo: 'debito',
      icono: '🏧',
      titulo: `Débito del mínimo · ${t.nombre}`,
      sub: textoDebito(d),
      // Lo que hay que tener en la cuenta ESE día, no el resumen entero
      monto: d.faltaMinimo,
      moneda: t.moneda || 'ARS',
      vence: d.fecha, dias: d.dias,
      tarjeta: t,
    }))
  })
  return out
}

/** Cuotas de préstamos y boletas de deuda que todavía no pagaste. */
export function avisosDeDeudas(deudas = [], progresoDe, { hoy = new Date(), dias: horizonte = 31 } = {}) {
  const out = []
  ;(Array.isArray(deudas) ? deudas : []).forEach(d => {
    if (!d) return
    const prog = progresoDe(d) || {}
    ;(prog.plan || []).forEach(c => {
      if (c.pagada) return
      const dias = diasHasta(c.fecha, hoy)
      if (dias === null || dias > horizonte) return
      out.push(aviso({
        clave: `deuda_${d.id}_${c.nro}`,
        tipo: 'deuda',
        icono: d.icono || '🏦',
        titulo: d.nombre || 'Préstamo',
        sub: c.esAnticipo ? 'Anticipo' : `Cuota ${c.nro}`,
        monto: r2(num(c.monto)),
        moneda: 'ARS',
        vence: c.fecha, dias,
        deuda: d,
      }))
    })
    ;(prog.boletas || []).forEach(b => {
      if (b.pagada) return
      const dias = diasHasta(b.fechaVenc, hoy)
      if (dias === null || dias > horizonte) return
      out.push(aviso({
        clave: `boleta_${d.id}_${b.id}`,
        tipo: 'deuda',
        icono: d.icono || '🧾',
        titulo: b.concepto || d.nombre || 'Boleta',
        sub: 'Boleta vencida',
        monto: r2(num(b.montoReal ?? b.estimado)),
        moneda: 'ARS',
        vence: b.fechaVenc, dias,
        deuda: d,
      }))
    })
  })
  return out
}

// ── Todo junto ─────────────────────────────────────────────────────────────

/**
 * ─── v2.415.0: LA MISMA DEUDA, UNA SOLA VEZ ───
 *
 * Una cuota de un plan atado a un servicio llegaba DOS veces a esta lista:
 *
 *   Cuota N° 3 · Boleta vencida · 13/03 · $10.306,19   ← de la deuda
 *   PATENTE - Marzo 2026 · Boleta cargada · 13/03 · $10.160,71  ← de "A pagar"
 *
 * Es la misma plata: mandaste la cuota a la cola del servicio y ahora las dos
 * fuentes la reportan. El total de "lo que se viene" contaba doble.
 *
 * Gana el renglón de "A pagar", por dos razones: es el que vos pusiste ahí para
 * pagarlo, y es el que tiene el botón que lo paga. Pero se le pega el dato que
 * traía el otro —de qué plan y qué cuota es— para no perderlo.
 *
 * Cómo se reconoce que son el mismo:
 *   1. Por la marca: el pendiente guarda `deuda_id` desde la v2.324.0.
 *   2. Sin marca, por SERVICIO + FECHA: si la deuda está atada a un servicio y
 *      ese servicio tiene un renglón que vence el mismo día, es lo mismo. No se
 *      compara el importe a propósito: el de la deuda viene con la mora al día
 *      y el de la cola con lo que decía la boleta, y por eso justamente no
 *      coinciden.
 */
function sinRepetidos(avisos = []) {
  const pendientes = avisos.filter(a => a.tipo === 'pendiente')
  if (pendientes.length === 0) return avisos

  // Índices para no recorrer la lista entera por cada aviso de deuda
  const porDeuda = new Set()
  const porServicioFecha = new Map()
  pendientes.forEach(p => {
    const did = p.pendiente?.deuda_id
    if (did) porDeuda.add(String(did))
    const sid = p.servicio?.id
    if (sid && p.vence) porServicioFecha.set(`${sid}|${p.vence}`, p)
  })

  return avisos.filter(a => {
    if (a.tipo !== 'deuda' || !a.deuda) return true
    const did = String(a.deuda.id || '')
    const sid = a.deuda.servicioImputar || null
    // El gemelo, si existe
    const gemelo = (sid && a.vence) ? porServicioFecha.get(`${sid}|${a.vence}`) : null
    if (!gemelo && !(porDeuda.has(did) && sid)) return true
    const p = gemelo || pendientes.find(x => String(x.pendiente?.deuda_id || '') === did)
    if (!p) return true
    // Se anota de dónde venía, así el renglón que queda no pierde el contexto
    p.deuda = p.deuda || a.deuda
    p.deDeuda = a.sub || null
    return false
  })
}

/**
 * Junta todos los avisos, los ordena por fecha y los agrupa por urgencia.
 *
 * Devuelve también los totales que importan: cuánto hay vencido, cuánto vence
 * esta semana y cuánto en total. Solo se suman los que están en pesos —
 * mezclar monedas daría un número sin sentido.
 */
export function armarAvisos(listas = [], { hoy = new Date(), moneda = 'ARS' } = {}) {
  const todos = sinRepetidos(listas.flat().filter(Boolean))
    .sort((a, b) => (a.dias - b.dias) || (b.monto - a.monto))

  const grupos = TRAMOS.map(t => ({
    ...t,
    avisos: todos.filter(a => a.tramo === t.id),
  })).filter(g => g.avisos.length > 0)

  const sumar = (arr) => r2(arr
    .filter(a => (a.moneda || 'ARS') === moneda)
    .reduce((s, a) => s + num(a.monto), 0))

  const vencidos = todos.filter(a => a.dias < 0)
  const estaSemana = todos.filter(a => a.dias >= 0 && a.dias <= 7)

  return {
    todos, grupos,
    hay: todos.length > 0,
    cantidad: todos.length,
    vencidos, estaSemana,
    totalVencido: sumar(vencidos),
    totalSemana: sumar(estaSemana),
    total: sumar(todos),
    // Para el badge de la pestaña: lo que de verdad te tiene que interrumpir
    urgentes: vencidos.length + todos.filter(a => a.dias === 0).length,
  }
}
