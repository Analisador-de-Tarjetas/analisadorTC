// src/utils/tarjetaDolares.js
// v3.20.0: 💵 LOS DÓLARES DE UNA TARJETA EN PESOS.
//
// Como en el resumen del banco: la tarjeta tiene un saldo en pesos y otro en
// dólares, y NUNCA se mezclan. Una compra en dólares (ChatGPT, Netflix, una
// app de afuera) queda en dólares. Después pasa una de dos cosas:
//
//   1. 💵 La pagás EN DÓLARES antes del vencimiento (desde una cuenta con
//      dólares): se salda en dólares y no hay conversión ni impuestos.
//   2. 🔁 No la pagás en dólares: el resumen la trae CONVERTIDA a pesos (al
//      cambio del banco) y con impuestos aparte (IVA servicios digitales,
//      percepción). Se carga lo que dice el resumen y los dólares quedan
//      saldados por esa conversión.
//
// ⚠️ La compra en dólares ES el gasto (en dólares). La conversión NO es otro
// gasto: es la misma deuda pasada a pesos (va `interna`, cuenta para el
// resumen en pesos pero no para el gasto). Lo que sí es gasto nuevo son los
// IMPUESTOS de la conversión: plata que no existía en la compra.
//
// El resumen en pesos no ve nada de esto salvo la conversión y sus impuestos:
// `cuotasDelGasto` filtra por moneda (utils/tarjetas.js).
import { cuotasDelGasto, fechasResumen, dateAIso, sumarMeses } from './tarjetas'
import { calcularImpuestos, IMPUESTOS_AL_PAGO } from './servicios/impuestosAlPago'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100

export const MONEDA_DOLARES = 'USD'

/** ¿Es una compra en dólares de ESTA tarjeta? */
export const esCompraEnDolares = (c, tarjeta) =>
  c?.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta?.id && (c.moneda || tarjeta?.moneda || 'ARS') === MONEDA_DOLARES
    && (tarjeta?.moneda || 'ARS') !== MONEDA_DOLARES

/** Un pago en dólares de la tarjeta (sale de una cuenta con dólares). */
export const esPagoEnDolares = (c, tarjeta) =>
  !!c?.pago_dolares_tarjeta && c.cuenta_destino_id === tarjeta?.id

/** Los dólares que el resumen pasó a pesos (el crédito en USD). */
export const esConversionEnDolares = (c, tarjeta) =>
  !!c?.conversion_dolares_tarjeta && c.moneda === MONEDA_DOLARES && c.cuenta_destino_id === tarjeta?.id

/** Las fechas del resumen de un mes (cierre y vencimiento), en ISO. */
export function fechasDelResumen(tarjeta, mes) {
  const f = tarjeta ? fechasResumen(mes, tarjeta.diaCierre, tarjeta.diaVencimiento, (tarjeta.fechasResumenOverride || {})[mes]) : null
  return { cierre: f?.cierre ? dateAIso(f.cierre) : null, vence: f?.vence ? dateAIso(f.vence) : null }
}

/**
 * LOS DÓLARES DE LA TARJETA, resumen por resumen.
 * @returns { resumenes: [{ mes, cierre, vence, consumos, total, pagado, convertido,
 *            pendiente, pagos, conversiones, estado }], pendiente, hay }
 *   estado: 'saldado' | 'antesDelCierre' (todavía se puede pagar en dólares sin
 *           que entre el próximo cierre) | 'aPagar' (cerró: se paga hasta el
 *           vencimiento) | 'vencido'
 */
export function dolaresDeLaTarjeta(tarjeta, comprobantes = [], hoy = '') {
  if (!tarjeta?.id || (tarjeta.moneda || 'ARS') === MONEDA_DOLARES) return { resumenes: [], pendiente: 0, hay: false }
  const porMes = new Map()
  const de = (mes) => {
    if (!porMes.has(mes)) porMes.set(mes, { mes, consumos: [], total: 0, pagado: 0, convertido: 0, pagos: [], conversiones: [] })
    return porMes.get(mes)
  }
  for (const c of comprobantes || []) {
    if (esCompraEnDolares(c, tarjeta)) {
      for (const q of cuotasDelGasto(c, tarjeta, { moneda: MONEDA_DOLARES })) {
        const r = de(q.mesVence)
        r.consumos.push({ comp: c, monto: r2(q.montoCuota), k: q.k, n: q.n })
        r.total = r2(r.total + q.montoCuota)
      }
    } else if (esPagoEnDolares(c, tarjeta) && c.resumen_mes) {
      const r = de(c.resumen_mes)
      r.pagos.push(c); r.pagado = r2(r.pagado + num(c.monto))
    } else if (esConversionEnDolares(c, tarjeta) && c.resumen_mes) {
      const r = de(c.resumen_mes)
      r.conversiones.push(c); r.convertido = r2(r.convertido + num(c.monto))
    }
  }
  const resumenes = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes)).map(r => {
    const pendiente = r2(Math.max(r.total - r.pagado - r.convertido, 0))
    const { cierre, vence } = fechasDelResumen(tarjeta, r.mes)
    const estado = pendiente <= 0.009 ? 'saldado'
      : cierre && hoy && hoy <= cierre ? 'antesDelCierre'
      : vence && hoy && hoy > vence ? 'vencido'
      : 'aPagar'
    return { ...r, pendiente, cierre, vence, estado }
  })
  const pendiente = r2(resumenes.reduce((s, r) => s + r.pendiente, 0))
  return { resumenes, pendiente, hay: resumenes.length > 0 }
}

