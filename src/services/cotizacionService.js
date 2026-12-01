// src/services/cotizacionService.js
// v2.102.0: cotizaciones de monedas extranjeras para valuar el ahorro en pesos.
// Fuente: dolarapi.com (gratuita, sin API key). Si falla, se usa la última
// cotización de una compra registrada en la app o un valor manual guardado.

const ENDPOINTS = {
  USD: 'https://dolarapi.com/v1/dolares/blue',
  EUR: 'https://dolarapi.com/v1/cotizaciones/eur',
}

const LS_KEY = 'gf_cotizaciones_manuales'

/** Cotizaciones guardadas a mano por el usuario: { USD: 1500, EUR: 1600 } */
export function cotizacionesManuales() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}') } catch { return {} }
}

export function guardarCotizacionManual(moneda, valor) {
  const map = cotizacionesManuales()
  if (valor > 0) map[moneda] = valor
  else delete map[moneda]
  try { localStorage.setItem(LS_KEY, JSON.stringify(map)) } catch {}
}

/**
 * Trae la cotización de venta de una moneda desde dolarapi.
 * Devuelve { valor, fecha } o null si falla.
 */
export async function traerCotizacion(moneda) {
  const url = ENDPOINTS[moneda]
  if (!url) return null
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    const valor = Number(data.venta) || Number(data.compra) || 0
    if (!valor) return null
    return { valor, fecha: data.fechaActualizacion || null }
  } catch {
    return null
  }
}

/**
 * Última cotización usada en una compra de moneda extranjera registrada
 * en la app (campo tipo_cambio de una transferencia con conversión).
 */
export function ultimaCotizacionPropia(comprobantes, moneda) {
  let mejor = null
  comprobantes.forEach(c => {
    if (c.moneda_destino !== moneda || !(Number(c.tipo_cambio) > 0)) return
    if (!mejor || String(c.fecha || '') > String(mejor.fecha || '')) mejor = c
  })
  return mejor ? { valor: Number(mejor.tipo_cambio), fecha: mejor.fecha } : null
}
