// src/components/UI/ElegirClaseIngreso.jsx
//
// v2.852.0: 💼 ¿QUÉ TIPO DE INGRESO ES? — AL CARGARLO.
//
// El tipo (Genuino, Adelanto, Para compras de otros…) se elegía recién en la
// ficha del movimiento, después. Ahora va en la carga, debajo de categoría y
// bloque (foto, Recibido y carga manual): es el momento en que uno sabe qué
// plata es.
//
// ⚠️ Lo deducido se MUESTRA, no se escribe solo: "🧠 sugerido" con su porqué
// (`claseSugerida`, la misma memoria de la ficha). Se guarda `clase_ingreso`
// recién cuando alguien toca un tipo — si se escribiera lo sugerido, la
// memoria votaría por sí misma y aprendería sus propios errores
// (`aprenderClases` solo cuenta lo elegido a mano).
import { useMemo, useState } from 'react'
import { useDirectorio } from '../../context/DirectorioContext'
import { useHogar } from '../../context/HogarContext'
import { aprenderClases, armarClasesIngreso, claseSugerida, claseElegida } from '../../utils/claseIngreso'

/** ¿Lleva tipo? Un ingreso recibido que no es entre cuentas propias ni una recarga. */
export const llevaClaseIngreso = (m) =>
  m?.tipo === 'transferencia_recibida' && !m?.interna && !m?.recarga_id

/**
 * Las clases del hogar, lo elegido y lo sugerido para este movimiento, y el
 * texto corto ("💼 Genuino", "🧠 💼 Genuino (sugerido)") para una fila plegada.
 */
export function useClaseIngreso(mov) {
  const dir = useDirectorio()
  const { hogar } = useHogar() || {}
  const comprobantes = dir?.comprobantes
  const dicc = useMemo(() => aprenderClases(comprobantes || []), [comprobantes])
  const clases = useMemo(
    () => armarClasesIngreso(hogar, comprobantes || []).filter(c => c.key !== 'recarga'),
    [hogar, comprobantes])
  const elegida = claseElegida(mov)
  const sugerida = elegida ? null : claseSugerida(mov, dicc)
  const label = (key) => clases.find(c => c.key === key)?.label || key
  const texto = elegida ? label(elegida) : sugerida ? `🧠 ${label(sugerida.clase)} (sugerido)` : 'Sin elegir'
  return { clases, elegida, sugerida, texto }
}

/**
 * @param mov       el movimiento como está en el formulario
 * @param onElegir  (key | null) => void — null = sacar la elección
 */
// v2.854.0: `plegable` = una fila que muestra lo elegido y se despliega al
// tocarla (en los formularios largos once botones ocupaban media pantalla).
// Elegir un tipo la vuelve a plegar.
export default function ElegirClaseIngreso({ mov, onElegir, plegable = false }) {
  const { clases, elegida, sugerida, texto } = useClaseIngreso(mov)
  const [abierto, setAbierto] = useState(false)
  if (!llevaClaseIngreso(mov)) return null
  if (plegable && !abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} aria-expanded={false} data-fila-clase-ingreso
              className="input w-full flex items-center justify-between gap-2 text-left">
        <span className="min-w-0">
          <span className={`block truncate ${elegida ? 'text-gray-900' : sugerida ? 'text-blue-700' : 'text-amber-700'}`}>{texto}</span>
          {!elegida && (
            <span className="block text-nota text-gray-500 truncate">
              {sugerida ? 'Tocá para confirmarlo o elegir otro' : 'Sin elegir cuenta como Genuino · tocá para elegir'}
            </span>
          )}
        </span>
        <span className="text-gray-500 shrink-0" aria-hidden="true">▾</span>
      </button>
    )
  }
  const elegir = (k) => { onElegir(k); if (plegable) setAbierto(false) }
  return (
    <div className="space-y-1.5" data-elegir-clase-ingreso>
      <div className="flex flex-wrap gap-1.5">
        {clases.map(cl => {
          const activo = elegida === cl.key
          const sugerido = !activo && sugerida?.clase === cl.key
          return (
            <button key={cl.key} type="button" title={cl.desc || undefined}
                    aria-pressed={activo} data-clase-ingreso={cl.key} data-sugerido={sugerido || undefined}
                    onClick={() => elegir(activo ? null : cl.key)}
                    className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                      activo ? 'bg-emerald-600 text-white'
                      : sugerido ? 'bg-emerald-50 text-emerald-800 border border-dashed border-emerald-400'
                      : 'bg-white text-gray-600 border border-gray-200 hover:border-emerald-400'}`}>
              {activo ? '✓ ' : sugerido ? '🧠 ' : ''}{cl.label}
            </button>
          )
        })}
      </div>
      {elegida ? (
        <p className="text-nota text-gray-500">Elegido por vos. Tocalo de nuevo para sacarlo.</p>
      ) : sugerida ? (
        <p className="text-nota text-blue-700">🧠 Sugerido: {sugerida.porque}. Tocalo para confirmarlo.</p>
      ) : (
        <p className="text-nota text-amber-700">Sin elegir cuenta como <strong>Genuino</strong> (ingreso tuyo). Si no lo es, elegí cuál.</p>
      )}
      {plegable && (
        <button type="button" onClick={() => setAbierto(false)} data-cerrar-clase-ingreso
                className="text-aux font-semibold text-brand-600 py-2">▴ Cerrar sin cambiar</button>
      )}
    </div>
  )
}
