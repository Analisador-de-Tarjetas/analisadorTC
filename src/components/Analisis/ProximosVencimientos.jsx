// src/components/Analisis/ProximosVencimientos.jsx
// v2.278.0: VENCIMIENTOS — qué se te termina de pagar, y cuándo.
//
// "Vencerse" acá es que una compra se TERMINE: la última cuota de un plan
// largo, o una compra de 1 pago el mes en que cae. No es "todas las cuotas que
// caen ese mes" —eso es cuánto pagás, y ya lo dicen 💳 Tarjetas y 🧾 Movim.—.
//
// La v2.276.0 tenía dos solapas que miraban lo mismo con distinto envase; una
// era superconjunto de la otra. Ahora es una sola pantalla, con las dos vistas
// que sí cambian algo: 📋 lista para leer y ▦ tabla para escanear.
//
// Cada mes agrupa lo que vence, y adentro va por TARJETA: el vencimiento no es
// del mes sino de cada resumen, y dos tarjetas del mismo mes vencen días
// distintos.

import { Fragment, useMemo, useState } from 'react'
import { useCuentas }    from '../../context/CuentasContext'
import { useHogar }      from '../../context/HogarContext'   // v2.538.0: los colores de plan del hogar
import { useDirectorio } from '../../context/DirectorioContext'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { compromisoPorMes } from '../../utils/tarjetaFinalidad' // v2.492.0
import FinalidadDelMes from './FinalidadDelMes' // v2.492.0
import { formatMonto }   from '../../utils/dinero'
import { hoyMesKey, mesLabelKey } from '../../utils/fechasMes'
import { vencimientosPorMes, loQueVence, resumenLoQueVence } from '../../utils/vencimientos'
import {
  ESTILOS_PLAN, colorDeGrupo, coloresPlanDelHogar, grupoDeCuota, cuotasDelGasto, nombreEfectivo, esCargoFinanciero,
  fechasResumen,
} from '../../utils/tarjetas'
import { diasHasta, labelDias } from '../../utils/avisosPago'
import ComprobanteModal from '../History/ComprobanteModal'

const HORIZONTES = [
  { id: 6,  label: '6 meses' },
  { id: 12, label: '1 año' },
  { id: 0,  label: 'Todo' },
]

// Date → 'YYYY-MM-DD' en hora LOCAL (con toISOString a la tarde ya es mañana)
const aISO = (d) => d instanceof Date && !isNaN(d)
  ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  : null

