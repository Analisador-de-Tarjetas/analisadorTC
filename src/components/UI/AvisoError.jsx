// src/components/UI/AvisoError.jsx
// v2.420.0: el cartelito que aparece cuando algo no se pudo guardar.
//
// Chico a propósito: va adentro del formulario que falló, pegado al botón que
// tocaste, y no como un alert que tapa la pantalla y te hace perder lo que
// estabas escribiendo.
import { mensajeDeError } from '../../utils/erroresFirebase'

export default function AvisoError({ error, className = '' }) {
  if (!error) return null
  const { titulo, detalle } = mensajeDeError(error)
  return (
    <div className={`rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 ${className}`}>
      <p className="text-aux font-semibold text-rose-900">{titulo}</p>
      <p className="text-nota text-rose-800 leading-relaxed mt-0.5">{detalle}</p>
    </div>
  )
}
