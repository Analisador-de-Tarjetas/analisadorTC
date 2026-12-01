// src/components/History/ModalTablaMeses.jsx
//
// v2.903.0: 📋 LA TABLA DE LOS MESES, desde la cabecera de la comparación
// ("vs septiembre · 11 subieron · 18 bajaron · 11 nuevas").
//
// La cabecera dice qué cambió en el ÚLTIMO mes. Esto lo dice para cada mes
// cargado contra el suyo anterior (📅 Por mes), y el monto de cada renglón en
// cada mes (🏷️ Por renglón). No suma nada: `tablaDeMeses` (bloquesMes.js) lee
// las mismas filas que la cabecera y cuenta con su misma regla.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import ModalBase from '../UI/ModalBase'
import { tablaDeMeses } from '../../utils/informes/bloquesMes'
import { mesCortoKey, mesLabelKey } from '../../utils/fechasMes'
import { formatMonto } from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'

const mayus = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)
const sinCentavos = (v) => `${v < 0 ? '-' : ''}${formatMonto(Math.round(Math.abs(v))).replace(/,00$/, '')}`

/** El color de "subió" depende de qué se mira: en gastos es malo, en ingresos bueno. */
const tonos = (subirEsBueno) => ({
  sube: subirEsBueno ? 'text-emerald-700' : 'text-rose-700',
  baja: subirEsBueno ? 'text-rose-700' : 'text-emerald-700',
  nueva: 'text-amber-700',
})

