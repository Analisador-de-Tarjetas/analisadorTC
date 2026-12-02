// src/components/Analisis/tarjetas/ResumenEjecutivoTarjeta.jsx
//
// v3.25.0: 🧠 EL RESUMEN EJECUTIVO DE UNA TARJETA (o de todas), en un modal.
// La misma lectura del resumen ejecutivo del hogar —dos niveles, capítulos,
// reglas a la vista, plan de acción, verificación— pero con el período que usa
// el banco: el RESUMEN de cada tarjeta, de su cierre anterior a su cierre.
//
// `VistaEjecutivaTarjeta` solo dibuja (`lecturaDeTarjetas`, utils/informes/
// ejecutivoTarjeta.js). El modal arma la lectura y navega entre resúmenes.
import { useMemo, useState, useEffect } from 'react'
import { formatMonto } from '../../../utils/dinero'
import { fechaAR } from '../../../utils/fechas'
import { lecturaDeTarjetas, ESTADOS_RESUMEN, SIN_PAGOS } from '../../../utils/informes/ejecutivoTarjeta'
import { serieIngresosGastos } from '../../../utils/informes/ejecutivo'
import { claseDeGasto } from '../../../utils/informes/indicadores'
import { TIPOS_COSTO_FINANCIERO } from '../../../utils/informes/tarjetasInforme'
import { sumarMeses, hoyMes } from '../../../utils/tarjetas'
import { mesLabelKey } from '../../../utils/fechasMes'
import { hoyISO } from '../../../utils/fechas'
import { useCategorias } from '../../../context/CategoriasContext'
import { useCuentas } from '../../../context/CuentasContext'
import { useRecordado } from '../../../hooks/useRecordado'
import BotonPDF from '../../UI/BotonPDF' // v3.28.0
import { resumenTarjetaPDF } from '../../../utils/pdf/informes/tarjetaEjecutivo'
import {
  TONO_PUNTO, TONO_CAJA, RAYADO, corto, fechaCorta, Titulo, Variacion, Cambio, Recomendacion, Capitulo,
  ReglasSemaforo, ListaVerificacion, ListaPlan,
} from '../../Informes/piezasEjecutivas'

const BLOQUES = [
  { id: 'nuevas', label: 'Consumo nuevo', color: 'bg-emerald-500' },
  { id: 'arrastradas', label: 'Cuotas de antes', color: 'bg-blue-500' },
  { id: 'flex', label: 'FLEX / refinanciación', color: 'bg-fuchsia-500' },
  { id: 'cargos', label: 'Intereses y cargos', color: 'bg-rose-500' },
]

