// src/components/Analisis/ModalTopes.jsx
//
// v2.392.0: los dos techos de la tarjeta, en un archivo.
//
// Son parientes y por eso viajan juntos, pero contestan cosas distintas:
//   💳 Límite · el techo que te puso EL BANCO. Nación además parte el mismo
//      límite en dos disponibles (1 pago y cuotas), así que va aparte.
//   🎯 Topes  · el techo que te ponés VOS, por período y por plan de cuotas.
//      No bloquea nada: avisa.
//
// `FilaTope` está a nivel módulo a propósito (v2.258.0): definida adentro del
// modal, React la trata como un tipo nuevo en cada render, desmonta el <input>
// y se pierde el foco a cada tecla.

import { useMemo, useState } from 'react'
import ModalBase from '../UI/ModalBase'
import BarraMeses from '../UI/BarraMeses'
import { aNumero } from '../../utils/numeros'
import { PLANES_TOPEABLES, progresoDeTope, topesDe } from '../../utils/topesTarjeta'
import { CRITERIOS_LIMITE, limiteDe, usadoPorCriterio, ajustePorLectura, lecturaComparable,
         historialDeLimite, eventosDelGuardado, agregarAlHistorial,
         claseDeEvento } from '../../utils/limiteTarjeta'
import { BLOQUES_RESUMEN, cuotasDelGasto, desgloseResumen, esCargoFinanciero, esRefiPlan,
         fechasResumen, hoyMes, mesLabel, porPlanDeCuotas, sumarMeses } from '../../utils/tarjetas'
import { hoyISO } from '../../utils/fechas' // v2.440.0

// ═══ Una fila del editor de topes (v2.253.0) ═══
// v2.258.0: vivía DENTRO de ModalTopes. Definir un componente adentro de otro
// lo recrea en cada render: React lo trata como un tipo distinto, desmonta el
// <input> y lo vuelve a montar, así que se perdía el foco a cada tecla.
function FilaTope({ label, ayuda, valor, onChange, usado, fmt, mo, nota = null }) {
  const tope = Number(valor) || 0
  const prog = tope > 0 ? progresoDeTope(usado, tope) : null
  return (
    <div className="p-3 rounded-xl border border-gray-200 bg-gray-50/60">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-aux font-semibold text-gray-800">{label}</p>
        <p className="text-aux text-gray-500 whitespace-nowrap text-right">
          llevás {fmt(usado, mo)}
          {/* v2.317.0: la parte de ese total que ya es refinanciación */}
          {nota && <span className="block text-aux text-fuchsia-600 font-medium">{nota}</span>}
        </p>
      </div>
      {ayuda && <p className="text-aux text-gray-500 mt-0.5 leading-relaxed">{ayuda}</p>}
      <input type="number" step="0.01" min="0" inputMode="decimal"
             className="input mt-2 text-cuerpo" value={valor}
             onChange={(e) => onChange(e.target.value)}
             placeholder="Sin tope" />
      {prog && (
        <>
          <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden mt-2">
            <div className={`h-full rounded-full transition-all ${
                   prog.estado === 'pasado' ? 'bg-rose-500'
                     : prog.estado === 'cerca' ? 'bg-amber-400' : 'bg-emerald-500'
                 }`}
                 style={{ width: `${prog.pct}%` }} />
          </div>
          <p className={`text-aux mt-1 font-medium ${
               prog.estado === 'pasado' ? 'text-rose-600'
                 : prog.estado === 'cerca' ? 'text-amber-600' : 'text-emerald-600'
             }`}>
            {prog.estado === 'pasado'
              ? `⚠️ Te pasaste ${fmt(prog.exceso, mo)} (${prog.pctReal}%)`
              : `${prog.pctReal}% · te quedan ${fmt(prog.resta, mo)}`}
          </p>
        </>
      )}
    </div>
  )
}

