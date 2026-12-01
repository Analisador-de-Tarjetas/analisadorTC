// src/utils/estadisticasTarjetas.js
//
// v2.545.0: LAS ESTADÍSTICAS DE LOS RESÚMENES, MES A MES.
//
// "Creo que está faltando el tema de los vencimientos, de la cantidad de cuotas
// que se vencen también, porque tenemos todos los planes y todo a pagar, pero
// no tenemos nada de lo que se vence. Y también estadísticas en base a todos
// los datos, de un mes a otro, bien completas."
//
// La app ya sabía contestar cada pregunta por separado: cuánto se paga este mes
// (`desgloseResumen`), en qué plan está (`planesDelResumen`), qué se termina de
// pagar (`vencimientos.js`) y cuánto se compró cada mes (`evolucionTarjetas`).
// Lo que no había era la fila: los mismos números, mes por mes, uno abajo del
// otro, para poder mirar la columna.
//
// ⚠️ ACÁ NO SE CALCULA NADA NUEVO. Cada número sale de la función que ya usa
// una pantalla —si el resumen de septiembre da $4.566.083,58 en la card, tiene
// que dar eso acá—. Lo único que se agrega es el ORDEN y las diferencias.
//
// ⚠️ Y dos números que NO se suman entre sí, por si alguien tiene la tentación:
// `consumo` es lo que COMPRASTE ese mes (el precio entero, el día de la compra)
// y `total` es lo que había que PAGAR (las cuotas que vencieron). Una compra en
// 6 cuotas está entera en el consumo de julio y de a pedazos en los seis meses
// siguientes. Son la misma plata mirada desde dos lados.
import {
  cuotasDelGasto,
  desgloseResumen,
  planesDelResumen,
  creditosDelResumen,
  refinanciadoDelResumen,
  mesDelPago,
  hoyMes,
  sumarMeses,
  grupoDeCuota,      // v2.620.0: la MISMA agrupación que "Por plan de cuotas"
  nombreDeGrupo,
} from './tarjetas'
import { serieDeTarjetas } from './evolucionTarjetas'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const num = (v) => Number(v) || 0

/**
 * LO QUE TERMINA en un resumen, mirando sus cuotas.
 *
 * Mismas definiciones que `vencimientos.js`, que es donde nacieron:
 *   · termina  = es la última cuota de esa compra (incluye las de 1 pago, que
 *                se saldan en el resumen donde caen)
 *   · libera   = de eso, lo que era una CUOTA MENSUAL y deja de salir el mes
 *                que viene. Una compra de 1 pago no libera nada: no venía
 *                saliendo todos los meses.
 *
 * ─── ⚠️ v2.620.0: POR QUÉ "75" NO ES EL "63" DE LA LISTA DE ABAJO ───
 *
 * "Hay algo que no cuadra, creo yo, o explicame cómo se calcula."
 *
 * No había error, pero la pregunta estaba bien hecha: en la misma pantalla
 * convivían un tile que decía "1 pago · 75" y una lista que decía "1 pago · 63".
 * Son DOS AGRUPACIONES distintas sobre la misma plata:
 *
 *   · acá se parte por CANTIDAD DE CUOTAS (n === 1 o n > 1), que es lo único
 *     que decide si algo libera cuota mensual;
 *   · "Por plan de cuotas" usa `grupoDeCuota`, que además saca los intereses y
 *     el Pago FLEX a sus propias filas.
 *
 * Los 12 intereses y cargos se cobran en un pago (`esCargoFinanciero` ni
 * siquiera los considera si vienen en cuotas), así que están adentro de los 75
 * y afuera de los 63. 63 + 12 = 75, y $2.230.883,70 + $159.623,12 = $2.390.506,82.
 *
 * Dos taxonomías sobre la misma plata no se arreglan eligiendo una —las dos
 * contestan preguntas distintas y las dos sirven—: se arreglan mostrando el
 * puente. Por eso `unPagoPorGrupo` desglosa el cajón de 1 pago con los MISMOS
 * grupos y los MISMOS nombres que usa la lista, y la pantalla lo puede escribir.
 *
 * @returns { cantidad, total, planes, libera, unPago, montoUnPago, unPagoPorGrupo }
 */
