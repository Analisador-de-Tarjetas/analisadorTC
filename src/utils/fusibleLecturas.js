// src/utils/fusibleLecturas.js
//
// ─── v2.728.0: EL FUSIBLE DE LECTURAS ───
//
// El 29/09/2026 el proyecto leyó 1,7 MILLONES de documentos en un día (el tope
// gratis es 50.000), a ~150.000 por hora y también a las 2 de la mañana. Cada
// carga completa de la app son ~1.500 lecturas: eran ~100 cargas por hora, una
// cada 35 segundos, de un dispositivo que quedó abierto y se reconectaba solo.
//
// No se encontró el bucle en el código, así que la defensa no depende de
// encontrarlo: cada dispositivo cuenta sus CARGAS COMPLETAS (la primera
// respuesta del servidor de la colección grande, o una vuelta después de +30
// minutos). Si pasa de LIMITE en una hora, el fusible salta y ese dispositivo
// deja de pedirle datos al servidor: sigue mostrando los del disco (gratis) y
// dice por qué. Se reanuda A MANO — un dispositivo que se recarga solo de
// noche no tiene que volver a encenderse solo.
//
// ⚠️ 10 cargas completas en una hora NO es uso normal: abrir la app, cerrarla y
// volver a los 5 minutos no cuenta (la conexión sigue viva y solo baja lo que
// cambió). Si alguna vez salta usándola de verdad, el umbral se sube acá.
//
// Todo es puro y recibe el almacén: se prueba sin navegador.

export const LIMITE_POR_HORA = 10
const HORA = 60 * 60 * 1000
const KEY_CARGAS = 'gf_fusible_cargas'
const KEY_ESTADO = 'gf_fusible'

export const almacenLocal = () => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null } catch { return null }
}

const leer = (almacen, key, porDefecto) => {
  try { return JSON.parse(almacen?.getItem(key) || 'null') ?? porDefecto } catch { return porDefecto }
}
const guardar = (almacen, key, valor) => {
  try { almacen?.setItem(key, JSON.stringify(valor)) } catch { /* sin storage */ }
}

/** ¿Está pausada la sincronización en este dispositivo? → { activo, desde, cargas } */
export function estadoFusible(almacen = almacenLocal()) {
  const e = leer(almacen, KEY_ESTADO, null)
  return e?.activo ? e : { activo: false }
}

/**
 * Anota una carga completa y dice si con esta el fusible salta.
 * @returns {{ cargasHora: number, salto: boolean }}
 */
export function registrarCarga(ahora = Date.now(), almacen = almacenLocal()) {
  const recientes = leer(almacen, KEY_CARGAS, []).filter(t => ahora - t < HORA)
  recientes.push(ahora)
  guardar(almacen, KEY_CARGAS, recientes)
  const salto = recientes.length > LIMITE_POR_HORA && !estadoFusible(almacen).activo
  if (salto) guardar(almacen, KEY_ESTADO, { activo: true, desde: ahora, cargas: recientes.length })
  return { cargasHora: recientes.length, salto }
}

/** Reanudar a mano: borra el estado y la cuenta de la hora. */
export function reanudarFusible(almacen = almacenLocal()) {
  try { almacen?.removeItem(KEY_ESTADO); almacen?.removeItem(KEY_CARGAS) } catch { /* sin storage */ }
}

/** Cuántas cargas completas hizo este dispositivo en la última hora. */
export function cargasUltimaHora(ahora = Date.now(), almacen = almacenLocal()) {
  return leer(almacen, KEY_CARGAS, []).filter(t => ahora - t < HORA).length
}

// ─── El registro por dispositivo ───
// Un id fijo por navegador (no identifica a nadie: es un número al azar) y un
// nombre legible para reconocerlo en la lista: "Android · Chrome".
const KEY_ID = 'gf_dispositivo_id'
export function idDeDispositivo(almacen = almacenLocal()) {
  let id = null
  try { id = almacen?.getItem(KEY_ID) } catch { /* sin storage */ }
  if (!id) {
    id = Math.random().toString(36).slice(2, 10)
    try { almacen?.setItem(KEY_ID, id) } catch { /* sin storage */ }
  }
  return id
}

export function nombreDeDispositivo(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone'
    : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Otro'
  const nav = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung'
    : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  const app = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)')?.matches ? ' · app instalada' : ''
  return `${so} · ${nav}${app}`
}

/** 'YYYY-MM-DDTHH' en hora local: la clave de la hora para el registro. */
export const claveHora = (ahora = Date.now()) => {
  const d = new Date(ahora)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}`
}

/**
 * Suma una carga al registro por hora y deja solo las últimas 48 horas.
 * Puro: devuelve el objeto nuevo.
 */
export function sumarAHora(porHora = {}, ahora = Date.now()) {
  const k = claveHora(ahora)
  const limite = claveHora(ahora - 48 * HORA)
  const out = {}
  Object.entries(porHora || {}).forEach(([h, n]) => { if (h >= limite) out[h] = n })
  out[k] = (out[k] || 0) + 1
  return out
}
