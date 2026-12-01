// src/components/UI/ComparacionIngreso.jsx
//
// v3.31.0: 💼 el cuadrito de "¿subió o no subió?" al cargar un ingreso.
// v3.32.0: la fuente es quién + CONCEPTO ("80 %" y "20 %" del mismo
// empleador son dos cosas): primero se elige el concepto (ConceptosDeLaFuente)
// y recién ahí se compara. Muestra, NO calcula: todo sale de
// utils/comparacionIngreso.js.
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import ModalBase from './ModalBase'
import { Chip, Serie } from '../History/ComparacionCategorias'
import { comparacionDelIngreso, conceptosDeLaFuente, conceptoNucleo } from '../../utils/comparacionIngreso'
import { mesCortoKey } from '../../utils/fechasMes'
import { fechaCorta, fechaAR } from '../../utils/fechas'
import { formatMonto } from '../../utils/dinero'
import { plano } from '../../utils/textoPlano'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'

const useMoney = (moneda) => {
  const { oculto } = useOcultarSaldos()
  return (v) => { const t = formatMonto(v, moneda); return oculto ? enmascarar(t) : t }
}

/** 📝 Lo que te mandó antes esa persona, por concepto: un toque y queda escrito. */
export function ConceptosDeLaFuente({ comprobantes, quien, concepto, onElegir, excluirId = null, moneda = 'ARS' }) {
  const money = useMoney(moneda)
  const [verTodos, setVerTodos] = useState(false)
  const lista = useMemo(() => conceptosDeLaFuente({ comprobantes, quien, excluirId }),
    [comprobantes, quien, excluirId])
  if (!lista.length) return null
  const actual = plano(conceptoNucleo(concepto)).replace(/\s+/g, '')
  return (
    <div data-conceptos-fuente>
      <p className="text-aux text-gray-600 mb-1">Lo que te mandó antes — tocá cuál es:</p>
      <div className="flex flex-wrap gap-1.5">
        {lista.slice(0, 6).map(x => {
          const elegido = plano(conceptoNucleo(x.concepto)).replace(/\s+/g, '') === actual
          return (
            <button key={x.concepto} type="button" onClick={() => onElegir(x.concepto)}
                    data-concepto-fuente={x.concepto}
                    className={`px-3 py-2 rounded-xl text-left border transition-colors ${elegido
                      ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-800 hover:border-brand-300'}`}>
              <span className="block text-aux font-semibold break-words">{x.concepto}</span>
              <span className={`block text-nota tabular-nums ${elegido ? 'text-white/80' : 'text-gray-500'}`}>
                {fechaCorta(x.ultimo.fecha)} · {money(x.ultimo.monto)}
              </span>
            </button>
          )
        })}
      </div>
      {/* v3.36.0: 📋 todos los conceptos de esa fuente, con cuántas veces y cuánto */}
      <button type="button" onClick={() => setVerTodos(true)} data-ver-conceptos
              className="text-aux text-brand-600 hover:text-brand-700 font-medium py-2">
        📋 Ver {lista.length > 6 ? `los ${lista.length}` : 'todos los'} conceptos de {String(quien).trim()}
      </button>
      {verTodos && <ModalConceptos lista={lista} quien={String(quien).trim()} money={money}
                                   onElegir={(t) => { onElegir(t); setVerTodos(false) }}
                                   onClose={() => setVerTodos(false)} />}
    </div>
  )
}

/** 📋 La lista entera: un renglón por concepto. Tocar uno lo elige. */
function ModalConceptos({ lista, quien, money, onElegir, onClose }) {
  const total = lista.reduce((a, x) => a + x.total, 0)
  // en un portal y por encima: también se abre desde adentro de otros modales
  return createPortal(
    <div className="relative z-[90]" data-modal-conceptos onClick={(e) => e.stopPropagation()}>
      <ModalBase titulo={`📋 Conceptos de ${quien}`} sub={`${lista.length} conceptos · ${money(total)} en total`}
                 color="from-brand-500 to-brand-700" onClose={onClose}>
        <div className="divide-y divide-gray-100">
          {lista.map(x => (
            <button key={x.concepto} type="button" onClick={() => onElegir(x.concepto)} data-concepto-lista={x.concepto}
                    className="w-full text-left py-2 flex items-start justify-between gap-3 hover:bg-gray-50 rounded">
              <span className="min-w-0">
                <span className="block text-cuerpo font-semibold text-gray-900 break-words">{x.concepto}</span>
                <span className="block text-nota text-gray-500">
                  {x.veces} {x.veces === 1 ? 'vez' : 'veces'} · {x.desde === x.ultimo.fecha ? fechaAR(x.desde) : `${fechaAR(x.desde)} → ${fechaAR(x.ultimo.fecha)}`}
                  {' · '}último {money(x.ultimo.monto)}
                </span>
              </span>
              <span className="text-aux font-semibold tabular-nums text-gray-800 whitespace-nowrap">{money(x.total)}</span>
            </button>
          ))}
        </div>
        <p className="text-nota text-gray-500 mt-2">Tocá uno para usarlo en este ingreso.</p>
        <button type="button" onClick={onClose} className="btn-secondary w-full justify-center mt-2">Cerrar</button>
      </ModalBase>
    </div>,
    document.body)
}

