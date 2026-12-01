// src/components/Analisis/tarjetas/ModalBloqueResumen.jsx
//
// ─── v2.706.0: QUÉ HAY ADENTRO DE UN COLOR DEL RESUMEN ───
//
// "Cuando apriete cuotas nuevas, arrastradas o pago FLEX, que me abra un modal
// con el resumen de cada uno: tengo 20 cuotas en uno, 3 en otro… para ver
// rápido qué es lo que me está cobrando."
//
// ⚠️ ACÁ NO SE CALCULA NADA NUEVO. Entran las cuotas del bloque —las elige
// `bloqueDeCuota`, la misma regla con la que `desgloseResumen` armó el renglón
// que se tocó— y se reparten con las funciones de siempre: `planesDelResumen`
// (la lista de "Cómo se compone"), `repartoDeCuotas` (las lentes) y
// `siguenDespuesDelResumen` (el tile de "Planes que siguen"). Si esta ventana
// tuviera su propia cuenta, su total podría no ser el del renglón.
import { useState } from 'react'
import ModalBase from '../../UI/ModalBase'
import { formatMonto } from '../../../utils/dinero'
import { mesLabelKey } from '../../../utils/fechasMes'
import {
  planesDelResumen, repartoDeCuotas, nombreEfectivo, grupoDeCuota,
  ESTILOS_PLAN, colorDeGrupo,
} from '../../../utils/tarjetas'
import { siguenDespuesDelResumen } from '../../../utils/estadisticasTarjetas'
import { codigoCuota } from './ListaResumen'
import { unidadDeCajon } from './TilesPorTipoDePlan'

// Una compra en 1 pago no es una cuota: el renglón dice qué cuenta.
const unidadDePlan = (grupo, n) => unidadDeCajon(
  grupo === 1 ? 'unPago' : grupo === 'flex' ? 'flex' : grupo === 'cargo' ? 'cargos' : 'planes', n)

function Titulo({ children }) {
  return <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">{children}</p>
}

/**
 * @param bloque      la entrada de `BLOQUES_RESUMEN` que se tocó
 * @param cuotas      las cuotas de ESE bloque, con `_t` (su tarjeta)
 * @param totalResumen  el bruto del resumen, para el porcentaje
 * @param serieDe     (pred) → [{ mes, total }] del bloque en los últimos meses,
 *                    solo con las cuotas que pasan `pred` (v2.707.0)
 * @param nombreCat   cómo se llama una categoría
 * @param coloresPlan los colores de plan del hogar
 * @param deQue       "de NARANJA COMUN" si se abrió desde una tarjeta
 */
