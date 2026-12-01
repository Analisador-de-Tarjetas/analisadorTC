// src/utils/ritmoDelGasto.js
//
// v2.588.0: CÓMO VIENE EL GASTO, DÍA A DÍA, Y CONTRA LOS MESES DE ANTES.
//
// "Un calendario que marque la evolución del gasto, y que tenga una opción
// adentro para comparar ese mismo día cómo iba el gasto con relación a meses
// pasados que tengan datos cargados."
//
// Un total de mes contesta "cuánto gasté" cuando el mes ya terminó. El día 14
// no sirve: $170.000 a mitad de mes puede ser un mes tranquilo o uno que se va
// al doble, y la diferencia entre las dos cosas es JUSTO lo que todavía se
// puede cambiar. La única forma de saberlo es mirar cómo venías el día 14 de
// los meses anteriores.
//
// ⚠️ Se compara ACUMULADO CONTRA ACUMULADO en el mismo día del mes. Comparar
// lo que va de este mes contra el TOTAL del mes pasado es la comparación que
// siempre da bien y nunca sirve: el día 5 ganás siempre.
//
// ⚠️ Y solo entran los meses QUE TIENEN DATOS. Un mes sin movimientos cargados
// no es un mes sin gastos, y ponerlo en $0 diría "aquel mes no gastaste nada"
// sobre un mes que nadie cargó — la misma distinción que ya hace `huecosDeDatos`
// en los informes.
//
// ⚠️ Acá NO se define qué es un gasto ni cuánto vale un movimiento: entra la
// lista ya filtrada y `valorDe` se inyecta. Este archivo es aritmética de
// fechas, igual que `calendarioMes.js`, con el que se usa de a pares: aquel
// arma la grilla del mes y este el acumulado y la comparación.

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

const mesDe = (c) => String(c?.fecha || '').slice(0, 7)
const diaDe = (c) => Number(String(c?.fecha || '').slice(8, 10)) || 0

/** Cuántos días tiene ese mes. 'YYYY-MM' → 28..31 */
export function largoDelMes(mes) {
  const [a, m] = String(mes || '').split('-').map(Number)
  if (!a || !m) return 0
  return new Date(a, m, 0).getDate()
}

/**
 * LOS MESES QUE TIENEN DATOS, del más nuevo al más viejo.
 *
 * @param valorDe  (c) => cuánto suma ese movimiento. Por defecto, `_valor` o el monto.
 */
export function mesesConDatos(movs = [], { valorDe = (c) => num(c?._valor ?? c?.monto) } = {}) {
  const acc = {}
  ;(Array.isArray(movs) ? movs : []).forEach(c => {
    const mes = mesDe(c)
    if (!mes) return
    const v = num(valorDe(c))
    if (!(v > 0)) return
    acc[mes] = acc[mes] || { mes, total: 0, cantidad: 0 }
    acc[mes].total = r2(acc[mes].total + v)
    acc[mes].cantidad += 1
  })
  return Object.values(acc).sort((a, b) => (a.mes < b.mes ? 1 : -1))
}

/**
 * EL ACUMULADO DÍA POR DÍA de un mes: la evolución.
 *
 * Devuelve TODOS los días del mes, tengan movimientos o no — un día sin gasto
 * es parte de la curva (es el día en que no subió), y saltearlo haría que dos
 * meses con distinta cantidad de días con gasto no se puedan comparar.
 */
export function acumuladoPorDia(movs = [], mes, { valorDe = (c) => num(c?._valor ?? c?.monto) } = {}) {
  const largo = largoDelMes(mes)
  if (!largo) return []
  const porDia = {}
  ;(Array.isArray(movs) ? movs : []).forEach(c => {
    if (mesDe(c) !== mes) return
    const d = diaDe(c)
    if (!d) return
    const v = num(valorDe(c))
    if (!(v > 0)) return
    porDia[d] = r2((porDia[d] || 0) + v)
  })
  let acum = 0
  const dias = []
  for (let d = 1; d <= largo; d++) {
    const delDia = porDia[d] || 0
    acum = r2(acum + delDia)
    dias.push({ dia: d, fecha: `${mes}-${String(d).padStart(2, '0')}`, delDia, acumulado: acum })
  }
  return dias
}