export function terminanEnElResumen(cuotas = []) {
  const lista = Array.isArray(cuotas) ? cuotas : []
  const terminan = lista.filter(q => q?.k === q?.n)
  const ultimas  = terminan.filter(q => q.n > 1)
  const unPago   = terminan.filter(q => q.n === 1)

  // El desglose del cajón de 1 pago, con la agrupación de la lista de abajo.
  const porGrupo = {}
  unPago.forEach(q => {
    const g = grupoDeCuota(q.comp, q.n)
    const k = String(g)
    if (!porGrupo[k]) porGrupo[k] = { grupo: g, nombre: nombreDeGrupo(g), cantidad: 0, monto: 0 }
    porGrupo[k].cantidad += 1
    porGrupo[k].monto = r2(porGrupo[k].monto + num(q.montoCuota))
  })

  return {
    cantidad: terminan.length,
    total:  r2(terminan.reduce((s, q) => s + num(q.montoCuota), 0)),
    planes: ultimas.length,
    libera: r2(ultimas.reduce((s, q) => s + num(q.montoCuota), 0)),
    unPago: unPago.length,
    montoUnPago: r2(unPago.reduce((s, q) => s + num(q.montoCuota), 0)),
    unPagoPorGrupo: Object.values(porGrupo).sort((a, b) => b.monto - a.monto),
  }
}

/**
 * ⚠️ v2.627.0: LO QUE FALTA DE UNA COMPRA, DESDE UNA DE SUS CUOTAS.
 *
 * Se le piden al plan entero (`cuotasDelGasto`, la misma función que produjo la
 * cuota de este mes) en vez de estimarlas con `(n − k) × importe`: así una cuota
 * salteada —que se corre al final y se sigue debiendo— o un plan ya saldado
 * salen bien solos, sin casos especiales.
 *
 * Si la cuota llega sin su tarjeta no se puede reconstruir el plan y se cae al
 * cálculo simple, que es lo que se sabe, antes que no decir nada.
 *
 * @param incluirEsta  true = contando la de este mes (lo que todavía debés)
 *                     false = solo las que vienen después
 */
function faltanDeLaCompra(q, incluirEsta) {
  const desde = num(q?.k) + (incluirEsta ? 0 : 1)
  const plan = q?._t ? cuotasDelGasto(q.comp, q._t) : null
  const futuras = Array.isArray(plan) ? plan.filter(x => num(x.k) >= desde) : null
  if (futuras) {
    return { cuotas: futuras.length, monto: futuras.reduce((t, x) => t + num(x.montoCuota), 0) }
  }
  const faltan = Math.max(num(q?.n) - desde + 1, 0)
  return { cuotas: faltan, monto: faltan * num(q?.montoCuota) }
}

/**
 * ⚠️ v2.621.0: LO QUE NO TERMINA — LO QUE TENÉS POR DELANTE.
 *
 * "Aparte de planes que terminan me gustaría otro tile que sume la cantidad de
 * cuotas activas que tenemos aún en cada plan que no vencen y su monto total."
 *
 * Es la otra mitad de la película, otra vez: `terminanEnElResumen` cuenta lo que
 * CIERRA acá, y esto lo que SIGUE. Juntas contestan la pregunta entera —de lo
 * que estás pagando este mes, qué se te saca de encima y qué te queda—.
 *
 * ⚠️ Son dos números distintos y hay que no confundirlos:
 *   · `monto`   — lo que falta pagar de esos planes, de acá hasta que terminen.
 *                 Es DEUDA, no es de este mes.
 *   · `esteMes` — lo que esos mismos planes te pesan en ESTE resumen.
 * Mezclarlos diría que este mes pagás la deuda entera, que es falso.
 *
 * ⚠️ Las cuotas que faltan se le piden a `cuotasDelGasto` —la misma función que
 * produjo la cuota de este mes—, no se estiman con `(n − k) × importe`. Así los
 * casos raros salen bien solos: una cuota salteada se corrió al final y sigue
 * debiéndose, y un plan con `cuotas_pagas` ya no tiene nada por delante. Si la
 * cuota viene sin su tarjeta, se cae al cálculo simple antes que no decir nada.
 *
 * ⚠️ Alcance: los planes que TIENEN una cuota en este resumen. Uno que arranca
 * el mes que viene no está acá — no es "lo que seguís pagando", es lo que viene.
 *
 * @returns { planes, cuotas, monto, esteMes }
 */
