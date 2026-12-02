// src/paginas/PanelInicio.jsx
// Analisador: "Tu tarjeta en 10 segundos". La pantalla de entrada. Contesta cinco preguntas
// —cuánto pago y cuándo, cuándo me libero, cuánto debo, cuándo conviene comprar, en qué se me va—
// y todos sus números salen de `panelDelMes` (utils/panelInicio.js). Acá no se calcula nada.
import { useMemo, useState } from 'react'
import { useCuentas } from '../context/CuentasContext'
import { useDirectorio } from '../context/DirectorioContext'
import { useCategorias } from '../context/CategoriasContext'
import { useOcultarSaldos, enmascarar } from '../hooks/useOcultarSaldos'
import { formatMonto } from '../utils/dinero'
import { mesLabel } from '../utils/tarjetas'
import { mesCortoKey } from '../utils/fechasMes'
import { panelDelMes, vencimientoDelMes, categoriasDelMes } from '../utils/panelInicio'
import { cuotasContraInflacion } from '../utils/cuotasInflacion'
import { suscripcionesDe } from '../utils/suscripciones'
import { proyeccion } from '../utils/proyeccionTarjetas'
import { useRecordado } from '../hooks/useRecordado'
import { sumarMeses } from '../utils/tarjetas'
import { useHogar } from '../context/HogarContext'
import { useIPCAutomatico } from '../hooks/useIPCAutomatico'

