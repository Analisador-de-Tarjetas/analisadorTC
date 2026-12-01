// src/components/Analisis/unPago/EnQueSeGasto.jsx
//
// v2.932.0: 🛒 EN QUÉ SE GASTÓ — la solapa inicial de Evolución de Un Pago.
// Una sola pregunta: "¿cuánto compré en 1 pago, en qué, y qué cambió contra
// antes?". Reemplaza a los cuatro indicadores, la lectura genérica y la solapa
// 🏷️ Categorías, que contaban lo mismo en tres lugares.
//
// Solo dibuja `enQueSeGasto` + `lecturaDelGasto` (utils/unPago.js): lo
// pendiente es una fila más, las filas suman el total y las contribuciones
// suman la diferencia. No escribe nada.
// v2.941.0: arriba dice QUÉ COMPRAS son: del día tal al día tal (la primera y
// la última de verdad) y, con un solo resumen, la ventana de cada tarjeta
// (cierre anterior + 1 → cierre). "Resumen de agosto" son compras de julio.
import { useState } from 'react'
import { ORDENES_GASTO, ordenarGasto, pctAR } from '../../../utils/unPago'
import { Variacion, ListaCompras } from './PartesUnPago'
import { Serie } from '../../History/ComparacionCategorias'

// "21/07", o "21/07/25" si el rango cruza de año
const dia = (iso, conAnio) => {
  const [y, m, d] = String(iso || '').split('-')
  return d ? `${d}/${m}${conAnio ? `/${y.slice(2)}` : ''}` : '—'
}
const rango = (f) => {
  if (!f) return null
  const anio = f.desde.slice(0, 4) !== f.hasta.slice(0, 4)
  return f.desde === f.hasta ? `el ${dia(f.desde, anio)}` : `del ${dia(f.desde, anio)} al ${dia(f.hasta, anio)}`
}

/** Qué compras entran: la primera y la última de verdad, y la ventana de cada tarjeta. */
function PeriodoDeCompras({ d, ventanas = [], refTexto }) {
  const act = rango(d.act.fechas), ref = rango(d.ref.fechas)
  if (!act && !ventanas.length) return null
  return (
    <div className="mt-2 rounded-lg bg-gray-50 border border-gray-200 px-2.5 py-2 space-y-0.5" data-periodo-compras>
      {act && <p className="text-aux text-gray-800" data-fechas-compras>🗓️ Compras {act}</p>}
      {ventanas.map(v => (
        <p key={v.tarjetaId} className="text-nota text-gray-600" data-ventana-tarjeta={v.tarjetaId}>
          💳 {v.nombre}: entra lo comprado del {dia(v.desde)} al {dia(v.hasta)} (cierre)
        </p>
      ))}
      {ref && <p className="text-nota text-gray-500" data-fechas-contra>Contra {refTexto}: compras {ref}</p>}
    </div>
  )
}

