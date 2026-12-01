// src/utils/rendimientoReal.js
// v2.257.0: ¿el ahorro le está ganando a la inflación?
//
// Es LA pregunta del ahorro en Argentina, y la app tenía todas las piezas
// sueltas: el IPC cargado en el hogar, los rendimientos como movimientos, y
// cada compra de dólares con su tipo de cambio guardado.
//
// Un 5% mensual suena bien hasta que la inflación fue 6%: ahí no ganaste, y ni
// siquiera empataste — perdiste ~1% de poder de compra. La cuenta correcta no
// es restar (5 − 6 = −1) sino dividir:
//
//     real = (1 + nominal) / (1 + inflación) − 1
//
// Con números chicos da casi lo mismo, pero con inflación argentina la
// diferencia es grande: 100% nominal contra 100% de inflación no es "0%" por
// casualidad — es exactamente 0%, y restar te daría lo mismo; pero 300%
// nominal contra 200% de inflación es +33% real, no +100%.

import { impactoEnCuenta } from './tiposComprobante'
import { cuentaParaElSaldo } from './saldos'
import { esBimonetaria, monedaEnCuenta, bolsilloDe } from './bimonetaria'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100
const pct2 = (n) => Math.round(n * 100) / 100

/** La cuenta que importa: cuánto ganaste DESPUÉS de la inflación. */
export function tasaReal(pctNominal, pctInflacion) {
  const n = num(pctNominal) / 100
  const i = num(pctInflacion) / 100
  if (i <= -1) return null // inflación de −100%: la cuenta se rompe
  return pct2(((1 + n) / (1 + i) - 1) * 100)
}

/** Etiqueta de qué pasó, para no tener que interpretar el signo. */
export function veredicto(pctReal) {
  if (pctReal === null || pctReal === undefined) return null
  if (pctReal > 1)  return { nivel: 'gana',   label: 'Le ganás a la inflación', icono: '🚀' }
  if (pctReal > -1) return { nivel: 'empata', label: 'Empatás con la inflación', icono: '➖' }
  return { nivel: 'pierde', label: 'Perdés contra la inflación', icono: '📉' }
}

// v2.877.0: los rendimientos en pesos se calculan con `rendimientoDeCuentasPorMes`
// (más abajo), la misma cuenta que el detalle de cada cuenta.

/**
 * Dólares: ¿te convino comprarlos?
 *
 * Cada compra guardada tiene `monto` (los pesos que pusiste), `monto_destino`
 * (los dólares que recibiste) y `tipo_cambio`. Con la cotización de hoy se
 * puede contestar exacto:
 *
 *   pusiste $550.000 por US$500 en marzo (a $1.100)
 *   hoy el dólar está $1.400 → valen $700.000 → +27,3% nominal
 *   la inflación de marzo a hoy fue 31% → −2,8% REAL: perdiste poder de compra
 *
 * `inflacionDesde(mesKey)` se inyecta (usa el IPC del hogar).
 */
export function rendimientoEnDolares(comprobantes, cotizacionHoy, inflacionDesde, moneda = 'USD') {
  const cot = num(cotizacionHoy)
  const compras = (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => c?.moneda_destino === moneda
              && num(c.tipo_cambio) > 0
              && num(c.monto_destino) > 0)
    .sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')))

  if (compras.length === 0 || cot <= 0) {
    return { hay: false, compras: [], cotizacion: cot }
  }

  const filas = compras.map(c => {
    const usd     = num(c.monto_destino)
    const pesos   = num(c.monto)
    const cambio  = num(c.tipo_cambio)
    const valeHoy = r2(usd * cot)
    const nominal = pct2(((cot / cambio) - 1) * 100)
    const mk = String(c.fecha || '').slice(0, 7)
    const infl = inflacionDesde(mk)
    const real = Number.isFinite(infl) ? tasaReal(nominal, infl) : null
    return {
      fecha: c.fecha, mes: mk,
      usd: r2(usd), pesos: r2(pesos), cambio: r2(cambio),
      valeHoy,
      ganancia: r2(valeHoy - pesos),
      nominal,
      inflacion: Number.isFinite(infl) ? pct2(infl) : null,
      real,
      concepto: c.concepto || 'Compra de dólares',
    }
  })

  const totalUsd   = r2(filas.reduce((s, f) => s + f.usd, 0))
  const totalPesos = r2(filas.reduce((s, f) => s + f.pesos, 0))
  const totalHoy   = r2(totalUsd * cot)
  // El tipo de cambio promedio al que compraste, ponderado por plata puesta
  const cambioPromedio = totalUsd > 0 ? r2(totalPesos / totalUsd) : 0
  const nominalTotal = cambioPromedio > 0 ? pct2(((cot / cambioPromedio) - 1) * 100) : null

  // Para el total se usa la inflación desde la PRIMERA compra: es el período
  // durante el que estuviste posicionado.
  const inflTotal = inflacionDesde(filas[0].mes)
  const realTotal = nominalTotal !== null && Number.isFinite(inflTotal)
    ? tasaReal(nominalTotal, inflTotal) : null

  return {
    hay: true,
    cotizacion: cot,
    filas,
    totalUsd, totalPesos, totalHoy,
    ganancia: r2(totalHoy - totalPesos),
    cambioPromedio,
    nominal: nominalTotal,
    inflacion: Number.isFinite(inflTotal) ? pct2(inflTotal) : null,
    real: realTotal,
    desde: filas[0].mes,
  }
}

