// src/components/Cuentas/ModalDetalleFlujo.jsx
//
// v2.667.0: sacado de DetalleCuenta.jsx (1.988 líneas), sin cambios adentro.
// Las pantallas gigantes son de donde salen los errores de handler: cada vez
// que se toca una, se le saca un pedazo que ya se sostenga solo.
//
import { useState, useMemo, useEffect } from 'react'

// v2.348.0: el detalle de los ingresos o los egresos de la cuenta, en un
// panel flotante.
//
// v2.406.0: y también del GASTO REAL, que era el único de los tres tiles que
// filtraba la lista pero no abría nada. Es el número que más importa de la
// cuenta —lo que se gastó de verdad, sin la plata que solo cambió de bolsillo—
// y para saber en qué se fue había que leer los 58 movimientos y sumar de
// cabeza. Es el mismo panel: cambia qué movimientos recibe y el rótulo.
//
// ⚠️ Este componente se perdió en la v2.398.0: al sacar dos helpers de este
// archivo con una expresión regular, el rango se comió el componente que estaba
// entre los dos. El build no lo marca —un componente JSX que no existe es una
// variable global para el bundler— y reventaba recién al tocar el tile. Se
// restauró en la v2.406.0 con el chequeo cruzado de identificadores que ya se
// usa en la suite de tarjetas.
//
// Tocar el tile ya filtraba la lista, pero para entender "¿de dónde salieron
// estos 2,3 millones?" había que scrollear los 27 movimientos y sumarlos con
// la cabeza. Ahora se abre la respuesta agrupada, que es la forma en que uno
// se hace la pregunta: por QUIÉN te la mandó, o por CATEGORÍA.
//
// Vive a nivel de módulo y no adentro de DetalleCuenta a propósito: un
// componente definido dentro de otro se recrea en cada render y React lo trata
// como un tipo nuevo, así que lo desmonta y lo vuelve a montar — adiós scroll
// y adiós al grupo que tenías abierto.
export default function ModalDetalleFlujo({ modo, movimientos, moneda, fmt, iconoDe, labelDe, onClose,
                            onVerMovimiento = null }) {
  const [agrupar, setAgrupar] = useState('quien')   // 'quien' | 'categoria'
  // v2.407.0: qué renglón está desplegado. Uno solo por vez: con 21 categorías,
  // abriendo varias se pierde el hilo de lo que estabas comparando.
  const [abierto, setAbierto] = useState(null)
  const esIngreso = modo === 'ingresos'
  const esGasto   = modo === 'gasto'

  const grupos = useMemo(() => {
    const acc = {}
    movimientos.forEach(c => {
      const monto = Math.abs(Number(c._impacto) || 0)
      if (!monto) return
      const clave = agrupar === 'quien'
        ? ((esIngreso ? c.emisor : c.receptor) || '').trim() || 'Sin nombre'
        : (c.categoria || 'otro')
      if (!acc[clave]) acc[clave] = { clave, monto: 0, cantidad: 0, items: [] }
      acc[clave].monto += monto
      acc[clave].cantidad += 1
      // v2.407.0: el renglón se abre y muestra de qué está hecho
      acc[clave].items.push(c)
    })
    return Object.values(acc)
      .map(g => ({ ...g, items: g.items.sort((a, b) =>
        Math.abs(Number(b._impacto) || 0) - Math.abs(Number(a._impacto) || 0)) }))
      .sort((a, b) => b.monto - a.monto)
  }, [movimientos, agrupar, esIngreso])

  useEffect(() => { setAbierto(null) }, [agrupar])

  const total = grupos.reduce((s, g) => s + g.monto, 0)
  // Ojo: Tailwind lee las clases del código como TEXTO. Una clase armada con
  // `text-${color}-700` no se genera nunca y el renglón queda sin color.
  const claseTexto = esIngreso ? 'text-emerald-700' : esGasto ? 'text-orange-700' : 'text-rose-700'
  const claseBarra = esIngreso ? 'bg-emerald-400'   : esGasto ? 'bg-orange-400'   : 'bg-rose-400'

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden"
           style={{ maxHeight: '82dvh' }}>
        <div className={`p-4 text-white bg-gradient-to-br ${esIngreso
          ? 'from-emerald-500 to-green-600'
          : esGasto ? 'from-orange-500 to-amber-600'
          : 'from-rose-500 to-red-600'}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-aux opacity-90">
                {esIngreso ? '💰 Entró' : esGasto ? '🛒 Gasto real' : '💸 Salió'}
              </p>
              <p className="text-2xl font-bold leading-tight">{fmt(total, moneda)}</p>
              <p className="text-nota opacity-85 mt-0.5">
                {movimientos.length} {movimientos.length === 1 ? 'movimiento' : 'movimientos'} · {grupos.length}{' '}
                {agrupar === 'quien' ? (grupos.length === 1 ? 'origen' : 'orígenes') : (grupos.length === 1 ? 'categoría' : 'categorías')}
              </p>
            </div>
            <button onClick={onClose} className="text-white/80 hover:text-white text-xl leading-none toque">✕</button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto" style={{ maxHeight: 'calc(82dvh - 108px)' }}>
          <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-3">
            {[['quien', esIngreso ? '👤 Por quién' : '👤 Por destino'], ['categoria', '🏷️ Por categoría']].map(([id, label]) => (
              <button key={id} onClick={() => setAgrupar(id)}
                      className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                        agrupar === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                      }`}>{label}</button>
            ))}
          </div>

          {grupos.length === 0 ? (
            <p className="text-aux text-gray-500 text-center py-6">No hay nada en este período.</p>
          ) : (
            <div className="space-y-2">
              {/* v2.407.0: cada renglón se abre y muestra de qué está hecho.
                  El desglose contestaba "cuánto" pero no "por qué": ver
                  "Carnicería $147.163" con seis movimientos adentro y no poder
                  mirarlos obligaba a cerrar el panel, filtrar la lista y buscar
                  a ojo cuáles eran de esa categoría. */}
              {grupos.map(g => {
                const pct = total ? (g.monto / total) * 100 : 0
                const abre = abierto === g.clave
                return (
                  <div key={g.clave} className={abre ? 'rounded-xl bg-gray-50 -mx-2 px-2 py-2' : ''}>
                    <button type="button"
                            onClick={() => setAbierto(a => a === g.clave ? null : g.clave)}
                            title={abre ? 'Cerrar el detalle' : 'Ver de qué está hecho'}
                            className="w-full text-left">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-aux text-gray-700 truncate">
                          <span className={`inline-block text-gray-400 transition-transform ${abre ? 'rotate-90' : ''}`}>›</span>{' '}
                          {agrupar === 'categoria' ? `${iconoDe(g.clave)} ${labelDe(g.clave)}` : g.clave}
                          <span className="text-nota text-gray-500"> · {g.cantidad}</span>
                        </span>
                        <span className={`text-aux font-semibold flex-shrink-0 ${claseTexto}`}>
                          {fmt(g.monto, moneda)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <div className={`h-full rounded-full ${claseBarra}`} style={{ width: `${Math.max(2, pct)}%` }} />
                        </div>
                        <span className="text-nota text-gray-500 w-9 text-right flex-shrink-0">{pct.toFixed(0)}%</span>
                      </div>
                    </button>

                    {abre && (
                      <div className="mt-2 space-y-1 animate-slide-up">
                        {/* v2.408.0: el movimiento se toca y se abre. Es donde
                            aparece la ganas de corregir: ves "Servicios 98%" con
                            los pagos de tarjeta adentro y querés recategorizar
                            ahí mismo, no salir a buscarlos a la lista. */}
                        {g.items.map(c => (
                          <button key={c.id} type="button"
                                  onClick={() => onVerMovimiento?.(c)}
                                  disabled={!onVerMovimiento}
                                  title={onVerMovimiento ? 'Ver o editar este movimiento' : undefined}
                                  className={`w-full text-left flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-100 transition-colors ${
                                    onVerMovimiento ? 'hover:border-gray-300 hover:bg-gray-50' : ''
                                  }`}>
                            <div className="min-w-0 flex-1">
                              <p className="text-aux text-gray-800 truncate">
                                {(esIngreso ? c.emisor : c.receptor) || c.concepto || 'Movimiento'}
                              </p>
                              <p className="text-nota text-gray-500 truncate">
                                {c.fecha}{c.hora && c.hora !== '00:00' ? ` · ${c.hora}` : ''}
                                {/* En el agrupado por destino, la categoría es el dato que
                                    falta; en el agrupado por categoría, al revés. */}
                                {agrupar === 'quien'
                                  ? ` · ${iconoDe(c.categoria || 'otro')} ${labelDe(c.categoria || 'otro')}`
                                  : (c.concepto ? ` · 💬 ${c.concepto}` : '')}
                              </p>
                            </div>
                            <span className={`text-aux font-semibold flex-shrink-0 ${claseTexto}`}>
                              {fmt(Math.abs(Number(c._impacto) || 0), moneda)}
                            </span>
                            {onVerMovimiento && <span className="text-gray-300 flex-shrink-0">›</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          <p className="text-nota text-gray-500 leading-relaxed mt-4">
            {esGasto
              ? <>Es lo que se gastó DE VERDAD con esta cuenta: no cuenta la plata que pasaste a otra cuenta tuya ni las correcciones de saldo. </>
              : <>Son los montos que de verdad {esIngreso ? 'entraron a' : 'salieron de'} esta cuenta. </>}
            Tocá un renglón para abrirlo y ver de qué está hecho, y ahí cualquier movimiento
            para verlo o corregirle la categoría.
          </p>
        </div>
      </div>
    </div>
  )
}
