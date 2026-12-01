// src/components/Informes/piezasEjecutivas.jsx
//
// v3.25.0: las piezas de pantalla de la LECTURA EJECUTIVA, compartidas entre
// el resumen ejecutivo del hogar (VistaEjecutiva) y el de cada tarjeta
// (Analisis/tarjetas/ResumenEjecutivoTarjeta). Una pieza, todas sus puertas:
// un cambio de diseño acá se ve en los dos.
import { fechaAR } from '../../utils/fechas'

export const TONO_PUNTO = { emerald: 'bg-emerald-500', rose: 'bg-rose-500', amber: 'bg-amber-500', blue: 'bg-blue-500', gray: 'bg-gray-400' }
export const TONO_CAJA = {
  rose: 'bg-rose-50 border-rose-200', amber: 'bg-amber-50 border-amber-200',
  blue: 'bg-blue-50 border-blue-200', emerald: 'bg-emerald-50 border-emerald-200', gray: 'bg-gray-50 border-gray-200',
}
export const TONO_TEXTO = { emerald: 'text-emerald-700', rose: 'text-rose-700', amber: 'text-amber-800', gray: 'text-gray-700' }
export const BANDA_TOPE = { ok: 'text-emerald-700', cerca: 'text-amber-700', excedido: 'text-orange-700', pasado: 'text-rose-700' }
export const ICONO_COLOR = { rojo: '🔴', amarillo: '🟡', verde: '🟢' }
export const RAYADO = { backgroundImage: 'repeating-linear-gradient(45deg, rgba(255,255,255,.55) 0 3px, transparent 3px 6px)' }

// Para las etiquetas del gráfico (el importe exacto aparece al tocar la barra)
export const corto = (v) => {
  const a = Math.abs(Number(v) || 0)
  if (a >= 1e6) return `${(a / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (a >= 1e3) return `${Math.round(a / 1e3).toLocaleString('es-AR')} mil`
  return String(Math.round(a))
}
export const fechaCorta = (f) => (f && /^\d{4}-\d{2}-\d{2}/.test(f) ? fechaAR(f).slice(0, 5) : f || '')

export const Titulo = ({ icono, children, pregunta }) => (
  <div className="mb-2">
    <p className="text-titulo font-semibold text-gray-900">{icono} {children}</p>
    {pregunta && <p className="text-aux text-gray-500">{pregunta}</p>}
  </div>
)

/** La variación contra el período anterior, con el color de lo que significa (más gasto = malo). */
export function Variacion({ cmp, money, alReves = false, sinPct = false }) {
  if (!cmp) return null
  if (!cmp.hayBase) return <span className="text-nota text-gray-500">sin base para comparar</span>
  // El resultado se compara en plata: un % sobre un resultado chico no dice nada (+1.555%)
  if (sinPct) {
    const mejor = cmp.delta >= 0
    return <span className={`text-nota font-semibold ${mejor ? 'text-emerald-700' : 'text-rose-700'}`}>
      {mejor ? '↑' : '↓'} {money(Math.abs(cmp.delta))} {mejor ? 'más' : 'menos'} que antes
    </span>
  }
  if (!cmp.relevante) return <span className="text-nota text-gray-500">→ parecido ({cmp.pct}%)</span>
  const sube = cmp.delta > 0
  const bueno = alReves ? !sube : sube
  return (
    <span className={`text-nota font-semibold ${bueno ? 'text-emerald-700' : 'text-rose-700'}`}>
      {sube ? '↑' : '↓'} {money(Math.abs(cmp.delta))} ({cmp.pct > 0 ? '+' : ''}{cmp.pct}%)
    </span>
  )
}

export function Cambio({ c, money, tipo }) {
  return (
    <li className="py-1.5" data-cambio={`${tipo}:${c.categoria}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-aux font-semibold text-gray-800 truncate">{c.nombre}</span>
        <span className={`text-aux font-bold tabular-nums flex-shrink-0 ${tipo === 'sube' ? 'text-rose-700' : 'text-emerald-700'}`}>
          {tipo === 'sube' ? '+' : '−'}{money(Math.abs(c.delta))}{c.pct != null ? ` (${c.pct > 0 ? '+' : ''}${c.pct}%)` : ''}
        </span>
      </div>
      <p className="text-nota text-gray-500">
        {money(c.previo)} → {money(c.actual)}
        {c.dejo
          ? <> · no se repitió este período (si fue una compra puntual, no es un cambio de hábito)</>
          : <>
              {c.porque && <> · {c.porque}</>}
              {c.cantidadPrevia > 0 && <> · {c.cantidadPrevia} → {c.cantidad} compras</>}
            </>}
      </p>
    </li>
  )
}

