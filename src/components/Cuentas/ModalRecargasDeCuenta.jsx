// src/components/Cuentas/ModalRecargasDeCuenta.jsx
//
// v2.680.0: 📊 LAS RECARGAS DE ESTA CUENTA, Y EN QUÉ SE FUE ESA PLATA.
//
// "Nos está faltando una opción para ver las recargas con tarjeta que se
// hicieron, y las estadísticas de en qué se va la plata de esas recargas."
//
// Los números salen de `recargasDeCuenta` (la misma cuenta que 💳 Financiamiento
// utilizado de Caja del mes) y el reparto de <RepartoRecargas> (el mismo bloque).
// Tocar una recarga abre su detalle, que es donde se elige o reparte el destino.
import { useMemo, useState } from 'react'
import { formatMonto } from '../../utils/dinero'
import { recargasDeCuenta, repartoDeRecargas, destinoInfo, TEXTO_FINANCIAMIENTO } from '../../utils/recargas'
import RepartoRecargas from '../UI/RepartoRecargas'
import { useDestinosRecarga } from '../../hooks/useDestinosRecarga' // v2.681.0
import ModalDestinosRecarga from '../UI/ModalDestinosRecarga'  // v2.681.0

const fechaCorta = (iso) => {
  const [y, m, d] = String(iso || '').split('-')
  return d && m ? `${d}/${m}` : iso || '—'
}

export default function ModalRecargasDeCuenta({ cuenta, movimientos = [], comprobantes = [], periodoLabel = '',
                                                onClose, onVerMovimiento }) {
  const [filtro, setFiltro] = useState(null)
  const [editandoDestinos, setEditandoDestinos] = useState(false)
  const { lista: destinosHogar } = useDestinosRecarga()
  const fin = useMemo(() => recargasDeCuenta(movimientos, comprobantes), [movimientos, comprobantes])
  const reparto = useMemo(() => repartoDeRecargas(fin.items, destinosHogar), [fin.items, destinosHogar])

  const items = fin.items.filter(it => {
    if (!filtro) return true
    const asignado = Object.values(it.destino || {}).reduce((s, v) => s + v, 0)
    if (filtro === 'sin') return asignado < it.neto - 0.5
    return (it.destino?.[filtro] || 0) > 0
  })

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '92dvh' }}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-2 px-4 py-3 bg-amber-50 border-b border-amber-100">
          <div className="min-w-0">
            <p className="text-titulo font-semibold text-amber-900">💳 Recargas con tarjeta</p>
            <p className="text-aux text-amber-800">{cuenta?.nombre} · {periodoLabel}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar"
                  className="px-3 py-2 rounded-lg text-aux font-medium text-amber-800 hover:bg-amber-100">✕</button>
        </div>

        <div className="p-4 space-y-4">
          {fin.recargas === 0 ? (
            <p className="text-cuerpo text-gray-600 text-center py-6">
              No hubo recargas con tarjeta en {periodoLabel || 'este período'}.
            </p>
          ) : (
            <>
              {/* Los tres números — el mismo criterio que Caja del mes */}
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg border border-emerald-200 px-2 py-2">
                  <p className="text-nota font-semibold text-emerald-700 uppercase">💰 Liquidez</p>
                  <p className="text-cuerpo font-bold text-emerald-700">{formatMonto(fin.liquidez)}</p>
                  <p className="text-nota text-gray-500">{fin.recargas} {fin.recargas === 1 ? 'recarga' : 'recargas'}</p>
                </div>
                <div className="rounded-lg border border-rose-200 px-2 py-2">
                  <p className="text-nota font-semibold text-rose-700 uppercase">💳 Deuda</p>
                  <p className="text-cuerpo font-bold text-rose-700">{formatMonto(fin.deuda)}</p>
                  <p className="text-nota text-gray-500">a las tarjetas</p>
                </div>
                <div className="rounded-lg border border-orange-300 px-2 py-2">
                  <p className="text-nota font-semibold text-orange-700 uppercase">💸 Costo</p>
                  <p className="text-cuerpo font-bold text-orange-700">{formatMonto(fin.costo)}</p>
                  <p className="text-nota text-gray-500">de comisiones</p>
                </div>
              </div>
              <p className="text-nota text-gray-500 leading-relaxed">{TEXTO_FINANCIAMIENTO}</p>

              <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2.5">
                <RepartoRecargas reparto={reparto} filtro={filtro} onFiltrar={setFiltro} />
                {/* v2.681.0 */}
                <button type="button" onClick={() => setEditandoDestinos(true)}
                        className="mt-1 text-nota font-medium text-amber-800 hover:text-amber-900 py-2">⚙️ Editar destinos</button>
              </div>
              {editandoDestinos && <ModalDestinosRecarga onClose={() => setEditandoDestinos(false)} />}

              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
                    {filtro ? (filtro === 'sin' ? '❔ Sin marcar' : `${destinoInfo(filtro, destinosHogar).icono} ${destinoInfo(filtro, destinosHogar).label}`) : 'Todas'} · {items.length}
                  </p>
                  {filtro && (
                    <button type="button" onClick={() => setFiltro(null)}
                            className="text-nota text-brand-600 px-2 py-2">✕ ver todas</button>
                  )}
                </div>
                <div className="mt-1 space-y-1.5">
                  {items.map(it => {
                    const comp = comprobantes.find(c => c.id === it.entradaId)
                    const destinos = Object.entries(it.destino || {})
                    const asignado = destinos.reduce((s, [, v]) => s + v, 0)
                    return (
                      <button key={it.id} type="button" onClick={() => comp && onVerMovimiento?.(comp)}
                              className="w-full text-left rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 px-3 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-aux font-medium text-gray-800 truncate">{fechaCorta(it.fecha)} · {it.via || 'Recarga'}</p>
                          <p className="text-cuerpo font-bold text-emerald-700 whitespace-nowrap">+{formatMonto(it.neto)}</p>
                        </div>
                        <p className="text-nota text-gray-500">
                          💳 {formatMonto(it.total)} a la tarjeta{it.comision > 0 ? ` · 💸 ${formatMonto(it.comision)} de comisión` : ''}
                        </p>
                        <p className="text-nota mt-0.5">
                          {destinos.map(([id, v]) => (
                            <span key={id} className="inline-block mr-1.5 text-amber-800">
                              {destinoInfo(id, destinosHogar).icono} {destinos.length > 1 ? formatMonto(v) : destinoInfo(id, destinosHogar).label}
                            </span>
                          ))}
                          {asignado < it.neto - 0.5 && (
                            <span className="text-gray-500">❔ {destinos.length ? `${formatMonto(it.neto - asignado)} sin marcar` : 'sin marcar · tocá para elegir'}</span>
                          )}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
