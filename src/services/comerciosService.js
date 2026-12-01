// src/services/comerciosService.js
// Comercios persistentes (similar a contactos pero para pagos QR/tarjeta).

import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase'
// v2.441.0: limpieza + bitácora en cada escritura
import { crearDoc, editarDoc, borrarDoc } from './escribir'

const describeComercio = (c) => c?.nombre || 'un comercio'

const COLLECTION = 'comercios'

/**
 * Estructura:
 * {
 *   id, hogarId, nombre, alias, categoria, medioPagoFrecuente, notas, creadoPor,
 *   variantes: []   // v2.109.0: otros nombres con los que aparece el mismo comercio
 * }
 *
 * v2.109.0 — VARIANTES: los resúmenes de tarjeta traen el nombre "sucio"
 * ("COTO CICSA 3312", "MERPAGO*COTO"). Registrándolo como variante de "Coto",
 * el comercio agrupa esos movimientos y las importaciones futuras lo reconocen
 * solas, sin volver a crear un duplicado ni reescribir los movimientos.
 */

/** Normaliza un nombre para comparar (mayúsculas, sin espacios de más). */
const normNombre = (s) => (s || '').toString().trim().toUpperCase()

/** Todos los nombres con los que se puede reconocer un comercio. */
export function nombresDeComercio(c) {
  return [c?.nombre, c?.alias, ...(c?.variantes || [])]
    .map(normNombre)
    .filter(Boolean)
}

/**
 * Clave para detectar posibles duplicados: saca prefijos de pasarelas,
 * acentos, números de sucursal y puntuación. "COTO CICSA 3312" → "coto cicsa"
 */
export function claveSimilitud(nombre) {
  return (nombre || '')
    .toString()
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/^(merpago|mercadopago|mercado pago|mp|modo|uala|ualá)\s*\*?\s*/, '')
    .replace(/^(pago|compra|deb|debito|débito)\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b\d+\b/g, ' ')          // números de sucursal/terminal
    .replace(/\s+/g, ' ')
    .trim()
}

export async function obtenerComercios(hogarId) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
  return docs.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))
}

export function crearComercio(datos, hogarId, user) {
  return crearDoc(COLLECTION, {
    nombre:    datos.nombre?.trim() || '',
    alias:     datos.alias?.trim()  || '',
    categoria: datos.categoria      || 'otro',
    medioPagoFrecuente: datos.medioPagoFrecuente || '',
    notas:     datos.notas || '',
    variantes: datos.variantes || [], // v2.109.0
    // v2.865.0: lista blanca — sin esto, una ficha nacida al unificar nombres perdía el "usar este nombre"
    ...(datos.usarNombre === true ? { usarNombre: true } : {}),
  }, { hogarId, user, describir: describeComercio })
}

export const actualizarComercio = (id, datos) =>
  editarDoc(COLLECTION, id, datos, { describir: describeComercio })

export const eliminarComercio = (id) =>
  borrarDoc(COLLECTION, id, { describir: describeComercio })

export async function buscarComercioPorNombre(hogarId, nombreOAlias) {
  if (!nombreOAlias?.trim()) return null
  const norm = normNombre(nombreOAlias)
  const todos = await obtenerComercios(hogarId)
  // v2.109.0: también matchea por variantes → un resumen que trae el nombre
  // "sucio" cae en el comercio correcto en vez de crear un duplicado
  return todos.find(c => nombresDeComercio(c).includes(norm)) || null
}

export async function migrarDesdeComprobantes(comprobantes, hogarId, user) {
  const existentes = await obtenerComercios(hogarId)
  const yaExiste = (nombre) => {
    const norm = nombre.trim().toUpperCase()
    return existentes.some(c => c.nombre.trim().toUpperCase() === norm)
  }

  const map = {}
  comprobantes.forEach(c => {
    if (!['pago_qr','pago_tarjeta'].includes(c.tipo)) return
    if (!c.receptor?.trim()) return
    const key = c.receptor.trim().toUpperCase()
    if (!map[key]) {
      map[key] = {
        nombre: c.receptor.trim(),
        categoria: c.categoria || 'otro',
        medioPagoFrecuente: c.banco_origen || '',
      }
    }
  })

  let count = 0
  for (const com of Object.values(map)) {
    if (yaExiste(com.nombre)) continue
    await crearComercio({ ...com, alias: '', notas: '' }, hogarId, user)
    count++
  }
  return count
}