/**
 * Poder de compra: lo mismo pero en plata, que se entiende más rápido que un
 * porcentaje. "Tus $500.000 de hace 6 meses hoy tendrían que ser $655.000 para
 * valer lo mismo; tenés $700.000 → ganaste $45.000 de poder de compra".
 */
export function poderDeCompra(montoInicial, montoActual, pctInflacion) {
  const ini = num(montoInicial)
  const act = num(montoActual)
  const i = num(pctInflacion) / 100
  const necesario = r2(ini * (1 + i))
  return {
    inicial: r2(ini),
    actual: r2(act),
    necesario,
    diferencia: r2(act - necesario),
    gano: act > necesario,
  }
}

// ══════════════════════════════════════════════════════════════════════════
// v2.877.0: LOS RENDIMIENTOS DE UNA CUENTA — la única cuenta de lo que rinde.
//
// Antes lo calculaban DOS pantallas por separado: el detalle de la cuenta y
// Admin → Ahorro, cada una con su forma de reconstruir el saldo del mes (una
// por cuándo se REGISTRÓ el movimiento, la otra por su FECHA). Ahora las dos
// piden acá, y con los mismos datos dan el mismo número.
//
// Las reglas, todas escritas acá y en ningún otro lado:
//
// 1. MONEDA. Un rendimiento cuenta en la moneda en la que entró, y cada
//    cálculo es de UNA moneda: nunca se suman pesos con dólares. La inflación
//    (IPC) es de precios en pesos: contra ella solo se mide lo que está en
//    pesos. Un rendimiento en dólares se muestra, pero no tiene veredicto.
//
// 2. CAPITAL DEL MES. Se reconstruye el saldo de cada día con los MISMOS
//    movimientos que cuenta el saldo de la cuenta (`cuentaParaElSaldo`):
//      capital del día d = saldo al empezar el mes
//                        + lo que entró y salió en el mes ANTES del día d
//    sin contar los rendimientos del propio mes (no son plata que pusiste).
//    La base del % es el PROMEDIO de esos días: así un depósito del 20 pesa
//    un tercio del mes y no el mes entero, y un retiro del 5 deja de inflar
//    la base. Sin depósitos ni retiros da el saldo inicial —el número de
//    siempre—. Un mes anterior al alta de la cuenta no tiene base: el saldo
//    de partida ya incluye lo que pasó antes, y reconstruirlo sería inventar.
//
// 3. RENDIMIENTO REAL. real = (1 + nominal) ÷ (1 + inflación) − 1, con las dos
//    tasas del MISMO período. Nunca restando.
//      · mes cerrado + IPC del mes → definitivo.
//      · mes en curso → el rendimiento va acumulado hasta el último día
//        CARGADO, así que se compara contra la parte de la inflación de esos
//        días: (1 + IPC)^(días/días del mes) − 1. Es una ESTIMACIÓN (supone que la
//        inflación se reparte pareja en el mes) y se dice así. Sin el IPC del
//        mes no hay comparación: queda pendiente, no se usa la de otro mes.
//
// 4. PODER DE COMPRA. capital promedio × real: cuánto ganaste o perdiste
//    medido en precios. Es una lectura del rendimiento, no plata que entró.
// ══════════════════════════════════════════════════════════════════════════

