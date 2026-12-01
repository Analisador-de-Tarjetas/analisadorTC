// src/utils/costoTarjeta.js
// v2.796.0: EL ANALIZADOR DE COSTO DE TARJETA — el motor.
//
// Contesta, con los datos del resumen y nada más: ¿estoy en mora?, ¿cuánto
// financio?, ¿cuánto me cuesta financiar, atrasarme o esperar?, ¿qué alternativa
// sale menos?, ¿cuánto llevo perdido en intereses?
//
// ⚠️ DOS COSAS QUE NO SE MEZCLAN:
//   · FINANCIACIÓN: pagás al menos el mínimo EN FECHA. No hay punitorios; lo que
//     queda se financia y paga interés compensatorio hasta el próximo cierre.
//   · MORA: no cubrís el mínimo al vencimiento (o pagás tarde). Corre el
//     punitorio sobre el mínimo impago, además del compensatorio. El punitorio
//     NUNCA se capitaliza: se calcula siempre sobre capital.
//
// Modelo (el mismo para todos los bancos; las tasas son datos, no reglas):
//   interés = capital × TNA / diasBase × días   (simple, diario)
//   d = días de atraso, H = horizonte = max(días hasta el próximo cierre, d)
//   compensatorio = T×d (si hay atraso)  +  (T − pago) × (H − d)
//   punitorio     = mínimo impago × los días que estuvo impago
//   IVA sobre los dos intereses; sellos sobre el saldo impago; otros cargos
//   fijos solo si hay mora.
// Es una ESTIMACIÓN: el banco liquida sobre saldos diarios, con su método. Nada
// de esto altera un importe del resumen: solo lee.
import { fechasResumen, dateAIso, pagoMinimoDe, mesDelPago, sumarMeses } from './tarjetas'
import { financiacionDe } from './financiacionTarjeta'
import { totalDelResumen, cargosDelResumen, diasEntre } from './atrasoTarjeta'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

export const DISCLAIMER = 'Estimación basada en las tasas, fechas y condiciones ingresadas. El importe final puede variar respecto del cálculo real realizado por la entidad emisora.'

// ── Estados ────────────────────────────────────────────────────────────────

// v2.796.0: armado desde una lista y con claves calculadas abajo: check-constantes
// toma una clave EN_MAYUSCULA de un objeto literal por una constante sin declarar.
export const ESTADOS = Object.freeze(Object.fromEntries(
  ['EN_TERMINO_TOTAL', 'EN_TERMINO_MINIMO', 'EN_TERMINO_PARCIAL', 'MORA', 'SIN_PAGO', 'DATOS_INSUFICIENTES'].map(e => [e, e])))

/** Cómo se dice cada estado (el semáforo). */
export const INFO_ESTADO = {
  [ESTADOS.EN_TERMINO_TOTAL]:    { emoji: '🟢', titulo: 'TOTAL PAGADO',       semaforo: 'PAGAR TOTAL',       texto: 'No queda saldo financiado.', tono: 'emerald' },
  [ESTADOS.EN_TERMINO_MINIMO]:   { emoji: '🟡', titulo: 'MÍNIMO CUBIERTO',    semaforo: 'PAGAR MÍNIMO',      texto: 'Se evita la mora, pero queda saldo financiado.', tono: 'amber' },
  [ESTADOS.EN_TERMINO_PARCIAL]:  { emoji: '🟠', titulo: 'PAGO PARCIAL',       semaforo: 'PAGAR PARCIAL',     texto: 'Mirá cuánto se financia.', tono: 'orange' },
  [ESTADOS.MORA]:                { emoji: '🔴', titulo: 'MÍNIMO NO CUBIERTO', semaforo: 'NO CUBRIR MÍNIMO',  texto: 'Escenario de mora y punitorios.', tono: 'rose' },
  [ESTADOS.SIN_PAGO]:            { emoji: '🔴', titulo: 'SIN PAGO',           semaforo: 'NO CUBRIR MÍNIMO',  texto: 'Escenario de mora y punitorios.', tono: 'rose' },
  [ESTADOS.DATOS_INSUFICIENTES]: { emoji: '⚪', titulo: 'FALTAN DATOS',       semaforo: 'FALTAN DATOS',      texto: 'Completá el total y el vencimiento del resumen.', tono: 'gray' },
}

