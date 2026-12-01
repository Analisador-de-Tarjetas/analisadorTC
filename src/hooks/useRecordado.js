// src/hooks/useRecordado.js
//
// v2.684.0: un estado que el teléfono recuerda entre visitas — si un panel lo
// dejaste abierto o plegado. Es una comodidad de ESTE dispositivo (vive en
// localStorage): no viaja al otro teléfono ni a la base, y si el navegador no
// deja guardar, arranca en el valor inicial y listo.
import { useState, useCallback } from 'react'

export function useRecordado(clave, inicial) {
  const [valor, setValor] = useState(() => {
    try {
      const guardado = localStorage.getItem(clave)
      return guardado === null ? inicial : JSON.parse(guardado)
    } catch { return inicial }
  })
  const guardar = useCallback((nuevo) => {
    setValor(prev => {
      const v = typeof nuevo === 'function' ? nuevo(prev) : nuevo
      try { localStorage.setItem(clave, JSON.stringify(v)) } catch {}
      return v
    })
  }, [clave])
  return [valor, guardar]
}
