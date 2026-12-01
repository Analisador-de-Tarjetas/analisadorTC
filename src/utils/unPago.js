// src/utils/unPago.js
//
// v2.862.0: 📊 EVOLUCIÓN DE UN PAGO — "¿cuánto comprábamos en 1 pago con las
// tarjetas cada mes, cómo fue cambiando y qué compras lo explican?".
//
// Todo el cálculo vive acá; el modal (`Analisis/unPago/`) solo muestra.
//
// ⚠️ LA FUENTE ES LA DE MOVIMIENTOS DE TARJETA: el grupo "🛒 Consumos · compras
// reales → 1 pago / contado" (`comprasUnPagoDeTarjetas`, consumosTarjeta.js),
// movimiento por movimiento. Cada mes del análisis es el MES DEL RESUMEN que
// cobra la compra (`cuotasDelGasto().mesVence`), no el de la fecha de compra:
// así el total de un mes es el mismo número que el tile de ese mes. Lo
// calculaba antes por fecha de compra y con otra regla de "qué es Un Pago"
// (`esGastoReal`), y julio–septiembre daba $2,8 M contra $3,8 M del tile.
//
// ⚠️ La CATEGORÍA DE FINANZAS NO DECIDE NADA ACÁ: ni qué compras entran ni en
// qué grupo se ven. El análisis tiene su propia clasificación
// (`hogar.clasificacionUnPago = { compId: categoria }`), que no toca el
// movimiento. Lo que no tiene clasificación cuenta igual en los totales: solo
// el desglose por categoría lo muestra como "Sin clasificar".
//
// ⚠️ UN MES PARCIAL NO SE PROMEDIA. Es parcial el mes actual (y los que vienen)
// y cualquiera cuyo resumen todavía no cerró en alguna tarjeta. Los meses
// anteriores a la primera compra cargada no son meses en cero: no cuentan.
// Los importes son NOMINALES (sin ajuste por inflación).
import { comprasUnPagoDeTarjetas } from './consumosTarjeta'
import { estadoDeTope } from './topes'
import { fechasResumen, dateAIso } from './tarjetas'
import { variacion } from './informes/comparar'
import { sumarMesesKey, mesesEntreKeys, mesLabelKey } from './fechasMes'
import { plano } from './textoPlano'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const sumar = (lista) => r2(lista.reduce((s, x) => s + num(x.monto), 0))

/** Un porcentaje como se escribe acá: "-59,5". */
export const pctAR = (p) => (p === null || p === undefined ? '' : String(p).replace('.', ','))

export const NOTA_NOMINAL = 'Importes nominales: no están ajustados por inflación.'

/** Las categorías que el análisis no ofrece para clasificar (no son compras). */
const CATS_NO_COMPRA = new Set(['otro', 'transferencia', 'interno', 'recarga_tarjeta'])

/**
 * Las compras del análisis: el grupo 1 pago / contado de Movimientos de
 * tarjeta, con la clasificación PROPIA del análisis (o null = pendiente).
 * @param clasificacion `hogar.clasificacionUnPago`
 */
export function comprasUnPago(comprobantes = [], { tarjetas = [], tarjetaId = null, clasificacion = {}, validas = null } = {}) {
  const ok = validas ? (validas instanceof Set ? validas : new Set(validas)) : null
  return comprasUnPagoDeTarjetas(comprobantes, { tarjetas, tarjetaId }).map(x => {
    const elegida = (clasificacion && typeof clasificacion[x.id] === 'string' && clasificacion[x.id]) || null
    const deLaCarga = !elegida ? claseDeLaCarga(x.c, ok) : null
    return {
      ...x,
      fecha: String(x.c.fecha || ''),
      clase: elegida || deLaCarga,
      claseOrigen: elegida ? 'vos' : deLaCarga ? 'carga' : null,
    }
  })
}

/**
 * v2.933.0: la categoría con la que CARGASTE la compra vale como su
 * clasificación en el análisis, salvo que la hayas clasificado acá (manda lo
 * de acá). Lo importado del resumen NO: su categoría la puso el diccionario,
 * no una persona, y por eso sigue pendiente. Sin esto el tope por categoría
 * no podía avisar al cargar: la compra nueva nacía "sin clasificar".
 * @param validas las categorías que se ofrecen para clasificar (Set)
 */
export function claseDeLaCarga(c, validas) {
  if (!validas || !c || c.importado_resumen) return null
  const k = c.categoria
  return k && !CATS_NO_COMPRA.has(k) && validas.has(k) ? k : null
}

/** Los meses de `desde` a `hasta`, inclusive. */
export function mesesDelRango(desde, hasta) {
  const n = mesesEntreKeys(desde, hasta)
  if (n === null || n < 0) return []
  return Array.from({ length: n + 1 }, (_, i) => sumarMesesKey(desde, i))
}

/** El primer mes con compras del análisis: antes de eso no hay datos. */
export const primerMesConDatos = (items = []) =>
  items.reduce((min, x) => (x.mes && (!min || x.mes < min) ? x.mes : min), null)

/**
 * ¿El mes del análisis está incompleto? El actual y los que vienen, siempre; y
 * uno anterior si en alguna tarjeta su resumen cierra después de hoy (cierres
 * corregidos a mano en 📅 Cierres).
 */
