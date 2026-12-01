// src/components/History/ComparacionCategorias.jsx
//
// v2.603.0: EN QUÉ SE ME ESTÁ YENDO, CONTRA LOS MESES DE ATRÁS.
//
// "Me gustaría que agreguemos un tile de comparación con meses pasados en base
// a los diferentes gastos que se hicieron."
//
// La lista de arriba contesta "¿en qué gasté este mes?" y ordena por tamaño.
// Eso no dice si algo se está yendo: Servicios puede ser el 21% todos los meses
// —y entonces no hay nada que mirar— o haber sido el 12% hasta el mes pasado.
// Es otra pregunta, y por eso es otro bloque y no una columna más.
//
// ⚠️ ACÁ NO SE CALCULA PLATA. Entran las filas ya armadas por
// `categoriasPorMes` (utils/informes/bloquesMes.js), que a su vez se alimenta
// de la MISMA función que arma la lista de arriba. Si este bloque sumara por su
// cuenta, la lista diría $857.815 en Servicios y el renglón de abajo, al
// compararlo, diría otro número: dos reglas parecidas en la misma pantalla no
// se discuten, se desconfía de las dos.
//
// v2.688.0: LA COMPARACIÓN VIVE EN CADA RENGLÓN. Era un bloque aparte, plegado,
// que repetía las mismas categorías de la lista con sus chips. Ahora cada
// renglón de "En qué gasté" trae sus dos chips y sus barritas
// (`ComparacionDeFila`), y arriba queda UN renglón que dice contra qué se
// compara y el resumen (`CabeceraComparacion`, el default).
//
// ⚠️ Y DOS COMPARACIONES, NO UNA. Contra el mes anterior contesta "¿este mes
// gasté más?"; contra el promedio de los previos contesta "¿es un mes raro o
// viene subiendo hace rato?". Un mes puntual caro y una tendencia se ven igual
// si solo mirás el mes anterior.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { mesLabelKey, mesCortoKey } from '../../utils/fechasMes'
import { formatMonto } from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos' // v2.842.0
import ModalBase from '../UI/ModalBase' // v2.698.0: el modal de las barritas
import ModalTablaMeses from './ModalTablaMeses' // v2.903.0
import { titularDeCambios, serieConMesesCompletos, tablaDeMeses } from '../../utils/informes/bloquesMes' // v2.604.0 · v2.847.0 · v2.903.0

// ⚠️ Entero, como los porcentajes de la lista de arriba (`pct.toFixed(0)`).
// Un "42,9%" al lado de un "21%" se lee como dos escalas distintas, y el
// decimal no cambia ninguna decisión.
const pctTexto = (v) => `${v.delta > 0 ? '+' : ''}${Math.round(v.pct)}%`

/**
 * El chip de una variación. Sin base no hay porcentaje: apareció.
 * v2.839.0: `subirEsBueno` para INGRESOS: cobrar más es verde y cobrar menos,
 * rojo. En gastos (el default) es al revés. La flecha dice el sentido; el
 * color dice si es bueno.
 */
// v2.841.0: la DIFERENCIA en plata, sin centavos ("-$ 783.384"): el % solo no
// dice si es mucho o poco. v2.842.0: en todas las comparaciones (`conMonto`),
// y respeta el 👁️ de esconder montos.
const montoTexto = (v, oculto) => {
  const n = Math.round(Math.abs(v.delta))
  const t = `${v.delta > 0 ? '+' : '-'}${formatMonto(n).replace(/,00$/, '')}`
  return oculto ? enmascarar(t) : t
}

/**
 * @param compacto  sin el "vs …" escrito (va en el `title`): para los tiles
 *                  angostos, donde el renglón entero no entra.
 */
