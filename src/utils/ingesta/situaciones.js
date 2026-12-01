// src/utils/ingesta/situaciones.js
// v2.801.0: LO QUE VALE LA PENA DECIR ANTES DE CONFIRMAR (fase 2 de la ingesta).
//
// Sobre el movimiento YA resuelto (`resolverComprobante`), sin leer nada de
// nuevo ni clasificar por su cuenta:
//
//   conciliacionDe()     ¿es un duplicado, o el comprobante de algo ya cargado?
//   camposAlVincular()   qué se le suma al movimiento existente al vincular
//   servicioSugerido()   se repite con ritmo y no es un servicio → ¿crearlo?
//   servicioQueCorresponde() ya hay un servicio con ese nombre → ¿vincularlo? (v2.803.0)
//   situacionesDe()      cuotas / financiación / refinanciación / recarga
//
// ⚠️ TODO ESTO SUGIERE. Nada crea, vincula ni cambia un movimiento: la pantalla
// muestra y la persona decide. Y cada número sale de lo que está escrito en el
// comprobante o de los movimientos guardados — lo que no está, no se inventa.
import { recordarDelComercio, claveComercio, pideRecurrencia } from '../recurrencia'
import { cuotasDelGasto, mesLabel } from '../tarjetas'
import { fuenteParaGuardar } from './fuente'
import { sinAcentos } from '../textoPlano' // v2.832.0
import { nombreDeContraparte } from '../nombreMovimiento' // v2.832.0

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

// ── 1. CONCILIACIÓN ────────────────────────────────────────────────────────

/** ¿El movimiento existente ya tiene su comprobante? Entonces lo nuevo sería otra copia. */
const tieneComprobante = (c) => !!(c?.fuente?.archivoHash || c?.numero_operacion || c?.numero_transaccion
  || c?.coelsa_id || c?.nombreArchivo)

/**
 * Lo que dijo `buscarDuplicado`, leído en dos casos:
 *   · 'duplicado'    ya está ESTE comprobante (misma huella, mismo n° de
 *                    operación) o uno parecido que ya tiene el suyo
 *   · 'coincidencia' hay un movimiento parecido cargado SIN comprobante (a mano,
 *                    desde el resumen): lo más probable es que sea ese → VINCULAR
 */
export function conciliacionDe(duplicado) {
  if (!duplicado?.comprobante) return null
  if (duplicado.mismoArchivo || duplicado.fuerza === 'fuerte' || tieneComprobante(duplicado.comprobante)) {
    return { tipo: 'duplicado', ...duplicado }
  }
  return { tipo: 'coincidencia', ...duplicado }
}

// Datos del comprobante que se COMPLETAN en el existente si los tiene vacíos.
const COMPLETABLES = ['numero_operacion', 'numero_transaccion', 'coelsa_id', 'codigo_autorizacion', 'referencia', 'hora']

/**
 * Lo que se escribe en el movimiento existente al vincular. ⚠️ Solo llena
 * huecos: el importe, la fecha, la cuenta, la categoría y la finalidad son los
 * que la persona ya cargó y NO se tocan.
 */
export function camposAlVincular(existente, datos, fuente, { confirmedBy = null, ahora = new Date(), nombreArchivo = null } = {}) {
  const out = {}
  COMPLETABLES.forEach(k => {
    const v = datos?.[k]
    if (v && !existente?.[k]) out[k] = v
  })
  if (nombreArchivo && !existente?.nombreArchivo) out.nombreArchivo = nombreArchivo
  const f = fuenteParaGuardar(fuente, { confirmedBy, ahora })
  if (f && !existente?.fuente) out.fuente = { ...f, vinculado: true }
  return out
}

// ── 2. RECURRENTE / SERVICIO ───────────────────────────────────────────────