const pad2 = (n) => String(n).padStart(2, '0')
export const diasDelMes = (mes) => {
  const [y, m] = String(mes).split('-').map(Number)
  return y && m ? new Date(y, m, 0).getDate() : 0
}
const diaISO = (mes, d) => `${mes}-${pad2(d)}`
const mesDe = (iso) => String(iso || '').slice(0, 7)
const isoLocal = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** ¿Es un rendimiento acreditado en esta cuenta? */
export const esRendimientoDe = (c, cuentaId) => !!c?.rendimiento && c.cuenta_destino_id === cuentaId

/** Las monedas de la cuenta (la principal primero). */
export const monedasDeCuenta = (cuenta) =>
  [...new Set([cuenta?.moneda || 'ARS', ...(esBimonetaria(cuenta) ? cuenta.monedasExtra || [] : [])])]

/**
 * La SERIE de una cuenta en una moneda: lo que hace falta para medir lo que
 * rindió. Sale de los mismos movimientos y la misma regla que el saldo.
 * @returns { cuentaId, moneda, saldoBase, corte, movs: [{ fecha, impacto, rendimiento }],
 *            rendimientos: [comprobante] (todos, del más nuevo al más viejo) }
 */
export function serieDeCuenta(cuenta, comprobantes = [], { moneda = null } = {}) {
  const id = cuenta?.id
  const principal = cuenta?.moneda || 'ARS'
  const mon = moneda || principal
  const enMoneda = (c) => (esBimonetaria(cuenta) ? bolsilloDe(cuenta, monedaEnCuenta(c, id)) : principal) === mon
  const corteMs = cuenta?.fechaCorte ? Date.parse(cuenta.fechaCorte) : 0
  const movs = [], rendimientos = []
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    if (!c || (c.cuenta_origen_id !== id && c.cuenta_destino_id !== id) || !enMoneda(c)) return
    // Los rendimientos se listan todos, aunque sean de antes del alta (son historia).
    if (esRendimientoDe(c, id)) rendimientos.push(c)
    if (!cuentaParaElSaldo(c, id, corteMs)) return
    const impacto = impactoEnCuenta(c, id)
    if (!impacto) return
    movs.push({ fecha: String(c.fecha || ''), impacto, rendimiento: esRendimientoDe(c, id) })
  })
  movs.sort((a, b) => a.fecha.localeCompare(b.fecha))
  rendimientos.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || ''))
                           || String(b.hora || '').localeCompare(String(a.hora || '')))
  return {
    cuentaId: id, moneda: mon,
    saldoBase: num(mon === principal ? (cuenta?.saldoBase ?? cuenta?.saldoInicial) : cuenta?.saldoBaseExtra?.[mon]),
    corte: corteMs ? isoLocal(corteMs) : null,
    movs, rendimientos,
  }
}

/**
 * 💼 El capital sobre el que rindió el mes (regla 2).
 * @param hasta 'YYYY-MM-DD' — último día que se mide (hoy, en el mes en curso)
 * @returns { conocido, motivo?, inicial, promedio, aportes, retiros, dias, diario: [{fecha, capital}] }
 */
