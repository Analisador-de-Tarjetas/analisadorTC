// src/components/UI/SwipeableRow.jsx
// Fila swipeable: arrastrar a la izquierda en mobile revela los botones Editar y Eliminar

import { useState, useRef } from 'react'

const SWIPE_THRESHOLD = 40   // mínimo px para activar
const MAX_SWIPE       = 140  // hasta cuánto se puede arrastrar

export default function SwipeableRow({ children, onEdit, onDelete }) {
  const [translateX,  setTranslateX ] = useState(0)
  const [isDragging,  setIsDragging ] = useState(false)
  const startX = useRef(null)
  const currentX = useRef(0)

  const onTouchStart = (e) => {
    startX.current = e.touches[0].clientX
    currentX.current = translateX
    setIsDragging(true)
  }

  const onTouchMove = (e) => {
    if (startX.current === null) return
    const deltaX = e.touches[0].clientX - startX.current
    let newX = currentX.current + deltaX
    // Solo permite swipe a la izquierda
    newX = Math.max(-MAX_SWIPE, Math.min(0, newX))
    setTranslateX(newX)
  }

  const onTouchEnd = () => {
    setIsDragging(false)
    if (translateX < -SWIPE_THRESHOLD) {
      setTranslateX(-MAX_SWIPE) // queda abierto
    } else {
      setTranslateX(0)          // se cierra
    }
    startX.current = null
  }

  const handleClose = () => setTranslateX(0)

  const handleEdit = (e) => {
    e.stopPropagation()
    handleClose()
    onEdit?.()
  }
  const handleDelete = (e) => {
    e.stopPropagation()
    handleClose()
    onDelete?.()
  }

  return (
    <div className="relative overflow-hidden">
      {/* Botones de acción (atrás del contenido) */}
      <div className="absolute inset-y-0 right-0 flex items-stretch">
        <button
          onClick={handleEdit}
          className="w-16 bg-brand-500 text-white text-aux font-medium flex flex-col items-center justify-center gap-0.5"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          <span>Editar</span>
        </button>
        <button
          onClick={handleDelete}
          className="w-16 bg-rose-500 text-white text-aux font-medium flex flex-col items-center justify-center gap-0.5"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
          <span>Borrar</span>
        </button>
      </div>

      {/* Contenido en primer plano */}
      <div
        className="bg-white relative"
        style={{
          transform: `translateX(${translateX}px)`,
          transition: isDragging ? 'none' : 'transform 0.25s ease-out',
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {children}
      </div>
    </div>
  )
}
