// src/utils/tarjetas.js
// v2.378.0: LAS CUENTAS DE LAS TARJETAS, fuera del componente.
//
// Todo esto vivía adentro de TarjetasSuite.jsx —7.000 líneas con la card, doce
// modales y estas funciones mezcladas— y era el archivo más grande de la app
// por lejos. El síntoma de que estaba mal puesto: catorce archivos importaban
// de un COMPONENTE, y uno de ellos era un util (`analisisPeriodo.js`), o sea
// que la capa de cálculo dependía de la capa de pantalla.
//
// Acá adentro no hay React ni Firebase: son funciones puras sobre los datos que
// ya están cargados. En qué resumen cae cada cuota, las fechas de cierre y
// vencimiento, los desgloses por plan, qué es un cargo financiero y qué es una
// refinanciación. Se pueden probar sin montar nada.
//
// TarjetasSuite.jsx las re-exporta para no romper lo que ya importaba de ahí.

import { sumarMeses, mesHoy } from './fechas' // v2.440.0
import { mesesEntreKeys } from './fechasMes' // v2.856.0
import { repartoDeTerceros } from './terceros' // v2.556.0

// Los centavos, redondeados. Varias funciones de acá lo definían por su
// cuenta; a nivel de módulo lo usan todas y dicen lo mismo.
const r2 = (n) => Math.round(n * 100) / 100

// ── Helpers de meses ──
export const hoyMes = mesHoy
// v2.440.0: desde `utils/fechas.js`. La de acá se caía con una clave vacía.
export { sumarMeses }
export const mesLabel = (key) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
}