const tolerancia = (m) => Math.max(1, num(m) * 0.005)

/**
 * El estado de un pago. `dias` > 0 = se paga después del vencimiento: eso ya es
 * mora (el mínimo no estaba cubierto al vencer), y `detalle` dice qué se pagó
 * tarde. Sin mínimo conocido, un pago menor al total queda PARCIAL con
 * `sinMinimo`: no se puede afirmar que haya mora.
 */
export function determinarEstadoPago({ total, minimo = 0, pago = 0, dias = 0 }) {
  const T = num(total), M = num(minimo), P = num(pago)
  if (!(T > 0) || dias === null || dias === undefined || Number.isNaN(dias)) {
    return { estado: ESTADOS.DATOS_INSUFICIENTES, enTermino: null, detalle: null }
  }
  const enTermino = dias <= 0
  const cubreTotal = P >= T - tolerancia(T)
  if (!enTermino) {
    if (!(P > 0)) return { estado: ESTADOS.SIN_PAGO, enTermino, detalle: 'sin_pago' }
    const detalle = cubreTotal ? 'total_atrasado'
      : M > 0 && Math.abs(P - M) <= tolerancia(M) ? 'minimo_atrasado' : 'parcial_atrasado'
    return { estado: ESTADOS.MORA, enTermino, detalle }
  }
  if (cubreTotal) return { estado: ESTADOS.EN_TERMINO_TOTAL, enTermino, detalle: 'total' }
  if (!(P > 0)) return { estado: ESTADOS.SIN_PAGO, enTermino, detalle: 'sin_pago' }
  if (!(M > 0)) return { estado: ESTADOS.EN_TERMINO_PARCIAL, enTermino, detalle: 'parcial', sinMinimo: true }
  if (P < M - tolerancia(M)) return { estado: ESTADOS.MORA, enTermino, detalle: 'minimo_no_cubierto' }
  if (Math.abs(P - M) <= tolerancia(M)) return { estado: ESTADOS.EN_TERMINO_MINIMO, enTermino, detalle: 'minimo' }
  return { estado: ESTADOS.EN_TERMINO_PARCIAL, enTermino, detalle: 'parcial' }
}

// ── Piezas ─────────────────────────────────────────────────────────────────

/** Lo que queda sin pagar. No corrige el pago: si es mayor al total, financia 0. */
export const calcularSaldoFinanciado = (total, pago) => r2(Math.max(0, num(total) - Math.max(0, num(pago))))

/** Días después del vencimiento (0 si es en fecha o antes; null si falta una fecha). */
export function calcularDiasAtraso(vence, fechaPago) {
  const d = diasEntre(vence, fechaPago)
  return d === null ? null : Math.max(0, d)
}

/** Interés simple diario: capital × tasa / diasBase × días. */
export const calcularInteresFinanciero = ({ capital, tna, dias, diasBase = 365 }) =>
  r2(Math.max(0, num(capital)) * (num(tna) / 100 / (num(diasBase) || 365)) * Math.max(0, num(dias)))

/** El punitorio es el mismo cálculo con la tasa punitoria, y siempre sobre capital. */
export const calcularInteresPunitorio = ({ base, tnaPunitoria, dias, diasBase = 365 }) =>
  calcularInteresFinanciero({ capital: base, tna: tnaPunitoria, dias, diasBase })

/** La punitoria a usar: la cargada, o la mitad de la compensatoria (tope BCRA) avisando. */
export function tasaPunitoriaDe(tna, tnaPunitoria) {
  if (num(tnaPunitoria) > 0) return { valor: num(tnaPunitoria), estimada: false }
  return { valor: num(tna) > 0 ? r2(num(tna) / 2) : 0, estimada: num(tna) > 0 }
}

