// src/hooks/usePreferenciasCuenta.js
//
// v2.953.0: las secciones abiertas del detalle de una cuenta, recordadas por
// usuario + cuenta en ESTE dispositivo (ver utils/preferenciasCuenta.js).
// Cada cambio se guarda al tocarlo; si el navegador no deja leer o guardar,
// la pantalla sigue con los valores iniciales.
import { useCallback, useEffect, useState } from 'react'
import { clavePreferencias, leerPreferencias, conSeccion } from '../utils/preferenciasCuenta'

const leer = (clave) => {
  try { return leerPreferencias(localStorage.getItem(clave)) } catch { return leerPreferencias(null) }
}

export function usePreferenciasCuenta(uid, cuentaId) {
  const clave = clavePreferencias(uid, cuentaId)
  const [estado, setEstado] = useState(() => ({ clave, prefs: leer(clave) }))
  // otra cuenta (u otro usuario): sus propias preferencias
  useEffect(() => { if (estado.clave !== clave) setEstado({ clave, prefs: leer(clave) }) }, [clave, estado.clave])
  const prefs = estado.clave === clave ? estado.prefs : leer(clave)

  const alternar = useCallback((id, valor) => {
    setEstado(prev => {
      const base = prev.clave === clave ? prev.prefs : leer(clave)
      const nuevo = conSeccion(base, id, valor === undefined ? !base[id] : valor)
      try { localStorage.setItem(clave, JSON.stringify(nuevo)) } catch { /* sin storage: queda en la pantalla */ }
      return { clave, prefs: nuevo }
    })
  }, [clave])

  return [prefs, alternar]
}
