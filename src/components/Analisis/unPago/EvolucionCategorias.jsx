// src/components/Analisis/unPago/EvolucionCategorias.jsx
//
// v2.932.0: 📈 EVOLUCIÓN — cómo vino cada cosa mes a mes. UN gráfico (barras
// apiladas por categoría, o líneas) y UNA tabla meses × categorías que suma el
// total de cada mes. Tocar un mes abre su detalle ACÁ (no filtra nada en otras
// solapas): sus categorías contra el mes anterior y el promedio, y sus compras.
//
// Reemplaza a la serie suelta, la caja del mes parcial y el bloque de
// categorías del mes con su gráfico aparte (v2.931.0): eran tres dibujos del
// mismo dato. Las categorías que se ven se eligen con los chips; el resto va
// junto en "Otras", así cada barra sigue sumando el mes. Solo muestra.
// v2.941.0: tocar un chip deja SOLA esa categoría en el gráfico (tocarla de
// nuevo vuelve a las de siempre). Cada número de la tabla se abre con sus
// compras (`ModalCelda`), y "📋 Todas" pone una fila por categoría en vez de
// juntar el resto en "Otras".
import { useEffect, useMemo, useState } from 'react'
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { mesCortoKey } from '../../../utils/fechasMes'
import { isoADDMM } from '../../../utils/tarjetas'
import { useRecordado } from '../../../hooks/useRecordado'
import { CLAVE_PENDIENTE, categoriasPorTotal, serieDeCategorias, categoriasDelMes, claveDeCategoria, pctAR, composicionPorMes, desgloseDeCelda } from '../../../utils/unPago'
import { Variacion, ListaCompras, ControlConciliacion, mesNombre } from './PartesUnPago'
import { ModalCelda } from './ModalCelda'

// Escala CATEGÓRICA (como ESTILOS_PLAN): un color por categoría, en el orden
// de lo que sumaron. Lo pendiente va siempre en ámbar y "Otras" en gris.
const PALETA = ['#7c3aed', '#059669', '#e11d48', '#2563eb', '#0891b2', '#c026d3', '#65a30d', '#ea580c', '#4f46e5', '#0d9488']
const COLOR_PENDIENTE = '#f59e0b'
const COLOR_OTRAS = '#d1d5db'
const VISIBLES = 5

function DetalleMes({ mes, fila, datos, items, fmt, labelCat, nombreDe, tarjetaDe, onVer, onCerrar, onClasificar }) {
  const [abierta, setAbierta] = useState(null)
  const pendientes = items.filter(x => x.mes === mes && !x.clase).length
  return (
    <section className="rounded-xl border-2 border-brand-200 overflow-hidden" data-detalle-mes={mes}>
      <div className="px-3 py-2 bg-brand-50 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-cuerpo font-semibold text-gray-900">🗓️ {mesNombre(mes)}{fila?.parcial ? ' (parcial)' : ''}</p>
          <p className="text-aux text-gray-700">
            {fmt(fila?.total || 0)} · {fila?.cantidad || 0} {fila?.cantidad === 1 ? 'compra' : 'compras'}
            {fila?.variacion && <> · <Variacion v={fila.variacion} fmt={fmt} chico /></>}
          </p>
          {datos.alDia && <p className="text-nota text-gray-600">Mes parcial: el anterior va al mismo punto (compras hasta el {isoADDMM(datos.alDia)}).</p>}
        </div>
        <button type="button" onClick={onCerrar} className="px-3 py-2 rounded-lg text-aux text-gray-600 hover:bg-white" aria-label="Cerrar el mes" data-cerrar-mes>✕</button>
      </div>
      <ul className="divide-y divide-gray-100">
        {datos.filas.map(f => {
          const ab = abierta === f.clave
          const delMes = ab ? items.filter(x => x.mes === mes && claveDeCategoria(x) === f.clave).sort((a, b) => b.fecha.localeCompare(a.fecha)) : []
          return (
            <li key={f.clave} data-cat-mes={f.clave} className={f.pendiente ? 'bg-amber-50/60' : ''}>
              <button type="button" onClick={() => setAbierta(ab ? null : f.clave)} aria-expanded={ab} className="w-full text-left px-3 py-2">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 text-aux font-medium text-gray-800 break-words">{ab ? '▾' : '▸'} {labelCat(f.clave)}</span>
                  <span className="text-aux font-semibold tabular-nums text-gray-900 shrink-0">{fmt(f.total)}</span>
                </span>
                <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-nota text-gray-500">
                  <span>{pctAR(f.pct)}% · {f.cantidad} {f.cantidad === 1 ? 'compra' : 'compras'}</span>
                  <span data-vs-anterior-cat>vs mes ant. ({fmt(f.anterior)}): <Variacion v={f.vsAnterior} fmt={fmt} chico /></span>
                  {f.vsPromedio && <span data-vs-promedio-cat>vs promedio ({fmt(f.promedio)}): <Variacion v={f.vsPromedio} fmt={fmt} chico /></span>}
                </span>
              </button>
              {ab && delMes.length > 0 && (
                <div className="px-3 pb-2">
                  <ListaCompras items={delMes} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe} tarjetaDe={tarjetaDe} onVer={onVer} />
                </div>
              )}
              {ab && !delMes.length && <p className="px-3 pb-2 text-nota text-gray-500">Este mes no hubo; el número de al lado es el del mes anterior.</p>}
            </li>
          )
        })}
      </ul>
      {pendientes > 0 && (
        <div className="px-3 py-2 bg-gray-50">
          <button type="button" onClick={() => onClasificar(mes)} className="text-aux text-brand-700 font-semibold py-2" data-clasificar-mes>
            🧾 Clasificar las {pendientes} de este mes
          </button>
        </div>
      )}
    </section>
  )
}

