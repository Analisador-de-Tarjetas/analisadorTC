// src/services/borrarCuenta.js
// Analisador: "Borrar mi cuenta y todos mis datos" (Ley 25.326, derecho de supresión; Google lo
// pide para verificar la app). Borra TODO lo que tiene `hogarId == uid` en cada colección del
// usuario, la bitácora, los respaldos, el "hogar" y, al final, la cuenta de Firebase Auth.
//
// Es la única lectura de colecciones enteras fuera de las escuchas, y está bien: es una acción
// de una vez, que el usuario pide a propósito, no una pantalla.

import { collection, query, where, getDocs, writeBatch, doc, deleteDoc } from 'firebase/firestore'
import { deleteUser, reauthenticateWithPopup, GoogleAuthProvider } from 'firebase/auth'
import { db, auth } from '../firebase'

// Las mismas de `esColeccionDelUsuario()` en firestore.rules
export const COLECCIONES_DEL_USUARIO = [
  'comprobantes', 'cuentas', 'categorias', 'categoriasOverrides',
  'contactos', 'comercios', 'servicios', 'cierresMes', 'deudas',
  'dispositivos', 'accionesHechas', 'eventos', 'asignacionesEvento',
  'analisisTarjeta', 'presupuesto',
]

async function borrarConsulta(q) {
  const snap = await getDocs(q)
  let n = 0
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(db)
    snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref))
    await b.commit()
    n += Math.min(400, snap.docs.length - i)
  }
  return n
}

/** @param avance (texto) → void, para mostrar en qué va */
export async function borrarCuentaYDatos(avance = () => {}) {
  const u = auth.currentUser
  if (!u) throw new Error('No hay sesión')
  const uid = u.uid
  // 1. Primero se confirma que Google lo deja borrar (si la sesión es vieja, pide entrar de nuevo):
  //    así no queda la cuenta viva con los datos borrados.
  avance('Confirmando tu cuenta de Google…')
  if (typeof window !== 'undefined' && window.__reautenticarDePrueba) await window.__reautenticarDePrueba(u)   // solo emulador
  else await reauthenticateWithPopup(u, new GoogleAuthProvider())
  let total = 0
  for (const col of COLECCIONES_DEL_USUARIO) {
    avance(`Borrando ${col}…`)
    total += await borrarConsulta(query(collection(db, col), where('hogarId', '==', uid)))
  }
  avance('Borrando el historial…')
  total += await borrarConsulta(collection(db, 'hogares', uid, 'bitacora'))
  const resp = await getDocs(collection(db, 'hogares', uid, 'respaldos'))
  for (const r of resp.docs) {
    total += await borrarConsulta(collection(db, 'hogares', uid, 'respaldos', r.id, 'partes'))
    await deleteDoc(r.ref); total += 1
  }
  await deleteDoc(doc(db, 'hogares', uid)); total += 1
  avance('Cerrando la cuenta…')
  await deleteUser(u)
  try { localStorage.clear() } catch { /* nada */ }
  return total
}
