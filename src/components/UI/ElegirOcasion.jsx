// src/components/UI/ElegirOcasion.jsx
//
// v2.930.0: 🍽️ la ocasión de consumo AL CARGAR (y el chip para cambiarla en la
// ficha). Es la pieza de las cinco puertas de carga (`scripts/puertas.mjs`).
//
// ⚠️ Solo aparece si la categoría elegida se analiza por ocasión (`usaOcasion`:
// hoy "Comidas con gusto"); con otra categoría no dibuja nada.
// ⚠️ La sugerencia (`sugerirOcasion`, la MISMA de 🔎 Revisar ocasiones) se
// muestra y NUNCA se aplica sola: una ocasión la pone una persona. Sin elegir,
// el movimiento queda ⏳ pendiente y se revisa después desde el análisis.
import { useMemo } from 'react'
import { useCategorias } from '../../context/CategoriasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { OCASIONES, ocasionInfo, esOcasionValida } from '../../data/ocasiones'
import { usaOcasion, sugerirOcasion } from '../../utils/ocasionConsumo'

const etiqueta = (id) => { const o = ocasionInfo(id); return o ? `${o.emoji} ${o.label}` : '' }

/** La categoría (objeto) de un valor, y si lleva ocasión. */
function useOcasionDe(categoria) {
  const cats = useCategorias()?.categorias || []
  const cat = cats.find(c => c.value === categoria) || null
  return { cat, lleva: !!categoria && usaOcasion(cat) }
}

/**
 * Chips de un toque (tocar la elegida la suelta).
 * @param categoria  value de la categoría elegida
 * @param valor      la ocasión elegida ('' / null = ninguna)
 * @param mov        el movimiento como está (concepto, hora, comercio…) para sugerir
 * @param interna    una transferencia entre tus cuentas no lleva ocasión
 */
export default function ElegirOcasion({ categoria, valor, onCambiar, mov = null, interna = false, titulo = true }) {
  const { lleva } = useOcasionDe(categoria)
  const comprobantes = useDirectorio()?.comprobantes
  const confirmados = useMemo(() => (lleva ? (comprobantes || [])
    .filter(c => c?.categoria === categoria && esOcasionValida(c.ocasion)) : []), [lleva, comprobantes, categoria])
  const sug = useMemo(() => (lleva && mov ? sugerirOcasion(mov, { confirmados }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lleva, confirmados, mov?.concepto, mov?.notas, mov?.hora, mov?.receptor, mov?.nombre_real, mov?.items])
  if (!lleva || interna) return null
  const elegida = esOcasionValida(valor) ? valor : ''
  const tocar = (id) => onCambiar(id === elegida ? null : id)

  return (
    <div data-elegir-ocasion-carga>
      {titulo && <p className="label">🍽️ ¿En qué ocasión fue?</p>}
      <div className="flex flex-wrap gap-1.5">
        {OCASIONES.map(o => (
          <button key={o.id} type="button" onClick={() => tocar(o.id)} title={o.ayuda || ''}
                  data-ocasion-chip={o.id} aria-pressed={elegida === o.id}
                  className={`px-2.5 py-2 rounded-full text-aux font-semibold border transition-colors ${
                    elegida === o.id ? 'bg-brand-600 border-brand-600 text-white'
                      : sug?.ocasion === o.id ? 'bg-white text-brand-700 border-dashed border-brand-300'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>
            {o.emoji} {o.label}
          </button>
        ))}
      </div>
      {sug?.ocasion && sug.ocasion !== elegida && (
        <div className="mt-1.5">
          <button type="button" onClick={() => onCambiar(sug.ocasion)} data-usar-ocasion-sugerida={sug.ocasion}
                  className="text-aux text-brand-600 hover:text-brand-700 font-semibold py-2">
            💡 ¿Fue {etiqueta(sug.ocasion)}? — usar
            {sug.confianza !== 'alta' && <span className="font-normal text-gray-500"> (no estoy seguro)</span>}
          </button>
          <p className="text-nota text-gray-500 leading-relaxed">{sug.motivo}</p>
        </div>
      )}
      {!elegida && (
        <p className="text-nota text-gray-500 mt-1">
          Opcional. Si no la elegís queda ⏳ pendiente, y la podés poner después desde la ficha o desde 🔎 Revisar ocasiones.
        </p>
      )}
    </div>
  )
}

/**
 * El chip de la ficha: muestra la ocasión y la cambia con un select (como la
 * finalidad). Solo con una categoría que lleva ocasión.
 */
export function ChipOcasion({ categoria, valor, onCambiar, guardando = false }) {
  const { lleva } = useOcasionDe(categoria)
  if (!lleva) return null
  const elegida = esOcasionValida(valor) ? valor : ''
  return (
    <label data-chip-ocasion={elegida || 'pendiente'}
           className={`badge bg-gray-100 text-gray-700 text-aux font-semibold relative cursor-pointer transition-shadow hover:ring-2 hover:ring-gray-300 ${guardando ? 'opacity-60' : ''}`}
           title="En qué ocasión fue (desayuno, almuerzo, merienda…)">
      {guardando ? '⏳ Guardando…' : elegida ? etiqueta(elegida) : '🍽️ ¿Qué ocasión?'}
      <span className="ml-1 opacity-50">▾</span>
      <select value={elegida} disabled={guardando} onChange={(e) => onCambiar(e.target.value || null)}
              aria-label="Ocasión de consumo" data-select-ocasion
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
        <option value="">— Sin ocasión (pendiente) —</option>
        {OCASIONES.map(o => <option key={o.id} value={o.id}>{o.emoji} {o.label}</option>)}
      </select>
    </label>
  )
}