/** Un paso plegable, con un resumen de lo que hay adentro cuando está cerrado. */
function Plegable({ titulo, resumen, abiertoInicial = false, children }) {
  const [abierto, setAbierto] = useState(abiertoInicial)
  return (
    <div className="rounded-xl border border-gray-200 overflow-hidden">
      <button type="button" onClick={() => setAbierto(v => !v)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-gray-50 hover:bg-gray-100 transition-colors text-left">
        <span className="text-aux font-semibold text-gray-700">{abierto ? '▾' : '▸'} {titulo}</span>
        {resumen && <span className="text-nota text-gray-500 flex-shrink-0">{resumen}</span>}
      </button>
      {abierto && <div className="p-3 space-y-3">{children}</div>}
    </div>
  )
}

// ═══ v2.369.0: EL LÍMITE DE LA TARJETA ═══
//
// Cargás el límite total (lo dice la app del banco) y la app estima cuánto te
// queda disponible. Como cada banco libera el límite con un criterio distinto,
// se elige el criterio que se parece al tuyo, y una lectura del banco corrige.
//
// ─── v2.708.0: CONFIGURACIÓN ARRIBA, RESULTADO EN EL MEDIO, DETALLE PLEGADO ───
// "No queda claro qué límite estoy configurando ni cómo se calcula lo que tengo
// disponible." Cada número tiene UNA definición:
//   límite total        · el general que asigna el banco (se carga)
//   límite para cuotas  · el MONTO máximo que se puede comprometer financiando.
//                         No es la cuota mensual. Vacío = igual al total.
//   comprometido 1 pago · lo que usa el límite según el criterio elegido
//   comprometido cuotas · lo que falta pagar de las compras en cuotas
//   disponible          · límite − comprometido ± corrección, entre 0 y el límite
//   dato del banco      · lo que leíste en su app. Si es MAYOR que el límite,
//                         es otra medida: se muestra, no se compara ni corrige.

// Una línea por criterio: lo largo vive en `CRITERIOS_LIMITE.ayuda`.
const CRITERIO_UI = {
  deuda:     { icono: '🟣', texto: 'Considera todos los consumos y cuotas que todavía comprometen límite.' },
  resumenes: { icono: '🔵', texto: 'Considera lo que falta pagar ahora y lo próximo que ya está cargado.' },
  ciclo:     { icono: '⚪', texto: 'Considera principalmente las compras que todavía no entraron en un resumen.' },
}

/** Un disponible grande, con su barra de usado. Nunca sale del 0–100%. */
function TarjetaDisponible({ icono, titulo, disponible, limite, texto, tope = false, nota = null, fmt, mo }) {
  const usado = Math.min(Math.max(limite - disponible, 0), limite)
  const pct = limite > 0 ? Math.round((usado / limite) * 100) : 0
  return (
    <div className="p-3 rounded-xl bg-white border-2 border-emerald-200">
      <p className="text-nota font-semibold uppercase tracking-wide text-emerald-700">{icono} {titulo}</p>
      <p className="text-2xl font-bold text-emerald-800 mt-0.5 break-words">
        {tope ? `Hasta ${fmt(disponible, mo)}` : fmt(disponible, mo)}
      </p>
      <p className="text-aux text-gray-600 mt-0.5 leading-snug">{texto}</p>
      <div className="mt-2 h-2 rounded-full bg-emerald-100 overflow-hidden">
        <div className={`h-full rounded-full ${pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-400' : 'bg-rose-300'}`}
             style={{ width: `${pct}%` }} />
      </div>
      <p className="text-nota text-gray-600 mt-1">
        <span className="text-rose-700 font-semibold">{fmt(usado, mo)} comprometidos</span> de {fmt(limite, mo)} · {pct}%
      </p>
      {nota && <p className="text-nota text-gray-500 mt-1 leading-snug">{nota}</p>}
    </div>
  )
}

/** Un dato leído en la app del banco: campo, última lectura y si se puede comparar. */
function DatoDelBanco({ label, valor, onChange, anterior, limite, cuenta, corrige = true, fmt, mo }) {
  const n = aNumero(valor)
  const leido = n > 0 ? n : (anterior?.disponible || 0)
  const comparable = leido > 0 && lecturaComparable(limite, leido)
  const dif = comparable ? r2(leido - cuenta) : 0
  return (
    <div>
      <label className="label">{label}</label>
      <input type="text" inputMode="decimal" className="input" value={valor}
             onChange={(e) => onChange(e.target.value)} placeholder="0,00" />
      {anterior && (
        <p className="text-nota text-gray-500 mt-1">
          Última lectura: {fmt(anterior.disponible, mo)} · {anterior.fecha.split('-').reverse().join('/')}
        </p>
      )}
      {leido > 0 && !comparable && limite > 0 && (
        <p className="text-nota text-gray-600 mt-1 leading-snug">
          Dato informado por el banco: {fmt(leido, mo)}. Este valor puede representar una capacidad de
          financiación distinta al límite de compra tradicional: no se compara directamente con el límite.
        </p>
      )}
      {n > 0 && comparable && (
        <p className={`text-nota mt-1 leading-snug ${Math.abs(dif) <= limite * 0.02 ? 'text-emerald-700' : 'text-amber-700'}`}>
          {Math.abs(dif) < 1
            ? '✅ Coincide con el cálculo de la app.'
            : `La app calcula ${fmt(cuenta, mo)}: se va por ${fmt(Math.abs(dif), mo)} ${dif > 0 ? 'de menos' : 'de más'}.${corrige ? ' Lo guardo como corrección.' : ''}`}
        </p>
      )}
    </div>
  )
}

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export function ModalLimite({ tarjeta, d, deuda, fmt, comprobantes = [], onGuardar, onClose }) {
  const mo = tarjeta.moneda
  const actual = limiteDe(tarjeta)
  const [total,    setTotal   ] = useState(actual.total ? String(actual.total) : '')
  const [criterio, setCriterio] = useState(actual.criterio)
  const [realTxt,  setRealTxt ] = useState('')
  const [cuotasTxt,     setCuotasTxt    ] = useState(actual.cuotas ? String(actual.cuotas) : '')
  const [realCuotasTxt, setRealCuotasTxt] = useState('')
  const [saving,   setSaving  ] = useState(false)
  const [tab, setTab] = useState('config')
  const [verAyuda, setVerAyuda] = useState(false)
  // v2.709.0: Naranja tiene UN límite; Nación lo parte en 1 pago y cuotas.
  // Único = no hay límite para cuotas (se guarda cuotas: 0).
  const [modo, setModo] = useState(actual.cuotas > 0 ? 'dividido' : 'unico')
  const dividido = modo === 'dividido'

  const hist = useMemo(
    () => historialDeLimite(tarjeta, comprobantes, { meses: 6, esCargo: esCargoFinanciero }),
    [tarjeta, comprobantes])

  // ─── 1 PAGO: límite total − lo comprometido según el criterio ± corrección ───
  const usados = useMemo(() => usadoPorCriterio(d, deuda), [d, deuda])
  const totalN = aNumero(total)
  const realN  = aNumero(realTxt)
  const usadoCrudo = usados[criterio] ?? usados.deuda
  const dispCrudo  = totalN > 0 ? totalN - usadoCrudo : 0
  // Una lectura del banco corrige solo si se puede comparar (no supera el límite)
  const ajuste = realN > 0 && totalN > 0
    ? (lecturaComparable(totalN, realN) ? ajustePorLectura(totalN, usadoCrudo, realN) : 0)
    : (actual.leido && !lecturaComparable(totalN, actual.leido.disponible) ? 0 : actual.ajuste)
  const mejorCriterio = useMemo(() => {
    if (!(realN > 0) || !(totalN > 0) || !lecturaComparable(totalN, realN)) return null
    return CRITERIOS_LIMITE
      .map(c => ({ id: c.id, dif: Math.abs(Math.max(totalN - (usados[c.id] || 0), 0) - realN) }))
      .sort((a, b) => a.dif - b.dif)[0]?.id || null
  }, [realN, totalN, usados])
  const disponible = totalN > 0 ? Math.min(Math.max(dispCrudo + ajuste, 0), totalN) : 0

  // ─── CUOTAS: límite para cuotas − lo que falta pagar de compras en cuotas ───
  // Cuota que pagás, cuota que se libera. Sin límite propio, vale el total.
  const cuotasN     = dividido ? aNumero(cuotasTxt) : 0
  const limCuotas   = cuotasN > 0 ? cuotasN : totalN
  const realCuotasN = dividido ? aNumero(realCuotasTxt) : 0
  const usadoCuotas = Number(d?.pendienteEnCuotas) || 0
  const ajusteCuotas = cuotasN > 0
    ? (realCuotasN > 0
        ? (lecturaComparable(cuotasN, realCuotasN) ? ajustePorLectura(cuotasN, usadoCuotas, realCuotasN) : 0)
        : (actual.leidoCuotas && !lecturaComparable(cuotasN, actual.leidoCuotas.disponible) ? 0 : actual.ajusteCuotas))
    : 0
  const dispCuotasCrudo = limCuotas > 0 ? limCuotas - usadoCuotas + ajusteCuotas : 0
  // ⚠️ Nunca más que el límite: "Hasta $X" en vez de un disponible inflado
  const dispCuotas  = Math.min(Math.max(dispCuotasCrudo, 0), limCuotas)
  const enTope      = limCuotas > 0 && dispCuotasCrudo > limCuotas

  const guardar = async () => {
    setSaving(true)
    try {
      // Lo declarado —el límite que cambió, el disponible que leíste— va al
      // historial: no se puede deducir de los movimientos.
      const despues = {
        total: totalN,
        cuotas: cuotasN,
        leido: realN > 0 ? { fecha: hoyISO(), disponible: realN } : (actual.leido || null),
        leidoCuotas: !dividido ? null
          : realCuotasN > 0 ? { fecha: hoyISO(), disponible: realCuotasN } : (actual.leidoCuotas || null),
      }
      const nuevos = eventosDelGuardado(actual, despues)
      await onGuardar({
        historial: nuevos.length
          ? agregarAlHistorial(tarjeta?.limite?.historial, nuevos)
          : (tarjeta?.limite?.historial || []),
        total: totalN,
        criterio,
        ajuste: totalN > 0 ? ajuste : 0,
        leido: despues.leido,
        cuotas: cuotasN,
        ajusteCuotas: cuotasN > 0 ? ajusteCuotas : 0,
        leidoCuotas: despues.leidoCuotas,
      })
      onClose()
    } catch (e) { console.error(e) }
    setSaving(false)
  }

  const correccion = Math.abs(ajuste) >= 1

  return (
    <ModalBase titulo={`${tarjeta.icono || '💳'} Límite de ${tarjeta.nombre}`}
               sub="Cuánto te queda para comprar" color="from-slate-700 to-slate-900"
               ancho="sm:max-w-2xl" alto="88dvh" grande
               onClose={onClose}>

      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        {[
          { id: 'config',    label: '⚙️ El límite' },
          { id: 'historial', label: `📜 Movimientos${hist.eventos.length ? ` · ${hist.eventos.length}` : ''}` },
        ].map(o => (
          <button key={o.id} type="button" onClick={() => setTab(o.id)}
                  className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                    tab === o.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}>{o.label}</button>
        ))}
      </div>

      {tab === 'historial' ? (
        <HistorialLimite hist={hist} fmt={fmt} mo={mo} total={totalN} />
      ) : (
      <>
      {/* ─── 1 · CONFIGURACIÓN ─── */}
      <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
        <p className="text-aux font-semibold text-slate-700 uppercase tracking-wide">1 · Configuración de tu tarjeta</p>
        <div>
          <label className="label">💳 Límite total</label>
          <input type="text" inputMode="decimal" className="input font-semibold" value={total}
                 onChange={(e) => setTotal(e.target.value)} placeholder="0,00" />
          <p className="text-nota text-gray-500 mt-1">Es el límite general que te asigna el banco.</p>
        </div>
        <div>
          <p className="label">¿Cómo es el límite de tu tarjeta?</p>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: 'unico',    titulo: '1️⃣ Un solo límite',      texto: 'Todo sale del mismo (ej. Naranja).' },
              { id: 'dividido', titulo: '✂️ 1 pago y cuotas', texto: 'El banco muestra dos disponibles (ej. Nación).' },
            ].map(o => (
              <button key={o.id} type="button" onClick={() => setModo(o.id)} aria-pressed={modo === o.id}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                        modo === o.id ? 'bg-brand-50 border-brand-400' : 'bg-white border-gray-200'}`}>
                <span className="block text-aux font-semibold text-gray-800">{o.titulo}</span>
                <span className="block text-nota text-gray-500 leading-snug mt-0.5">{o.texto}</span>
              </button>
            ))}
          </div>
        </div>
        {dividido && (
        <div>
          <label className="label">🧾 Límite para compras en cuotas</label>
          <input type="text" inputMode="decimal" className="input" value={cuotasTxt}
                 onChange={(e) => setCuotasTxt(e.target.value)}
                 placeholder="0,00" />
          <p className="text-nota text-gray-500 mt-1 leading-snug">
            Monto máximo que el banco te deja comprometer en compras financiadas.{' '}
            <strong className="text-gray-700">No es el valor de la cuota mensual.</strong>
          </p>
          <button type="button" onClick={() => setVerAyuda(v => !v)}
                  className="text-aux text-brand-600 font-semibold py-2 text-left">
            ❓ ¿Qué significa?
          </button>
          {verAyuda && (
            <p className="text-aux text-gray-600 leading-snug">
              Algunos bancos manejan un límite específico para compras en cuotas. Si no conocés uno
              diferente, elegí "Un solo límite".
            </p>
          )}
        </div>
        )}
      </div>

      {totalN > 0 && (
        <>
          {/* ─── 2 · TU DISPONIBLE ─── lo más importante del modal */}
          <p className="text-aux font-semibold text-gray-700 uppercase tracking-wide">2 · ¿Cuánto tenés disponible?</p>
          <TarjetaDisponible icono="🛒" titulo={dividido ? 'Disponible en 1 pago' : 'Disponible para comprar'}
                             disponible={disponible} limite={totalN}
                             texto={dividido ? 'Podés comprar hasta este monto en una sola cuota.'
                               : 'Lo que te queda del límite, para comprar en 1 pago o en cuotas.'} fmt={fmt} mo={mo} />
          {dispCrudo + ajuste < 0 && (
            <p className="text-aux text-rose-700 -mt-1 leading-snug">
              ⚠️ Según este cálculo te pasás del límite por {fmt(Math.abs(dispCrudo + ajuste), mo)}. Si el banco
              te sigue dejando comprar, probá otro criterio en el paso 3.
            </p>
          )}
          {dividido && (<>
          <TarjetaDisponible icono="💳" titulo="Disponible en cuotas" disponible={dispCuotas} limite={limCuotas}
                             tope={enTope}
                             texto="Es el monto máximo de una compra nueva en cuotas según el límite configurado."
                             nota={enTope
                               ? 'Las compras en cuotas comprometen el límite según el criterio configurado.'
                               : dispCuotas > disponible
                                 ? `Como también usa el límite total, hoy una compra nueva no puede pasar de ${fmt(disponible, mo)}.`
                                 : null}
                             fmt={fmt} mo={mo} />
          </>)}

          {/* ─── 💡 LA DIFERENCIA, en dos renglones ─── */}
          <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
            <p className="text-aux font-semibold text-gray-700">💡 {dividido ? '¿Por qué son diferentes?' : '¿Cómo se libera?'}</p>
            <p className="text-aux text-gray-600 mt-1 leading-snug">
              Una compra en 1 pago consume el monto completo de la compra del límite disponible. Una compra
              en cuotas también compromete el límite, pero el monto se va liberando a medida que las cuotas
              se pagan.
            </p>
          </div>

          <Plegable titulo="⚙️ ¿Cómo calcula la app?">
            <div className="space-y-1">
              <p className="text-aux font-semibold text-gray-700">{dividido ? 'Disponible en 1 pago' : 'Disponible'}</p>
              <Renglon label="Límite total" valor={fmt(totalN, mo)} />
              <Renglon label="− Consumos que todavía comprometen límite" valor={`− ${fmt(usadoCrudo, mo)}`} rojo />
              {correccion && <Renglon label="± Corrección por tu lectura del banco" valor={`${ajuste > 0 ? '+' : '−'} ${fmt(Math.abs(ajuste), mo)}`} />}
              <Renglon label="= Disponible" valor={fmt(disponible, mo)} fuerte />
            </div>
            {dividido && <div className="space-y-1">
              <p className="text-aux font-semibold text-gray-700">Disponible en cuotas</p>
              <Renglon label={cuotasN > 0 ? 'Límite para cuotas' : 'Límite para cuotas (= total)'} valor={fmt(limCuotas, mo)} />
              <Renglon label="− Cuotas que faltan pagar, según lo cargado" valor={`− ${fmt(usadoCuotas, mo)}`} rojo />
              {Math.abs(ajusteCuotas) >= 1 && <Renglon label="± Corrección por tu lectura del banco" valor={`${ajusteCuotas > 0 ? '+' : '−'} ${fmt(Math.abs(ajusteCuotas), mo)}`} />}
              <Renglon label="= Disponible estimado" valor={enTope ? `hasta ${fmt(dispCuotas, mo)}` : fmt(dispCuotas, mo)} fuerte />
            </div>}
            <p className="text-nota text-gray-500 leading-snug">
              Este cálculo es una estimación basada en los movimientos cargados en la app. El banco puede
              liberar el límite con un criterio diferente.
            </p>
            <div className="pt-2 border-t border-gray-100">
              <p className="text-aux font-semibold text-gray-700">🧮 Ejemplo</p>
              <p className="text-aux text-gray-600 leading-snug mt-0.5">
                Con un límite de {fmt(totalN, mo)} sin nada usado: una compra en 1 pago de {fmt(500000, mo)} te
                deja ~{fmt(Math.max(totalN - 500000, 0), mo)}. Una de {fmt(600000, mo)} en 6 cuotas compromete el
                límite según el criterio del paso 3 y se libera de a {fmt(100000, mo)} por cuota pagada.
              </p>
            </div>
          </Plegable>

          {/* ─── 3 · AJUSTE DEL CÁLCULO ─── */}
          <Plegable titulo="🔧 3 · Ajuste del cálculo"
                    resumen={CRITERIOS_LIMITE.find(c => c.id === criterio)?.label}
                    abiertoInicial={!actual.leido}>
            <p className="text-aux text-gray-600 leading-snug">
              Cada banco puede liberar el límite de forma diferente. Elegí cómo querés que la app estime tu
              disponible.
            </p>
            <div className="space-y-1.5">
              {CRITERIOS_LIMITE.map(c => {
                const sel = criterio === c.id
                return (
                  <button key={c.id} type="button" onClick={() => setCriterio(c.id)} aria-pressed={sel}
                          className={`w-full p-2.5 rounded-xl border-2 text-left transition-all ${
                            sel ? 'bg-brand-50 border-brand-400' : 'bg-white border-gray-200'
                          }`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-cuerpo font-semibold text-gray-800">
                        {CRITERIO_UI[c.id]?.icono} {c.label}
                        {mejorCriterio === c.id && (
                          <span className="ml-1 text-nota font-semibold text-emerald-700">🎯 el más cercano al banco</span>
                        )}
                      </span>
                      <span className="text-aux font-semibold text-gray-600 whitespace-nowrap">
                        {fmt(Math.max(totalN - (usados[c.id] || 0), 0), mo)}
                      </span>
                    </div>
                    <p className="text-nota text-gray-500 leading-snug mt-0.5">{CRITERIO_UI[c.id]?.texto}</p>
                  </button>
                )
              })}
            </div>
            {mejorCriterio && mejorCriterio !== criterio && (
              <p className="text-aux text-amber-700 leading-snug">
                💡 “{CRITERIOS_LIMITE.find(c => c.id === mejorCriterio)?.label}” se parece más a lo que dice tu banco.
              </p>
            )}
          </Plegable>

          {/* ─── 🎯 DATOS DEL BANCO (opcional) ─── aparte de la configuración */}
          <Plegable titulo="🎯 Datos informados por el banco"
                    resumen={correccion ? `corrección de ${fmt(Math.abs(ajuste), mo)}` : 'opcional'}>
            <p className="text-aux text-gray-600 leading-snug">
              Copiá estos valores desde la app de tu banco para comparar.
            </p>
            <DatoDelBanco label={dividido ? 'Disponible en 1 pago según el banco' : 'Disponible según el banco'} valor={realTxt} onChange={setRealTxt}
                          anterior={actual.leido} limite={totalN} cuenta={r2(dispCrudo)} fmt={fmt} mo={mo} />
            {dividido && <DatoDelBanco label="Disponible en cuotas según el banco" valor={realCuotasTxt} onChange={setRealCuotasTxt}
                          anterior={actual.leidoCuotas} limite={limCuotas}
                          cuenta={r2(limCuotas - usadoCuotas)} corrige={cuotasN > 0} fmt={fmt} mo={mo} />}
            <p className="text-nota text-gray-500 leading-snug">
              La corrección queda fija hasta que cargues una lectura nueva.
            </p>
          </Plegable>
        </>
      )}
      </>
      )}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center text-aux">
          {tab === 'historial' ? 'Cerrar' : 'Cancelar'}
        </button>
        {tab === 'config' && (
          <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center text-aux">
            {saving ? 'Guardando...' : 'Guardar límite'}
          </button>
        )}
      </div>
    </ModalBase>
  )
}

function Renglon({ label, valor, rojo = false, fuerte = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-2 ${fuerte ? 'pt-1 border-t border-gray-200' : ''}`}>
      <span className={`text-aux ${fuerte ? 'font-semibold text-gray-800' : 'text-gray-600'}`}>{label}</span>
      <span className={`text-aux whitespace-nowrap ${fuerte ? 'font-bold text-emerald-800' : rojo ? 'text-rose-700' : 'text-gray-700'}`}>{valor}</span>
    </div>
  )
}

