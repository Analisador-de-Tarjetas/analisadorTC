// src/services/vaciarTarjeta.js
// Analisador: 🧹 vaciar una tarjeta (borrar todas sus compras, cuotas, devoluciones e importaciones,
// y lo que la tarjeta anotó por mes: mínimos, punteo, resúmenes revisados, fechas corregidas) y
// 🗑️ eliminarla (vaciar + borrar la tarjeta). En el Gestor eliminar una cuenta dejaba sus movimientos
// sin cuenta; acá no tiene sentido: una compra sin tarjeta no se ve en ningún lado.

import { collection, query, where, getDocs, writeBatch, doc, deleteField, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'

async function borrarConsulta(q) {
  const snap = await getDocs(q)
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(db)
    snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref))
    await b.commit()
  }
  return snap.docs.length
}

/** Los campos que la tarjeta guarda por mes y que salen de sus datos (no de su configuración). */
export const CAMPOS_DE_DATOS = ['pagoMinimoPorMes', 'financiacionPorMes', 'resumenesCerrados', 'punteoResumen', 'fechasResumenOverride']

/** @returns cuántos movimientos se borraron */
export async function vaciarTarjeta(tarjetaId, hogarId) {
  if (!tarjetaId || !hogarId) throw new Error('Falta la tarjeta')
  const comps = collection(db, 'comprobantes')
  let n = 0
  n += await borrarConsulta(query(comps, where('hogarId', '==', hogarId), where('cuenta_origen_id', '==', tarjetaId)))
  n += await borrarConsulta(query(comps, where('hogarId', '==', hogarId), where('cuenta_destino_id', '==', tarjetaId)))
  await borrarConsulta(query(collection(db, 'analisisTarjeta'), where('hogarId', '==', hogarId), where('tarjetaId', '==', tarjetaId)))
  await updateDoc(doc(db, 'cuentas', tarjetaId), Object.fromEntries(CAMPOS_DE_DATOS.map(k => [k, deleteField()])))
  return n
}

export async function eliminarTarjeta(tarjetaId, hogarId) {
  const n = await vaciarTarjeta(tarjetaId, hogarId)
  await deleteDoc(doc(db, 'cuentas', tarjetaId))
  return n
}
