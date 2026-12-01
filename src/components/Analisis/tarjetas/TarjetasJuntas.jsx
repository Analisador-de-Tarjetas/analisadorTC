// src/components/Analisis/tarjetas/TarjetasJuntas.jsx
//
// ─── v2.726.0: 🧩 TODAS JUNTAS — las tarjetas como si fueran una ───
//
// "Una tercera pestaña que muestre una card con la unión de las 3 tarjetas,
// como se muestra abajo cada tarjeta en particular: el mismo modelo pero todo
// único, y que los ítems digan de qué tarjeta viene cada consumo."
//
// Es la MISMA card: arriba lo que hay que pagar, abajo `CuerpoTarjeta` (qué
// viene, de qué está compuesto) y la lista por plan de cuotas, ahora con la
// tarjeta de cada consumo.
//
// v2.727.0: ya no es una solapa aparte. "Este resumen" y "Todas juntas"
// mostraban lo mismo de dos formas: ahora la cabecera (`CabeceraJuntas`) es LA
// cabecera de "Este resumen" —con lo pagado, lo refinanciado y lo que falta,
// que traía el cuadro negro— y la lista (`ListaJuntas`) es una de sus
// secciones desplegables. Los números salen de lo que ya calculó
// ModalResumenGlobal (`tot`, `filas`) y de `unionDeTarjetas`, que suma las
// cards sueltas con las mismas funciones: acá no se inventa ninguno.
import { useMemo, useState } from 'react'
import CuerpoTarjeta from './CuerpoTarjeta'
import ChipSoloMio from './ChipSoloMio'
import { CabeceraPlan } from './DetalleTarjeta'
import { unionDeTarjetas } from '../../../utils/tarjetasJuntas'
import { tipoDelRenglon } from '../../../utils/composicionTarjeta'
import {
  ESTILOS_PLAN, colorDeGrupo, grupoDeCuota, labelDeGrupo, ordenDeGrupo,
  mesLabel, sumarMeses, nombreEfectivo, isoADDMM,
} from '../../../utils/tarjetas'

const TIPOS = [['todas', 'Todos'], ['unpago', '🧾 1 pago'], ['cuotas', '💳 Cuotas'], ['flex', '🍊 FLEX'], ['cargo', '🏦 Cargos']]
const mesTitulo = (k) => { const m = mesLabel(k) || ''; return m.charAt(0).toUpperCase() + m.slice(1) }

/**
 * La cabecera: qué hay que pagar entre todas, cuánto va pagado, de qué tarjeta
 * sale cada parte, qué viene y de qué está compuesto.
 */
