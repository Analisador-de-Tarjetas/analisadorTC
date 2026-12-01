// src/hooks/useMonedaVista.js
//
// v2.729.0: "$ | US$" en Cuentas. Mismo patrón que useOcultarSaldos: una
// preferencia GLOBAL guardada en el teléfono (elegirla en un lado la cambia en
// todos), más la cotización del dólar, que se pide UNA vez por sesión.
//
// La cotización sale de dolarapi (blue, venta). Si no contesta, la última que
// cargaste a mano (Ahorros), y si tampoco hay, la del último cambio de moneda
// registrado. Sin ninguna, el botón de US$ se apaga y lo dice.
import { useState, useEffect, useCallback } from 'react'
import { traerCotizacion, cotizacionesManuales, ultimaCotizacionPropia } from '../services/cotizacionService'

const KEY = 'gf_moneda_vista'
const oyentes = new Set()
let cache = null          // { valor, fecha, fuente }
let pidiendo = null

const leerVista = () => { try { return localStorage.getItem(KEY) === 'USD' ? 'USD' : 'ARS' } catch { return 'ARS' } }

function pedirCotizacion() {
  // En las pruebas no se sale a internet: la cotización la pone el test
  if (import.meta.env?.MODE === 'test') {
    cache = globalThis.__cotizacionPrueba || null
    return Promise.resolve(cache)
  }
  if (cache || pidiendo) return pidiendo
  pidiendo = traerCotizacion('USD').then(r => {
    if (r?.valor) cache = { valor: r.valor, fecha: r.fecha, fuente: 'blue' }
    return cache
  }).finally(() => { pidiendo = null })
  return pidiendo
}

export function useMonedaVista(comprobantes = []) {
  const [vista, setVistaLocal] = useState(leerVista)
  const [online, setOnline] = useState(cache)

  useEffect(() => {
    oyentes.add(setVistaLocal)
    let vivo = true
    pedirCotizacion()?.then(c => { if (vivo) setOnline(c || null) })
    return () => { vivo = false; oyentes.delete(setVistaLocal) }
  }, [])

  const setVista = useCallback((v) => {
    try { localStorage.setItem(KEY, v) } catch { /* sin storage */ }
    oyentes.forEach(fn => fn(v))
  }, [])

  // El respaldo, si dolarapi no contestó
  const manual = Number(cotizacionesManuales()?.USD) || 0
  const propia = !online && !manual ? ultimaCotizacionPropia(comprobantes || [], 'USD') : null
  const cotizacion = online || (manual > 0 ? { valor: manual, fecha: null, fuente: 'manual' } : null)
    || (propia ? { ...propia, fuente: 'propia' } : null)

  return { vista, setVista, cotizacion }
}
