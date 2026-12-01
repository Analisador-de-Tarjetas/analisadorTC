// src/components/Eventos/EventoDeLaCarga.jsx
// v3.9.0: 🎉 "¿Pertenece a algún evento o proyecto?" en las cinco puertas de
// carga (`scripts/puertas.mjs`, pieza `evento`).
//
// v3.18.0: aparece si hay CUALQUIER evento (antes solo con alguno abierto, y
// con todos terminados la línea desaparecía sin avisar). Los terminados se
// eligen aparte: un gasto que llega tarde también es de ese evento.
// ⚠️ No frena la carga: cerrado es una línea; sin ningún evento no dibuja
// nada. Lo elegido queda anotado en `utils/eventoEnCarga.js` y lo asocia
// `onComprobanteGuardado` con el movimiento ya guardado — esta pieza NO
// escribe nada en Firestore.
import { useState, useSyncExternalStore } from 'react'
import { useEventos } from '../../context/EventosContext'
import { useHogar } from '../../context/HogarContext'
import { useAuth } from '../../context/AuthContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { eventoEnCarga, anotarEventoEnCarga, soltarEventoEnCarga, suscribirEventoEnCarga } from '../../utils/eventoEnCarga'
import { reintentarAsociacion } from '../../services/eventosCarga'
import SelectorEventoRubro from './SelectorEventoRubro'

export function useEventoEnCarga() {
  return useSyncExternalStore(suscribirEventoEnCarga, () => eventoEnCarga(), () => null)
}

export default function EventoDeLaCarga({ compacto = false, soloSiHay = false }) {
  const { eventos = [] } = useEventos()
  const anotado = useEventoEnCarga()
  const [abierto, setAbierto] = useState(false)
  const { hogar } = useHogar() || {}
  const { user } = useAuth() || {}
  const comprobantes = useDirectorio()?.comprobantes || []
  const [reintentando, setReintentando] = useState(null)

  if (anotado?.fallo) {
    const comp = comprobantes.find(c => c.id === anotado.fallo.comprobanteId) || null
    const reintentar = async () => {
      setReintentando('…')
      try { await reintentarAsociacion(anotado, comp, { hogarId: hogar?.id, user }); setReintentando(null) }
      catch (e) { setReintentando(e?.message || 'No se pudo') }
    }
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 space-y-1.5" data-evento-carga-fallo>
        <p className="text-aux text-amber-900">
          ⚠️ El gasto se guardó, pero no se pudo asociar a <strong>{anotado.nombre || 'el evento'}</strong>. {anotado.fallo.mensaje}
        </p>
        <div className="flex gap-2">
          {comp && <button type="button" onClick={reintentar} data-evento-carga-reintentar
                  className="px-3 py-2 rounded-lg text-aux font-semibold bg-amber-600 text-white">Reintentar</button>}
          <button type="button" onClick={soltarEventoEnCarga} data-evento-carga-soltar
                  className="px-3 py-2 rounded-lg text-aux font-semibold border border-amber-300 bg-white text-amber-900">Dejarlo así</button>
        </div>
        {reintentando && reintentando !== '…' && <p className="text-nota text-rose-700">{reintentando}</p>}
      </div>
    )
  }

  if (anotado) {
    const ev = eventos.find(e => e.id === anotado.eventoId)
    const cambiarRubro = ({ rubroId, rubroNombre }) => anotarEventoEnCarga({ ...anotado, rubroId,
      rubro: rubroNombre || ev?.rubros?.find(r => r.id === rubroId)?.nombre || '' })
    return (
      <div className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 space-y-1.5" data-evento-carga-anotado={anotado.eventoId}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-aux text-brand-900 min-w-0 truncate">
            🎉 Va al evento <strong>{anotado.nombre}</strong>{anotado.rubro ? <> · {anotado.rubro}</> : null}
          </span>
          <button type="button" onClick={soltarEventoEnCarga} aria-label="No va a un evento" data-evento-carga-soltar
                  className="toque px-2 py-2 text-aux font-semibold text-brand-700 shrink-0">✕</button>
        </div>
        {ev && (
          <div data-evento-carga-rubro>
            <SelectorEventoRubro eventos={[ev]} eventoId={ev.id} rubroId={anotado.rubroId} conEvento={false}
                                 soloAbiertos={false} onCambiar={cambiarRubro} />
          </div>
        )}
      </div>
    )
  }

  if (!eventos.length || soloSiHay) return null
  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} data-evento-carga-abrir
              className={`py-2 text-aux font-medium text-brand-700 ${compacto ? '' : 'w-full text-left'}`}>
        🎉 ¿Pertenece a algún evento o proyecto?
      </button>
    )
  }
  const elegir = ({ eventoId, rubroId, rubroNombre }) => {
    const ev = eventos.find(e => e.id === eventoId)
    if (!ev) return soltarEventoEnCarga()
    anotarEventoEnCarga({ eventoId, rubroId, nombre: ev.nombre, rubro: rubroNombre || ev.rubros?.find(r => r.id === rubroId)?.nombre || '' })
  }
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2" data-evento-carga>
      <div className="flex items-center justify-between">
        <p className="text-aux font-semibold text-gray-700">🎉 ¿De qué evento es?</p>
        <button type="button" onClick={() => setAbierto(false)} className="toque px-2 py-2 text-aux text-gray-500">Cerrar</button>
      </div>
      <SelectorEventoRubro eventos={eventos} eventoId={null} rubroId={null} onCambiar={elegir} />
      <p className="text-nota text-gray-500">La categoría y la cuenta no cambian: el evento solo lo junta.</p>
    </div>
  )
}