export default function CabeceraJuntas({
  filas = [], tot, cuotas = [], comprobantes = [], mes, off = 0,
  fmt, moneda = 'ARS', soloMio = false, onSoloMio = null, onVerConsumos,
}) {
  const union = useMemo(
    () => unionDeTarjetas(filas.map(f => f.t), comprobantes, mes), [filas, comprobantes, mes])

  if (!filas.length) {
    return <p className="text-aux text-gray-500 text-center py-6">No hay nada que pagar en este resumen.</p>
  }

  const plata = filas.reduce((s, f) => s + f.pagado, 0)
  const refi  = filas.reduce((s, f) => s + f.refinanciado, 0)
  const pagado = plata + refi
  const falta = Math.max(0, tot.total - pagado)
  const saldado = tot.total > 0 && falta < 1
  const verMio = soloMio && tot.terceros > 0

  return (
    <div className="card overflow-hidden shadow-lg ring-1 ring-gray-200" data-tarjetas-juntas>
      {/* ─── A) QUÉ HAY QUE PAGAR — como el header de cada card ─── */}
      <div className="p-4 text-white" style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #0f172a 140%)' }}>
        <p className="text-titulo font-bold">🧩 Todas las tarjetas</p>
        <p className="text-aux opacity-75">{mesTitulo(mes)} · {filas.length} {filas.length === 1 ? 'tarjeta' : 'tarjetas'}</p>

        <div className={`mt-3 rounded-xl p-3 border ${saldado ? 'bg-emerald-400/20 border-emerald-300/50' : 'bg-white/10 border-white/20'}`}>
          <p className="text-aux opacity-75">
            {saldado ? '✅ Ya pagaste este resumen · ' : '📅 '}
            {off === 0 ? 'A pagar este mes' : <>A pagar en {mesLabel(mes)}</>}
          </p>
          <p className={`text-2xl sm:text-3xl font-bold leading-none mt-1 tabular-nums ${saldado ? 'line-through opacity-70' : ''}`}>
            {fmt(verMio ? tot.tuyo : tot.total, moneda)}
            {verMio && <span className="text-nota font-semibold opacity-80 align-middle"> 👤 tuyo</span>}
          </p>
          {/* 👤 lo de otros, dicho — y el interruptor, también acá */}
          {tot.terceros > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <p className="text-nota opacity-80 flex-1 min-w-0">
                {soloMio
                  ? <>🏦 al banco {fmt(tot.total, moneda)} · incluye {fmt(tot.terceros, moneda)} de compras de otros</>
                  : <>👤 {fmt(tot.terceros, moneda)} son de otros · tuyo {fmt(tot.tuyo, moneda)}</>}
              </p>
              {onSoloMio && (
                <ChipSoloMio activo={soloMio} onToggle={onSoloMio} terceros={tot.terceros} fmt={fmt} moneda={moneda} />
              )}
            </div>
          )}
          {tot.credito > 0 && (
            <p className="text-nota text-emerald-300 mt-1 leading-tight">
              💚 {fmt(tot.bruto, moneda)} de cuotas − {fmt(tot.credito, moneda)} de créditos del resumen (saldo a favor o reintegros)
            </p>
          )}
          {/* Lo pagado, lo refinanciado y lo que falta: tres cosas distintas
              —plata tuya, deuda movida de lugar, lo que todavía te cobran— */}
          {pagado > 0 && (
            <>
              <div className="mt-2.5 h-1.5 rounded-full bg-black/30 overflow-hidden flex" aria-hidden>
                <div className="h-full bg-emerald-400" style={{ width: `${Math.min(100, (plata / tot.total) * 100)}%` }} />
                <div className="h-full bg-orange-400" style={{ width: `${Math.min(100, (refi / tot.total) * 100)}%` }} />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                <div>
                  <p className="text-nota uppercase opacity-60">✅ Pagado / registrado</p>
                  <p className="text-aux font-bold text-emerald-300 tabular-nums">{fmt(plata, moneda)}</p>
                </div>
                <div>
                  <p className="text-nota uppercase opacity-60">🍊 Refinanciado</p>
                  <p className={`text-aux font-bold tabular-nums ${refi > 0 ? 'text-orange-300' : 'opacity-50'}`}>{refi > 0 ? fmt(refi, moneda) : '—'}</p>
                </div>
                <div>
                  <p className="text-nota uppercase opacity-60">⏳ Falta pagar</p>
                  <p className={`text-aux font-bold tabular-nums ${falta > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {falta > 0 ? fmt(falta, moneda) : '✓ Saldado'}
                  </p>
                </div>
              </div>
              <p className="text-nota opacity-60 mt-1">
                {Math.round(tot.total > 0 ? Math.min(100, (pagado / tot.total) * 100) : 0)}% del resumen ya está saldado (pagos registrados en la app
                {refi > 0 ? ' + lo refinanciado, que salda pero no es plata que pusiste' : ''})
              </p>
            </>
          )}
        </div>

        {/* De qué tarjeta sale cada parte del número de arriba */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[...filas].sort((a, b) => b.neto - a.neto).map(f => (
            <span key={f.t.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-nota">
              <span className="w-2 h-2 rounded-full" style={{ background: f.t.color || '#7c3aed' }} aria-hidden />
              {f.t.nombre} <strong className="tabular-nums">{fmt(f.neto, f.t.moneda || moneda)}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* ─── B y D: qué viene y de qué está compuesto — la card de siempre ─── */}
      <CuerpoTarjeta t={{ moneda }} d={{ cuotasEsteMes: cuotas }} offCard={off}
                     mesRes={mes} mesProx={sumarMeses(mes, 1)} fCiclo={null}
                     prox={{ aPagar: union.proximo, arrastre: union.arrastre, aFavor: union.aFavor }}
                     saldoT={{ aFavor: 0 }} deuda={union.deuda} pend={{ cuotas: union.cuotasPorVencer }}
                     lim={{ hayLimite: false }} limC={{ hay: false }} topes={{ hay: false }}
                     fmt={fmt} abierta={false} filtroDetalle="todas"
                     onDetalle={(_t, _tab, _mes, f) => onVerConsumos?.(TIPOS.some(([id]) => id === f) ? f : 'todas')}
                     sinCiclo textoDetalle="Ver todos los consumos ›" />
      {union.aFavorTarjetas > 0 && (
        <p className="px-4 py-2 text-nota text-emerald-700">
          💚 Además tenés {fmt(union.aFavorTarjetas, moneda)} a favor en alguna tarjeta (no se resta de la deuda de las otras).
        </p>
      )}
    </div>
  )
}

/**
 * La lista de todos los consumos del resumen, por plan de cuotas, con la
 * tarjeta de cada uno. El filtro lo maneja quien la monta: la composición de
 * la cabecera lo cambia al tocar una línea.
 */
export function ListaJuntas({ cuotas = [], filtro = 'todas', onFiltro, fmt, moneda = 'ARS', coloresPlan = null }) {
  const [cerrados, setCerrados] = useState(() => new Set())
  const visibles = useMemo(
    () => filtro === 'todas' ? cuotas : cuotas.filter(q => tipoDelRenglon(q) === filtro), [cuotas, filtro])
  const planes = useMemo(() =>
    [...new Set(visibles.map(q => grupoDeCuota(q.comp, q.n)))].sort(ordenDeGrupo)
      .map(g => {
        const dentro = visibles.filter(q => grupoDeCuota(q.comp, q.n) === g)
          .sort((a, b) => (b.montoCuota || 0) - (a.montoCuota || 0))
        return { g, dentro, total: dentro.reduce((s, q) => s + (Number(q.montoCuota) || 0), 0) }
      }), [visibles])

  return (
    <div className="space-y-3" data-lista-juntas>
      <div className="flex items-center gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5" role="group" aria-label="Filtrar por tipo">
        <span className="text-nota uppercase tracking-wide text-gray-500 flex-shrink-0">Tipo</span>
        {TIPOS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filtro === id} onClick={() => onFiltro?.(id)}
                  className={`flex-shrink-0 px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    filtro === id ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}`}>
            {label}
          </button>
        ))}
      </div>

      {planes.length === 0 && <p className="text-aux text-gray-500 text-center py-4">Nada que mostrar con este filtro</p>}

      <div className="space-y-3">
        {planes.map(({ g, dentro, total }) => {
          const est = ESTILOS_PLAN[colorDeGrupo(g, coloresPlan)] || ESTILOS_PLAN.slate
          const clave = String(g)
          const cerrado = cerrados.has(clave)
          return (
            <div key={clave}>
              <CabeceraPlan est={est} label={labelDeGrupo(g, dentro.length)}
                            faltanControl={dentro.filter(q => !q.comp.controlado).length}
                            total={fmt(total, moneda)} cerrado={cerrado}
                            onToggle={() => setCerrados(prev => {
                              const n = new Set(prev); n.has(clave) ? n.delete(clave) : n.add(clave); return n
                            })} />
              {!cerrado && (
                <div className="rounded-lg overflow-hidden divide-y divide-white mb-1">
                  {dentro.map(q => (
                    <div key={`${q._t?.id}-${q.comp.id}-${q.k}`}
                         className={`flex items-start gap-2.5 px-2.5 py-2 ${(est.sel || '').split(' ')[0]}`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-aux font-medium text-gray-800 truncate">{nombreEfectivo(q.comp)}</p>
                          <span className={`text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ${est.chip}`}>
                            {q.n === 1 ? '1 pago' : `${q.k}/${q.n}`}
                          </span>
                          {q.comp.controlado && <span className="text-nota flex-shrink-0" title="Controlado contra el resumen">✅</span>}
                        </div>
                        {/* De qué tarjeta viene: el punto es el color de su card */}
                        <p className="text-nota text-gray-600 flex flex-wrap items-center gap-x-1 min-w-0" data-tarjeta-del-consumo>
                          <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: q._t?.color || '#7c3aed' }} aria-hidden />
                          <span>{q._t?.nombre || 'Tarjeta'}</span>
                          <span className="text-gray-500 flex-shrink-0">· {isoADDMM(q.comp.fecha)}</span>
                        </p>
                        {q.comp.concepto && <p className="text-nota text-gray-500 truncate">💬 {q.comp.concepto}</p>}
                      </div>
                      <p className="text-aux font-bold text-gray-900 tabular-nums whitespace-nowrap">{fmt(q.montoCuota, q._t?.moneda || moneda)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p className="text-nota text-gray-500 leading-relaxed">
        Para marcar, corregir o editar un consumo, entrá a la card de su tarjeta.
      </p>
    </div>
  )
}