/** Días del vencimiento al próximo cierre: hasta ahí corre la financiación de este resumen. */
export function diasHastaProximoCierre(tarjeta, mes, vence) {
  if (!tarjeta || !mes) return 30
  const f = fechasResumen(sumarMeses(mes, 1), tarjeta.diaCierre, tarjeta.diaVencimiento, tarjeta.fechasResumenOverride?.[sumarMeses(mes, 1)])
  const d = f?.cierre ? diasEntre(vence, dateAIso(f.cierre)) : null
  return d && d > 0 && d < 62 ? d : 30
}

// ── Un escenario ───────────────────────────────────────────────────────────

/**
 * Qué cuesta UN escenario: pagar `pago` con `diasAtraso` días de atraso.
 * `tasas` = { tna, tnaPunitoria, ivaPct, sellosPct, otrosCargosMora }.
 * Sin TNA, si hay algo que financiar o atraso, los costos son null (`sinTasa`):
 * un $0 diría que financiar es gratis.
 */
export function calcularEscenarioPago({ total, minimo = 0, pago = 0, diasAtraso = 0, tasas = {}, diasFinanciacion = 30, diasBase = 365 }) {
  const T = r2(total)
  const d = Math.max(0, num(diasAtraso))
  const P = Math.max(0, Math.min(num(pago), T))
  const M = num(minimo) > 0 ? Math.min(num(minimo), T) : 0
  const est = determinarEstadoPago({ total: T, minimo: M, pago: P, dias: d })
  const financiado = calcularSaldoFinanciado(T, P)
  const H = Math.max(num(diasFinanciacion) || 30, d)
  const base = { total: T, pagado: r2(P), financiado, minimo: M, dias: d, horizonte: H, ...est }
  if (est.estado === ESTADOS.DATOS_INSUFICIENTES) return { ...base, sinTasa: false, costoFinanciero: null, totalEstimado: null }

  const tna = num(tasas.tna)
  const pun = tasaPunitoriaDe(tna, tasas.tnaPunitoria)
  const hayCosto = financiado > 0 || d > 0
  if (hayCosto && !(tna > 0)) {
    return { ...base, sinTasa: true, compensatorio: null, punitorio: null, iva: null, sellos: null, otros: null, costoFinanciero: null, totalEstimado: null }
  }

  // Compensatorio: todo el saldo los días de atraso, y lo que queda hasta el cierre
  const compensatorioAtraso = d > 0 ? calcularInteresFinanciero({ capital: T, tna, dias: d, diasBase }) : 0
  const compensatorioFinanciacion = calcularInteresFinanciero({ capital: financiado, tna, dias: H - d, diasBase })
  const compensatorio = r2(compensatorioAtraso + compensatorioFinanciacion)

  // Punitorio: el mínimo impago, mientras estuvo impago. Sin mínimo conocido y
  // con atraso, sobre el total (avisado como estimación).
  const baseMin = M > 0 ? M : (d > 0 ? T : 0)
  let punitorio = 0
  if (d > 0) {
    punitorio = calcularInteresPunitorio({ base: baseMin, tnaPunitoria: pun.valor, dias: d, diasBase })
              + calcularInteresPunitorio({ base: Math.max(0, baseMin - P), tnaPunitoria: pun.valor, dias: H - d, diasBase })
  } else if (M > 0 && P < M - tolerancia(M)) {
    punitorio = calcularInteresPunitorio({ base: M - P, tnaPunitoria: pun.valor, dias: H, diasBase })
  }
  punitorio = r2(punitorio)
  const enMora = est.estado === ESTADOS.MORA || est.estado === ESTADOS.SIN_PAGO
  const iva = r2((compensatorio + punitorio) * num(tasas.ivaPct ?? 21) / 100)
  const saldoImpagoAlVencer = d > 0 ? T : financiado
  const sellos = r2(saldoImpagoAlVencer * num(tasas.sellosPct) / 100)
  const otros = enMora ? r2(num(tasas.otrosCargosMora)) : 0
  const costoFinanciero = r2(compensatorio + punitorio + iva + sellos + otros)
  return {
    ...base, sinTasa: false, enMora,
    compensatorio, compensatorioAtraso, compensatorioFinanciacion,
    punitorio, punitoriaEstimada: pun.estimada && punitorio > 0, tnaPunitoria: pun.valor,
    iva, sellos, otros, costoFinanciero, totalEstimado: r2(T + costoFinanciero),
  }
}