export function esMesParcial(mes, { mesActual, hoy, tarjetas = [] }) {
  if (!mes) return true
  // v2.959.0: manda el CIERRE de cada tarjeta, no el calendario. El resumen de
  // octubre cierra en septiembre: a fin de octubre ya está cerrado aunque
  // octubre no haya terminado. Sin fechas de cierre, el mes en curso o futuro
  // se toma como abierto.
  const cierres = (tarjetas || [])
    .map(t => fechasResumen(mes, t.diaCierre, t.diaVencimiento, (t.fechasResumenOverride || {})[mes]))
    .filter(Boolean)
  if (!cierres.length) return mes >= mesActual
  return cierres.some(f => dateAIso(f.cierre) > hoy)
}

export const ALCANCES = [
  // v2.905.0: un mes contra el anterior (el mes se elige; por defecto, el último completo)
  { id: '1m',  label: 'Mes vs mes', meses: 1 },
  { id: '3m',  label: '3 vs 3',   meses: 3 },
  { id: '6m',  label: '6 vs 6',   meses: 6 },
  { id: '12m', label: '12 vs 12', meses: 12 },
  { id: 'todo', label: 'Todo' },
  { id: 'custom', label: 'Elegir' },
]

/**
 * Los dos períodos que se comparan, de meses COMPLETOS y del mismo largo:
 * 3/6/12 = los últimos N meses terminados contra los N de antes; Todo = los
 * meses completos con datos, en dos mitades iguales (si son impares, el más
 * viejo queda afuera). El mes actual no está en ninguno: va aparte.
 */
export function periodosDelAlcance(alcance, mesActual, primerMes, { mes = null } = {}) {
  // v2.905.0: en "Mes vs mes" se puede elegir el mes (nunca el actual, que es parcial)
  const ultimoCompleto = sumarMesesKey(mesActual, -1)
  const ultimo = alcance === '1m' && mes && mes <= ultimoCompleto ? mes : ultimoCompleto
  let n
  if (alcance === 'todo') {
    const inicio = primerMes && primerMes <= ultimo ? primerMes : ultimo
    n = Math.max(1, Math.floor(((mesesEntreKeys(inicio, ultimo) ?? 0) + 1) / 2))
  } else {
    n = ALCANCES.find(a => a.id === alcance)?.meses || 3
  }
  const actDesde = sumarMesesKey(ultimo, -(n - 1))
  const refHasta = sumarMesesKey(actDesde, -1)
  const refDesde = sumarMesesKey(refHasta, -(n - 1))
  return { ref: { desde: refDesde, hasta: refHasta }, act: { desde: actDesde, hasta: ultimo }, meses: n }
}

/**
 * Un período: total, cantidad y el PROMEDIO MENSUAL sobre los meses completos
 * con datos (dice cuáles son). Ticket = importe / compras de esos meses.
 * @param esParcial (mes) => boolean
 */
export function resumenDePeriodo(items = [], { desde, hasta }, { esParcial = () => false, primerMes = null } = {}) {
  const meses = mesesDelRango(desde, hasta)
  const dentro = items.filter(x => x.mes >= desde && x.mes <= hasta)
  const completos = meses.filter(m => !esParcial(m) && (!primerMes || m >= primerMes))
  const enCompletos = dentro.filter(x => completos.includes(x.mes))
  const totalC = sumar(enCompletos)
  return {
    desde, hasta, meses, mesesCompletos: completos,
    total: sumar(dentro), cantidad: dentro.length,
    parciales: meses.filter(m => esParcial(m)),
    sinDatos: meses.filter(m => primerMes && m < primerMes),
    promedio: completos.length ? r2(totalC / completos.length) : null,
    cantidadPromedio: completos.length ? Math.round(enCompletos.length / completos.length * 10) / 10 : null,
    ticket: enCompletos.length ? r2(totalC / enCompletos.length) : null,
  }
}

/** Período actual contra el anterior: cada número con su variación. */
export function compararPeriodos(ref, act) {
  const hay = ref.promedio !== null && act.promedio !== null
  const nRef = (ref.mesesCompletos || []).length, nAct = (act.mesesCompletos || []).length
  return {
    total: variacion(act.total, ref.total),
    promedio: hay ? variacion(act.promedio, ref.promedio) : null,
    cantidad: hay ? variacion(act.cantidadPromedio, ref.cantidadPromedio) : null,
    ticket: ref.ticket !== null && act.ticket !== null ? variacion(act.ticket, ref.ticket) : null,
    comparable: hay, mesesRef: nRef, mesesAct: nAct, parejo: nRef === nAct,
  }
}

/** La fecha de un mes antes ("2026-10-10" → "2026-09-10"; el 31 queda en el último día). */
export function unMesAntes(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return ''
  const ultimo = new Date(y, m - 1, 0).getDate()
  return dateAIso(new Date(y, m - 2, Math.min(d, ultimo)))
}

