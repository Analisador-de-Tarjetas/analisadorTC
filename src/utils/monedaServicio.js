// src/utils/monedaServicio.js
// v2.251.0: un cargo puede estar en una moneda y pagarse desde una cuenta en
// otra. Spotify te cobra USD 11,99; vos comprás dólares y pagás de la cuenta en
// dólares, o lo pagás en pesos al cambio del día.
//
// La regla de oro: el `monto` del comprobante va SIEMPRE en la moneda de la
// cuenta que pagó — es lo que `impactoEnCuenta` resta del saldo. Lo que te
// cobraron de verdad queda aparte en `monto_original` + `moneda_original` +
// `tipo_cambio`, para que el histórico del servicio siga siendo comparable
// (USD 11,99 este mes contra USD 11,99 el que viene, no contra $16.186).

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** La moneda en la que te COBRAN: la del cargo, o la del servicio. */
export function monedaDelCargo(pendiente, servicio) {
  return pendiente?.moneda || servicio?.moneda || 'ARS'
}

/**
 * La moneda en la que te cobraron un pago ya hecho. Los pagos convertidos
 * guardan `monto` en pesos pero `moneda_original` dice USD — para el histórico
 * del servicio manda esta última.
 */
export function monedaDelPago(comprobante) {
  return comprobante?.moneda_original || comprobante?.moneda || 'ARS'
}

/** Y cuánto te cobraron, en esa moneda. */
export function montoDelPago(comprobante) {
  return num(comprobante?.monto_original) || num(comprobante?.monto)
}

/**
 * Pasa un monto de la moneda del cargo a la de la cuenta que paga.
 * El tipo de cambio se expresa SIEMPRE como "cuántos pesos vale 1 dólar" —
 * es como se piensa acá, y evita tener que cargar 0,00074.
 * Devuelve null si falta el tipo de cambio.
 */
function convertirMonto(monto, monedaCargo, monedaCuenta, tipoCambio) {
  const m = num(monto)
  if (monedaCargo === monedaCuenta) return r2(m)
  const tc = num(tipoCambio)
  if (tc <= 0) return null
  if (monedaCuenta === 'ARS') return r2(m * tc)   // USD 11,99 × 1350 → pesos
  if (monedaCargo  === 'ARS') return r2(m / tc)   // $16.186 ÷ 1350 → dólares
  return r2(m * tc)                                // USD→EUR: el cambio es directo
}

/**
 * Arma los campos de plata del comprobante de un pago.
 *
 *   armarMontosDelPago({ montoCargo: 11.99, monedaCargo: 'USD',
 *                        monedaCuenta: 'ARS', tipoCambio: 1350 })
 *   → { ok: true, monto: 16186.5, moneda: 'ARS',
 *       monto_original: 11.99, moneda_original: 'USD', tipo_cambio: 1350 }
 */
export function armarMontosDelPago({ montoCargo, monedaCargo = 'ARS', monedaCuenta = 'ARS', tipoCambio = 0 }) {
  const m = num(montoCargo)
  if (m <= 0) return { ok: false, error: 'Ingresá el monto' }

  if (monedaCargo === monedaCuenta) {
    return { ok: true, hayConversion: false, monto: r2(m), moneda: monedaCuenta }
  }

  const convertido = convertirMonto(m, monedaCargo, monedaCuenta, tipoCambio)
  if (convertido === null) {
    return { ok: false, error: `Poné a cuánto tomaste el ${monedaCargo === 'ARS' ? monedaCuenta : monedaCargo}` }
  }
  if (convertido <= 0) return { ok: false, error: 'El monto convertido da cero' }

  return {
    ok: true,
    hayConversion: true,
    monto:  convertido,
    moneda: monedaCuenta,
    // lo que te cobraron de verdad, para el histórico del servicio
    monto_original:  r2(m),
    moneda_original: monedaCargo,
    tipo_cambio:     num(tipoCambio),
  }
}

/**
 * Totales de una lista de pendientes, separados por moneda. Sumar USD y pesos
 * en un solo número daría cualquier cosa, así que nunca se mezclan.
 * `importes` recibe cada pendiente y devuelve el monto que rige hoy.
 */
export function totalesPorMoneda(pendientes = [], servicio = null, importeDe = (p) => num(p.monto)) {
  const acc = {}
  pendientes.forEach(p => {
    const mo = monedaDelCargo(p, servicio)
    acc[mo] = r2((acc[mo] || 0) + num(importeDe(p)))
  })
  return acc
}

/** "USD 11,99 + $4.500" — para mostrar un total que tiene dos monedas. */
export function labelTotales(totales, formatear) {
  const monedas = Object.keys(totales).filter(m => num(totales[m]) !== 0)
  if (monedas.length === 0) return formatear(0, 'ARS')
  return monedas.map(m => formatear(totales[m], m)).join(' + ')
}