/** El mismo pago, `dias` más tarde, contra pagarlo en fecha. */
export function calcularCostoAtraso({ dias, ...args }) {
  const enFecha = calcularEscenarioPago({ ...args, diasAtraso: 0 })
  const tarde = calcularEscenarioPago({ ...args, diasAtraso: dias })
  if (tarde.costoFinanciero === null || enFecha.costoFinanciero === null) {
    return { dias: num(dias), deudaOriginal: tarde.total, sinTasa: tarde.sinTasa || enFecha.sinTasa, enFecha, tarde, costoAtraso: null, totalEstimado: null }
  }
  return {
    dias: num(dias), deudaOriginal: tarde.total,
    costoFinanciacion: enFecha.costoFinanciero,   // lo que cuesta igual pagando en fecha
    costoAtraso: r2(tarde.costoFinanciero - enFecha.costoFinanciero),
    totalEstimado: tarde.totalEstimado, enFecha, tarde, sinTasa: false,
  }
}

/** El costo de pagar solo el mínimo en fecha: no hay mora, pero el resto se financia. */
export function calcularCostoDelMinimo({ total, minimo, tasas, diasFinanciacion = 30, diasBase = 365 }) {
  if (!(num(minimo) > 0) || !(num(total) > 0)) return null
  const e = calcularEscenarioPago({ total, minimo, pago: minimo, diasAtraso: 0, tasas, diasFinanciacion, diasBase })
  return { total: e.total, minimo: num(minimo), financiado: e.financiado, dias: e.horizonte,
           interes: e.compensatorio, iva: e.iva, sellos: e.sellos, costo: e.costoFinanciero, sinTasa: e.sinTasa }
}

/**
 * Los cinco escenarios para comparar. El parcial solo si es un monto distinto
 * del total y del mínimo. `masBarato` marca el de menor costo financiero.
 */
export function compararEscenarios({ total, minimo = 0, pagoParcial = null, diasTarde = 7, tasas, diasFinanciacion = 30, diasBase = 365 }) {
  const comun = { total, minimo, tasas, diasFinanciacion, diasBase }
  const T = num(total), M = num(minimo), Pp = num(pagoParcial)
  const filas = [
    { id: 'total', nombre: 'Pagar el total en el vencimiento', ...calcularEscenarioPago({ ...comun, pago: T }) },
    M > 0 && { id: 'minimo', nombre: 'Pagar el mínimo en el vencimiento', ...calcularEscenarioPago({ ...comun, pago: M }) },
    Pp > 0 && Pp < T - tolerancia(T) && !(M > 0 && Math.abs(Pp - M) <= tolerancia(M))
      && { id: 'parcial', nombre: 'Pagar el monto parcial en el vencimiento', ...calcularEscenarioPago({ ...comun, pago: Pp }) },
    { id: 'tarde', nombre: `Pagar el total ${num(diasTarde)} días tarde`, ...calcularEscenarioPago({ ...comun, pago: T, diasAtraso: num(diasTarde) }) },
    { id: 'mora', nombre: 'No pagar el mínimo (mora)', ...calcularEscenarioPago({ ...comun, pago: 0 }) },
  ].filter(Boolean)
  const conCosto = filas.filter(f => f.costoFinanciero !== null)
  const minimoCosto = conCosto.length ? Math.min(...conCosto.map(f => f.costoFinanciero)) : null
  return filas.map(f => ({ ...f, masBarato: minimoCosto !== null && f.costoFinanciero === minimoCosto }))
}

/** Sin falsas precisiones: a $1 hasta mil, a $10 hasta cien mil, después a $100. */
export function redondearEstimado(n) {
  const v = num(n), a = Math.abs(v)
  const paso = a < 1000 ? 1 : a < 100000 ? 10 : 100
  return Math.round(v / paso) * paso
}

// ── Tasas ──────────────────────────────────────────────────────────────────

/** Etiquetas de dónde salió cada tasa. */
export const ORIGEN_TASA = { resumen: '📄 del resumen', tarjeta: '⚙️ de la tarjeta', historico: '🕒 de un resumen anterior', manual: '✏️ corregida acá' }