/**
 * Mes a mes: importe, compras, ticket y la diferencia con el mes anterior.
 * ⚠️ Un mes PARCIAL se compara contra el anterior AL MISMO PUNTO: las compras
 * del mes anterior hechas hasta un mes antes de hoy (`alDia`). Nunca contra el
 * mes entero, ni se proyecta su cierre.
 */
export function serieMensual(items = [], meses = [], { esParcial = () => false, primerMes = null, hoy = '' } = {}) {
  let previo = null
  const corte = unMesAntes(hoy)
  return meses.map(mes => {
    const del = items.filter(x => x.mes === mes)
    const total = sumar(del)
    const sinDatos = !!(primerMes && mes < primerMes)
    const parcial = esParcial(mes)
    let v = null, alDia = null
    if (previo && !previo.sinDatos && !sinDatos) {
      if (parcial) {
        if (corte) {
          alDia = corte
          v = variacion(total, sumar(items.filter(x => x.mes === previo.mes && x.fecha <= corte)))
        }
      } else v = variacion(total, previo.total)
    }
    const fila = { mes, total, cantidad: del.length, ticket: del.length ? r2(total / del.length) : 0,
                   parcial, sinDatos, variacion: v, alDia }
    previo = fila
    return fila
  })
}

// ─── 🏷️ La clasificación propia del análisis ───

/** Clasificados y pendientes, con importe. */
export function estadoClasificacion(items = []) {
  const cla = items.filter(x => x.clase), pen = items.filter(x => !x.clase)
  return { clasificados: { cantidad: cla.length, total: sumar(cla) },
           pendientes: { cantidad: pen.length, total: sumar(pen) } }
}

const claveComercio = (c) => plano(String(c?.nombre_real || c?.receptor || '')).toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * Una SUGERENCIA de clasificación (nunca se aplica sola):
 *   1. lo que ya clasificaste en el análisis para el mismo comercio (≥2 compras
 *      y ≥75% en la misma) — y aun así es solo una propuesta;
 *   2. la categoría que el movimiento tiene en Finanzas, si es una de compra.
 * @param validas Set de categorías del hogar (las de compra)
 */
export function sugerirClasificacion(item, items = [], { validas = null } = {}) {
  if (!item) return null
  const k = claveComercio(item.c)
  if (k) {
    const otros = items.filter(x => x.id !== item.id && x.clase && claveComercio(x.c) === k)
    if (otros.length >= 2) {
      const cuenta = {}
      otros.forEach(x => { cuenta[x.clase] = (cuenta[x.clase] || 0) + 1 })
      const [cat, n] = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]
      if (n / otros.length >= 0.75) {
        return { categoria: cat, fuente: 'analisis', motivo: `Clasificaste así ${n} de ${otros.length} compras de este comercio` }
      }
    }
  }
  const ext = item.c?.categoria
  if (ext && !CATS_NO_COMPRA.has(ext) && (!validas || validas.has(ext))) {
    return { categoria: ext, fuente: 'externa', motivo: 'Es la categoría que tiene en Finanzas' }
  }
  return null
}

/** Las categorías que se ofrecen para clasificar: las de gasto del hogar, sin las que no son compras. */
export const opcionesDeClasificacion = (categorias = []) =>
  categorias.filter(c => c.direccion !== 'ingreso' && !c.historica && !CATS_NO_COMPRA.has(c.value))

/**
 * Los filtros de la lista de movimientos.
 * @param meses Set de meses (null = todos) · estado 'todos'|'pendientes'|'clasificados'
 */
export function filtrarCompras(items = [], { meses = null, estado = 'todos', texto = '', min = 0, max = 0 } = {}) {
  const t = plano(String(texto || '')).toLowerCase().trim()
  return items.filter(x => {
    if (meses && !meses.has(x.mes)) return false
    if (estado === 'pendientes' && x.clase) return false
    if (estado === 'clasificados' && !x.clase) return false
    if (min > 0 && x.monto < min) return false
    if (max > 0 && x.monto > max) return false
    if (t) {
      const txt = plano(`${x.c.nombre_real || ''} ${x.c.receptor || ''} ${x.c.concepto || ''}`).toLowerCase()
      if (!txt.includes(t)) return false
    }
    return true
  }).sort((a, b) => (b.mes.localeCompare(a.mes)) || b.fecha.localeCompare(a.fecha))
}

/**
 * 🧮 EL CONTROL: cada mes del análisis tiene que ser la suma exacta de sus
 * compras, sin una compra contada dos veces. Y avisa lo que el tile suma pero
 * no se puede comparar sin cotización (compras en otra moneda).
 * @returns { ok, problemas: [{ tipo, texto, items }] }
 */
