// src/services/analisisService.js
// v2.40.0: análisis de resúmenes de tarjeta guardados en Firestore,
// vinculados a la cuenta tipo tarjeta_credito que los generó.

import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase'
// v2.441.0: limpieza + bitácora en cada escritura
import { crearDoc, borrarDoc } from './escribir'

const describeAnalisis = (a) => `análisis de resumen ${a?.periodo || a?.mesKey || ''}`.trim()

const COL = 'analisisTarjeta'

/**
 * Guarda un análisis de resumen vinculado a una tarjeta del hogar.
 * `analisis` es el JSON completo que devuelve la IA.
 */
export function guardarAnalisis(analisis, tarjetaId, hogarId, user) {
  // v2.441.0: el JSON de la IA pasa por `limpiar`, que además de los undefined
  // saca los NaN — un número que el modelo devolvió mal se guardaba y después
  // rompía todos los totales del resumen.
  return crearDoc(COL, { ...analisis, tarjetaId },
    { hogarId, user, describir: describeAnalisis })
}

/**
 * Trae todos los análisis guardados del hogar (ordenados por fecha de guardado,
 * más nuevos primero). Se filtra por tarjeta del lado del cliente.
 */
export async function obtenerAnalisisDelHogar(hogarId) {
  const q = query(collection(db, COL), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0))
}

export const eliminarAnalisis = (id) =>
  borrarDoc(COL, id, { describir: describeAnalisis })