// El ritmo medido → la periodicidad de un servicio. Fuera de estas ventanas no
// se propone servicio: un gasto cada 45 días no es "mensual" ni "bimestral".
const RITMOS = [
  { id: 'mensual', label: 'cada mes', desde: 25, hasta: 37 },
  { id: 'bimestral', label: 'cada dos meses', desde: 54, hasta: 70 },
  { id: 'trimestral', label: 'cada tres meses', desde: 82, hasta: 100 },
  { id: 'anual', label: 'cada año', desde: 330, hasta: 400 },
]

const nombreDe = nombreDeContraparte // v2.832.0: la regla común
/** El valor que más se repite de una lista (o null). */
const masUsadaDe = (lista = []) => {
  const cuenta = {}
  lista.filter(Boolean).forEach(v => { cuenta[v] = (cuenta[v] || 0) + 1 })
  return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] || null
}

/**
 * v2.803.0: 🔗 "Este movimiento parece corresponder al servicio EDET".
 *
 * Dos pistas, en este orden: los pagos anteriores del MISMO comercio ya
 * estaban atados a un servicio, o el nombre del servicio aparece entero en el
 * del comercio ("EDET" en "EDET SA"). Con dos servicios posibles no se elige:
 * adivinar el vínculo es peor que no proponerlo. Si ya tiene `servicio_id`, no
 * se ofrece otro vínculo.
 * @returns {{ servicio: { id, nombre }, motivo } | null}
 */
export function servicioQueCorresponde(datos, { servicios = [], comprobantes = [] } = {}) {
  if (!datos || datos.servicio_id || datos.interna || !pideRecurrencia({ ...datos, tipo: datos.tipo || 'otro' })) return null
  const clave = claveComercio(nombreDe(datos))
  if (clave.length < 3) return null
  const existe = (id) => servicios.find(s => s?.id === id) || null

  const porPagos = new Set(comprobantes
    .filter(c => c && c.id !== datos.id && c.servicio_id && existe(c.servicio_id) && claveComercio(nombreDe(c)) === clave)
    .map(c => c.servicio_id))
  if (porPagos.size === 1) {
    const s = existe([...porPagos][0])
    return { servicio: { id: s.id, nombre: s.nombre }, motivo: 'Tus pagos anteriores en este comercio fueron de este servicio.' }
  }
  if (porPagos.size > 1) return null

  const conPalabra = (a, b) => ` ${a} `.includes(` ${b} `)
  const porNombre = servicios.filter(s => {
    const k = claveComercio(s?.nombre)
    return s?.id && k.length >= 3 && (k === clave || conPalabra(clave, k) || conPalabra(k, clave))
  })
  if (porNombre.length !== 1) return null
  return { servicio: { id: porNombre[0].id, nombre: porNombre[0].nombre }, motivo: 'El nombre coincide con el del servicio.' }
}

/**
 * 🔄 / 💡 ¿Este gasto vuelve con ritmo y todavía no es un servicio?
 * Usa la MISMA medición que la recurrencia (`recordarDelComercio` →
 * `patronDeRepeticion`): con menos de tres apariciones o sin intervalos
 * parecidos, no hay nada que proponer.
 *
 * @returns null o { tipo: 'recurrente'|'servicio', titulo, ritmo, pagos, promedio, variacion, propuesta }
 */
