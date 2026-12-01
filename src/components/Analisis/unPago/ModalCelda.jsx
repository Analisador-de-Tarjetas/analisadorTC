// src/components/Analisis/unPago/ModalCelda.jsx
//
// v2.941.0: DE QUÉ ESTÁ HECHO un número de la tabla de 📈 Evolución. Tocar una
// celda (una categoría, "Otras", el total o las compras de un mes) abre sus
// compras agrupadas por categoría: "Otras" deja de ser una caja cerrada.
//
// Solo dibuja `desgloseDeCelda` (utils/unPago.js): Σ categorías = el número de
// la celda. No escribe nada.
//
// ⚠️ Va en z-[45]: arriba del encabezado de la app (z-40) y DEBAJO de la ficha
// del movimiento (ComprobanteModal, z-50), que se abre desde acá. Con ModalBase
// (z-60) la ficha quedaba detrás.
import { useEffect, useState } from 'react'
import { mesLabelKey } from '../../../utils/fechasMes'
import { pctAR } from '../../../utils/unPago'
import { ListaCompras } from './PartesUnPago'

const dia = (iso) => { const [, m, d] = String(iso || '').split('-'); return d ? `${d}/${m}` : '—' }

/**
 * @param d       `desgloseDeCelda(...)`
 * @param titulo  qué número es ("Supermercado", "Otras", "Total del mes")
 */
export function ModalCelda({ d, titulo, fmt, labelCat, nombreDe, tarjetaDe, onVer, onClose }) {
  const [abierta, setAbierta] = useState(() => (d?.filas.length === 1 ? d.filas[0].clave : null))
  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = antes }
  }, [])
  if (!d) return null
  return (
    <div className="fixed inset-0 z-[45] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }} onClick={(e) => e.target === e.currentTarget && onClose()}
         data-modal-celda>
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden" style={{ maxHeight: '88dvh' }}>
        <div className="flex-none px-4 py-3 bg-gradient-to-br from-brand-600 to-brand-700 text-white">
          <p className="text-titulo font-semibold first-letter:uppercase">{titulo} · {mesLabelKey(d.mes)}</p>
          <p className="text-aux opacity-90" data-total-celda>
            {fmt(d.total)} · {d.cantidad} {d.cantidad === 1 ? 'compra' : 'compras'}
            {d.fechas && ` · compradas del ${dia(d.fechas.desde)} al ${dia(d.fechas.hasta)}`}
          </p>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2">
          {!d.filas.length && <p className="text-aux text-gray-600">No hubo compras acá.</p>}
          {d.filas.length > 1 && (
            <p className="text-nota text-gray-500">{d.filas.length} categorías. Tocá una para ver sus compras.</p>
          )}
          <ul className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
            {d.filas.map(f => {
              const ab = abierta === f.clave
              return (
                <li key={f.clave} data-fila-celda={f.clave} className={f.pendiente ? 'bg-amber-50/60' : ''}>
                  <button type="button" onClick={() => setAbierta(ab ? null : f.clave)} aria-expanded={ab}
                          className="w-full text-left px-3 py-2">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 text-aux font-semibold text-gray-900 break-words">{ab ? '▾' : '▸'} {labelCat(f.clave)}</span>
                      <span className="text-aux font-semibold tabular-nums text-gray-900 shrink-0">{fmt(f.total)}</span>
                    </span>
                    <span className="block h-1.5 rounded-full bg-gray-100 mt-1 overflow-hidden" aria-hidden="true">
                      <span className={`block h-full rounded-full ${f.pendiente ? 'bg-amber-400' : 'bg-brand-500'}`} style={{ width: `${Math.min(100, f.pct)}%` }} />
                    </span>
                    <span className="block text-nota text-gray-500 mt-0.5">{pctAR(f.pct)}% · {f.cantidad} {f.cantidad === 1 ? 'compra' : 'compras'}</span>
                  </button>
                  {ab && (
                    <div className="px-3 pb-2">
                      <ListaCompras items={f.items} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe} tarjetaDe={tarjetaDe} onVer={onVer} />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
        <div className="flex-none border-t border-gray-200 bg-white px-4 py-3">
          <button type="button" onClick={onClose} className="btn-secondary w-full py-2" data-cerrar-celda>Cerrar</button>
        </div>
      </div>
    </div>
  )
}