const conMayuscula = (s) => { const x = String(s || ''); return x.charAt(0).toUpperCase() + x.slice(1) }
const mesLargo = (k) => conMayuscula(mesLabel(k))
const dia = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—'
const enDias = (n) => n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`

function Bloque({ icono, titulo, sub, children, accion = null }) {
  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-cuerpo font-semibold text-gray-900">{icono} {titulo}</h2>
          {sub && <p className="text-aux text-gray-500">{sub}</p>}
        </div>
        {accion}
      </div>
      {children}
    </section>
  )
}

export default function PanelInicio({ onIr, onNuevaTarjeta, onEmpezarConPdf }) {
  const { cuentas = [] } = useCuentas() || {}
  const dir = useDirectorio()
  const { categorias = [] } = useCategorias() || {}
  const { oculto } = useOcultarSaldos()
  const comprobantes = dir?.comprobantes || []
  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const p = useMemo(() => panelDelMes(tarjetas, comprobantes), [tarjetas, comprobantes])
  // 📈 el IPC del INDEC: se completa solo (una vez por día, solo los meses que falten)
  const { hogar } = useHogar() || {}
  const indices = hogar?.inflacionIPC || {}
  const mesesIPC = useMemo(() => Array.from({ length: 12 }, (_, i) => sumarMeses(p.mes, -(i + 1))), [p.mes])
  useIPCAutomatico(mesesIPC)
  const inf = useMemo(() => cuotasContraInflacion(tarjetas, comprobantes, indices), [tarjetas, comprobantes, indices])
  const sus = useMemo(() => suscripcionesDe(tarjetas, comprobantes), [tarjetas, comprobantes])
  // 📅 Lo que viene: comprometido + estimado según los últimos 3 / 6 / 12 resúmenes
  const [historia, setHistoria] = useRecordado('analisador_historia', 3)
  const [soloComprometido, setSoloComprometido] = useRecordado('analisador_solo_comprometido', false)
  // UN mes elegido para todo el Inicio: las flechas de arriba y las barras de "Lo que viene" lo mueven,
  // y el recuadro, el detalle del mes y "En qué se te va" lo siguen (0 = el resumen de ahora)
  const [off, setOff] = useState(0)
  const proy = useMemo(() => proyeccion(tarjetas, comprobantes, indices, { historia: Number(historia) || 3, horizonte: soloComprometido ? 12 : 6 }),
    [tarjetas, comprobantes, indices, historia, soloComprometido])
  const maxOff = Math.max(0, proy.meses.length - 1)
  const mesSel = sumarMeses(p.mes, Math.min(off, maxOff))
  const mesProy = proy.meses.find(x => x.mes === mesSel) || null
  const vSel = useMemo(() => vencimientoDelMes(tarjetas, comprobantes, mesSel), [tarjetas, comprobantes, mesSel])
  const catSel = useMemo(() => categoriasDelMes(tarjetas, comprobantes, mesSel), [tarjetas, comprobantes, mesSel])
  const fmt = (m) => oculto ? enmascarar(formatMonto(m, 'ARS')) : formatMonto(m, 'ARS')
  const nombreCat = (v) => categorias.find(c => c.value === v)?.label || (v === 'otro' ? '📌 Sin categoría' : v)

  // ── Sin tarjetas: la bienvenida ──
  if (!p.hayDatos) {
    return (
      <div className="card p-6 text-center space-y-3" data-panel-vacio>
        <div className="text-5xl">💳</div>
        <h2 className="text-titulo font-semibold text-gray-900">Tus tarjetas, claras en 10 segundos</h2>
        <p className="text-aux text-gray-600 leading-relaxed">
          Cuánto pagás este mes, cuándo te liberás de las cuotas, cuál es el mejor día para comprar
          y en qué se te va la plata.
        </p>
        <button onClick={onEmpezarConPdf} className="btn-primary w-full justify-center" data-empezar-pdf>
          📥 Empezar con el PDF de mi resumen
        </button>
        <p className="text-nota text-gray-500">
          Subí el último resumen que te mandó el banco: armamos tu tarjeta con todas sus cuotas en segundos.
          El PDF se lee en tu teléfono, no se sube a ningún lado.
        </p>
        <button onClick={onNuevaTarjeta} className="w-full py-2 text-aux font-semibold text-brand-700">
          o cargá la tarjeta a mano
        </button>
      </div>
    )
  }

  const proxLib = p.liberaciones.slice(0, 3)

  return (
    <div className="space-y-4" data-panel-inicio>
      {/* 1. EL MES ELEGIDO (con la barra de meses) */}
      <div className="w-full text-left rounded-2xl p-4 text-white shadow-lg"
           style={{ background: 'linear-gradient(135deg, #6d28d9 0%, #0f172a 140%)' }} data-panel-mes>
        <div className="flex items-center justify-between gap-2" data-barra-meses-inicio>
          <button type="button" onClick={() => setOff(o => Math.max(0, o - 1))} disabled={off === 0} aria-label="Mes anterior"
                  className="w-10 h-10 rounded-xl bg-white/15 text-titulo disabled:opacity-30">‹</button>
          <div className="text-center min-w-0">
            <p className="text-cuerpo font-semibold truncate">{mesLargo(mesSel)}</p>
            <p className="text-nota opacity-75">{off === 0 ? 'el resumen de ahora' : off === 1 ? 'el próximo resumen' : `dentro de ${off} meses`}</p>
          </div>
          <button type="button" onClick={() => setOff(o => Math.min(maxOff, o + 1))} disabled={off >= maxOff} aria-label="Mes siguiente"
                  className="w-10 h-10 rounded-xl bg-white/15 text-titulo disabled:opacity-30">›</button>
        </div>
        {off > 0 && mesProy ? (<>
          <p className="text-aux uppercase tracking-widest opacity-75 mt-3">💳 {soloComprometido ? 'Ya comprometido' : 'Pagarías'} · {mesLargo(mesSel)}</p>
          <p className="text-4xl font-bold leading-none mt-1.5 tabular-nums">{soloComprometido ? '' : '~'}{fmt(soloComprometido ? mesProy.comprometido : mesProy.total)}</p>
          {!soloComprometido && mesProy.estimado > 0 && (
            <p className="text-aux opacity-85 mt-2">{fmt(mesProy.comprometido)} ya comprometido + ~{fmt(mesProy.estimado)} si seguís como venís</p>
          )}
          <p className="text-aux opacity-85 mt-1">
            {vSel ? <>📅 Vence el {dia(vSel.vence)} · {vSel.nombre}</> : mesProy.comprometido > 0 ? '📅 Sin día de vencimiento cargado' : 'Todavía no hay nada cargado para este resumen'}
          </p>
        </>) : (<>
        <p className="text-aux uppercase tracking-widest opacity-75 mt-3">💳 Este mes pagás · {mesLargo(p.mes)}</p>
        <p className="text-4xl font-bold leading-none mt-1.5 tabular-nums">{fmt(p.aPagar)}</p>
        <p className="text-aux opacity-85 mt-2">
          {p.proximoVencimiento
            ? <>📅 Vence {enDias(p.proximoVencimiento.diasParaVencer)} · {p.proximoVencimiento.nombre}, el {dia(p.proximoVencimiento.vence)}</>
            : p.porTarjeta.some(t => t.total > 0 && !t.vence)
              ? <>📅 Cargá el día de vencimiento de {p.porTarjeta.filter(t => t.total > 0 && !t.vence).map(t => t.nombre).join(', ')} (⚙️ en la tarjeta)</>
              : p.aPagar > 0 ? 'Este resumen ya venció' : 'Nada para pagar en este resumen'}
        </p>
        {p.porTarjeta.length > 1 && (
          <div className="flex gap-1.5 mt-3 overflow-x-auto -mx-1 px-1 pb-0.5">
            {p.porTarjeta.map(t => (
              <span key={t.id} className="flex-shrink-0 rounded-lg bg-white/15 px-2.5 py-1.5 text-nota">
                {t.icono || '💳'} {t.nombre} · <strong>{fmt(t.total)}</strong>{t.vence ? ` · ${dia(t.vence)}` : ''}
              </span>
            ))}
          </div>
        )}
        </>)}
        <button type="button" onClick={() => onIr('tarjetas')} className="mt-3 text-aux font-semibold text-white/90 py-1">Ver mis tarjetas ›</button>
      </div>

      {!p.hayMovimientos && (
        <div className="card p-4 text-center space-y-2" data-panel-sin-movs>
          <p className="text-cuerpo font-semibold text-gray-900">Todavía no hay compras</p>
          <p className="text-aux text-gray-600">Cargá tus compras o importá el PDF de tu último resumen para ver todo esto con tus números.</p>
          <button onClick={onEmpezarConPdf} className="btn-primary w-full justify-center">📥 Importar el PDF del resumen</button>
          <button onClick={() => onIr('tarjetas')} className="w-full py-2 text-aux font-semibold text-brand-700">o cargá una compra a mano</button>
        </div>
      )}

      {/* 2 y 3. LO QUE VIENE: comprometido + estimado (y cuándo te liberás) */}
      {p.hayMovimientos && (() => {
        const ms = proy.meses
        const max = Math.max(1, ...ms.map(x => soloComprometido ? x.comprometido : x.total))
        const elegido = ms.find(x => x.mes === mesSel) || null
        const aprox = proy.historia.conDatos < proy.historia.pedida
        return (
          <Bloque icono="📅" titulo="Lo que viene"
                  sub={soloComprometido
                    ? <>Solo lo que ya está cargado · debés <strong className="text-gray-800">{fmt(p.deudaTotal)}</strong> en cuotas
                        {p.libreDelTodo ? <> · sin cuotas desde <strong className="text-gray-800">{mesLargo(p.libreDelTodo)}</strong></> : null}</>
                    : <>Si seguís gastando como en los últimos {proy.historia.pedida} meses
                        {proy.mensualInflacion != null ? ` (con ${String(proy.mensualInflacion).replace('.', ',')}% de inflación por mes)` : ''}</>}>
            <div className="flex flex-wrap items-center gap-1.5" data-proyeccion-controles>
              {!soloComprometido && [3, 6, 12].map(n => (
                <button key={n} onClick={() => setHistoria(n)} aria-pressed={Number(historia) === n} data-historia={n}
                        className={`px-2.5 py-2 rounded-full text-nota font-semibold border ${Number(historia) === n
                          ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 border-gray-200'}`}>
                  {n} meses
                </button>
              ))}
              <button onClick={() => { setSoloComprometido(v => !v); setOff(0) }} aria-pressed={!!soloComprometido} data-solo-comprometido
                      className={`ml-auto px-2.5 py-2 rounded-full text-nota font-semibold border ${soloComprometido
                        ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                {soloComprometido ? '✓ ' : ''}Solo lo comprometido
              </button>
            </div>
            <div className="flex items-end gap-1 h-32" data-curva>
              {ms.map((x, i) => {
                const hC = Math.round(x.comprometido / max * 100)
                const hE = soloComprometido ? 0 : Math.round(x.estimado / max * 100)
                const activo = elegido?.mes === x.mes
                return (
                  <button key={x.mes} type="button" onClick={() => setOff(i)} data-mes-proy={x.mes}
                          className="flex-1 flex flex-col items-center justify-end h-full min-w-0"
                          title={`${mesLargo(x.mes)}: ${fmt(soloComprometido ? x.comprometido : x.total)}`}>
                    {hE > 0 && (
                      <div className={`w-full rounded-t ${activo ? 'ring-2 ring-brand-400' : ''}`}
                           style={{ height: `${hE}%`, background: 'repeating-linear-gradient(135deg, #ddd6fe 0 5px, #ede9fe 5px 10px)' }} />
                    )}
                    <div className={`w-full ${hE > 0 ? '' : 'rounded-t'} ${i === 0 ? 'bg-brand-600' : 'bg-brand-400'} ${activo && !hE ? 'ring-2 ring-brand-400' : ''}`}
                         style={{ height: `${Math.max(x.comprometido > 0 ? 3 : 0, hC)}%` }} />
                    <span className={`text-nota mt-1 truncate ${activo ? 'font-bold text-gray-900' : 'text-gray-500'}`}>{mesCortoKey(x.mes)}</span>
                  </button>
                )
              })}
            </div>
            {!soloComprometido && (
              <div className="flex items-center gap-3 text-nota text-gray-500">
                <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm bg-brand-400" /> comprometido</span>
                <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: 'repeating-linear-gradient(135deg, #ddd6fe 0 3px, #ede9fe 3px 6px)' }} /> estimado</span>
              </div>
            )}
            {elegido && (
              <div className="rounded-xl bg-gray-50 p-3" data-proy-detalle>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-aux font-semibold text-gray-900">{mesLargo(elegido.mes)}</span>
                  <span className="text-cuerpo font-bold text-gray-900 tabular-nums">~{fmt(soloComprometido ? elegido.comprometido : elegido.total)}</span>
                </div>
                <ul className="mt-1.5 space-y-0.5 text-aux text-gray-600">
                  <li className="flex justify-between gap-2"><span>💳 Ya comprometido (cuotas y lo cargado)</span><span className="tabular-nums">{fmt(elegido.comprometido)}</span></li>
                  {!soloComprometido && elegido.estimado > 0 && (<>
                    {elegido.desglose.unPago > 0 && <li className="flex justify-between gap-2"><span>🛒 Compras en 1 pago</span><span className="tabular-nums">{fmt(elegido.desglose.unPago)}</span></li>}
                    {elegido.desglose.suscripciones > 0 && <li className="flex justify-between gap-2"><span>🔁 Suscripciones y débitos</span><span className="tabular-nums">{fmt(elegido.desglose.suscripciones)}</span></li>}
                    {elegido.desglose.cuotasNuevas > 0 && <li className="flex justify-between gap-2"><span>🆕 Cuotas de compras nuevas</span><span className="tabular-nums">{fmt(elegido.desglose.cuotasNuevas)}</span></li>}
                    {elegido.desglose.cargos > 0 && <li className="flex justify-between gap-2"><span>🏦 Intereses y cargos</span><span className="tabular-nums">{fmt(elegido.desglose.cargos)}</span></li>}
                  </>)}
                </ul>
                {!soloComprometido && aprox && (
                  <p className="text-nota text-amber-700 mt-1.5">Proyección aproximada: tenés {proy.historia.conDatos} {proy.historia.conDatos === 1 ? 'mes cargado' : 'meses cargados'} de los {proy.historia.pedida} que pediste.</p>
                )}
              </div>
            )}
            {proxLib.length > 0 && (
              <ul className="divide-y divide-gray-100" data-liberaciones>
                {proxLib.map(l => (
                  <li key={l.mes} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="block text-aux font-semibold text-gray-800">✨ {mesLargo(l.mes)}</span>
                      <span className="block text-nota text-gray-500 truncate">
                        Termina{l.compras.length > 1 ? 'n' : ''}: {l.compras.map(c => c.nombre).join(', ')}
                      </span>
                    </span>
                    <span className="text-aux font-bold text-emerald-700 whitespace-nowrap">+{fmt(l.monto)}/mes</span>
                  </li>
                ))}
              </ul>
            )}
          </Bloque>
        )
      })()}

      {/* 📈 CUOTAS CONTRA LA INFLACIÓN */}
      {inf.planes.length > 0 && (
        <Bloque icono="📈" titulo="Tus cuotas contra la inflación"
                sub={inf.sinIndices ? 'Trayendo la inflación del INDEC…' : `Con la inflación del INDEC y, para lo que viene, la de los últimos ${inf.mesesProyeccion.length} meses (${String(inf.mensualProyectada).replace('.', ',')}% por mes).`}>
          {!inf.sinIndices && (<>
            <div className="rounded-xl bg-emerald-50 p-3" data-inflacion-pendiente>
              <p className="text-aux text-emerald-900">
                Te faltan pagar <strong>{fmt(inf.pendientes.nominal)}</strong> en cuotas. En pesos de hoy son{' '}
                <strong>{fmt(inf.pendientes.real)}</strong>:
              </p>
              <p className="text-titulo font-bold text-emerald-700 mt-0.5">
                la inflación te ahorra {fmt(inf.pendientes.ahorro)} ({String(inf.pendientes.ahorroPct).replace('.', ',')}%)
              </p>
            </div>
            <ul className="divide-y divide-gray-100" data-inflacion-planes>
              {inf.planes.slice(0, 3).map(pl => (
                <li key={pl.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block text-aux font-semibold text-gray-800 truncate">{pl.nombre}</span>
                    <span className="block text-nota text-gray-500">
                      {pl.cuotas} cuotas · pagás {fmt(pl.monto)} · valen {fmt(pl.real)} en pesos de {mesLabel(pl.mesCompra)}
                    </span>
                  </span>
                  <span className="text-aux font-bold text-emerald-700 whitespace-nowrap">−{String(pl.ahorroPct).replace('.', ',')}%</span>
                </li>
              ))}
            </ul>
          </>)}
        </Bloque>
      )}

      {/* 4. EL MEJOR DÍA PARA COMPRAR */}
      {p.mejorDia.some(m => !m.sinFechas) && (
        <Bloque icono="🗓️" titulo="El mejor día para comprar" sub="Comprando justo después del cierre, tenés más días hasta pagar.">
          <ul className="space-y-2.5" data-mejor-dia>
            {p.mejorDia.filter(m => !m.sinFechas).map(m => (
              <li key={m.id} className="rounded-xl bg-gray-50 p-3">
                <p className="text-aux font-semibold text-gray-900">{m.nombre}</p>
                {m.esBuenMomento ? (
                  <p className="text-aux text-emerald-700">✅ Buen momento: si comprás hoy, lo pagás el {dia(m.pagasEl)} ({m.diasSiCompraHoy} días).</p>
                ) : (
                  <>
                    <p className="text-aux text-gray-600">Hoy: lo pagás el {dia(m.pagasEl)} ({m.diasSiCompraHoy} días).</p>
                    <p className="text-aux text-brand-700">
                      💡 Desde el {dia(m.mejorDia)} (cierra {enDias(m.diasParaElCierre)}): lo pagás el {dia(m.pagasElSiEsperas)} · {m.diasSiEsperas} días.
                    </p>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Bloque>
      )}

      {/* 🔁 SUSCRIPCIONES Y AUMENTOS */}
      {sus.lista.length > 0 && (
        <Bloque icono="🔁" titulo="Suscripciones y débitos"
                sub={<>Te cobran <strong className="text-gray-800">{fmt(sus.totalMensual)}</strong> por mes en cosas que se repiten
                  {sus.conAumento.length > 0 ? <> · <span className="text-rose-600 font-semibold">{sus.conAumento.length === 1 ? '1 subió' : `${sus.conAumento.length} subieron`}</span></> : null}</>}>
          <ul className="divide-y divide-gray-100" data-suscripciones>
            {sus.lista.slice(0, 6).map(x => (
              <li key={x.clave} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block text-aux font-semibold text-gray-800 truncate">{x.nombre}</span>
                  <span className="block text-nota text-gray-500">
                    {x.veces > 1 ? `${x.veces} meses seguidos` : 'servicio que suele repetirse'}
                    {x.anterior != null ? ` · antes ${fmt(x.anterior)}` : ''}
                  </span>
                </span>
                <span className="text-aux font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                  {fmt(x.monto)}
                  {x.variacionPct != null && Math.abs(x.variacionPct) >= 5 && (
                    <span className={`ml-1.5 text-nota font-semibold ${x.variacionPct > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {x.variacionPct > 0 ? '▲' : '▼'} {Math.abs(x.variacionPct)}%
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Bloque>
      )}

      {/* 5. EN QUÉ SE TE VA */}
      {catSel.length > 0 && (
        <Bloque icono="🏷️" titulo="En qué se te va" sub={off === 0 ? `El resumen de ${mesLargo(p.mes)}, por categoría` : `Lo ya comprometido para ${mesLargo(mesSel)}, por categoría`}
                accion={<button onClick={() => onIr('movimientos')} className="text-aux font-semibold text-brand-700 py-2 whitespace-nowrap">Ver todo ›</button>}>
          <ul className="space-y-2" data-categorias>
            {catSel.slice(0, 5).map(c => (
              <li key={c.categoria}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-aux text-gray-800 truncate">{nombreCat(c.categoria)}</span>
                  <span className="text-aux font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                    {fmt(c.total)}
                    {c.variacion != null && Math.abs(c.variacion) >= 5 && (
                      <span className={`ml-1.5 text-nota font-semibold ${c.variacion > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {c.variacion > 0 ? '▲' : '▼'} {Math.abs(c.variacion)}%
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-gray-100 mt-1 overflow-hidden">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${c.pct}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Bloque>
      )}

      {/* HERRAMIENTAS */}
      <div className="grid grid-cols-3 gap-2" data-herramientas>
        {[['decidir', '🧠', '¿Me conviene esta compra?'], ['panorama', '📊', 'Estado completo'], ['unpago', '🛒', 'Compras en 1 pago']].map(([id, ic, txt]) => (
          <button key={id} onClick={() => onIr(id)}
                  className="rounded-xl bg-white border border-gray-200 p-3 text-left hover:border-brand-300 transition-colors">
            <span className="block text-titulo">{ic}</span>
            <span className="block text-aux font-semibold text-gray-800 leading-tight mt-1">{txt}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