export function controlDeConciliacion(items = [], serie = []) {
  const problemas = []
  const porMes = {}
  items.forEach(x => { (porMes[x.mes] = porMes[x.mes] || []).push(x) })
  serie.forEach(f => {
    const suma = sumar(porMes[f.mes] || [])
    if (Math.abs(suma - f.total) > 0.005) {
      problemas.push({ tipo: 'suma', texto: `El total de ${f.mes} no coincide con la suma de sus compras (${f.total} contra ${suma}).`, items: porMes[f.mes] || [] })
    }
  })
  const vistos = new Map()
  items.forEach(x => vistos.set(x.id, [...(vistos.get(x.id) || []), x]))
  const repetidos = [...vistos.values()].filter(l => l.length > 1).flat()
  if (repetidos.length) problemas.push({ tipo: 'repetido', texto: 'Hay compras contadas más de una vez.', items: repetidos })
  const otraMoneda = items.filter(x => x.c.moneda && x.c.moneda !== 'ARS')
  if (otraMoneda.length) {
    problemas.push({ tipo: 'moneda', texto: `${otraMoneda.length} ${otraMoneda.length === 1 ? 'compra está' : 'compras están'} en otra moneda y se suman por su número, igual que en Movimientos de tarjeta.`, items: otraMoneda })
  }
  return { ok: !problemas.some(p => p.tipo !== 'moneda'), problemas }
}

/**
 * La planilla: los meses, cada categoría mes a mes (v2.932.0) y cada compra
 * con su clasificación.
 * @param porCategoria `{ meses, filas: [{ nombre, valores }] }` (opcional)
 */
export function filasCsvUnPago({ serie = [], items = [], labelCat = (v) => v, nombreDe = (c) => c.receptor || '',
                                 tarjetaDe = () => '', generado = '', filtros = [], porCategoria = null }) {
  const n = (x) => (x === null || x === undefined ? '' : r2(x))
  const cats = porCategoria?.filas?.length
    ? [[], ['Categoría', ...porCategoria.meses], ...porCategoria.filas.map(f => [f.nombre, ...f.valores.map(n)])]
    : []
  return [
    ['Evolución de Un Pago', `Generado ${generado}`],
    ['Fuente', 'Movimientos de tarjeta → Consumos · compras reales → 1 pago / contado (mes del resumen)'],
    ['Filtros', filtros.length ? filtros.join(' · ') : 'ninguno'],
    ['Nota', NOTA_NOMINAL],
    [],
    ['Mes', 'Importe', 'Compras', 'Ticket', 'Diferencia', 'Variación %', 'Estado'],
    ...serie.map(f => [f.mes, n(f.total), f.cantidad, n(f.ticket), n(f.variacion?.delta), f.variacion?.pct ?? '',
      f.parcial ? 'parcial' : f.sinDatos ? 'sin datos' : 'completo']),
    ...cats,
    [],
    ['Mes del análisis', 'Fecha', 'Tarjeta', 'Comercio', 'Concepto', 'Importe', 'Clasificación'],
    ...items.map(x => [x.mes, x.fecha, tarjetaDe(x.tarjetaId), nombreDe(x.c), x.c.concepto || '', n(x.monto),
      x.clase ? labelCat(x.clase) : 'Pendiente']),
  ]
}

// ─── 🏷️ LAS CATEGORÍAS DEL ANÁLISIS (v2.931.0 / v2.932.0) ───
//
// La categoría es la del ANÁLISIS (`x.clase`); lo que no tiene es
// "⏳ Sin clasificar" (`CLAVE_PENDIENTE`) y es UNA FILA MÁS en todas partes:
// así los renglones de un mes o de un período suman EXACTO su total.

export const CLAVE_PENDIENTE = '__pendiente'
export const claveDeCategoria = (x) => x?.clase || CLAVE_PENDIENTE

/**
 * Cada categoría en un mes contra el mes anterior y contra el promedio de los
 * `previos` meses anteriores que tienen datos. Con un mes parcial, el anterior
 * se corta al mismo punto (`corte`, como la serie): nunca contra el mes entero.
 * @returns { filas, total, alDia }
 */
export function categoriasDelMes(items = [], mes, { previos = 3, parcial = false, hoy = '', primerMes = null } = {}) {
  if (!mes) return { filas: [], total: 0, alDia: null }
  const corte = parcial ? unMesAntes(hoy) : ''
  const ant = sumarMesesKey(mes, -1)
  const antes = Array.from({ length: previos }, (_, i) => sumarMesesKey(mes, -(i + 1)))
    .filter(m => !primerMes || m >= primerMes)
  const delMes = items.filter(x => x.mes === mes)
  const total = sumar(delMes)
  const claves = [...new Set(items.filter(x => x.mes === mes || antes.includes(x.mes)).map(claveDeCategoria))]
  const filas = claves.map(k => {
    const de = (m) => items.filter(x => x.mes === m && claveDeCategoria(x) === k)
    const actual = de(mes)
    const t = sumar(actual)
    const anterior = sumar(corte ? de(ant).filter(x => x.fecha <= corte) : de(ant))
    const promedio = antes.length ? r2(antes.reduce((s, m) => s + sumar(de(m)), 0) / antes.length) : null
    return {
      clave: k, pendiente: k === CLAVE_PENDIENTE, total: t, cantidad: actual.length,
      pct: total > 0 ? Math.round((t / total) * 1000) / 10 : 0,
      anterior, vsAnterior: variacion(t, anterior),
      promedio, vsPromedio: promedio === null || parcial ? null : variacion(t, promedio),
      ids: actual.map(x => x.id),
    }
  }).sort((a, b) => b.total - a.total || b.anterior - a.anterior)
  return { filas, total, alDia: corte || null, mesesPromedio: antes }
}