// v2.903.0: `apilado` = el % arriba y la plata abajo, en dos renglones. En los
// tiles por medio (de a tres en el teléfono) los dos juntos no entraban y el
// monto quedaba "-$ 290.…": justo lo que dice si es mucho o poco.
export function Chip({ v, contra, subirEsBueno = false, conMonto = true, compacto = false, apilado = false }) {
  const { oculto } = useOcultarSaldos()
  if (!v) return null
  if (!v.hayBase) {
    // ⚠️ "Un porcentaje sobre cero no existe": si antes no se gastó nada en
    // esto, no aumentó 100% — apareció, y se dice así.
    return v.valor > 0
      ? <span className="text-nota px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
          {compacto ? 'nuevo' : `nuevo · no estaba ${contra}`}
        </span>
      : null
  }
  if (!v.relevante) {
    return <span className="text-nota px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
      {compacto ? 'igual' : `igual ${contra}`}
    </span>
  }
  const sube = v.delta > 0
  const bueno = subirEsBueno ? sube : !sube
  if (apilado) {
    return (
      <span data-chip-variacion={bueno ? 'bueno' : 'malo'} data-chip-apilado title={contra}
            className={`text-nota px-1 py-0.5 rounded inline-flex flex-col items-center leading-tight max-w-full ${
        bueno ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
        <span className="whitespace-nowrap">{sube ? '↑' : '↓'} {pctTexto(v)}</span>
        {conMonto && Number.isFinite(v.delta) && (
          <strong className="font-semibold whitespace-nowrap tabular-nums" data-chip-monto>{montoTexto(v, oculto)}</strong>
        )}
      </span>
    )
  }
  return (
    <span data-chip-variacion={bueno ? 'bueno' : 'malo'} title={compacto ? contra : undefined}
          className={`text-nota px-1.5 py-0.5 rounded ${compacto ? 'inline-block max-w-full truncate ' : ''}${
      bueno ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
      {sube ? '↑' : '↓'} {pctTexto(v)}
      {conMonto && Number.isFinite(v.delta) && <strong className="font-semibold" data-chip-monto> · {montoTexto(v, oculto)}</strong>}
      {!compacto && <>{' '}{contra}</>}
    </span>
  )
}

// v2.845.0: con el mes en curso el chip compara AL MISMO DÍA y eso se
// escribe; al lado va el mes anterior entero (`MesEnteroAnterior`).
/** "Septiembre de 2026 del 1 al 7" / "Septiembre de 2026": contra qué compara el chip. */
export const contraDe = (anterior, alDia) => `vs ${mesLabelKey(anterior)}${alDia ? ` del 1 al ${alDia}` : ''}`

/** El mes anterior entero, en gris, para leer al lado del chip cortado al día. */
export function MesEnteroAnterior({ anterior, entero, tono = 'text-gray-500' }) {
  const { oculto } = useOcultarSaldos()
  if (entero == null || !anterior) return null
  const t = `${entero < 0 ? '-' : ''}${formatMonto(Math.round(Math.abs(entero))).replace(/,00$/, '')}`
  return (
    <span className={`text-nota ${tono}`} data-mes-entero-anterior
          title={`${mesLabelKey(anterior)} completo`}>
      {mesCortoKey(anterior)} entero: <span className="tabular-nums">{oculto ? enmascarar(t) : t}</span>
    </span>
  )
}

/**
 * Las barritas de la serie. La última es el mes que estás mirando.
 *
 * v2.698.0: se TOCAN y abren un modal con los números que las forman. Unas
 * barritas sin números muestran la forma pero no contestan "¿cuánto fue en
 * junio?", que es lo primero que uno se pregunta al verlas.
 *
 * ⚠️ No es un <button>: vive adentro de renglones que ya son botones (tocar
 * el renglón filtra) y un botón adentro de otro no es HTML válido. Por eso un
 * span con rol de botón, y el toque no sigue hasta el renglón.
 */
// v2.846.0: `claro` = barras blancas, para ir adentro de un tile de color. Un
// valor NEGATIVO (el sobrante de un mes en rojo) se dibuja por su tamaño, en rosa.
// v2.847.0: `mesCompleto` = { mes, marcado, onMarcar } (solo la serie de
// INGRESOS lo manda): el modal ofrece comparar meses enteros y marcar que el
// mes ya está completo. Marcado, las barritas también son las de meses enteros.
export function Serie({ porMes: porMesCortado, maximo: maximoCortado, titulo = 'Mes a mes', alDia = null, claro = false, mesCompleto = null }) {
  const [abierto, setAbierto] = useState(false)
  const enteros = alDia && mesCompleto?.marcado ? serieConMesesCompletos(porMesCortado) : null
  const porMes = enteros?.porMes || porMesCortado
  const maximo = enteros ? enteros.maximo : maximoCortado
  const abrir = (e) => { e.stopPropagation(); e.preventDefault?.(); setAbierto(true) }
  return (
    <>
      <span role="button" tabIndex={0} onClick={abrir}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') abrir(e) }}
            title="Ver los números de cada mes" aria-label={`Ver mes a mes: ${titulo}`}
            className={`toque flex-shrink-0 cursor-pointer rounded px-0.5 ${claro ? 'hover:bg-white/20' : 'hover:bg-gray-100'}`} data-serie>
        {/* el dibujo es decorativo: lo que se lee es el botón y el modal */}
        <span className="flex items-end gap-0.5 h-6" aria-hidden="true">
        {porMes.map((m, i) => {
          const v = Math.abs(m.gastado)
          const alto = maximo > 0 ? Math.max(Math.round((v / maximo) * 100), v > 0 ? 8 : 2) : 2
          const ultima = i === porMes.length - 1
          const color = claro
            ? (m.gastado < 0 ? 'bg-rose-200' : ultima ? 'bg-white' : 'bg-white/50')
            : (m.gastado < 0 ? 'bg-rose-300' : ultima ? 'bg-brand-600' : m.paso ? 'bg-rose-300' : 'bg-gray-300')
          return (
            <span key={m.mes}
                  className={`w-1.5 rounded-sm ${color}`}
                  style={{ height: `${alto}%` }} />
          )
        })}
        </span>
      </span>
      {abierto && <ModalSerie porMes={porMesCortado} maximo={maximoCortado} titulo={titulo} alDia={alDia} mesCompleto={mesCompleto} onClose={() => setAbierto(false)} />}
    </>
  )
}

/** Los números detrás de las barritas: un renglón por mes, el promedio y el máximo. */
// "octubre de 2026" → "Octubre de 2026" (el `capitalize` de CSS ponía "De")
const mayus = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)

export function ModalSerie({ porMes: porMesCortado, maximo: maximoCortado, titulo, onClose, alDia = null, mesCompleto = null }) {
  const { oculto: montosOcultos } = useOcultarSaldos() // v2.842.0: el 👁️ también acá
  const formatMontoV = (m) => (montosOcultos ? enmascarar(formatMonto(m)) : formatMonto(m))
  // v2.847.0: 🗓️ meses completos. Arranca prendido si el mes está marcado
  // como final; si no, al mismo día (lo justo mientras puede entrar plata).
  const puedeCompleto = !!(alDia && mesCompleto)
  const [verCompletos, setVerCompletos] = useState(!!(puedeCompleto && mesCompleto.marcado))
  const enteros = puedeCompleto && verCompletos ? serieConMesesCompletos(porMesCortado) : null
  const porMes = enteros?.porMes || porMesCortado
  const maximo = enteros ? enteros.maximo : maximoCortado
  const cortado = alDia && !enteros   // ¿se muestra "del 1 al N"?
  const previos = porMes.slice(0, -1).map(m => m.gastado).filter(v => v !== 0)
  const promedio = previos.length ? previos.reduce((a, v) => a + v, 0) / previos.length : null
  const ultimo = porMes[porMes.length - 1]
  const anterior = porMes.length > 1 ? porMes[porMes.length - 2] : null
  // ⚠️ En un portal y sin dejar pasar el toque: React sube los eventos por el
  // árbol de componentes aunque el DOM esté afuera, y el renglón de atrás se
  // filtraría al tocar cualquier cosa del modal.
  // ⚠️ v2.829.0: y POR ENCIMA de todo. Las barritas también viven adentro de
  // otros modales (🧮 Agrupados de ModalClasificar es z-70) y ModalBase es
  // z-60: se abría DETRÁS y tocar las barritas parecía no hacer nada.
  return createPortal(
    <div className="relative z-[90]" data-modal-serie onClick={(e) => e.stopPropagation()}>
      <ModalBase titulo={`📊 ${titulo}`} sub="Lo que forma las barritas, mes por mes" color="from-brand-500 to-brand-700" onClose={onClose}>
        {puedeCompleto && (
          <div className="space-y-2" data-meses-completos>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1" role="group" aria-label="Cómo comparar">
              <button type="button" aria-pressed={!verCompletos} onClick={() => setVerCompletos(false)} data-modo-serie="alDia"
                      className={`py-2 rounded-lg text-aux font-semibold ${!verCompletos ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>
                📅 Del 1 al {alDia}
              </button>
              <button type="button" aria-pressed={verCompletos} onClick={() => setVerCompletos(true)} data-modo-serie="completos"
                      className={`py-2 rounded-lg text-aux font-semibold ${verCompletos ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>
                🗓️ Meses completos
              </button>
            </div>
            {/* v2.848.0: la marca es POR INGRESO, en su propio modal */}
            <button type="button" onClick={mesCompleto.onAbrir} data-abrir-terminados
                    className={`w-full text-left rounded-xl border px-3 py-2 text-aux ${mesCompleto.marcado
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
              <strong>✅ ¿Qué ingresos ya entraron enteros?</strong>{' '}
              {mesCompleto.total ? `${mesCompleto.terminadas} de ${mesCompleto.total} marcados` : ''} · Marcá cada uno →
            </button>
          </div>
        )}
        {/* v2.763.0: ⚠️ con el mes en curso, cada mes va CORTADO al mismo día.
            Sin decirlo, "Septiembre $3.499" parecía el mes entero (fue mucho
            más) y la comparación parecía rota. */}
        {cortado && (
          <p className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-aux text-blue-900 leading-relaxed" data-serie-al-dia>
            📅 Este mes va por el día <strong>{alDia}</strong>. Para comparar parejo, cada mes se cuenta
            solo <strong>del 1 al {alDia}</strong>. Abajo de cada monto, en gris, lo que fue el mes entero.
          </p>
        )}
        {enteros && (
          <p className={`rounded-xl border px-3 py-2 text-aux leading-relaxed ${mesCompleto.marcado
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`} data-serie-completos>
            🗓️ Cada mes anterior va <strong>entero</strong>. {mayus(ultimo?.label)} va por el día {alDia}
            {mesCompleto.marcado ? ' y marcaste que todos los ingresos ya entraron: la comparación es entre números finales.'
              : ': si todavía puede entrar plata, va a parecer que bajó.'}
          </p>
        )}
        {enteros?.comparacion && anterior && (
          <p className="flex flex-wrap items-center gap-1 text-aux text-gray-700" data-comparacion-completos>
            {mayus(ultimo.label)} contra {anterior.label} entero:
            <Chip v={enteros.comparacion} contra={`vs ${mesLabelKey(anterior.mes)} entero`} subirEsBueno compacto />
          </p>
        )}
        <div className="space-y-1.5">
          {porMes.map((m, i) => {
            const ultima = i === porMes.length - 1
            return (
              <div key={m.mes} className="flex items-center gap-2">
                <span className={`w-24 text-aux flex-shrink-0 ${ultima ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
                  {mayus(m.label)}{ultima ? ' ◀' : ''}
                  {(cortado || (enteros && ultima)) && <span className="block text-nota text-gray-500 font-normal">del 1 al {alDia}</span>}
                  {enteros && !ultima && <span className="block text-nota text-gray-500 font-normal">mes entero</span>}
                </span>
                <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                  <span className={`block h-full rounded-full ${m.gastado < 0 ? 'bg-rose-400' : ultima ? 'bg-brand-600' : m.paso ? 'bg-rose-400' : 'bg-gray-400'}`}
                        style={{ width: `${maximo > 0 ? (Math.abs(m.gastado) / maximo) * 100 : 0}%` }} />
                </span>
                <span className={`w-28 text-right text-aux tabular-nums flex-shrink-0 ${ultima ? 'font-bold text-gray-900' : 'text-gray-700'}`}>
                  {m.gastado !== 0 ? formatMontoV(m.gastado) : '—'}
                  {cortado && !ultima && m.completo != null && (
                    <span className="block text-nota text-gray-500 font-normal" data-mes-entero>
                      mes entero {m.completo !== 0 ? formatMontoV(m.completo) : '—'}
                    </span>
                  )}
                </span>
              </div>
            )
          })}
        </div>
        <div className="rounded-xl bg-gray-50 px-3 py-2 space-y-0.5 text-aux text-gray-700">
          {promedio != null && <p>Promedio de los meses previos con movimiento{cortado ? ` (del 1 al ${alDia})` : enteros ? ' (enteros)' : ''}: <strong>{formatMontoV(promedio)}</strong></p>}
          <p>El más alto{cortado ? ` (del 1 al ${alDia})` : ''}: <strong>{formatMontoV(maximo)}</strong></p>
          {ultimo?.tope > 0 && <p>Tope de {ultimo.label}: <strong>{formatMontoV(ultimo.tope)}</strong></p>}
          {porMes.some(m => m.paso) && <p className="text-rose-700">En rojo, los meses en que se pasó del tope que tenía entonces.</p>}
        </div>
        <button type="button" onClick={onClose} className="btn-secondary w-full py-2">Cerrar</button>
      </ModalBase>
    </div>,
    document.body)
}

/**
 * Los dos chips y las barritas de UNA categoría, para ir adentro de su renglón.
 * @param fila     una fila de `categoriasPorMes().filas`
 * @param anterior la clave del mes anterior (para decir contra qué)
 */
export function ComparacionDeFila({ fila, anterior, titulo = null, subirEsBueno = false, conMonto = true }) {
  if (!fila) return null
  return (
    <span className="flex items-center justify-between gap-2 mt-1">
      <span className="flex flex-wrap items-center gap-1 min-w-0">
        {/* v2.848.0: un ingreso marcado ✅ Terminó se compara entero, y el rótulo lo dice */}
        <Chip v={fila.comparacion} subirEsBueno={subirEsBueno} conMonto={conMonto}
              contra={fila.ajuste === 'entero' ? `vs ${mesLabelKey(anterior)} entero`
                : fila.ajuste === 'mixto' ? `vs ${mesLabelKey(anterior)} ajustado` : contraDe(anterior, fila.alDia)} />
        <Chip v={fila.vsPromedio} contra="vs el promedio" subirEsBueno={subirEsBueno} conMonto={conMonto} />
        {fila.alDia && fila.ajuste !== 'entero' ? <MesEnteroAnterior anterior={anterior} entero={fila.mesEnteroAnterior} /> : null}
        {fila.ajuste ? <span className="text-nota text-emerald-700" data-fila-ajustada={fila.ajuste}>✅ {fila.ajuste === 'entero' ? 'terminado' : 'en parte terminado'}</span> : null}
      </span>
      <Serie porMes={fila.porMes} maximo={fila.maximo} alDia={fila.alDia || null}
             titulo={titulo || `${fila.icono ? `${fila.icono} ` : ''}${fila.nombre || 'Mes a mes'}`} />
    </span>
  )
}

/**
 * El renglón de arriba de la lista: CONTRA QUÉ se compara y el hallazgo.
 * ⚠️ Decir contra qué es parte del número: "bajó 30%" sin eso no sirve.
 * @param datos  lo que devuelve `categoriasPorMes`
 * @param alDia  si se cortó al mismo día de cada mes, cuál (null = meses enteros)
 * @param label  (categoriaValue) => etiqueta con su emoji
 */
export default function CabeceraComparacion({ datos, alDia = null, label = (v) => v,
                                             filtro = null, onFiltro = null, subirEsBueno = false }) {
  const [verTabla, setVerTabla] = useState(false)
  if (!datos?.hay || !datos.anterior) return null
  const titular = titularDeCambios(datos)
  // v2.743.0: con `onFiltro`, cada número es un botón que deja en la lista
  // solo esas categorías. Tocar el elegido otra vez lo saca.
  const grupo = (id, n, singular, plural, tono) => {
    if (!(n > 0)) return null
    const texto = `${n} ${n === 1 ? singular : plural}`
    if (!onFiltro) return <span className={tono}>{texto}</span>
    const activo = filtro === id
    return (
      <button type="button" key={id} aria-pressed={activo} data-filtro-cambio={id}
              onClick={() => onFiltro(activo ? null : id)}
              className={`px-2 py-2 -my-1.5 rounded-lg underline-offset-2 ${tono} ${
                activo ? 'bg-gray-100 font-semibold ring-1 ring-gray-300' : 'hover:underline'}`}>
        {texto}
      </button>
    )
  }
  const partes = titular?.hayAlgo ? [
    grupo('suben', titular.suben, 'subió', 'subieron', subirEsBueno ? 'text-emerald-700' : 'text-rose-700'),
    grupo('bajan', titular.bajan, 'bajó', 'bajaron', subirEsBueno ? 'text-rose-700' : 'text-emerald-700'),
    grupo('nuevas', titular.nuevas, 'nueva', 'nuevas', 'text-amber-700'),
  ].filter(Boolean) : []
  return (
    <div className="rounded-xl border border-gray-200 px-2.5 py-2 text-aux text-gray-600">
      {/* v2.766.0: un renglón: contra qué, y lo que cambió al lado */}
      <p className="flex flex-wrap items-center gap-x-1">
        <span className="font-semibold text-gray-800">📊 vs {mesLabelKey(datos.anterior)}</span>
        {datos.meses.length > 2 && <span className="text-gray-500">y el promedio de los {datos.meses.length - 1} previos</span>}
        {/* ⚠️ Con el mes en curso se corta al mismo día en TODOS los meses:
            15 días contra meses enteros siempre da "bajaste" y no sirve. */}
        {alDia ? <span className="text-gray-500" data-cabecera-al-dia>· mismos días: del 1 al {alDia} de cada mes</span> : null}
        {alDia && datos.ajustadas ? <span className="text-emerald-700" data-cabecera-ajustadas>· ✅ lo terminado, contra el mes entero</span> : null}
        <span className="text-gray-500">·</span>
        {!partes.length ? 'Sin cambios para destacar' : (
          <>
            {partes.map((p, i) => <span key={i} className="inline-flex items-center gap-1">{i > 0 && ' · '}{p}</span>)}
            {titular.mayorSuba && (
              <span className="text-gray-500"> · la que más, {label(titular.mayorSuba.id)} ↑{Math.round(titular.mayorSuba.pct)}%</span>
            )}
          </>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-x-3">
        {/* v2.903.0: lo mismo, para cada mes cargado y no solo el último */}
        {tablaDeMeses(datos) && (
          <button type="button" onClick={() => setVerTabla(true)} data-abrir-tabla-meses
                  className="text-aux font-semibold text-brand-600 py-2">
            📋 Ver la tabla de los meses ›
          </button>
        )}
        {onFiltro && filtro && (
          <button type="button" onClick={() => onFiltro(null)} className="text-aux font-semibold text-brand-600 py-2">
            ✕ Ver todas las categorías
          </button>
        )}
      </div>
      {verTabla && <ModalTablaMeses datos={datos} label={label} subirEsBueno={subirEsBueno} onClose={() => setVerTabla(false)} />}
    </div>
  )
}
