// src/hooks/useTiposPersonalizados.js
// Tipos personalizados de movimiento, guardados EN EL HOGAR (Firestore)
// para que se sincronicen entre todos los dispositivos y miembros.
// Antes vivían en localStorage → solo se veían en el dispositivo que los creó.

import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { useHogar } from '../context/HogarContext'
import { limpiar } from '../services/escribir' // v2.441.0

const KEY_LOCAL = 'gf_tipos_personalizados' // legado: migramos si hay algo acá

function validar(lista) {
  if (!Array.isArray(lista)) return []
  return lista
    .filter(x => x && typeof x.nombre === 'string' && x.nombre.trim())
    .map(x => ({
      nombre: String(x.nombre),
      icono: String(x.icono || '🔁'),
      direccion: x.direccion === 'ingreso' ? 'ingreso' : 'egreso', // v2.83.0
    }))
}

export function useTiposPersonalizados() {
  const { hogar, recargar } = useHogar()

  // Fuente de verdad: el doc del hogar. Merge con lo local viejo (una vez).
  const delHogar = validar(hogar?.tiposPersonalizados)
  let locales = []
  try {
    const raw = localStorage.getItem(KEY_LOCAL)
    locales = validar(raw ? JSON.parse(raw) : [])
  } catch { locales = [] }
  // Los locales que no estén en el hogar se muestran igual (y al primer guardado suben)
  const tipos = [...delHogar, ...locales.filter(l => !delHogar.some(h => h.nombre === l.nombre))]

  const guardar = async (lista) => {
    const limpia = validar(lista)
    try {
      if (hogar?.id) {
        await updateDoc(doc(db, 'hogares', hogar.id), limpiar({ tiposPersonalizados: limpia }))
        // Migración: una vez subidos al hogar, limpiamos lo local
        try { localStorage.removeItem(KEY_LOCAL) } catch {}
        if (recargar) await recargar()
      } else {
        // Sin hogar (raro): fallback local
        localStorage.setItem(KEY_LOCAL, JSON.stringify(limpia))
      }
    } catch (e) {
      console.error('[tiposPersonalizados] no pude guardar en el hogar:', e)
      try { localStorage.setItem(KEY_LOCAL, JSON.stringify(limpia)) } catch {}
    }
  }

  return [tipos, guardar]
}