/**
 * Las tasas para un resumen, con su origen. Manda la del resumen analizado;
 * si no está, la configuración de la tarjeta (`condicionesTasa`: manual o del
 * contrato); si tampoco, el último resumen que la tuvo. Cada tasa por separado.
 */
export function tasasDeTarjeta(tarjeta, mes) {
  const out = { tna: 0, tnaPunitoria: 0, tea: 0, cft: 0, tem: 0, origen: {} }
  if (!tarjeta) return out
  const delResumen = financiacionDe(tarjeta, mes) || {}
  const cond = tarjeta.condicionesTasa || {}
  const deCond = { tna: cond.tasaFinanciacion, tnaPunitoria: cond.tasaPunitoria, tea: cond.tea, cft: cond.cft, tem: cond.tasaMensual }
  const meses = Object.keys(tarjeta.financiacionPorMes || {}).filter(k => k < mes).sort().reverse()
  for (const campo of ['tna', 'tnaPunitoria', 'tea', 'cft', 'tem']) {
    if (num(delResumen[campo]) > 0) { out[campo] = num(delResumen[campo]); out.origen[campo] = 'resumen'; continue }
    if (num(deCond[campo]) > 0) { out[campo] = num(deCond[campo]); out.origen[campo] = 'tarjeta'; continue }
    const k = meses.find(m => num(tarjeta.financiacionPorMes[m]?.[campo]) > 0)
    if (k) { out[campo] = num(tarjeta.financiacionPorMes[k][campo]); out.origen[campo] = 'historico'; out.mesHistorico = k }
  }
  return out
}

/** Lo que se guarda en la tarjeta como sus condiciones (manual / contrato). */
export function condicionesDeTasa({ tna, tnaPunitoria, tea, cft, tem, origen = 'manual', observaciones = '' }) {
  return {
    tasaFinanciacion: num(tna) || null, tasaPunitoria: num(tnaPunitoria) || null,
    tea: num(tea) || null, cft: num(cft) || null, tasaMensual: num(tem) || null,
    baseCalculo: 'saldo', diasBase: 365, metodologiaCalculo: 'interes_simple_diario',
    fechaInicioInteres: 'vencimiento', reglasInteres: 'punitorio_sobre_minimo_impago',
    origen, observaciones: String(observaciones || ''),
  }
}

/** Evolución de TNA, punitoria y CFT entre los resúmenes con dato. Sin dos datos, no hay variación. */
export function evolucionTasas(tarjeta, hasta) {
  const fpm = tarjeta?.financiacionPorMes || {}
  const out = {}
  for (const campo of ['tna', 'tnaPunitoria', 'cft']) {
    const serie = Object.keys(fpm).filter(k => (!hasta || k <= hasta) && num(fpm[k]?.[campo]) > 0).sort()
      .map(k => ({ mes: k, valor: num(fpm[k][campo]) }))
    if (!serie.length) { out[campo] = null; continue }
    const actual = serie[serie.length - 1], anterior = serie[serie.length - 2] || null
    out[campo] = { actual: actual.valor, mesActual: actual.mes, serie,
                   ...(anterior ? { anterior: anterior.valor, mesAnterior: anterior.mes, variacionPP: r2(actual.valor - anterior.valor) } : {}) }
  }
  return out
}

// ── Cargos ya cobrados ─────────────────────────────────────────────────────

export const TIPOS_CARGO = [
  { id: 'compensatorios', label: '📈 Intereses compensatorios' },
  { id: 'punitorios',     label: '⏰ Intereses punitorios / mora' },
  { id: 'iva',            label: '🧾 IVA' },
  { id: 'sellos',         label: '🏛️ Sellos' },
  { id: 'comisiones',     label: '🏦 Comisiones y mantenimiento' },
  { id: 'otros',          label: '📎 Otros cargos' },
]

