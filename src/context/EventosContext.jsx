// src/context/EventosContext.jsx
// v3.9.0: 🎉 Eventos y proyectos, escuchados UNA vez para toda la app.
//
// Va en `main.jsx` (y no solo en la pantalla de eventos) porque la ficha de
// cualquier movimiento muestra "🎉 Asociar a un evento" y los formularios de
// carga ofrecen elegir uno. Son dos colecciones chicas: unos pocos eventos y
// un doc por movimiento asociado.
import { createContext, useContext, useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useAuth }  from './AuthContext'
import { useHogar } from './HogarContext'
import { escucharVarias } from '../services/escucha'
import {
  crearEvento, editarEvento, borrarEvento, cambiarRubros, cambiarPendientes, anotarHistorial,
  asignarAEvento, desasignarDeEvento, ordenEventos, ordenAsignaciones, COL_ASIGNACIONES,
} from '../services/eventosService'
import { idDeAsignacion } from '../utils/eventos'

const EventosContext = createContext(null)

export function EventosProvider({ children }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const [eventos, setEventos] = useState([])
  const [asignaciones, setAsignaciones] = useState([])
  const [loading, setLoading] = useState(true)
  const yaCargo = useRef(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!hogar?.id) { setEventos([]); setAsignaciones([]); setLoading(false); return }
    if (!yaCargo.current) setLoading(true)
    return escucharVarias(hogar.id, [
      { coleccion: 'eventos', onDatos: setEventos, ordenar: ordenEventos },
      { coleccion: COL_ASIGNACIONES, onDatos: setAsignaciones, ordenar: ordenAsignaciones },
    ], {
      onError: setError,
      onListo: () => { yaCargo.current = true; setLoading(false) },
    })
  // ⚠️ el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  const porComprobante = useMemo(() => new Map(asignaciones.map(a => [idDeAsignacion(a), a])), [asignaciones])
  // v3.15.0: los eventos que existen. Una parte de un evento borrado no ocupa
  // lugar y se limpia la próxima vez que se reescribe esa asociación.
  const vivos = useMemo(() => new Set(eventos.map(e => e.id)), [eventos])
  const recargar = useCallback(async () => {}, [])

  const conError = (fn) => async (...args) => {
    try { const out = await fn(...args); setError(null); return out }
    catch (err) { console.error('Error en eventos:', err); setError(err); throw err }
  }

  const api = {
    eventos, asignaciones, vivos, loading, error, recargar,
    limpiarError: () => setError(null),
    asignacionDe: (compId) => porComprobante.get(compId) || null,
    crear: conError(async (d) => { if (hogar) return crearEvento(d, hogar.id, user) }),
    editar: conError((id, d) => editarEvento(id, d, user)),
    borrar: conError(async (id) => {
      // Primero se sueltan los movimientos (que NO se borran), después el evento
      for (const a of asignaciones) {
        if ((a.partes || []).some(p => p.eventoId === id)) {
          await desasignarDeEvento({ comprobanteId: idDeAsignacion(a), eventoId: id, user })
        }
      }
      return borrarEvento(id)
    }),
    cambiarRubros: conError((id, fn) => cambiarRubros(id, fn, user)),
    cambiarPendientes: conError((id, fn) => cambiarPendientes(id, fn, user)),
    anotarHistorial: conError((id, entrada) => anotarHistorial(id, entrada, user)), // v3.13.0
    asignar: conError(({ comprobante, eventoId, partes }) =>
      asignarAEvento({ comprobante, eventoId, partes, hogarId: hogar?.id, user, vivos })),
    desasignar: conError(({ comprobanteId, eventoId }) => desasignarDeEvento({ comprobanteId, eventoId, user })),
  }

  return <EventosContext.Provider value={api}>{children}</EventosContext.Provider>
}

/** Fuera del provider devuelve una versión vacía: la ficha se monta en pruebas sin él. */
const VACIO = { eventos: [], asignaciones: [], loading: false, error: null, asignacionDe: () => null }
export const useEventos = () => useContext(EventosContext) || VACIO