export function siguenDespuesDelResumen(cuotas = []) {
  const lista = Array.isArray(cuotas) ? cuotas : []
  const siguen = lista.filter(q => num(q?.k) > 0 && num(q?.k) < num(q?.n))

  let porDelante = 0
  let monto = 0
  siguen.forEach(q => {
    const f = faltanDeLaCompra(q, false)   // solo las que vienen DESPUÉS
    porDelante += f.cuotas
    monto += f.monto
  })

  return {
    planes: siguen.length,
    cuotas: porDelante,
    monto: r2(monto),
    esteMes: r2(siguen.reduce((t, q) => t + num(q.montoCuota), 0)),
  }
}

/**
 * ⚠️ v2.622.0: EN QUÉ SE VA EL RESUMEN, POR TIPO DE PLAN.
 *
 * "Quiero saber, en base a las cuotas actuales del mes, cuánta plata me están
 * costando todos esos planes de cuotas. Mi idea es eliminar las
 * refinanciaciones FLEX y las cosas en 1 pago, y que solo queden los planes de
 * cuotas — es más, las refinanciaciones como el FLEX podrían ir aparte."
 *
 * La lista "Por plan de cuotas" ya tiene una fila por cada plan —3, 4, 5, 6, 9,
 * 12, 15, 24— pero no el SUBTOTAL: para contestar "¿cuánto se me va en cuotas?"
 * había que sumar ocho renglones a mano, y ese es justo el número que uno mira.
 *
 * Cuatro cajones que PARTEN el resumen entero, sin pisarse y sin dejar nada:
 *
 *   🧾 1 pago             — lo que empieza y termina en este resumen
 *   💳 Planes de cuotas    — compras financiadas, que es lo que se preguntó
 *   🍊 Pago FLEX          — refinanciaciones. APARTE: no es consumo nuevo, es
 *                           deuda vieja reacomodada, y mezclarla con las compras
 *                           en cuotas diría que gastaste algo que no gastaste
 *   🏦 Intereses y cargos  — lo que cuesta el crédito, no lo que compraste
 *
 * ⚠️ Los cajones salen de `grupoDeCuota`, la MISMA función que arma las filas de
 * abajo. Si fueran dos taxonomías, el subtotal y las filas que resume podrían
 * dejar de coincidir — que es exactamente el problema que se arregló en la
 * v2.620.0 un escalón más arriba.
 *
 * ─── ⚠️ v2.627.0: EL DEL MES Y EL TOTAL, LOS DOS ───
 *
 * "Yo quiero un tile que me diga: vos este mes pagás tanto de cuotas, de cuotas
 * nada más. Porque no me suena; me parece que estás hablando del total que
 * tengo que pagar en cuotas. Quizás podemos hacer un tile que diga el total y
 * el parcial del mes."
 *
 * El número ya era el del mes —`montoCuota` es la cuota que vence en este
 * resumen, no el precio de la compra— pero el tile no lo decía en ningún lado,
 * y un importe de siete cifras sin fecha se lee como un total. Que la duda haya
 * aparecido es la prueba de que el rótulo no alcanzaba.
 *
 * Ahora van los dos: `monto` es lo de ESTE MES (la cuota 1 del supermercado, la
 * 3 de la electrónica, la 3 de la ferretería) y `restante` es lo que falta de
 * esas mismas compras hasta que terminen. Con los dos a la vista no hay forma
 * de confundir cuál es cuál.
 *
 * @returns { total, cuotas, cajones: [{ id, nombre, cuotas, monto, restante,
 *            cuotasRestantes, pct }] }
 *          Los cajones vacíos NO se devuelven: una fila en cero es ruido.
 */