function ListaDeCambios({ titulo, items, tono, label, fmt }) {
  if (!items.length) return null
  return (
    <div>
      <p className={`text-nota font-semibold uppercase tracking-wide ${tono}`}>{titulo}</p>
      <ul className="mt-0.5 space-y-0.5">
        {items.map(it => (
          <li key={it.id} className="flex items-baseline justify-between gap-2 text-aux">
            <span className="min-w-0 break-words text-gray-700">{label(it.id) || it.nombre}</span>
            <span className={`flex-shrink-0 tabular-nums whitespace-nowrap font-semibold ${tono}`}>
              {it.v.hayBase
                ? `${it.v.delta > 0 ? '+' : '-'}${fmt(Math.abs(it.v.delta))} (${it.v.delta > 0 ? '+' : ''}${Math.round(it.v.pct)}%)`
                : fmt(it.v.valor)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 📅 Un renglón por mes: total, contra el anterior y cuántas subieron / bajaron / aparecieron. */
function PorMes({ tabla, label, subirEsBueno, fmt }) {
  const [abierto, setAbierto] = useState(tabla.meses[tabla.meses.length - 1]?.mes)
  const t = tonos(subirEsBueno)
  const meses = [...tabla.meses].reverse()   // el más nuevo arriba: es el que se mira
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden" data-tabla-por-mes>
      <div className="grid grid-cols-[3rem_1fr_2rem_2rem_2rem] gap-x-1.5 items-center px-2 py-1.5 bg-gray-50 text-nota font-semibold text-gray-500 uppercase tracking-wide">
        <span>Mes</span><span className="text-right">Total</span>
        <span className={`text-center ${t.sube}`} title="Subieron">↑</span>
        <span className={`text-center ${t.baja}`} title="Bajaron">↓</span>
        <span className={`text-center ${t.nueva}`} title="Nuevas">✨</span>
      </div>
      {meses.map(m => {
        const conCambios = m.vs != null
        const esta = abierto === m.mes
        return (
          <div key={m.mes} className="border-t border-gray-100" data-tabla-mes={m.mes}>
            <button type="button" onClick={() => setAbierto(esta ? null : m.mes)} aria-expanded={esta}
                    disabled={!conCambios}
                    className={`w-full grid grid-cols-[3rem_1fr_2rem_2rem_2rem] gap-x-1.5 items-center px-2 py-2 text-left ${esta ? 'bg-brand-50' : 'hover:bg-gray-50'}`}>
              <span className="text-aux font-semibold text-gray-800">
                {mayus(mesCortoKey(m.mes))}{m.cortado && <span className="block text-nota font-normal text-gray-500">1–{tabla.alDia}</span>}
              </span>
              <span className="text-right min-w-0">
                <span className="block text-aux font-bold text-gray-900 tabular-nums whitespace-nowrap">{fmt(m.total)}</span>
                {conCambios && (
                  <span className={`block text-nota tabular-nums ${!m.vs.hayBase || !m.vs.relevante ? 'text-gray-500'
                    : (m.vs.delta > 0) === subirEsBueno ? 'text-emerald-700' : 'text-rose-700'}`} data-tabla-vs>
                    {!m.vs.hayBase ? 'sin base' : !m.vs.relevante ? 'igual'
                      : `${m.vs.delta > 0 ? '↑ +' : '↓ '}${Math.round(m.vs.pct)}%`}
                  </span>
                )}
              </span>
              <span className={`text-center text-cuerpo font-semibold tabular-nums ${t.sube}`} data-tabla-suben>{conCambios ? m.suben.length : '—'}</span>
              <span className={`text-center text-cuerpo font-semibold tabular-nums ${t.baja}`} data-tabla-bajan>{conCambios ? m.bajan.length : '—'}</span>
              <span className={`text-center text-cuerpo font-semibold tabular-nums ${t.nueva}`} data-tabla-nuevas>{conCambios ? m.nuevas.length : '—'}</span>
            </button>
            {esta && conCambios && (
              <div className="px-3 pb-3 pt-1 space-y-2 bg-brand-50/40" data-tabla-detalle-mes>
                <p className="text-nota text-gray-500">
                  {mayus(mesLabelKey(m.mes))} contra {mesLabelKey(tabla.meses[tabla.meses.indexOf(m) - 1]?.mes)}
                  {m.cortado ? `, los dos del 1 al ${tabla.alDia}` : ', meses enteros'}.
                </p>
                {!m.suben.length && !m.bajan.length && !m.nuevas.length && (
                  <p className="text-aux text-gray-600">Sin cambios para destacar.</p>
                )}
                <ListaDeCambios titulo="↑ Subieron" items={m.suben} tono={t.sube} label={label} fmt={fmt} />
                <ListaDeCambios titulo="↓ Bajaron" items={m.bajan} tono={t.baja} label={label} fmt={fmt} />
                <ListaDeCambios titulo="✨ Nuevas (no estaban el mes anterior)" items={m.nuevas} tono={t.nueva} label={label} fmt={fmt} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** 🏷️ Cada renglón en cada mes, con la flecha contra el mes anterior. */
function PorRenglon({ tabla, label, subirEsBueno, fmt }) {
  const t = tonos(subirEsBueno)
  // El más nuevo a la izquierda: en el teléfono se ven dos o tres meses sin
  // scrollear, y tienen que ser los últimos.
  const meses = [...tabla.meses].reverse()
  const celdasDe = (f) => [...f.celdas].reverse()
  const marca = { sube: '↑', baja: '↓', nueva: '✨' }
  return (
    // ⚠️ Con seis meses no entra en 360px: la tabla scrollea de costado
    // ADENTRO de su caja (la página no), y el nombre queda fijo a la izquierda.
    <div className="rounded-xl border border-gray-200 overflow-x-auto" data-tabla-por-renglon>
      <table className="w-full text-aux border-collapse">
        <thead>
          <tr className="bg-gray-50 text-nota font-semibold text-gray-500 uppercase tracking-wide">
            <th className="sticky left-0 bg-gray-50 text-left px-2 py-1.5 min-w-[6.5rem]">&nbsp;</th>
            {meses.map(m => (
              <th key={m.mes} className="text-right px-2 py-1.5 whitespace-nowrap">
                {mesCortoKey(m.mes)}{m.cortado ? ` 1–${tabla.alDia}` : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tabla.filas.map(f => (
            <tr key={f.id} className="border-t border-gray-100" data-tabla-renglon={f.id}>
              <th scope="row" className="sticky left-0 bg-white text-left font-normal text-gray-700 px-2 py-1.5 max-w-[7.5rem] break-words">
                {label(f.id) || f.nombre}
              </th>
              {celdasDe(f).map(c => (
                <td key={c.mes} className="text-right px-2 py-1.5 tabular-nums whitespace-nowrap" data-celda-estado={c.estado || ''}>
                  {c.valor !== 0 ? <span className="text-gray-900">{fmt(c.valor)}</span> : <span className="text-gray-500">—</span>}
                  {marca[c.estado] && <span className={`ml-0.5 text-nota ${t[c.estado]}`}>{marca[c.estado]}</span>}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-t-2 border-gray-200 bg-gray-50 font-semibold">
            <th scope="row" className="sticky left-0 bg-gray-50 text-left px-2 py-1.5">Total</th>
            {meses.map(m => (
              <td key={m.mes} className="text-right px-2 py-1.5 tabular-nums whitespace-nowrap text-gray-900">{fmt(m.total)}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** El contenido, suelto (lo usan el modal y la escena del teléfono). */
export function TablaDeMeses({ datos, label = (v) => v, subirEsBueno = false, vistaInicial = 'mes' }) {
  const { oculto } = useOcultarSaldos()
  const [vista, setVista] = useState(vistaInicial)
  const tabla = tablaDeMeses(datos)
  if (!tabla) return <p className="text-aux text-gray-600">Hace falta más de un mes cargado para comparar.</p>
  const fmt = (v) => (oculto ? enmascarar(sinCentavos(v)) : sinCentavos(v))
  const t = tonos(subirEsBueno)
  return (
    <div className="space-y-3" data-tabla-meses>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="group" aria-label="Cómo ver la tabla">
        {[['mes', '📅 Por mes'], ['renglon', '🏷️ Uno por uno']].map(([id, txt]) => (
          <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)} data-vista-tabla-meses={id}
                  className={`py-2 rounded-lg text-aux font-semibold ${vista === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>
            {txt}
          </button>
        ))}
      </div>
      {vista === 'mes'
        ? <PorMes tabla={tabla} label={label} subirEsBueno={subirEsBueno} fmt={fmt} />
        : <PorRenglon tabla={tabla} label={label} subirEsBueno={subirEsBueno} fmt={fmt} />}
      <div className="rounded-xl bg-gray-50 px-3 py-2 text-nota text-gray-600 leading-relaxed space-y-0.5">
        <p>
          Cada mes contra el anterior. <span className={t.sube}>↑ subió</span> y <span className={t.baja}>↓ bajó</span> cuentan
          solo los cambios de verdad (no un 2%); <span className={t.nueva}>✨ nueva</span> es lo que el mes anterior no tuvo.
        </p>
        {tabla.alDia && (
          <p data-tabla-al-dia>
            📅 {mayus(mesLabelKey(tabla.meses[tabla.meses.length - 1].mes))} va por el día {tabla.alDia}: se compara
            con el anterior del 1 al {tabla.alDia}. Los meses que ya cerraron van enteros.
          </p>
        )}
        {vista === 'mes' && <p>Tocá un mes para ver cuáles fueron.</p>}
      </div>
    </div>
  )
}

export default function ModalTablaMeses({ datos, label, subirEsBueno = false, onClose }) {
  // ⚠️ En un portal y por encima de todo, como ModalSerie: la cabecera también
  // vive adentro de otros modales (z-60/z-70) y el toque no tiene que llegar
  // al renglón de atrás.
  return createPortal(
    <div className="relative z-[90]" data-modal-tabla-meses onClick={(e) => e.stopPropagation()}>
      <ModalBase titulo="📋 Mes a mes" sub="Qué subió, qué bajó y qué apareció en cada mes" color="from-brand-500 to-brand-700"
                 onClose={onClose} ancho="sm:max-w-2xl" grande>
        <TablaDeMeses datos={datos} label={label} subirEsBueno={subirEsBueno} />
        <button type="button" onClick={onClose} className="btn-secondary w-full py-2 mt-3">Cerrar</button>
      </ModalBase>
    </div>,
    document.body)
}
