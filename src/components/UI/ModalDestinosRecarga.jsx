// src/components/UI/ModalDestinosRecarga.jsx
//
// v2.681.0: ⚙️ LOS DESTINOS DE LAS RECARGAS, A GUSTO DEL HOGAR.
//
// "Me gustaría poder agregar otras categorías y también modificarlas."
//
// Se puede renombrar, cambiar el ícono, ordenar, ocultar y sumar propios. Los
// de fábrica NO se borran (solo se ocultan): hay recargas que ya los usan, y
// su plata no puede quedar sin nombre. Un propio sí se borra, y si alguna
// recarga lo usaba se avisa antes: esa plata va a figurar como "Destino
// borrado" hasta que la reasignes.
import { useMemo, useState } from 'react'
import { useDirectorio } from '../../context/DirectorioContext'
import { useDestinosRecarga } from '../../hooks/useDestinosRecarga'
import { destinoDeLaRecarga, nuevoIdDestino } from '../../utils/recargas'
import { confirmar } from './Dialogos'

export default function ModalDestinosRecarga({ onClose }) {
  const { lista, guardar } = useDestinosRecarga()
  const dir = useDirectorio()
  const [items, setItems] = useState(() => lista.map(d => ({ ...d })))
  const [nuevo, setNuevo] = useState({ icono: '', label: '' })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  // Cuántas recargas usan cada destino: para decidir con datos antes de borrar
  const usos = useMemo(() => {
    const acc = {}
    for (const c of dir?.comprobantes || []) {
      for (const id of Object.keys(destinoDeLaRecarga(c))) acc[id] = (acc[id] || 0) + 1
    }
    return acc
  }, [dir?.comprobantes])

  const cambiar = (i, campo, valor) => setItems(xs => xs.map((x, j) => (j === i ? { ...x, [campo]: valor } : x)))
  const mover = (i, delta) => setItems(xs => {
    const j = i + delta
    if (j < 0 || j >= xs.length) return xs
    const out = [...xs]; [out[i], out[j]] = [out[j], out[i]]; return out
  })
  const borrar = async (i) => {
    const d = items[i]
    const n = usos[d.id] || 0
    if (n && !await confirmar(`"${d.label}" lo usan ${n} ${n === 1 ? 'recarga' : 'recargas'}.\n\nSi lo borrás, esa plata va a figurar como "Destino borrado" hasta que la reasignes. ¿Lo borro igual?`)) return
    setItems(xs => xs.filter((_, j) => j !== i))
  }
  const agregar = () => {
    const label = nuevo.label.trim()
    if (!label) return
    if (items.some(x => x.label.trim().toLowerCase() === label.toLowerCase())) { setError(`Ya hay un destino "${label}".`); return }
    setItems(xs => [...xs, { id: nuevoIdDestino(), icono: nuevo.icono.trim() || '📌', label, oculto: false, propio: true }])
    setNuevo({ icono: '', label: '' }); setError(null)
  }
  const guardarTodo = async () => {
    if (items.some(x => !x.label.trim())) { setError('Hay un destino sin nombre.'); return }
    setGuardando(true); setError(null)
    try { await guardar(items); onClose?.() }
    catch (e) { console.error(e); setError('No pude guardar los destinos. Probá de nuevo.') }
    finally { setGuardando(false) }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto" style={{ maxHeight: '92dvh' }}>
        <div className="sticky top-0 z-10 px-4 py-3 bg-amber-50 border-b border-amber-100 flex items-start justify-between gap-2">
          <div>
            <p className="text-titulo font-semibold text-amber-900">⚙️ Destinos de las recargas</p>
            <p className="text-aux text-amber-800">En qué se puede ir la plata de una recarga</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar"
                  className="px-3 py-2 rounded-lg text-aux text-amber-800 hover:bg-amber-100">✕</button>
        </div>

        <div className="p-4 space-y-2">
          {items.map((d, i) => (
            <div key={d.id} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 ${d.oculto ? 'bg-gray-50 border-gray-200 opacity-60' : 'bg-white border-gray-200'}`}>
              <div className="flex flex-col">
                <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ${d.label}`}
                        className="px-1.5 text-aux text-gray-500 disabled:opacity-30">▲</button>
                <button type="button" onClick={() => mover(i, 1)} disabled={i === items.length - 1} aria-label={`Bajar ${d.label}`}
                        className="px-1.5 text-aux text-gray-500 disabled:opacity-30">▼</button>
              </div>
              <input className="input !py-2 w-12 text-center" value={d.icono} aria-label={`Ícono de ${d.label}`}
                     onChange={(e) => cambiar(i, 'icono', e.target.value)} />
              <input className="input !py-2 flex-1 min-w-0" value={d.label} aria-label={`Nombre de ${d.label || 'destino'}`}
                     onChange={(e) => cambiar(i, 'label', e.target.value)} />
              <span className="text-nota text-gray-500 w-8 text-center" title="Recargas que lo usan">{usos[d.id] || 0}</span>
              <button type="button" onClick={() => cambiar(i, 'oculto', !d.oculto)}
                      title={d.oculto ? 'Mostrarlo al elegir' : 'Ocultarlo al elegir (no se borra)'}
                      className="px-2 py-2 rounded-lg text-aux hover:bg-gray-100">{d.oculto ? '🙈' : '👁️'}</button>
              {d.propio ? (
                <button type="button" onClick={() => borrar(i)} aria-label={`Borrar ${d.label}`}
                        className="px-2 py-2 rounded-lg text-aux text-rose-600 hover:bg-rose-50">🗑</button>
              ) : (
                <span className="px-2 py-2 text-nota text-gray-500" title="Los de fábrica no se borran: se ocultan">🔒</span>
              )}
            </div>
          ))}

          <div className="rounded-xl border border-dashed border-amber-300 p-2.5">
            <p className="text-aux font-semibold text-amber-900">➕ Agregar un destino</p>
            <div className="flex gap-1.5 mt-1.5">
              <input className="input !py-2 w-12 text-center" placeholder="🎁" value={nuevo.icono} aria-label="Ícono del destino nuevo"
                     onChange={(e) => setNuevo(n => ({ ...n, icono: e.target.value }))} />
              <input className="input !py-2 flex-1 min-w-0" placeholder="Ej: Regalos, Mascotas, Viaje…" value={nuevo.label}
                     aria-label="Nombre del destino nuevo"
                     onChange={(e) => setNuevo(n => ({ ...n, label: e.target.value }))}
                     onKeyDown={(e) => { if (e.key === 'Enter') agregar() }} />
              <button type="button" onClick={agregar}
                      className="px-3 py-2 rounded-lg bg-amber-600 text-white text-aux font-semibold">Agregar</button>
            </div>
          </div>

          <p className="text-nota text-gray-500 leading-relaxed">
            El número de la derecha es cuántas recargas lo usan. Los de fábrica (🔒) se pueden
            renombrar y ocultar, pero no borrar: hay recargas que ya los usan.
          </p>
          {error && <p className="text-aux text-rose-600">{error}</p>}
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-100 p-3 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 py-2 rounded-lg border border-gray-200 text-aux">Cancelar</button>
          <button type="button" onClick={guardarTodo} disabled={guardando}
                  className="flex-1 py-2 rounded-lg bg-amber-600 text-white text-aux font-semibold disabled:opacity-40">
            {guardando ? 'Guardando…' : 'Guardar destinos'}
          </button>
        </div>
      </div>
    </div>
  )
}
