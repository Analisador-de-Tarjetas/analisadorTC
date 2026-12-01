// src/utils/redondeoPago.js
//
// v2.858.0: 🪙 EL PAGO DEL RESUMEN QUE NO DA JUSTO.
//
// "Tendría que estar contemplado que pueda redondear el pago por una pequeña
// diferencia anterior arrastrada o que el banco redondeó."
//
// Dos casos, los dos de centavos o pocos pesos:
//
//  - PAGÁS DE MENOS: el banco redondeó para abajo ($1.344.703 contra
//    $1.344.703,23). Sin decir nada, la app lo dejaba como pago parcial y los
//    23 centavos quedaban "faltan" para siempre. Se puede dar por saldado: se
//    guarda la diferencia como un crédito del resumen (`credito_resumen`, el
//    mismo mecanismo de los reintegros), así el total baja y TODAS las
//    pantallas lo ven saldado sin enterarse de nada nuevo.
//
//  - PAGÁS DE MÁS: el banco sumó lo que había quedado del resumen anterior. Se
//    puede decir que ese pedazo era del anterior: el pago se guarda partido,
//    cada parte con SU `resumen_mes`, y los dos resúmenes quedan saldados.
//
// ⚠️ Nunca se aplica solo: se ofrece cuando la diferencia es chica y lo decide
// quien paga. Una diferencia grande no es redondeo, es un pago parcial.
import { cuotasDelGasto, creditosDelResumen, refinanciadoDelResumen, mesDelPago, mesLabel } from './tarjetas'

const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100

/** Hasta cuánto es "redondeo": 1% de lo que se paga, con techo de $500 y piso de $1. */
export const TOLERANCIA_REDONDEO = { pct: 0.01, techo: 500, piso: 1 }

export function esDiferenciaChica(dif, base) {
  const d = r2(dif)
  if (d <= 0) return false
  const { pct, techo, piso } = TOLERANCIA_REDONDEO
  return d <= Math.max(piso, Math.min(techo, Math.abs(Number(base) || 0) * pct))
}

/**
 * Cuánto vence en un resumen, cuánto se pagó y cuánto falta. Es la cuenta que
 * hacía el modal de pago, para poder pedírsela también al resumen anterior.
 */
export function estadoDelResumen(comprobantes = [], tarjeta, mes) {
  if (!tarjeta || !mes) return { total: 0, pagado: 0, refinanciado: 0, falta: 0, consumos: 0, credito: 0 }
  const consumos = comprobantes
    .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
    .flatMap(c => cuotasDelGasto(c, tarjeta))
    .filter(q => q.mesVence === mes)
    .reduce((s, q) => s + q.montoCuota, 0)
  const credito = creditosDelResumen(comprobantes, tarjeta.id, mes).total
  const total = Math.max(0, consumos - credito)
  const pagado = comprobantes
    .filter(c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
              && c.cuenta_destino_id === tarjeta.id && mesDelPago(c) === mes)
    .reduce((s, c) => s + (Number(c.monto) || 0), 0)
  const refinanciado = refinanciadoDelResumen(comprobantes, tarjeta.id, mes).total
  return { total: r2(total), pagado: r2(pagado), refinanciado: r2(refinanciado),
           falta: r2(Math.max(total - pagado - refinanciado, 0)),
           consumos: r2(consumos), credito: r2(credito) }
}

/**
 * ¿Este pago tiene una diferencia de redondeo para ofrecer?
 * @returns { tipo: 'falta', dif } — pagás de menos por poco
 *        | { tipo: 'anterior', dif, mes } — pagás de más por lo que quedó del anterior
 *        | { tipo: 'sobra', dif } — pagás de más por poco y no hay nada anterior
 *        | null
 */
export function diferenciaDelPago({ falta, pagando, faltaAnterior = 0, mesAnterior = null }) {
  const p = r2(pagando), f = r2(falta)
  if (p <= 0) return null
  if (p < f) {
    const dif = r2(f - p)
    return esDiferenciaChica(dif, f) ? { tipo: 'falta', dif } : null
  }
  if (p > f) {
    const dif = r2(p - f)
    const ant = r2(faltaAnterior)
    // Lo de más es lo que quedó del anterior (con su propio redondeo encima)
    if (ant > 0 && mesAnterior && Math.abs(dif - ant) <= Math.max(1, ant * 0.01)) {
      return { tipo: 'anterior', dif: ant, mes: mesAnterior }
    }
    return esDiferenciaChica(dif, f) ? { tipo: 'sobra', dif } : null
  }
  return null
}

/** El crédito que da por saldado un resumen pagado de menos por redondeo. */
export function creditoDeRedondeo({ tarjeta, mes, dif, fecha, hora }) {
  return {
    tipo:              'transferencia_recibida',
    monto:             r2(dif),
    moneda:            tarjeta.moneda || 'ARS',
    fecha,
    hora,
    emisor:            `Redondeo ${tarjeta.nombre}`,
    receptor:          tarjeta.nombre,
    categoria:         'otro',
    cuenta_destino_id: tarjeta.id,
    credito_resumen:   true,
    resumen_mes:       mes,
    redondeo_resumen:  true,
    interna:           true,       // no es plata que entró al hogar
    ajuste_saldo:      true,
    concepto:          `Redondeo del pago del resumen de ${mesLabel(mes)} de ${tarjeta.nombre}`,
  }
}

/**
 * Parte el pago en dos cuando un pedazo era lo que quedaba del resumen
 * anterior. La primera parte salda el anterior; la otra es el pago de este.
 */
export function partirPorAnterior(pago, { dif, mes }) {
  const anterior = r2(dif)
  const { pago_minimo: _minimo, ...sinMinimo } = pago   // la diferencia vieja no es "el mínimo"
  return [
    { ...sinMinimo, monto: anterior, resumen_mes: mes,
      concepto: `Diferencia que quedaba del resumen de ${mesLabel(mes)} (pagada con el de ${mesLabel(pago.resumen_mes)})` },
    { ...pago, monto: r2(pago.monto - anterior) },
  ]
}
