// src/components/Analisis/tarjetas/ModalDetallePlan.jsx
//
// EL DETALLE DE UN TILE de Tarjeta → Movimientos (1 pago, 3 cuotas, FLEX…),
// flotante: qué hay adentro, por comercio o por categoría.
//
// Lo importante del "1 pago": ahí adentro conviven compras y recargas, y una
// recarga NO es un gasto (es plata que te adelantaste). Va separada.
//
// v2.884.0: salió de `MovimientosTarjeta.jsx` (pasaba las 1.300 líneas) y
// cada renglón trae lo mismo que el detalle de una finalidad: la barra de
// cuánto pesa, los chips contra el resumen anterior y el promedio, y las
// barritas de los últimos 6 meses (`ComparacionDeFila`).
//
// ⚠️ La serie se arma con `deMes` (las entradas del MISMO tile en otro mes,
// que da la pantalla con la misma cuenta del tile) y la MISMA clave con que se
// agrupa la lista (`claveDe`): si no, el renglón y su última barrita dirían
// dos números. Los resúmenes se comparan enteros: un resumen es uno solo.
import { useMemo, useState } from 'react'
import { nombreEfectivo } from '../../../utils/tarjetas'
import { categoriasPorMes } from '../../../utils/informes/bloquesMes'
import { sumarPorClave } from '../../../utils/tablaTarjeta'
import { sumarMeses } from '../../../utils/fechas'
import { hoyMesKey, mesLabelKey } from '../../../utils/fechasMes'
import { ComparacionDeFila } from '../../History/ComparacionCategorias'

const MESES_SERIE = 6

