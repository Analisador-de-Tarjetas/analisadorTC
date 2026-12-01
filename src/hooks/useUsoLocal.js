// src/hooks/useUsoLocal.js
//
// v2.897.0: el contador de uso, del lado del teléfono (ver utils/usoLocal.js).
// Lee y escribe SOLO el localStorage de este dispositivo; si no hay
// almacenamiento (modo privado, bloqueado) no cuenta nada y no rompe nada.
import { useCallback, useEffect, useState } from 'react'
import { hoyISO } from '../utils/fechas'
import { usoValido, usoVacio, anotarUso, conocerArea, resumenDeUso, marcarAMano } from '../utils/usoLocal'

export const CLAVE_USO = 'uso.local'

function leer() {
  try { return usoValido(JSON.parse(localStorage.getItem(CLAVE_USO) || 'null'), hoyISO()) }
  catch { return usoVacio(hoyISO()) }
}
function escribir(estado) {
  try { localStorage.setItem(CLAVE_USO, JSON.stringify(estado)) } catch { /* sin almacenamiento: no se cuenta */ }
}
const cambiar = (fn) => {
  const antes = leer()
  const despues = fn(antes)
  if (despues !== antes) escribir(despues)
  return despues
}

/**
 * Anota una visita a `area:id` cada vez que cambia `id` (la solapa abierta).
 * Con `opciones` registra también qué solapas tiene el área, para saber cuáles
 * nunca se abrieron. Solo ids y rótulos: nada de plata.
 */
export function useAnotarUso(area, id, { label, opciones } = {}) {
  const firma = opciones ? JSON.stringify(opciones.map(o => [o.id, o.label])) : ''
  useEffect(() => {
    if (!opciones) return
    cambiar(e => conocerArea(e, area, label, opciones))
  }, [area, label, firma]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!id) return
    cambiar(e => anotarUso(e, area, id, { hoy: hoyISO(), ms: Date.now() }))
  }, [area, id])
}

/** Para el panel: el resumen y las dos acciones (pausar / empezar de cero). */
export function useUsoLocal() {
  const [estado, setEstado] = useState(leer)
  const recargar = useCallback(() => setEstado(leer()), [])
  const pausar = useCallback((pausado) => setEstado(cambiar(e => ({ ...e, pausado: !!pausado }))), [])
  // Empezar de cero conserva el catálogo (qué solapas existen) y la pausa.
  const borrar = useCallback(() => setEstado(cambiar(e => ({ ...usoVacio(hoyISO()), pausado: e.pausado, areas: e.areas, aMano: e.aMano }))), [])
  // v3.5.0: ✋ "esta la uso" (lo que el contador no ve)
  const marcar = useCallback((area, id, si) => setEstado(cambiar(e => marcarAMano(e, area, id, si))), [])
  return { resumen: resumenDeUso(estado, hoyISO()), pausado: estado.pausado, pausar, borrar, recargar, marcar }
}