export function capitalDelMes(serie, mes, { hasta = null } = {}) {
  const total = diasDelMes(mes)
  const inicio = diaISO(mes, 1)
  // El alta es el punto de partida del saldo: antes de ese mes no hay cómo saber con cuánto arrancó.
  if (serie?.corte && mesDe(serie.corte) > mes) return { conocido: false, motivo: 'antesDelAlta' }
  const ultimo = hasta && mesDe(hasta) === mes ? Number(hasta.slice(8, 10)) : total
  const inicial = r2(num(serie?.saldoBase)
    + (serie?.movs || []).filter(m => m.fecha < inicio).reduce((s, m) => s + m.impacto, 0))
  const delMes = (serie?.movs || []).filter(m => mesDe(m.fecha) === mes && !m.rendimiento)
  const diario = []
  for (let d = 1; d <= ultimo; d++) {
    const dia = diaISO(mes, d)
    const antes = delMes.filter(m => m.fecha < dia).reduce((s, m) => s + m.impacto, 0)
    diario.push({ fecha: dia, capital: r2(inicial + antes) })
  }
  const hastaDia = diaISO(mes, ultimo)
  const enRango = delMes.filter(m => m.fecha <= hastaDia)
  return {
    conocido: true,
    // El mes del alta: el saldo de partida es el del día del alta, no el del 1°.
    aproximado: !!serie?.corte && mesDe(serie.corte) === mes,
    inicial,
    promedio: diario.length ? r2(diario.reduce((s, x) => s + x.capital, 0) / diario.length) : inicial,
    aportes: r2(enRango.filter(m => m.impacto > 0).reduce((s, m) => s + m.impacto, 0)),
    retiros: r2(enRango.filter(m => m.impacto < 0).reduce((s, m) => s - m.impacto, 0)),
    dias: diario.length,
    diario,
  }
}

/** La parte de la inflación mensual que corresponde a `dias` de un mes de `total` días. */
export const inflacionProrrateada = (pctMes, dias, total) =>
  total > 0 ? pct2((Math.pow(1 + num(pctMes) / 100, dias / total) - 1) * 100) : null

/**
 * 💰 Lo que rindió una cuenta (una serie) en un mes, con su lectura contra la
 * inflación (regla 3).
 * @returns { mes, estado: 'cerrado'|'enCurso'|'futuro', moneda, registros, generado,
 *            cantidad, diasConRegistro, dias, diasDelMes, capital, nominal,
 *            inflacion, inflacionUsada, real, tipoReal: 'definitivo'|'estimado'|null,
 *            motivo: null|'moneda'|'faltaIPC'|'sinBase'|'sinCapital'|'sinRegistros'|'futuro',
 *            veredicto, poderDeCompra }
 */
export function rendimientoDelMes(serie, mes, { indices = {}, hoy = isoLocal(Date.now()) } = {}) {
  const mesHoy = mesDe(hoy)
  const estado = mes < mesHoy ? 'cerrado' : mes === mesHoy ? 'enCurso' : 'futuro'
  const total = diasDelMes(mes)
  const registros = (serie?.rendimientos || []).filter(c => mesDe(c.fecha) === mes)
  const generado = r2(registros.reduce((s, c) => s + num(c.monto), 0))
  const base = {
    mes, estado, moneda: serie?.moneda || 'ARS', registros, generado, cantidad: registros.length,
    diasConRegistro: new Set(registros.map(c => c.fecha)).size, diasDelMes: total,
    capital: null, nominal: null, inflacion: null, inflacionUsada: null,
    real: null, tipoReal: null, motivo: null, veredicto: null, poderDeCompra: null,
  }
  if (estado === 'futuro') return { ...base, dias: 0, motivo: 'futuro' }
  // Mes en curso: se mide hasta el ÚLTIMO DÍA CARGADO, no hasta hoy. Si hoy es
  // 14 y el último rendimiento es del 5, los nueve días del medio no son
  // rendimiento que no hubo: es que todavía no se cargó. Sin ningún registro
  // no hay nada que comparar, y un mes en blanco no puede salir "perdés".
  const ultimoCargado = registros.reduce((m, c) => (c.fecha > m ? c.fecha : m), '')
  const hasta = estado === 'enCurso' ? (ultimoCargado || hoy) : null
  const capital = capitalDelMes(serie, mes, { hasta })
  const dias = capital.conocido ? capital.dias : (estado === 'enCurso' ? Number(hoy.slice(8, 10)) : total)
  const conCapital = { ...base, dias, capital }
  if (!capital.conocido) return { ...conCapital, motivo: 'sinBase' }
  if (!(capital.promedio > 0)) return { ...conCapital, motivo: 'sinCapital' }
  if (estado === 'enCurso' && !registros.length) return { ...conCapital, motivo: 'sinRegistros' }
  const nominal = pct2((generado / capital.promedio) * 100)
  const conNominal = { ...conCapital, nominal }
  if (base.moneda !== 'ARS') return { ...conNominal, motivo: 'moneda' }
  const ipc = Number(indices?.[mes])
  if (!Number.isFinite(ipc)) return { ...conNominal, motivo: 'faltaIPC' }
  const usada = estado === 'enCurso' ? inflacionProrrateada(ipc, dias, total) : pct2(ipc)
  const real = tasaReal(nominal, usada)
  return {
    ...conNominal, inflacion: pct2(ipc), inflacionUsada: usada, real,
    tipoReal: estado === 'enCurso' ? 'estimado' : 'definitivo',
    veredicto: veredicto(real),
    poderDeCompra: real === null ? null : r2(capital.promedio * real / 100),
  }
}