export function Recomendacion({ r, compacta = false }) {
  return (
    <div className={`rounded-xl border p-3 ${TONO_CAJA[r.tono] || TONO_CAJA.gray}`} data-recomendacion={r.id}>
      <p className="text-cuerpo font-semibold text-gray-900">{r.problema}</p>
      <p className="text-aux text-gray-700 mt-1 leading-relaxed"><span className="font-semibold">Dato:</span> {r.evidencia}</p>
      <p className="text-aux text-gray-900 mt-1 leading-relaxed"><span className="font-semibold">Recomendación:</span> {r.accion}</p>
      {!compacta && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {r.impacto && <span className="badge text-nota bg-white text-gray-700 border border-gray-200">🎯 {r.impacto}</span>}
          {r.horizonte && <span className="badge text-nota bg-white text-gray-700 border border-gray-200">🗓️ {r.horizonte}</span>}
        </div>
      )}
    </div>
  )
}

/** Un capítulo del nivel 2: plegado, con el dato clave a la vista. */
export function Capitulo({ id, icono, titulo, resumen, abierto, onAlternar, children }) {
  return (
    <section className="card overflow-hidden" data-capitulo={id}>
      <button type="button" onClick={() => onAlternar(id)} data-abrir-capitulo={id} aria-expanded={abierto}
              className="w-full flex items-center justify-between gap-2 px-3 py-3 text-left">
        <span className="min-w-0">
          <span className="block text-cuerpo font-semibold text-gray-900">{icono} {titulo}</span>
          {resumen && <span className="block text-aux text-gray-500 break-words">{resumen}</span>}
        </span>
        <span className="text-aux text-gray-500 flex-shrink-0">{abierto ? '▲' : '▼'}</span>
      </button>
      {abierto && <div className="px-3 pb-3 border-t border-gray-100 pt-3">{children}</div>}
    </section>
  )
}

/** 🚦 Todas las reglas de un semáforo, con el valor de hoy (calidad.js / ejecutivoTarjeta.js). */
export function ReglasSemaforo({ reglas = [] }) {
  return (
    <ul className="divide-y divide-gray-100" data-reglas-semaforo>
      {reglas.map(r => (
        <li key={r.id} className="py-2" data-regla={r.id} data-cumple={r.evaluable ? (r.cumple ? 'si' : 'no') : 'sinDato'}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-aux font-semibold text-gray-800">{ICONO_COLOR[r.color]} {r.label}</span>
            <span className={`text-nota font-semibold flex-shrink-0 ${!r.evaluable ? 'text-gray-500' : r.cumple ? 'text-rose-700' : 'text-emerald-700'}`}>
              {!r.evaluable ? 'sin dato' : r.cumple ? 'se cumple' : 'no'}
            </span>
          </div>
          <p className="text-nota text-gray-500">{r.formula} {r.umbral} · hoy: {r.valor}</p>
        </li>
      ))}
    </ul>
  )
}

