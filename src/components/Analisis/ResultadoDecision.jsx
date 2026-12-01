// src/components/Analisis/ResultadoDecision.jsx
//
// v2.690.0: 🧠 LO QUE PASA SI HACÉS LA COMPRA.
//
// Dibuja lo que calculó `analizarCompra` (utils/decidir.js). Acá no se cuenta
// plata: cada número llega hecho, y cada bloque dice si es un dato real, una
// estimación o una simulación.
//
// ⚠️ El tono es el de un asistente, no el de una autoridad: dice cuánto cambia
// cada cosa y por qué, nunca "no compres". Por eso el cierre se llama
// "Lectura financiera" y no "Conclusión".

export const NIVELES = {
  bajo:     { icono: '🟢', label: 'Impacto bajo',     clase: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  moderado: { icono: '🟡', label: 'Impacto moderado', clase: 'bg-amber-50 border-amber-200 text-amber-800' },
  alto:     { icono: '🔴', label: 'Impacto alto',     clase: 'bg-rose-50 border-rose-200 text-rose-800' },
}

// v2.691.0: las tres, con su definición en el `title`, y aplicadas igual en
// todos los bloques: lo que está CARGADO es dato real; lo que sale de un
// promedio o de un supuesto es estimación; lo que incluye la compra que estás
// evaluando es simulación. Una simulación nunca se tiene que leer como deuda.
const FUENTES = {
  real:     { label: 'dato real',  clase: 'bg-gray-100 text-gray-600', title: 'Información cargada en la app' },
  estimado: { label: 'estimación', clase: 'bg-blue-50 text-blue-700', title: 'Sale de promedios o de un supuesto (que pagás cada resumen, cómo imputa el banco)' },
  simulado: { label: 'simulación', clase: 'bg-brand-50 text-brand-700', title: 'Incluye la compra que estás evaluando: todavía no existe' },
  // v2.692.0: lo que cargaste en el plan del mes (Sobrante): no pasó, lo decidiste
  planificado: { label: 'planificado', clase: 'bg-purple-50 text-purple-700', title: 'Lo que cargaste en el plan del mes: todavía no pasó' },
}

export function Fuente({ tipo }) {
  const f = FUENTES[tipo]
  if (!f) return null
  return <span title={f.title} className={`text-nota font-semibold rounded px-1.5 py-0.5 whitespace-nowrap ${f.clase}`}>{f.label}</span>
}

function Bloque({ titulo, fuente, children }) {
  return (
    <section className="card p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-cuerpo font-semibold text-gray-900">{titulo}</h3>
        {fuente && <Fuente tipo={fuente} />}
      </div>
      {children}
    </section>
  )
}

/** Dos números lado a lado: antes → después. */
function AntesDespues({ label, antes, despues, malo = 'sube' }) {
  const sube = despues > antes + 0.5
  const baja = despues < antes - 0.5
  const color = (malo === 'sube' ? sube : baja) ? 'text-rose-700' : (sube || baja) ? 'text-emerald-700' : 'text-gray-900'
  return (
    <div className="rounded-lg bg-gray-50 px-2.5 py-2 min-w-0">
      <p className="text-nota text-gray-500 uppercase tracking-wide truncate">{label}</p>
      <p className="text-aux text-gray-500 tabular-nums">Hoy {antes.texto} <span className="text-nota">· dato real</span></p>
      <p className={`text-cuerpo font-bold tabular-nums ${color}`}>Con la compra {despues.texto}</p>
    </div>
  )
}

function BarraUso({ pct, clase }) {
  return (
    <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
      <div className={`h-full rounded-full ${clase}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  )
}

/**
 * v2.692.0: la compra contra la CAJA del mes (Sobrante): cuánta plata libre te
 * queda, no solo cómo queda la tarjeta. `libre` = { x: compraDeDecidir, sinPlan }.
 */
function EnLaCaja({ libre, fmt }) {
  if (!libre) return null
  const signo = (v) => (v < 0 ? `−${fmt(-v)}` : fmt(v))
  if (libre.sinPlan) {
    return (
      <Bloque titulo="💰 Tu dinero libre del mes">
        <p className="text-aux text-gray-600">
          Armá el plan en Resumen → 🗓️ Plan del mes y acá te digo cuánto baja tu dinero libre con esta compra.
        </p>
      </Bloque>
    )
  }
  const x = libre.x
  if (!x) return null
  return (
    <Bloque titulo="💰 Tu dinero libre del mes" fuente="simulado">
      {x.ahora !== x.antes ? (
        <p className="text-aux text-gray-700 leading-relaxed">
          Tu dinero libre proyectado pasaría de <strong>{signo(x.antes)}</strong> a <strong>{signo(x.ahora)}</strong>.
        </p>
      ) : (
        <p className="text-aux text-gray-700 leading-relaxed">
          Este mes no cambia: te siguen quedando <strong>{signo(x.antes)}</strong> libres. La compra se paga en resúmenes que vienen.
        </p>
      )}
      {x.proximos != null && (
        <p className="text-aux text-gray-700 leading-relaxed">
          En los meses que pague, si se parecen a este, te quedarían unos <strong>{signo(x.proximos)}</strong> libres. <Fuente tipo="estimado" />
        </p>
      )}
      <p className="text-aux font-semibold text-gray-800">{x.icono} {x.label}: {x.texto}.</p>
      <p className="text-nota text-gray-500">Margen de seguridad: {fmt(x.margen)} · según tu 🗓️ Plan del mes <Fuente tipo="planificado" /></p>
    </Bloque>
  )
}

/** v2.693.0: la compra contra el objetivo del 🧠 Plan de salida. Informa, no prohíbe. */
function ContraObjetivo({ objetivo }) {
  if (!objetivo) return null
  return (
    <Bloque titulo="🧹 Tu objetivo: normalizar las tarjetas">
      <p className={`text-aux leading-relaxed ${objetivo.nivel === 'atencion' ? 'text-amber-900' : 'text-gray-700'}`}>{objetivo.texto}</p>
      {objetivo.nota && <p className="text-nota text-gray-500">{objetivo.nota}</p>}
    </Bloque>
  )
}

export default function ResultadoDecision({ a, fmt, mesLabel, libre = null, objetivoSalida = null }) {
  const n = NIVELES[a.nivel] || NIVELES.bajo
  const c = a.compra
  const t = a.tarjeta
  const esTarjeta = c.medio === 'tarjeta'
  const ad = (v) => ({ valor: v, texto: fmt(v) })
  const conCuotas = a.proyeccion.filter(p => p.nueva > 0 || p.liberaEnSiguiente > 0 || p.actual > 0)

  return (
    <div className="space-y-3">
      {/* ── 🧠 DECISIÓN FINANCIERA ── */}
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-brand-700 text-white p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-nota uppercase tracking-wide opacity-80 font-semibold">🧠 Decisión financiera</p>
            <p className="text-3xl font-bold tabular-nums leading-tight mt-0.5">{fmt(c.precio)}</p>
            {c.que && <p className="text-aux opacity-90 truncate">{c.que}</p>}
          </div>
          <Fuente tipo="simulado" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white/15 px-2.5 py-2 min-w-0">
            <p className="text-nota uppercase opacity-80">Financiación</p>
            <p className="text-cuerpo font-bold truncate">{esTarjeta ? (c.cuotas === 1 ? '1 pago' : `${c.cuotas} cuotas`) : 'Contado'}</p>
          </div>
          <div className="rounded-xl bg-white/15 px-2.5 py-2 min-w-0">
            <p className="text-nota uppercase opacity-80">Cuota</p>
            <p className="text-cuerpo font-bold tabular-nums truncate">{fmt(c.cuota)}</p>
          </div>
          <div className="rounded-xl bg-white/15 px-2.5 py-2 min-w-0">
            <p className="text-nota uppercase opacity-80">Costo total</p>
            <p className="text-cuerpo font-bold tabular-nums truncate">{c.costoConocido ? fmt(c.total) : 'sin dato'}</p>
          </div>
        </div>
        <div className={`rounded-xl border px-3 py-2 ${n.clase}`}>
          <p className="text-cuerpo font-bold">{n.icono} {n.label}{a.costoAlto && <span className="ml-2">· ⚠️ Costo financiero alto</span>}</p>
          {a.razones.length > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {a.razones.map(r => <li key={r.id} className="text-aux">· {r.texto}</li>)}
            </ul>
          ) : (
            <p className="text-aux mt-0.5">Ninguna de las reglas de impacto se activa con esta compra{a.faltantes.length ? ', con los datos que hay' : ''}.</p>
          )}
        </div>
      </section>

      {/* ── ⚡ IMPACTO RÁPIDO — v2.691.0: lo esencial, para leer en cinco segundos ── */}
      <section className="card p-3" aria-label="Impacto rápido">
        <p className="text-nota text-gray-500 uppercase tracking-wide font-semibold mb-1.5">⚡ Impacto rápido</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {[
            ['💰 Costo', c.costoConocido ? fmt(c.total) : 'sin dato'],
            ['💳 Cuota', esTarjeta ? `${fmt(c.cuota)}${c.cuotas > 1 ? '/mes' : ''}` : fmt(c.total)],
            t?.hayLimite && ['📈 Límite', `${t.antes.pct}% → ${t.despues.pct}%`],
            t?.hayLimite && ['💵 Disponible', `${fmt(t.antes.disponible)} → ${fmt(t.despues.disponible)}`],
            a.caja && ['💵 En cuentas', `${fmt(a.caja.antes)} → ${fmt(a.caja.despues)}`],
            esTarjeta && ['📅 Duración', c.cuotas === 1 ? '1 resumen' : `${c.cuotas} meses`],
            a.primerPago && ['🧾 Primer pago', mesLabel(a.primerPago)],
            a.objetivo && [`🎯 Objetivo ${fmt(a.objetivo.objetivo)}/mes`, `${mesLabel(a.objetivo.llegaAntes)} → ${mesLabel(a.objetivo.llegaDespues)}`],
          ].filter(Boolean).map(([k, v]) => (
            <div key={k} className="rounded-lg bg-gray-50 px-2 py-1.5 min-w-0">
              <p className="text-nota text-gray-500 truncate">{k}</p>
              <p className="text-aux font-bold text-gray-900 tabular-nums break-words">{v}</p>
            </div>
          ))}
        </div>
      </section>

      <EnLaCaja libre={libre} fmt={fmt} />
      <ContraObjetivo objetivo={objetivoSalida} />

      {/* ── 💳 IMPACTO EN LA TARJETA ── */}
      {t && (
        <Bloque titulo={`💳 Impacto en ${t.nombre}`} fuente="simulado">
          {t.hayLimite ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <AntesDespues label="Disponible" antes={ad(t.antes.disponible)} despues={ad(t.despues.disponible)} malo="baja" />
                <AntesDespues label="Deuda de la tarjeta" antes={ad(t.antes.deuda)} despues={ad(t.despues.deuda)} />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-aux text-gray-600">
                  <span>Uso del límite ({fmt(t.limite)})</span>
                  <span className="tabular-nums"><span className="text-gray-500">{t.antes.pct}% →</span> <strong className="text-gray-900">{t.despues.pct}%</strong></span>
                </div>
                <BarraUso pct={t.despues.pct} clase={t.despues.pct >= 90 ? 'bg-rose-500' : t.despues.pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'} />
              </div>
              {t.noAlcanza && <p className="text-aux text-rose-700 font-semibold">⚠️ La compra supera el disponible: el banco la rechazaría.</p>}
            </>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              <AntesDespues label="Deuda de la tarjeta" antes={ad(t.antes.deuda)} despues={ad(t.despues.deuda)} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <AntesDespues label={`Compromiso · ${mesLabel(a.compromiso.mes)}`} antes={ad(a.compromiso.antes)} despues={ad(a.compromiso.despues)} />
            <div className="rounded-lg bg-gray-50 px-2.5 py-2 min-w-0">
              <p className="text-nota text-gray-500 uppercase tracking-wide">Deuda nueva</p>
              <p className="text-cuerpo font-bold text-rose-700 tabular-nums">+{fmt(t.aumentoDeuda)}</p>
              <p className="text-aux text-gray-500">+{fmt(a.compromiso.aumento)} el próximo mes</p>
            </div>
          </div>
          {/* ── El vencimiento: con los cierres reales de la tarjeta ── */}
          {t.vencimiento.mes && (
            <p className={`text-aux rounded-lg px-2.5 py-2 ${t.vencimiento.esElProximo ? 'bg-amber-50 text-amber-900' : 'bg-blue-50 text-blue-900'}`}>
              {t.vencimiento.esElProximo
                ? <>⚠️ Entra en el próximo resumen (cierra el {t.vencimiento.cierre || '—'}, vence el {t.vencimiento.vence || '—'}): ese pago pasaría de <strong>{fmt(t.vencimiento.antes)}</strong> a <strong>{fmt(t.vencimiento.despues)}</strong>.</>
                : <>ℹ️ Probablemente impacte en el resumen siguiente, el de <strong>{mesLabel(t.vencimiento.mes)}</strong>{t.vencimiento.vence ? ` (vence el ${t.vencimiento.vence})` : ''}: ese pago pasaría de {fmt(t.vencimiento.antes)} a {fmt(t.vencimiento.despues)}.</>}
            </p>
          )}
        </Bloque>
      )}

      {/* ── Lo que no va a tarjeta: la caja ── */}
      {a.caja && (
        <Bloque titulo="💵 Impacto en tus cuentas" fuente="simulado">
          <div className="grid grid-cols-2 gap-2">
            <AntesDespues label="Plata en cuentas" antes={ad(a.caja.antes)} despues={ad(a.caja.despues)} malo="baja" />
            <div className="rounded-lg bg-gray-50 px-2.5 py-2">
              <p className="text-nota text-gray-500 uppercase tracking-wide">Se lleva</p>
              <p className="text-cuerpo font-bold tabular-nums">{a.caja.pct != null ? `${a.caja.pct}%` : '—'}</p>
              <p className="text-aux text-gray-500">de lo que tenés hoy</p>
            </div>
          </div>
          <p className="text-aux text-gray-600">No agrega cuotas ni toca el compromiso de tus tarjetas.</p>
        </Bloque>
      )}

      {/* ── 📅 PRÓXIMOS MESES ── */}
      {esTarjeta && t && conCuotas.length > 0 && (
        <Bloque titulo="📅 Próximos meses" fuente="simulado">
          <p className="text-aux text-gray-600">
            {c.cuotas > 1
              ? <>Esta compra no cuesta {fmt(c.cuota)} hoy: te agrega <strong>{fmt(c.cuota)} por mes durante {c.cuotas} meses</strong>.</>
              : <>Entra entera en un resumen.</>}
          </p>
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-aux tabular-nums">
              <thead>
                <tr className="text-nota text-gray-500 uppercase">
                  <th className="text-left font-semibold px-1 py-1">Mes</th>
                  <th className="text-right font-semibold px-1 py-1" title="Cuotas ya cargadas: dato real">Ya tenías</th>
                  <th className="text-right font-semibold px-1 py-1">Compra</th>
                  <th className="text-right font-semibold px-1 py-1">Total</th>
                  <th className="text-right font-semibold px-1 py-1" title="Contra lo que pagás el próximo resumen hoy">vs hoy</th>
                </tr>
              </thead>
              <tbody>
                {conCuotas.map(p => (
                  <tr key={p.mes} className={`border-t border-gray-100 ${p.nueva > 0 ? '' : 'text-gray-500'}`}>
                    <td className="px-1 py-1.5 capitalize whitespace-nowrap">
                      {mesLabel(p.mes).split(' de ')[0]}
                      {p.liberaEnSiguiente > 0 && (
                        <span className="block text-nota text-emerald-700 normal-case">🔓 termina un plan: se liberan {fmt(p.liberaEnSiguiente)}</span>
                      )}
                    </td>
                    <td className="px-1 py-1.5 text-right">{fmt(p.actual)}</td>
                    <td className="px-1 py-1.5 text-right text-brand-700">{p.nueva > 0 ? `+${fmt(p.nueva)}` : '—'}</td>
                    <td className="px-1 py-1.5 text-right font-bold text-gray-900">{fmt(p.total)}</td>
                    <td className={`px-1 py-1.5 text-right font-semibold ${p.vsHoy > 0 ? 'text-rose-700' : p.vsHoy < 0 ? 'text-emerald-700' : 'text-gray-500'}`}>
                      {p.vsHoy > 0 ? '+' : p.vsHoy < 0 ? '−' : ''}{fmt(Math.abs(p.vsHoy))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.liberaciones.length > 0 && c.cuotas > 1 && (
            <p className="text-aux text-emerald-800 bg-emerald-50 rounded-lg px-2.5 py-2">
              🔓 Aunque la compra agrega {fmt(c.cuota)} por mes, en {mesLabel(a.liberaciones[0].mes).split(' de ')[0]} se liberan {fmt(a.liberaciones[0].monto)} de otros planes:
              desde ahí el cambio contra hoy es de {(() => {
                const fila = a.proyeccion.find(p => p.mes === a.liberaciones[0].mes)
                const v = fila ? fila.vsHoy : 0
                return `${v > 0 ? '+' : v < 0 ? '−' : ''}${fmt(Math.abs(v))} por mes`
              })()}.
            </p>
          )}
        </Bloque>
      )}

      {/* ── 💰 COSTO ── */}
      {esTarjeta && (
        <Bloque titulo="💰 Costo real" fuente={c.costoConocido ? 'real' : null}>
          {c.costoConocido ? (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-gray-50 px-2.5 py-2 min-w-0">
                <p className="text-nota text-gray-500 uppercase">Contado</p>
                <p className="text-cuerpo font-bold tabular-nums truncate">{fmt(c.precio)}</p>
              </div>
              <div className="rounded-lg bg-gray-50 px-2.5 py-2 min-w-0">
                <p className="text-nota text-gray-500 uppercase">Financiado</p>
                <p className="text-cuerpo font-bold tabular-nums truncate">{fmt(c.total)}</p>
              </div>
              <div className={`rounded-lg px-2.5 py-2 min-w-0 ${c.recargo > 0 ? 'bg-rose-50' : 'bg-emerald-50'}`}>
                <p className="text-nota text-gray-500 uppercase">Costo financiero</p>
                <p className={`text-cuerpo font-bold tabular-nums truncate ${c.recargo > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {c.recargo > 0 ? `+${fmt(c.recargo)}` : fmt(0)}
                </p>
                {c.recargo > 0 && <p className="text-nota text-rose-700">{c.recargoPct}% más que contado</p>}
              </div>
            </div>
          ) : (
            <p className="text-aux text-gray-600">ℹ️ No tengo información suficiente para calcular el costo financiero exacto de esta financiación. Si sabés cuánto pagás en total, elegí "Con interés" y cargalo.</p>
          )}
        </Bloque>
      )}

      {/* ── 🎯 OBJETIVO ── */}
      {esTarjeta && (
        <Bloque titulo="🎯 Impacto sobre tu objetivo" fuente={a.objetivo ? 'simulado' : null}>
          {a.objetivo ? (
            <>
              <p className="text-aux text-gray-600">Objetivo: pagar como máximo <strong>{fmt(a.objetivo.objetivo)}</strong> por mes de tarjetas.</p>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-gray-50 px-2.5 py-2">
                  <p className="text-nota text-gray-500 uppercase">Sin la compra llegás</p>
                  <p className="text-cuerpo font-bold capitalize">{mesLabel(a.objetivo.llegaAntes)}</p>
                </div>
                <div className={`rounded-lg px-2.5 py-2 ${a.objetivo.retraso > 0 ? 'bg-rose-50' : 'bg-emerald-50'}`}>
                  <p className="text-nota text-gray-500 uppercase">Con la compra</p>
                  <p className="text-cuerpo font-bold capitalize">{mesLabel(a.objetivo.llegaDespues)}</p>
                  <p className={`text-aux ${a.objetivo.retraso > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {a.objetivo.retraso > 0 ? `${a.objetivo.retraso} ${a.objetivo.retraso === 1 ? 'mes' : 'meses'} después` : 'no cambia'}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <p className="text-aux text-gray-600">No tenés cargado un objetivo mensual para tus tarjetas. Se carga en 📊 Estado → 🧠 Plan, y con eso te digo cuánto lo corre cada compra.</p>
          )}
        </Bloque>
      )}

      {/* ── 📐 CAPACIDAD DE PAGO ──
          v2.691.0: dos números, cada uno con su mes. El del próximo resumen es
          el mismo "% comprometido" de 📊 Estado; si la compra empieza a pagarse
          un resumen más tarde no lo toca, y por eso está también el mes más
          cargado mientras dura la compra, que es el que la mide. */}
      {a.capacidad && (
        <Bloque titulo="📐 Capacidad de pago" fuente="estimado">
          <p className="text-aux text-gray-600">Lo que entra por mes, promedio de los últimos meses: <strong>{fmt(a.capacidad.ingreso)}</strong>. Cada % es cuánto de eso se llevan las tarjetas ese mes.</p>
          {[
            { id: 'proximo', titulo: `Próximo resumen · ${mesLabel(a.capacidad.proximo.mes)}`, x: a.capacidad.proximo,
              nota: a.capacidad.proximo.antes.pct === a.capacidad.proximo.despues.pct && a.capacidad.pico ? 'la compra no entra en este resumen' : 'es el "% comprometido" de 📊 Estado' },
            a.capacidad.pico && { id: 'pico', titulo: `Mes más cargado con la compra · ${mesLabel(a.capacidad.pico.mes)}`, x: a.capacidad.pico, nota: 'el que mide esta compra' },
          ].filter(Boolean).map(({ id, titulo, x, nota }) => (
            <div key={id} className="rounded-lg bg-gray-50 px-2.5 py-2 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-aux font-semibold text-gray-800 min-w-0">{titulo}</p>
                <p className="text-cuerpo font-bold tabular-nums whitespace-nowrap">
                  <span className="text-gray-500 font-semibold">{x.antes.pct}% →</span>{' '}
                  <span className={x.despues.pct > x.antes.pct ? 'text-rose-700' : 'text-gray-900'}>{x.despues.pct}%</span>
                </p>
              </div>
              <BarraUso pct={x.despues.pct} clase={x.despues.pct > 40 ? 'bg-rose-500' : x.despues.pct > 30 ? 'bg-amber-500' : 'bg-emerald-500'} />
              <p className="text-nota text-gray-500">{fmt(x.antes.cuota)} → {fmt(x.despues.cuota)} · {x.despues.tramo} · {nota}</p>
            </div>
          ))}
          <p className="text-aux text-gray-600">Margen en {mesLabel(a.capacidad.margenMes)}: <strong className={a.capacidad.margen < 0 ? 'text-rose-700' : 'text-emerald-700'}>{fmt(a.capacidad.margen)}</strong> de lo que entra, después de las tarjetas.</p>
        </Bloque>
      )}

      {/* ── 💡 LECTURA FINANCIERA — v2.691.0: A hoy · B meses · C compensa · D objetivo ── */}
      <section className="card p-3.5 border-l-4 border-brand-500 space-y-2.5">
        <h3 className="text-cuerpo font-semibold text-gray-900">💡 Lectura financiera</h3>
        {(a.lecturaPorTema || [{ id: 'todo', titulo: '', lineas: a.lectura }]).map((g, i) => (
          <div key={g.id} className="space-y-1">
            {g.titulo && <p className="text-nota text-brand-700 uppercase tracking-wide font-semibold">{String.fromCharCode(65 + i)}. {g.titulo}</p>}
            {g.lineas.map((l, k) => <p key={k} className="text-cuerpo text-gray-700 leading-relaxed">{l}</p>)}
          </div>
        ))}
        {esTarjeta && t && (
          <p className="text-aux text-gray-600">🔀 También podés comparar abajo qué pasa si esperás un mes, si pagás primero parte de la deuda o si cambiás la cantidad de cuotas.</p>
        )}
        <p className="text-aux text-gray-500">La decisión es tuya: esto muestra qué cambia si la hacés.</p>
      </section>

      {a.faltantes.length > 0 && (
        <section className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5 space-y-0.5">
          <p className="text-aux font-semibold text-gray-700">ℹ️ Lo que no sé (el cálculo es aproximado en esto)</p>
          {a.faltantes.map((f, i) => <p key={i} className="text-aux text-gray-600">· {f}</p>)}
        </section>
      )}
    </div>
  )
}
