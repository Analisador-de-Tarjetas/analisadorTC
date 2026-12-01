// src/hooks/useDestinosRecarga.js
//
// v2.681.0: los destinos de las recargas DEL HOGAR, y cómo guardarlos.
// Al guardar se actualiza en memoria con `setHogar` (optimista); desde la
// v2.895.0 el hogar escucha en vivo y el snapshot trae lo mismo.
import { useMemo } from 'react'
import { useHogar } from '../context/HogarContext'
import { armarDestinosRecarga } from '../utils/recargas'
import { guardarDestinosRecarga } from '../services/hogarService'

export function useDestinosRecarga() {
  const { hogar, setHogar } = useHogar() || {}
  const lista = useMemo(() => armarDestinosRecarga(hogar), [hogar])
  const guardar = async (nueva) => {
    if (!hogar?.id) return
    const guardada = await guardarDestinosRecarga(hogar.id, nueva)
    setHogar?.(h => (h ? { ...h, destinosRecarga: guardada } : h))
  }
  return { lista, visibles: lista.filter(d => !d.oculto), guardar }
}
