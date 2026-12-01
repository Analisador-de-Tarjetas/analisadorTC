// src/services/eventosService.js
// v3.9.0: 🎉 Eventos y proyectos en Firestore.
//
//   eventos             — el evento: nombre, fechas, presupuesto, rubros y
//                         pendientes (las dos listas viven adentro del doc y se
//                         cambian con `cambiarLista`, en transacción).
//   asignacionesEvento  — UN doc por movimiento, con id = el id del movimiento:
//                         { hogarId, partes: [{ eventoId, rubroId, monto, por, en }], totalAlAsignar }
//                         (v3.15.0: sin `comprobanteId`: es el id del doc)
//
// ⚠️ Por qué un doc por MOVIMIENTO y no una lista adentro del evento: el
// reparto de un gasto entre varios eventos tiene que sumar como mucho el
// monto del gasto, y eso solo se puede garantizar si TODO el reparto está en
// un lugar que una transacción lee entero. Con el id fijo, asociar dos veces
// el mismo movimiento (un doble toque, un reintento) cae en el mismo doc:
// no hay forma de duplicar.
//
// ⚠️ Nada de acá escribe en `comprobantes`. El evento es una mirada.
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { crearDoc, editarDoc, borrarDoc, cambiarLista, limpiar, esTransitorio } from './escribir'
import { validarPartes, repartoConEvento, montoAsignable, factorDeAjuste } from '../utils/eventos'

const COL = 'eventos'
export const COL_ASIGNACIONES = 'asignacionesEvento'

const describir = (e) => [e?.nombre, e?.fechaInicio].filter(Boolean).join(' · ') || 'un evento'
const num = (v) => Number(v) || 0

export const ordenEventos = (a, b) =>
  String(b.fechaInicio || '').localeCompare(String(a.fechaInicio || ''))
  || String(a.nombre || '').localeCompare(String(b.nombre || ''))
export const ordenAsignaciones = (a, b) => String(a.id || '').localeCompare(String(b.id || ''))

function datosDeEvento(d = {}) {
  return {
    nombre: String(d.nombre || '').trim(),
    tipo: d.tipo || 'otro',
    estado: d.estado || 'planificando',
    fechaInicio: d.fechaInicio || '',
    fechaFin: d.fechaFin || d.fechaInicio || '',
    moneda: d.moneda || 'ARS',
    presupuesto: num(d.presupuesto) > 0 ? num(d.presupuesto) : null,
    descripcion: String(d.descripcion || '').trim(),
    notas: String(d.notas || '').trim(),
    responsables: Array.isArray(d.responsables) ? d.responsables : [],
  }
}

export function crearEvento(d, hogarId, user) {
  return crearDoc(COL, {
    ...datosDeEvento(d),
    rubros: Array.isArray(d.rubros) ? d.rubros : [],
    pendientes: Array.isArray(d.pendientes) ? d.pendientes : [],
    ...(d.plantillaDe ? { plantillaDe: d.plantillaDe } : {}),
    actualizadoPor: user?.uid || null,
  }, { hogarId, user, describir })
}

export function editarEvento(id, d, user) {
  return editarDoc(COL, id, { ...d, actualizadoPor: user?.uid || null }, { describir })
}

export const borrarEvento = (id) => borrarDoc(COL, id, { describir })

/** Rubros y pendientes: en transacción, sobre la lista que está en la base. */
export const cambiarRubros = (id, cambiar, user) =>
  cambiarLista(COL, id, 'rubros', cambiar, { extra: { actualizadoPor: user?.uid || null } })
// v3.13.0: lo que le pasó al evento (cierre, reapertura, ajustes). Se AGREGA
// en transacción: dos teléfonos anotando a la vez no se pisan.
export const anotarHistorial = (id, { accion, texto }, user) =>
  cambiarLista(COL, id, 'historial', (l) => [...l, {
    id: `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    accion, texto, por: user?.uid || null, en: new Date().toISOString(),
  }], { extra: { actualizadoPor: user?.uid || null } })
export const cambiarPendientes = (id, cambiar, user) =>
  cambiarLista(COL, id, 'pendientes', cambiar, { extra: { actualizadoPor: user?.uid || null } })

const esperar = (ms) => new Promise(r => setTimeout(r, ms))

async function conReintentos(fn, intentos = 3) {
  let ultimo = null
  for (let i = 0; i < intentos; i++) {
    try { return await fn() } catch (e) {
      ultimo = e
      if (!esTransitorio(e)) throw e
      if (i < intentos - 1) await esperar(300 * (2 ** i))
    }
  }
  throw ultimo
}

/**
 * ASOCIAR un movimiento a un evento (o cambiar cómo se reparte en sus rubros).
 * Reemplaza las partes de ESE evento y deja las de los otros como están. Lee
 * el reparto de la base dentro de la transacción: si el otro teléfono lo
 * repartió en otro evento un segundo antes, la suma se valida contra eso.
 *
 * @param partes [{ rubroId, monto }] — vacío = desasociar de este evento
 * @returns las partes que quedaron guardadas
 */
export function asignarAEvento({ comprobante, eventoId, partes, hogarId, user, vivos = null }) {
  if (!comprobante?.id) throw new Error('Falta el movimiento')
  const ref = doc(db, COL_ASIGNACIONES, comprobante.id)
  return conReintentos(() => runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    // v3.13.0: si el movimiento cambió de importe, las partes de los OTROS
    // eventos se guardan ya escaladas (el `totalAlAsignar` nuevo es el actual)
    const f = snap.exists() ? factorDeAjuste(snap.data(), comprobante) : 1
    const actual = (snap.exists() ? (snap.data()?.partes || []) : [])
      .map(p => (f === 1 ? p : { ...p, monto: Math.round(Number(p.monto) * f * 100) / 100 }))
    const nuevas = repartoConEvento(actual, eventoId, partes, { por: user?.uid || null, en: new Date().toISOString(), vivos })
    if (!nuevas.length) {
      if (snap.exists()) tx.delete(ref)
      return []
    }
    const errores = validarPartes(nuevas, comprobante)
    if (errores.length) throw Object.assign(new Error(errores[0]), { code: 'eventos/reparto', errores })
    tx.set(ref, limpiar({
      hogarId: hogarId || snap.data()?.hogarId,
      partes: nuevas,
      // v3.13.0: cuánto valía el movimiento al repartirlo (si después se edita
      // su importe, el evento escala las partes: `factorDeAjuste`)
      totalAlAsignar: montoAsignable(comprobante),
      actualizadoPor: user?.uid || null,
      actualizadoEn: serverTimestamp(),
    }))
    return nuevas
  }))
}

/**
 * Sacar un movimiento de un evento. No necesita el movimiento: sirve también
 * para limpiar una asociación cuyo movimiento se borró.
 */
export function desasignarDeEvento({ comprobanteId, eventoId, user }) {
  const ref = doc(db, COL_ASIGNACIONES, comprobanteId)
  return conReintentos(() => runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) return []
    const quedan = (snap.data()?.partes || []).filter(p => p.eventoId !== eventoId)
    if (!quedan.length) tx.delete(ref)
    else tx.update(ref, limpiar({ partes: quedan, actualizadoPor: user?.uid || null, actualizadoEn: serverTimestamp() }))
    return quedan
  }))
}