function GraficoResumenes({ serie, money }) {
  const [elegido, setElegido] = useState(null)
  if (!serie.length) return <p className="text-aux text-gray-500">No hay resúmenes con consumos.</p>
  const max = Math.max(1, ...serie.map(m => m.total))
  const sel = serie.find(m => m.mes === elegido) || serie.find(m => m.esActual) || serie[serie.length - 1]
  return (
    <div data-grafico="resumenes">
      <div className="flex items-end gap-1 h-36 border-b border-gray-200">
        {serie.map(m => (
          <button key={m.mes} type="button" onClick={() => setElegido(m.mes)} data-mes-serie={m.mes} data-futuro={m.futuro ? 'si' : undefined}
                  aria-pressed={sel.mes === m.mes} aria-label={`${m.label}: ${money(m.total)}`}
                  className={`flex-1 h-full flex flex-col justify-end rounded-t-md ${sel.mes === m.mes ? 'bg-brand-50' : ''} ${m.futuro ? 'border-x border-t border-dashed border-gray-300' : ''}`}>
            <span className="mx-auto w-3/4 max-w-[26px] flex flex-col-reverse rounded-t overflow-hidden" style={{ height: `${Math.max(2, Math.round((m.total / max) * 100))}%` }}>
              {BLOQUES.map(b => m[b.id] > 0
                ? <span key={b.id} className={b.color} style={{ height: `${(m[b.id] / m.total) * 100}%`, ...(m.futuro ? RAYADO : {}) }} /> : null)}
            </span>
          </button>
        ))}
      </div>
      <div className="flex gap-1 mt-1">
        {serie.map(m => (
          <div key={m.mes} className="flex-1 text-center min-w-0">
            <p className={`text-nota font-semibold ${m.esActual ? 'text-brand-700' : 'text-gray-700'}`}>{m.corto}</p>
            <p className="text-nota text-gray-500 tabular-nums truncate">{corto(m.total)}</p>
          </div>
        ))}
      </div>
      <div className="mt-2 rounded-xl bg-gray-50 px-3 py-2" data-detalle-mes={sel.mes}>
        <p className="text-aux font-semibold text-gray-800">Resumen de {sel.label}{sel.futuro ? ' (lo ya cargado: puede crecer)' : ''}: {money(sel.total)}</p>
        <p className="text-nota text-gray-600 tabular-nums">
          {BLOQUES.filter(b => sel[b.id] > 0).map(b => `${b.label} ${money(sel[b.id])}`).join(' · ') || 'Sin consumos'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-2 text-nota text-gray-600">
        {BLOQUES.map(b => <span key={b.id} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-sm ${b.color}`} /> {b.label}</span>)}
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-gray-400" style={RAYADO} /> Resumen que viene</span>
      </div>
      <p className="text-nota text-gray-500 mt-1">Tocá una barra para ver el detalle. Los totales son antes de los créditos del resumen.</p>
    </div>
  )
}

/** Solo dibuja la lectura. */
export function VistaEjecutivaTarjeta({ l, todoAbierto = false, onMes = null, onLimite = null }) {
  const [guardados, setAbiertos] = useRecordado('gf_ejecutivo_tarjeta_capitulos', {})
  if (!l) return null
  const abiertos = todoAbierto ? new Proxy({}, { get: () => true }) : (guardados || {})
  const alternar = (id) => setAbiertos({ ...(guardados || {}), [id]: !(guardados || {})[id] })
  const abrirY = (id) => {
    setAbiertos({ ...(guardados || {}), [id]: true })
    setTimeout(() => document.querySelector(`[data-capitulo="${id}"]`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0)
  }
  const money = (v) => formatMonto(v, l.moneda || 'ARS')
  const r = l.resumen
  const s = l.situacion
  const imp = l.cambios.importantes || { suben: [], bajan: [] }
  const etiquetaCosto = (id) => TIPOS_COSTO_FINANCIERO.find(t => t.id === id) || { label: id, ayuda: '' }

  return (
    <div className="space-y-3" data-vista-ejecutiva-tarjeta>
      {/* ══════════ NIVEL 1 ══════════ */}
      <div className="rounded-2xl p-4 text-white shadow-sm" style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #0f172a 140%)' }}>
        <p className="text-aux text-white/90">🧠 Resumen ejecutivo · 💳 {l.titulo}</p>
        <div className="flex items-center justify-between gap-2 mt-0.5">
          {onMes && <button type="button" onClick={() => onMes(-1)} data-resumen-anterior className="px-3 py-2 rounded-lg bg-white/15 text-aux font-semibold" aria-label="Resumen anterior">‹</button>}
          <p className="text-2xl font-bold leading-tight text-center flex-1" data-periodo-tarjeta={l.mes}>Resumen de {l.mesLabel}</p>
          {onMes && <button type="button" onClick={() => onMes(1)} data-resumen-siguiente className="px-3 py-2 rounded-lg bg-white/15 text-aux font-semibold" aria-label="Resumen siguiente">›</button>}
        </div>
        <p className="text-nota text-white/90 text-center mt-0.5">
          {l.varias ? 'Cada tarjeta con su propio cierre'
            : `Compras después del cierre del ${r.cierreAnterior ? fechaAR(r.cierreAnterior).slice(0, 5) : '—'} hasta el cierre del ${r.cierre ? fechaAR(r.cierre).slice(0, 5) : '—'}`}
          {r.vence && <> · vence el {fechaAR(r.vence).slice(0, 5)}</>}
        </p>
        <div className="flex flex-wrap justify-center gap-1.5 mt-2">
          <span className="px-2.5 py-2 rounded-full bg-white text-aux font-semibold text-gray-900" data-estado-resumen={r.estado}>{r.estadoLabel}</span>
          <button type="button" onClick={() => abrirY('semaforo')} data-situacion-tarjeta={s.color}
                  className="px-2.5 py-2 rounded-full bg-white text-aux font-semibold text-gray-900">Situación: {s.icono} {s.label}</button>
        </div>
      </div>

      <section className="card p-3" data-diagnostico>
        <Titulo icono="📝">En pocas palabras</Titulo>
        <ul className="space-y-1.5">
          {l.diagnostico.map(d => (
            <li key={d.id} className="flex gap-2 text-cuerpo text-gray-800 leading-snug" data-diag={d.id}>
              <span className={`mt-2 w-2 h-2 rounded-full flex-shrink-0 ${TONO_PUNTO[d.tono] || TONO_PUNTO.gray}`} />
              <span>{d.texto}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-3" data-kpis-tarjeta>
        <Titulo icono="💳" pregunta="El resumen y la deuda">Los números</Titulo>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="rounded-xl bg-gray-50 p-2.5" data-kpi="total">
            <p className="text-nota text-gray-600">Total del resumen</p>
            <p className="text-xl font-bold tabular-nums text-gray-900">{money(r.total)}</p>
            <Variacion cmp={r.cmp} money={money} alReves />
          </div>
          {/* Analisador: sin pagos registrados no hay "Pagado / Falta pagar": cuándo vence y el mínimo */}
          {SIN_PAGOS ? (<>
            <div className="rounded-xl bg-gray-50 p-2.5" data-kpi="vence">
              <p className="text-nota text-gray-600">{r.diasParaVencer != null && r.diasParaVencer < 0 ? 'Venció' : 'Vence'}</p>
              <p className="text-xl font-bold tabular-nums text-gray-900">{r.vence ? fechaCorta(r.vence) : '—'}</p>
              {r.diasParaVencer != null && r.diasParaVencer >= 0 && <span className="text-nota text-gray-500">en {r.diasParaVencer} días</span>}
            </div>
            <div className="rounded-xl bg-gray-50 p-2.5" data-kpi="minimo">
              <p className="text-nota text-gray-600">Pago mínimo</p>
              <p className="text-xl font-bold tabular-nums text-gray-900">{r.minimo > 0 ? money(r.minimo) : '—'}</p>
              {!(r.minimo > 0) && <span className="text-nota text-gray-500">se carga al importar el resumen</span>}
            </div>
          </>) : (<>
          <div className="rounded-xl bg-gray-50 p-2.5" data-kpi="pagado">
            <p className="text-nota text-gray-600">Pagado</p>
            <p className="text-xl font-bold tabular-nums text-emerald-700">{money(r.pagado)}</p>
            {r.minimo > 0 && <span className="text-nota text-gray-500">mínimo {money(r.minimo)}</span>}
          </div>
          <div className="rounded-xl bg-gray-50 p-2.5" data-kpi="falta">
            <p className="text-nota text-gray-600">Falta pagar</p>
            <p className={`text-xl font-bold tabular-nums ${r.falta > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{money(r.falta)}</p>
            {r.vence && r.falta > 0 && <span className="text-nota text-gray-500">vence {fechaCorta(r.vence)}{r.diasParaVencer != null && r.diasParaVencer >= 0 ? ` (en ${r.diasParaVencer} días)` : ''}</span>}
          </div>
          </>)}
        </div>
        {l.pctIngreso != null && (
          <p className="text-nota text-gray-600 mt-2" data-pct-ingreso>
            📏 Este resumen equivale al <strong>{String(l.pctIngreso).replace('.', ',')}%</strong> de un mes de ingresos ({money(l.ingresoMensual)}, promedio de los últimos meses completos).
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 mt-2">
          <button type="button" onClick={() => abrirY('cuotas')} className="rounded-xl bg-gray-50 p-2.5 text-left min-w-0" data-kpi="deuda">
            <span className="block text-nota text-gray-600">🔴 Deuda (con cuotas futuras)</span>
            <span className="block text-cuerpo font-bold tabular-nums truncate text-rose-700">{money(l.deuda.total)}</span>
            <span className="block text-nota text-brand-700">¿Cuándo baja? →</span>
          </button>
          <button type="button" onClick={() => abrirY('limite')} className="rounded-xl bg-gray-50 p-2.5 text-left min-w-0" data-kpi="disponible">
            <span className="block text-nota text-gray-600">🟢 Disponible del límite</span>
            <span className="block text-cuerpo font-bold tabular-nums truncate text-gray-900">{l.disponible != null ? money(l.disponible) : 'sin límite cargado'}</span>
            {l.utilizacion != null && <span className="block text-nota text-gray-500">usa el {l.utilizacion}%</span>}
          </button>
        </div>
      </section>

      <section className="card p-3">
        <Titulo icono="📊" pregunta="Los anteriores y los que ya vienen cargados">Resumen por resumen</Titulo>
        <GraficoResumenes serie={l.serie} money={money} />
      </section>

      <section className="card p-3" data-cambios-importantes>
        <Titulo icono="↕️" pregunta="Lo comprado en este ciclo contra el ciclo anterior">Los cambios importantes</Titulo>
        {!imp.suben.length && !imp.bajan.length
          ? <p className="text-aux text-gray-500">Ninguna categoría del consumo movió más del 2%.</p>
          : <>
              {imp.suben.length > 0 && <ul className="divide-y divide-gray-100">{imp.suben.map(c => <Cambio key={c.categoria} c={c} money={money} tipo="sube" />)}</ul>}
              {imp.bajan.length > 0 && <ul className="divide-y divide-gray-100">{imp.bajan.map(c => <Cambio key={c.categoria} c={c} money={money} tipo="baja" />)}</ul>}
            </>}
      </section>

      <section className="card p-3" data-decisiones>
        <Titulo icono="🎯" pregunta="Lo primero para resolver, con el dato que lo respalda">Decisiones prioritarias</Titulo>
        {l.recomendaciones.length
          ? <div className="space-y-2">{l.recomendaciones.slice(0, 3).map(x => <Recomendacion key={x.id} r={x} compacta />)}</div>
          : <p className="text-aux text-gray-600">Nada que corregir en esta tarjeta con los datos de este resumen.</p>}
        {l.plan.length > 0 && (
          <button type="button" onClick={() => abrirY('plan')} className="mt-2 w-full py-2 rounded-xl text-aux font-semibold bg-brand-50 text-brand-700">
            🗓️ Ver el plan de acción ({l.plan.length} {l.plan.length === 1 ? 'paso' : 'pasos'}, con importes y fechas) →
          </button>
        )}
      </section>

      {/* ══════════ NIVEL 2 ══════════ */}
      <p className="text-aux font-semibold text-gray-600 pt-1">📚 El análisis, por capítulos</p>

      {l.porTarjeta && (
        <Capitulo id="tarjetas" icono="💳" titulo="Tarjeta por tarjeta" abierto={!!abiertos.tarjetas} onAlternar={alternar}
                  resumen={`${l.porTarjeta.length} tarjetas · cada una con su cierre`}>
          <ul className="divide-y divide-gray-100">
            {l.porTarjeta.map(t => (
              <li key={t.id} className="py-2 flex items-baseline justify-between gap-2" data-tarjeta-fila={t.id}>
                <span className="min-w-0">
                  <span className="block text-aux font-semibold text-gray-800 break-words">{t.color?.icono} {t.nombre}</span>
                  <span className="block text-nota text-gray-500">{ESTADOS_RESUMEN[t.estado]?.label}{t.vence ? ` · vence ${fechaCorta(t.vence)}` : ''}{t.utilizacion != null ? ` · ${t.utilizacion}% del límite` : ''}</span>
                </span>
                <span className="text-right flex-shrink-0">
                  <span className="block text-aux font-bold tabular-nums">{money(t.total)}</span>
                  {t.falta > 0 && <span className="block text-nota text-rose-700 tabular-nums">falta {money(t.falta)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Capitulo>
      )}

      <Capitulo id="consumo" icono="🛒" titulo="En qué se usó" abierto={!!abiertos.consumo} onAlternar={alternar}
                resumen={`Consumo nuevo ${money(l.consumo.total)} · ${l.consumo.cantidad} compra(s)`}>
        <p className="text-aux text-gray-700">
          Comprado en el ciclo: <strong>{money(l.consumo.total)}</strong> — en 1 pago {money(l.consumo.unPago)} · en cuotas {money(l.consumo.enCuotas)} (la compra entera)
        </p>
        <div className="mt-1"><Variacion cmp={l.consumo.cmp} money={money} alReves /></div>
        <ul className="mt-2 divide-y divide-gray-100">
          {l.consumo.porCategoria.map(c => (
            <li key={c.categoria} className="py-1.5 flex items-baseline justify-between gap-2" data-consumo-categoria={c.categoria}>
              <span className="text-aux text-gray-800 truncate">{c.nombre}</span>
              <span className="text-aux tabular-nums flex-shrink-0">{money(c.total)} <span className="text-nota text-gray-500">· {c.pct}% · {c.cantidad}</span></span>
            </li>
          ))}
        </ul>
        {l.topCompras?.length > 0 && (
          <div className="mt-2" data-top-compras>
            <p className="text-aux font-semibold text-gray-700">Las compras más grandes del ciclo</p>
            <ul className="divide-y divide-gray-100">
              {l.topCompras.map(c => (
                <li key={c.id} className="py-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-aux text-gray-800 min-w-0 break-words">{c.nombre}<span className="text-nota text-gray-500"> · {fechaCorta(c.fecha)}{c.cuotas > 1 ? ` · ${c.cuotas} cuotas` : ' · 1 pago'}{c.tarjeta ? ` · ${c.tarjeta}` : ''}</span></span>
                  <span className="text-aux font-semibold tabular-nums flex-shrink-0">{money(c.monto)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(l.cambios.suben.length > 0 || l.cambios.bajan.length > 0) && (
          <>
            <p className="text-aux font-semibold text-gray-700 mt-2">Todo lo que cambió</p>
            <ul className="divide-y divide-gray-100">
              {l.cambios.suben.map(c => <Cambio key={`s${c.categoria}`} c={c} money={money} tipo="sube" />)}
              {l.cambios.bajan.map(c => <Cambio key={`b${c.categoria}`} c={c} money={money} tipo="baja" />)}
            </ul>
          </>
        )}
      </Capitulo>

      <Capitulo id="cuotas" icono="📆" titulo="Cuotas y cuándo se libera" abierto={!!abiertos.cuotas} onAlternar={alternar}
                resumen={`Próximo resumen ${money(l.proximo.total)}${l.libera[0] ? ` · en ${l.libera[0].label} baja ${money(l.libera[0].monto)}` : ''}`}>
        <p className="text-aux text-gray-700">
          Deuda total <strong>{money(l.deuda.total)}</strong>: {l.deuda.cuotas} cuota(s) futuras de {l.deuda.planes} plan(es) ({money(l.deuda.futuro)}) más lo que falta de este resumen.
        </p>
        <p className="text-aux text-gray-700 mt-1">
          El resumen de {l.proximo.label} ya tiene <strong>{money(l.proximo.total)}</strong> en cuotas; el ciclo abierto suma {money(l.proximo.cicloAbierto)} de compras nuevas.
        </p>
        {l.libera.length > 0 && (
          <ul className="mt-2 divide-y divide-gray-100" data-libera>
            {l.libera.map(x => (
              <li key={x.mes} className="py-1.5 flex items-baseline justify-between gap-2" data-libera-mes={x.mes}>
                <span className="text-aux text-gray-800">Desde {x.label}: terminan {x.planes} plan(es)</span>
                <span className="text-aux font-semibold text-emerald-700 tabular-nums flex-shrink-0">−{money(x.monto)}/mes</span>
              </li>
            ))}
          </ul>
        )}
        {l.finDeuda && (
          <p className={`mt-2 text-aux rounded-xl border px-3 py-2 ${TONO_CAJA.blue}`} data-fin-deuda={l.finDeuda.ultimoResumen}>
            📉 Si no se suman compras, la deuda termina con el resumen de <strong>{l.finDeuda.label}</strong>
            {l.finDeuda.meses > 0 ? ` (dentro de ${l.finDeuda.meses} resumen(es))` : ''}: desde {l.finDeuda.libreDesde} la tarjeta queda en cero.
          </p>
        )}
        <p className="text-nota text-gray-500 mt-1">Con lo cargado hoy: las compras nuevas en cuotas se suman a esto.</p>
      </Capitulo>

      {(l.flex?.activos > 0 || l.composicion.flex > 0) && (
        <Capitulo id="flex" icono="🍊" titulo="FLEX y refinanciación" abierto={!!abiertos.flex} onAlternar={alternar}
                  resumen={`${money(l.composicion.flex)} en este resumen · quedan ${money(l.flex.restante)}${l.flex.termina ? ` hasta ${mesLabelKey(l.flex.termina)}` : ''}`}>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-gray-50 p-2.5 min-w-0">
              <p className="text-nota text-gray-600">FLEX en este resumen</p>
              <p className="text-cuerpo font-bold tabular-nums truncate text-fuchsia-700">{money(l.composicion.flex)}</p>
              <p className="text-nota text-gray-500">{l.composicion.bruto > 0 ? `${Math.round((l.composicion.flex / l.composicion.bruto) * 100)}% del resumen` : ''}</p>
            </div>
            <div className="rounded-xl bg-gray-50 p-2.5 min-w-0">
              <p className="text-nota text-gray-600">Sin el FLEX, el resumen sería</p>
              <p className="text-cuerpo font-bold tabular-nums truncate text-gray-900">{money(Math.max(0, r.total - l.composicion.flex))}</p>
            </div>
          </div>
          <p className="text-aux text-gray-700 mt-2">
            {l.flex.activos} plan(es) activos · quedan <strong>{money(l.flex.restante)}</strong>
            {l.flex.interesRestante > 0 && <>, de los cuales <strong>{money(l.flex.interesRestante)}</strong> son intereses</>}
            {l.flex.interesEsteResumen > 0 && <> · en este resumen, {money(l.flex.interesEsteResumen)} de interés</>}.
          </p>
          <ul className="mt-2 divide-y divide-gray-100" data-flex-planes>
            {l.flex.planes.map(f => (
              <li key={f.id} className="py-1.5" data-flex-plan={f.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-aux text-gray-800 min-w-0 break-words">🍊 {f.nombre}{f.tarjeta ? ` · ${f.tarjeta}` : ''}</span>
                  <span className="text-aux font-semibold tabular-nums flex-shrink-0">{money(f.restante)}</span>
                </div>
                <p className="text-nota text-gray-500">
                  {f.cuotas} cuotas · quedan {f.cuotasRestantes} · termina con el resumen de {mesLabelKey(f.ultima)}
                  {f.interes != null ? ` · interés total ${money(f.interes)}` : ' · interés sin declarar'}
                </p>
              </li>
            ))}
          </ul>
          {l.flex.encadenados > 0 && (
            <p className={`mt-2 text-aux rounded-xl border px-3 py-2 ${TONO_CAJA.amber}`} data-flex-encadenado>
              ⚠️ {l.flex.encadenados} FLEX se tomaron mientras otro seguía con cuotas: es refinanciar lo refinanciado. Cada uno nuevo se suma al piso del resumen.
            </p>
          )}
          {l.flex.sinDeclarar > 0 && (
            <p className="text-nota text-gray-500 mt-2">ℹ️ {l.flex.sinDeclarar} FLEX sin el capital declarado: en 🍊 FLEX → declarar, la app separa cuánto de cada cuota es interés.</p>
          )}
        </Capitulo>
      )}

      {!SIN_PAGOS && l.puntualidad?.length > 0 && (
        <Capitulo id="puntualidad" icono="⏰" titulo="¿Se pagó a tiempo?" abierto={!!abiertos.puntualidad} onAlternar={alternar}
                  resumen={(() => { const t = l.puntualidad.filter(p => p.estado === 'tarde' || p.estado === 'noCubierto').length; return t ? `${t} de los últimos resúmenes, tarde o sin cubrir` : 'Los últimos resúmenes, a tiempo' })()}>
          <p className="text-aux text-gray-600 mb-1">Cuándo se cubrió cada resumen (el mínimo, o el total si no hay mínimo cargado) contra su vencimiento.</p>
          <ul className="divide-y divide-gray-100" data-puntualidad>
            {l.puntualidad.filter(p => p.estado !== 'sinConsumos').map((p, i) => (
              <li key={`${p.mes}${i}`} className="py-1.5" data-pago-resumen={p.mes} data-estado={p.estado}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-aux text-gray-800 min-w-0">{p.label}{p.tarjeta ? ` · ${p.tarjeta}` : ''}</span>
                  <span className={`text-nota font-semibold flex-shrink-0 ${p.estado === 'aTiempo' ? 'text-emerald-700' : p.estado === 'pendiente' ? 'text-gray-500' : 'text-rose-700'}`}>
                    {p.estado === 'aTiempo' ? '✅ a tiempo' : p.estado === 'tarde' ? `⏰ ${p.atraso} día(s) tarde` : p.estado === 'pendiente' ? 'pendiente' : '❌ sin cubrir'}
                  </span>
                </div>
                <p className="text-nota text-gray-500">
                  vence {fechaCorta(p.vence)}{p.fechaCubierto ? ` · cubierto el ${fechaCorta(p.fechaCubierto)}` : ''} · pagado {money(p.pagado)} de {money(p.total)}{!p.completo && p.fechaCubierto ? ' (no el total)' : ''}
                  {p.punitoriosDespues > 0 && <span className="text-rose-700"> · punitorios en el resumen siguiente {money(p.punitoriosDespues)}</span>}
                </p>
              </li>
            ))}
          </ul>
        </Capitulo>
      )}

      {l.anual && (
        <Capitulo id="anual" icono="📅" titulo="Lo que costó en el año" abierto={!!abiertos.anual} onAlternar={alternar}
                  resumen={`${money(l.anual.total)} en los últimos 12 resúmenes · ${money(l.anual.promedio)} por mes`}>
          <p className="text-aux text-gray-700" data-costo-anual={l.anual.total}>
            En los últimos 12 resúmenes la tarjeta cobró <strong>{money(l.anual.total)}</strong> por financiarse: unos {money(l.anual.promedio)} por mes.
          </p>
          {(() => {
            const max = Math.max(1, ...l.anual.meses.map(m => m.total))
            return (
              <div className="flex items-end gap-0.5 h-20 mt-2 border-b border-gray-200" data-grafico="costo-anual">
                {l.anual.meses.map(m => (
                  <div key={m.mes} className="flex-1 flex flex-col justify-end items-center h-full" title={`${m.label}: ${money(m.total)}`}>
                    <span className="w-3/4 rounded-t bg-rose-400" style={{ height: `${m.total > 0 ? Math.max(4, (m.total / max) * 100) : 0}%` }} />
                  </div>
                ))}
              </div>
            )
          })()}
          <div className="flex gap-0.5 mt-0.5">{l.anual.meses.map(m => <span key={m.mes} className="flex-1 text-center text-nota text-gray-500">{m.corto.slice(0, 1)}</span>)}</div>
          <ul className="mt-2 divide-y divide-gray-100">
            {Object.entries(l.anual.porTipo).filter(([, v]) => v > 0).map(([id, v]) => (
              <li key={id} className="py-1.5 flex items-baseline justify-between gap-2" data-costo-anual-tipo={id}>
                <span className="text-aux text-gray-800">{etiquetaCosto(id).label}</span>
                <span className="text-aux font-semibold tabular-nums">{money(v)}</span>
              </li>
            ))}
          </ul>
          <p className="text-nota text-gray-500 mt-1">No incluye el interés de los FLEX sin el capital declarado.</p>
        </Capitulo>
      )}

      <Capitulo id="costo" icono="💸" titulo="Costo financiero" abierto={!!abiertos.costo} onAlternar={alternar}
                resumen={`${money(l.costoTotal)} en este resumen${l.costoMinimo ? ` · pagar el mínimo costaría ~${money(l.costoMinimo.costo)}` : ''}`}>
        {l.costos.length
          ? <ul className="divide-y divide-gray-100" data-costos-por-tipo>
              {l.costos.map(x => (
                <li key={x.id} className="py-1.5 flex items-baseline justify-between gap-2" data-costo-tipo={x.id}>
                  <span className="min-w-0"><span className="block text-aux text-gray-800">{etiquetaCosto(x.id).label}</span>
                    <span className="block text-nota text-gray-500">{etiquetaCosto(x.id).ayuda}</span></span>
                  <span className="text-aux font-semibold tabular-nums flex-shrink-0">{money(x.monto)}</span>
                </li>
              ))}
            </ul>
          : <p className="text-aux text-gray-600">Sin intereses ni cargos en este resumen.</p>}
        {l.costoMinimo && (
          <p className={`mt-2 text-aux rounded-xl border px-3 py-2 ${TONO_CAJA.amber}`} data-costo-minimo>
            Si pagás solo el mínimo ({money(r.minimo)}) se financian {money(l.costoMinimo.financiado)} y cuesta unos <strong>{money(l.costoMinimo.costo)}</strong> entre intereses, IVA y sellos. Es una estimación con la tasa cargada (💸 Costo de tarjeta).
          </p>
        )}
      </Capitulo>

      <Capitulo id="limite" icono="🟢" titulo="Límite y dólares" abierto={!!abiertos.limite} onAlternar={alternar}
                resumen={`${l.utilizacion != null ? `Usa el ${l.utilizacion}% del límite` : 'Sin límite cargado'}${l.dolares ? ` · US$ ${l.dolares.pendiente} pendientes` : ''}`}>
        {l.limite > 0
          ? <>
              <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden"><div className={`h-full ${l.utilizacion >= 80 ? 'bg-rose-500' : 'bg-brand-500'}`} style={{ width: `${Math.min(100, l.utilizacion)}%` }} /></div>
              <p className="text-aux text-gray-700 mt-1">Límite {money(l.limite)} · deuda {money(l.deuda.total)} · disponible <strong>{money(l.disponible)}</strong></p>
            </>
          : <div>
              <p className="text-aux text-gray-600">Sin límite cargado en la tarjeta: no se puede medir qué tan usada está.</p>
              {onLimite && (
                <button type="button" onClick={onLimite} data-cargar-limite
                        className="mt-2 w-full py-2 rounded-xl text-aux font-semibold bg-brand-600 text-white">🟢 Cargar el límite</button>
              )}
            </div>}
        {l.dolares && (
          <p className="text-aux text-gray-700 mt-2" data-dolares-ejecutivo>
            💵 En dólares quedan <strong>US$ {l.dolares.pendiente}</strong>{l.dolares.vencidos ? ` (${l.dolares.vencidos} resumen vencido)` : ''}: pagarlos en dólares antes del vencimiento evita la conversión y la percepción.
          </p>
        )}
      </Capitulo>

      <Capitulo id="recomendaciones" icono="🎯" titulo="Problemas y recomendaciones" abierto={!!abiertos.recomendaciones} onAlternar={alternar}
                resumen={`${l.recomendaciones.length} recomendación(es)`}>
        {l.recomendaciones.length
          ? <div className="space-y-2" data-recomendaciones>{l.recomendaciones.map(x => <Recomendacion key={x.id} r={x} />)}</div>
          : <p className="text-aux text-gray-600">Nada que corregir con los datos de este resumen.</p>}
      </Capitulo>

      <Capitulo id="plan" icono="🗓️" titulo="Plan de acción" abierto={!!abiertos.plan} onAlternar={alternar}
                resumen={l.plan.length ? `${l.plan.length} paso(s): ${l.plan[0].accion}` : 'Nada pendiente'}>
        <div data-plan-proximo><ListaPlan plan={l.plan} money={money} /></div>
      </Capitulo>

      <Capitulo id="semaforo" icono="🚦" titulo="Cómo se calcula la situación" abierto={!!abiertos.semaforo} onAlternar={alternar}
                resumen={`${s.icono} ${s.label} · ${s.motivos.filter(m => m.id !== 'enOrden').length} regla(s) activas`}>
        <p className="text-aux text-gray-600 mb-2 leading-relaxed">
          🔴 si se cumple alguna regla roja; 🟡 si se cumple alguna amarilla; 🟢 si ninguna.
          {l.varias ? ' Con varias tarjetas manda la peor, y cada motivo dice de qué tarjeta es.' : ''}
        </p>
        {s.motivos.filter(m => m.id !== 'enOrden').length > 0 && (
          <ul className="mb-2 space-y-1">{s.motivos.filter(m => m.id !== 'enOrden').map((m, i) => <li key={i} className="text-aux text-gray-800">• {m.texto}</li>)}</ul>
        )}
        <ReglasSemaforo reglas={s.reglas} />
      </Capitulo>

      <Capitulo id="verificacion" icono="✅" titulo="Verificación de los números" abierto={!!abiertos.verificacion} onAlternar={alternar}
                resumen={l.verificacion.resumen}>
        <ListaVerificacion ver={l.verificacion} money={money} />
      </Capitulo>

      {l.calidad.length > 0 && (
        <Capitulo id="calidad" icono="🔎" titulo="Calidad de la información" abierto={!!abiertos.calidad} onAlternar={alternar}
                  resumen={`${l.calidad.length} aviso(s) sobre los datos`}>
          <ul className="space-y-0.5">{l.calidad.map(x => <li key={x.id} className="text-nota text-gray-700 leading-relaxed">• {x.texto}</li>)}</ul>
        </Capitulo>
      )}
    </div>
  )
}

/** El modal: arma la lectura con los datos de la app y navega entre resúmenes. */
export default function ResumenEjecutivoTarjeta({ tarjetas = [], comprobantes = [], onClose, onLimite = null }) {
  const { categorias = [] } = useCategorias() || {}
  const { cuentas = [] } = useCuentas() || {}
  const [mes, setMes] = useState(hoyMes())
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  const hoy = hoyISO()
  // Ingreso de referencia: el mismo del resumen ejecutivo del hogar (meses completos)
  const ingresoMensual = useMemo(() => {
    const serie = serieIngresosGastos({ comprobantes, cuentas, filtros: { moneda: tarjetas[0]?.moneda || 'ARS' }, corte: hoy, meses: 4 })
    const c = serie.filter(m => !m.incompleto && m.ingresos > 0).slice(-3)
    return c.length ? c.reduce((a, m) => a + m.ingresos, 0) / c.length : null
  }, [comprobantes, cuentas, tarjetas, hoy])
  const l = useMemo(() => lecturaDeTarjetas({
    tarjetas, comprobantes, mes, hoy, ingresoMensual,
    nombreCategoria: (v) => { const c = categorias.find(x => x.value === v); return c ? `${c.icono || ''} ${c.nombre}`.trim() : (v || 'Sin categoría') },
    claseDe: (cat) => claseDeGasto(cat, categorias),
    fmt: (v) => formatMonto(v, tarjetas[0]?.moneda || 'ARS'),
  }), [tarjetas, comprobantes, mes, hoy, ingresoMensual, categorias])

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose} data-modal-ejecutivo-tarjeta>
      <div className="bg-gray-50 w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-gray-50/95 backdrop-blur px-3 py-2 flex items-center justify-between border-b border-gray-200">
          <p className="text-aux font-semibold text-gray-700">🧠 Resumen ejecutivo de la tarjeta</p>
          <button type="button" onClick={onClose} className="py-2 px-3 text-aux font-semibold text-gray-600" data-cerrar-ejecutivo-tarjeta>✕ Cerrar</button>
        </div>
        <div className="p-3">
          {l ? <VistaEjecutivaTarjeta l={l} onMes={(d) => setMes(m => sumarMeses(m, d))}
                                      onLimite={onLimite && tarjetas.length === 1 ? () => onLimite(tarjetas[0]) : null} />
             : <p className="text-aux text-gray-600">No hay tarjetas para resumir.</p>}
          {/* v3.28.0: el mismo resumen, en papel */}
          {l && (
            <div className="card p-3 mt-3" data-pdf-tarjeta>
              <p className="text-aux font-semibold text-gray-700 mb-2">📤 Llevártelo</p>
              <BotonPDF armar={() => resumenTarjetaPDF(l)} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
