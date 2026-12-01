// src/components/Analisis/unPago/PartesUnPago.jsx
//
// v2.862.0: las piezas que MUESTRAN de 📊 Evolución de Un Pago. Ninguna
// calcula: reciben lo que arma `utils/unPago.js`.
// v2.932.0: los indicadores, la lectura y la serie sueltos se fueron a
// 🛒 En qué se gastó y 📈 Evolución (una cosa, un lugar).
import { useState } from 'react'
import { mesCortoKey, mesLabelKey } from '../../../utils/fechasMes'
import { pctAR } from '../../../utils/unPago'
import { isoADDMM } from '../../../utils/tarjetas'

const mayus = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)
export const mesNombre = (m) => mayus(mesLabelKey(m))
export const perTexto = (p) => (p.desde === p.hasta
  ? mayus(mesCortoKey(p.desde, { anio: true }))
  : `${mayus(mesCortoKey(p.desde, { anio: true }))}–${mesCortoKey(p.hasta, { anio: true })}`)

/**
 * "↓ −$2.000 (−40%)" con el color del sentido: bajar es verde. Sin base
 * anterior no hay porcentaje, y se dice.
 */
export function Variacion({ v, fmt, chico = false, sinPct = false }) {
  const t = chico ? 'text-nota' : 'text-aux'
  if (!v) return <span className="text-nota text-gray-500">—</span>
  if (!v.hayBase && v.valor > 0) {
    return <span className={`${t} font-semibold text-gray-700`} data-sin-base>+{fmt(v.valor)} · sin base anterior</span>
  }
  if (!v.relevante) return <span className={`${t} text-gray-600`}>→ igual</span>
  const baja = v.delta < 0
  return (
    <span className={`${t} font-semibold whitespace-nowrap ${baja ? 'text-emerald-700' : 'text-rose-700'}`} data-variacion={baja ? 'baja' : 'sube'}>
      {baja ? '↓' : '↑'} {baja ? '−' : '+'}{fmt(Math.abs(v.delta))}{!sinPct && v.pct !== null ? ` (${v.pct > 0 ? '+' : ''}${pctAR(v.pct)}%)` : ''}
    </span>
  )
}

/** Una lista de compras con su total, que es el número de donde vino. */
export function ListaCompras({ items = [], fmt, labelCat, nombreDe, tarjetaDe, onVer, titulo, pie }) {
  const total = items.reduce((s, x) => s + x.monto, 0)
  return (
    <div className="rounded-lg border border-gray-200 overflow-hidden" data-lista-compras>
      {titulo && <p className="px-3 py-2 bg-gray-50 text-aux font-semibold text-gray-700">{titulo}</p>}
      <ul className="divide-y divide-gray-100">
        {items.map(x => (
          <li key={x.id}>
            <button type="button" onClick={() => onVer?.(x.c)} data-compra={x.id}
                    className="w-full flex items-start justify-between gap-2 px-3 py-2 text-left hover:bg-gray-50">
              <span className="min-w-0">
                <span className="block text-aux text-gray-900 break-words">{nombreDe(x.c)}</span>
                <span className="block text-nota text-gray-500 break-words">
                  {isoADDMM(x.fecha)} · {tarjetaDe(x.tarjetaId)} · {x.clase ? labelCat(x.clase) : '⏳ sin clasificar'}
                </span>
              </span>
              <span className="text-aux font-semibold text-gray-900 tabular-nums whitespace-nowrap">{fmt(x.monto)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="px-3 py-2 bg-gray-50 text-aux text-gray-700 flex justify-between" data-total-lista>
        <span>{items.length} {items.length === 1 ? 'compra' : 'compras'}</span>
        <strong className="tabular-nums">{fmt(total)}</strong>
      </p>
      {pie}
    </div>
  )
}

/** 🧮 El control: cada mes = la suma de sus compras. Si algo no cierra, se dice y se muestra. */
export function ControlConciliacion({ control, fmt, nombreDe, onVer }) {
  const [abierto, setAbierto] = useState(false)
  if (!control) return null
  const graves = control.problemas.filter(p => p.tipo !== 'moneda')
  const avisos = control.problemas.filter(p => p.tipo === 'moneda')
  if (!graves.length && !avisos.length) {
    return <p className="text-nota text-emerald-700" data-conciliacion="ok">✓ Cada mes es la suma exacta de sus compras, las mismas del bloque 1 pago / contado de Movimientos de tarjeta.</p>
  }
  return (
    <div className={`rounded-lg border px-3 py-2 ${graves.length ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
         data-conciliacion={graves.length ? 'error' : 'aviso'}>
      {[...graves, ...avisos].map((p, i) => <p key={i} className="text-aux">{graves.includes(p) ? '⚠️' : 'ℹ️'} {p.texto}</p>)}
      <button type="button" onClick={() => setAbierto(a => !a)} className="text-aux underline py-2">{abierto ? 'Ocultar' : 'Ver'} el detalle</button>
      {abierto && (
        <ul className="text-nota">
          {[...graves, ...avisos].flatMap(p => p.items).slice(0, 40).map((x, i) => (
            <li key={`${x.id}-${i}`}>
              <button type="button" onClick={() => onVer?.(x.c)} className="underline py-2 text-left">
                {x.mes} · {isoADDMM(x.fecha)} · {nombreDe(x.c)} · {fmt(x.monto)}{x.c.moneda && x.c.moneda !== 'ARS' ? ` ${x.c.moneda}` : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