// v2.57.0: fechas en formato DD-MM-AAAA para el detalle de movimientos (editables inline)
export const isoADDMM = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '—'
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}
export const ddmmAIso = (str) => {
  const m = String(str || '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
  if (!m) return null
  const dd = m[1].padStart(2, '0'), mm = m[2].padStart(2, '0'), y = m[3]
  if (+mm < 1 || +mm > 12 || +dd < 1 || +dd > 31) return null
  return `${y}-${mm}-${dd}`
}

// v2.58.0: fechas clave de un resumen (que se paga en el mes `mesKey`).
// Cierra el día C del mes anterior; vence el día V de este mes; abarca las
// compras desde el día siguiente al cierre previo hasta el cierre de este ciclo.
// v2.59.0: si el mes tiene un override manual (cierre/vence exactos), se usa.
const isoADate = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
// v2.768.0: exportada — ModalCierres y DetalleTarjeta la usaban sin importarla
export const dateAIso = (d) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''
export function fechasResumen(mesKey, diaCierre, diaVencimiento, override) {
  const C = Number(diaCierre), V = Number(diaVencimiento)
  const tieneBase = C >= 1 && C <= 31
  const [y, m] = mesKey.split('-').map(Number) // mes M (1-indexado)
  const ovCierre = isoADate(override?.cierre)
  const ovVence  = isoADate(override?.vence)
  if (!tieneBase && !ovCierre) return null
  const cierre = ovCierre || new Date(y, m - 2, C)              // día C del mes M-1
  const vence  = ovVence || ((V >= 1 && V <= 31) ? new Date(y, m - 1, V) : null)
  // período: día siguiente al cierre del ciclo anterior hasta este cierre
  const desde  = new Date(cierre.getFullYear(), cierre.getMonth() - 1, cierre.getDate() + 1)
  const hasta  = cierre
  return { cierre, vence, desde, hasta, esOverride: !!(ovCierre || ovVence) }
}
export const fmtDia = (d) => d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}` : '—'

// v2.152.0: resúmenes marcados como CERRADOS (ya los revisaste e importaste).
// Es el equivalente al cierre de mes de Movimientos: no bloquea nada, pero deja
// el estado a la vista y avisa si vas a importar de nuevo ese mismo resumen.
// Se guardan como array de 'YYYY-MM' en la cuenta de la tarjeta.
export const resumenesCerradosDe = (t) => Array.isArray(t?.resumenesCerrados) ? t.resumenesCerrados : []
export const resumenCerrado = (t, mesKey) => resumenesCerradosDe(t).includes(mesKey)

// v2.239.0: A QUÉ RESUMEN SE IMPUTA UN PAGO.
//
// Antes se deducía del mes calendario de la fecha del pago, y eso se rompe con
// los pagos fuera de término, que es lo NORMAL: si la tarjeta vence el 28 y
// pagás el 2, el pago caía en el resumen del mes siguiente. Ahora el pago
// guarda a qué resumen corresponde (`resumen_mes`) y la fecha queda solo como
// el día en que salió la plata. Los pagos viejos siguen andando por el fallback.
export const mesDelPago = (c) => c?.resumen_mes || String(c?.fecha || '').slice(0, 7)

/**
 * v3.20.0: ¿el movimiento está en esa moneda? Sin moneda escrita, es la de su
 * tarjeta (`porDefecto`): una tarjeta cargada como cuenta en USD tiene compras
 * sin `moneda` que son dólares.
 */
export const esDeLaMoneda = (c, moneda = 'ARS', porDefecto = 'ARS') => (c?.moneda || porDefecto || 'ARS') === (moneda || 'ARS')


// v2.239.0: pago mínimo de un resumen puntual, guardado en la tarjeta como
// { 'YYYY-MM': monto }. Es un dato del banco que no se puede calcular.
export const pagoMinimoDe = (t, mesKey) => Number(t?.pagoMinimoPorMes?.[mesKey]) || 0

// v2.44.0: colores por plan de cuotas (compartidos por importador y detalle)
// v2.537.0: `cabecera` es el encabezado plegable del plan, pintado ENTERO del
// color del plan (no un chip de color sobre blanco). Un tono más fuerte que
// `fondo`, que es el de los renglones de abajo: así el encabezado se lee como
// el techo de su grupo y no como una cuota más.
// v2.725.0: `cabecera` bajó un tono (-200 → -100): el encabezado es un índice,
// no una tarjeta. Sigue pintado entero del color del plan.
export const ESTILOS_PLAN = {
  emerald: { chip: 'bg-emerald-200 text-emerald-800', sel: 'bg-emerald-50 border-emerald-200',  check: 'accent-emerald-600', fondo: 'bg-emerald-100/90 border border-emerald-200', cabecera: 'bg-emerald-100 border-emerald-200 text-emerald-900 hover:bg-emerald-200/70' },
  blue:    { chip: 'bg-blue-200 text-blue-800',       sel: 'bg-blue-50 border-blue-200',        check: 'accent-blue-600',    fondo: 'bg-blue-100/90 border border-blue-200', cabecera: 'bg-blue-100 border-blue-200 text-blue-900 hover:bg-blue-200/70' },
  purple:  { chip: 'bg-purple-200 text-purple-800',   sel: 'bg-purple-50 border-purple-200',    check: 'accent-purple-600',  fondo: 'bg-purple-100/90 border border-purple-200', cabecera: 'bg-purple-100 border-purple-200 text-purple-900 hover:bg-purple-200/70' },
  amber:   { chip: 'bg-amber-200 text-amber-800',     sel: 'bg-amber-50 border-amber-200',      check: 'accent-amber-600',   fondo: 'bg-amber-100/90 border border-amber-200', cabecera: 'bg-amber-100 border-amber-200 text-amber-900 hover:bg-amber-200/70' },
  orange:  { chip: 'bg-orange-200 text-orange-800',   sel: 'bg-orange-50 border-orange-200',    check: 'accent-orange-600',  fondo: 'bg-orange-100/90 border border-orange-200', cabecera: 'bg-orange-100 border-orange-200 text-orange-900 hover:bg-orange-200/70' },
  red:     { chip: 'bg-red-200 text-red-800',         sel: 'bg-red-50 border-red-200',          check: 'accent-red-600',     fondo: 'bg-red-100/90 border border-red-200', cabecera: 'bg-red-100 border-red-200 text-red-900 hover:bg-red-200/70' },
  slate:   { chip: 'bg-slate-300 text-slate-800',     sel: 'bg-slate-100 border-slate-300',     check: 'accent-slate-600',   fondo: 'bg-slate-100 border border-slate-200', cabecera: 'bg-slate-100 border-slate-200 text-slate-900 hover:bg-slate-200/70' },
  rose:    { chip: 'bg-rose-200 text-rose-800',       sel: 'bg-rose-50 border-rose-200',        check: 'accent-rose-600',    fondo: 'bg-rose-100/90 border border-rose-200', cabecera: 'bg-rose-100 border-rose-200 text-rose-900 hover:bg-rose-200/70' },
  // v2.305.0: el Pago FLEX tiene su propio color, aparte de los planes de cuotas
  fuchsia: { chip: 'bg-fuchsia-200 text-fuchsia-800', sel: 'bg-fuchsia-50 border-fuchsia-200',  check: 'accent-fuchsia-600', fondo: 'bg-fuchsia-100/90 border border-fuchsia-200', cabecera: 'bg-fuchsia-100 border-fuchsia-200 text-fuchsia-900 hover:bg-fuchsia-200/70' },
}
export const colorDePlan = (n) => n === 1 ? 'emerald' : ({ 3: 'blue', 6: 'purple', 9: 'amber', 12: 'orange', 18: 'red' }[n] || 'slate')

// v2.61.0: nombre a mostrar = nombre_real (el que vos ponés) o, si no hay, el
// que quedó registrado en el comprobante (receptor).
export const nombreEfectivo = (c) => (c?.nombre_real || c?.receptor || 'Consumo')

// v2.265.0: cuántos gastos importables trae un análisis. Los planes agrupados
// (las "Compras en Z" de Naranja) cuentan como UNO: el banco cobra el renglón
// acumulado, no las compras que lo forman.
export const cuantosDetectados = (a) =>
  (a?.cuotas_activas?.length || 0)
  + (a?.consumos_un_pago?.length || 0)
  + (a?.planes_agrupados?.length || 0)

// v2.231.0: intereses, impuestos y comisiones NO son un consumo de 1 pago.
// Mezclarlos en "🧾 1 pago" escondía cuánta plata del resumen se va en costo
// financiero, que es justo lo que uno quiere mirar aparte.
//
// El importador los guarda como "Cargo: <concepto>", pero los que vienen de
// antes (o cargados a mano) usan los nombres del banco, así que se reconocen
// también por palabra clave.
// v2.488.0: `interes` iba con \b al final, así que "INTERESES FINANCIEROS"
// —que es como lo nombra el resumen de Naranja— no enganchaba y el interés
// se contaba como una compra más. El plural va contemplado.
// v2.493.0: `seguro` a secas se sacó de la lista.
//
// Un resumen trae dos cosas muy distintas con esa palabra: el SEGURO DE VIDA
// SOBRE SALDO DEUDOR que cobra el banco (un cargo) y "SEGURO MERCANTIL
// ANDINA", que es una póliza que compraste (un consumo como cualquier otro).
// Con la palabra suelta, la segunda desaparecía del análisis de consumo y
// aparecía en "Intereses y cargos" sin que nadie lo notara.
//
// Ahora se pide el contexto de los seguros que SÍ son del banco. Si alguno
// queda afuera, se marca a mano desde ✏️ Corregir el plan — que ahora sí
// funciona. Entre los dos errores posibles, este es el barato: que falte
// marcar uno se ve; que una compra se esconda sola, no.
const RE_CARGO = /\b(cargo|impuesto|sello|iva|inter[eé]ses?|punit|comision|comisión|percepcion|percepción|financiacion|financiación|gasto adm|adelanto)\b|seguro\s+(de\s+vida|s\/?\s*saldo|sobre\s+saldo|de\s+compra|cuota\s+protegida|protegid)/i
export const esCargoFinanciero = (c) => {
  if (!c) return false
  // v2.493.0: el marcado explícito manda EN LOS DOS SENTIDOS.
  //
  // Antes solo se honraba el `true`. El `false` caía al regex de abajo, así que
  // "✏️ Corregir el plan" ofrecía destildar "es un cargo del banco" —con ese
  // texto exacto— y el movimiento volvía solo al grupo de cargos en el
  // siguiente render. La pantalla prometía algo que el cálculo deshacía.
  if (c.es_cargo_financiero === true) return true
  if (c.es_cargo_financiero === false) return false
  if ((Number(c.cuotas) || 1) > 1) return false      // un cargo nunca va en cuotas
  return RE_CARGO.test(`${c.nombre_real || ''} ${c.receptor || ''}`)
}

// Agrupación CRUDA, solo por plan de cuotas (más los cargos aparte).
// Es la que necesita el importador: en el resumen del banco un Pago FLEX viene
// como una cuota más ("3/12"), así que para cruzar lo cargado contra lo que
// dice el resumen hay que agrupar igual que el banco. Y es la que usan los
// topes de consumo, que son sobre COMPRAS nuevas en N cuotas.
export const grupoDeCuotaCrudo = (comp, n) => esCargoFinanciero(comp) ? 'cargo' : n

// v2.306.0: ¿este plan es una refinanciación?
//
// Hay dos formas de saberlo y NO son intercambiables:
//   · `refinanciacion: true` lo escribe el registro del Pago FLEX o vos al
//     declararlo. Es el que manda para el GASTO REAL, porque saca el capital
//     de lo gastado (son compras viejas que ya contaste).
//   · el NOMBRE del renglón del resumen. Naranja los importa como "OPCION
//     ELEGIDA MAY/26 -PAGO DIGI", que no deja lugar a dudas.
//
// Para AGRUPAR alcanza con el nombre: es solo cómo se ve. Para tocar el gasto
// real hace falta la marca explícita — adivinarlo por el nombre y hacer
// desaparecer plata del gasto sería exactamente lo que no hay que hacer.
const RE_REFI = /opci[oó]n\s*elegida|pago\s*flex|pago\s*digi|refinanciaci[oó]n/i
export const esRefiPlan = (c) =>
  c?.refinanciacion === true
  || RE_REFI.test(`${c?.nombre_real || ''} ${c?.receptor || ''}`)

// v2.305.0: agrupación de LECTURA. Las refinanciaciones (Pago FLEX / opción
// elegida) van juntas a su propio grupo, sin importar en cuántas cuotas quedó
// cada una. Repartidas entre "3 cuotas", "6 cuotas" y "12 cuotas" se perdían
// de vista, y son justamente lo que uno quiere mirar aparte: cuánta plata del
// resumen se va en refinanciar y no en comprar.
export const grupoDeCuota = (comp, n) =>
  esCargoFinanciero(comp) ? 'cargo' : esRefiPlan(comp) ? 'flex' : n

/**
 * v2.538.0: EL COLOR DE UN PLAN, con lo que hayas elegido vos.
 *
 * Los de fábrica (1 pago verde, 3× azul, 6× violeta…) son una escala
 * CATEGÓRICA: existen para distinguirse entre sí, no para gustar. Pero cuál va
 * con cuál es tuyo — el que mira el resumen todos los meses sos vos.
 *
 * Se guardan en el hogar (`coloresPlan`, ver `coloresPlanDelHogar`) y lo que no
 * esté ahí sigue con el de siempre: si nunca tocás nada, no cambia nada.
 */
const clavePlanColor = (g) => String(g)
export const colorDeGrupo = (g, colores = null) => {
  const propio = colores?.[clavePlanColor(g)]
  if (propio && ESTILOS_PLAN[propio]) return propio
  return g === 'cargo' ? 'rose' : g === 'flex' ? 'fuchsia' : colorDePlan(g)
}

/**
 * Los colores elegidos, filtrados: solo claves con texto y colores que existen
 * en `ESTILOS_PLAN`. Un color inventado dejaría la sección SIN estilo, así que
 * acá se descarta y el plan vuelve al de fábrica.
 */
export function coloresPlanDelHogar(hogar) {
  const crudo = hogar?.coloresPlan
  if (!crudo || typeof crudo !== 'object') return {}
  const out = {}
  Object.entries(crudo).forEach(([k, v]) => {
    const clave = String(k ?? '').trim()
    if (clave && typeof v === 'string' && ESTILOS_PLAN[v]) out[clave] = v
  })
  return out
}
// v2.543.0: el nombre del plan SIN la cantidad. Existía solo pegado al número
// (`labelDeGrupo`), y para una tabla donde la cantidad va en su columna hacía
// falta el nombre solo. Es UNA definición: `labelDeGrupo` se arma con esta.
export const nombreDeGrupo = (g) =>
  g === 'cargo' ? '🏦 Intereses y cargos'
    : g === 'flex' ? '🍊 Pago FLEX'
    : g === 1 ? '🧾 1 pago'
    : `💳 ${g} cuotas`
export const labelDeGrupo = (g, cant) => `${nombreDeGrupo(g)} · ${cant}`

// Orden de lectura: primero los planes por cantidad de cuotas y al final los
// dos bloques que son costo financiero — el FLEX y los cargos del banco.
const PESO_GRUPO = { flex: 1, cargo: 2 }
export const ordenDeGrupo = (a, b) =>
  ((PESO_GRUPO[a] || 0) - (PESO_GRUPO[b] || 0)) || ((Number(a) || 0) - (Number(b) || 0))

// v2.307.0: DE QUÉ ESTÁ HECHO EL TOTAL DEL RESUMEN.
//
// El número grande no dice nada por sí solo: $3.158.724 puede ser un mes que
// te mandaste o un mes en que casi no compraste y estás pagando el año pasado.
// Estas cuatro partes no se pisan y suman exacto el total, así que contestan
// la única pregunta que importa cuando lo abrís: ¿esto es de lo que compré, de
// lo que venía arrastrando, de refinanciar, o es el banco cobrándome?
export const BLOQUES_RESUMEN = [
  { id: 'nuevas',      filtro: 'primeras',    icono: '🆕', label: 'Cuotas nuevas', barra: 'bg-emerald-300',
    ayuda: 'Lo comprado en este ciclo: las compras en 1 pago y la 1ª cuota de las financiadas' },
  { id: 'arrastradas', filtro: 'arrastradas', icono: '↩️', label: 'Arrastradas',   barra: 'bg-blue-300',
    ayuda: 'Cuotas de compras de meses anteriores que siguen cayendo' },
  { id: 'flex',        filtro: 'flex',        icono: '🍊', label: 'Pago FLEX',     barra: 'bg-fuchsia-300',
    ayuda: 'Cuotas de deuda refinanciada con FLEX: no es consumo nuevo' },
  { id: 'cargos',      filtro: 'cargo',       icono: '🏦', label: 'Intereses y cargos', barra: 'bg-rose-300',
    ayuda: 'Intereses, punitorios, IVA, sellos y mantenimiento' },
]

export const bloqueDeCuota = (q) => {
  const g = grupoDeCuota(q?.comp, q?.n)
  if (g === 'cargo') return 'cargos'
  if (g === 'flex')  return 'flex'
  return (Number(q?.k) || 1) > 1 ? 'arrastradas' : 'nuevas'
}

/**
 * v2.310.0: EL HISTÓRICO — el mismo desglose, mes tras mes.
 *
 * Un resumen suelto no dice si venís mejorando o hundiéndote. Doce en fila sí:
 * ahí se ve si la parte verde (lo que comprás) va creciendo o si la fucsia (lo
 * que refinanciás) se está comiendo el mes. Y como las cuotas futuras ya están
 * cargadas, los meses que vienen se calculan igual — sin adivinar nada.
 */
export function historicoMensual(gastos = [], opciones = {}) {
  const { cuotasDe = () => [], cierreDe = () => null, mesActual = '', atras = 8, adelante = 8 } = opciones
  const porMes = {}
  ;(gastos || []).forEach(c => {
    cuotasDe(c, cierreDe(c)).forEach(q => {
      if (!q?.mesVence) return
      ;(porMes[q.mesVence] = porMes[q.mesVence] || []).push(q)
    })
  })
  const todos = Object.keys(porMes).sort().map(mes => ({
    mes, futuro: !!mesActual && mes > mesActual, esActual: mes === mesActual,
    ...desgloseResumen(porMes[mes]),
  }))
  const i = todos.findIndex(m => m.mes >= mesActual)
  const corte = i === -1 ? todos.length : i
  const meses = todos.slice(Math.max(0, corte - atras), corte + adelante + 1)
  const suma = (ms, k) => ms.reduce((s, m) => s + m[k].total, 0)
  const pas = meses.filter(m => !m.futuro), fut = meses.filter(m => m.futuro)
  return {
    meses,
    max: Math.max(...meses.map(m => m.total), 1),
    pasados: pas, futuros: fut,
    // Los totales de cada lado, para poder decir "venís de" y "vas a"
    totalPasado: pas.reduce((s, m) => s + m.total, 0),
    flexPasado:  suma(pas, 'flex'),
    totalFuturo: fut.reduce((s, m) => s + m.total, 0),
    flexFuturo:  suma(fut, 'flex'),
  }
}

/**
 * v2.316.0: las cuotas de un mes repartidas POR PLAN — {1: x, 6: y, flex: z}.
 *
 * Es lo que hay que mirar para poner un tope por plan: no cuánto COMPRASTE en
 * N cuotas este ciclo (eso es una sola compra), sino cuánto vas a PAGAR ese mes
 * en cada plan, que es la plata que sale de verdad. Los cargos del banco quedan
 * afuera: no los elegiste vos.
 */
export function porPlanDeCuotas(cuotas = []) {
  const acc = {}
  ;(cuotas || []).forEach(q => {
    const g = grupoDeCuota(q?.comp, q?.n)
    if (g === 'cargo') return
    const k = g === 'flex' ? 'flex' : q.n
    acc[k] = (acc[k] || 0) + (Number(q?.montoCuota) || 0)
  })
  return acc
}

/**
 * v2.543.0: EL RESUMEN ABIERTO POR PLAN DE CUOTAS, con cantidad y monto.
 *
 * "Me gustaría que haya un lugar donde yo pueda ver la cantidad de cuotas en
 * uno, la cantidad de cuotas en tres, en total —un número global— más allá de
 * que esté separado por las tres tarjetas."
 *
 * `desgloseResumen` contesta de DÓNDE viene la plata (nuevas / arrastradas /
 * FLEX / cargos) y `porPlanDeCuotas` daba solo montos, sin cuántas cuotas son y
 * dejando los cargos afuera. Esto contesta EN QUÉ PLAN está: cuántas cuotas de
 * 1 pago, cuántas de 3, cuánto suma cada una.
 *
 * Agrupa igual que el detalle de una tarjeta (`grupoDeCuota`), así el mismo
 * plan es el mismo renglón y el mismo color en las dos pantallas.
 *
 * @returns [{ grupo, nombre, cant, total }] en el orden de lectura de siempre
 */
export function planesDelResumen(cuotas = []) {
  const acc = new Map()
  ;(cuotas || []).forEach(q => {
    const g = grupoDeCuota(q?.comp, q?.n)
    if (!acc.has(g)) acc.set(g, { grupo: g, cant: 0, total: 0 })
    const a = acc.get(g)
    a.cant += 1
    a.total += Number(q?.montoCuota) || 0
  })
  return [...acc.values()]
    .map(a => ({ ...a, total: Math.round(a.total * 100) / 100, nombre: nombreDeGrupo(a.grupo) }))
    .sort((a, b) => ordenDeGrupo(a.grupo, b.grupo))
}

/**
 * v2.544.0: QUÉ HAY ADENTRO de un montón de cuotas, repartido por lo que pidas.
 *
 * "El primero, el de 47%: quiero saber qué tiene adentro."
 *
 * `planesDelResumen` contesta cuánto hay en cada plan, pero un plan de 61
 * cuotas y $2.167.633 no dice en qué se fue. Esto lo abre por la clave que le
 * pases —la categoría, tu grupo de tarjeta, la tarjeta— sin saber qué es
 * ninguna de las tres: la pantalla decide con qué lente mirar.
 *
 * Ordenado por plata, de mayor a menor: lo primero que se ve es lo que explica
 * el número.
 *
 * @param claveDe (q) => 'supermercado'  la clave por la que agrupar
 * @returns [{ clave, cant, total }]
 */
export function repartoDeCuotas(cuotas = [], claveDe = () => '—') {
  const acc = new Map()
  ;(cuotas || []).forEach(q => {
    const clave = claveDe(q) ?? '—'
    if (!acc.has(clave)) acc.set(clave, { clave, cant: 0, total: 0 })
    const a = acc.get(clave)
    a.cant += 1
    a.total += Number(q?.montoCuota) || 0
  })
  return [...acc.values()]
    .map(a => ({ ...a, total: Math.round(a.total * 100) / 100 }))
    .sort((a, b) => b.total - a.total)
}

export function desgloseResumen(cuotas = []) {
  const acc = {
    nuevas:      { total: 0, cant: 0 }, arrastradas: { total: 0, cant: 0 },
    flex:        { total: 0, cant: 0 }, cargos:      { total: 0, cant: 0 },
  }
  ;(cuotas || []).forEach(q => {
    const b = acc[bloqueDeCuota(q)]
    b.total += Number(q?.montoCuota) || 0
    b.cant  += 1
  })
  return { ...acc, total: Object.values(acc).reduce((s, b) => s + b.total, 0) }
}

/**
 * v2.370.0: LOS NÚMEROS DE UNA TARJETA EN CUALQUIER MES.
 *
 * `dataPorTarjeta` calcula todo esto para el mes en curso, una vez y para todas
 * las tarjetas, porque es lo que necesitan la lista, los avisos y el ratio de
 * endeudamiento. Pero la card ahora se puede navegar mes a mes, y para un mes
 * que no es el de hoy hace falta la misma cuenta con otra fecha.
 *
 * Devuelve la MISMA forma que una fila de `dataPorTarjeta` en los campos que usa
 * la card, así se pueden intercambiar sin tocar nada más.
 */
/**
 * v2.556.0: LO QUE LE DEBÉS A LA TARJETA QUE EN REALIDAD ES DE OTRO.
 *
 * Las cuotas que todavía no vencieron de las compras marcadas como de un
 * tercero. Es el pedazo del límite que está ocupado por plata ajena: el banco
 * no sabe nada de eso —te lo cobra a vos igual— pero saberlo cambia qué tan
 * apretado estás de verdad.
 *
 * @param desdeMes  'YYYY-MM'; por defecto el mes actual
 */
export function deTercerosEnTarjeta(tarjeta, comprobantes = [], desdeMes = mesHoy()) {
  const cuotas = []
  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || c?.cuenta_origen_id !== tarjeta?.id) return
    // El filtro de verdad lo hace `repartoDeTerceros`; acá se sale antes para
    // no calcular las cuotas de cada compra de la tarjeta al pedo.
    if (c?.de_tercero !== true) return
    cuotasDelGasto(c, tarjeta).forEach(q => {
      if (q.mesVence >= desdeMes) cuotas.push({ comp: c, montoCuota: q.montoCuota })
    })
  })
  return repartoDeTerceros(cuotas, (q) => q.montoCuota)
}

export function datosDeMes(tarjeta, comprobantes = [], mesKey) {
  const mesProx = sumarMeses(mesKey, 1)
  const out = {
    cuotasEsteMes: [], cuotasProxMes: [],
    totalEsteMes: 0, totalProxMes: 0,
    comprasCicloTotal: 0, comprasCicloCant: 0, comprasCicloPorPlan: {},
    pagadoEsteMes: 0, pagosEsteMes: 0,
    comprometidoFuturo: 0, pendienteEnCuotas: 0,
  }
  if (!tarjeta?.id || !mesKey) return { ...out, refinanciadoEsteMes: 0, saldadoEsteMes: 0 }

  ;(comprobantes || []).forEach(c => {
    if ((c.pago_resumen_tarjeta || c.pago_tarjeta_credito) && c.cuenta_destino_id === tarjeta.id
        && mesDelPago(c) === mesKey && esDeLaMoneda(c, tarjeta.moneda || 'ARS', tarjeta.moneda || 'ARS')) {
      out.pagadoEsteMes += Number(c.monto) || 0
      out.pagosEsteMes  += 1
    }
    if (c.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== tarjeta.id) return
    const qs = cuotasDelGasto(c, tarjeta)
    if (qs[0]?.mesVence === mesProx) {
      out.comprasCicloTotal += Number(c.monto) || 0
      out.comprasCicloCant  += 1
      const gr = grupoDeCuotaCrudo(c, qs.length)
      if (gr !== 'cargo') {
        out.comprasCicloPorPlan[gr] = (out.comprasCicloPorPlan[gr] || 0) + (Number(c.monto) || 0)
      }
    }
    qs.forEach(q => {
      if (q.mesVence === mesKey)  { out.cuotasEsteMes.push(q); out.totalEsteMes += q.montoCuota }
      if (q.mesVence === mesProx) { out.cuotasProxMes.push(q); out.totalProxMes += q.montoCuota }
      if (q.mesVence > mesKey)    { out.comprometidoFuturo += q.montoCuota }
      if (q.n > 1 && q.mesVence >= mesKey) { out.pendienteEnCuotas += q.montoCuota }
    })
  })

  // Mismos ajustes que dataPorTarjeta: los reintegros abaratan el resumen y lo
  // refinanciado con un FLEX lo salda aunque no haya salido plata de la cuenta.
  const creditoEsteMes = creditosDelResumen(comprobantes, tarjeta.id, mesKey).total
  const creditoProxMes = creditosDelResumen(comprobantes, tarjeta.id, mesProx).total
  out.creditoEsteMes = creditoEsteMes
  out.creditoProxMes = creditoProxMes
  // v2.508.0: redondeado a los centavos. Restar el crédito dejaba cola decimal
  // (748504.8200000001) y esa cola termina saliendo por algún lado: en una
  // comparación exacta, en un total que no cierra por un centavo, en un test
  // que falla sin motivo aparente.
  out.totalEsteMes = r2(Math.max(0, out.totalEsteMes - creditoEsteMes))
  out.totalProxMes = r2(Math.max(0, out.totalProxMes - creditoProxMes))
  out.comprometidoFuturo = r2(Math.max(0, out.comprometidoFuturo - creditoProxMes))
  out.refinanciadoEsteMes = refinanciadoDelResumen(comprobantes, tarjeta.id, mesKey).total
  out.refinanciadoProxMes = refinanciadoDelResumen(comprobantes, tarjeta.id, mesProx).total
  out.saldadoEsteMes = Math.round((out.pagadoEsteMes + out.refinanciadoEsteMes) * 100) / 100
  return out
}

// v2.332.0: ¿la compra cae ANTES, ADENTRO o DESPUÉS del período de un resumen?
// Devuelve -1 / 0 / +1. Usa las fechas EXACTAS del resumen (las del override, si
// las cargaste desde 📅 Cierres), no solo el día del mes: si un mes el cierre se
// corrió al 27, este mes el corrimiento se hace con el 27.
function ubicarEnResumen(fechaIso, mesResumen, t) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaIso || '') || !t) return 0
  // El límite de un resumen es su CIERRE, y el de abajo es el cierre del
  // anterior: una compra es de este resumen si cae entre los dos. Cada mes se
  // pregunta por separado porque cada uno puede tener su fecha corregida.
  const cierreDe = (m) => {
    const f = fechasResumen(m, t.diaCierre, t.diaVencimiento, (t.fechasResumenOverride || {})[m])
    return f ? dateAIso(f.cierre) : null
  }
  const cierre = cierreDe(mesResumen)
  if (!cierre) return 0
  if (fechaIso > cierre) return 1
  const anterior = cierreDe(sumarMeses(mesResumen, -1))
  if (anterior && fechaIso <= anterior) return -1
  return 0
}

// Cada gasto con tarjeta genera cuotas: la cuota k (1..N) vence en el mes
// del ciclo + k. Compra de julio → primera cuota en el resumen de agosto.
// v2.58.0: si la tarjeta tiene DÍA DE CIERRE y la compra fue DESPUÉS de ese día,
// entra en el ciclo del mes siguiente (como en la tarjeta real). Sin día de
// cierre cargado, se comporta como antes (sin corrimiento).
//
// v2.332.0: el segundo parámetro ahora acepta LA TARJETA ENTERA, no solo el día
// de cierre. Con la tarjeta a mano se pueden hacer dos cosas que con un número
// suelto no: usar las fechas exactas de cada resumen (las del override) y no
// meter nada nuevo en un resumen que ya diste por CERRADO. Pasar el día solo
// sigue funcionando igual que siempre.
export function cuotasDelGasto(comp, tarjetaODia = null, { moneda = null } = {}) {
  const t = (tarjetaODia && typeof tarjetaODia === 'object') ? tarjetaODia : null
  // ⚠️ v3.20.0: 💵 UNA COMPRA EN DÓLARES NO ES UNA CUOTA DEL RESUMEN EN PESOS.
  // Cada moneda es su propio resumen (como en el banco: saldo en pesos y saldo
  // en dólares). Acá se filtra UNA vez para los ~60 lugares que arman cuotas,
  // totales y deudas de la tarjeta: sin pedir `moneda`, solo la de la tarjeta
  // (pesos). Los dólares los pide `utils/tarjetaDolares.js` con `{ moneda: 'USD' }`.
  if (!esDeLaMoneda(comp, moneda || t?.moneda || 'ARS', t?.moneda || 'ARS')) return []
  const diaCierre = t ? t.diaCierre : tarjetaODia
  const n = Math.max(Number(comp.cuotas) || 1, 1)
  const montoCuota = (Number(comp.monto) || 0) / n
  const fecha = String(comp.fecha || '')
  const mesCompra = fecha.slice(0, 7)
  if (!mesCompra) return []
  let mesCiclo = mesCompra
  const diaCompra = Number(fecha.slice(8, 10))
  const cierre = Number(diaCierre)
  if (cierre >= 1 && cierre <= 31 && diaCompra > cierre) {
    mesCiclo = sumarMeses(mesCompra, 1)
  }
  // v2.332.0: afinado con las fechas exactas del resumen. El día del mes es una
  // aproximación: si el cierre de ese mes cayó otro día (feriado, o lo corregiste
  // a mano en 📅 Cierres), manda la fecha real. Se mueve en UNA sola dirección
  // para que no quede rebotando entre dos meses con fechas mal cargadas.
  if (t) {
    let dir = 0
    for (let i = 0; i < 18; i++) {
      const d = ubicarEnResumen(fecha, sumarMeses(mesCiclo, 1), t)
      if (d === 0 || (dir && d !== dir)) break
      dir = d
      mesCiclo = sumarMeses(mesCiclo, d)
    }
  }
  // v2.233.0: corrimiento MANUAL de un resumen. Una compra hecha justo el día
  // del cierre puede entrar en ese resumen o en el siguiente según cuándo la
  // procese el banco, y eso no se puede deducir de la fecha. Con este flag lo
  // decidís vos, y como TODO (el total del mes, los próximos resúmenes, la
  // conciliación del importador) sale de esta función, la plata se mueve sola
  // de un resumen al otro.
  if (comp.pasa_al_siguiente) mesCiclo = sumarMeses(mesCiclo, 1)
  // v2.716.0: y hacia ATRÁS. Un cargo que el banco facturó en el resumen
  // anterior pero quedó cargado con una fecha posterior al cierre. Las dos
  // marcas se excluyen; si alguna vez llegaran juntas, se anulan.
  if (comp.vuelve_al_anterior) mesCiclo = sumarMeses(mesCiclo, -1)
  // v2.337.0: acá vivía el "corrimiento por resumen cerrado" de la v2.332.0, y
  // estaba mal. La idea era buena —un resumen que ya cerraste y punteaste no
  // debería recibir compras nuevas— pero el disparador era el equivocado: movía
  // TODA compra que cayera en un resumen marcado como cerrado, sin mirar si la
  // compra era anterior o posterior al cierre.
  //
  // Resultado: una compra del 10 de agosto, con cierre el 20, es del resumen de
  // septiembre con todas las de la ley. Como septiembre estaba marcado cerrado,
  // se iba a octubre. Un mes entero de movimientos apareciendo dos resúmenes más
  // adelante.
  //
  // Lo que el usuario quiso decir siempre fue "después del cierre no entra nada
  // más", y eso es una cuestión de FECHAS, no de una marca manual. Ya lo resuelve
  // el bloque de arriba, que compara contra el cierre real de cada resumen. La
  // marca de "cerrado" vuelve a ser lo que era: un dato tuyo para saber qué
  // resúmenes ya revisaste, sin efecto sobre dónde cae cada compra.
  const pagas = Math.min(Math.max(Number(comp.cuotas_pagas) || 0, 0), n)

  // v2.534.0: LA CUOTA QUE EL BANCO NO TE COBRÓ.
  //
  // Pasa: vas a puntear el resumen, la cuota 1 estaba, y la 2 no aparece por
  // ningún lado. No es un error de carga —el plan es de 6— es que ese mes no la
  // cobraron. Sin poder decirlo, el total de la app no cierra contra el papel y
  // no hay forma de saber si el que está mal es uno o el otro.
  //
  // ⚠️ La cuota NO desaparece: se va al FINAL del plan. Comprar en 6 cuotas es
  // deber 6 cuotas, y si el banco saltea una la va a cobrar después — el plan
  // dura un mes más. Borrarla dejaría un plan de 6 que suma 5, con la deuda y
  // el compromiso futuro más bajos de lo que son.
  //
  // Y las demás NO se mueven: la 3 sigue en su mes, porque el banco las tiene
  // como renglones separados y las va a cobrar cuando corresponde. Correr todo
  // el plan sería inventar un movimiento que nadie vio.
  const salteadas = new Set(
    (Array.isArray(comp.cuotas_salteadas) ? comp.cuotas_salteadas : [])
      .map(Number).filter(k => Number.isFinite(k) && k >= 1 && k <= n))

  // v2.856.0: ¿CUÁNDO TE LA COBRARON? Una salteada con `cuotas_reubicadas[k]`
  // va al mes en que el banco la cobró de verdad (aunque ese resumen ya esté
  // cerrado), en vez de al final. Con `siguientes: true` las cuotas que vienen
  // atrás se corren lo mismo (el banco corrió el plan: 2/6 en octubre, 3/6 en
  // noviembre…); sin eso siguen en su mes. Un mes que no es POSTERIOR al de la
  // cuota no se puede (no te cobran antes de lo que no te cobraron) y se ignora.
  const reubicadas = (comp.cuotas_reubicadas && typeof comp.cuotas_reubicadas === 'object')
    ? comp.cuotas_reubicadas : {}
  const out = []
  let alFinal = 0
  let corrimiento = 0
  for (let k = 1; k <= n; k++) {
    const mesOriginal = sumarMeses(mesCiclo, k + corrimiento)
    const salteada = salteadas.has(k)
    const r = salteada ? reubicadas[k] : null
    const destino = typeof r?.mes === 'string' && /^\d{4}-\d{2}$/.test(r.mes) && r.mes > mesOriginal ? r.mes : null
    const corrida = corrimiento > 0
    let mesVence = mesOriginal
    if (destino) {
      mesVence = destino
      if (r.siguientes) corrimiento += mesesEntreKeys(mesOriginal, destino)
    } else if (salteada) {
      mesVence = null // al final: se calcula cuando se sabe dónde termina el plan
    }
    // Las ya pagas no se listan, pero sí corren el plan si se reubicaron
    if (k > pagas) out.push({ comp, k, n, montoCuota, salteada, reubicada: !!destino, corrida, mesOriginal, mesVence })
  }
  out.forEach(q => { if (!q.mesVence) q.mesVence = sumarMeses(mesCiclo, n + corrimiento + (++alFinal)) })
  return out
}

/**
 * v2.268.0: CRÉDITOS DE UN RESUMEN.
 *
 * Plata que el banco te devuelve directamente en el resumen en vez de
 * depositártela: el reintegro de una promo, típicamente. No es un consumo con
 * signo negativo (eso rompería los totales por plan, los topes y el gasto real):
 * es un movimiento aparte que acredita la tarjeta y queda imputado a UN resumen.
 *
 * Se reconoce por el flag `credito_resumen` + el mes al que se imputó, así nada
 * de lo que ya estaba cargado cambia de significado.
 */
export function creditosDelResumen(comprobantes = [], tarjetaId, mesKey) {
  if (!tarjetaId || !mesKey) return { total: 0, items: [] }
  const items = (Array.isArray(comprobantes) ? comprobantes : []).filter(
    c => c?.credito_resumen && c.cuenta_destino_id === tarjetaId && c.resumen_mes === mesKey && esDeLaMoneda(c, 'ARS'))
  const total = items.reduce((s, c) => s + (Number(c.monto) || 0), 0)
  return { total: Math.round(total * 100) / 100, items }
}

/**
 * v2.365.0: EL CAPITAL REFINANCIADO DE UN RESUMEN.
 *
 * Cuando hacés un Pago FLEX, el resumen queda SALDADO para el banco: pagaste
 * una parte y la otra dejó de deberse ahora porque se pasó a cuotas. Naranja lo
 * muestra como pagado, te libera el límite y no te cobra punitorios.
 *
 * La app venía contando solo la plata que salió de tu cuenta, así que el
 * resumen quedaba "faltan $X" para siempre y encima ese $X se arrastraba al
 * próximo — donde ya estaba la cuota 1 del plan. Doble cuenta.
 *
 * El capital refinanciado se reconoce por `refinancia_resumen` (el mes que
 * saldó). Los FLEX viejos, guardados antes de que existiera el campo, se
 * reconocen por ser el ajuste de saldo que escribe el propio Pago FLEX.
 */
export function refinanciadoDelResumen(comprobantes = [], tarjetaId, mesKey) {
  if (!tarjetaId || !mesKey) return { total: 0, items: [] }
  const items = (Array.isArray(comprobantes) ? comprobantes : []).filter(c => {
    if (!c || c.cuenta_destino_id !== tarjetaId || !c.ajuste_saldo || !esDeLaMoneda(c, 'ARS')) return false
    if (c.refinancia_resumen) return c.refinancia_resumen === mesKey
    // Legado: el crédito del FLEX se guardaba solo con emisor "Pago FLEX"
    return /flex/i.test(String(c.emisor || '')) && mesDelPago(c) === mesKey
  })
  const total = items.reduce((s, c) => s + (Number(c.monto) || 0), 0)
  return { total: Math.round(total * 100) / 100, items }
}

/** En qué resumen cae una compra hecha hoy: el mes de su primera cuota. */
export function resumenDeLaCompra(fecha, tarjetaODia) {
  const q = cuotasDelGasto({ fecha, monto: 1, cuotas: 1 }, tarjetaODia)
  return q[0]?.mesVence || String(fecha || '').slice(0, 7)
}

/**
 * v2.524.0: ¿A DÓNDE VA A PARAR ESTA COMPRA, Y ESE RESUMEN YA LO CERRÉ?
 *
 * Es la pregunta de quien está cargando algo que se olvidó: "el resumen ya
 * cerró, ¿esto entra igual?". La respuesta es SÍ, y no es una concesión: dónde
 * cae una compra lo decide su FECHA contra el cierre de cada resumen, y una
 * fecha no cambia porque uno haya marcado algo. La marca de "cerrado"
 * (`resumenesCerrados`, v2.152.0) es una nota tuya para saber qué revisaste.
 *
 * ⚠️ Esto ya se intentó al revés y salió mal: la v2.332.0 empujaba al mes
 * siguiente toda compra que cayera en un resumen marcado como cerrado, y un mes
 * entero de movimientos aparecía dos resúmenes más adelante. La v2.337.0 lo
 * sacó. Acá NO se mueve nada: se informa, que es lo que faltaba.
 *
 * @returns { mes, ultima, cuotas, cerrado, cierre, vence }
 */
export function destinoDeLaCompra(compOFecha, tarjeta, cuotas = 1) {
  // ⚠️ v2.530.0: ACÁ SE ARMABA UNA COMPRA DE MENTIRA.
  //
  // Hasta la v2.529.0 esto llamaba a `cuotasDelGasto({ fecha, monto: 1, cuotas })`
  // — un comprobante inventado con la fecha y nada más. Y andaba para lo que se
  // hizo (¿dónde va a caer una compra que estoy por cargar?), pero se empezó a
  // usar para contestar "¿dónde está ESTE movimiento?", y ahí MENTÍA: el
  // comprobante de mentira no lleva los dos campos que mueven una compra de
  // resumen.
  //
  //   `pasa_al_siguiente` → la corre un resumen más adelante
  //   `cuotas_pagas`      → si ya están todas pagas, la compra NO CAE EN NINGÚN
  //                         resumen: `cuotasDelGasto` devuelve lista vacía
  //
  // Resultado: el detalle decía "resumen de septiembre" y en septiembre no
  // estaba, porque el movimiento estaba corrido a octubre o directamente en
  // ninguno. "No sé dónde quedó, como en el aire" — y la app lo mandaba a
  // buscar al lugar equivocado.
  //
  // Ahora, si le pasás el comprobante, se usa el comprobante DE VERDAD.
  const comp = (compOFecha && typeof compOFecha === 'object')
    ? compOFecha
    : { fecha: compOFecha, monto: 1, cuotas: Math.max(Number(cuotas) || 1, 1) }
  const qs = cuotasDelGasto(comp, tarjeta)
  const t = (tarjeta && typeof tarjeta === 'object') ? tarjeta : null
  const n = Math.max(Number(comp.cuotas) || 1, 1)
  const pagas = Math.min(Math.max(Number(comp.cuotas_pagas) || 0, 0), n)

  // Sin cuotas por delante no hay resumen que nombrar. Decir un mes acá sería
  // volver a mandar a buscar a un lugar donde no está.
  if (!qs.length) {
    return {
      mes: null, ultima: null, cuotas: 0, enNinguno: true,
      // El motivo explica la CAUSA; que no aparezca en ningún resumen es la
      // consecuencia, y la dice la pantalla. Repetirla acá era decirlo dos veces.
      motivo: `Está marcado con ${pagas} de ${n} ${n === 1 ? 'cuota paga' : 'cuotas pagas'}, `
            + 'así que no le queda ninguna por vencer.',
      corrido: !!(comp.pasa_al_siguiente || comp.vuelve_al_anterior),
      corridoAtras: !!comp.vuelve_al_anterior,
      cerrado: false, cierre: null, vence: null,
    }
  }

  const mes = qs[0].mesVence
  const f = t ? fechasResumen(mes, t.diaCierre, t.diaVencimiento, (t.fechasResumenOverride || {})[mes]) : null
  return {
    mes,
    ultima: qs[qs.length - 1].mesVence,
    cuotas: qs.length,
    enNinguno: false,
    motivo: '',
    // v2.530.0: corrido a mano al resumen siguiente (v2.233.0). Es la otra razón
    // por la que una compra no está donde su fecha dice.
    corrido: !!(comp.pasa_al_siguiente || comp.vuelve_al_anterior),
    corridoAtras: !!comp.vuelve_al_anterior,   // v2.716.0
    // Solo informa. Nada de lo que sigue depende de esto para ubicar la compra.
    cerrado: !!(t && resumenCerrado(t, mes)),
    cierre: f?.cierre || null,
    vence: f?.vence || null,
  }
}

/**
 * v2.385.0: LO QUE FALTA PAGAR DE VERDAD.
 *
 * El saldo de la tarjeta se arma como el de cualquier cuenta: cada compra resta
 * su precio COMPLETO el día que la hacés y cada pago suma. Eso da el número
 * correcto solo si están cargados TODOS los pagos, y en una tarjeta que se
 * importa por resúmenes eso casi nunca pasa: entran los consumos de un año y
 * los pagos de tres meses. La deuda queda inflada por todo lo que ya pagaste y
 * no registraste.
 *
 * Peor todavía con las refinanciaciones: una opción elegida de hace un año sigue
 * pesando su total aunque no le quede ninguna cuota por vencer.
 *
 * Esto lo mide como lo mide el banco: **la plata que todavía no venció**.
 *
 *     deuda = Σ cuotas que vencen DESPUÉS de este mes
 *           + lo que falte del resumen de este mes
 *
 * No depende de tener los pagos cargados, y una compra de 2025 pagada hace rato
 * simplemente no tiene cuotas por delante y deja de contar sola.
 */
export function deudaPorCuotas(tarjeta, comprobantes = [], mesActual = hoyMes()) {
  if (!tarjeta?.id) return { total: 0, futuro: 0, delMes: 0, cuotas: 0, planes: 0 }
  const d = datosDeMes(tarjeta, comprobantes, mesActual)

  let futuro = 0, cuotas = 0
  const planes = new Set()
  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== tarjeta.id) return
    cuotasDelGasto(c, tarjeta).forEach(q => {
      if (!q?.mesVence || q.mesVence <= mesActual) return
      futuro += Number(q.montoCuota) || 0
      cuotas += 1
      planes.add(c.id)
    })
  })

  // Del mes en curso solo cuenta lo que todavía no saldaste (pagado o
  // refinanciado): lo demás ya está resuelto y contarlo sería duplicarlo.
  const delMes = Math.max((d.totalEsteMes || 0) - (d.saldadoEsteMes || 0), 0)
  const r2 = (n) => Math.round(n * 100) / 100
  return {
    total: r2(futuro + delMes),
    futuro: r2(futuro),
    delMes: r2(delMes),
    cuotas,
    planes: planes.size,
  }
}

/**
 * v2.386.0: LA DEUDA, RENGLÓN POR RENGLÓN — como la muestra el banco.
 *
 * `deudaPorCuotas` da el total; esto da el detalle: de cada compra y de cada
 * plan, cuánto falta. Es la lista que uno cruza contra la del banco, así que
 * está ordenada por lo que falta (lo más grande arriba) y cada renglón dice en
 * qué mes se termina.
 *
 * "Falta" son las cuotas que todavía no vencieron, salvo la del mes en curso:
 * esa cuenta solo si el resumen de este mes no está saldado, porque si ya lo
 * pagaste esa plata no la debés más.
 */
export function detalleDeuda(tarjeta, comprobantes = [], mesActual = hoyMes()) {
  if (!tarjeta?.id) return { items: [], total: 0 }
  const d = datosDeMes(tarjeta, comprobantes, mesActual)
  const mesSaldado = (d.totalEsteMes || 0) - (d.saldadoEsteMes || 0) <= 1

  const items = []
  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== tarjeta.id) return
    const qs = cuotasDelGasto(c, tarjeta)
    if (!qs.length) return
    // Las que faltan: las futuras siempre; la de este mes solo si no lo saldaste
    const pendientes = qs.filter(q =>
      q.mesVence > mesActual || (q.mesVence === mesActual && !mesSaldado))
    if (!pendientes.length) return

    const n = Math.max(Math.round(Number(c.cuotas)) || 1, 1)
    const falta = pendientes.reduce((s, q) => s + (Number(q.montoCuota) || 0), 0)
    items.push({
      comp: c,
      id: c.id,
      nombre: nombreEfectivo(c),
      fecha: c.fecha,
      plan: n,
      montoCuota: Math.round((Number(c.monto) || 0) / n * 100) / 100,
      total: Math.round((Number(c.monto) || 0) * 100) / 100,
      // Cuántas quedan y cuántas ya no
      restantes: pendientes.length,
      pagadas: Math.max(n - pendientes.length, 0),
      falta: Math.round(falta * 100) / 100,
      desde: pendientes[0].mesVence,
      hasta: pendientes[pendientes.length - 1].mesVence,
      esRefi: esRefiPlan(c),
      esCargo: esCargoFinanciero(c),
      esRecarga: !!c.recarga_id,
      // v2.390.0: la clase, calculada una sola vez, para poder filtrar por ella
      clase: c.recarga_id ? 'recargas'
           : esCargoFinanciero(c) ? 'cargos'
           : esRefiPlan(c) ? 'refis'
           : n > 1 ? 'cuotas' : 'unPago',
    })
  })

  items.sort((a, b) => b.falta - a.falta)

  // v2.389.0: el total partido por NATURALEZA, que es la pregunta que importa:
  // ¿lo que debo son compras que hice o deuda vieja reciclada? Un millón en
  // cuotas de compras y un millón en refinanciaciones no son la misma situación.
  const r2 = (n) => Math.round(n * 100) / 100
  const deClase = (id) => items.filter(x => x.clase === id)
  const clases = [
    { id: 'refis',    icono: '🍊', label: 'Refinanciaciones',  ayuda: 'deuda vieja pasada a cuotas' },
    { id: 'cuotas',   icono: '💳', label: 'Compras en cuotas', ayuda: 'lo que compraste y estás pagando de a poco' },
    { id: 'unPago',   icono: '🧾', label: 'En 1 pago',         ayuda: 'cae entero en el próximo resumen' },
    { id: 'recargas', icono: '🔁', label: 'Recargas',          ayuda: 'plata que te adelantaste' },
    { id: 'cargos',   icono: '🏦', label: 'Intereses y cargos', ayuda: 'plata que no compró nada' },
  ].map(c => {
    const propios = deClase(c.id)
    return {
      ...c,
      total: r2(propios.reduce((s, x) => s + x.falta, 0)),
      cantidad: propios.length,
    }
  }).filter(c => c.total > 0)

  const total = r2(items.reduce((s, x) => s + x.falta, 0))
  return {
    items,
    total,
    clases,
    cuotas: items.reduce((s, x) => s + x.restantes, 0),
    mesSaldado,
  }
}

/**
 * v2.769.0: ¿EN QUÉ RESUMEN VA? — las tres opciones, con su mes.
 *
 * ⏮️ y ⏭️ eran interruptores RELATIVOS al resumen que le toca por la fecha, y
 * se apagaban entre sí: un cargo que por fecha caía en octubre, vuelto a
 * septiembre con ⏮️, al tocar ⏭️ saltaba a NOVIEMBRE (octubre + 1). Desde la
 * pantalla eso es un salto de dos meses que nadie pidió. Acá se calculan los
 * tres destinos posibles con su mes, para elegir uno por nombre.
 *
 * Usa `cuotasDelGasto` sin las marcas y sin cuotas pagas: el mes de la cuota 1
 * es el resumen "por la fecha". Las marcas lo corren ±1, no hay otra regla.
 * @returns [{ id: 'anterior'|'fecha'|'siguiente', mes, campos, actual }] o []
 */
export function opcionesDeResumen(comp, tarjeta) {
  if (!comp) return []
  const base = { ...comp, pasa_al_siguiente: false, vuelve_al_anterior: false, cuotas_pagas: 0, cuotas_salteadas: [] }
  const q1 = cuotasDelGasto(base, tarjeta)[0]
  if (!q1?.mesVence) return []
  const deFecha = q1.mesVence
  const actualId = comp.vuelve_al_anterior && !comp.pasa_al_siguiente ? 'anterior'
    : comp.pasa_al_siguiente && !comp.vuelve_al_anterior ? 'siguiente' : 'fecha'
  return [
    { id: 'anterior',  mes: sumarMeses(deFecha, -1), campos: { vuelve_al_anterior: true,  pasa_al_siguiente: false } },
    { id: 'fecha',     mes: deFecha,                 campos: { vuelve_al_anterior: false, pasa_al_siguiente: false } },
    { id: 'siguiente', mes: sumarMeses(deFecha, 1),  campos: { vuelve_al_anterior: false, pasa_al_siguiente: true  } },
  ].map(o => ({ ...o, actual: o.id === actualId }))
}
