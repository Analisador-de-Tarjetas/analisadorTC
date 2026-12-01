// src/utils/pantallaLazy.js
//
// v2.463.0: "Failed to fetch dynamically imported module".
//
// ESTE NO ES UN ERROR DEL CÓDIGO, y por eso ningún control del build lo podía
// cazar: al compilar estaba todo bien.
//
// Pasa así. Cada pantalla viaja en su propio archivo con el contenido en el
// nombre: `AdminPage-9r-kANIb.js`. Tenés la app abierta con la versión de hace
// un rato; publico una nueva; el archivo de Admin cambió y ahora se llama
// `AdminPage-OTRO.js`. Tocás Admin: la app que está corriendo —que es la
// vieja— pide el nombre viejo, que en el servidor ya no existe. 404, la
// promesa se rechaza y salta la pantalla roja.
//
// No hay forma de evitarlo del lado del build: el error nace de tener DOS
// versiones a la vez, la que quedó corriendo y la que está publicada. Lo que
// sí se puede es que no se note. Cuando el pedazo que falta es porque hay
// versión nueva, la app se recarga sola y entra a la pantalla que pediste, ya
// actualizada. La única señal es medio segundo de "Actualizando…".
//
// El seguro contra el bucle: se recarga UNA vez por minuto como mucho. Si
// después de recargar sigue faltando, entonces sí es un problema de verdad y
// tiene que verse.
import { lazy } from 'react'

/**
 * Los textos con los que cada navegador dice "no pude bajar ese pedazo".
 * Chrome/Android: "Failed to fetch dynamically imported module".
 * Firefox: "error loading dynamically imported module".
 * Safari: "Importing a module script failed".
 * Vite, cuando falla el precargado del CSS: "Unable to preload CSS".
 */
const SENIALES = [
  'failed to fetch dynamically imported module',
  'error loading dynamically imported module',
  'importing a module script failed',
  'unable to preload css',
  'failed to load module script',
]

export function esErrorDeVersionNueva(err) {
  const txt = `${err?.message || err || ''}`.toLowerCase()
  return SENIALES.some(s => txt.includes(s))
}

const CLAVE = 'gf_recarga_por_version'
const VENTANA_MS = 60_000

/** sessionStorage, que en modo privado o con las cookies bloqueadas explota. */
function almacenSeguro() {
  try {
    if (typeof sessionStorage === 'undefined') return null
    return sessionStorage
  } catch { return null }
}

/**
 * ¿Se puede recargar? Deja constancia para no entrar en bucle: si la última
 * recarga por este motivo fue hace menos de un minuto, contesta que no.
 * Sin sessionStorage (modo privado) se permite una sola vez por carga de
 * página, que es lo mismo que puede garantizar sin memoria.
 */
let recargadoEnEstaCarga = false
export function marcarRecarga(ahora = Date.now(), almacen = almacenSeguro()) {
  if (!almacen) {
    if (recargadoEnEstaCarga) return false
    recargadoEnEstaCarga = true
    return true
  }
  try {
    const previo = Number(almacen.getItem(CLAVE)) || 0
    if (previo && ahora - previo < VENTANA_MS) return false
    almacen.setItem(CLAVE, String(ahora))
    return true
  } catch { return true }
}

const recargarPagina = () => { try { window.location.reload() } catch {} }

/** v2.855.0: ¿el teléfono dice que no hay red? (undefined/true = hay, o no se sabe) */
export const sinSenal = () => {
  try { return typeof navigator !== 'undefined' && navigator.onLine === false } catch { return false }
}

/**
 * Envuelve el `import()` de una pantalla: reintenta una vez y, si el pedazo
 * sigue sin aparecer porque hay versión nueva, recarga.
 *
 * Devuelve una promesa que NUNCA se resuelve cuando decide recargar: la página
 * se está yendo igual, y así Suspense se queda mostrando "Actualizando…" en vez
 * de parpadear un error un instante antes de irse.
 */
export function cargarConReintento(importar, opciones = {}) {
  const {
    recargar = recargarPagina,
    ahora = () => Date.now(),
    almacen,
    offline = sinSenal,
  } = opciones

  return async () => {
    try {
      return await importar()
    } catch (err) {
      if (!esErrorDeVersionNueva(err)) throw err
      // Segundo intento: pudo ser un corte de señal justo en ese pedido, y en
      // ese caso recargar sería peor (te saca de donde estabas por nada).
      try { return await importar() } catch { /* sigue abajo */ }
      // v2.855.0: sin señal, recargar no trae nada: la pantalla no está en el
      // teléfono y la red no la va a dar. Se deja el error, que el cartel dice
      // "sin señal" (ErrorBoundary), en vez de recargar y quemar el seguro de
      // un minuto para cuando vuelva la señal.
      if (offline()) throw err
      if (marcarRecarga(ahora(), almacen === undefined ? almacenSeguro() : almacen)) {
        recargar()
        return new Promise(() => {})
      }
      throw err
    }
  }
}

/** `lazy()` con la red puesta. Se usa igual: pantalla(() => import('...')). */
export const pantalla = (importar) => lazy(cargarConReintento(importar))

/**
 * Vite avisa aparte cuando falla el PRECARGADO de un pedazo (el
 * `<link rel="modulepreload">` que dispara al pasar el dedo por un botón, antes
 * de que toques nada). Ese error no pasa por ningún `import()` nuestro, así que
 * hay que escucharlo: es la misma situación y merece la misma recarga.
 */
export function vigilarPrecargaFallida(opciones = {}) {
  const { recargar = recargarPagina, ventana = typeof window === 'undefined' ? null : window } = opciones
  if (!ventana?.addEventListener) return () => {}
  const onFallo = (e) => {
    e.preventDefault?.()
    if (marcarRecarga()) recargar()
  }
  ventana.addEventListener('vite:preloadError', onFallo)
  return () => ventana.removeEventListener('vite:preloadError', onFallo)
}
