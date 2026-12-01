// src/hooks/useOcultarSaldos.js
// Toggle global para ocultar los saldos (como cualquier app de banco).
// Persiste en localStorage.

import { useState, useEffect, useCallback, createContext, useContext } from 'react'

// v2.850.0: "todo lo de acá adentro va tapado" (el ojito de UN tile). Así el
// chip, el "sep entero" y el modal de las barritas que viven adentro se tapan
// solos, sin pasarles nada: leen `oculto` y ya viene prendido.
export const OcultarAca = createContext(false)

const KEY = 'gf_ocultar_saldos'
const listeners = new Set()
// lo último que se eligió en ESTA pestaña (sin storage, el estado sigue igual)
let globalActual = null
let partesActuales = null
function hayStorage() {
  try { localStorage.getItem(KEY); return true } catch { return false }
}

function readInicial() {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(KEY) === '1'
  } catch { return false }
}

export function useOcultarSaldos() {
  const [oculto, setOcultoLocal] = useState(readInicial)

  useEffect(() => {
    const cb = (val) => setOcultoLocal(val)
    listeners.add(cb)
    return () => { listeners.delete(cb) }
  }, [])

  const toggle = useCallback(() => {
    const nuevo = !(hayStorage() ? readInicial() : !!globalActual)
    globalActual = nuevo
    try { localStorage.setItem(KEY, nuevo ? '1' : '0') } catch {}
    setOcultoLocal(nuevo)
    listeners.forEach(l => l(nuevo))
  }, [])

  // v2.770.0: esconder UNA cuenta o UNA persona, no todo. Claves
  // 'cuenta:<id>' y 'miembro:<uid>'. Se recuerda en el teléfono, como el global.
  const [partes, setPartes] = useState(readPartes)
  useEffect(() => {
    const cb = (val) => setPartes(val)
    listenersPartes.add(cb)
    return () => { listenersPartes.delete(cb) }
  }, [])
  // v2.977.0: avisar a los demás AFUERA del updater de setState (adentro
  // React avisaba "Cannot update a component while rendering another").
  const togglePart = useCallback((clave) => {
    const prev = hayStorage() ? readPartes() : (partesActuales || [])
    const nuevo = prev.includes(clave) ? prev.filter(x => x !== clave) : [...prev, clave]
    try { localStorage.setItem(KEY_PARTES, JSON.stringify(nuevo)) } catch {}
    partesActuales = nuevo
    setPartes(nuevo)
    listenersPartes.forEach(l => l(nuevo))
  }, [])
  const ocultaParte = useCallback((...claves) => claves.some(c => c && partes.includes(c)), [partes])

  const aca = useContext(OcultarAca)
  return { oculto: oculto || aca, ocultoGlobal: oculto, toggle, ocultaParte, togglePart }
}

const KEY_PARTES = 'gf_ocultar_partes'
const listenersPartes = new Set()
function readPartes() {
  if (typeof window === 'undefined') return []
  try {
    const v = JSON.parse(localStorage.getItem(KEY_PARTES) || '[]')
    return Array.isArray(v) ? v : []
  } catch { return [] }
}

/**
 * Enmascara un valor formateado como saldo con puntos.
 * Preserva el prefijo de moneda para que se vea "US$ •••••"
 */
export function enmascarar(textoFormateado) {
  if (typeof textoFormateado !== 'string') return '••••••'
  // Preservar prefijo con letras/símbolos (US$, €, $) y reemplazar el resto
  const match = textoFormateado.match(/^([^0-9\-]*)(-?)([\d.,\s]+)(.*)$/)
  if (!match) return '••••••'
  const [, prefijo, signo, , sufijo] = match
  return `${prefijo}${signo}••••••${sufijo}`
}