export default function ComparacionIngreso({ comprobantes, quien, monto, fecha, concepto = '', excluirId = null,
                                            indices = null, moneda = 'ARS' }) {
  const money = useMoney(moneda)
  const c = useMemo(() => comparacionDelIngreso({ comprobantes, quien, monto: Number(monto) || 0, fecha, concepto, excluirId, indices }),
    [comprobantes, quien, monto, fecha, concepto, excluirId, indices])
  if (!c || moneda !== 'ARS' || !(Number(monto) > 0)) return null
  const caja = 'rounded-lg bg-white/70 border border-brand-100 px-3 py-2 text-nota text-gray-600'
  if (c.pideConcepto) {
    return (
      <div className={caja} data-comparacion-ingreso="falta-concepto">
        💼 <strong>{c.quien}</strong> te manda cosas distintas ({c.conceptos.slice(0, 3).map(x => x.concepto).join(', ')}):
        elegí el concepto y te digo si subió.
      </div>
    )
  }
  const quienYQue = `${c.quien}${c.concepto ? ` · ${c.concepto}` : ''}`
  if (!c.base) {
    return (
      <div className={caja} data-comparacion-ingreso="nuevo">
        💼 {c.veces
          ? <>De <strong>{quienYQue}</strong> no entró nada en el último año antes de {mesCortoKey(c.mes)}: no hay con qué comparar.</>
          : c.concepto
            ? <>Con el concepto <strong>{c.concepto}</strong> es la primera vez: no hay con qué comparar.</>
            : <>Es el primer ingreso de <strong>{c.quien}</strong> que registrás: desde el mes que viene te digo si subió.</>}
      </div>
    )
  }
  const rotuloBase = c.repetido ? `el del ${fechaCorta(c.repetido.fecha)}`
    : mesCortoKey(c.base.mes, { anio: c.base.mes.slice(0, 4) !== c.mes.slice(0, 4) })
  const v = c.variacion
  const veredicto = !v.relevante ? '➡️ Igual que la última vez' : v.delta > 0 ? '📈 Subió' : '📉 Bajó'
  return (
    <div className="rounded-lg bg-white/70 border border-brand-100 px-3 py-2 space-y-1" data-comparacion-ingreso={v.relevante ? (v.delta > 0 ? 'subio' : 'bajo') : 'igual'}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 text-nota text-gray-600 leading-snug">
          <p className="font-semibold text-gray-800 break-words">💼 {veredicto} · {quienYQue}</p>
          {c.repetido && (
            <p className="rounded bg-amber-50 border border-amber-200 px-2 py-1 text-amber-900" data-ingreso-repetido>
              ⚠️ Ya entró un <strong>{c.concepto}</strong> en {mesCortoKey(c.mes)} ({fechaCorta(c.repetido.fecha)}).
              Si este es el adelanto del mes que viene, imputalo a ese mes en <strong>Cuándo</strong>.
              Mientras, lo comparo contra ese pago.
            </p>
          )}
          <p>
            <span className="text-gray-800">{mesCortoKey(c.mes)}: con este <strong className="tabular-nums">{money(c.conEste)}</strong></span>
            {c.actual > 0 && !c.repetido && <span> · ya habían entrado <span className="tabular-nums">{money(c.actual)}</span></span>}
          </p>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span>{rotuloBase}: <span className="tabular-nums">{money(c.base.total)}</span></span>
            <Chip v={v} contra={`vs ${rotuloBase}`} subirEsBueno compacto />
          </p>
          {c.real && (
            <p data-ingreso-real>
              Descontando la inflación ({c.real.inflacion.toLocaleString('es-AR')}%{c.real.faltan.length ? `, falta el IPC de ${c.real.faltan.map(m => mesCortoKey(m)).join(', ')}` : ''}):{' '}
              <strong className={c.real.pct >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                {c.real.pct > 0 ? '+' : ''}{c.real.pct.toLocaleString('es-AR')}% real
              </strong>
              {c.real.pct < 0 && v.delta > 0 ? ' — subió menos que los precios' : ''}
            </p>
          )}
          {c.ultimo && <p className="text-gray-500">Último: {fechaCorta(c.ultimo.fecha)} · <span className="tabular-nums">{money(c.ultimo.monto)}</span></p>}
        </div>
        <Serie porMes={c.porMes} maximo={c.maximo} titulo={`Ingresos de ${quienYQue}`} />
      </div>
    </div>
  )
}