function Detalle({ f, fmt, labelCat, nombreDe, tarjetaDe, onVer, refTexto }) {
  return (
    <div className="px-3 pb-3 space-y-2" data-detalle-categoria-un-pago={f.clave}>
      {f.comercios.length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white" data-comercios-un-pago>
          <p className="px-3 pt-2 text-nota font-semibold uppercase tracking-wide text-gray-500">Dónde</p>
          <ul className="divide-y divide-gray-100">
            {f.comercios.map(c => (
              <li key={c.nombre} className="px-3 py-2 flex items-baseline justify-between gap-2">
                <span className="min-w-0 text-aux text-gray-800 break-words">{c.nombre}
                  <span className="text-nota text-gray-500"> · {c.cantidad} {c.cantidad === 1 ? 'compra' : 'compras'}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className="block text-aux font-semibold tabular-nums">{fmt(c.total)}</span>
                  <span className="block text-nota text-gray-500 tabular-nums">{c.antes ? `antes ${fmt(c.antes)}` : `en ${refTexto}: nada`}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {f.items.length > 0
        ? <ListaCompras items={f.items} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe} tarjetaDe={tarjetaDe} onVer={onVer} />
        : <p className="text-aux text-gray-600">No hubo compras de {labelCat(f.clave)} en este período (sí en {refTexto}).</p>}
    </div>
  )
}

/**
 * @param abiertaInicial una categoría abierta de entrada (la escena del teléfono)
 * @param ventanas `ventanasDeCompra(mes, tarjetas)` cuando se mira UN resumen
 */
export function EnQueSeGasto({ d, lectura = [], fmt, labelCat, nombreDe, tarjetaDe, onVer, onClasificar, actTexto, refTexto, abiertaInicial = null, ventanas = [] }) {
  const [orden, setOrden] = useState('importe')
  const [abierta, setAbierta] = useState(abiertaInicial)
  if (!d) return null
  const pm = d.parejo ? '' : ' por mes'
  const filas = ordenarGasto(d.filas, orden)
  return (
    <section className="space-y-3" data-en-que-se-gasto>
      <div className="rounded-xl border border-gray-200 bg-white p-3" data-resumen-un-pago>
        <p className="text-nota uppercase tracking-wide text-gray-500 font-semibold">Compraste en 1 pago · {actTexto}</p>
        <p className="text-3xl font-bold text-gray-900 tabular-nums" data-total-un-pago>{fmt(d.act.total)}</p>
        <p className="text-aux text-gray-600">
          {d.act.cantidad} {d.act.cantidad === 1 ? 'compra' : 'compras'}
          {d.act.cantidad > 0 && ` · ${fmt(d.act.total / d.act.cantidad)} promedio`}
        </p>
        <p className="text-aux text-gray-600 mt-1" data-contra-un-pago>
          {refTexto}: {fmt(d.ref.total)}{!d.parejo && ` (${fmt(d.total.previo)} por mes contra ${fmt(d.total.valor)})`} · <Variacion v={d.total} fmt={fmt} />
        </p>
        {!d.parejo && <p className="text-nota text-amber-800">⚖️ Los períodos tienen distinto largo ({d.act.meses} y {d.ref.meses} meses): se compara el promedio por mes.</p>}
        <PeriodoDeCompras d={d} ventanas={ventanas} refTexto={refTexto} />
      </div>

      {lectura.length > 0 && (
        <ul className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2 space-y-1" data-lectura-un-pago>
          {lectura.map(l => <li key={l.id} data-frase={l.id} className="text-aux text-gray-800 leading-snug">{l.texto}</li>)}
        </ul>
      )}

      {d.pendiente && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2" data-aviso-pendientes>
          <p className="text-aux text-amber-900 min-w-0">
            ⏳ {fmt(d.pendiente.total)} ({pctAR(d.pendiente.pct)}%) en {d.pendiente.cantidad} {d.pendiente.cantidad === 1 ? 'compra' : 'compras'} sin clasificar: van como una categoría más hasta que les pongas una.
          </p>
          <button type="button" onClick={onClasificar} className="px-3 py-2 rounded-lg text-aux font-semibold bg-white border border-amber-300 text-amber-900" data-ir-a-clasificar>
            Clasificarlas
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-cuerpo font-semibold text-gray-900">🛒 En qué se gastó</p>
        {d.filas.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {ORDENES_GASTO.map(o => (
              <button key={o.id} type="button" onClick={() => setOrden(o.id)} aria-pressed={orden === o.id} data-orden-gasto={o.id}
                      className={`px-2.5 py-2 rounded-full text-aux border ${orden === o.id ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-gray-600 border-gray-200'}`}>
                {o.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!d.filas.length ? (
        <p className="text-aux text-gray-600">No hay compras en 1 pago en estos períodos.</p>
      ) : (
        <ul className="rounded-xl border border-gray-200 divide-y divide-gray-200 overflow-hidden">
          {filas.map(f => {
            const ab = abierta === f.clave
            return (
              <li key={f.clave} data-categoria-un-pago={f.clave} className={f.pendiente ? 'bg-amber-50/60' : ''}>
                <button type="button" onClick={() => setAbierta(ab ? null : f.clave)} aria-expanded={ab}
                        className="w-full text-left px-3 py-2">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 text-aux font-semibold text-gray-900 break-words">{ab ? '▾' : '▸'} {labelCat(f.clave)}</span>
                    <span className="text-aux font-semibold tabular-nums text-gray-900 shrink-0">{fmt(f.act.total)}</span>
                  </span>
                  <span className="block h-1.5 rounded-full bg-gray-100 mt-1 overflow-hidden">
                    <span className={`block h-full rounded-full ${f.pendiente ? 'bg-amber-400' : 'bg-brand-500'}`} style={{ width: `${Math.min(100, f.participacion)}%` }} />
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 mt-1">
                    <span className="text-nota text-gray-500">
                      {pctAR(f.participacion)}% · {f.act.cantidad} {f.act.cantidad === 1 ? 'compra' : 'compras'} · antes {fmt(f.ref.total)}
                    </span>
                    <span className="flex items-center gap-2" data-vs-categoria>
                      <Variacion v={f.variacion} fmt={fmt} chico />
                      {f.serie.porMes.length > 1 && (
                        <span className="flex" data-serie-categoria-un-pago>
                          <Serie porMes={f.serie.porMes} maximo={f.serie.maximo} titulo={labelCat(f.clave)} />
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {ab && <Detalle f={f} fmt={fmt} labelCat={labelCat} nombreDe={nombreDe} tarjetaDe={tarjetaDe} onVer={onVer} refTexto={refTexto} />}
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-nota text-gray-500">
        Cada categoría contra {refTexto}{pm}. Las diferencias de todas suman la del total. Tocá una para ver dónde y qué compraste.
      </p>
    </section>
  )
}
