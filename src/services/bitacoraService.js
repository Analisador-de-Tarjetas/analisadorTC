// src/services/bitacoraService.js
// v2.334.0: BITÁCORA — quién tocó qué, cuándo, y qué había antes.
//
// Por qué hace falta: hasta acá, si un movimiento aparecía cambiado o
// directamente no estaba, no había forma de saber si lo borraste vos sin
// querer, si lo borró el otro, o si fue un bug. El dato viejo se perdía y
// listo. Es lo único de la lista de "app seria" que faltaba y que de verdad
// duele el día que pasa algo.
//
// Qué guarda cada renglón:
//   · qué colección y qué documento
//   · la acción: crear / editar / borrar / lote (cambios masivos)
//   · quién (uid, nombre, mail) y cuándo
//   · en las ediciones, SOLO los campos que cambiaron, con el antes y el después
//   · en los borrados, el documento ENTERO — por eso se puede deshacer
//
// Dos decisiones a propósito:
//
//   1. Nunca rompe la operación principal. Si falla el registro, el movimiento
//      se guarda igual y queda un aviso en la consola. Una bitácora que impide
//      trabajar es peor que no tener bitácora.
//   2. Es de solo escritura: las reglas de Firestore no dejan editar ni borrar
//      un renglón, ni siquiera a vos. Un registro que se puede editar no sirve
//      como registro.

import { collection, addDoc, getDoc, doc, getDocs, query, orderBy, limit as fbLimit, serverTimestamp } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { limpiar } from './limpiar' // v2.451.0: de acá, no de escribir.js (era un círculo)

// Vive COLGADA DEL HOGAR (`hogares/{id}/bitacora`) y no como colección suelta.
// No es un capricho: así la consulta "los últimos 150 del hogar" ordena por
// fecha sin necesitar un índice compuesto que habría que crear a mano en la
// consola de Firebase, y el permiso sale directo del hogar padre.
const rutaBitacora = (hogarId) => collection(db, 'hogares', hogarId, 'bitacora')

// Campos que cambian solos y ensuciarían el "qué cambió"
const RUIDO = new Set(['actualizadoEn', 'creadoEn', 'creadoPor', 'creadoPorInfo', 'hogarId'])

const recortar = (v) => {
  if (v === null || v === undefined) return null
  if (typeof v === 'string') return v.length > 300 ? v.slice(0, 300) + '…' : v
  if (typeof v === 'number' || typeof v === 'boolean') return v
  try {
    const s = JSON.stringify(v)
    return s.length > 300 ? s.slice(0, 300) + '…' : JSON.parse(s)
  } catch { return String(v) }
}

const igual = (a, b) => {
  if (a === b) return true
  try { return JSON.stringify(a ?? null) === JSON.stringify(b ?? null) } catch { return false }
}

/** Los campos que cambian entre el documento viejo y los datos nuevos. */
function camposQueCambian(antes = {}, despues = {}) {
  const out = []
  Object.keys(despues || {}).forEach(k => {
    if (RUIDO.has(k) || k.startsWith('_')) return
    if (igual(antes?.[k], despues[k])) return
    out.push({ campo: k, antes: recortar(antes?.[k]), despues: recortar(despues[k]) })
  })
  return out
}

/** Saca los campos que Firestore no acepta (undefined) de un snapshot. */
const limpio = (obj) => {
  const out = {}
  Object.entries(obj || {}).forEach(([k, v]) => {
    if (v === undefined || k.startsWith('_')) return
    out[k] = v
  })
  return out
}

/**
 * Escribe un renglón. NUNCA lanza: si falla, la operación principal sigue.
 */
export async function registrar({ coleccion, docId = null, accion, hogarId = null,
                                  cambios = null, snapshot = null, resumen = '' }) {
  try {
    const u = auth.currentUser
    if (!hogarId) return null   // sin hogar no hay a quién atribuirlo
    const fila = {
      hogarId,
      coleccion,
      docId,
      accion,                                   // crear | editar | borrar | lote
      resumen: String(resumen || '').slice(0, 300),
      uid:     u?.uid || null,
      nombre:  u?.displayName || u?.email || 'alguien',
      email:   u?.email || null,
      fecha:      serverTimestamp(),
      fechaIso:   new Date().toISOString(),     // para ordenar sin esperar al server
      ...(cambios?.length ? { cambios: cambios.slice(0, 40) } : {}),
      ...(snapshot ? { snapshot: limpio(snapshot) } : {}),
    }
    const ref = await addDoc(rutaBitacora(hogarId), limpiar(fila))
    return ref.id
  } catch (e) {
    console.warn('[bitácora] no pude registrar el cambio:', e)
    return null
  }
}

/**
 * Envoltorio para EDITAR: lee el documento antes, hace el cambio y deja
 * anotado únicamente lo que cambió de verdad.
 */
export async function auditarEdicion(coleccionFirestore, id, datos, aplicar, describir) {
  let antes = null
  try { antes = (await getDoc(doc(db, coleccionFirestore, id))).data() || null } catch {}
  const resultado = await aplicar()
  const cambios = camposQueCambian(antes, datos)
  if (cambios.length) {
    await registrar({
      coleccion: coleccionFirestore, docId: id, accion: 'editar',
      hogarId: antes?.hogarId || null, cambios,
      resumen: describir ? describir(antes, cambios) : '',
    })
  }
  return resultado
}

/**
 * Envoltorio para BORRAR: guarda el documento entero antes de que desaparezca.
 * Eso es lo que después permite deshacer el borrado desde la bitácora.
 */
export async function auditarBorrado(coleccionFirestore, id, aplicar, describir) {
  let antes = null
  try { antes = (await getDoc(doc(db, coleccionFirestore, id))).data() || null } catch {}
  const resultado = await aplicar()
  await registrar({
    coleccion: coleccionFirestore, docId: id, accion: 'borrar',
    hogarId: antes?.hogarId || null, snapshot: antes,
    resumen: describir ? describir(antes) : '',
  })
  return resultado
}

/** Los últimos N renglones del hogar, del más nuevo al más viejo. */
export async function obtenerBitacora(hogarId, cantidad = 150) {
  if (!hogarId) return []
  const q = query(rutaBitacora(hogarId), orderBy('fechaIso', 'desc'), fbLimit(cantidad))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}