/**
 * 📅 El historial de una serie mes por mes, del primer rendimiento a hoy (el
 * más nuevo primero). Un mes sin registros en el medio también aparece: no
 * haberlo cargado es un dato.
 */
export function historialDeRendimientos(serie, { indices = {}, hoy = isoLocal(Date.now()) } = {}) {
  const mesHoy = mesDe(hoy)
  const primero = (serie?.rendimientos || []).reduce((m, c) => {
    const k = mesDe(c.fecha); return k && (!m || k < m) ? k : m
  }, null)
  if (!primero) return []
  const meses = []
  for (let k = primero; k <= mesHoy; ) {
    meses.push(k)
    const [y, m] = k.split('-').map(Number)
    k = m === 12 ? `${y + 1}-01` : `${y}-${pad2(m + 1)}`
  }
  const filas = meses.map(k => rendimientoDelMes(serie, k, { indices, hoy }))
  return filas.map((f, i) => {
    const prev = filas[i - 1]
    // Contra el mes anterior solo se compara un mes CERRADO contra otro cerrado
    const comparable = prev && f.estado === 'cerrado' && prev.generado > 0
    return { ...f, variacion: comparable
      ? { delta: r2(f.generado - prev.generado), pct: pct2(((f.generado / prev.generado) - 1) * 100) }
      : null }
  }).reverse()
}

/**
 * 🏦 Varias cuentas juntas (Admin → Ahorro): se suman lo generado y el capital
 * de cada una en la MISMA moneda, y el % sale de esas sumas. Mismas reglas que
 * una sola cuenta: con una sola, da exactamente lo mismo que su detalle.
 * Una cuenta sin base ese mes queda afuera de ese mes (y se cuenta en `sinBase`).
 */
export function rendimientoDeCuentas(series = [], mes, { indices = {}, hoy = isoLocal(Date.now()) } = {}) {
  const porCuenta = series.map(s => rendimientoDelMes(s, mes, { indices, hoy }))
  const validas = porCuenta.filter(r => r.capital?.conocido && r.capital.promedio > 0)
  const generado = r2(porCuenta.reduce((s, r) => s + r.generado, 0))
  const capital = r2(validas.reduce((s, r) => s + r.capital.promedio, 0))
  const generadoMedible = r2(validas.reduce((s, r) => s + r.generado, 0))
  const estado = porCuenta[0]?.estado || (mes < mesDe(hoy) ? 'cerrado' : 'enCurso')
  const nominal = capital > 0 ? pct2((generadoMedible / capital) * 100) : null
  const ipc = Number(indices?.[mes])
  const dias = validas[0]?.dias ?? 0
  const usada = !Number.isFinite(ipc) ? null
    : estado === 'enCurso' ? inflacionProrrateada(ipc, dias, diasDelMes(mes)) : pct2(ipc)
  const real = nominal !== null && usada !== null ? tasaReal(nominal, usada) : null
  return {
    mes, estado, generado, capital, nominal,
    inflacion: Number.isFinite(ipc) ? pct2(ipc) : null, inflacionUsada: usada,
    real, tipoReal: real === null ? null : estado === 'enCurso' ? 'estimado' : 'definitivo',
    sinBase: porCuenta.length - validas.length,
  }
}

/**
 * La serie de Ahorro: `rendimientoDeCuentas` mes por mes, con la forma que ya
 * leía la pantalla (filas, realPromedio, faltanIndices). ⚠️ El promedio real
 * es de los meses CERRADOS: el mes en curso es una estimación y no vota.
 */