export default function ModalDetallePlan({ titulo, subtitulo, gradiente, entradas, moneda, fmt, labelCategoria,
                                           deMes = null, hasta = null,
                                           notaEnCurso = 'Este resumen todavía no cerró: hasta el cierre puede sumar compras.', onClose }) {
  const [agrupar, setAgrupar] = useState('que')     // 'que' | 'categoria'
  const [foco,    setFoco   ] = useState('todo')    // 'todo' | 'compras' | 'recargas'

  const recargas = useMemo(() => entradas.filter(e => e.comp?.recarga_id), [entradas])
  const compras  = useMemo(() => entradas.filter(e => !e.comp?.recarga_id), [entradas])
  const hayRecargas = recargas.length > 0

  const filtrarFoco = (lista) => foco === 'compras' ? lista.filter(e => !e.comp?.recarga_id)
    : foco === 'recargas' ? lista.filter(e => e.comp?.recarga_id) : lista
  const visibles = filtrarFoco(entradas)
  const sumar = (lista) => lista.reduce((s, e) => s + (Number(e.monto) || 0), 0)
  const totalRecargas = sumar(recargas)
  const totalCompras  = sumar(compras)
  const total = sumar(visibles)

  const claveDe = (e) => agrupar === 'categoria'
    ? (labelCategoria(e.comp?.categoria) || '🏷️ Sin categoría')
    : (nombreEfectivo(e.comp) || 'Sin nombre')

  const grupos = useMemo(() => {
    const acc = {}
    visibles.forEach(e => {
      const monto = Number(e.monto) || 0
      if (!monto) return
      const clave = claveDe(e)
      if (!acc[clave]) acc[clave] = { clave, monto: 0, cantidad: 0 }
      acc[clave].monto    += monto
      acc[clave].cantidad += 1
    })
    return Object.values(acc).sort((a, b) => b.monto - a.monto)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibles, agrupar, labelCategoria])

  // Mes a mes: el mes del tile sale de lo que se está viendo; los anteriores,
  // de `deMes` con el mismo foco (compras / recargas) y la misma clave.
  const serie = useMemo(() => {
    if (!hasta || typeof deMes !== 'function') return null
    const deMesK = (mk) => {
      const lista = mk === hasta ? visibles : filtrarFoco(deMes(mk) || [])
      const out = sumarPorClave(lista, claveDe)
      out.__total = Math.round(sumar(lista) * 100) / 100
      return out
    }
    const claves = new Set()
    for (let i = 0; i < MESES_SERIE; i++) Object.keys(deMesK(sumarMeses(hasta, -i))).forEach(k => claves.add(k))
    return categoriasPorMes({ porCategoriaDeMes: deMesK,
      categorias: [...claves].map(k => ({ value: k, label: k })), hasta, meses: MESES_SERIE })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasta, deMes, visibles, agrupar, foco, labelCategoria])
  const filaDe = (id) => (serie?.anterior ? serie.filas.find(f => f.id === id) || null : null)
  const filaTotal = filaDe('__total')
  const sinCerrar = hasta && hasta >= hoyMesKey()

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden"
           style={{ maxHeight: '85dvh' }} data-detalle-tile>
        <div className={`p-4 text-white bg-gradient-to-br ${gradiente}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-aux opacity-90">{titulo}</p>
              <p className="text-2xl font-bold leading-tight">{fmt(total, moneda)}</p>
              <p className="text-nota opacity-85 mt-0.5">
                {visibles.length} {visibles.length === 1 ? 'movimiento' : 'movimientos'}
                {subtitulo && subtitulo !== `${visibles.length} ${visibles.length === 1 ? 'movimiento' : 'movimientos'}` ? ` · ${subtitulo}` : ''}
              </p>
            </div>
            <button onClick={onClose} className="text-white/80 hover:text-white text-xl leading-none toque">✕</button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto" style={{ maxHeight: 'calc(85dvh - 108px)' }}>
          {/* El tile entero contra el resumen anterior y su promedio */}
          {filaTotal && (
            <div className="rounded-xl border border-gray-200 px-3 py-2 mb-3" data-comparacion-tile>
              <p className="text-nota font-semibold uppercase tracking-wide text-gray-600">
                📊 Todo el tile · vs {mesLabelKey(serie.anterior)}
              </p>
              <ComparacionDeFila fila={filaTotal} anterior={serie.anterior} titulo={titulo} />
              {sinCerrar && (
                <p className="text-nota text-gray-600 mt-1">
                  {notaEnCurso}
                </p>
              )}
            </div>
          )}

          {/* Recargas vs compras: la separación que cambia la lectura del número */}
          {hayRecargas && (
            <>
              <div className="grid grid-cols-2 gap-2 mb-2">
                <button onClick={() => setFoco(f => f === 'compras' ? 'todo' : 'compras')}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          foco === 'compras' ? 'bg-rose-50 border-rose-300' : 'bg-white border-gray-200'
                        }`}>
                  <p className="text-nota uppercase text-gray-500">🛒 Compras</p>
                  <p className="text-cuerpo font-bold text-rose-700">{fmt(totalCompras, moneda)}</p>
                  <p className="text-nota text-gray-500">{compras.length}</p>
                </button>
                <button onClick={() => setFoco(f => f === 'recargas' ? 'todo' : 'recargas')}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          foco === 'recargas' ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200'
                        }`}>
                  <p className="text-nota uppercase text-gray-500">💳 Recargas</p>
                  <p className="text-cuerpo font-bold text-blue-700">{fmt(totalRecargas, moneda)}</p>
                  <p className="text-nota text-gray-500">{recargas.length}</p>
                </button>
              </div>
              <p className="text-aux text-blue-900 bg-blue-50 border border-blue-100 rounded-xl p-2.5 mb-3 leading-relaxed">
                💡 Una recarga <strong>no es un gasto</strong>: la tarjeta te cobra pero la plata la
                tenés en la cuenta. Lo único que te cuesta es la comisión del servicio. Por eso va
                separada: mezclada con las compras infla el número y parece que gastaste de más.
                {foco !== 'todo' && <> Estás viendo solo <strong>{foco === 'compras' ? 'las compras' : 'las recargas'}</strong> — tocá de nuevo el cuadrito para ver todo.</>}
              </p>
            </>
          )}

          <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-3">
            {[['que', '🏪 Por comercio'], ['categoria', '🏷️ Por categoría']].map(([id, label]) => (
              <button key={id} onClick={() => setAgrupar(id)} aria-pressed={agrupar === id}
                      className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                        agrupar === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                      }`}>{label}</button>
            ))}
          </div>

          {grupos.length === 0 ? (
            <p className="text-aux text-gray-500 text-center py-6">No hay nada acá.</p>
          ) : (
            <div className="space-y-3">
              {grupos.map(g => {
                const pct = total ? (g.monto / total) * 100 : 0
                const fila = filaDe(g.clave)
                return (
                  <div key={g.clave} data-grupo-tile={g.clave}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-aux text-gray-700 truncate">
                        {g.clave}<span className="text-nota text-gray-500"> · {g.cantidad}</span>
                      </span>
                      <span className="text-aux font-semibold text-gray-900 flex-shrink-0">
                        {fmt(g.monto, moneda)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                        <div className="h-full rounded-full bg-slate-500" style={{ width: `${Math.max(2, pct)}%` }} />
                      </div>
                      <span className="text-nota text-gray-500 w-9 text-right flex-shrink-0">{pct.toFixed(0)}%</span>
                    </div>
                    {fila && (
                      <div data-comparacion-grupo-tile={g.clave}>
                        <ComparacionDeFila fila={fila} anterior={serie.anterior} titulo={g.clave} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <p className="text-nota text-gray-500 leading-relaxed mt-4">
            La lista de abajo ya quedó filtrada por este tile: cerrá esto y la tenés movimiento
            por movimiento, con la fecha y la cuota de cada uno.
          </p>
        </div>
      </div>
    </div>
  )
}