/**
 * ⚠️ v2.628.0: EL OTRO EJE — ¿ESTO TERMINA O SIGUE?
 *
 * "Así como hicimos con las cuotas, el de planes que terminan me gustaría que
 * también sea filtrable, y abajo que me desglose bien todo, así yo pueda saber
 * cuáles son las cuotas que vencen."
 *
 * Los tres cajones de arriba —se saldan en un pago / planes que terminan /
 * planes que siguen— PARTEN el resumen igual que `CAJONES_DE_PLAN`, pero por
 * otra pregunta: aquéllos dicen EN QUÉ PLAN está la plata, éstos si esa plata se
 * te saca de encima este mes o te sigue.
 *
 * Son ejes INDEPENDIENTES y por eso se pueden apilar: "planes de cuotas que
 * terminan" es una pregunta legítima y hasta ahora no se podía hacer.
 *
 * ⚠️ Las definiciones son las mismas que usa `terminanEnElResumen` para contar
 * —`k === n` termina, `n === 1` se salda en un pago—. Si el tile contara con una
 * regla y el filtro mostrara con otra, la lista no sumaría el número del tile.
 */
export const CAJONES_DEL_CIERRE = [
  { id: 'unPago',   nombre: '🧾 Se paga ahora, no libera cuota', de: (q) => q?.k === q?.n && q?.n === 1 },
  { id: 'terminan', nombre: '📆 Planes que terminan',  de: (q) => q?.k === q?.n && q?.n > 1 },
  { id: 'siguen',   nombre: '🔁 Planes que siguen',    de: (q) => q?.k < q?.n },
]

/**
 * ⚠️ v2.624.0: LOS CUATRO CAJONES, EXPORTADOS.
 *
 * "Me podés agregar un filtro en planes de cuotas: que si toco ahí me filtre la
 * lista de abajo con las cuotas que me marca."
 *
 * El tile y el filtro tienen que decidir con la MISMA regla. Si el tile contara
 * una cosa y el filtro mostrara otra, tocarlo daría una lista que no suma el
 * número del tile — y sería imposible darse cuenta de cuál de los dos miente.
 *
 * El orden de lectura lo fija esta lista y no el azar de los datos, así el
 * bloque se lee igual todos los meses.
 */
export const CAJONES_DE_PLAN = [
  { id: 'unPago', nombre: '🧾 1 pago',             de: (g) => g === 1 },
  { id: 'planes', nombre: '💳 Planes de cuotas',   de: (g) => typeof g === 'number' && g > 1 },
  { id: 'flex',   nombre: '🍊 Pago FLEX',          de: (g) => g === 'flex' },
  { id: 'cargos', nombre: '🏦 Intereses y cargos', de: (g) => g === 'cargo' },
]
export function resumenPorTipoDePlan(cuotas = []) {
  const lista = (Array.isArray(cuotas) ? cuotas : []).filter(q => q && q.n != null)

  const conGrupo = lista.map(q => ({ q, g: grupoDeCuota(q.comp, q.n) }))
  const total = r2(lista.reduce((s, q) => s + num(q.montoCuota), 0))

  const cajones = CAJONES_DE_PLAN.map(c => {
    const dentro = conGrupo.filter(x => c.de(x.g))
    const monto = r2(dentro.reduce((s, x) => s + num(x.q.montoCuota), 0))
    // ⚠️ v2.627.0: y lo que FALTA de esas mismas compras, contando la de este
    // mes. Ver abajo por qué los dos números tienen que estar.
    const restante = r2(dentro.reduce((s, x) => s + faltanDeLaCompra(x.q, true).monto, 0))
    return {
      id: c.id, nombre: c.nombre,
      cuotas: dentro.length,
      monto,
      restante,
      // Cuántas cuotas faltan en total, contando las de este mes
      cuotasRestantes: dentro.reduce((s, x) => s + faltanDeLaCompra(x.q, true).cuotas, 0),
      // ⚠️ Un porcentaje sobre cero no existe: sin resumen no hay reparto.
      pct: total > 0 ? Math.round((monto / total) * 100) : 0,
    }
  }).filter(c => c.cuotas > 0)

  return { total, cuotas: lista.length, cajones }
}

/** Las cuotas de un mes, de todas las tarjetas, con su tarjeta al lado. */
function cuotasDelMes(tarjetas = [], comprobantes = [], mes) {
  const out = []
  ;(tarjetas || []).forEach(t => {
    ;(comprobantes || []).forEach(c => {
      if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== t.id) return
      cuotasDelGasto(c, t).forEach(q => { if (q?.mesVence === mes) out.push({ ...q, _t: t }) })
    })
  })
  return out
}

