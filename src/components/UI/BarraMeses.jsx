// src/components/UI/BarraMeses.jsx
// v2.76.0: barra horizontal de navegación de meses, compartida.
// Reemplaza los 3 navegadores duplicados (Movimientos, resumen del miembro,
// Servicios). Soporta deslizar (swipe) en mobile para cambiar de mes.
import { useRef } from 'react'

export default function BarraMeses({
  offset,            // número de meses respecto de hoy (0 = actual)
  onOffset,          // (nuevoOffset) => void
  min = null,        // offset mínimo (ej: 0 para no ir al pasado); null = sin límite
  label,             // nodo: texto principal del centro
  subLabel = null,   // nodo: texto chico debajo
  onCentro = null,   // click en el centro (default: volver a offset 0)
  tema = 'claro',    // 'claro' | 'oscuro' (oscuro = sobre gradiente de color)
  className = '',
  extra = null,      // v2.955.0: un botón más a la derecha (el 🔍 del detalle de cuenta)
  extraIzquierda = null, // v2.972.0: uno a la izquierda del ‹ (el 🗓️), por simetría
}) {
  const touchX = useRef(null)
  const oscuro = tema === 'oscuro'
  const prevDisabled = min !== null && offset <= min

  const prev = () => { if (!prevDisabled) onOffset(offset - 1) }
  const next = () => onOffset(offset + 1)

  const onTouchStart = (e) => { touchX.current = e.touches[0].clientX }
  const onTouchEnd = (e) => {
    if (touchX.current === null) return
    const dx = e.changedTouches[0].clientX - touchX.current
    touchX.current = null
    if (Math.abs(dx) < 50) return
    if (dx < 0) next(); else prev()
  }

  const btn = oscuro
    ? 'bg-white/20 hover:bg-white/30 text-white'
    : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'

  return (
    <div className={`flex items-center justify-between gap-2 ${oscuro ? '' : 'bg-gray-50 rounded-xl p-2'} ${className}`}
         onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {extraIzquierda}
      {/* v2.531.0: con nombre. Un botón cuyo único contenido es "‹" no lo puede
          leer un lector de pantalla ni pedir un test por lo que hace. */}
      <button type="button" onClick={prev} disabled={prevDisabled} aria-label="Mes anterior"
              className={`w-8 h-8 flex items-center justify-center rounded-lg disabled:opacity-30 flex-shrink-0 ${btn}`}>‹</button>
      <button type="button" onClick={onCentro || (() => onOffset(0))} className="text-center flex-1 px-2 min-w-0">
        <p className={`text-aux font-bold first-letter:uppercase truncate ${oscuro ? 'text-white' : 'text-gray-800'}`}>{label}</p>
        {subLabel && (
          <p className={`text-aux truncate ${oscuro ? 'text-white/80' : 'text-gray-500'}`}>{subLabel}</p>
        )}
      </button>
      <button type="button" onClick={next} aria-label="Mes siguiente"
              className={`w-8 h-8 flex items-center justify-center rounded-lg flex-shrink-0 ${btn}`}>›</button>
      {extra}
    </div>
  )
}
