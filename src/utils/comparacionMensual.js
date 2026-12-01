// src/utils/comparacionMensual.js
//
// ─── v2.732.0: EL CÁLCULO DE 📈 MES A MES ───
//
// Vivía adentro de `ComparacionView` (tres funciones que repetían la misma
// regla, y la pantalla recorría todos los comprobantes por cada mes, por cada
// barra de la tendencia y —para decidir fijo/eventual— doce meses por cada
// fuente). Acá es un módulo puro: se INDEXA una vez por mes y todo sale de ahí.
//
// ⚠️ NINGUNA REGLA NUEVA. Cada número usa la definición que ya usa el resto:
//
//   ingresos → `esIngresoDelDesglose` (utils/desglose): la misma de Movimientos.
//              Sin recargas (es plata financiada), con rendimientos.
//   egresos  → `montoGastoReal` + `categoriaDelGasto` (utils/gastoReal): la
//              misma de Categorías, Informes y los topes. La compra con tarjeta
//              cuenta el día que se hace; el pago del resumen no (sería contarla
//              dos veces); de una recarga solo la comisión; de una
//              refinanciación solo el interés.
//   versus   → caja, como el Sobrante de Movimientos: lo que entró contra lo que
//              SALIÓ de tus cuentas (`medioDeEgreso`, que sí cuenta el pago del
//              resumen). Es la otra pregunta —"¿te alcanzó?"— y por eso no usa
//              el consumo: si usara otra cuenta, contradiría al Sobrante.
//
// Los dólares no se suman a los pesos ni se convierten solos: se devuelven
// aparte (`usd`) para decir "también hubo US$ X".
import { esIngresoDelDesglose } from './desglose'
import { montoGastoReal, categoriaDelGasto } from './gastoReal'
import { medioDeEgreso } from './porMedio'
import { esPagoResumen } from './flujo'
import { sumarMesesKey } from './fechasMes'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100
const mesDe = (c) => String(c?.fecha || '').slice(0, 7)
const esPesos = (c) => !c?.moneda || c.moneda === 'ARS'
const comoPesos = (c) => ({ ...c, moneda: 'ARS' })

/** Los comprobantes agrupados por mes ('YYYY-MM'). Se arma UNA vez. */
export function indexarPorMes(comprobantes = []) {
  const idx = new Map()
  for (const c of comprobantes || []) {
    const m = mesDe(c)
    if (!/^\d{4}-\d{2}$/.test(m)) continue
    if (!idx.has(m)) idx.set(m, [])
    idx.get(m).push(c)
  }
  return idx
}

/**
 * La fuente de un ingreso: quién te la mandó. Los rendimientos van juntos.
 * ⚠️ Estos nombres son las CLAVES del histórico cargado a mano y de la marca
 * fijo/eventual: cambiarlos las dejaría huérfanas.
 */
export function fuenteDeIngreso(c) {
  if (c?.rendimiento) return '📈 Rendimientos'
  if (c?.tipo === 'otro') return (c.emisor || '').trim() || c.tipo_personalizado || 'Otros ingresos'
  return (c?.emisor || '').trim() || 'Sin origen'
}

/**
 * En qué renglón cae un movimiento, y con qué monto, o null si no entra.
 * @param flujo 'ingreso' | 'egreso'
 * @returns {{ clave, monto, usd: boolean } | null}
 */
// v2.811.0: `claveFuente(nombre, c)` (de `claveCanonicaCon`) junta en UN renglón
// los nombres de una misma identidad. Sin él, la clave es el emisor como vino.
export function renglonDe(c, flujo, { labelCat = (v) => v, dicc = null, claveFuente = null } = {}) {
  if (!c) return null
  const pesos = esPesos(c)
  if (flujo === 'ingreso') {
    // la regla de Movimientos mira solo pesos: para los dólares se aplica igual
    if (!esIngresoDelDesglose(pesos ? c : comoPesos(c), dicc)) return null
    const monto = num(c.monto)
    if (!(monto > 0)) return null
    const clave = claveFuente && !c.rendimiento ? claveFuente(fuenteDeIngreso(c), c) : fuenteDeIngreso(c)
    return { clave, monto, usd: c.moneda === 'USD' }
  }
  const real = montoGastoReal(c)
  if (!(real > 0)) return null
  return { clave: labelCat(categoriaDelGasto(c)), monto: real, usd: c.moneda === 'USD' }
}

/**
 * Los totales de un mes por renglón (en pesos) y lo que hubo en dólares.
 * @returns {{ porClave: {[clave]: n}, total, usd }}
 */
export function totalesDelMes(indice, mes, flujo, opts = {}) {
  const porClave = {}
  let usd = 0
  for (const c of indice.get(mes) || []) {
    const r = renglonDe(c, flujo, opts)
    if (!r) continue
    if (r.usd) { usd += r.monto; continue }
    if (!esPesos(c)) continue   // euros u otras: ni se suman ni se convierten
    porClave[r.clave] = r2(num(porClave[r.clave]) + r.monto)
  }
  const total = r2(Object.values(porClave).reduce((s, v) => s + v, 0))
  return { porClave, total, usd: r2(usd) }
}