/**
 * Para el gráfico: un renglón por mes con el importe de cada categoría pedida
 * (`claves`) y el resto junto en `__otras` (así cada barra apilada sigue
 * sumando el total del mes).
 */
export function serieDeCategorias(items = [], meses = [], claves = []) {
  return meses.map(mes => {
    const del = items.filter(x => x.mes === mes)
    const fila = { mes, total: sumar(del) }
    claves.forEach(k => { fila[k] = sumar(del.filter(x => claveDeCategoria(x) === k)) })
    fila.__otras = r2(fila.total - claves.reduce((s, k) => s + fila[k], 0))
    return fila
  })
}

/**
 * Las categorías ordenadas por lo que sumaron en esos meses (la más grande
 * primero). Es el orden de los colores y de las que el gráfico muestra solas.
 */
export function categoriasPorTotal(items = [], meses = []) {
  const en = new Set(meses)
  const tot = {}
  items.forEach(x => { if (en.has(x.mes)) { const k = claveDeCategoria(x); tot[k] = (tot[k] || 0) + num(x.monto) } })
  return Object.entries(tot).sort((a, b) => b[1] - a[1]).map(([k]) => k)
}

/** Los comercios de una categoría en el período, con lo que fueron antes (los 5 más grandes). */
function comerciosDe(a = [], r = [], nombreDe, max = 5) {
  const clave = (x) => plano(String(nombreDe(x.c) || '')).toLowerCase().trim() || '—'
  const acc = {}
  a.forEach(x => {
    const k = clave(x)
    acc[k] = acc[k] || { nombre: nombreDe(x.c) || 'Sin nombre', total: 0, cantidad: 0, antes: 0 }
    acc[k].total += num(x.monto); acc[k].cantidad += 1
  })
  r.forEach(x => { const k = clave(x); if (acc[k]) acc[k].antes += num(x.monto) })
  return Object.values(acc).map(c => ({ ...c, total: r2(c.total), antes: r2(c.antes) }))
    .sort((x, y) => y.total - x.total).slice(0, max)
}

/** v2.941.0: la primera y la última fecha de COMPRA de una lista (null si está vacía). */
export function rangoDeFechas(items = []) {
  const f = items.map(x => String(x.fecha || '')).filter(Boolean).sort()
  return f.length ? { desde: f[0], hasta: f[f.length - 1] } : null
}

/**
 * v2.941.0: qué compras entran en el resumen de `mes` de cada tarjeta: del día
 * siguiente al cierre anterior hasta este cierre (con los cierres corregidos a
 * mano en 📅 Cierres). Es la ventana de la regla, no la de los datos: una
 * compra ⏭️/⏮️ puede caer en un resumen fuera de su ventana, y por eso la
 * pantalla muestra también la primera y la última compra de verdad.
 * @returns [{ tarjetaId, nombre, desde, hasta }] (sin las tarjetas sin día de cierre)
 */
export function ventanasDeCompra(mes, tarjetas = []) {
  if (!mes) return []
  const ant = sumarMesesKey(mes, -1)
  return (tarjetas || []).map(t => {
    const ov = t.fechasResumenOverride || {}
    const f = fechasResumen(mes, t.diaCierre, t.diaVencimiento, ov[mes])
    if (!f) return null
    const p = fechasResumen(ant, t.diaCierre, t.diaVencimiento, ov[ant])
    const desde = p ? new Date(p.cierre.getFullYear(), p.cierre.getMonth(), p.cierre.getDate() + 1) : f.desde
    return { tarjetaId: t.id, nombre: t.nombre || 'Tarjeta', desde: dateAIso(desde), hasta: dateAIso(f.cierre) }
  }).filter(Boolean)
}

/**
 * v2.941.0: DE QUÉ ESTÁ HECHO un número de la tabla de 📈 Evolución (un mes y
 * una categoría, "Otras", o el total): las compras de ese mes agrupadas por
 * categoría, con sus compras adentro. Σ filas = total y Σ cantidades = compras,
 * EXACTO: es el mismo número de la celda, abierto.
 * @param o.claves   solo esas categorías (una celda de categoría)
 * @param o.excepto  todas menos esas (la celda "Otras" = menos las que se ven)
 */
export function desgloseDeCelda(items = [], mes, { claves = null, excepto = null } = {}) {
  const solo = claves ? new Set(claves) : null
  const fuera = excepto ? new Set(excepto) : null
  const del = items.filter(x => x.mes === mes)
    .filter(x => (!solo || solo.has(claveDeCategoria(x))) && (!fuera || !fuera.has(claveDeCategoria(x))))
  const acc = {}
  del.forEach(x => { const k = claveDeCategoria(x); (acc[k] = acc[k] || []).push(x) })
  const total = sumar(del)
  const filas = Object.entries(acc).map(([clave, lista]) => {
    const t = sumar(lista)
    return {
      clave, pendiente: clave === CLAVE_PENDIENTE, total: t, cantidad: lista.length,
      pct: total > 0 ? Math.round(t / total * 1000) / 10 : 0,
      items: [...lista].sort((a, b) => b.monto - a.monto || b.fecha.localeCompare(a.fecha)),
    }
  }).sort((a, b) => b.total - a.total)
  return { mes, total, cantidad: del.length, filas, fechas: rangoDeFechas(del) }
}

