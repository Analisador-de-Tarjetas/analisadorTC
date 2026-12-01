// src/utils/cobroEnOtraMoneda.js
// v3.16.0: 💱 TE COBRARON EN OTRA MONEDA.
//
// Pasa con plataformas de afuera (Uber Eats, apps, suscripciones): el precio
// estaba en pesos, pero el cobro llega en dólares y la billetera (AstroPay,
// Mercado Pago…) lo convierte a SU cambio. Terminás pagando más que el precio.
//
// ⚠️ El `monto` del movimiento sigue siendo lo que SALIÓ de la cuenta, en su
// moneda: es lo que mueve el saldo y lo que cuenta como gasto. Esto no lo toca.
// Solo agrega, al lado, lo que permite ver la diferencia:
//   moneda_original  — en qué te cobraron ('USD')
//   monto_original   — cuánto en esa moneda (25,40)
//   monto_esperado   — (opcional) el precio que figuraba, en la moneda de la cuenta
// Son los mismos nombres que ya usan Servicios para un cargo en dólares
// pagado en pesos (`utils/monedaServicio.js`). El tipo de cambio NO se guarda:
// se deduce (monto / monto_original), así nunca queda desactualizado.

const num = (v) => Number(String(v ?? '').replace(',', '.')) || 0
const r2 = (n) => Math.round(n * 100) / 100

export const MONEDAS_COBRO = ['USD', 'EUR', 'BRL', 'CLP', 'UYU']

/**
 * Los campos a guardar (o a borrar) a partir de lo que se cargó.
 * @param cobro  { moneda, original, esperado } — null / sin original = no hay
 * @param monedaCuenta  la moneda en que salió la plata
 * @returns los tres campos; si no hay cobro, nada (o los tres en null con `borrar`)
 */
export function camposCobroMoneda(cobro, monedaCuenta = 'ARS', { borrar = false } = {}) {
  const original = num(cobro?.original)
  if (!cobro?.moneda || !(original > 0) || cobro.moneda === monedaCuenta) {
    // al cargar no se agrega nada; al editar (borrar) se sacan los tres
    return borrar ? { moneda_original: null, monto_original: null, monto_esperado: null } : {}
  }
  const esperado = num(cobro.esperado)
  return { moneda_original: cobro.moneda, monto_original: r2(original), monto_esperado: esperado > 0 ? r2(esperado) : null }
}

/** Lo que el formulario necesita para arrancar desde un movimiento ya guardado. */
export const cobroDesde = (c) => (c?.moneda_original && c.moneda_original !== (c.moneda || 'ARS')
  ? { moneda: c.moneda_original, original: c.monto_original ?? '', esperado: c.monto_esperado ?? '' }
  : null)

/**
 * La lectura: qué cambio te aplicaron y cuánto te costó la conversión.
 *   tipoCambio — pesos (de la cuenta) por unidad de la moneda del cobro
 *   extra      — lo que pagaste de más sobre el precio que figuraba (si se cargó)
 * @returns null si no fue un cobro en otra moneda
 */
export function conversionDelCobro(c, monto = c?.monto) {
  const moneda = c?.moneda_original
  const cuenta = c?.moneda || 'ARS'
  const original = num(c?.monto_original)
  if (!moneda || moneda === cuenta || !(original > 0)) return null
  const pagado = num(monto)
  const esperado = num(c?.monto_esperado)
  const extra = esperado > 0 ? r2(pagado - esperado) : null
  return {
    moneda, original, monedaCuenta: cuenta, pagado,
    tipoCambio: pagado > 0 ? r2(pagado / original) : null,
    esperado: esperado > 0 ? esperado : null,
    // el cambio al que DEBERÍA haber salido, si el precio en pesos era el justo
    cambioDelPrecio: esperado > 0 ? r2(esperado / original) : null,
    extra,
    pct: extra !== null && esperado > 0 ? r2(extra / esperado * 100) : null,
  }
}
