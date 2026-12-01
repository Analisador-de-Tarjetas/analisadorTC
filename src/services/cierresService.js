// src/services/cierresService.js
// v2.100.0: cierre de mes. Un mes "cerrado" es un recordatorio de que ya lo
// revisaste: no bloquea nada, pero avisa y pide confirmación si vas a tocar un
// movimiento con fecha de ese mes. Cada mes cerrado es un doc en `cierresMes`.
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { limpiar } from './escribir' // v2.441.0

const COL = 'cierresMes'

const idDoc = (hogarId, mes) => `${hogarId}_${mes}`

/** Marca un mes como cerrado (idempotente). */
export async function cerrarMes(hogarId, mes, user) {
  await setDoc(doc(db, COL, idDoc(hogarId, mes)), limpiar({
    hogarId,
    mes,
    cerradoPor:       user.uid,
    cerradoPorNombre: user.displayName || user.email || '',
    cerradoEn:        serverTimestamp(),
  }))
}

/** Reabre un mes (borra el cierre). */
export async function reabrirMes(hogarId, mes) {
  await deleteDoc(doc(db, COL, idDoc(hogarId, mes)))
}