// ═══ v2.395.0: la película del límite ═══
//
// Ojo con lo que NO tiene esta lista: una columna de saldo. El disponible de la
// otra pestaña sale del criterio que elegiste, y ninguno de los tres es "sumá y
// restá estos renglones" — el de 'deuda' libera cuota por cuota, el de 'ciclo'
// libera cuando el banco factura. Un saldo corriente acá daría un número que no
// coincide con el de arriba, y de los dos el bueno es el de arriba.
function HistorialLimite({ hist, fmt, mo, total = 0 }) {
  // v2.396.0: con 49 movimientos la lista era un scroll infinito y el mes que
  // buscabas quedaba enterrado. Ahora cada mes es una barra que se pliega, y
  // arranca abierto solo el más reciente: los subtotales de arriba ya contestan
  // "cuánto me comió ese mes" sin necesidad de abrirlo.
  const [abiertos, setAbiertos] = useState(() => new Set(hist.porMes.slice(0, 1).map(m => m.mes)))
  const toggle = (mes) => setAbiertos(prev => {
    const next = new Set(prev)
    next.has(mes) ? next.delete(mes) : next.add(mes)
    return next
  })
  const todosAbiertos = hist.porMes.length > 0 && hist.porMes.every(m => abiertos.has(m.mes))

  if (hist.eventos.length === 0) {
    return (
      <div className="py-6 text-center">
        <div className="text-3xl mb-2">📜</div>
        <p className="text-cuerpo font-semibold text-gray-700">Todavía no hay movimientos</p>
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          Acá van a aparecer las compras que te comen el límite, los pagos que lo liberan y los
          cambios que cargues vos. Se arma solo con lo que ya tenés cargado.
        </p>
      </div>
    )
  }
  return (
    <>
      <p className="text-aux text-gray-500 leading-relaxed">
        Últimos 6 meses. Lo que <span className="text-rose-600 font-semibold">te come</span> el
        límite y lo que <span className="text-emerald-600 font-semibold">te lo libera</span>, más los
        cambios que cargaste vos. El disponible de la otra pestaña no sale de sumar esta lista: sale
        del criterio que elegiste, que libera de otra manera.
      </p>

      <button type="button"
              onClick={() => setAbiertos(todosAbiertos ? new Set() : new Set(hist.porMes.map(m => m.mes)))}
              className="text-aux font-medium text-brand-600 hover:text-brand-700">
        {todosAbiertos ? '▴ Plegar todos' : '▾ Abrir todos'}
      </button>

      <div className="space-y-2 max-h-[52vh] overflow-y-auto scroll-lista">
        {hist.porMes.map(m => {
          const abierto = abiertos.has(m.mes)
          return (
          <div key={m.mes} className="rounded-xl border border-gray-200 overflow-hidden">
            {/* La barra del mes: se toca entera, no solo la flechita */}
            <button type="button" onClick={() => toggle(m.mes)}
                    className={`w-full text-left px-3 py-2.5 transition-colors ${
                      abierto ? 'bg-gray-100' : 'bg-gray-50 hover:bg-gray-100'
                    }`}>
              <div className="flex items-center gap-2">
                <span className={`text-gray-500 transition-transform ${abierto ? 'rotate-90' : ''}`}>›</span>
                <p className="text-cuerpo font-semibold text-gray-800 capitalize flex-1 min-w-0 truncate">
                  {mesLabel(m.mes)}
                </p>
                <span className="text-nota text-gray-500 whitespace-nowrap">
                  {m.eventos.length}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-1 pl-5">
                <p className="text-aux whitespace-nowrap">
                  {m.uso > 0 && <span className="text-rose-600 font-semibold">−{fmt(m.uso, mo)}</span>}
                  {m.uso > 0 && m.libera > 0 && <span className="text-gray-400"> · </span>}
                  {m.libera > 0 && <span className="text-emerald-600 font-semibold">+{fmt(m.libera, mo)}</span>}
                </p>
                <p className={`text-nota font-semibold whitespace-nowrap ${
                     m.neto > 0 ? 'text-emerald-600' : m.neto < 0 ? 'text-rose-600' : 'text-gray-500'}`}>
                  neto {m.neto > 0 ? '+' : ''}{fmt(m.neto, mo)}
                </p>
              </div>
              {/* Qué proporción del límite movió el mes */}
              {total > 0 && (m.uso > 0 || m.libera > 0) && (
                <div className="flex gap-0.5 h-1 mt-1.5 ml-5">
                  <div className="bg-rose-400 rounded-l-full"
                       style={{ width: `${Math.min(100, (m.uso / total) * 100)}%` }} />
                  <div className="bg-emerald-400 rounded-r-full"
                       style={{ width: `${Math.min(100, (m.libera / total) * 100)}%` }} />
                </div>
              )}
            </button>

            {abierto && (
              <div className="p-2 space-y-1 bg-white">
                {m.eventos.map(e => {
                  const k = claseDeEvento(e.tipo)
                  return (
                    <div key={`${e.id}_${e.fecha}`}
                         className={`flex items-center gap-2 p-2 rounded-lg border ${
                           e.calculado ? 'bg-white border-gray-100' : 'bg-blue-50/60 border-blue-200'
                         }`}>
                      <span className="text-cuerpo flex-shrink-0">{k.icono}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-aux text-gray-800 truncate">
                          {e.calculado ? (e.detalle || k.label) : k.label}
                        </p>
                        <p className="text-nota text-gray-500">
                          {e.fecha.slice(8, 10)}/{e.fecha.slice(5, 7)}
                          {e.extra ? ` · ${e.extra}` : ''}
                          {!e.calculado && e.anterior > 0 && ` · de ${fmt(e.anterior, mo)}`}
                          {!e.calculado && ' · lo cargaste vos'}
                        </p>
                      </div>
                      <span className={`text-aux font-bold whitespace-nowrap flex-shrink-0 ${k.clase}`}>
                        {k.signo < 0 ? '−' : k.signo > 0 ? '+' : ''}{fmt(e.monto, mo)}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
          )
        })}
      </div>

      <p className="text-aux text-gray-500 leading-relaxed">
        💡 Los renglones azules son los que cargaste vos —que el banco te cambió el límite, o el
        disponible que leíste ese día—. Los demás se arman solos con tus gastos y pagos, así que
        no hay nada que mantener a mano.
      </p>
    </>
  )
}

// ═══ Modal: topes de consumo de la tarjeta (v2.253.0) ═══
// El límite del banco dice cuánto PODÉS gastar; el tope dice cuánto QUERÉS.
export function ModalTopes({ tarjeta, d, fmt, comprobantes = [], onGuardar, onClose }) {
  const actuales = topesDe(tarjeta)
  // v2.314.0: navegar los meses para ver cómo pega el tope en cada uno
  const [offset, setOffset] = useState(0)
  const [ciclo,   setCiclo  ] = useState(actuales.ciclo   ? String(actuales.ciclo)   : '')
  const [resumen, setResumen] = useState(actuales.resumen ? String(actuales.resumen) : '')
  const [planes,  setPlanes ] = useState(() => {
    const o = {}
    PLANES_TOPEABLES.forEach(n => { o[n] = actuales.planes[n] ? String(actuales.planes[n]) : '' })
    return o
  })
  const [saving, setSaving] = useState(false)
  const mo = tarjeta.moneda

  // ── v2.314.0: LO QUE YA DEBÉS EN EL MES QUE ESTÁS MIRANDO ──
  //
  // Un tope solo no dice nada: "$800.000 por resumen" suena bien hasta que ves
  // que ese mes ya tenés $600.000 en cuotas viejas y te quedan $200.000 de
  // margen real. Eso es lo que se ve acá, mes por mes.
  const mesVer = sumarMeses(hoyMes(), offset)
  const cuotasTarjeta = useMemo(() => (comprobantes || [])
    .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
    .flatMap(c => cuotasDelGasto(c, tarjeta)),
    [comprobantes, tarjeta])

  const cuotasDe = (mes) => cuotasTarjeta.filter(q => q.mesVence === mes)
  const delMes = useMemo(() => {
    const cuotas = cuotasDe(mesVer)
    return { cuotas, ...desgloseResumen(cuotas) }
  }, [cuotasTarjeta, mesVer])

  const porPlanMes = useMemo(() => porPlanDeCuotas(delMes.cuotas), [delMes])

  // v2.317.0: los dos topes de arriba también siguen la barra de meses.
  //
  // El del RESUMEN es el total que cae ese mes — el mismo que muestra el bloque
  // de arriba. El de COMPRAS es el ciclo que arma ese resumen: los gastos cuya
  // primera cuota vence ahí, al precio completo (que es como se decide "este
  // mes no compro más de X", aunque después lo pagues en cuotas).
  //
  // v2.318.0: van acá abajo y no arriba de todo. Estaban declarados antes que
  // `delMes` y `porPlanMes`, y leer una const de más arriba en el archivo pero
  // definida más abajo revienta con "Cannot access before initialization" en
  // cuanto se abre el modal.
  const usadoResumen = delMes.total
  // El "llevás" de cada plan es el del MES QUE ESTÁS MIRANDO: en septiembre,
  // octubre y noviembre ya hay cuotas comprometidas y el tope se decide contra
  // eso, no contra las compras del ciclo abierto.
  const usadoPlan = (n) => porPlanMes[n] || 0

  const usadoCiclo = useMemo(() => (comprobantes || [])
    .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id
              && !esCargoFinanciero(c) && !esRefiPlan(c))
    .filter(c => (cuotasDelGasto(c, tarjeta)[0] || {}).mesVence === mesVer)
    .reduce((s2, c) => s2 + (Number(c.monto) || 0), 0),
    [comprobantes, tarjeta, mesVer])

  // Y el mes anterior, para tener contra qué compararse al poner el número
  const mesPrevio = sumarMeses(mesVer, -1)
  const previo = useMemo(() => {
    const c = cuotasDe(mesPrevio)
    return c.reduce((s, q) => s + (Number(q.montoCuota) || 0), 0)
  }, [cuotasTarjeta, mesPrevio])
  const varPct = previo > 0 ? Math.round(((delMes.total - previo) / previo) * 100) : null

  const topeResumen = Number(resumen) > 0 ? Number(resumen) : (actuales.resumen || 0)
  const margen = topeResumen > 0 ? topeResumen - delMes.total : null

  // ── Al ritmo que venís, ¿qué día tocás el tope del período? ──
  //
  // Regla de tres con lo que va del ciclo. No es una predicción del futuro:
  // es "si seguís gastando igual". Por eso se muestra sólo con días corridos
  // suficientes para que el promedio signifique algo.
  const topeCiclo = Number(ciclo) > 0 ? Number(ciclo) : (actuales.ciclo || 0)
  const proyeccion = useMemo(() => {
    if (!(topeCiclo > 0)) return null
    const f = fechasResumen(hoyMes(), tarjeta.diaCierre, tarjeta.diaVencimiento,
                            tarjeta.fechasPorMes?.[hoyMes()])
    if (!f?.cierre) return null
    const desde = new Date(f.cierre); desde.setMonth(desde.getMonth() - 1)
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
    const dias = Math.max(Math.round((hoy - desde) / 86400000), 0)
    const restanDias = Math.max(Math.round((f.cierre - hoy) / 86400000), 0)
    if (dias < 3) return { pocosDias: true, restanDias }
    const ritmo = usadoCiclo / dias
    const falta = topeCiclo - usadoCiclo
    if (falta <= 0) return { pasado: true, exceso: -falta, restanDias, ritmo }
    const diasHasta = ritmo > 0 ? Math.floor(falta / ritmo) : null
    return {
      ritmo, restanDias, falta, diasHasta,
      // ¿llega el tope antes de que cierre el resumen?
      llegaAntes: diasHasta !== null && diasHasta < restanDias,
      proyectado: usadoCiclo + ritmo * restanDias,
    }
  }, [topeCiclo, usadoCiclo, tarjeta.diaCierre, tarjeta.diaVencimiento, tarjeta.fechasPorMes])

  const guardar = async () => {
    setSaving(true)
    const limpios = {}
    PLANES_TOPEABLES.forEach(n => { if (Number(planes[n]) > 0) limpios[n] = Number(planes[n]) })
    try {
      await onGuardar({
        ciclo:   Number(ciclo)   > 0 ? Number(ciclo)   : null,
        resumen: Number(resumen) > 0 ? Number(resumen) : null,
        planes:  limpios,
      })
      onClose()
    } catch (e) { console.error(e); setSaving(false) }
  }


  return (
    <ModalBase titulo="🎯 Topes de consumo"
               sub={`${tarjeta.icono || '💳'} ${tarjeta.nombre}`}
               color="from-blue-600 to-blue-900" onClose={onClose}>
      {/* ── v2.314.0: primero CÓMO VENÍS, después los topes ──
          Entrar a una pantalla de topes y encontrar sólo campos vacíos no
          ayuda a decidir el número. Arriba va el mes, lo que ya debés en él y
          cuánto margen te queda; recién después el formulario. */}
      <BarraMeses offset={offset} onOffset={setOffset}
                  label={<span className="capitalize">{mesLabel(mesVer)}</span>}
                  subLabel={offset === 0 ? 'resumen actual' : offset < 0 ? 'ya pasó' : 'todavía no vence'} />

      <div className="p-3 rounded-xl bg-gray-900 text-white">
        <p className="text-aux uppercase tracking-wide opacity-70">Ya comprometido en este resumen</p>
        <p className="text-xl font-bold mt-0.5">{fmt(delMes.total, mo)}</p>
        {delMes.total > 0 && (
          <>
            <div className="mt-2 flex gap-0.5 h-2 rounded-full overflow-hidden bg-black/30">
              {BLOQUES_RESUMEN.map(b => delMes[b.id].cant ? (
                <div key={b.id} className={b.barra}
                     style={{ width: `${(delMes[b.id].total / delMes.total) * 100}%`, minWidth: '3px' }} />
              ) : null)}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5">
              {BLOQUES_RESUMEN.map(b => delMes[b.id].cant ? (
                <span key={b.id} className="text-aux opacity-80">
                  <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 ${b.barra}`} />
                  {b.label} {fmt(delMes[b.id].total, mo)}
                </span>
              ) : null)}
            </div>
          </>
        )}
        {/* Contra qué compararse: el mes de antes */}
        {previo > 0 && (
          <p className="text-aux opacity-75 mt-2 pt-2 border-t border-white/15">
            El mes anterior fueron <strong>{fmt(previo, mo)}</strong>
            {varPct !== null && varPct !== 0 && (
              <span className={varPct > 0 ? ' text-rose-300' : ' text-emerald-300'}>
                {' '}· {varPct > 0 ? '+' : ''}{varPct}% {varPct > 0 ? 'más' : 'menos'} este mes
              </span>
            )}
          </p>
        )}

        {margen !== null && (
          <p className={`text-aux mt-2 pt-2 border-t border-white/15 ${
                margen >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {margen >= 0
              ? <>Con tu tope de {fmt(topeResumen, mo)} te quedan <strong>{fmt(margen, mo)}</strong> de margen en este mes.</>
              : <>Ya te pasaste <strong>{fmt(-margen, mo)}</strong> del tope de {fmt(topeResumen, mo)} que te pusiste.</>}
          </p>
        )}
        {margen === null && (
          <p className="text-aux opacity-60 mt-2 pt-2 border-t border-white/15">
            Poné un tope de resumen abajo y acá vas a ver cuánto margen te queda cada mes.
          </p>
        )}
      </div>

      {/* Al ritmo que venís, cuándo tocás el tope del período */}
      {offset <= 1 && proyeccion && !proyeccion.pocosDias && (
        <div className={`p-2.5 rounded-xl border ${
              proyeccion.pasado || proyeccion.llegaAntes
                ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
          <p className={`text-aux font-semibold ${
              proyeccion.pasado || proyeccion.llegaAntes ? 'text-rose-800' : 'text-emerald-800'}`}>
            {proyeccion.pasado
              ? `🚨 Ya pasaste el tope del período por ${fmt(proyeccion.exceso, mo)}`
              : proyeccion.llegaAntes
                ? `⚠️ Al ritmo de ahora llegás al tope en ${proyeccion.diasHasta} ${proyeccion.diasHasta === 1 ? 'día' : 'días'}`
                : `✅ Vas bien: el ciclo cierra antes de que llegues al tope`}
          </p>
          <p className="text-aux text-gray-600 mt-0.5 leading-relaxed">
            Venís gastando <strong>{fmt(proyeccion.ritmo, mo)}</strong> por día y faltan{' '}
            <strong>{proyeccion.restanDias}</strong> {proyeccion.restanDias === 1 ? 'día' : 'días'} para el cierre.
            {!proyeccion.pasado && <> Si seguís igual, el período termina en <strong>{fmt(proyeccion.proyectado, mo)}</strong>.</>}
          </p>
        </div>
      )}

      <p className="text-aux text-gray-500 leading-relaxed">
        El límite del banco dice cuánto <em>podés</em> gastar. Esto es cuánto <strong>querés</strong>:
        dejá en blanco los que no te interesen.
      </p>

      <FilaTope fmt={fmt} mo={mo} label="🛒 Compras del período" valor={ciclo} onChange={setCiclo} usado={usadoCiclo}
            ayuda={`Lo que compraste en el ciclo que arma el resumen de ${mesLabel(mesVer)}, al precio completo (aunque lo pagues en cuotas).`} />

      <FilaTope fmt={fmt} mo={mo} label="📄 Total del resumen" valor={resumen} onChange={setResumen} usado={usadoResumen}
            nota={porPlanMes.flex > 0 ? `🍊 ${fmt(porPlanMes.flex, mo)} es FLEX` : null}
            ayuda={`Toda la plata que vas a tener que poner en ${mesLabel(mesVer)}: las cuotas que vencen, no el precio completo.`} />

      <div>
        <p className="text-aux font-semibold text-gray-800 mb-1.5">Por plan de cuotas</p>
        <p className="text-aux text-gray-500 mb-2 leading-relaxed">
          Cuánto querés pagar por mes en cada plan. El "llevás" es lo que ya tenés comprometido
          en <strong className="capitalize">{mesLabel(mesVer)}</strong> — cambiá de mes arriba y
          los números se mueven con él. Los intereses y cargos del banco no cuentan acá: no los
          elegiste vos.
        </p>
        <div className="space-y-2">
          {PLANES_TOPEABLES.map(n => (
            <FilaTope key={n} fmt={fmt} mo={mo}
                  label={n === 1 ? '🧾 1 pago' : `💳 ${n} cuotas`}
                  valor={planes[n]}
                  onChange={(v) => setPlanes(p => ({ ...p, [n]: v }))}
                  usado={usadoPlan(n)} />
          ))}
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center text-aux">
          Cancelar
        </button>
        <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center text-aux">
          {saving ? 'Guardando...' : 'Guardar topes'}
        </button>
      </div>
    </ModalBase>
  )
}