/** De qué tipo es un cargo, por lo que dice el renglón del banco. */
export function clasificarCargo(concepto) {
  const t = String(concepto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (/\biva\b|percep/.test(t)) return 'iva'
  if (/sellos/.test(t)) return 'sellos'
  if (/punit|mora/.test(t)) return 'punitorios'
  if (/interes|financ/.test(t)) return 'compensatorios'
  if (/comisi|manten|turbo|renovaci|administr|seguro|servicio|membres|emision/.test(t)) return 'comisiones'
  return 'otros'
}

/** Los cargos de un resumen agrupados por tipo. Son HISTORIA: no se suman a la simulación. */
export function cargosAgrupados(tarjeta, comprobantes, mes) {
  const { items, total } = cargosDelResumen(tarjeta, comprobantes, mes)
  const grupos = TIPOS_CARGO.map(tc => {
    const its = items.filter(x => clasificarCargo(x.concepto) === tc.id)
    return { ...tc, items: its, total: r2(its.reduce((a, x) => a + x.monto, 0)) }
  }).filter(g => g.items.length)
  return { total, grupos }
}

// ── Historial ──────────────────────────────────────────────────────────────

/**
 * Los últimos `meses` resúmenes de la tarjeta: total, mínimo, pagado, cuándo se
 * pagó, atraso, cargos por tipo y lo que quedó financiado. Más los indicadores:
 * cuánto se fue en intereses, punitorios y cargos, y cuánto se financió.
 */
export function historialTarjeta(tarjeta, comprobantes = [], { hasta, meses = 6 } = {}) {
  if (!tarjeta || !hasta) return { filas: [], indicadores: null }
  const filas = []
  for (let i = 0; i < meses; i++) {
    const mes = sumarMeses(hasta, -i)
    const total = totalDelResumen(tarjeta, comprobantes, mes)
    const pagos = (comprobantes || []).filter(c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
      && c.cuenta_destino_id === tarjeta.id && mesDelPago(c) === mes)
    const pagado = r2(pagos.reduce((a, c) => a + num(c.monto), 0))
    const cargos = cargosAgrupados(tarjeta, comprobantes, mes)
    if (!(total > 0) && !pagado && !cargos.total) continue
    const fin = financiacionDe(tarjeta, mes)
    const f = fechasResumen(mes, tarjeta.diaCierre, tarjeta.diaVencimiento, tarjeta.fechasResumenOverride?.[mes])
    const vence = fin?.vencimiento || dateAIso(f?.vence)
    const ultimoPago = pagos.map(c => c.fecha).filter(Boolean).sort().pop() || null
    const de = (id) => cargos.grupos.find(g => g.id === id)?.total || 0
    filas.push({
      mes, total, minimo: pagoMinimoDe(tarjeta, mes) || num(fin?.minimo), pagado, vence, ultimoPago,
      diasAtraso: vence && ultimoPago ? calcularDiasAtraso(vence, ultimoPago) : null,
      intereses: de('compensatorios'), punitorios: de('punitorios'),
      otrosCargos: r2(cargos.total - de('compensatorios') - de('punitorios')),
      cargos: cargos.total, financiado: pagado > 0 || total > 0 ? calcularSaldoFinanciado(total, pagado) : 0,
    })
  }
  const suma = (k) => r2(filas.reduce((a, f) => a + num(f[k]), 0))
  return { filas, indicadores: filas.length ? {
    intereses: suma('intereses'), punitorios: suma('punitorios'), cargos: suma('otrosCargos'),
    financiado: suma('financiado'), resumenes: filas.length,
  } : null }
}

// ── Validaciones ───────────────────────────────────────────────────────────

/** Lo que no cierra. Se avisa al lado del dato; NUNCA se corrige solo. */
export function validarResumen({ total, minimo, pago, tna, tnaPunitoria, vence, fechaPago, cierre, moneda }) {
  const v = []
  const fechaOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && diasEntre('2000-01-01', s) !== null
  if (!(num(total) > 0)) v.push({ campo: 'total', texto: 'El total del resumen está vacío o en cero.' })
  if (!fechaOk(vence)) v.push({ campo: 'vence', texto: 'El vencimiento no es una fecha válida.' })
  if (!(num(minimo) > 0)) v.push({ campo: 'minimo', texto: 'El resumen no tiene pago mínimo: no se puede saber si hay mora.', leve: true })
  else if (num(minimo) > num(total) && num(total) > 0) v.push({ campo: 'minimo', texto: 'El mínimo es mayor que el total.' })
  if (num(pago) > num(total) && num(total) > 0) v.push({ campo: 'pago', texto: 'Lo que pagás es más que el total del resumen.' })
  if (num(tna) < 0) v.push({ campo: 'tna', texto: 'La TNA no puede ser negativa.' })
  else if (!(num(tna) > 0)) v.push({ campo: 'tna', texto: 'El resumen no tiene tasa: sin TNA no se puede estimar el costo.', leve: true })
  if (num(tnaPunitoria) < 0) v.push({ campo: 'tnaPunitoria', texto: 'La tasa punitoria no puede ser negativa.' })
  if (cierre && fechaOk(fechaPago) && fechaPago < cierre) v.push({ campo: 'fechaPago', texto: 'La fecha de pago es anterior al cierre del resumen.' })
  if (moneda && moneda !== 'ARS') v.push({ campo: 'moneda', texto: `La tarjeta está en ${moneda}: el cálculo usa los montos tal cual, sin convertir.` })
  return v
}

// ── Decisión ───────────────────────────────────────────────────────────────

/**
 * 🧠 ¿Qué conviene hacer? — frases con números, solo de los datos cargados. No
 * sabe cuánta plata tenés ni cuánto ganás: no dice "podés", dice cuánto cuesta.
 */
export function decisionDePago({ escenario, escenarios = [], atraso = null, fmt = (n) => String(n) }) {
  const e = escenario
  if (!e || e.estado === ESTADOS.DATOS_INSUFICIENTES) return ['Completá el total y el vencimiento del resumen para analizarlo.']
  const L = []
  const ap = (n) => `≈ ${fmt(redondearEstimado(n))}`
  if (e.estado === ESTADOS.EN_TERMINO_TOTAL) L.push(`Si pagás ${fmt(e.pagado)} antes del vencimiento, cancelás el resumen: no financiás nada y no hay intereses.`)
  else if (e.enTermino) {
    if (e.minimo > 0 && e.pagado >= e.minimo - 1) L.push(`Si pagás ${fmt(e.pagado)} antes del vencimiento, cubrís el mínimo y financiás ${ap(e.financiado)}.`)
    else if (e.minimo > 0) L.push(`Si pagás ${fmt(e.pagado)} antes del vencimiento, NO cubrís el mínimo (${fmt(e.minimo)}): entrás en mora y financiás ${ap(e.financiado)}.`)
    else L.push(`Si pagás ${fmt(e.pagado)} antes del vencimiento, financiás ${ap(e.financiado)}. Sin el mínimo cargado no se puede saber si hay mora.`)
  } else L.push(`Pagando ${fmt(e.pagado)} ${e.dias} días después del vencimiento estás en mora: el mínimo no estaba cubierto al vencer.`)
  if (e.sinTasa) { L.push('Sin la TNA del resumen no se puede estimar cuánto cuesta.'); return L }
  if (e.costoFinanciero > 0) L.push(`Financiar así cuesta ${ap(e.costoFinanciero)} entre intereses e impuestos (${ap(e.compensatorio)} de interés compensatorio${e.punitorio > 0 ? ` y ${ap(e.punitorio)} de punitorio` : ''}).`)
  if (atraso && atraso.costoAtraso > 0) L.push(`Esperar ${atraso.dias} días suma ${ap(atraso.costoAtraso)} más.`)
  const total = escenarios.find(x => x.id === 'total'), mora = escenarios.find(x => x.id === 'mora')
  if (total && e.costoFinanciero > 0) L.push(`Pagar el total en fecha cuesta ${fmt(0)} de intereses: ${ap(e.costoFinanciero)} menos que esta opción.`)
  if (mora && mora.costoFinanciero > 0 && e.estado !== ESTADOS.SIN_PAGO) L.push(`No cubrir el mínimo costaría ${ap(mora.costoFinanciero)}.`)
  return L
}

export { totalDelResumen, cargosDelResumen, diasEntre }
