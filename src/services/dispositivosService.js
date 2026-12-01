// src/services/dispositivosService.js
//
// ─── v2.728.0: QUÉ DISPOSITIVO SE CONECTA, Y CUÁNTAS VECES ───
//
// Con el consumo del 29/09 (1,7 millones de lecturas) la pregunta fue "¿quién
// está leyendo?", y no había cómo contestarla: el contador de cada teléfono
// solo ve lo suyo. Cada dispositivo deja acá sus cargas completas por hora, y
// en Ajustes → Datos se ven todos juntos.
//
// Cuesta UNA escritura por carga completa (y el fusible corta a las 10 por
// hora), así que no se come la cuota que viene a cuidar. No pasa por la
// bitácora: es un dato técnico, no algo del hogar que alguien edite.
import { collection, doc, setDoc, getDocs, query, where } from 'firebase/firestore'
import { db, auth } from '../firebase'
import { limpiar } from './limpiar'
import {
  idDeDispositivo, nombreDeDispositivo, sumarAHora, estadoFusible, almacenLocal,
} from '../utils/fusibleLecturas'

export const COL_DISPOSITIVOS = 'dispositivos'
const KEY_HORAS = 'gf_dispositivo_horas'

/** Anota una carga completa de este dispositivo. Nunca tira: es diagnóstico. */
export async function anotarCargaDelDispositivo(hogarId, ahora = Date.now()) {
  if (!hogarId) return
  const almacen = almacenLocal()
  try {
    let horas = {}
    try { horas = JSON.parse(almacen?.getItem(KEY_HORAS) || '{}') || {} } catch { /* nada */ }
    horas = sumarAHora(horas, ahora)
    try { almacen?.setItem(KEY_HORAS, JSON.stringify(horas)) } catch { /* sin storage */ }
    const id = idDeDispositivo(almacen)
    const u = auth?.currentUser
    // El mapa se guarda ENTERO (la copia local es la fuente): así no hace
    // falta leer el documento antes de escribirlo.
    await setDoc(doc(db, COL_DISPOSITIVOS, `${hogarId}_${id}`), limpiar({ // escritura-ok: diagnóstico técnico, sin bitácora
      hogarId,
      dispositivo: id,
      nombre: nombreDeDispositivo(),
      usuario: u?.displayName || u?.email || '',
      uid: u?.uid || '',
      porHora: horas,
      ultimaCarga: new Date(ahora).toISOString(),
      fusible: estadoFusible(almacen).activo === true,
    }))
  } catch (e) {
    console.warn('[dispositivos] no pude anotar la carga:', e?.code || e)
  }
}

/**
 * Los dispositivos del hogar, para Ajustes → Datos. Se lee a demanda (un
 * botón), no en vivo: son pocos documentos y nadie los mira seguido.
 */
export async function obtenerDispositivos(hogarId) {
  if (!hogarId) return []
  const snap = await getDocs(query(collection(db, COL_DISPOSITIVOS), where('hogarId', '==', hogarId)))
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
}
