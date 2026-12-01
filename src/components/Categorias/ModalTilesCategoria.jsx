// src/components/Categorias/ModalTilesCategoria.jsx
//
// v2.908.0: 🔲 ELEGIR LA CATEGORÍA EN TILES.
//
// El <select> obliga a leer una lista larga en letra chica; acá cada
// categoría es un tile con su ícono, agrupado por el bloque del hogar, con un
// buscador arriba. Lo abre `SelectCategoria` (la pieza de TODAS las cargas),
// así que no hay que sumarlo pantalla por pantalla. Recibe los bloques YA
// armados por el selector: la misma lista, el mismo filtro de dirección y las
// mismas categorías históricas fuera.
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import ModalBase from '../UI/ModalBase'
import { plano } from '../../utils/textoPlano'

const nombreDe = (c) => c.nombre || String(c.label || c.value).replace(/^\S+\s/, '')
const iconoDe = (c) => c.icono || String(c.label || '').split(' ')[0] || '🏷️'

/**
 * @param bloques  los de `agruparCategorias` ({ id, icono, nombre, categorias })
 * @param onElegir (value) => void
 * @param onNueva  () => void — abre la creación (opcional)
 */
export default function ModalTilesCategoria({ bloques = [], value = '', onElegir, onNueva = null, onClose, titulo = 'Categoría' }) {
  const [buscar, setBuscar] = useState('')
  const q = plano(buscar)
  const visibles = useMemo(() => (q
    ? bloques.map(b => ({ ...b, categorias: b.categorias.filter(c => plano(`${nombreDe(c)} ${b.nombre}`).includes(q)) }))
      .filter(b => b.categorias.length)
    : bloques), [bloques, q])

  // ⚠️ En un portal y por encima de todo: el selector vive adentro de otros
  // modales (z-60/z-70) y el toque no tiene que llegar a lo de atrás.
  return createPortal(
    <div className="relative z-[90]" data-modal-tiles-categoria onClick={(e) => e.stopPropagation()}>
      <ModalBase titulo={`🔲 ${titulo}`} sub="Tocá la que corresponde" color="from-brand-500 to-brand-700"
                 onClose={onClose} ancho="sm:max-w-2xl" grande>
        <input className="input" value={buscar} onChange={(e) => setBuscar(e.target.value)} autoFocus
               placeholder="🔎 Buscar categoría" aria-label="Buscar categoría" data-buscar-categoria />
        <div className="mt-3 space-y-3">
          {visibles.map(b => (
            <section key={b.id} data-bloque-tiles={b.id}>
              <p className="text-nota font-semibold text-gray-500 uppercase tracking-wide mb-1.5">{b.icono} {b.nombre}</p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {b.categorias.map(c => {
                  const on = c.value === value
                  return (
                    <button key={c.value} type="button" onClick={() => onElegir(c.value)} aria-pressed={on}
                            data-tile-categoria-elegir={c.value}
                            className={`rounded-xl border px-1.5 py-2 text-center min-w-0 transition-colors ${on
                              ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 hover:border-brand-300 text-gray-800'}`}>
                      <span className="block text-xl leading-none" aria-hidden="true">{iconoDe(c)}</span>
                      <span className="block mt-1 text-aux font-medium leading-tight break-words">{nombreDe(c)}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
          {!visibles.length && <p className="text-aux text-gray-600">Ninguna categoría se llama así.</p>}
          {onNueva && (
            <button type="button" onClick={onNueva} data-tile-categoria-nueva
                    className="w-full rounded-xl border border-dashed border-brand-300 py-2 text-aux font-semibold text-brand-700 hover:bg-brand-50">
              ➕ Nueva categoría…
            </button>
          )}
        </div>
      </ModalBase>
    </div>,
    document.body)
}