/** Los movimientos que forman un renglón en un mes (lo que lista el detalle). */
export function movimientosDeClave(indice, mes, clave, flujo, opts = {}) {
  return (indice.get(mes) || []).filter(c => {
    if (!esPesos(c)) return false
    const r = renglonDe(c, flujo, opts)
    return !!r && r.clave === clave
  })
}

/** Suma dos mapas { clave: monto } (lo real + lo cargado a mano). */
export function sumarMapas(a = {}, b = {}) {
  const out = { ...a }
  Object.entries(b || {}).forEach(([k, v]) => { out[k] = r2(num(out[k]) + num(v)) })
  return out
}

/**
 * Variación % entre dos montos. `null` = "nuevo": sobre cero no hay porcentaje
 * (un +100% ahí sería inventado).
 */
export function variacion(actual, previo) {
  if (!previo) return actual > 0 ? null : 0
  return ((actual - previo) / previo) * 100
}

/**
 * v2.807.0: QUÉ PASÓ CON UN RENGLÓN, dicho sin ambigüedad. "Apareció" no
 * alcanzaba: no es lo mismo algo que nunca estuvo que algo que volvió, ni un
 * servicio que no se pagó en un mes CERRADO que uno que todavía no llegó.
 *
 *   nuevo          nunca estuvo en tu historial              → "Nuevo en tu historial"
 *   volvio         estuvo antes, no el mes anterior, y vuelve → "Volvió a aparecer"
 *   noEstuvo       no estuvo el mes anterior (sin historial para saber más)
 *   noEstuvoAlDia  mes en curso: el mes anterior llegó DESPUÉS de este día
 *   desaparecio    mes cerrado: estaba el anterior y este no  → "No apareció este mes"
 *   todaviaNo      mes en curso: estaba el anterior y todavía no llegó
 *   igual / cambio
 */
export const ESTADOS_RENGLON = Object.fromEntries([
  ['nuevo', 'Nuevo en tu historial'],
  ['volvio', 'Volvió a aparecer'],
  ['noEstuvo', 'No estuvo el mes anterior'],
  ['noEstuvoAlDia', 'No estuvo a esta altura del mes anterior'],
  ['desaparecio', 'No apareció este mes'],
  ['todaviaNo', 'Todavía no aparece'],
  ['igual', 'Igual'],
  ['cambio', ''],
])

/**
 * @param actual          lo de este mes (al día, si está en curso)
 * @param previo          la BASE de comparación (el anterior al mismo día, o completo)
 * @param previoCompleto  el mes anterior entero (para saber si llegó más tarde)
 * @param aparecioAntes   true/false si se sabe si estuvo en meses más viejos; null = no se sabe
 */
export function estadoDeRenglon({ actual = 0, previo = 0, previoCompleto = null, aparecioAntes = null, enCurso = false } = {}) {
  const a = num(actual), p = num(previo), pc = previoCompleto === null ? p : num(previoCompleto)
  if (a > 0 && p > 0) return Math.abs(a - p) < 0.5 ? 'igual' : 'cambio'
  if (a > 0) {
    if (enCurso && pc > 0) return 'noEstuvoAlDia'
    if (aparecioAntes === true) return 'volvio'
    if (aparecioAntes === false) return 'nuevo'
    return 'noEstuvo'
  }
  if (p > 0 || (enCurso && pc > 0)) return enCurso ? 'todaviaNo' : 'desaparecio'
  return 'igual'
}

/**
 * Las filas del mes contra el anterior.
 * Con el mes EN CURSO, `previo` es el anterior al MISMO DÍA y `previoCompleto`
 * el anterior entero: lo que estuvo el mes pasado y todavía no llegó aparece
 * como "Todavía no aparece" (con 0 de diferencia: no es una baja).
 * @param aparecioAntes (clave) => boolean | null
 */
export function filasComparadas(actual = {}, previo = {}, { previoCompleto = null, enCurso = false, aparecioAntes = null } = {}) {
  const claves = [...new Set([...Object.keys(actual), ...Object.keys(previo),
    ...(enCurso && previoCompleto ? Object.keys(previoCompleto) : [])])]
  return claves.map(clave => {
    const a = num(actual[clave]), p = num(previo[clave])
    const pc = previoCompleto ? num(previoCompleto[clave]) : p
    const dif = r2(a - p)
    const estado = estadoDeRenglon({ actual: a, previo: p, previoCompleto: pc, enCurso,
      aparecioAntes: aparecioAntes ? aparecioAntes(clave) : null })
    return { clave, actual: a, previo: p, previoCompleto: pc, dif, pct: variacion(a, p), estado }
  })
}

/** Las claves que tuvieron algo en alguno de esos meses ({ clave: monto } por mes). */
export function clavesPresentes(mapasPorMes = []) {
  const out = new Set()
  mapasPorMes.forEach(m => Object.entries(m || {}).forEach(([k, v]) => { if (num(v) > 0) out.add(k) }))
  return out
}