export function servicioSugerido(datos, { comprobantes = [], servicios = [], descartados = [] } = {}) {
  if (!datos || datos.servicio_id || datos.interna || !pideRecurrencia({ ...datos, tipo: datos.tipo || 'otro' })) return null
  const nombre = nombreDe(datos)
  const clave = claveComercio(nombre)
  if (!clave) return null
  // v2.804.0: dijiste "NO ES RECURRENTE" para este comercio (`hogar.noRecurrentes`)
  if (Array.isArray(descartados) && descartados.includes(clave)) return null
  // Ya es un servicio: por nombre, o porque sus pagos ya están atados a uno
  if (servicios.some(s => claveComercio(s.nombre) === clave)) return null
  const delComercio = comprobantes.filter(c => c && c.id !== datos.id && pideRecurrencia(c) && claveComercio(nombreDe(c)) === clave)
  if (delComercio.some(c => c.servicio_id)) return null

  const memoria = recordarDelComercio(comprobantes, nombre, { excluirId: datos.id })
  const p = memoria.patron
  if (!p?.periodico || p.apariciones < 3) return null
  const ritmo = RITMOS.find(r => p.intervalo >= r.desde && p.intervalo <= r.hasta)
  if (!ritmo) return null

  const ordenados = [...delComercio].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
  const ultimos = ordenados.slice(-3)
  const montos = ultimos.map(c => num(c.monto)).filter(n => n > 0)
  const promedio = montos.length ? r2(montos.reduce((a, b) => a + b, 0) / montos.length) : null
  const variacion = montos.length >= 2 && montos[0] > 0 ? r2((montos[montos.length - 1] - montos[0]) / montos[0] * 100) : null
  const masUsada = (campo) => {
    const cuenta = {}
    ordenados.forEach(c => { if (c[campo]) cuenta[c[campo]] = (cuenta[c[campo]] || 0) + 1 })
    return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] || null
  }
  const ultimo = ordenados[ordenados.length - 1]
  // Importe FIJO (una suscripción: Spotify) vs importe que se mueve (una boleta:
  // EDET). La recurrencia acepta un 20% de diferencia como "parecido", que acá
  // juntaría las dos cosas: fijo es no moverse más de un 3%.
  const fijo = montos.length >= 2 && Math.max(...montos) <= Math.min(...montos) * 1.03
  // La categoría NO decide el tipo: Spotify suele estar en Servicios y es un
  // gasto recurrente de importe fijo. Lo que separa es si el importe se mueve.
  const categoria = datos.categoria && datos.categoria !== 'otro' ? datos.categoria : masUsada('categoria')
  const esServicio = !fijo
  // El día habitual es el que MÁS se repite en los pagos, no el de este
  const diaHabitual = Number(masUsadaDe(ordenados.map(c => String(c.fecha || '').slice(8, 10))))
    || Number(String(datos.fecha || ultimo?.fecha || '').slice(8, 10)) || null
  return {
    clave,
    tipo: esServicio ? 'servicio' : 'recurrente',
    titulo: esServicio ? '💡 POSIBLE SERVICIO' : '🔄 POSIBLE GASTO RECURRENTE',
    texto: esServicio ? 'Por tu historial, parece un pago que se repite.' : 'Por tu historial, este gasto aparece regularmente.',
    ritmo: { ...ritmo, dias: p.intervalo },
    apariciones: p.apariciones,
    pagos: ultimos.map(c => ({ fecha: c.fecha, monto: num(c.monto), moneda: c.moneda || 'ARS' })),
    promedio, variacion,
    propuesta: {
      nombre: String(nombre).trim().slice(0, 60),
      // sin categoría conocida va null: el alta del servicio pone la de siempre
      categoria,
      periodicidad: ritmo.id,
      montoEstimado: promedio || num(datos.monto),
      moneda: datos.moneda || ultimo?.moneda || 'ARS',
      diaVencimiento: diaHabitual,
      cuentaPagoSugerida: datos.cuenta_origen_id || masUsada('cuenta_origen_id'),
    },
  }
}

// ── 3. CUOTAS / FINANCIACIÓN / REFINANCIACIÓN / RECARGA ────────────────────

const RE_REFI = /refinanc|plan de pagos|\bflex\b|financiaci[oó]n de saldo/
// Cargar plata a una billetera. ⚠️ "Recarga SUBE" o "recarga Claro" son
// CONSUMOS (transporte, celular): no entran acá.
const RE_RECARGA = /recarga de saldo|carga de saldo|cargaste saldo|recargaste (tu cuenta|saldo|dinero)|ingreso a (tu )?billetera|fondeo|cargar saldo|cargaste dinero/
const RE_NO_RECARGA = /\bsube\b|celular|telefon|\bclaro\b|\bpersonal\b|movistar|tuenti|credito celular/

