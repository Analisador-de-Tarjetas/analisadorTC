// src/components/UI/RepartoRecargas.jsx
//
// v2.680.0: 📊 EN QUÉ SE FUE LA PLATA DE LAS RECARGAS — el bloque, UNO solo.
//
// Lo usan Caja del mes (💳 Financiamiento utilizado) y las recargas de cada
// cuenta. Recibe el reparto ya hecho (`repartoDeRecargas`): los renglones +
// "sin marcar" suman la liquidez. Tocar un renglón filtra, si quien lo usa
// pasa `onFiltrar`.
import { formatMonto } from '../../utils/dinero'
import CabeceraComparacion, { ComparacionDeFila } from '../History/ComparacionCategorias' // v2.698.0

/**
 * v2.698.0: `comparacion` (de `comparacionDeDestinos`) suma a cada renglón lo
 * mismo que tienen ingresos y egresos: contra el mes anterior, contra el
 * promedio, y las barritas —que se tocan y muestran los números—.
 */
export default function RepartoRecargas({ reparto, filtro = null, onFiltrar = null, titulo = '📊 En qué se fue', comparacion = null }) {
  if (!reparto || !(reparto.total > 0)) return null
  const Fila = onFiltrar ? 'button' : 'div'
  const comp = comparacion?.anterior ? comparacion : null
  const compDe = (id) => {
    const fila = comp?.filas.find(f => f.id === id)
    return fila ? <ComparacionDeFila anterior={comp.anterior} fila={fila} /> : null
  }
  return (
    <div>
      <p className="text-nota font-semibold text-amber-900 uppercase tracking-wide">{titulo}</p>
      {comp && (
        <div className="mt-1">
          <CabeceraComparacion datos={comp} label={(id) => {
            const f = comp.filas.find(x => x.id === id)
            return f ? `${f.icono} ${f.nombre}` : id
          }} />
        </div>
      )}
      <div className="mt-1 space-y-0.5">
        {reparto.destinos.map(d => {
          const on = filtro === d.id
          return (
            <Fila key={d.id} {...(onFiltrar ? { type: 'button', onClick: () => onFiltrar(on ? null : d.id) } : {})}
                  className={`block w-full py-2 px-1 -mx-1 rounded-lg text-left ${on ? 'bg-amber-100' : onFiltrar ? 'hover:bg-amber-100/60' : ''}`}>
              <span className="flex items-center gap-2">
                {/* v2.907.0: más angosto en el teléfono: a 360px el renglón se pasaba 15px */}
                <span className="text-aux text-gray-800 w-28 sm:w-36 flex-shrink-0 truncate">{d.icono} {d.label}{on ? ' ✓' : ''}</span>
                <span className="flex-1 min-w-[1rem] h-1.5 rounded-full bg-amber-100 overflow-hidden">
                  <span className="block h-full rounded-full bg-amber-500" style={{ width: `${(d.monto / reparto.total) * 100}%` }} />
                </span>
                <span className="text-aux font-semibold text-gray-900 whitespace-nowrap tabular-nums">{formatMonto(d.monto)}</span>
                <span className="text-nota text-gray-500 w-8 text-right flex-shrink-0">{Math.round((d.monto / reparto.total) * 100)}%</span>
              </span>
              {compDe(d.id)}
            </Fila>
          )
        })}
        {reparto.sinMarcar > 0.5 && (
          <Fila {...(onFiltrar ? { type: 'button', onClick: () => onFiltrar(filtro === 'sin' ? null : 'sin') } : {})}
                className={`w-full flex flex-wrap items-center gap-2 py-2 px-1 -mx-1 rounded-lg text-left ${filtro === 'sin' ? 'bg-amber-100' : onFiltrar ? 'hover:bg-amber-100/60' : ''}`}>
            <span className="text-aux text-gray-500 flex-1 min-w-0">
              ❔ Sin marcar{filtro === 'sin' ? ' ✓' : ''}
              <span className="block text-nota">Abrí cada recarga y elegí en qué se fue</span>
            </span>
            <span className="text-aux font-semibold text-gray-500 whitespace-nowrap">{formatMonto(reparto.sinMarcar)}</span>
            {comp && <span className="block w-full">{compDe('sin')}</span>}
          </Fila>
        )}
      </div>
    </div>
  )
}