/**
 * 💵 EL PAGO EN DÓLARES: sale de una cuenta con dólares y salda ese resumen en
 * dólares. Es un movimiento entre tus cuentas (interna): no es gasto (el gasto
 * fue la compra). NO lleva `pago_resumen_tarjeta`: ese es el pago en pesos, y
 * sumarlo ahí mezclaría dólares con pesos.
 */
export function pagoEnDolares({ tarjeta, cuenta, monto, fecha, hora = '', mes }) {
  return {
    tipo: 'transferencia_enviada',
    interna: true,
    pago_dolares_tarjeta: true,
    resumen_mes: mes,
    moneda: MONEDA_DOLARES,
    monto: r2(num(monto)),
    fecha, hora,
    cuenta_origen_id: cuenta.id,
    cuenta_destino_id: tarjeta.id,
    emisor: cuenta.nombre || '',
    receptor: tarjeta.nombre || '',
    banco_origen: cuenta.banco || '',
    categoria: 'interno',
    concepto: `Pago en dólares del resumen de ${tarjeta.nombre || 'la tarjeta'}`,
  }
}

/** La fecha para que un cargo caiga en el resumen de `mes`: su cierre (o el 15 del mes anterior). */
export function fechaEnElResumen(tarjeta, mes) {
  return fechasDelResumen(tarjeta, mes).cierre || `${sumarMeses(mes, -1)}-15`
}

/**
 * 🔁 EL RESUMEN TRAJO LOS DÓLARES EN PESOS. Tres cosas, atadas por `conversion_id`:
 *   1. el crédito en dólares: los US$ quedan saldados (no salió plata de ningún lado)
 *   2. el cargo en pesos, en ESE resumen: la misma deuda, ahora en pesos (interna:
 *      el gasto ya es la compra)
 *   3. los impuestos (IVA servicios digitales, percepción), cada uno su cargo: ESTOS sí son gasto
 * @param pesos  lo que el resumen cobró por los dólares (sin impuestos)
 * @param impuestos  ids de IMPUESTOS_AL_PAGO, o [{ id, monto }] si el resumen dice otro número
 * @returns { conversionId, docs: [credito, cargo, ...impuestos] }
 */
export function conversionAPesos({ tarjeta, mes, dolares, pesos, impuestos = [], id = null }) {
  const conversionId = id || `conv_${tarjeta.id}_${mes}_${Date.now().toString(36)}`
  const fecha = fechaEnElResumen(tarjeta, mes)
  const usd = r2(num(dolares))
  const ars = r2(num(pesos))
  const cambio = usd > 0 ? r2(ars / usd) : null
  const credito = {
    tipo: 'otro', interna: true, conversion_dolares_tarjeta: true, conversion_id: conversionId,
    resumen_mes: mes, moneda: MONEDA_DOLARES, monto: usd, fecha,
    cuenta_destino_id: tarjeta.id, receptor: tarjeta.nombre || '', emisor: 'Conversión del resumen',
    categoria: 'interno', tipo_personalizado: 'Dólares pasados a pesos',
    concepto: `US$ ${usd} del resumen de ${mes} pasados a pesos${cambio ? ` (a $${cambio} por dólar)` : ''}`,
  }
  const cargo = {
    tipo: 'pago_tarjeta', cuotas: 1, interna: true, conversion_dolares_tarjeta: true, conversion_id: conversionId,
    moneda: 'ARS', monto: ars, fecha, cuenta_origen_id: tarjeta.id,
    moneda_original: MONEDA_DOLARES, monto_original: usd,
    emisor: tarjeta.nombre || '', receptor: 'Consumos en dólares (en pesos)', categoria: 'interno',
    concepto: `US$ ${usd} convertidos por el banco${cambio ? ` a $${cambio}` : ''}`,
  }
  const lineas = impuestos.length && typeof impuestos[0] === 'object'
    ? impuestos.map(x => ({ ...IMPUESTOS_AL_PAGO.find(i => i.id === x.id), monto: r2(num(x.monto)) })).filter(x => x.id && x.monto > 0)
    : calcularImpuestos(ars, impuestos).lineas
  const cargosImp = lineas.map(x => ({
    tipo: 'pago_tarjeta', cuotas: 1, conversion_id: conversionId,
    moneda: 'ARS', monto: x.monto, fecha, cuenta_origen_id: tarjeta.id,
    emisor: tarjeta.nombre || '', receptor: x.nombre, categoria: 'impuestos',
    ...(x.finalidad === 'financiero' ? { finalidad: 'financiero' } : {}),
    concepto: `${x.nombre} — ${x.pct}% de los dólares pasados a pesos`,
    impuesto_al_pago: x.id, impuesto_pct: x.pct, impuesto_base: ars,
  }))
  return { conversionId, cambio, docs: [credito, cargo, ...cargosImp],
    totalPesos: r2(ars + cargosImp.reduce((s, x) => s + x.monto, 0)) }
}

/** Las cuentas desde las que se pueden pagar dólares (tienen saldo en USD). */
export const cuentasConDolares = (cuentas = []) => (cuentas || []).filter(c =>
  c?.tipo !== 'tarjeta_credito' && ((c.moneda || 'ARS') === MONEDA_DOLARES || (c.monedasExtra || []).includes(MONEDA_DOLARES)))
