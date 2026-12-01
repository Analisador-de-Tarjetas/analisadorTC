import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { useAuth } from './AuthContext'
import { obtenerHogarDelUsuario } from '../services/hogarService'
import { escucharDocumento } from '../services/escucha'

const HogarContext = createContext(null)

// v2.895.0: EL HOGAR EN VIVO.
//
// El documento del hogar guarda los ajustes que comparte la casa (topes,
// bloques, memoria de finalidad, días sin clase, colores, previsión de
// pagos…). Se leía UNA vez al abrir: lo que cambiaba el otro miembro no
// llegaba hasta recargar, y lo que esta pantalla guardaba armado con esa copia
// vieja le borraba el cambio.
//
// Ahora hay dos pasos:
//   1. saber CUÁL es tu hogar (la consulta de siempre: copia del teléfono
//      primero, servidor después — así abre sin señal);
//   2. ESCUCHAR ese documento: cada cambio, de quien sea, llega solo.
//
// ⚠️ La escucha se ata al ID (y al usuario), nunca al objeto: cada snapshot es
// un objeto nuevo y atarla a él la cortaría y reabriría en cada cambio.
// ⚠️ La escucha NO escribe nada: un cambio que llega se muestra y nada más.
// ⚠️ `setHogar` sigue andando para lo optimista: la escritura propia vuelve en
// el snapshot siguiente (Firestore la muestra antes de que conteste el
// servidor) y, si el servidor la rechaza, el snapshot la deshace.
// ⚠️ Si la escucha falla (permisos, cuota) se conserva el último dato y se
// avisa con `errorSincronizacion`: nunca se vacía el hogar por eso, que
// mandaría al onboarding a quien ya tiene uno.
export function HogarProvider({ children }) {
  const { user } = useAuth()
  const [hogar,   setHogar  ] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error,   setError  ] = useState(null) // v2.855.0
  const [errorSincronizacion, setErrorSincronizacion] = useState(null)
  const [intento, setIntento] = useState(0)   // reconectar = volver a abrir la escucha
  // `${uid}|${hogarId}` cuya escucha ya entregó datos: mientras esté viva,
  // releer el hogar es pagar de más (y el dato de la consulta puede ser MÁS
  // VIEJO que el del último snapshot).
  const enVivo = useRef(null)
  const uid = user?.uid || null
  const hogarId = hogar?.id || null
  const hayHogar = useRef(false)
  hayHogar.current = !!hogar

  const recargar = useCallback(async () => {
    if (!user) { setHogar(null); setLoading(false); return }
    if (enVivo.current?.startsWith(`${user.uid}|`)) return
    // El spinner de pantalla completa desmonta todo: solo si todavía no hay hogar.
    if (!hayHogar.current) setLoading(true)
    setError(null)
    let deCopia = null
    try { deCopia = await obtenerHogarDelUsuario(user.uid, { soloCache: true }) } catch { /* sin copia */ }
    if (deCopia && !enVivo.current) { setHogar(deCopia); setLoading(false) }
    try {
      const h = await obtenerHogarDelUsuario(user.uid)
      // Si mientras tanto la escucha ya trajo el hogar, manda la escucha.
      if (!enVivo.current || enVivo.current !== `${user.uid}|${h?.id}`) setHogar(h)
    } catch (err) {
      console.error('Error cargando hogar:', err)
      if (!deCopia && !enVivo.current) { setHogar(null); setError(err) }
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => { recargar() }, [recargar])

  useEffect(() => {
    if (!uid || !hogarId) return
    let activa = true
    const clave = `${uid}|${hogarId}`
    const cortar = escucharDocumento('hogares', hogarId, (datos) => {
      if (!activa) return
      // Borrado, o ya no sos miembro: lo mismo que diría abrir la app de nuevo.
      if (!datos || !(datos.miembros || []).includes(uid)) {
        enVivo.current = null
        setHogar(null)
        return
      }
      enVivo.current = clave
      setErrorSincronizacion(null)
      setError(null)
      setHogar(datos)
      setLoading(false)
    }, {
      onError: (err) => {
        if (!activa) return
        if (enVivo.current === clave) enVivo.current = null
        setErrorSincronizacion(err)
      },
    })
    return () => {
      activa = false
      if (enVivo.current === clave) enVivo.current = null
      cortar()
    }
  }, [uid, hogarId, intento])

  // Al cerrar sesión no queda nada del hogar anterior en memoria.
  useEffect(() => { if (!uid) { setErrorSincronizacion(null); enVivo.current = null } }, [uid])

  const reconectar = useCallback(() => { setErrorSincronizacion(null); setIntento(n => n + 1) }, [])

  return (
    <HogarContext.Provider value={{ hogar, loading, error, recargar, setHogar, errorSincronizacion, reconectar }}>
      {children}
    </HogarContext.Provider>
  )
}

export const useHogar = () => useContext(HogarContext)