/** ✅ Los controles de verificación (independiente / identidad / misma función). */
export function ListaVerificacion({ ver, money }) {
  return (
    <>
      <p className="text-aux text-gray-600 mb-2 leading-relaxed">
        <strong>Independiente</strong>: el mismo número sacado por otro camino de la app. <strong>Identidad</strong>: una cuenta que tiene
        que cerrar. <strong>Misma función</strong>: sale de la función de esa pantalla; ahí dice dónde mirarlo para compararlo.
      </p>
      <ul className="divide-y divide-gray-100" data-verificacion>
        {ver.controles.map(c => (
          <li key={c.id} className="py-2" data-control={c.id} data-estado={c.estado}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-aux font-semibold text-gray-800 min-w-0">
                {c.estado === 'ok' ? '✅' : c.estado === 'difiere' ? '❌' : '➖'} {c.indicador}
              </span>
              <span className="text-aux tabular-nums flex-shrink-0">{money(c.valor)}</span>
            </div>
            <p className="text-nota text-gray-500">
              {c.tipo === 'independiente' ? 'Independiente' : c.tipo === 'identidad' ? 'Identidad' : 'Misma función'}: {c.fuente}
              {c.contra != null && <> → {money(c.contra)}</>}
              {c.estado === 'sinDato' && ' (sin dato para comparar)'}
              {c.donde && c.donde !== '—' && <> · 📍 {c.donde}</>}
            </p>
          </li>
        ))}
      </ul>
    </>
  )
}

/** 🗓️ El plan de acción: tareas numeradas con importe y vencimiento. */
export function ListaPlan({ plan = [], money }) {
  if (!plan.length) return <p className="text-aux text-gray-600">No hay pagos ni acciones pendientes registradas.</p>
  return (
    <ol className="divide-y divide-gray-100">
      {plan.map(x => (
        <li key={x.orden} className="py-2 flex items-start gap-2" data-plan={x.tipo}>
          <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-nota font-bold flex items-center justify-center flex-shrink-0">{x.orden}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-aux text-gray-900">{x.accion}</span>
            <span className="block text-nota text-gray-500">🗓️ {/^\d{4}-\d{2}-\d{2}/.test(x.cuando || '') ? `vence ${fechaCorta(x.cuando)}` : x.cuando}{x.estimado ? ' · importe estimado' : ''}</span>
          </span>
          {x.importe != null && <span className="text-aux font-bold tabular-nums flex-shrink-0">{x.moneda && x.moneda !== 'ARS' ? `${x.moneda} ${x.importe}` : money(x.importe)}</span>}
        </li>
      ))}
    </ol>
  )
}

/**
 * v3.27.0: 🤖 LA LECTURA DE LA IA, dentro del resumen ejecutivo.
 * La app calcula; la IA interpreta. Va separada de las decisiones de la app y
 * con la huella: si los datos cambiaron después de pedirla, se avisa.
 */