/**
 * Las situaciones del movimiento que conviene ver antes de confirmar.
 * Se excluyen entre sí en este orden: refinanciación > recarga > financiación
 * > cuotas. Un movimiento común no devuelve nada.
 * @returns [{ id, titulo, tono, filas: [[rótulo, valor|null]], nota }]
 */
export function situacionesDe(datos = {}, { cuentas = [] } = {}) {
  const d = datos || {}
  const texto = sinAcentos([d.concepto, d.receptor, d.comercio, d.tipo_comprobante].filter(Boolean).join(' '))
  const monto = num(d.monto)
  const n = Math.max(1, Math.round(num(d.cuotas)) || 1)
  const cuotaEscrita = num(d.importe_cuota)
  const cuota = cuotaEscrita > 0 ? cuotaEscrita : (n > 1 && monto > 0 ? r2(monto / n) : null)
  const enCuotas = cuotaEscrita > 0 && n > 1 ? r2(cuotaEscrita * n) : null
  const costoDesglose = num(d.desglose?.costo_financiero)
  const costo = costoDesglose > 0 ? costoDesglose
    : (enCuotas && monto > 0 && enCuotas > monto * 1.005 ? r2(enCuotas - monto) : null)

  if (d.modalidad_credito === 'refinanciacion' || RE_REFI.test(texto)) {
    return [{
      id: 'refinanciacion', tono: 'rose', titulo: '🚨 REFINANCIACIÓN DETECTADA',
      filas: [['Capital', monto || null], ['Costo financiero', costo], ['Total estimado', costo !== null && monto ? r2(monto + costo) : null],
              ['Impacto mensual', cuota]],
      nota: 'No es una compra: es deuda que se vuelve a financiar. Va desde Tarjeta → FLEX / refinanciar.',
    }]
  }

  if (d.es_recarga === true || (RE_RECARGA.test(texto) && !RE_NO_RECARGA.test(texto))) {
    const comision = num(d.desglose?.comision) || num(d.desglose?.recargo) || null
    return [{
      id: 'recarga', tono: 'amber', titulo: '💸 RECARGA DETECTADA',
      // v2.804.0: las tres cosas que nunca se suman (ver recargas.js)
      filas: [['Salida', monto || null], ['Comisión', comision],
              ['Entrada a billetera', comision && monto ? r2(monto - comision) : null]],
      nota: 'No es un gasto del hogar: el único gasto es la comisión. Cargala desde Cuentas → 💳 Recarga para que no infle tus gastos.',
    }]
  }

  if (n > 1 && (costo !== null && costo > 0)) {
    return [{
      id: 'financiacion', tono: 'rose', titulo: '🚨 FINANCIACIÓN DETECTADA',
      filas: [['Capital', monto || null], ['Costo financiero', costo], ['Total estimado', monto ? r2(monto + costo) : null],
              ['Impacto mensual', cuota], ['Cuotas', n]],
      nota: 'Las cuotas tienen interés: pagás más que el precio de contado.',
    }]
  }

  if (n > 1) {
    const tarjeta = cuentas.find(c => c.id === d.cuenta_origen_id && c.tipo === 'tarjeta_credito') || null
    const plan = d.tipo === 'pago_tarjeta' && d.fecha ? cuotasDelGasto({ ...d, cuotas: n }, tarjeta) : []
    const desde = plan[0]?.mesVence ? mesLabel(plan[0].mesVence) : null
    const hasta = plan.length ? mesLabel(plan[plan.length - 1].mesVence) : null
    return [{
      id: 'cuotas', tono: 'blue', titulo: '🛒 COMPRA EN CUOTAS',
      filas: [['Total', monto || null], [`${n} cuotas de`, cuota], ['Impacto mensual', cuota],
              ...(desde ? [['Primera cuota', desde], ['Última cuota', hasta]] : [])],
      nota: d.total_no_informado ? 'El comprobante dice la cuota pero no el total: revisá el importe.' : null,
    }]
  }
  return []
}