/** Cuánto se llevaba gastado en ese mes AL TERMINAR ese día. */
export function acumuladoAlDia(movs = [], mes, dia, opciones = {}) {
  const d = Number(dia) || 0
  if (!d) return 0
  const serie = acumuladoPorDia(movs, mes, opciones)
  const hasta = serie[Math.min(d, serie.length) - 1]
  return hasta ? hasta.acumulado : 0
}

/**
 * LA COMPARACIÓN: cómo venías ESE MISMO DÍA en los meses anteriores.
 *
 * @param o.mes    el mes que se está mirando
 * @param o.dia    el día del mes hasta el que se compara
 * @param o.cuantos cuántos meses anteriores traer (los que tengan datos)
 *
 * @returns { dia, actual, anteriores[], promedio, contraPromedio }
 *   · `anteriores[]` trae, por mes: lo acumulado a ese día, el TOTAL con que
 *     terminó y la diferencia contra el mes actual, en plata y en %.
 *   · `mesIncompleto` marca el mes que todavía no llegó a ese día (el actual,
 *     mirado el día 3, no puede compararse "al día 20").
 *
 * ⚠️ Si el mes anterior es más corto que el día pedido (pedir el 31 contra
 * febrero), el acumulado es el del mes entero y se marca `mesTerminado`: es la
 * verdad, pero no es la misma pregunta y hay que poder decirlo.
 */
export function compararAlDia(movs = [], { mes, dia, cuantos = 5, valorDe } = {}) {
  const opciones = valorDe ? { valorDe } : {}
  const d = Number(dia) || 0
  const conDatos = mesesConDatos(movs, opciones)
  const actualInfo = conDatos.find(m => m.mes === mes) || { mes, total: 0, cantidad: 0 }
  const actual = {
    mes,
    acumulado: acumuladoAlDia(movs, mes, d, opciones),
    total: actualInfo.total,
    cantidad: actualInfo.cantidad,
    largo: largoDelMes(mes),
  }

  const anteriores = conDatos
    .filter(m => m.mes < mes)
    .slice(0, Math.max(0, cuantos))
    .map(m => {
      const largo = largoDelMes(m.mes)
      const acumulado = acumuladoAlDia(movs, m.mes, d, opciones)
      const dif = r2(actual.acumulado - acumulado)
      return {
        mes: m.mes,
        acumulado,
        total: m.total,
        cantidad: m.cantidad,
        largo,
        // Ese mes no llegaba a ese día: lo que se compara es su mes entero.
        mesTerminado: d >= largo,
        dif,
        // ⚠️ Un porcentaje sobre cero no existe. Si aquel mes no había gastado
        // nada a esa altura, este mes no "aumentó 100%": apareció.
        pct: acumulado > 0 ? Math.round((dif / acumulado) * 1000) / 10 : null,
        aparecio: acumulado === 0 && actual.acumulado > 0,
      }
    })

  const promedio = anteriores.length
    ? r2(anteriores.reduce((s, m) => s + m.acumulado, 0) / anteriores.length)
    : null
  const contraPromedio = promedio > 0
    ? Math.round(((actual.acumulado - promedio) / promedio) * 1000) / 10
    : null

  return {
    dia: d, actual, anteriores, promedio, contraPromedio,
    hayConQueComparar: anteriores.length > 0,
  }
}