/**
 * 🛒 EN QUÉ SE GASTÓ (v2.932.0): el período actual por categoría del análisis
 * contra el anterior. Es la ÚNICA cuenta por categoría de un período: la usan
 * la solapa, la lectura y la planilla.
 *
 * - Lo pendiente es una fila más (`pendiente: true`): Σ filas = total.
 * - `contribucion` = cuánto movió esa categoría el total; Σ contribuciones =
 *   la diferencia del total, EXACTO (los centavos de redondeo van a la más grande).
 * - Con períodos de distinto largo (Elegir) se compara el PROMEDIO POR MES
 *   (`parejo: false`), y se dice.
 * - `cambio` parte la diferencia en "cuántas veces compraste" y "de cuánto fue
 *   cada compra": (n₁−n₀)·t₀ + n₁·(t₁−t₀).
 * @param nombreDe (comprobante) → nombre del comercio
 */
export function enQueSeGasto(items = [], act, ref, { nombreDe = (c) => c?.receptor || '', corteRef = '' } = {}) {
  const en = (p) => (x) => p && x.mes >= p.desde && x.mes <= p.hasta
  // v2.934.0: un mes que todavía no terminó se compara contra el anterior AL
  // MISMO PUNTO (`corteRef` = un mes antes de hoy, la regla de `serieMensual`),
  // nunca contra el mes entero.
  const A = items.filter(en(act)), R = items.filter(x => en(ref)(x) && (!corteRef || x.fecha <= corteRef))
  const nA = Math.max(1, mesesDelRango(act.desde, act.hasta).length)
  const nR = Math.max(1, mesesDelRango(ref.desde, ref.hasta).length)
  const parejo = nA === nR
  const base = (lista, n) => (parejo ? sumar(lista) : r2(sumar(lista) / n))
  const totalA = sumar(A), totalR = sumar(R)
  const total = variacion(base(A, nA), base(R, nR))
  const meses = mesesDelRango(ref.desde < act.desde ? ref.desde : act.desde, ref.hasta > act.hasta ? ref.hasta : act.hasta).slice(-12)
  const claves = [...new Set([...A, ...R].map(claveDeCategoria))]
  const filas = claves.map(k => {
    const a = A.filter(x => claveDeCategoria(x) === k), r = R.filter(x => claveDeCategoria(x) === k)
    const v = variacion(base(a, nA), base(r, nR))
    const porMes = meses.map(m => ({ mes: m, label: mesLabelKey(m), gastado: sumar(items.filter(x => x.mes === m && claveDeCategoria(x) === k)) }))
    return {
      clave: k, pendiente: k === CLAVE_PENDIENTE,
      act: { total: sumar(a), cantidad: a.length, ticket: a.length ? r2(sumar(a) / a.length) : 0 },
      ref: { total: sumar(r), cantidad: r.length },
      variacion: v, contribucion: v.delta,
      participacion: totalA > 0 ? Math.round(sumar(a) / totalA * 1000) / 10 : 0,
      items: [...a].sort((x, y) => y.fecha.localeCompare(x.fecha)),
      comercios: comerciosDe(a, r, nombreDe),
      serie: { porMes, maximo: Math.max(0, ...porMes.map(m => m.gastado)) },
    }
  }).sort((x, y) => y.act.total - x.act.total || y.ref.total - x.ref.total)
  const resto = r2(total.delta - filas.reduce((s, f) => s + f.contribucion, 0))
  if (resto && filas.length) {
    const mayor = filas.reduce((m, f) => (Math.abs(f.contribucion) > Math.abs(m.contribucion) ? f : m), filas[0])
    mayor.contribucion = r2(mayor.contribucion + resto)
  }
  let cambio = null
  if (A.length && R.length) {
    const n0 = parejo ? R.length : R.length / nR, n1 = parejo ? A.length : A.length / nA
    const t0 = totalR / R.length, t1 = totalA / A.length
    const porCantidad = r2((n1 - n0) * t0)
    cambio = { compras: { antes: r2(n0), ahora: r2(n1) }, ticket: { antes: r2(t0), ahora: r2(t1) },
               porCantidad, porTicket: r2(total.delta - porCantidad) }
  }
  const pend = filas.find(f => f.pendiente)
  return {
    act: { ...act, total: totalA, cantidad: A.length, meses: nA, fechas: rangoDeFechas(A) },
    ref: { ...ref, total: totalR, cantidad: R.length, meses: nR, alDia: corteRef || null, fechas: rangoDeFechas(R) },
    parejo, total, cambio, filas, meses,
    pendiente: pend && pend.act.total > 0 ? { total: pend.act.total, cantidad: pend.act.cantidad, pct: pend.participacion } : null,
  }
}

export const ORDENES_GASTO = [
  { id: 'importe', label: 'Más gasto' },
  { id: 'baja',    label: 'Más bajaron' },
  { id: 'sube',    label: 'Más subieron' },
]
export function ordenarGasto(filas = [], orden = 'importe') {
  if (orden === 'baja') return [...filas].sort((a, b) => a.contribucion - b.contribucion)
  if (orden === 'sube') return [...filas].sort((a, b) => b.contribucion - a.contribucion)
  return filas
}