/**
 * 🔎 Lo que más cambió: los renglones que más movieron el total, en plata
 * (no en %: un +300% sobre $2.000 no explica nada). Como mucho `n`.
 */
export function loQueMasCambio(filas = [], n = 3) {
  return [...filas]
    .filter(f => Math.abs(f.dif) >= 1)
    .sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif))
    .slice(0, n)
}

/** Los últimos `n` meses terminando en `mesFin`, del más viejo al más nuevo. */
export const mesesHasta = (mesFin, n) =>
  Array.from({ length: n }, (_, i) => sumarMesesKey(mesFin, -(n - 1 - i)))

/**
 * ⚔️ Versus: entró contra salió de tus cuentas — la cuenta del Sobrante de
 * Movimientos (ingresos genuinos − egresos de caja). Solo pesos.
 * v2.807.0: lo que salió viene repartido (`egresosPor`) en pago de tarjetas,
 * servicios y el resto, y las tres partes suman exacto `egresos`.
 * @returns {{ ingresos, egresos, balance, egresosPor: { tarjetas, servicios, otros } }}
 */
export function versusDelMes(indice, mes, { dicc = null } = {}) {
  let ingresos = 0, egresos = 0
  const por = { tarjetas: 0, servicios: 0, otros: 0 }
  for (const c of indice.get(mes) || []) {
    if (!esPesos(c)) continue
    if (esIngresoDelDesglose(c, dicc)) ingresos += num(c.monto)
    if (medioDeEgreso(c)) {
      egresos += num(c.monto)
      por[esPagoResumen(c) ? 'tarjetas' : c.servicio_id ? 'servicios' : 'otros'] += num(c.monto)
    }
  }
  ingresos = r2(ingresos); egresos = r2(egresos)
  por.tarjetas = r2(por.tarjetas); por.servicios = r2(por.servicios)
  por.otros = r2(egresos - por.tarjetas - por.servicios)
  return { ingresos, egresos, balance: r2(ingresos - egresos), egresosPor: por }
}

/**
 * v2.807.0: 🧠 ¿POR QUÉ CAMBIÓ EL SOBRANTE? Con las partes de `versusDelMes`
 * de los dos meses: lo que cambió lo que entró, menos lo que cambió cada parte
 * de lo que salió. Suma EXACTO la diferencia del sobrante — es la misma cuenta
 * partida, no una explicación inventada.
 * @returns {{ filas: [{ id, label, monto }], total }}  (monto con su efecto en el sobrante)
 */
export function explicarCambioDeSobrante(actual, anterior) {
  if (!actual || !anterior) return null
  const pa = actual.egresosPor || {}, pb = anterior.egresosPor || {}
  const ing = r2(num(actual.ingresos) - num(anterior.ingresos))
  const filas = [
    { id: 'ingresos', label: ing >= 0 ? 'Más ingresos' : 'Menos ingresos', monto: ing },
    { id: 'tarjetas', label: 'Pago de tarjetas', monto: r2(-(num(pa.tarjetas) - num(pb.tarjetas))) },
    { id: 'servicios', label: 'Servicios', monto: r2(-(num(pa.servicios) - num(pb.servicios))) },
    { id: 'otros', label: 'Otros gastos', monto: r2(-(num(pa.otros) - num(pb.otros))) },
  ].filter(f => Math.abs(f.monto) >= 1)
  return { filas, total: r2(num(actual.balance) - num(anterior.balance)) }
}

// ─── v2.807.0: EL MES EN CURSO ──────────────────────────────────────────────

/** ¿El mes está en curso? Y si lo está, en qué día va. Hora local. */
export function avanceDelMes(mes, hoy = new Date()) {
  const actual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const [y, m] = String(mes || '').split('-').map(Number)
  const diasMes = y && m ? new Date(y, m, 0).getDate() : null
  if (mes !== actual) return { enCurso: false, dia: null, diasMes, futuro: mes > actual }
  return { enCurso: true, dia: hoy.getDate(), diasMes, futuro: false }
}

/**
 * El índice con cada mes cortado al día `dia` (los movimientos del 1 al
 * `dia`). Es lo que hace JUSTA la comparación del mes en curso: el 5 de
 * octubre contra el 1–5 de septiembre, no contra septiembre entero. Un mes con
 * menos días queda entero.
 */
export function cortarAlDia(indice, dia) {
  const out = new Map()
  indice.forEach((lista, mes) => {
    out.set(mes, lista.filter(c => Number(String(c?.fecha || '').slice(8, 10)) <= dia))
  })
  return out
}

/**
 * v2.807.0: el total de una lista de movimientos del 1 al `dia` (los del
 * renglón de una fuente, de `movimientosDeClave`). Es el "al mismo día" de un
 * renglón suelto: la misma regla que `cortarAlDia`.
 */
export function totalAlDia(movs = [], dia) {
  return r2((movs || []).filter(c => Number(String(c?.fecha || '').slice(8, 10)) <= dia)
    .reduce((s, c) => s + num(c.monto), 0))
}