/**
 * ─── v2.647.0: CADA TIPO DE PLAN, MES A MES ───
 *
 * "Que cuando se ingrese yo pueda hacer una comparación con la cuota de meses
 * pasados, para ver cómo ha sido la evolución, a ver si ha bajado o ha subido."
 *
 * ⚠️ ES LO QUE PAGÁS ESE MES, no lo que compraste (decisión del usuario,
 * 2026-09-20). Son dos números distintos y en tarjetas no se parecen: una
 * compra en 12 cuotas entra ENTERA el mes que la hacés y de a pedacitos los
 * doce meses siguientes. Acá se mira el segundo — la cuota que cae en cada
 * resumen— porque la pregunta es "¿la cuota mensual me está subiendo?".
 *
 * ⚠️ EL MES ACTUAL DE LA SERIE TIENE QUE DAR LO MISMO QUE EL TILE, y por eso
 * esto no calcula nada nuevo: compone `cuotasDelMes` + `resumenPorTipoDePlan`,
 * las mismas dos que ya usa la pantalla. Con una clasificación propia, el tile
 * podría decir $903.753 y la serie otra cosa para el mismo mes, que es el error
 * que esta app viene persiguiendo desde la revisión de la v2.636.0.
 *
 * @returns [{ mes, total, porCajon: { unPago, planes, flex, cargos } }]
 */
export function serieDeCajones(tarjetas = [], comprobantes = [], {
  meses = 6, hasta = hoyMes(),
} = {}) {
  const claves = []
  for (let i = meses - 1; i >= 0; i--) claves.push(sumarMeses(hasta, -i))

  return claves.map(mes => {
    const r = resumenPorTipoDePlan(cuotasDelMes(tarjetas, comprobantes, mes))
    const porCajon = {}
    // Los cajones sin cuotas ese mes valen 0, no "no existe": un mes sin FLEX
    // es un dato (bajó a cero), no un hueco.
    CAJONES_DE_PLAN.forEach(c => { porCajon[c.id] = 0 })
    r.cajones.forEach(c => { porCajon[c.id] = c.monto })
    return { mes, total: r.total, porCajon }
  })
}

/**
 * ⚠️ CÓMO VIENE UN CAJÓN, CONTRA EL MES PASADO Y CONTRA EL PROMEDIO.
 *
 * Los dos, y por la razón de `informes/bloquesMes.js` (v2.520.0): contra el mes
 * anterior solo, un mes raro parece una tendencia. El promedio de los previos
 * es lo que los distingue.
 *
 * ⚠️ Un porcentaje sobre cero no existe. Si el mes pasado ese cajón estaba en
 * cero, este mes no "subió 100%": APARECIÓ, y se dice así (`aparecio`).
 *
 * @returns null si no hay con qué comparar — un mes solo no es una serie
 */
export function compararCajon(serie = [], cajonId) {
  const lista = (Array.isArray(serie) ? serie : []).filter(Boolean)
  if (lista.length < 2 || !cajonId) return null
  return compararValores(lista.map(m => num(m.porCajon?.[cajonId])),
                         lista[lista.length - 2].mes)
}

/**
 * ─── v2.648.0: UNA CLAVE SUELTA, MES A MES ───
 *
 * "Si aprieto Comidas con gusto, que se abra una ventanita con las estadísticas
 * —en qué se ha gastado, separado por grupo— y abajo la comparación con los
 * meses anteriores."
 *
 * Lo mismo que `serieDeCajones` pero para UNA clave de una lente: una
 * categoría, un comercio, una tarjeta, un grupo. La lente se INYECTA (`clave`)
 * porque vive en la pantalla —`nombreCat` necesita las categorías del hogar y
 * `grupoDeGasto` los grupos—, igual que `bloqueDe` en `informes/bloquesMes.js`.
 *
 * ⚠️ Es lo que PAGÁS cada mes de esa clave, con el mismo criterio que el tile:
 * la cuota que cae en ese resumen, no el precio de lo que compraste.
 *
 * @param clave  (cuota) => string — la lente
 * @param valor  la clave a seguir
 * @returns [{ mes, total, cuotas }]
 */