export default function ModalBloqueResumen({
  bloque, cuotas = [], totalResumen = 0, serieDe = () => [], mes, moneda = 'ARS',
  fmt = formatMonto, nombreCat = (v) => v || 'Sin categoría', coloresPlan, deQue = '', onClose,
}) {
  // ─── v2.707.0: LOS TRES EJES FILTRAN ───
  // "Que toque Comida con gusto y me aparezcan las cuotas que tengo ahí."
  // Plan, tarjeta y categoría se tocan y se apilan. Cada sección se arma con
  // los OTROS filtros puestos, no con el suyo: así, elegida una categoría, se
  // siguen viendo las demás para cambiar de una a otra con un toque.
  const CLAVE = {
    plan:      (q) => String(grupoDeCuota(q.comp, q.n)),
    tarjeta:   (q) => `${q._t?.icono || '💳'} ${q._t?.nombre || 'Tarjeta'}`,
    categoria: (q) => nombreCat(q.comp?.categoria),
  }
  const [filtro, setFiltro] = useState({ plan: null, tarjeta: null, categoria: null })
  const hayFiltro = Object.values(filtro).some(Boolean)
  const pasa = (q, excepto) => Object.entries(filtro)
    .every(([eje, v]) => eje === excepto || v === null || CLAVE[eje](q) === v)
  const alternar = (eje, v) => setFiltro(f => ({ ...f, [eje]: f[eje] === v ? null : v }))
  const suma = (lista) => Math.round(lista.reduce((s, q) => s + (Number(q.montoCuota) || 0), 0) * 100) / 100

  const total = suma(cuotas)
  const vista = hayFiltro ? cuotas.filter(q => pasa(q)) : cuotas
  const totalVista = suma(vista)
  const pct = totalResumen > 0 ? Math.round((totalVista / totalResumen) * 100) : null
  const sinEje = (eje) => cuotas.filter(q => pasa(q, eje))
  const planesBase = sinEje('plan')
  const planes = planesDelResumen(planesBase)
  const porTarjeta = repartoDeCuotas(sinEje('tarjeta'), CLAVE.tarjeta)
  const porCategoria = repartoDeCuotas(sinEje('categoria'), CLAVE.categoria)
  const siguen = siguenDespuesDelResumen(vista)
  const terminan = vista.filter(q => q.k === q.n && q.n > 1).length
  // La serie se pide con los mismos filtros: comparar una categoría de este mes
  // contra el bloque entero del anterior no diría nada.
  const serie = serieDe(hayFiltro ? (q) => pasa(q) : () => true)
  const pico = Math.max(...serie.map(m => m.total), 0)
  const previo = serie.length > 1 ? serie[serie.length - 2] : null

  // Un renglón que se toca: elegido resaltado, los del mismo eje atenuados.
  const fila = (eje, valor, children) => {
    const sel = filtro[eje] === valor
    return (
      <button key={valor} type="button" onClick={() => alternar(eje, valor)} aria-pressed={sel}
              title={sel ? 'Quitar este filtro' : 'Ver solo esto'}
              className={`w-full flex items-center gap-2 py-2 -my-0.5 px-1.5 -mx-1.5 rounded-lg text-left transition-all
                          ${sel ? 'bg-brand-50 ring-1 ring-brand-300' : 'hover:bg-gray-50'}
                          ${filtro[eje] && !sel ? 'opacity-50' : ''}`}>
        {children}
        <span className="text-gray-400 flex-shrink-0 w-3 text-center">{sel ? '✕' : '›'}</span>
      </button>
    )
  }
  const reparto = (eje, filas) => {
    const base = filas.reduce((s, r) => s + r.total, 0)
    return filas.map(r => (
      fila(eje, r.clave, <>
        <span className="text-aux text-gray-700 flex-1 min-w-0 truncate">
          {r.clave}<span className="text-gray-500"> · {r.cant}</span>
        </span>
        <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">{fmt(r.total, moneda)}</span>
        <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
          {base > 0 ? Math.round((r.total / base) * 100) : 0}%
        </span>
      </>)
    ))
  }
  const nombreDelFiltro = (eje, v) => eje === 'plan'
    ? (planesDelResumen(cuotas).find(pl => String(pl.grupo) === v)?.nombre || v) : v

  return (
    <ModalBase titulo={`${bloque.icono} ${bloque.label}`} onClose={onClose}
               color="from-gray-800 to-gray-900"
               sub={`${mesLabelKey(mes)}${deQue ? ` · ${deQue}` : ''}`}>

      {/* ─── EL NÚMERO, Y QUÉ ES ─── */}
      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${bloque.barra}`} />
          <p className="text-2xl font-bold text-gray-900">{fmt(totalVista, moneda)}</p>
        </div>
        {/* Con filtro, el número es la parte, y se dice de qué */}
        {hayFiltro && (
          <p className="text-aux text-gray-600">de {fmt(total, moneda)} de {bloque.label}</p>
        )}
        <p className="text-aux text-gray-600 mt-0.5">
          {vista.length} {vista.length === 1 ? 'movimiento' : 'movimientos'} en este resumen
          {pct !== null && <> · {pct}% del resumen</>}
        </p>
        <p className="text-nota text-gray-500 mt-1 leading-relaxed">{bloque.ayuda}.</p>
        {previo && (
          <p className="text-nota text-gray-600 mt-1">
            {mesLabelKey(previo.mes)}: {fmt(previo.total, moneda)}
            {/* ⚠️ Un porcentaje sobre cero no existe: si antes no había, apareció. */}
            {previo.total > 0
              ? ` · ${totalVista >= previo.total ? '↑ +' : '↓ '}${Math.round(((totalVista - previo.total) / previo.total) * 100)}%`
              : totalVista > 0 ? ' · nuevo este mes' : ''}
          </p>
        )}
      </div>

      {/* ─── LO QUE SE ESTÁ MIRANDO, y cómo salir ─── */}
      {hayFiltro ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(filtro).filter(([, v]) => v).map(([eje, v]) => (
            <button key={eje} type="button" onClick={() => alternar(eje, v)}
                    className="text-aux font-semibold px-2.5 py-2 rounded-full bg-brand-100 text-brand-800">
              {nombreDelFiltro(eje, v)} ✕
            </button>
          ))}
          <button type="button" onClick={() => setFiltro({ plan: null, tarjeta: null, categoria: null })}
                  className="text-aux text-brand-600 font-medium py-2 px-1">
            Ver todo
          </button>
        </div>
      ) : (
        <p className="text-nota text-gray-500">Tocá un plan, una tarjeta o una categoría para ver solo eso.</p>
      )}

      {/* ─── POR PLAN: "20 en 1 pago, 3 en 3 cuotas" ─── */}
      {planes.length > 0 && (
        <div className="space-y-1">
          <Titulo>Por plan</Titulo>
          {planes.map(pl => {
            const est = ESTILOS_PLAN[colorDeGrupo(pl.grupo, coloresPlan)] || ESTILOS_PLAN.slate
            const base = suma(planesBase)
            return (
              fila('plan', String(pl.grupo), <>
                <span className={`text-nota font-semibold px-2 py-1 rounded-full whitespace-nowrap ${est.chip}`}>
                  {pl.nombre}
                </span>
                <span className="text-aux text-gray-600 flex-1 min-w-0 truncate">{unidadDePlan(pl.grupo, pl.cant)}</span>
                <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">{fmt(pl.total, moneda)}</span>
                <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
                  {base > 0 ? Math.round((pl.total / base) * 100) : 0}%
                </span>
              </>)
            )
          })}
        </div>
      )}

      {/* ─── LO QUE VIENE DESPUÉS ─── saldo futuro ≠ lo de este mes */}
      {(siguen.planes > 0 || terminan > 0) && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 space-y-0.5">
          <Titulo>Después de este resumen</Titulo>
          {siguen.planes > 0 && (
            <p className="text-aux text-gray-700">
              Saldo futuro: <strong>{fmt(siguen.monto, moneda)}</strong> en {siguen.cuotas}{' '}
              {siguen.cuotas === 1 ? 'cuota futura' : 'cuotas futuras'} de {siguen.planes}{' '}
              {siguen.planes === 1 ? 'plan activo' : 'planes activos'}
            </p>
          )}
          {terminan > 0 && (
            <p className="text-aux text-gray-700">
              {terminan} {terminan === 1 ? 'plan paga su última cuota' : 'planes pagan su última cuota'} acá
            </p>
          )}
        </div>
      )}

      {(porTarjeta.length > 1 || filtro.tarjeta) && (
        <div className="space-y-1"><Titulo>Por tarjeta</Titulo>{reparto('tarjeta', porTarjeta)}</div>
      )}
      {porCategoria.length > 0 && (
        <div className="space-y-1"><Titulo>Por categoría</Titulo>{reparto('categoria', porCategoria)}</div>
      )}

      {/* ─── MES A MES ─── */}
      {serie.length > 1 && (
        <div className="space-y-1 pt-2 border-t border-gray-100">
          <Titulo>Mes a mes</Titulo>
          {serie.map(m => (
            <div key={m.mes} className="flex items-center gap-2">
              <span className={`text-aux w-24 shrink-0 truncate ${m.mes === mes ? 'font-semibold text-gray-800' : 'text-gray-600'}`}>
                {mesLabelKey(m.mes)}
              </span>
              <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                <span className={`block h-full rounded-full ${m.mes === mes ? bloque.barra : 'bg-gray-300'}`}
                      style={{ width: `${pico > 0 ? (m.total / pico) * 100 : 0}%` }} />
              </span>
              <span className="text-aux text-gray-700 whitespace-nowrap tabular-nums">{fmt(m.total, moneda)}</span>
            </div>
          ))}
        </div>
      )}

      {/* ─── UNO POR UNO ─── */}
      <div className="space-y-1 pt-2 border-t border-gray-100">
        <Titulo>Qué te cobran, uno por uno</Titulo>
        <div className="rounded-lg border border-gray-200 divide-y divide-gray-100">
          {[...vista].sort((a, b) => b.montoCuota - a.montoCuota).map(q => (
            <div key={`${q._t?.id}-${q.comp.id}-${q.k}`} data-cuota className="flex items-center gap-2 px-2.5 py-2">
              <span className="text-aux text-gray-800 flex-1 min-w-0 truncate">
                {nombreEfectivo(q.comp)}
                <span className="text-nota text-gray-500">
                  {' · '}{q.n > 1 ? codigoCuota(q.k, q.n) : '1 pago'}
                  {q.n > 1 && q.k === q.n ? ' (la última)' : ''}
                </span>
                <span className="block text-nota text-gray-500 truncate">
                  {q._t?.icono || '💳'} {q._t?.nombre}
                  {q.comp?.fecha ? ` · compra del ${q.comp.fecha.split('-').reverse().join('/')}` : ''}
                </span>
              </span>
              <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">
                {fmt(q.montoCuota, q._t?.moneda || moneda)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <button onClick={onClose} className="btn-secondary w-full justify-center">Volver al resumen</button>
    </ModalBase>
  )
}