/**
 * La lectura, en frases con `id`, SOLO con los números de `enQueSeGasto`.
 * "Principalmente por…" solo si esas categorías (como mucho tres) explican
 * ≥ 50% del cambio y van en el mismo sentido. Nunca dice "ahorro": mide las
 * compras en 1 pago con tarjeta.
 */
export function lecturaDelGasto(d, { fmt = (n) => String(n), labelCat = (k) => k, actTexto = '', refTexto = '' } = {}) {
  if (!d) return []
  const frases = []
  const pm = d.parejo ? '' : ' por mes'
  const v = d.total
  if (!v.hayBase) {
    frases.push({ id: 'total', texto: `En ${actTexto} compraste ${fmt(v.valor)}${pm} en 1 pago; en ${refTexto} no hay compras para comparar.` })
    return frases
  }
  if (!v.relevante) {
    frases.push({ id: 'total', texto: `En ${actTexto} compraste ${fmt(v.valor)}${pm} en 1 pago, casi lo mismo que en ${refTexto} (${fmt(v.previo)}).` })
  } else {
    const baja = v.delta < 0
    frases.push({ id: 'total', texto: `En ${actTexto} compraste ${fmt(v.valor)}${pm} en 1 pago, contra ${fmt(v.previo)} en ${refTexto}: ${baja ? 'bajó' : 'subió'} ${fmt(Math.abs(v.delta))} (${pctAR(Math.abs(v.pct))}%).` })
  }
  const c = d.cambio
  if (c && v.relevante) {
    const num1 = (n) => String(Math.round(n * 10) / 10).replace('.', ',')
    const pesaCantidad = Math.abs(c.porCantidad) >= Math.abs(c.porTicket)
    const motivo = pesaCantidad
      ? (c.porCantidad < 0 ? 'comprar menos veces' : 'comprar más veces')
      : (c.porTicket < 0 ? 'que cada compra fue más chica' : 'que cada compra fue más grande')
    frases.push({ id: 'cambio', texto: `Fueron ${num1(c.compras.ahora)} compras${pm} contra ${num1(c.compras.antes)}, de ${fmt(c.ticket.ahora)} promedio contra ${fmt(c.ticket.antes)}: pesó más ${motivo}.` })
  }
  if (v.relevante) {
    const signo = Math.sign(v.delta)
    const mismas = d.filas.filter(f => Math.sign(f.contribucion) === signo).sort((a, b) => Math.abs(b.contribucion) - Math.abs(a.contribucion))
    const usadas = []
    let acum = 0
    for (const f of mismas.slice(0, 3)) {
      usadas.push(f); acum += Math.abs(f.contribucion)
      if (acum >= Math.abs(v.delta) * 0.5) break
    }
    if (usadas.length && acum >= Math.abs(v.delta) * 0.5) {
      const pct = Math.min(100, Math.round(acum / Math.abs(v.delta) * 100))
      const lista = usadas.map(f => `${labelCat(f.clave)} (${f.contribucion < 0 ? '−' : '+'}${fmt(Math.abs(f.contribucion))})`)
      const unidas = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} y ${lista.at(-1)}` : lista[0]
      frases.push({ id: 'principal', texto: `${pct >= 100 ? 'Toda' : `El ${pct}% de`} la ${signo < 0 ? 'baja' : 'suba'} vino de ${unidas}.` })
    }
    const contra = d.filas.filter(f => Math.sign(f.contribucion) === -signo && f.variacion.relevante)
      .sort((a, b) => Math.abs(b.contribucion) - Math.abs(a.contribucion))[0]
    if (contra) {
      frases.push({ id: 'contrapeso', texto: `En sentido contrario, ${labelCat(contra.clave)} ${contra.contribucion > 0 ? 'subió' : 'bajó'} ${fmt(Math.abs(contra.contribucion))}.` })
    }
  }
  return frases
}

// ─── v2.933.0: 🎯 TOPES EN 1 PAGO ───
//
// `hogar.topesUnPago = { total: n, categoria: n }`: cuánto querés comprar en
// 1 pago con las tarjetas por MES DEL RESUMEN (el mismo mes del análisis), en
// total y por categoría. Lo gastado sale de las MISMAS compras del análisis
// (`comprasUnPago`), y el semáforo es el de siempre (`estadoDeTope`, cuatro
// bandas). Avisan al cargar; nunca bloquean.

// ⚠️ Sin guion bajo adelante: `limpiar` saca esas claves antes de guardar
export const TOPE_TOTAL_UN_PAGO = 'total'

/** Los topes guardados, solo los que tienen un número positivo. */
export function topesUnPagoDe(mapa) {
  const out = {}
  Object.entries(mapa || {}).forEach(([k, v]) => { const n = num(v); if (k && n > 0) out[k] = r2(n) })
  return out
}

export const hayTopesUnPago = (mapa) => Object.keys(topesUnPagoDe(mapa)).length > 0

/** El mapa con un tope cambiado (0, vacío o null lo saca). Devuelve un mapa nuevo. */
export function conTopeUnPago(mapa, clave, valor) {
  const out = { ...topesUnPagoDe(mapa) }
  const n = num(valor)
  if (n > 0) out[clave] = r2(n)
  else delete out[clave]
  return out
}

/**
 * La compra que se está cargando, vista como una compra del análisis: en qué
 * resumen cae y con qué categoría. null si no es una compra en 1 pago con una
 * tarjeta (en cuotas, otra cuenta, sin monto).
 */
export function compraUnPagoSimulada({ tarjetaId, cuotas = 1, monto, fecha, categoria = '', tarjetas = [], validas = null, planZ = false }) {
  const m = num(monto)
  if (!tarjetaId || !(m > 0) || !fecha) return null
  const c = { id: '__compra_cargando__', tipo: 'pago_tarjeta', cuenta_origen_id: tarjetaId, cuotas: Number(cuotas) || 1,
              monto: m, fecha, categoria, ...(planZ ? { plan_z: true } : {}) }
  const [x] = comprasUnPago([c], { tarjetas, validas })
  return x || null
}

/**
 * Cómo viene cada tope en un mes del resumen. Con `compra` (la que se está
 * cargando) cada estado dice dónde queda CON ella.
 * @returns { mes, total, categorias: [{ clave, tope, gastado, cantidad, estado }], gastado }
 */
export function estadoTopesUnPago(items = [], mes, mapa = {}, { compra = null } = {}) {
  const topes = topesUnPagoDe(mapa)
  const delMes = items.filter(x => x.mes === mes && x.id !== compra?.id)
  const gastado = sumar(delMes)
  const suma = compra && compra.mes === mes ? num(compra.monto) : 0
  const claveCompra = compra ? claveDeCategoria(compra) : null
  const total = estadoDeTope({ tope: topes[TOPE_TOTAL_UN_PAGO] || 0, gastado, sumando: suma })
  const claves = new Set([...delMes.map(claveDeCategoria), ...Object.keys(topes).filter(k => k !== TOPE_TOTAL_UN_PAGO)])
  if (claveCompra && suma) claves.add(claveCompra)
  const categorias = [...claves].map(k => {
    const de = delMes.filter(x => claveDeCategoria(x) === k)
    const g = sumar(de)
    return { clave: k, pendiente: k === CLAVE_PENDIENTE, tope: topes[k] || 0, gastado: g, cantidad: de.length,
             estado: estadoDeTope({ tope: topes[k] || 0, gastado: g, sumando: k === claveCompra ? suma : 0 }) }
  }).sort((a, b) => (b.estado.hay - a.estado.hay) || ((b.estado.pctConEste ?? 0) - (a.estado.pctConEste ?? 0)) || (b.gastado - a.gastado))
  return { mes, total, categorias, gastado, compra: suma ? { clave: claveCompra, monto: suma } : null }
}

/**
 * v2.959.0: el resumen en que caen las compras de HOY en la mayoría de las
 * tarjetas (empate: el primero). Es donde arranca 🛒 1 pago y lo que marca
 * "· hoy" en 🎯 Topes. Sin tarjetas con fechas, el mes que viene.
 */
export function mesDeLasComprasDeHoy(tarjetas = [], hoy, mesActual) {
  const cuenta = {}
  ;(tarjetas || []).forEach(t => { const m = mesDeUnaCompraHoy(t, hoy); if (m) cuenta[m] = (cuenta[m] || 0) + 1 })
  const [m] = Object.entries(cuenta).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || []
  return m || sumarMesesKey(mesActual, 1)
}

/** El mes del resumen en que cae una compra hecha HOY con esa tarjeta. */
export function mesDeUnaCompraHoy(tarjeta, hoy) {
  if (!tarjeta || !hoy) return null
  const x = compraUnPagoSimulada({ tarjetaId: tarjeta.id, monto: 1, fecha: hoy, tarjetas: [tarjeta] })
  return x?.mes || null
}

/**
 * v2.935.0: de qué está hecho cada mes — por categoría, de mayor a menor, con
 * cuántas compras y su parte del mes. Las filas de un mes suman EXACTO su total
 * (lo pendiente es una fila más). Lo usa la vista 📋 Tabla de 📈 Evolución.
 * @returns { [mes]: [{ clave, total, cantidad, pct }] }
 */
export function composicionPorMes(items = [], meses = []) {
  const out = {}
  meses.forEach(m => { out[m] = [] })
  const acc = {}
  items.forEach(x => {
    if (!(x.mes in out)) return
    const k = claveDeCategoria(x)
    const a = ((acc[x.mes] = acc[x.mes] || {})[k] = acc[x.mes]?.[k] || { clave: k, total: 0, cantidad: 0 })
    a.total += num(x.monto); a.cantidad += 1
  })
  Object.entries(acc).forEach(([m, porCat]) => {
    const filas = Object.values(porCat).map(f => ({ ...f, total: r2(f.total) }))
    const total = filas.reduce((s, f) => s + f.total, 0)
    out[m] = filas.map(f => ({ ...f, pct: total > 0 ? Math.round(f.total / total * 1000) / 10 : 0 }))
      .sort((a, b) => b.total - a.total)
  })
  return out
}