export function serieDeClave(tarjetas = [], comprobantes = [], {
  clave, valor, meses = 6, hasta = hoyMes(),
} = {}) {
  if (typeof clave !== 'function' || valor == null) return []
  const claves = []
  for (let i = meses - 1; i >= 0; i--) claves.push(sumarMeses(hasta, -i))

  return claves.map(mes => {
    const dentro = cuotasDelMes(tarjetas, comprobantes, mes).filter(q => clave(q) === valor)
    return {
      mes,
      total: r2(dentro.reduce((s, q) => s + num(q.montoCuota), 0)),
      cuotas: dentro.length,
    }
  })
}

/** La comparación de una serie de clave, con la MISMA regla que los tiles. */
export function compararClave(serie = []) {
  const lista = (Array.isArray(serie) ? serie : []).filter(Boolean)
  if (lista.length < 2) return null
  return compararValores(lista.map(m => num(m.total)), lista[lista.length - 2].mes)
}

/**
 * ⚠️ v2.648.0: EL NÚCLEO DE LA COMPARACIÓN, UNO SOLO.
 *
 * Lo usan la flecha de los tiles (`compararCajon`, por cajón) y la de una clave
 * suelta (una categoría, un comercio, una tarjeta). Es la misma pregunta
 * —"¿subió o bajó?"— sobre dos series distintas, y escrita dos veces serían dos
 * reglas del umbral y dos criterios sobre el cero que tarde o temprano dejan de
 * coincidir.
 *
 * @param valores  la serie, del mes más viejo al más nuevo
 * @param mesPrevio  la clave del anteúltimo mes, para poder nombrarlo
 */
export function compararValores(valores = [], mesPrevio = '') {
  const v = (Array.isArray(valores) ? valores : []).map(num)
  if (v.length < 2) return null

  const actual = v[v.length - 1]
  const previo = v[v.length - 2]
  const previos = v.slice(0, -1)
  const promedio = previos.length ? r2(previos.reduce((s, v) => s + v, 0) / previos.length) : 0

  const cambio = (base, v) => {
    // ⚠️ El porcentaje CRUDO va aparte del redondeado: el rumbo se decide con
    // el crudo. Redondeando primero, un +0,5% se vuelve +1% y la pantalla lo
    // llama subida — un redondeo disfrazado de tendencia.
    if (base > 0) {
      const crudo = ((v - base) / base) * 100
      return { pct: Math.round(crudo), crudo, aparecio: false, base }
    }
    // Sin base no hay porcentaje: o apareció, o sigue en cero.
    return { pct: null, crudo: null, aparecio: v > 0, base: 0 }
  }

  const vsPrevio = cambio(previo, actual)
  const vsProm   = cambio(promedio, actual)

  return {
    actual, previo, promedio, mesPrevio,
    ...vsPrevio,
    difPrevio: r2(actual - previo),
    promedioPct: vsProm.pct,
    // 'sube' | 'baja' | 'igual'. El piso del 1% es para no llamar tendencia a
    // un redondeo: los meses nunca dan exactamente igual.
    rumbo: vsPrevio.crudo === null ? (vsPrevio.aparecio ? 'sube' : 'igual')
      : vsPrevio.crudo >= 1 ? 'sube' : vsPrevio.crudo <= -1 ? 'baja' : 'igual',
  }
}

/**
 * La serie completa, un renglón por mes.
 *
 * @param meses  cuántos meses, contando el último
 * @param hasta  el último mes de la serie (por defecto, el de hoy)
 * @returns { meses: [...], resumen: {...} }
 */