/**
 * v2.935.0: 📋 la vista Tabla — un renglón por mes (el más nuevo arriba) con
 * cuántas compras, cuánto y contra el mes anterior, y debajo DE QUÉ está hecho:
 * la barrita por categoría y las tres más grandes. Tocar un mes abre su detalle.
 */
function TablaPorMes({ meses, porMes, composicion, mes, onAbrirMes, esParcial, colorDe, labelCat, fmt }) {
  return (
    <ul className="rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden" data-tabla-por-mes>
      {[...meses].reverse().map(m => {
        const f = porMes[m] || { total: 0, cantidad: 0 }
        const comp = composicion[m] || []
        const abierto = mes === m
        return (
          <li key={m} data-mes-tabla={m}>
            <button type="button" onClick={() => onAbrirMes(m)} aria-expanded={abierto} data-abrir-mes-tabla={m}
                    className={`w-full text-left px-3 py-2 ${abierto ? 'bg-brand-50' : 'hover:bg-gray-50'}`}>
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-aux font-semibold text-gray-900 capitalize">
                  {mesCortoKey(m, { anio: true })}{esParcial(m) ? ' · parcial' : ''}
                </span>
                <span className="text-aux font-semibold tabular-nums text-gray-900" data-total-mes-tabla>{fmt(f.total)}</span>
              </span>
              <span className="flex flex-wrap items-center justify-between gap-x-3 text-nota text-gray-500">
                <span data-compras-mes-tabla>{f.cantidad} {f.cantidad === 1 ? 'compra' : 'compras'}{f.cantidad ? ` · ${fmt(f.total / f.cantidad)} promedio` : ''}</span>
                <span className="flex items-center gap-1">
                  <Variacion v={f.variacion} fmt={fmt} chico />
                  {f.alDia && f.variacion && <span>al mismo punto</span>}
                </span>
              </span>
              {comp.length > 0 && (
                <>
                  <span className="flex h-2 rounded-full overflow-hidden bg-gray-100 mt-1" aria-hidden="true">
                    {comp.map(c => <span key={c.clave} style={{ width: `${c.pct}%`, background: colorDe(c.clave) }} />)}
                  </span>
                  <span className="block text-nota text-gray-600 mt-0.5" data-composicion-mes>
                    {comp.slice(0, 3).map(c => `${labelCat(c.clave)} ${pctAR(c.pct)}%`).join(' · ')}
                    {comp.length > 3 ? ` · +${comp.length - 3} más` : ''}
                  </span>
                </>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Un número de la tabla que se toca: abre de qué está hecho. */
function Celda({ id, onClick, children }) {
  return (
    <button type="button" onClick={onClick} data-celda={id}
            className="px-1 py-2 rounded underline decoration-dotted decoration-gray-400 underline-offset-2 hover:bg-gray-100">
      {children}
    </button>
  )
}

/**
 * @param items  las compras del análisis (con el filtro de tarjeta)
 * @param meses  los meses del gráfico
 * @param serie  `serieMensual` de esos meses (total, compras y vs el anterior)
 * @param mesInicial un mes abierto de entrada (la escena del teléfono)
 * @param graficoInicial la vista de entrada si el teléfono no recuerda otra
 */
export function EvolucionCategorias({ items = [], meses = [], serie = [], esParcial, hoy, primerMes, control,
                                      fmt, labelCat, nombreDe, tarjetaDe, onVer, onClasificarMes, mesInicial = null, graficoInicial = 'barras' }) {
  const orden = useMemo(() => categoriasPorTotal(items, meses), [items, meses])
  const [foco, setFoco] = useState(null)               // una categoría sola en el gráfico
  const [todasFilas, setTodasFilas] = useRecordado('gf_un_pago_tabla_todas', false)
  const [celda, setCelda] = useState(null)             // { mes, titulo, claves?, excepto? }
  const [grafico, setGrafico] = useRecordado('gf_un_pago_grafico', graficoInicial)
  const [mes, setMes] = useState(mesInicial)
  // el mes de la barra de arriba abre su detalle (y lo cambia cuando cambia la barra)
  useEffect(() => { setMes(mesInicial) }, [mesInicial])
  // v2.935.0: los chips son los del MES mirado (si ese mes tuvo 3 categorías,
  // se ven esas 3); las de otros meses quedan detrás de "Ver las otras".
  const mesRef = mes || meses[meses.length - 1] || null
  const delMesRef = useMemo(() => (mesRef ? categoriasPorTotal(items, [mesRef]) : []), [items, mesRef])
  const porDefecto = (delMesRef.length ? delMesRef : orden).slice(0, VISIBLES)
  const [todasLasCats, setTodasLasCats] = useState(false)
  const enFoco = foco && orden.includes(foco) ? foco : null
  const mostradas = useMemo(() => (enFoco ? [enFoco] : porDefecto.filter(k => orden.includes(k))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enFoco, orden, porDefecto.join('|')])
  const chips = todasLasCats ? orden : orden.filter(k => delMesRef.includes(k) || mostradas.includes(k))
  const otrasCats = orden.length - chips.length
  const colorDe = (k) => {
    if (k === CLAVE_PENDIENTE) return COLOR_PENDIENTE
    const i = orden.filter(x => x !== CLAVE_PENDIENTE).indexOf(k)
    return PALETA[(i < 0 ? 0 : i) % PALETA.length]
  }
  const alternar = (k) => setFoco(prev => (prev === k ? null : k))
  const filasSerie = useMemo(() => serieDeCategorias(items, meses, mostradas), [items, meses, mostradas])
  // Con foco, el gráfico es SOLO esa categoría (sin "Otras" apiladas arriba)
  const hayOtras = !enFoco && filasSerie.some(f => f.__otras > 0.005)
  // La tabla: las del gráfico + "Otras", o una fila por cada categoría con compras
  const clavesTabla = todasFilas ? orden : mostradas
  const filasTabla = useMemo(() => serieDeCategorias(items, meses, clavesTabla),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, meses, clavesTabla.join('|')])
  const hayOtrasTabla = filasTabla.some(f => f.__otras > 0.005)
  const desglose = useMemo(() => (celda ? desgloseDeCelda(items, celda.mes, celda) : null), [items, celda])
  const abrirCelda = (mes, titulo, opts = {}) => setCelda({ mes, titulo, ...opts })
  const datos = filasSerie.map(f => ({ ...f, nombre: `${mesCortoKey(f.mes)}${esParcial(f.mes) ? '*' : ''}` }))
  const porMes = Object.fromEntries(serie.map(f => [f.mes, f]))
  const composicion = useMemo(() => composicionPorMes(items, meses), [items, meses])
  const delMes = useMemo(() => (mes ? categoriasDelMes(items, mes, { parcial: esParcial(mes), hoy, primerMes }) : null),
    [items, mes, esParcial, hoy, primerMes])
  const abrirMes = (m) => {
    setMes(prev => (prev === m ? null : m))
    setTimeout(() => document.querySelector('[data-detalle-mes]')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 50)
  }
  const tick = (v) => `${Math.round(v / 1000)}k`

  if (!meses.length) return <p className="text-aux text-gray-600">Todavía no hay compras en 1 pago para ver una evolución.</p>
  return (
    <section className="space-y-3" data-evolucion-categorias>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-cuerpo font-semibold text-gray-900">📈 Mes a mes, por categoría</p>
        <div className="flex gap-1 p-1 bg-gray-100 rounded-xl" role="radiogroup" aria-label="Gráfico">
          {[['barras', '📊 Apiladas'], ['lineas', '📈 Líneas'], ['tabla', '📋 Tabla']].map(([id, l]) => (
            <button key={id} type="button" role="radio" aria-checked={grafico === id} onClick={() => setGrafico(id)} data-grafico={id}
                    className={`px-2.5 py-2 rounded-lg text-aux font-semibold ${grafico === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>{l}</button>
          ))}
        </div>
      </div>

      {grafico === 'tabla' && (
        <TablaPorMes meses={meses} porMes={porMes} composicion={composicion} mes={mes} onAbrirMes={abrirMes}
                     esParcial={esParcial} colorDe={colorDe} labelCat={labelCat} fmt={fmt} />
      )}
      {grafico !== 'tabla' && (<>

      <div className="flex flex-wrap items-center gap-1.5" data-chips-categorias>
        {mesRef && (
          <span className="w-full text-nota text-gray-500" data-texto-chips>
            {enFoco
              ? <>Mostrando solo <strong className="text-gray-700">{labelCat(enFoco)}</strong>: tocala de nuevo (o "Ver todas") para volver.</>
              : <>Categorías de {mesCortoKey(mesRef, { anio: true })} ({delMesRef.length}){todasLasCats ? ' y de los otros meses' : ''} · tocá una para verla sola:</>}
          </span>
        )}
        {chips.map(k => {
          const on = mostradas.includes(k)
          return (
            <button key={k} type="button" onClick={() => alternar(k)} aria-pressed={on} data-chip-cat={k} data-foco={enFoco === k ? 'si' : undefined}
                    className={`px-2.5 py-2 rounded-full text-aux border flex items-center gap-1.5 ${on ? 'bg-white text-gray-900 border-gray-400 font-semibold' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
              <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: on ? colorDe(k) : '#e5e7eb' }} />
              {labelCat(k)}
            </button>
          )
        })}
        {enFoco && (
          <button type="button" onClick={() => setFoco(null)} data-quitar-foco
                  className="px-2.5 py-2 rounded-full text-aux text-white bg-slate-700 font-semibold">
            ✕ Ver todas
          </button>
        )}
        {(otrasCats > 0 || todasLasCats) && (
          <button type="button" onClick={() => setTodasLasCats(v => !v)} data-ver-todas-cats={todasLasCats ? 'si' : 'no'}
                  className="px-2.5 py-2 rounded-full text-aux text-brand-700 font-semibold">
            {todasLasCats ? 'Solo las de este mes' : `＋ Ver las ${otrasCats} de otros meses`}
          </button>
        )}
      </div>

      <div className="h-56 sm:h-72" data-grafico-evolucion={grafico}>
        <ResponsiveContainer width="100%" height="100%">
          {grafico === 'lineas' ? (
            <LineChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                       onClick={(e) => e?.activePayload?.[0] && abrirMes(e.activePayload[0].payload.mes)}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="nombre" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11 }} width={44} tickFormatter={tick} />
              <Tooltip formatter={(v, k) => [fmt(v), labelCat(k)]} />
              {mostradas.map(k => <Line key={k} type="monotone" dataKey={k} stroke={colorDe(k)} strokeWidth={2} dot={{ r: 3 }} />)}
            </LineChart>
          ) : (
            <BarChart data={datos} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
                      onClick={(e) => e?.activePayload?.[0] && abrirMes(e.activePayload[0].payload.mes)}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="nombre" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
              <YAxis tick={{ fontSize: 11 }} width={44} tickFormatter={tick} />
              <Tooltip formatter={(v, k) => [fmt(v), k === '__otras' ? 'Otras' : labelCat(k)]} />
              {mostradas.map(k => <Bar key={k} dataKey={k} stackId="m" fill={colorDe(k)} />)}
              {hayOtras && <Bar dataKey="__otras" stackId="m" fill={COLOR_OTRAS} radius={[4, 4, 0, 0]} />}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <p className="text-nota text-gray-500">
        {hayOtras && grafico === 'barras' ? 'Gris = las demás categorías juntas. ' : ''}* = mes parcial. Tocá un mes (en el gráfico o en la tabla) para ver qué tuvo, o un número para ver sus compras.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-aux font-semibold text-gray-800">{todasFilas ? 'Todas las categorías' : enFoco ? `${labelCat(enFoco)} y el resto` : 'Las del gráfico y el resto'}</p>
        <button type="button" onClick={() => setTodasFilas(v => !v)} aria-pressed={todasFilas} data-tabla-todas={todasFilas ? 'si' : 'no'}
                className={`px-2.5 py-2 rounded-full text-aux border ${todasFilas ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-gray-700 border-gray-300'}`}>
          {todasFilas ? '↩️ Juntar en "Otras"' : `📋 Todas (${orden.length})`}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200" data-tabla-evolucion>
        <table className="text-aux min-w-full">
          <thead>
            <tr className="bg-gray-100 text-gray-500 text-nota uppercase">
              <th className="text-left px-2 py-2 sticky left-0 bg-gray-100">Categoría</th>
              {meses.map(m => (
                <th key={m} className={`text-right px-1 py-1 whitespace-nowrap ${mes === m ? 'bg-brand-100' : ''}`}>
                  <button type="button" onClick={() => abrirMes(m)} data-abrir-mes={m}
                          className={`px-1 py-2 capitalize font-semibold ${mes === m ? 'text-brand-800' : 'text-brand-700'}`}>
                    {mesCortoKey(m)}{esParcial(m) ? '*' : ''}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {clavesTabla.map(k => (
              <tr key={k} data-fila-evolucion={k}>
                <td className="px-2 py-2 whitespace-nowrap sticky left-0 bg-white">
                  <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style={{ background: colorDe(k) }} />
                  {labelCat(k)}
                </td>
                {filasTabla.map(f => (
                  <td key={f.mes} className={`px-1 py-0.5 text-right tabular-nums whitespace-nowrap ${mes === f.mes ? 'bg-brand-50' : ''} ${f[k] ? 'text-gray-800' : 'text-gray-500'}`}>
                    {f[k] ? <Celda onClick={() => abrirCelda(f.mes, labelCat(k), { claves: [k] })} id={`${k}|${f.mes}`}>{fmt(f[k])}</Celda> : <span className="px-1">—</span>}
                  </td>
                ))}
              </tr>
            ))}
            {hayOtrasTabla && (
              <tr data-fila-evolucion="__otras">
                <td className="px-2 py-2 whitespace-nowrap sticky left-0 bg-white text-gray-600">
                  <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-full mr-1.5 align-middle" style={{ background: COLOR_OTRAS }} />
                  Otras
                </td>
                {filasTabla.map(f => (
                  <td key={f.mes} className={`px-1 py-0.5 text-right tabular-nums whitespace-nowrap text-gray-600 ${mes === f.mes ? 'bg-brand-50' : ''}`}>
                    {f.__otras > 0.005
                      ? <Celda onClick={() => abrirCelda(f.mes, 'Otras', { excepto: clavesTabla })} id={`__otras|${f.mes}`}>{fmt(f.__otras)}</Celda>
                      : <span className="px-1">—</span>}
                  </td>
                ))}
              </tr>
            )}
            <tr className="bg-gray-50 font-semibold" data-fila-evolucion="total">
              <td className="px-2 py-2 sticky left-0 bg-gray-50">Total</td>
              {meses.map(m => (
                <td key={m} className="px-1 py-0.5 text-right tabular-nums whitespace-nowrap" data-total-mes={m}>
                  {porMes[m]?.cantidad
                    ? <Celda onClick={() => abrirCelda(m, 'Total del mes')} id={`total|${m}`}>{fmt(porMes[m]?.total || 0)}</Celda>
                    : <span className="px-1">{fmt(0)}</span>}
                </td>
              ))}
            </tr>
            <tr className="bg-gray-50" data-fila-evolucion="compras">
              <td className="px-2 py-2 sticky left-0 bg-gray-50 text-gray-600">Compras</td>
              {meses.map(m => (
                <td key={m} className="px-1 py-0.5 text-right tabular-nums text-gray-600">
                  {porMes[m]?.cantidad
                    ? <Celda onClick={() => abrirCelda(m, 'Compras del mes')} id={`compras|${m}`}>{porMes[m].cantidad}</Celda>
                    : <span className="px-1">0</span>}
                </td>
              ))}
            </tr>
            <tr className="bg-gray-50" data-fila-evolucion="variacion">
              <td className="px-2 py-2 sticky left-0 bg-gray-50 text-gray-600">vs mes ant.</td>
              {meses.map(m => (
                <td key={m} className="px-2 py-2 text-right whitespace-nowrap">
                  <Variacion v={porMes[m]?.variacion} fmt={fmt} chico />
                  {porMes[m]?.alDia && porMes[m]?.variacion && <span className="block text-nota text-gray-500">al mismo punto</span>}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      </>)}

      {mes && delMes && (
        <DetalleMes mes={mes} fila={porMes[mes]} datos={delMes} items={items} fmt={fmt} labelCat={labelCat}
                    nombreDe={nombreDe} tarjetaDe={tarjetaDe} onVer={onVer} onCerrar={() => setMes(null)} onClasificar={onClasificarMes} />
      )}

      <ControlConciliacion control={control} fmt={fmt} nombreDe={nombreDe} onVer={onVer} />
      {desglose && (
        <ModalCelda d={desglose} titulo={celda.titulo} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe}
                    tarjetaDe={tarjetaDe} onVer={onVer} onClose={() => setCelda(null)} />
      )}
    </section>
  )
}
