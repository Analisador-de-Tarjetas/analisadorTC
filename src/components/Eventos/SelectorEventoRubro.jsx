// src/components/Eventos/SelectorEventoRubro.jsx
// v3.9.0: 🎉 elegir evento y rubro. Lo comparten la ficha, la carga y
// "Asociar movimientos" — una sola pieza, así los tres eligen igual.
// v3.10.0: "➕ Rubro nuevo…" crea el rubro en el evento ahí mismo (si no
// existe, no hay que salir a crearlo y volver). Escribe SOLO la lista de
// rubros del evento, en transacción.
import { useState } from 'react'
import { useEventos } from '../../context/EventosContext'
import { tipoEvento, eventosAbiertos, nuevoId } from '../../utils/eventos'
import { mensajeDeError } from '../../utils/erroresFirebase'

const NUEVO = '__nuevo__'

export default function SelectorEventoRubro({ eventos = [], eventoId, rubroId, onCambiar, soloAbiertos = true, conEvento = true }) {
  const { cambiarRubros } = useEventos()
  // v3.18.0: primero los abiertos; los terminados aparte (un gasto puede llegar tarde)
  const abiertos = eventosAbiertos(eventos)
  const cerrados = soloAbiertos ? eventos.filter(e => !abiertos.includes(e)) : []
  const lista = soloAbiertos ? abiertos : eventos
  const ev = eventos.find(e => e.id === eventoId) || null
  // Los recién creados se muestran ya, sin esperar a que vuelva la escucha
  const [creados, setCreados] = useState([])
  const rubros = [...(ev?.rubros || []), ...creados.filter(c => c.eventoId === eventoId && !(ev?.rubros || []).some(r => r.id === c.id))]
  const [creando, setCreando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [estado, setEstado] = useState(null)

  const elegirRubro = (v) => {
    if (v === NUEVO) { setCreando(true); setNombre(''); setEstado(null); return }
    onCambiar({ eventoId, rubroId: v || null, rubroNombre: rubros.find(r => r.id === v)?.nombre || '' })
  }
  const crear = async () => {
    const n = nombre.trim()
    if (!n || !ev || !cambiarRubros) return
    const existente = rubros.find(r => r.nombre.trim().toLowerCase() === n.toLowerCase())
    if (existente) { setCreando(false); return onCambiar({ eventoId, rubroId: existente.id, rubroNombre: existente.nombre }) }
    const id = nuevoId('r')
    setEstado('guardando')
    try {
      await cambiarRubros(ev.id, (l) => [...l, { id, nombre: n, presupuesto: null }])
      setCreados(c => [...c, { id, nombre: n, eventoId: ev.id }])
      setCreando(false); setEstado(null)
      onCambiar({ eventoId, rubroId: id, rubroNombre: n })
    } catch (e) { setEstado(mensajeDeError(e).detalle) }
  }

  return (
    <div className="space-y-2" data-selector-evento>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {conEvento && (
          <label className="block min-w-0">
            <span className="label">Evento</span>
            <select className="input" value={eventoId || ''} data-elegir-evento
                    onChange={(e) => { setCreando(false); onCambiar({ eventoId: e.target.value || null, rubroId: null, rubroNombre: '' }) }}>
              <option value="">Elegí un evento…</option>
              {lista.map(e => <option key={e.id} value={e.id}>{tipoEvento(e.tipo).icono} {e.nombre}</option>)}
              {cerrados.length > 0 && (
                <optgroup label="Ya terminados">
                  {cerrados.map(e => <option key={e.id} value={e.id}>{tipoEvento(e.tipo).icono} {e.nombre}</option>)}
                </optgroup>
              )}
            </select>
          </label>
        )}
        <label className="block min-w-0">
          <span className="label">Rubro</span>
          <select className="input" value={creando ? NUEVO : (rubroId || '')} disabled={!ev} data-elegir-rubro
                  onChange={(e) => elegirRubro(e.target.value)}>
            <option value="">Sin rubro</option>
            {rubros.map(r => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            {cambiarRubros && <option value={NUEVO}>➕ Rubro nuevo…</option>}
          </select>
        </label>
      </div>
      {creando && (
        <div className="flex gap-2" data-crear-rubro>
          <input className="input" autoFocus placeholder="Nombre del rubro (ej: Torta)" value={nombre} data-nombre-rubro-nuevo
                 onChange={(e) => setNombre(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crear() } }} />
          <button type="button" className="btn-primary shrink-0" disabled={!nombre.trim() || estado === 'guardando'}
                  onClick={crear} data-confirmar-rubro-nuevo>Crear</button>
          <button type="button" className="btn-secondary shrink-0" onClick={() => setCreando(false)}>✕</button>
        </div>
      )}
      {estado && estado !== 'guardando' && <p className="text-aux text-rose-700" data-error-rubro-nuevo>{estado}</p>}
    </div>
  )
}