export function estadisticasMensuales(tarjetas = [], comprobantes = [], {
  meses = 6, hasta = hoyMes(),
} = {}) {
  const claves = []
  for (let i = meses - 1; i >= 0; i--) claves.push(sumarMeses(hasta, -i))

  // El consumo (lo comprado ese mes) lo arma la misma función que 📈 Evolución
  const serie = serieDeTarjetas(tarjetas, comprobantes, { meses, hasta })
  const porMesConsumo = Object.fromEntries(serie.map(m => [m.mes, m]))

  const filas = claves.map((mes, i) => {
    const cuotas = cuotasDelMes(tarjetas, comprobantes, mes)
    const d = desgloseResumen(cuotas)
    // Los créditos y lo refinanciado son POR TARJETA: se suman las tarjetas
    const credito = r2((tarjetas || []).reduce(
      (s, t) => s + creditosDelResumen(comprobantes, t.id, mes).total, 0))
    const refinanciado = r2((tarjetas || []).reduce(
      (s, t) => s + refinanciadoDelResumen(comprobantes, t.id, mes).total, 0))
    const pagado = r2((comprobantes || []).filter(
      c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
        && (tarjetas || []).some(t => t.id === c.cuenta_destino_id)
        && mesDelPago(c) === mes)
      .reduce((s, c) => s + num(c.monto), 0))
    const saldado = r2(pagado + refinanciado)
    const total = r2(Math.max(0, d.total - credito))
    const cons = porMesConsumo[mes] || { consumo1Pago: 0, consumoCuotas: 0, consumo: 0 }
    const planes = planesDelResumen(cuotas)
    const enUnPago = planes.find(p => p.grupo === 1) || { cant: 0, total: 0 }
    const enCuotas = planes.filter(p => typeof p.grupo === 'number' && p.grupo > 1)
    return {
      mes,
      bruto: r2(d.total), credito, total,
      cant: cuotas.length,
      bloques: { nuevas: d.nuevas, arrastradas: d.arrastradas, flex: d.flex, cargos: d.cargos },
      planes,
      unPago:   { cant: enUnPago.cant, total: r2(enUnPago.total) },
      enCuotas: { cant: enCuotas.reduce((s, p) => s + p.cant, 0),
                  total: r2(enCuotas.reduce((s, p) => s + p.total, 0)) },
      terminan: terminanEnElResumen(cuotas),
      pagado, refinanciado, saldado,
      falta: r2(Math.max(0, total - saldado)),
      costo: r2(d.cargos.total),
      consumo1Pago: r2(cons.consumo1Pago),
      consumoCuotas: r2(cons.consumoCuotas),
      consumo: r2(cons.consumo ?? (cons.consumo1Pago + cons.consumoCuotas)),
      // Se completa abajo, cuando ya existe el mes anterior
      dif: 0, pct: null, esUltimo: i === claves.length - 1,
    }
  })

  // La variación contra el mes anterior. ⚠️ Un porcentaje sobre cero no existe:
  // si el mes pasado no hubo resumen, este no "aumentó infinito" — apareció.
  filas.forEach((f, i) => {
    const prev = i > 0 ? filas[i - 1] : null
    if (!prev) return
    f.dif = r2(f.total - prev.total)
    f.pct = prev.total > 0 ? Math.round((f.dif / prev.total) * 100) : null
  })

  const conDato = filas.filter(f => f.total > 0)
  const suma = (campo) => r2(filas.reduce((s, f) => s + num(f[campo]), 0))
  const pico = conDato.reduce((mx, f) => f.total > (mx?.total || 0) ? f : mx, null)
  const piso = conDato.reduce((mn, f) => !mn || f.total < mn.total ? f : mn, null)
  const promedio = conDato.length ? r2(conDato.reduce((s, f) => s + f.total, 0) / conDato.length) : 0
  const ultimo = filas[filas.length - 1] || null
  // Contra el PROMEDIO de los anteriores, no contra el mes pasado solo: un mes
  // raro no es una tendencia.
  const previos = conDato.filter(f => f !== ultimo)
  const promPrevios = previos.length
    ? r2(previos.reduce((s, f) => s + f.total, 0) / previos.length) : 0
  return {
    meses: filas,
    resumen: {
      promedio, pico, piso, ultimo,
      conDato: conDato.length,
      total: suma('total'),
      costo: suma('costo'),
      libera: r2(filas.reduce((s, f) => s + f.terminan.libera, 0)),
      cuotas: filas.reduce((s, f) => s + f.cant, 0),
      terminadas: filas.reduce((s, f) => s + f.terminan.cantidad, 0),
      refinanciado: suma('refinanciado'),
      promPrevios,
      contraPromedio: ultimo && promPrevios > 0
        ? Math.round(((ultimo.total - promPrevios) / promPrevios) * 100) : null,
      // Cuánto de lo que se paga es costo financiero puro
      pctCosto: suma('total') > 0 ? Math.round((suma('costo') / suma('total')) * 100) : 0,
    },
  }
}
