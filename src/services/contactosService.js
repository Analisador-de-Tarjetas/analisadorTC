// src/services/contactosService.js
// Contactos como entidades persistentes en Firestore.
// Independientes de los comprobantes: borrar un comprobante NO borra el contacto.

import { collection, getDocs, query, where } from 'firebase/firestore'
import { db } from '../firebase'
// v2.441.0: limpieza + bitácora en cada escritura
import { crearDoc, editarDoc, borrarDoc } from './escribir'

const describeContacto = (c) => c?.nombre || c?.alias || 'un contacto'

const COLLECTION = 'contactos'

/**
 * Estructura del contacto:
 * {
 *   id, hogarId, nombre, alias, cbu, cuit, banco,
 *   notas, creadoPor, creadoEn,
 *   // v2.215.0: la agenda se agrupa igual que los servicios
 *   subcategoria,   // 'Ingresos', 'Familia', 'Trabajo'... texto libre
 *   icono, color,
 *   esIngreso,      // es una fuente de ingreso (sueldo, cliente, alquiler)
 *   recibos: [],    // recibos de sueldo analizados (ver utils/recibos)
 * }
 */

export async function obtenerContactos(hogarId) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
  return docs.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''))
}

export function crearContacto(datos, hogarId, user) {
  return crearDoc(COLLECTION, {
    nombre:    datos.nombre?.trim() || '',
    alias:     datos.alias?.trim()  || '',
    cbu:       datos.cbu            || '',
    cuit:      datos.cuit           || '',
    banco:     datos.banco          || '',
    notas:     datos.notas          || '',
    // v2.215.0: agrupar la agenda y marcar de dónde viene la plata. El alta
    // arma el doc campo por campo, así que lo que no esté acá se pierde.
    subcategoria: datos.subcategoria?.trim() || '',
    icono:        datos.icono || '',
    color:        datos.color || '',
    esIngreso:    datos.esIngreso === true,
    recibos:      Array.isArray(datos.recibos) ? datos.recibos : [],
    // v2.675.0: la categoría de cada sentido (vacía = que la app la aprenda)
    categoria_ingreso: datos.categoria_ingreso || '',
    categoria_egreso:  datos.categoria_egreso  || '',
  }, { hogarId, user, describir: describeContacto })
}

export const actualizarContacto = (id, datos) =>
  editarDoc(COLLECTION, id, datos, { describir: describeContacto })

export const eliminarContacto = (id) =>
  borrarDoc(COLLECTION, id, { describir: describeContacto })

/**
 * Migración: arma contactos persistentes desde los comprobantes existentes.
 * Se corre una sola vez para inicializar la colección.
 */
export async function migrarDesdeComprobantes(comprobantes, hogarId, user) {
  const existentes = await obtenerContactos(hogarId)
  const yaExiste = (nombre) => {
    const norm = nombre.trim().toUpperCase()
    return existentes.some(c => c.nombre.trim().toUpperCase() === norm)
  }

  // Agrupar datos por nombre desde comprobantes
  const map = {}
  comprobantes.forEach(c => {
    if (!['transferencia_enviada','transferencia_recibida'].includes(c.tipo)) return

    const procesar = (nombre, banco, cbu, cuit) => {
      if (!nombre?.trim()) return
      const key = nombre.trim().toUpperCase()
      if (!map[key]) {
        map[key] = { nombre: nombre.trim(), banco: '', cbu: '', cuit: '' }
      }
      if (banco && !map[key].banco) map[key].banco = banco
      if (cbu   && !map[key].cbu)   map[key].cbu   = cbu
      if (cuit  && !map[key].cuit)  map[key].cuit  = cuit
    }

    if (c.tipo === 'transferencia_recibida') {
      procesar(c.emisor, c.banco_origen, c.cbu_origen, c.cuit_cuil_origen)
    } else {
      procesar(c.receptor, c.banco_destino, c.cbu_destino, c.cuit_cuil_destino)
    }
  })

  let count = 0
  for (const cont of Object.values(map)) {
    if (yaExiste(cont.nombre)) continue
    await crearContacto({
      ...cont,
      alias: '',
      notas: '',
    }, hogarId, user)
    count++
  }
  return count
}

