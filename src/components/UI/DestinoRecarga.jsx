// src/components/UI/DestinoRecarga.jsx
//
// v2.679.0: ¿EN QUÉ SE VA LA PLATA DE ESTA RECARGA?
//
// Dos piezas con los MISMOS destinos (`DESTINOS_RECARGA`):
//   · <ElegirDestino> — un toque, al cargar la recarga: "todo para X".
//   · <EditorDestinoRecarga> — en el detalle: cambiarlo, o REPARTIRLA en
//     montos ("$300.000 la tarjeta, $200.000 el súper").
// Guardan `recarga_destino` en la pata que entra; el número lo arma
// `repartoDeRecargas`.
import { useState } from 'react'
import { formatMonto } from '../../utils/dinero'
import { destinoInfo, todoPara } from '../../utils/recargas'
import { useDestinosRecarga } from '../../hooks/useDestinosRecarga' // v2.681.0: los del hogar
import ModalDestinosRecarga from './ModalDestinosRecarga'          // v2.681.0

export function ElegirDestino({ value, onChange }) {
  const { visibles } = useDestinosRecarga()
  const [editando, setEditando] = useState(false)
  return (
    <div className="flex flex-wrap gap-1.5">
      {visibles.map(d => {
        const on = value === d.id
        return (
          <button key={d.id} type="button" onClick={() => onChange(on ? '' : d.id)}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    on ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-gray-700 border-gray-200 hover:border-amber-400'}`}>
            {on ? '✓ ' : ''}{d.icono} {d.label}
          </button>
        )
      })}
      {/* v2.681.0: agregar y modificar los destinos, desde donde se eligen */}
      <button type="button" onClick={() => setEditando(true)}
              className="px-2.5 py-2 rounded-full text-aux font-medium border border-dashed border-amber-300 text-amber-800 hover:bg-amber-50">
        ⚙️ Editar destinos
      </button>
      {editando && <ModalDestinosRecarga onClose={() => setEditando(false)} />}
    </div>
  )
}

export default function EditorDestinoRecarga({ neto = 0, destino = {}, onGuardar, guardando = false }) {
  const { lista, visibles } = useDestinosRecarga()
  const [repartiendo, setRepartiendo] = useState(false)
  // Al repartir: los visibles + los que esta recarga ya usa aunque estén ocultos
  const paraRepartir = [...visibles, ...lista.filter(d => d.oculto && destino[d.id])]
  const [montos, setMontos] = useState(() => Object.fromEntries(
    paraRepartir.map(d => [d.id, destino[d.id] ? String(destino[d.id]) : ''])))

  const entradas = Object.entries(destino)
  const asignado = entradas.reduce((s, [, v]) => s + v, 0)
  const unSolo = entradas.length === 1 && Math.abs(asignado - neto) < 0.5 ? entradas[0][0] : null
  const sumaRepartida = Object.values(montos).reduce((s, v) => s + (Number(v) || 0), 0)
  const falta = Math.round((neto - sumaRepartida) * 100) / 100

  return (
    <div className="pt-1.5 mt-1 border-t border-orange-200/70">
      <p className="text-nota font-semibold text-orange-900 uppercase tracking-wide">📊 ¿En qué se va esta plata?</p>

      {!repartiendo ? (
        <>
          {entradas.length > 1 || (entradas.length === 1 && !unSolo) ? (
            <div className="mt-1 space-y-0.5">
              {entradas.map(([id, v]) => (
                <p key={id} className="text-aux text-gray-700 flex justify-between">
                  <span>{destinoInfo(id, lista).icono} {destinoInfo(id, lista).label}</span><strong>{formatMonto(v)}</strong>
                </p>
              ))}
              {neto - asignado > 0.5 && (
                <p className="text-aux text-gray-500 flex justify-between"><span>Sin marcar</span><span>{formatMonto(neto - asignado)}</span></p>
              )}
            </div>
          ) : null}
          <div className="mt-1.5">
            <ElegirDestino value={unSolo || ''}
                           onChange={(id) => onGuardar?.(todoPara(id, neto))} />
          </div>
          <button type="button" onClick={() => setRepartiendo(true)} disabled={guardando}
                  className="mt-1 text-nota font-medium text-orange-800 hover:text-orange-900 py-2">
            ✂️ Repartirla entre varios
          </button>
        </>
      ) : (
        <div className="mt-1.5 space-y-1.5">
          {paraRepartir.map(d => (
            <label key={d.id} className="flex items-center gap-2 text-aux text-gray-700">
              <span className="flex-1 min-w-0 truncate">{d.icono} {d.label}</span>
              <input type="number" min="0" step="0.01" inputMode="decimal" className="input !py-2 w-32 text-right"
                     aria-label={`Monto para ${d.label}`}
                     value={montos[d.id] ?? ''} onChange={(e) => setMontos(m => ({ ...m, [d.id]: e.target.value }))} />
            </label>
          ))}
          <p className={`text-nota ${falta < -0.5 ? 'text-rose-600' : 'text-gray-500'}`}>
            {Math.abs(falta) < 0.5 ? '✓ Repartida entera'
              : falta > 0 ? `Quedan ${formatMonto(falta)} sin marcar`
              : `Te pasaste ${formatMonto(-falta)}: se cuenta solo hasta ${formatMonto(neto)}`}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setRepartiendo(false)}
                    className="flex-1 py-2 rounded-lg border border-gray-200 bg-white text-aux text-gray-600">Cancelar</button>
            <button type="button" disabled={guardando}
                    onClick={async () => {
                      const limpio = Object.fromEntries(Object.entries(montos)
                        .map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v > 0))
                      await onGuardar?.(limpio)
                      setRepartiendo(false)
                    }}
                    className="flex-1 py-2 rounded-lg bg-amber-600 text-white text-aux font-semibold disabled:opacity-40">
              {guardando ? 'Guardando…' : 'Guardar reparto'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
