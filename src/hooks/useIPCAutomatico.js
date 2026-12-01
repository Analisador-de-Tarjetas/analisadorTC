// src/hooks/useIPCAutomatico.js
//
// v2.878.0: si a alguno de `meses` (ya cerrados) le falta el IPC, lo trae del
// INDEC (la misma API del botón de Servicios) y lo guarda en el hogar, SOLO en
// los huecos. Una vez por día por dispositivo y nunca sin señal. Si falla no
// dice nada: el botón "Traer del INDEC" sigue estando.
import { useEffect } from 'react'
import { useHogar } from '../context/HogarContext'
import { traerIPCArgentina, agregarIndices } from '../services/inflacionService'
import { mesesSinIPC, indicesNuevos, tocaIntentar } from '../utils/ipcAutomatico'
import { hoyMesKey } from '../utils/fechasMes'
import { hoyISO } from '../utils/fechas' // v2.957.0: la de siempre, no una copia

const CLAVE = 'ipc.auto.ultimoIntento'
const leer = () => { try { return localStorage.getItem(CLAVE) } catch { return null } }
const anotar = (v) => { try { localStorage.setItem(CLAVE, v) } catch { /* sin almacenamiento: se reintenta mañana igual */ } }

export function useIPCAutomatico(meses = []) {
  const { hogar, setHogar } = useHogar() || {}
  const hogarId = hogar?.id
  const faltan = mesesSinIPC(hogar?.inflacionIPC || {}, meses, hoyMesKey())
  const firma = faltan.join(',')

  useEffect(() => {
    if (!hogarId || !firma) return
    // En las pruebas no sale a la red salvo que una prueba lo pida
    if (import.meta.env?.MODE === 'test' && !globalThis.__ipcAutomatico) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    const hoy = hoyISO()
    if (!tocaIntentar(leer(), hoy)) return
    anotar(hoy)
    ;(async () => {
      try {
        const traidos = await traerIPCArgentina()
        const nuevos = indicesNuevos(hogar?.inflacionIPC || {}, traidos, firma.split(','))
        if (!Object.keys(nuevos).length) return
        await agregarIndices(hogarId, nuevos)
        if (setHogar) setHogar(h => (h ? { ...h, inflacionIPC: { ...(h.inflacionIPC || {}), ...nuevos } } : h))
      } catch (e) {
        console.warn('[ipc] no se pudo completar solo:', e)
      }
    })()
  }, [hogarId, firma]) // eslint-disable-line react-hooks/exhaustive-deps
}
