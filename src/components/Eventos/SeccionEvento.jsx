// src/components/Eventos/SeccionEvento.jsx
// v3.9.0: 🎉 la sección de la ficha del movimiento: a qué eventos va y
// "Asociar a un evento". Vive en la ficha (`ComprobanteModal`), así TODA
// pantalla que la abre la tiene sin código propio.
//
// ⚠️ Escribe SOLO en `asignacionesEvento`. El movimiento no se toca.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEventos } from '../../context/EventosContext'
import { formatMonto } from '../../utils/dinero'
import { montoAsignable, claseParaEvento, tipoEvento, monedaDeMovimiento, asignacionVigente } from '../../utils/eventos'
import { mensajeDeError } from '../../utils/erroresFirebase'
import SelectorEventoRubro from './SelectorEventoRubro'

const r2 = (n) => Math.round(n * 100) / 100

export const llevaSeccionEvento = (c, eventos = [], asignacion = null) =>
  !!c?.id && !!claseParaEvento(c) && (eventos.length > 0 || !!asignacion)

export default function SeccionEvento({ c }) {
  const { eventos = [], asignacionDe, asignar, desasignar, vivos = null } = useEventos()
  const navigate = useNavigate()
  const asignacion = asignacionVigente(asignacionDe?.(c.id) || null, c) // v3.13.0: al importe actual
  const partes = asignacion?.partes || []
  const techo = montoAsignable(c)
  // v3.15.0: lo de un evento borrado no ocupa lugar (se ve abajo para quitarlo)
  const usado = r2(partes.filter(p => !vivos || vivos.has(p.eventoId)).reduce((s, p) => s + (Number(p.monto) || 0), 0))
  const libre = r2(Math.max(techo - usado, 0))
  const moneda = monedaDeMovimiento(c)
  const [abierto, setAbierto] = useState(false)
  const [eleccion, setEleccion] = useState({ eventoId: null, rubroId: null })
  const [monto, setMonto] = useState('')
  const [estado, setEstado] = useState(null)
  const aporte = claseParaEvento(c) === 'aporte'

  const guardar = async () => {
    const ev = eventos.find(e => e.id === eleccion.eventoId)
    if (!ev) return
    const m = Number(String(monto || libre).replace(',', '.')) || 0
    const delEvento = partes.filter(p => p.eventoId === ev.id && (p.rubroId || null) !== (eleccion.rubroId || null))
    setEstado('guardando')
    try {
      await asignar({ comprobante: c, eventoId: ev.id,
        partes: [...delEvento, { rubroId: eleccion.rubroId, monto: m }] })
      setEstado(null); setAbierto(false); setMonto('')
    } catch (e) { setEstado(mensajeDeError(e).detalle) }
  }
  const quitar = async (eventoId) => {
    setEstado('guardando')
    try { await desasignar({ comprobanteId: c.id, eventoId }); setEstado(null) }
    catch (e) { setEstado(mensajeDeError(e).detalle) }
  }

  const porEvento = new Map()
  for (const p of partes) porEvento.set(p.eventoId, [...(porEvento.get(p.eventoId) || []), p])

  return (
    <div className="space-y-2" data-seccion-evento>
      {[...porEvento.entries()].map(([eventoId, ps]) => {
        const ev = eventos.find(e => e.id === eventoId)
        return (
          <div key={eventoId} className="rounded-lg border border-gray-200 px-3 py-2 space-y-1" data-evento-asociado={eventoId}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" className="text-cuerpo font-semibold text-gray-900 text-left min-w-0 truncate py-2"
                      onClick={() => navigate('/admin', { state: { seccion: 'eventos', eventoId } })}>
                {ev ? `${tipoEvento(ev.tipo).icono} ${ev.nombre}` : 'Evento borrado'}
              </button>
              <button type="button" onClick={() => quitar(eventoId)} data-quitar-de-evento={eventoId}
                      className="px-3 py-2 rounded-lg text-aux font-semibold border border-gray-300 bg-white text-gray-700 shrink-0">
                Quitar
              </button>
            </div>
            {ps.map(p => (
              <p key={p.id || p.rubroId || 'sin'} className="flex justify-between text-aux text-gray-600">
                <span>{ev?.rubros?.find(r => r.id === p.rubroId)?.nombre || 'Sin rubro'}</span>
                <span className="tabular-nums">{formatMonto(p.monto, moneda)}</span>
              </p>
            ))}
          </div>
        )
      })}
      {partes.length > 0 && libre > 0 && (
        <p className="text-nota text-gray-500" data-evento-sin-asignar>Sin asignar a ningún evento: {formatMonto(libre, moneda)}</p>
      )}
      {!abierto ? (
        libre > 0 && eventos.length > 0 && (
          <button type="button" onClick={() => { setAbierto(true); setMonto(String(libre)) }} data-asociar-a-evento
                  className="px-3 py-2 rounded-lg text-aux font-semibold border border-brand-300 bg-white text-brand-700">
            🎉 {aporte ? 'Anotarlo como aporte a un evento' : 'Asociar a un evento'}
          </button>
        )
      ) : (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2" data-asociar-evento-form>
          <SelectorEventoRubro eventos={eventos} eventoId={eleccion.eventoId} rubroId={eleccion.rubroId}
                               onCambiar={setEleccion} conEvento />
          <label className="block">
            <span className="label">Cuánto de este movimiento (máximo {formatMonto(libre, moneda)})</span>
            <input className="input tabular-nums" inputMode="decimal" value={monto} data-monto-evento
                   onChange={(e) => setMonto(e.target.value)} />
          </label>
          <p className="text-nota text-gray-500">El monto, la fecha, la cuenta y la categoría del movimiento no cambian.</p>
          <div className="flex gap-2">
            <button type="button" onClick={guardar} disabled={!eleccion.eventoId || estado === 'guardando'}
                    data-guardar-evento-ficha className="btn-primary">Asociar</button>
            <button type="button" onClick={() => setAbierto(false)} className="btn-secondary">Cancelar</button>
          </div>
        </div>
      )}
      {estado && estado !== 'guardando' && <p className="text-aux text-rose-700" data-error-evento>{estado}</p>}
    </div>
  )
}
