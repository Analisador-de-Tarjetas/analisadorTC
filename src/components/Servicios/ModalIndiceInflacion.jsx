// src/components/Servicios/ModalIndiceInflacion.jsx
// v2.174.0: la tabla de inflación mensual (IPC) del hogar. Se usa para calcular
// los ajustes del alquiler y de cualquier servicio que suba por inflación.
// Se puede traer automáticamente del INDEC o cargar a mano mes por mes.

import { useEffect, useMemo, useState } from 'react'
import { useHogar } from '../../context/HogarContext'
import { guardarIndices, traerIPCArgentina, mesesEntre } from '../../services/inflacionService'
import { hoyMesKey, sumarMesesKey, mesLabelKey } from '../../utils/fechasMes'

export default function ModalIndiceInflacion({ onClose }) {
  const { hogar, recargar } = useHogar()
  // v2.895.0: la tabla al abrir es el `previo`: al guardar se escriben solo los
  // meses que tocaste, y el IPC que el otro trajo mientras tanto no se pisa.
  const [alAbrir] = useState(() => ({ ...(hogar?.inflacionIPC || {}) }))
  const [indices, setIndices] = useState(() => ({ ...alAbrir }))
  const [saving, setSaving] = useState(false)
  const [trayendo, setTrayendo] = useState(false)
  const [msg, setMsg] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  // Mostramos los últimos 24 meses, del más nuevo al más viejo
  const meses = useMemo(() => {
    const hasta = hoyMesKey()
    const desde = sumarMesesKey(hasta, -23)
    return mesesEntre(desde, hasta).reverse()
  }, [])

  const cargados = Object.values(indices).filter(v => Number.isFinite(Number(v))).length

  const setMes = (mk, valor) => {
    setIndices(prev => {
      const next = { ...prev }
      if (valor === '' || valor === null) delete next[mk]
      else next[mk] = Number(valor)
      return next
    })
  }

  const traerAutomatico = async () => {
    setTrayendo(true); setError(null); setMsg(null)
    try {
      const datos = await traerIPCArgentina()
      // Lo traído completa lo que falta, pero NO pisa lo que cargaste a mano
      setIndices(prev => {
        const next = { ...datos, ...prev }
        return next
      })
      setMsg(`✅ Traje ${Object.keys(datos).length} meses del INDEC. Revisá y guardá.`)
    } catch (e) {
      console.error(e)
      setError('No pude traer los datos automáticamente. Cargalos a mano — el cálculo funciona igual.')
    } finally { setTrayendo(false) }
  }

  const guardar = async () => {
    setSaving(true); setError(null)
    try {
      await guardarIndices(hogar.id, indices, alAbrir)
      if (recargar) await recargar()
      onClose()
    } catch (e) {
      console.error(e)
      setError('Error al guardar el índice')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up overflow-y-auto"
           style={{ maxHeight: '90dvh' }}>
        <div className="sticky top-0 z-10 p-5 text-white bg-gradient-to-br from-blue-600 to-blue-800">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-titulo font-semibold">📈 Inflación mensual (IPC)</h3>
              <p className="text-aux opacity-80 mt-0.5">
                {cargados} {cargados === 1 ? 'mes cargado' : 'meses cargados'} · se usa para ajustar el alquiler
              </p>
            </div>
            <button onClick={onClose} className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg flex-shrink-0">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <button onClick={traerAutomatico} disabled={trayendo}
                  className="mt-3 w-full py-2 rounded-lg bg-white/20 hover:bg-white/30 text-aux font-semibold transition-colors disabled:opacity-60">
            {trayendo ? '⏳ Trayendo del INDEC...' : '⬇️ Traer la inflación del INDEC automáticamente'}
          </button>
        </div>

        <div className="p-5 space-y-3">
          {msg && <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-aux text-emerald-700">{msg}</div>}
          {error && <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-aux text-amber-800">{error}</div>}

          <p className="text-aux text-gray-500">
            Cargá el <strong>% de inflación de cada mes</strong> (ej: 2.4). El ajuste del alquiler
            se calcula componiendo los meses del período, igual que lo hace el contrato.
          </p>

          <div className="space-y-1">
            {meses.map(mk => (
              <div key={mk} className="flex items-center justify-between gap-2">
                <span className="text-aux text-gray-600 capitalize flex-1 truncate">{mesLabelKey(mk)}</span>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <input type="number" step="0.01" inputMode="decimal"
                         className="input text-cuerpo w-24 text-right py-1.5"
                         value={indices[mk] ?? ''}
                         onChange={(e) => setMes(mk, e.target.value)}
                         placeholder="—" />
                  <span className="text-aux text-gray-500 w-3">%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="sticky bottom-0 bg-white flex gap-2 p-5 border-t border-gray-100">
          <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
          <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center">
            {saving ? 'Guardando...' : '💾 Guardar índice'}
          </button>
        </div>
      </div>
    </div>
  )
}
