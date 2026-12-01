// src/utils/informes/indicadores.js
//
// v2.515.0: LOS INDICADORES, CON SU CUENTA A LA VISTA.
//
// Un porcentaje sin la cuenta al lado no se puede discutir. "Nivel de
// endeudamiento: 43%" invita a dos preguntas —¿43% de qué? ¿medido cuándo?— y
// si el informe no las contesta, el número no se usa: se desconfía de él.
//
// Por eso cada indicador viaja con su `formula` en castellano y con `estimado`
// cuando el dato de abajo no es exacto. Es la regla 25 del pedido: "explicar de
// dónde surge cada indicador" y "mostrar cuándo un cálculo es estimado".
//
// Y como siempre: acá no se suma plata. Los totales llegan hechos desde
// `plata.js`, que a su vez los toma de las funciones que usan las pantallas.
import { GRUPOS_CATEGORIA, grupoDeCategoria } from '../../data/gruposCategoria'
import { montoGastoReal, categoriaDelGasto } from '../gastoReal'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])
/** Porcentaje con un decimal. Sin base no hay porcentaje: devuelve null. */
const pct = (parte, base) => (num(base) <= 0 ? null : Math.round((num(parte) / num(base)) * 1000) / 10)

// ─── Esenciales y no esenciales ──────────────────────────────────────────────
//
// La clasificación NO es una lista nueva: sale de los bloques que el hogar ya
// usa para agrupar sus categorías. Inventar acá una segunda taxonomía sería
// garantizar que algún día diga una cosa distinta de la pantalla de Categorías
// —y encima el usuario no la podría corregir, porque no la vería—. Como los
// bloques se editan, esta clasificación también.
export const BLOQUES_ESENCIALES = ['dia_a_dia', 'casa', 'transporte', 'salud', 'educacion']
const BLOQUES_NO_ESENCIALES = ['ocio', 'costo_financiero']   // v2.676.0

/** 'esencial' · 'no_esencial' · 'sin_clasificar' (lo financiero y lo interno) */
export function claseDeGasto(categoriaValue, categorias = []) {
  const cat = lista(categorias).find(c => c.value === categoriaValue)
       || { value: categoriaValue, nombre: categoriaValue }
  const grupo = grupoDeCategoria(cat)
  if (BLOQUES_ESENCIALES.includes(grupo)) return 'esencial'
  if (BLOQUES_NO_ESENCIALES.includes(grupo)) return 'no_esencial'
  return 'sin_clasificar'
}

/** Parte el gasto del período en esencial / no esencial, con su detalle. */
export function gastoPorClase(movimientos = [], categorias = []) {
  const acc = { esencial: 0, no_esencial: 0, sin_clasificar: 0 }
  lista(movimientos).forEach(m => {
    const real = montoGastoReal(m)
    if (real <= 0) return
    acc[claseDeGasto(categoriaDelGasto(m), categorias)] += real   // v2.676.0
  })
  const total = r2(acc.esencial + acc.no_esencial + acc.sin_clasificar)
  return {
    esencial: r2(acc.esencial),
    noEsencial: r2(acc.no_esencial),
    sinClasificar: r2(acc.sin_clasificar),
    total,
    pctEsencial: pct(acc.esencial, total),
    pctNoEsencial: pct(acc.no_esencial, total),
  }
}

/** Los bloques que cuentan como esenciales, con su nombre — para explicarlo. */
export const nombresEsenciales = () => GRUPOS_CATEGORIA
  .filter(g => BLOQUES_ESENCIALES.includes(g.id)).map(g => g.nombre)

// ─── Los indicadores ─────────────────────────────────────────────────────────

/** Un indicador con todo lo que hace falta para mostrarlo y para auditarlo. */
const ind = (id, label, valor, { unidad = '$', formula = '', estimado = false, tono = 'gray' } = {}) =>
  ({ id, label, valor, unidad, formula, estimado, tono, hayDato: valor != null })

/**
 * @param o.plata          lo que devolvió `plataDelHogar`
 * @param o.movimientos    los del período, ya filtrados
 * @param o.categorias     para clasificar esencial / no esencial
 * @param o.consumoTarjeta lo gastado CON tarjeta en el período (no lo pagado)
 * @param o.ingresoMensual ingreso mensual de referencia para el endeudamiento.
 *                         Si el período no es un mes, es una estimación y se
 *                         marca como tal.
 * @param o.mensual        ¿el período es un mes calendario?
 */
export function indicadoresDe({
  plata = null, movimientos = [], categorias = [], consumoTarjeta = 0,
  ingresoMensual = null, mensual = true,
} = {}) {
  const p = plata || {}
  const ingresos = num(p.generas)
  const gastos = num(p.consumis)
  const clases = gastoPorClase(movimientos, categorias)
  // Para el endeudamiento hace falta un ingreso MENSUAL. Si el informe es de
  // una semana, los ingresos del período no son el ingreso del mes: se usa el
  // que pase quien llama y, si no hay, se avisa que es estimado.
  const refMensual = ingresoMensual != null ? num(ingresoMensual) : ingresos
  const esEstimado = ingresoMensual == null && !mensual

  // ⚠️ v2.937.0: "Capacidad de ahorro" era la MISMA cuenta que el flujo
  // (ingresos − gastos) con otro nombre, y disponible / comprometido /
  // realmente disponible repetían las seis platas de "Tu plata". Dos nombres
  // para un número hacen creer que son dos cosas: quedó uno de cada uno.
  return [
    ind('flujo', 'Resultado del período', r2(ingresos - gastos), {
      formula: 'ingresos − gastos del período',
      tono: ingresos - gastos >= 0 ? 'emerald' : 'rose',
    }),
    ind('tasa_ahorro', 'Tasa de ahorro', pct(ingresos - gastos, ingresos), {
      unidad: '%', formula: '(ingresos − gastos) ÷ ingresos × 100',
      tono: 'emerald',
    }),
    ind('endeudamiento', 'Nivel de endeudamiento', pct(p.debes?.total, refMensual), {
      unidad: '%', estimado: esEstimado,
      formula: 'deuda total ÷ ingresos × 100',
      tono: 'rose',
    }),
    ind('tarjeta', 'Consumo con tarjeta', pct(consumoTarjeta, ingresos), {
      unidad: '%', formula: 'consumo con tarjeta ÷ ingresos × 100',
      tono: 'amber',
    }),
    ind('esenciales', 'Gastos esenciales', clases.pctEsencial, {
      unidad: '%', formula: 'gastos esenciales ÷ gastos totales × 100',
      tono: 'blue',
    }),
    ind('no_esenciales', 'Gastos no esenciales', clases.pctNoEsencial, {
      unidad: '%', formula: 'gastos no esenciales ÷ gastos totales × 100',
      tono: 'amber',
    }),
  ]
}

/** Busca un indicador por id sin tener que acordarse del orden. */
export const indicador = (indicadores, id) => lista(indicadores).find(i => i.id === id) || null