// "2026-09-12" → "vie 12/09"
const DIAS_ABR = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const fechaCorta = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return ''
  return `${DIAS_ABR[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

// v2.305.0: una cuota de un Pago FLEX se marca como FLEX aunque el plan sea de
// 3, 6 o 12 — es refinanciación, no una compra que hiciste en cuotas.
const esCuotaFlex = (q) => q?.comp?.refinanciacion === true
const labelDelPlan = (q) =>
  esCuotaFlex(q) ? `🍊 ${q.k}/${q.n}` : q.n > 1 ? `${q.k}/${q.n}` : '1 pago'
const colorDeCuota = (q, colores) => colorDeGrupo(grupoDeCuota(q?.comp, q?.n), colores)

export default function ProximosVencimientos() {
  // v2.538.0: el mismo plan tiene que ser del mismo color en toda la app
  const coloresPlan = coloresPlanDelHogar(useHogar()?.hogar)
  const { cuentas } = useCuentas()
  const dir = useDirectorio()
  const { oculto } = useOcultarSaldos()
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)

  const comprobantes = dir?.comprobantes || []
  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const porId = useMemo(() => Object.fromEntries(tarjetas.map(t => [t.id, t])), [tarjetas])

  const [vista, setVista] = useState(() => {
    try { return localStorage.getItem('gf_venc_vista') || 'lista' } catch { return 'lista' }
  })
  const cambiarVista = (v) => {
    setVista(v)
    try { localStorage.setItem('gf_venc_vista', v) } catch {}
  }
  const [horizonte, setHorizonte] = useState(12)
  const [chipTarjeta, setChipTarjeta] = useState(null)
  const [selected, setSelected] = useState(null)

  // v2.279.0: dos formas de usar las bandas de mes, y se recuerdan las dos.
  //
  //   · plegar (por defecto): tocás un mes y se guarda cerrado. Sirve para
  //     dejar tapado lo que ya miraste y que la próxima vez arranque así.
  //   · filtrar: si prendés el interruptor, tocar un mes deja SOLO ese mes y
  //     los números de arriba pasan a ser los de él.
  const [plegados, setPlegados] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('gf_venc_plegados') || '[]')) }
    catch { return new Set() }
  })
  const guardarPlegados = (set) => {
    setPlegados(new Set(set))
    try { localStorage.setItem('gf_venc_plegados', JSON.stringify([...set])) } catch {}
  }
  const [filtroMes, setFiltroMes] = useState(() => {
    try { return localStorage.getItem('gf_venc_filtro_mes') === '1' } catch { return false }
  })
  const cambiarFiltroMes = (v) => {
    setFiltroMes(v)
    if (!v) setMesElegido(null)
    try { localStorage.setItem('gf_venc_filtro_mes', v ? '1' : '0') } catch {}
  }
  // El mes elegido NO se persiste a propósito: al volver querés ver todo, no
  // quedar encerrado en un mes que elegiste hace una semana.
  const [mesElegido, setMesElegido] = useState(null)

  // v2.281.0: plegar y filtrar son cosas distintas y ahora conviven.
  // Antes, con el filtro prendido el plegado se ignoraba: los meses que tenías
  // cerrados se abrían solos y la banda ya no los podía cerrar. Ahora la
  // flechita SIEMPRE pliega, prendido o apagado el filtro.
  const plegarMes = (mes) => {
    const s = new Set(plegados)
    if (s.has(mes)) s.delete(mes); else s.add(mes)
    guardarPlegados(s)
  }

  const tocarMes = (mes) => {
    if (!filtroMes) { plegarMes(mes); return }
    // Elegir un mes que estaba plegado lo abre: si no, tocarlo no haría nada
    // visible y parecería que el filtro está roto.
    if (mesElegido !== mes && plegados.has(mes)) {
      const s = new Set(plegados); s.delete(mes); guardarPlegados(s)
    }
    setMesElegido(m => m === mes ? null : mes)
  }

  const mesActual = hoyMesKey()
  // v2.492.0: de qué está hecha la cuota de cada mes. Se calcula una vez para
  // todos los meses y se busca por clave: hacerlo adentro del map sería
  // recorrer todos los comprobantes una vez por mes dibujado.
  const finalidadPorMes = useMemo(() => Object.fromEntries(
    compromisoPorMes(tarjetas, comprobantes, mesActual, 24).map(f => [f.mes, f])),
    [tarjetas, comprobantes, mesActual])

  const gastos = useMemo(() => comprobantes.filter(c =>
    c.tipo === 'pago_tarjeta'
    && porId[c.cuenta_origen_id]
    && (!chipTarjeta || c.cuenta_origen_id === chipTarjeta)
  ), [comprobantes, porId, chipTarjeta])

  const meses = useMemo(() => loQueVence(vencimientosPorMes(gastos, {
    cuotasDe: cuotasDelGasto,
    cierreDe: (c) => porId[c.cuenta_origen_id]?.diaCierre,
    tarjetaDe: (c) => c.cuenta_origen_id,
    // El día real en que hay que pagar ese resumen, con el mismo cálculo que usa
    // la pantalla de la tarjeta (incluidos los corrimientos puestos a mano).
    // `fechasResumen` devuelve objetos Date; acá se necesita 'YYYY-MM-DD' para
    // comparar y ordenar como texto sin líos de zona horaria.
    venceDe: (tid, mes) => {
      const t = porId[tid]
      if (!t) return null
      const f = fechasResumen(mes, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mes])
      return aISO(f?.vence)
    },
    desde: mesActual,
    meses: horizonte,
  })), [gastos, porId, mesActual, horizonte])

  // Si el mes elegido dejó de existir (cambiaste el horizonte o la tarjeta),
  // se ignora: si no, la pantalla quedaba vacía sin explicar por qué.
  const mesFiltrado = (filtroMes && meses.some(m => m.mes === mesElegido)) ? mesElegido : null

  // Las BANDAS de todos los meses se muestran siempre —así podés saltar de uno
  // a otro sin apagar el filtro—; lo que cambia es qué contenido se despliega.
  // v2.281.0: lo que plegaste queda plegado, haya filtro o no.
  const mostrarContenido = (mes) =>
    !plegados.has(mes) && (!mesFiltrado || mesFiltrado === mes)

  // Con un mes filtrado, los números de arriba son los de ESE mes. La barra de
  // cada uno se sigue midiendo contra el más grande de todos: si no, el mes
  // filtrado siempre daría 100% y la barra dejaría de decir nada.
  const mesesVistos = useMemo(
    () => mesFiltrado ? meses.filter(m => m.mes === mesFiltrado) : meses,
    [meses, mesFiltrado])
  const resumen = useMemo(() => resumenLoQueVence(mesesVistos), [mesesVistos])
  const maxMes = Math.max(1, ...meses.map(m => m.total))

  // v2.281.0: con un mes filtrado, el desglose del tile es UNA COSA POR CUOTA
  // que se vence —no una por tarjeta—. El número grande dice cuánto se te
  // termina; esto dice QUÉ se te termina, que es lo que uno quiere saber.
  const [verTodosMinis, setVerTodosMinis] = useState(false)
  const minis = useMemo(() => {
    const m = mesFiltrado ? mesesVistos[0] : null
    if (!m) return []
    return (m.tarjetas || [])
      .flatMap(t => (t.items || []).map(q => ({ q, tarjetaId: t.tarjetaId, vence: t.vence })))
      .sort((a, b) => b.q.montoCuota - a.q.montoCuota)
  }, [mesFiltrado, mesesVistos])
  const TOPE_MINIS = 9
  const minisVisibles = verTodosMinis ? minis : minis.slice(0, TOPE_MINIS)
  const minisOcultos = minis.length - minisVisibles.length

  if (tarjetas.length === 0) {
    return (
      <div className="card p-8 text-center">
        <div className="text-4xl mb-2">💳</div>
        <p className="text-cuerpo font-semibold text-gray-700">Todavía no hay tarjetas</p>
        <p className="text-aux text-gray-500 mt-1">Cargalas en Cuentas y acá vas a ver lo que se vence.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3 animate-fade-in">
      {/* ─── v2.278.0: el tile habla SOLO de lo que se vence ─── */}
      <div className="card p-4 bg-gradient-to-br from-blue-600 to-purple-700 text-white border-none">
        <p className="text-aux uppercase tracking-wide opacity-80">
          📅 Se te vence
          {mesFiltrado && <span className="capitalize"> · {mesLabelKey(mesFiltrado)}</span>}
        </p>
        <p className="text-3xl font-bold mt-0.5 leading-none">{fmt(resumen.total)}</p>
        <p className="text-aux opacity-85 mt-1.5 leading-relaxed">
          {resumen.cantidad > 0 ? (
            <>
              {resumen.cantidad} {resumen.cantidad === 1 ? 'compra termina' : 'compras terminan'} de pagarse
              {resumen.meses > 1 && <> en {resumen.meses} meses</>}
              {resumen.ultimoMes && <> · la última en <span className="capitalize">{mesLabelKey(resumen.ultimoMes)}</span></>}
            </>
          ) : 'No hay nada terminando de pagarse en este período.'}
        </p>
        {resumen.proximo && (
          <div className="mt-2.5 pt-2.5 border-t border-white/20 space-y-1">
            <p className="text-aux leading-relaxed">
              ⏭️ La próxima: <span className="capitalize font-semibold">{mesLabelKey(resumen.proximo.mes)}</span> ·{' '}
              {resumen.proximo.cantidad} {resumen.proximo.cantidad === 1 ? 'compra' : 'compras'} por{' '}
              <strong>{fmt(resumen.proximo.total)}</strong>
            </p>
            {/* De todo lo que se vence, cuánto era una cuota que deja de salir
                todos los meses. Una compra de 1 pago no libera nada recurrente. */}
            {resumen.libera > 0 && (
              <p className="text-aux leading-relaxed opacity-90">
                🔓 De eso, <strong>{fmt(resumen.libera)}</strong> son cuotas que dejás de pagar todos los meses
              </p>
            )}
          </div>
        )}

        {/* v2.281.0: con un mes filtrado, el desglose de lo que vence — un
            tile por CUOTA que se termina, con su plan, su monto y su tarjeta.
            El número grande dice cuánto; esto dice qué. Se tocan y se abre el
            comprobante. 🔓 marca las que además liberan una cuota mensual. */}
        {minis.length > 0 && (
          <div className="mt-2.5 pt-2.5 border-t border-white/20">
            <p className="text-nota uppercase tracking-wide opacity-70 mb-1.5">
              🧾 Lo que se termina · {minis.length} {minis.length === 1 ? 'compra' : 'compras'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {minisVisibles.map(({ q, tarjetaId, vence }, i) => {
                const tarjeta = porId[tarjetaId]
                return (
                  <button key={`${q.comp.id}_${q.k}_${i}`}
                          onClick={() => setSelected(q.comp)}
                          title={`Ver ${nombreEfectivo(q.comp)}`}
                          className="rounded-lg px-2 py-2 text-left bg-white/15 hover:bg-white/25 transition-colors">
                    <p className="text-nota leading-tight truncate opacity-90">
                      <span className="font-semibold">{labelDelPlan(q)}</span> · {nombreEfectivo(q.comp)}
                    </p>
                    <p className="text-aux font-bold leading-tight">
                      {fmt(q.montoCuota, tarjeta?.moneda)}
                      {q.esUltima && <span className="text-nota font-normal opacity-80"> 🔓</span>}
                    </p>
                    <p className="text-nota leading-tight opacity-70 truncate">
                      {tarjeta?.icono || '💳'} {tarjeta?.nombre || 'Tarjeta'}
                      {vence && <> · {fechaCorta(vence)}</>}
                    </p>
                  </button>
                )
              })}
              {minisOcultos > 0 && (
                <button onClick={() => setVerTodosMinis(true)}
                        title="Ver todas las que vencen"
                        className="rounded-lg px-2 py-2 text-left bg-white/10 hover:bg-white/20 transition-colors">
                  <p className="text-aux font-bold leading-tight">+{minisOcultos}</p>
                  <p className="text-nota leading-tight opacity-70">
                    {minisOcultos === 1 ? 'compra más' : 'compras más'} · tocá para verlas
                  </p>
                </button>
              )}
            </div>
          </div>
        )}

        {/* v2.279.0: el interruptor del filtro por mes. Con esto prendido,
            tocar una banda deja SOLO ese mes y estos números pasan a ser los
            de él. Apagado, tocar una banda simplemente la pliega. */}
        <div className="mt-2.5 pt-2.5 border-t border-white/20">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input type="checkbox" checked={filtroMes}
                   onChange={(e) => cambiarFiltroMes(e.target.checked)}
                   className="w-4 h-4 accent-white flex-shrink-0" />
            <span className="min-w-0">
              <span className="block text-aux font-semibold">🔎 Filtrar por mes</span>
              <span className="block text-aux opacity-75 leading-tight">
                {filtroMes
                  ? (mesFiltrado
                      ? <>Mostrando solo <span className="capitalize font-semibold">{mesLabelKey(mesFiltrado)}</span> · tocá otro mes para saltar, o el mismo para ver todos. La flechita ▾ sigue plegando</>
                      : 'Tocá un mes para ver solo ese · la flechita ▾ pliega')
                  : 'Apagado: tocar un mes lo pliega, y queda así para la próxima'}
              </span>
            </span>
          </label>
          {mesFiltrado && (
            <button onClick={() => setMesElegido(null)}
                    className="mt-1.5 text-aux underline opacity-80 hover:opacity-100">
              ✕ Ver todos los meses
            </button>
          )}
        </div>
      </div>

      {/* ─── Controles: la única vista doble que queda es lista / tabla ─── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-lg">
          {[{ id: 'lista', label: '📋 Lista' }, { id: 'tabla', label: '▦ Tabla' }].map(v => (
            <button key={v.id} onClick={() => cambiarVista(v.id)}
                    className={`px-3 py-2 rounded-md text-aux font-semibold transition-colors ${
                      vista === v.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                    }`}>{v.label}</button>
          ))}
        </div>
        <div className="flex gap-1.5">
          {HORIZONTES.map(h => (
            <button key={h.id} onClick={() => setHorizonte(h.id)}
                    className={`px-2.5 py-2 rounded-full text-aux font-semibold transition-colors ${
                      horizonte === h.id ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                    }`}>{h.label}</button>
          ))}
        </div>
      </div>

      {tarjetas.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => setChipTarjeta(null)}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                    !chipTarjeta ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                  }`}>Todas</button>
          {tarjetas.map(t => (
            <button key={t.id} onClick={() => setChipTarjeta(v => v === t.id ? null : t.id)}
                    className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                      chipTarjeta === t.id ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                    }`}>{t.icono || '💳'} {t.nombre}</button>
          ))}
        </div>
      )}

      {meses.length === 0 ? (
        <div className="card p-8 text-center">
          <div className="text-4xl mb-2">🎉</div>
          <p className="text-cuerpo font-semibold text-gray-700">No se te vence nada</p>
          <p className="text-aux text-gray-500 mt-1 leading-relaxed">
            {chipTarjeta
              ? 'Con esta tarjeta no hay compras terminando de pagarse en este período.'
              : 'No hay compras terminando de pagarse en este período. Probá ampliando a “Todo”.'}
          </p>
        </div>
      ) : vista === 'tabla' ? (
        /* ═══ TABLA: una fila por compra que se vence, separada por mes ═══ */
        <div className="card overflow-x-auto">
          <table className="w-full text-aux">
            <thead>
              <tr className="bg-gray-50 text-aux uppercase text-gray-500">
                <th className="text-left px-3 py-2">Vence</th>
                <th className="text-left px-3 py-2">Compra</th>
                <th className="text-left px-3 py-2 hidden sm:table-cell">Tarjeta</th>
                <th className="text-center px-2 py-2">Plan</th>
                <th className="text-right px-3 py-2">Monto</th>
              </tr>
            </thead>
            <tbody>
              {meses.map(m => {
                const plegado = !mostrarContenido(m.mes)
                const elegido = mesFiltrado === m.mes
                return (
                <Fragment key={m.mes}>
                  {/* v2.279.0: la banda del mes también se toca acá, con el
                      mismo criterio que en la lista */}
                  <tr onClick={() => tocarMes(m.mes)}
                      className={`cursor-pointer ${elegido ? 'bg-brand-600 text-white' : 'bg-gray-50/70 hover:bg-gray-100'}`}>
                    <td colSpan={5} className="px-3 py-1.5 text-aux font-semibold uppercase capitalize">
                      {/* v2.281.0: la flechita pliega siempre, haya filtro o no */}
                      <button onClick={(e) => { e.stopPropagation(); plegarMes(m.mes) }}
                              title={plegado ? 'Mostrar este mes' : 'Ocultar este mes'}
                              className={`inline-block mr-1 transition-transform ${plegado ? '-rotate-90' : ''}`}>▾</button>
                      {mesLabelKey(m.mes)} · vencen {m.cantidad} · {fmt(m.total)}
                      {m.libera > 0 && (
                        <span className={`normal-case ${elegido ? 'text-emerald-200' : 'text-emerald-600'}`}> · 🔓 {fmt(m.libera)}/mes</span>
                      )}
                    </td>
                  </tr>
                  {plegado ? null : m.tarjetas.flatMap(t => t.items.map((q, i) => {
                    const dias = t.vence ? diasHasta(t.vence) : null
                    return (
                      <tr key={`${q.comp.id}_${q.k}_${i}`}
                          onClick={() => setSelected(q.comp)}
                          className="border-t border-gray-100 cursor-pointer hover:bg-gray-50">
                        <td className="px-3 py-2 whitespace-nowrap">
                          {t.vence ? (
                            <>
                              <span className="font-medium text-gray-800">{fechaCorta(t.vence)}</span>
                              {dias !== null && dias >= 0 && dias <= 31 && (
                                <span className={`ml-1 text-nota ${dias <= 3 ? 'text-rose-600 font-semibold' : 'text-gray-500'}`}>
                                  {labelDias(dias).toLowerCase()}
                                </span>
                              )}
                            </>
                          ) : <span className="text-gray-400">sin fecha</span>}
                        </td>
                        <td className="px-3 py-2 truncate max-w-[140px]">
                          {nombreEfectivo(q.comp)}
                          {esCargoFinanciero(q.comp) && <span className="ml-1 text-nota text-rose-500">cargo</span>}
                        </td>
                        <td className="px-3 py-2 truncate hidden sm:table-cell text-gray-500">
                          {porId[t.tarjetaId]?.icono || '💳'} {porId[t.tarjetaId]?.nombre || 'Tarjeta'}
                        </td>
                        <td className="text-center px-2 py-2">
                          <span className={`badge text-nota ${ESTILOS_PLAN[colorDeCuota(q, coloresPlan)].chip}`}>
                            {labelDelPlan(q)}
                          </span>
                        </td>
                        <td className="text-right px-3 py-2 font-semibold text-gray-900 whitespace-nowrap">
                          {fmt(q.montoCuota, porId[t.tarjetaId]?.moneda)}
                        </td>
                      </tr>
                    )
                  }))}
                </Fragment>
                )
              })}
            </tbody>
          </table>
          <p className="text-aux text-gray-500 px-3 py-2 leading-relaxed border-t border-gray-100">
            Una fila por compra que TERMINA de pagarse: la última cuota de cada plan y las
            compras de 1 pago. 🔓 es la parte que era una cuota mensual y deja de salir.<br />
            Tocá la fila de un mes para {filtroMes ? 'verlo solo a él, o la flechita ▾ para plegarlo' : 'plegarlo — queda así para la próxima'}.
          </p>
        </div>
      ) : (
        /* ═══ LISTA: por mes → por resumen → las compras que terminan ═══ */
        <div className="space-y-3">
          {meses.map(m => {
            const plegado = !mostrarContenido(m.mes)
            const elegido = mesFiltrado === m.mes
            return (
            <div key={m.mes}>
              {/* v2.281.0: la banda tiene DOS controles. La flechita pliega
                  siempre (con filtro o sin filtro); el resto de la banda pliega
                  si el filtro está apagado, o aísla el mes si está prendido.
                  Va como div con role=button porque adentro hay otro botón. */}
              <div role="button" tabIndex={0}
                   onClick={() => tocarMes(m.mes)}
                   onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tocarMes(m.mes) } }}
                   title={filtroMes ? 'Ver solo este mes' : (plegado ? 'Mostrar este mes' : 'Ocultar este mes')}
                   className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 mb-1.5 cursor-pointer transition-colors ${
                     elegido ? 'bg-brand-600 text-white' : 'bg-gray-200 hover:bg-gray-300 text-gray-600'
                   }`}>
                <span className="flex items-center gap-1.5 min-w-0">
                  <button onClick={(e) => { e.stopPropagation(); plegarMes(m.mes) }}
                          title={plegado ? 'Mostrar este mes' : 'Ocultar este mes'}
                          className={`-my-1 -ml-1 p-1 rounded-md flex-shrink-0 transition-colors ${
                            elegido ? 'hover:bg-white/20' : 'hover:bg-gray-400/40'
                          }`}>
                    <svg className={`w-3.5 h-3.5 transition-transform ${plegado ? '-rotate-90' : ''} ${elegido ? 'opacity-90' : 'opacity-60'}`}
                         fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <span className="text-aux font-semibold uppercase tracking-wide capitalize truncate">
                    {mesLabelKey(m.mes)}
                    {m.mes === mesActual && (
                      <span className={`ml-1.5 normal-case ${elegido ? 'text-white/80' : 'text-brand-600'}`}>· este mes</span>
                    )}
                  </span>
                </span>
                <span className="text-aux font-semibold flex items-center gap-2 flex-shrink-0">
                  <span className={elegido ? 'text-white/80 font-normal' : 'text-gray-500 font-normal'}>
                    vencen {m.cantidad}
                  </span>
                  <span className={elegido ? 'text-white' : 'text-gray-800'}>{fmt(m.total)}</span>
                </span>
              </div>

              {plegado ? null : (<>
              {/* v2.492.0: de qué son las cuotas de este mes. La regla 19 del
                  rediseño: la finalidad atraviesa toda la Suite, y acá contesta
                  "¿qué tipo de gasto estoy pagando el mes que viene?". */}
              <FinalidadDelMes datos={finalidadPorMes[m.mes]} fmt={fmt} />

              {/* Cuánto pesa este mes contra el resto, y qué parte libera plata */}
              <div className="px-0.5 mb-2">
                <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full bg-blue-400"
                       style={{ width: `${Math.round((m.total / maxMes) * 100)}%` }} />
                </div>
                <p className="text-aux text-gray-500 mt-1">
                  {m.libera > 0
                    ? <>🔓 <strong className="text-emerald-600">{fmt(m.libera)}</strong> son cuotas que dejás de pagar todos los meses</>
                    : 'Son compras de 1 pago: se terminan acá, pero no liberan una cuota mensual'}
                  {m.totalDelMes > m.total && (
                    <span className="text-gray-400"> · ese mes pagás {fmt(m.totalDelMes)} en total</span>
                  )}
                </p>
              </div>

              <div className="space-y-2">
                {m.tarjetas.map(t => {
                  const tarjeta = porId[t.tarjetaId]
                  const dias = t.vence ? diasHasta(t.vence) : null
                  const urgente = dias !== null && dias >= 0 && dias <= 3
                  return (
                    <div key={`${m.mes}_${t.tarjetaId}`} className="card p-3">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <p className="text-aux font-semibold text-gray-800 truncate">
                            {tarjeta?.icono || '💳'} {tarjeta?.nombre || 'Tarjeta'}
                          </p>
                          <p className="text-aux text-gray-500">
                            {t.vence ? (
                              <>
                                📅 vence el <span className="font-semibold text-gray-600">{fechaCorta(t.vence)}</span>
                                {dias !== null && dias >= 0 && dias <= 31 && (
                                  <span className={urgente ? 'text-rose-600 font-semibold' : ''}> · {labelDias(dias).toLowerCase()}</span>
                                )}
                              </>
                            ) : 'Sin fecha de vencimiento cargada'}
                          </p>
                        </div>
                        <p className="text-cuerpo font-bold text-gray-900 flex-shrink-0">
                          {fmt(t.total, tarjeta?.moneda)}
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        {t.items.map((q, i) => (
                          <button key={`${q.comp.id}_${q.k}_${i}`} onClick={() => setSelected(q.comp)}
                                  className="w-full flex items-center gap-2 p-2 bg-gray-50 hover:bg-gray-100 rounded-lg text-left transition-colors">
                            <span className={`badge text-nota flex-shrink-0 ${ESTILOS_PLAN[colorDeCuota(q, coloresPlan)].chip}`}>
                              {labelDelPlan(q)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-aux font-medium text-gray-800 truncate">
                                {nombreEfectivo(q.comp)}
                                {esCargoFinanciero(q.comp) && <span className="ml-1 text-nota text-rose-500">cargo</span>}
                              </p>
                              <p className="text-aux text-gray-500">
                                {q.esUnPago
                                  ? 'Compra en 1 pago: se salda en este resumen'
                                  : <span className="text-emerald-600 font-semibold">🔓 última cuota — después dejás de pagarla</span>}
                              </p>
                            </div>
                            <span className="text-aux font-semibold text-gray-900 flex-shrink-0">
                              {fmt(q.montoCuota, tarjeta?.moneda)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
              </>)}
            </div>
            )
          })}

          <p className="text-aux text-gray-500 text-center leading-relaxed px-2">
            Acá está lo que TERMINA de pagarse: la última cuota de cada plan y las compras
            de 1 pago. Cuánto pagás en total cada mes lo ves en 💳 Tarjetas y 🧾 Movim.<br />
            Tocá la banda de un mes para {filtroMes ? 'verlo solo a él, o la flechita ▾ para plegarlo' : 'plegarlo — queda así para la próxima'}.
          </p>
        </div>
      )}

      {selected && (
        <ComprobanteModal comprobante={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
