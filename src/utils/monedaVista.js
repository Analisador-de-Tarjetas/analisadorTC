// src/utils/monedaVista.js
//
// ─── v2.729.0: VER LOS SALDOS EN PESOS O EN DÓLARES ───
//
// Es una LENTE, no un dato: los saldos se siguen calculando y guardando en su
// moneda, y esto solo decide cómo se muestran. Un saldo en pesos, con la vista
// en dólares, se divide por la cotización; uno que ya está en dólares (o en
// euros) se muestra tal cual — convertirlo dos veces sería inventar.
//
// ⚠️ Sin cotización no hay conversión: se devuelve el monto en su moneda. Un
// "US$ 0" o un número dividido por nada sería peor que no convertir.

/**
 * @param monto   el número en su moneda
 * @param moneda  'ARS' | 'USD' | 'EUR'
 * @param vista   'ARS' | 'USD'
 * @param cotizacion  pesos por dólar (> 0), o null
 * @returns {{ monto: number, moneda: string, convertido: boolean }}
 */
export function aLaVista(monto, moneda = 'ARS', vista = 'ARS', cotizacion = null) {
  const m = Number(monto) || 0
  const mon = moneda || 'ARS'
  if (vista === 'USD' && mon === 'ARS' && Number(cotizacion) > 0) {
    return { monto: Math.round((m / Number(cotizacion)) * 100) / 100, moneda: 'USD', convertido: true }
  }
  return { monto: m, moneda: mon, convertido: false }
}
