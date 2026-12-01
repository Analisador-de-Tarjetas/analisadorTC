// src/components/Analisis/tarjetas/AjustesDelRenglon.jsx
//
// v2.942.0: lo que se puede ARREGLAR de un gasto que ya tenés cargado, desde
// el renglón del resumen que le corresponde:
//
//   ✏️ el importe — si tu cuota no es la del banco (cargaste $116.666,58 y el
//      banco cobra $116.666,62), se pasa al del banco o a otro que escribas.
//      Escribe SOLO `monto` del gasto (la compra entera: cuota × cuotas).
//   🔗 el nombre — "MERPAGO*ELECTRONICAFL es Mercado Libre": queda como
//      variante de la ficha, y el próximo resumen lo reconoce solo. No toca
//      el gasto ni lo concilia: eso lo decide "Es el mismo gasto".
//
// ⚠️ Nada se aplica solo: cada cosa es un toque. Tras corregir, el renglón se
// vuelve a conciliar con el importe nuevo (el gasto llega por la escucha).
import { useState } from 'react'
import { aNumero } from '../../../utils/numeros'

export default function AjustesDelRenglon({ it, nombreApp, correccion, nombreDistinto, fmt,
                                            onCorregir, onAsociar, hecho = {} }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [enCurso, setEnCurso] = useState(null)
  const [error, setError] = useState(null)
  if (!correccion && !nombreDistinto && !hecho.importe && !hecho.nombre) return null

  const correr = async (que, fn) => {
    setError(null); setEnCurso(que)
    try { await fn() } catch (e) {
      console.error(e)
      setError(que === 'importe' ? 'No pude cambiar el importe. Probá de nuevo.' : 'No pude guardar el nombre. Probá de nuevo.')
    } finally { setEnCurso(null) }
  }
  const otro = aNumero(texto)
  const cuotas = correccion?.cuotas || 1

  return (
    <div className="ml-7 mt-1 mb-1.5 p-2 rounded-lg bg-white border border-gray-200 space-y-2" data-ajustes-renglon>
      {correccion && (
        <div className="space-y-1.5" data-corregir-importe>
          <p className="text-nota text-gray-700">
            ✏️ Tu cuota es <strong className="tabular-nums">{fmt(correccion.cuotaApp)}</strong> y el banco cobra{' '}
            <strong className="tabular-nums">{fmt(correccion.cuotaBanco)}</strong>
            <span className={correccion.dif > 0 ? 'text-rose-700' : 'text-emerald-700'}>
              {' '}({correccion.dif > 0 ? '+' : '−'}{fmt(Math.abs(correccion.dif))})
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={!!enCurso} data-usar-importe-banco
                    onClick={() => correr('importe', () => onCorregir(correccion.monto))}
                    className="px-3 py-2 rounded-lg text-nota font-semibold bg-brand-600 text-white disabled:opacity-50">
              {enCurso === 'importe' ? 'Guardando…' : `Usar el del banco${cuotas > 1 ? ` (total ${fmt(correccion.monto)})` : ''}`}
            </button>
            <button type="button" disabled={!!enCurso} onClick={() => { setEditando(v => !v); setTexto('') }} data-otro-importe
                    className="px-3 py-2 rounded-lg text-nota font-semibold bg-white border border-gray-300 text-gray-700">
              {editando ? 'Cancelar' : 'Otro importe'}
            </button>
          </div>
          {editando && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input className="input w-40" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)}
                     placeholder={cuotas > 1 ? 'Cuota' : 'Importe'} aria-label={cuotas > 1 ? 'Importe de la cuota' : 'Importe'} data-importe-propio />
              {cuotas > 1 && otro > 0 && <span className="text-nota text-gray-500">× {cuotas} = {fmt(otro * cuotas)}</span>}
              <button type="button" disabled={!(otro > 0) || !!enCurso} data-guardar-importe-propio
                      onClick={() => correr('importe', async () => { await onCorregir(Math.round(otro * cuotas * 100) / 100); setEditando(false) })}
                      className="px-3 py-2 rounded-lg text-nota font-semibold bg-brand-600 text-white disabled:opacity-50">
                Guardar
              </button>
            </div>
          )}
        </div>
      )}
      {hecho.importe && (
        <p className="text-nota text-emerald-700 break-words" data-importe-corregido>
          ✓ Importe de «{nombreApp}» cambiado: {fmt(hecho.importe.antes)} → {fmt(hecho.importe.despues)}
        </p>
      )}
      {nombreDistinto && !hecho.nombre && (
        <div className="flex flex-wrap items-center gap-1.5" data-asociar-nombre>
          <p className="text-nota text-gray-700 flex-1 min-w-0">
            🔗 ¿«<span className="break-all">{it.comercio}</span>» es <strong className="break-words">{nombreApp}</strong>? Asociado, el próximo resumen lo reconoce solo.
          </p>
          <button type="button" disabled={!!enCurso} onClick={() => correr('nombre', onAsociar)} data-asociar-nombre-btn
                  className="px-3 py-2 rounded-lg text-nota font-semibold bg-white border border-emerald-400 text-emerald-800 disabled:opacity-50">
            {enCurso === 'nombre' ? 'Guardando…' : 'Sí, asociar'}
          </button>
        </div>
      )}
      {hecho.nombre && (
        <p className="text-nota text-emerald-700 break-all" data-nombre-asociado>✓ «{it.comercio}» queda como otro nombre de {nombreApp}</p>
      )}
      {error && <p className="text-nota text-rose-700" role="alert">{error}</p>}
    </div>
  )
}