export function AnalisisIA({ a, onAnalizar = null, analizando = false, error = null }) {
  const aviso = error ? <p className={`text-aux rounded-lg border px-2 py-2 ${TONO_CAJA.rose}`} data-error-ia>⚠️ {error.message || String(error)}</p> : null
  if (!a) {
    return (
      <section className="card p-3" data-ia-ejecutivo="pedir">
        <Titulo icono="🤖" pregunta="La app ya calculó; la IA lee estos mismos números y los interpreta">Lectura de la IA</Titulo>
        <p className="text-nota text-gray-500 leading-relaxed">
          Le llegan solo los totales y las conclusiones de la app, sin nombres de comercios, personas ni cuentas. No calcula nada.
        </p>
        {onAnalizar && (
          <button type="button" onClick={onAnalizar} disabled={analizando} data-pedir-ia
                  className="mt-2 w-full py-2 rounded-xl text-aux font-semibold bg-brand-600 text-white disabled:opacity-50">
            {analizando ? '⏳ Analizando…' : '🤖 Pedir la lectura de la IA'}
          </button>
        )}
        {aviso}
      </section>
    )
  }
  const lista = (v) => (Array.isArray(v) ? v : [])
  const recs = lista(a.recomendaciones_detalle).length ? a.recomendaciones_detalle : lista(a.recomendaciones).map(x => ({ accion: x }))
  return (
    <section className="card p-3 space-y-2" data-ia-ejecutivo="listo">
      <Titulo icono="🤖" pregunta="Interpretación de la IA sobre los números de la app">Lectura de la IA</Titulo>
      {a.desactualizado && (
        <p className={`text-aux rounded-lg border px-2 py-2 ${TONO_CAJA.amber}`} data-ia-desactualizado>
          ⚠️ Análisis desactualizado: los datos cambiaron después de pedirlo. Volvé a analizar.
        </p>
      )}
      {a.situacion && <p className="text-cuerpo text-gray-800 leading-relaxed" data-ia-situacion>{a.situacion}</p>}
      {lista(a.problemas).length > 0 && (
        <div>
          <p className="text-aux font-semibold text-rose-700">Problemas</p>
          <ul className="space-y-1">{a.problemas.map((p, i) => (
            <li key={i} className="text-aux text-gray-800">• <strong>{p.titulo}</strong>{p.detalle ? `: ${p.detalle}` : ''}
              {p.basado_en && <span className="block pl-3 text-nota text-gray-500">📌 {p.basado_en}</span>}</li>))}</ul>
        </div>
      )}
      {lista(a.oportunidades).length > 0 && (
        <div>
          <p className="text-aux font-semibold text-emerald-700">Oportunidades</p>
          <ul className="space-y-1">{a.oportunidades.slice(0, 3).map((o, i) => <li key={i} className="text-aux text-gray-800">• <strong>{o.titulo}</strong>{o.detalle ? `: ${o.detalle}` : ''}</li>)}</ul>
        </div>
      )}
      {lista(a.riesgos).length > 0 && (
        <div data-ia-riesgos>
          <p className="text-aux font-semibold text-amber-800">Riesgos de los próximos meses</p>
          <ul className="space-y-1">{a.riesgos.map((r, i) => <li key={i} className="text-aux text-gray-800">• {r}</li>)}</ul>
        </div>
      )}
      {recs.length > 0 && (
        <div data-ia-recomendaciones>
          <p className="text-aux font-semibold text-gray-800">Recomendaciones</p>
          <ul className="space-y-1.5">{recs.map((r, i) => (
            <li key={i} className="text-aux text-gray-800">{i + 1}. {r.accion}
              {(r.basado_en || r.impacto || r.horizonte) && (
                <span className="block pl-4 text-nota text-gray-500">
                  {[r.basado_en && `📌 ${r.basado_en}`, r.impacto && `🎯 ${r.impacto}`, r.horizonte && `🗓️ ${r.horizonte}`].filter(Boolean).join(' · ')}
                </span>)}
            </li>))}</ul>
        </div>
      )}
      {lista(a.plan_de_accion).length > 0 && (
        <div data-ia-plan>
          <p className="text-aux font-semibold text-gray-800">Plan para el mes que viene</p>
          <ol className="space-y-1">{a.plan_de_accion.map((p, i) => <li key={i} className="text-aux text-gray-800">{i + 1}. {p.paso}{p.cuando ? <span className="text-nota text-gray-500"> · {p.cuando}</span> : null}</li>)}</ol>
        </div>
      )}
      {lista(a.faltan_datos).length > 0 && (
        <p className="text-nota text-gray-500">ℹ️ Le faltó: {a.faltan_datos.join(' · ')}</p>
      )}
      {onAnalizar && (
        <button type="button" onClick={onAnalizar} disabled={analizando} data-pedir-ia
                className="w-full py-2 rounded-xl text-aux font-semibold bg-white border border-brand-200 text-brand-700 disabled:opacity-50">
          {analizando ? '⏳ Analizando…' : '🔄 Volver a analizar'}
        </button>
      )}
      {aviso}
    </section>
  )
}