/**
 * v2.590.0: LOS DOS FLUJOS DE UNA CUENTA, al mismo día.
 *
 * Una categoría o una finalidad tienen una sola dirección: se gasta. Una
 * CUENTA tiene dos, y son preguntas distintas — que haya entrado más que el
 * promedio es una buena noticia y que haya salido más no—, así que no se
 * suman ni se mezclan en un neto: se comparan por separado.
 *
 * ⚠️ No hay una segunda comparación acá adentro: es `compararAlDia` llamada
 * dos veces, con `valorDe` mirando cada lado del movimiento. Una cuenta que
 * recibe $100.000 y gasta $30.000 el mismo día tiene dos números, no uno.
 */
export function compararFlujosAlDia(movs = [], { mes, dia, cuantos = 5, salidaDe, entradaDe } = {}) {
  return {
    egreso: compararAlDia(movs, { mes, dia, cuantos, valorDe: salidaDe }),
    ingreso: compararAlDia(movs, { mes, dia, cuantos, valorDe: entradaDe }),
  }
}

/**
 * LA FRASE, en castellano. Una sola redacción para las pantallas que muestran
 * esto.
 *
 * @param o.flujo  'egreso' (el default) o 'ingreso'. No es un sinónimo: que
 *                 hayas gastado más que el promedio y que hayas COBRADO más
 *                 que el promedio son noticias opuestas, y una frase que diga
 *                 "vas arriba" para las dos le pone cara de problema a un mes
 *                 en que entró más plata.
 */
export function fraseDelRitmo(comp, fmt = (v) => String(v), { flujo = 'egreso' } = {}) {
  if (flujo === 'ingreso') return fraseDelIngreso(comp, fmt)
  return fraseDelEgreso(comp, fmt)
}

function fraseDelIngreso(comp, fmt) {
  if (!comp?.hayConQueComparar) {
    return 'Todavía no hay meses anteriores con datos cargados para comparar.'
  }
  const { actual, promedio, contraPromedio, dia } = comp
  if (!(promedio > 0)) {
    return `Al día ${dia} entraron ${fmt(actual.acumulado)}. En los meses anteriores no había `
         + 'nada cargado a esta altura, así que no hay con qué compararlo.'
  }
  const dif = r2(actual.acumulado - promedio)
  if (Math.abs(contraPromedio) < 5) {
    return `Al día ${dia} entró lo de siempre: ${fmt(actual.acumulado)} contra `
         + `${fmt(promedio)} de promedio a esta altura.`
  }
  return dif > 0
    ? `Al día ${dia} entró ${fmt(dif)} MÁS que el promedio (${contraPromedio}% más): `
      + `${fmt(actual.acumulado)} contra ${fmt(promedio)}.`
    : `Al día ${dia} entró ${fmt(-dif)} MENOS que el promedio (${Math.abs(contraPromedio)}% menos): `
      + `${fmt(actual.acumulado)} contra ${fmt(promedio)}.`
}

function fraseDelEgreso(comp, fmt = (v) => String(v)) {
  if (!comp?.hayConQueComparar) {
    return 'Todavía no hay meses anteriores con datos cargados para comparar.'
  }
  const { actual, promedio, contraPromedio, dia } = comp
  if (!(promedio > 0)) {
    return `Al día ${dia} llevás ${fmt(actual.acumulado)}. En los meses anteriores no había `
         + 'nada cargado a esta altura, así que no hay con qué compararlo.'
  }
  const dif = r2(actual.acumulado - promedio)
  if (Math.abs(contraPromedio) < 5) {
    return `Al día ${dia} vas parecido a siempre: ${fmt(actual.acumulado)} contra `
         + `${fmt(promedio)} de promedio a esta altura.`
  }
  return dif > 0
    ? `Al día ${dia} vas ${fmt(dif)} ARRIBA del promedio (${contraPromedio}% más): `
      + `${fmt(actual.acumulado)} contra ${fmt(promedio)}.`
    : `Al día ${dia} vas ${fmt(-dif)} ABAJO del promedio (${Math.abs(contraPromedio)}% menos): `
      + `${fmt(actual.acumulado)} contra ${fmt(promedio)}.`
}