export function rendimientoDeCuentasPorMes(series = [], claves = [], opciones = {}) {
  const filas = claves.map(k => rendimientoDeCuentas(series, k, opciones))
  const definitivos = filas.filter(f => f.tipoReal === 'definitivo')
  return {
    filas,
    totalGenerado: r2(filas.reduce((s, f) => s + f.generado, 0)),
    realPromedio: definitivos.length
      ? pct2(definitivos.reduce((s, f) => s + f.real, 0) / definitivos.length) : null,
    mesesConDatos: definitivos.length,
    faltanIndices: filas.filter(f => f.inflacion === null).map(f => f.mes),
  }
}

// ── 📐 Tasa de referencia (TNA) ─────────────────────────────────────────────
//
// `cuenta.tasasReferencia = [{ tna, desde: 'YYYY-MM-DD' }]`: la TNA que vos
// cargás, con desde cuándo vale. Una tasa nueva no pisa la anterior: los días
// anteriores se siguen midiendo con la que tenían. Sirve para ESTIMAR cuánto
// debería haber rendido el capital; nunca es un movimiento ni toca el saldo.

/** Las tasas válidas, ordenadas por fecha. */
export function tasasDeCuenta(cuenta) {
  return (Array.isArray(cuenta?.tasasReferencia) ? cuenta.tasasReferencia : [])
    .filter(t => Number(t?.tna) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(t?.desde || '')))
    .map(t => ({ tna: Number(t.tna), desde: t.desde }))
    .sort((a, b) => a.desde.localeCompare(b.desde))
}

/** La tasa vigente un día (null si ninguna arrancó todavía). */
export function tasaVigente(tasas = [], fecha) {
  let v = null
  tasas.forEach(t => { if (t.desde <= fecha) v = t })
  return v
}

/** Una tasa más en la lista; si ya hay una con esa fecha, la reemplaza. */
export function conTasaNueva(tasas = [], { tna, desde }) {
  const t = Number(tna)
  if (!(t > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(desde || ''))) return tasas
  return [...tasas.filter(x => x.desde !== desde), { tna: r2(t), desde }]
    .sort((a, b) => a.desde.localeCompare(b.desde))
}

/**
 * 📐 Lo que la TNA haría rendir el capital de cada día del mes (interés simple
 * diario: capital × TNA ÷ 365). No contempla topes remunerados, cambios de tasa
 * que no cargaste ni capitalización: se dice en `supuestos`.
 * @returns null sin tasa, o { teorico, acreditado, diferencia, pct, diasConTasa, diasSinTasa, tasas, supuestos }
 */
export function rendimientoTeorico(rendMes, tasas = []) {
  if (!tasas.length || !rendMes?.capital?.conocido) return null
  let teorico = 0, diasConTasa = 0
  const usadas = new Set()
  rendMes.capital.diario.forEach(({ fecha, capital }) => {
    const t = tasaVigente(tasas, fecha)
    if (!t || capital <= 0) return
    teorico += capital * (t.tna / 100) / 365
    diasConTasa++
    usadas.add(t.tna)
  })
  if (!diasConTasa) return null
  teorico = r2(teorico)
  const diferencia = r2(rendMes.generado - teorico)
  return {
    teorico, acreditado: rendMes.generado, diferencia,
    pct: teorico > 0 ? pct2((diferencia / teorico) * 100) : null,
    diasConTasa, diasSinTasa: rendMes.capital.dias - diasConTasa, tasas: [...usadas],
    supuestos: 'Interés simple diario sobre el saldo de cada día (sin los rendimientos del mes), con la TNA que cargaste. No contempla topes remunerados, cambios de tasa no cargados ni capitalización.',
  }
}

// ── 💡 Hace cuánto no se carga ──────────────────────────────────────────────

/** Días desde el último rendimiento cargado (null si nunca se cargó uno). */
export function diasSinRegistrar(serie, hoy = isoLocal(Date.now())) {
  const ultimo = serie?.rendimientos?.[0]?.fecha
  if (!ultimo) return null
  const a = new Date(`${ultimo}T12:00:00`), b = new Date(`${hoy}T12:00:00`)
  return Math.max(0, Math.round((b - a) / 86400000))
}

/** Desde cuántos días sin cargar se avisa: hasta 2 es normal (fin de semana). */
export const AVISO_SIN_REGISTRAR = 3
