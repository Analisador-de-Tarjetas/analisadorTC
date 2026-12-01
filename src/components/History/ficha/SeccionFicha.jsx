// src/components/History/ficha/SeccionFicha.jsx
//
// v2.836.0: una sección de la ficha del movimiento. Título claro y, si es
// plegable, se pliega SOLO A LA VISTA: el contenido queda montado (`hidden`),
// así ningún campo, botón ni prueba depende de que esté abierta.
import { useState } from 'react'

export default function SeccionFicha({ id, titulo, plegable = false, abierta = true, resumen = null,
                                       ancho = false, tono = 'neutro', children }) {
  const [abierto, setAbierto] = useState(abierta)
  const fondo = { neutro: 'bg-white border-gray-200', aviso: 'bg-amber-50/40 border-amber-200',
                  suave: 'bg-gray-50 border-gray-100' }[tono] || 'bg-white border-gray-200'
  return (
    <section data-seccion-ficha={id} data-abierta={abierto ? 'si' : 'no'}
             className={`rounded-2xl border ${fondo} ${ancho ? 'lg:col-span-2' : ''}`}>
      {plegable ? (
        <button type="button" onClick={() => setAbierto(a => !a)} aria-expanded={abierto}
                className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
          <span className="min-w-0">
            <span className="block text-aux font-semibold text-gray-700 uppercase tracking-wide">{titulo}</span>
            {!abierto && resumen && <span className="block text-nota text-gray-500 truncate mt-0.5">{resumen}</span>}
          </span>
          <span className="text-aux text-gray-500 shrink-0">{abierto ? '▾' : '▸'}</span>
        </button>
      ) : (
        <p className="px-4 pt-3 text-aux font-semibold text-gray-700 uppercase tracking-wide">{titulo}</p>
      )}
      <div className={`px-4 pb-4 ${plegable ? '' : 'pt-2'} space-y-3 ${abierto ? '' : 'hidden'}`}>
        {children}
      </div>
    </section>
  )
}
