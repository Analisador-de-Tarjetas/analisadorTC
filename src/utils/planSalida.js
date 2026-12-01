// src/utils/planSalida.js
//
// v2.693.0: 🧠 PLAN DE SALIDA FINANCIERO — "¿cómo salgo de esta estructura?"
//
// El total del resumen no dice nada por sí solo: $3.900.000 puede ser un mes
// de consumo o un mes pagando lo que se refinanció hace un año. Esto lo parte
// en lo que ES cada peso y separa lo que se está PAGANDO de lo que se está
// GENERANDO, que es lo único que se puede cortar.
//
// ⚠️ NO INVENTA. Todo sale de las cuotas cargadas (`cuotasDelGasto`, la misma
// función de la pantalla de tarjetas). Lo que se proyecta "si seguís igual"
// repite lo que pasó en los últimos meses cerrados, sin crecimiento; y cuando
// no hay meses para mirar, se dice.
//
// ⚠️ LAS CUOTAS NO SON "MALAS". Una heladera en 12 cuotas es una compra real
// con fecha de fin: es parte de una tarjeta normal. Lo que se marca es lo que
// genera deuda sobre deuda (refinanciar, recargar efectivo) y lo que se
// financia sin necesidad (el súper en cuotas todos los meses).
import { mesesEntreKeys } from './fechasMes' // v2.702.0
import { cuotasDelGasto, esCargoFinanciero, esRefiPlan, sumarMeses } from './tarjetas'
import { esCargoDeRecarga } from './recargas'
import { esRefinanciacion } from './gastoReal'
import { grupoDeCategoria } from '../data/gruposCategoria'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const mesDe = (c) => String(c?.fecha || '').slice(0, 7)

// ─── Las categorías, con el grupo al que pertenecen ───
export const GRUPOS_SALIDA = {
  normal:      { icono: '🟢', label: 'Ya generado / debe terminar', ayuda: 'Cuotas de compras reales y consumo corriente: se pagan y terminan solas' },
  controlable: { icono: '🟡', label: 'Controlable', ayuda: 'Se podría pagar de otra manera o hacer menos' },
  // v2.695.0: "carga problemática", no "genera nueva deuda": es lo que ESTE
  // resumen tiene de refinanciar, recargar e intereses — no la deuda nueva del mes
  genera:      { icono: '🔴', label: 'Carga problemática actual', ayuda: 'Refinanciaciones, Flex, recargas, intereses y otros conceptos que actualmente mantienen presión sobre las tarjetas.' },
}
export const CATEGORIAS_SALIDA = [
  { id: 'cuotas',       icono: '🟢', label: 'Cuotas puras',                 grupo: 'normal',      barra: 'bg-emerald-400' },
  { id: 'consumo',      icono: '🟢', label: 'Día a día en 1 pago',          grupo: 'normal',      barra: 'bg-emerald-200' },
  { id: 'obligaciones', icono: '🔵', label: 'Impuestos / obligaciones',     grupo: 'controlable', barra: 'bg-blue-400' },
  { id: 'unPago',       icono: '🟠', label: 'Otras compras en 1 pago',      grupo: 'controlable', barra: 'bg-amber-300' },
  { id: 'super',        icono: '🟠', label: 'Supermercado en cuotas',       grupo: 'controlable', barra: 'bg-orange-400' },
  { id: 'refi',         icono: '🔴', label: 'Refinanciaciones / Flex',      grupo: 'genera',      barra: 'bg-rose-500' },
  { id: 'recarga',      icono: '🔴', label: 'Recargas / efectivo con tarjeta', grupo: 'genera',   barra: 'bg-rose-400' },
  { id: 'cargos',       icono: '🔴', label: 'Intereses y cargos del banco', grupo: 'genera',      barra: 'bg-rose-300' },
]
const vacio = () => Object.fromEntries(CATEGORIAS_SALIDA.map(c => [c.id, 0]))

// Lo que es consumo del día a día (en 1 pago) y lo que es una obligación fija
const BLOQUES_CORRIENTES = new Set(['dia_a_dia', 'transporte', 'salud'])
const CATS_OBLIGACION = new Set(['impuestos', 'servicios', 'colegio', 'educacion'])

const bloquePorDefecto = (cat) => grupoDeCategoria(cat ? { value: cat } : null)

/**
 * Qué es una compra con tarjeta. El orden importa: primero lo que la app sabe
 * con certeza (una recarga, una refinanciación, un cargo del banco) y después
 * lo que se lee de la categoría y las cuotas.
 * @param bloqueDe (categoria) => id de bloque — el del hogar, si se tiene
 */
export function categoriaDeCompra(c, bloqueDe = bloquePorDefecto) {
  if (esCargoDeRecarga(c)) return 'recarga'
  if (esRefiPlan(c) || esRefinanciacion(c)) return 'refi'
  if (esCargoFinanciero(c)) return 'cargos'
  const n = Math.max(1, num(c?.cuotas) || 1)
  const cat = c?.categoria || null
  if (c?.servicio_id || CATS_OBLIGACION.has(cat)) return 'obligaciones'
  const bloque = cat ? bloqueDe(cat) : null
  if (n > 1) return (cat === 'supermercado' || bloque === 'dia_a_dia') ? 'super' : 'cuotas'
  return BLOQUES_CORRIENTES.has(bloque) ? 'consumo' : 'unPago'
}

/** Todas las cuotas de todas las tarjetas, cada una con su categoría. */
export function cuotasClasificadas({ tarjetas = [], comprobantes = [], bloqueDe } = {}) {
  const porId = Object.fromEntries((tarjetas || []).map(t => [t.id, t]))
  const out = []
  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || !porId[c.cuenta_origen_id]) return
    const cat = categoriaDeCompra(c, bloqueDe)
    cuotasDelGasto(c, porId[c.cuenta_origen_id]).forEach(q => {
      // v2.695.0: la cuota redondeada al centavo ACÁ, una vez. Si cada suma
      // redondea por su lado, las partes y el total difieren en centavos y
      // parece que falta plata.
      out.push({ ...q, montoCuota: r2(q.montoCuota), cat, tarjetaId: c.cuenta_origen_id, mesCompra: mesDe(c) })
    })
  })
  return out
}

/** Lo que cae en el resumen de un mes, partido por categoría. */
export function cargaDelMes(cuotas = [], mes) {
  const porCat = vacio()
  cuotas.forEach(q => {
    if (q.mesVence !== mes) return
    porCat[q.cat] += num(q.montoCuota)
  })
  Object.keys(porCat).forEach(k => { porCat[k] = r2(porCat[k]) })
  const porGrupo = { normal: 0, controlable: 0, genera: 0 }
  CATEGORIAS_SALIDA.forEach(c => { porGrupo[c.grupo] = r2(porGrupo[c.grupo] + porCat[c.id]) })
  // ⚠️ el total ES la suma de las partes: nunca un número aparte
  const total = r2(Object.values(porCat).reduce((a, v) => a + v, 0))
  return { mes, total, porCat, porGrupo }
}

/**
 * 🎯 Lo que se está PAGANDO contra lo que se está GENERANDO, en el resumen
 * del mes. Cuatro partes que no se pisan y suman exacto el total:
 *
 *   cuotasExistentes  cuotas 2ª en adelante de compras reales (arrastre sano)
 *   financiacion      refinanciaciones (todas sus cuotas) + intereses y cargos
 *   nuevaDeuda        recargas + la 1ª cuota de un súper en cuotas
 *   consumo           la 1ª cuota de todo lo demás: lo que compraste este ciclo
 */
export function pagandoVsGenerando(cuotas = [], mes) {
  const p = { cuotasExistentes: 0, financiacion: 0, nuevaDeuda: 0, consumo: 0 }
  cuotas.forEach(q => {
    if (q.mesVence !== mes) return
    const m = num(q.montoCuota)
    if (q.cat === 'refi' || q.cat === 'cargos') p.financiacion += m
    else if (q.cat === 'recarga' || (q.cat === 'super' && q.k === 1)) p.nuevaDeuda += m
    else if (q.k > 1) p.cuotasExistentes += m
    else p.consumo += m
  })
  Object.keys(p).forEach(k => { p[k] = r2(p[k]) })
  return { ...p, arrastre: r2(p.cuotasExistentes + p.financiacion), total: r2(p.cuotasExistentes + p.financiacion + p.nuevaDeuda + p.consumo) }
}

/**
 * 🧹 ÍNDICE DE NORMALIZACIÓN (v2.695.0: definición única).
 *
 *   índice = (cuotas de compras reales + compras en 1 pago sin financiar) ÷ carga total
 *
 * Cuenta como normalizado lo que tiene la forma de una tarjeta normal: cuotas
 * de compras reales que terminan solas y lo que se compra en 1 pago (se paga
 * entero en el resumen, no genera financiación: día a día, obligaciones y
 * otras compras).
 *
 * NO cuenta: refinanciaciones / FLEX, recargas y efectivo, súper financiado,
 * intereses y cargos. Esos cuatro son lo "problemático", y el mismo conjunto
 * decide la fecha de normalización (`fechaDeNormalizacion`): una sola regla.
 *
 * ⚠️ Si el consumo en 1 pago está RESPALDADO por los ingresos no se sabe acá
 * (lo contesta 🧮 Sobrante): acá se mide solo que no esté financiado.
 */
export const CATS_PROBLEMATICAS = ['refi', 'recarga', 'cargos', 'super']
// normalizado = lo problemático pesa este % o menos de la carga (índice ≥ 90%)
export const UMBRAL_NORMALIZADO = 10
export const problematicoDe = (porCat = {}) => r2(CATS_PROBLEMATICAS.reduce((a, k) => a + num(porCat[k]), 0))
export function indiceDeNormalizacion(carga) {
  if (!carga || carga.total <= 0) return null
  const problematico = problematicoDe(carga.porCat)
  const cuotas = r2(carga.porCat.cuotas)
  const unPago = r2(num(carga.porCat.consumo) + num(carga.porCat.unPago) + num(carga.porCat.obligaciones))
  const normalizado = r2(cuotas + unPago)
  const pct = Math.round((normalizado / carga.total) * 1000) / 10
  const etapa = pct >= 100 - UMBRAL_NORMALIZADO ? 'normalizado' : pct >= 50 ? 'transicion' : 'hoy'
  return { pct, etapa, normalizado, problematico, cuotas, unPago, total: carga.total }
}
export const ETAPAS_NORMALIZACION = [
  { id: 'hoy',         label: 'Hoy',         desde: 0 },
  { id: 'transicion',  label: 'Transición',  desde: 50 },
  { id: 'normalizado', label: 'Normalizado', desde: 90 },
]

/**
 * 🆕 CONSUMO NUEVO de un mes calendario (v2.696.0: se llamaba "nueva deuda";
 * comprar con tarjeta es consumo, no necesariamente deuda): las compras con tarjeta con
 * fecha en ese mes (su monto entero, porque es lo que se debe desde ahí), y
 * lo que ya se debía de antes (las cuotas pendientes de compras anteriores,
 * desde el resumen de ese mes).
 */
export function deudaNuevaYPrevia(cuotas = [], comprobantes = [], tarjetas = [], mes, bloqueDe) {
  const ids = new Set((tarjetas || []).map(t => t.id))
  const nueva = vacio()
  let totalNueva = 0
  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || !ids.has(c.cuenta_origen_id) || mesDe(c) !== mes) return
    const cat = categoriaDeCompra(c, bloqueDe)
    nueva[cat] += num(c.monto)
    totalNueva += num(c.monto)
  })
  const previa = cuotas
    .filter(q => q.mesCompra < mes && q.mesVence >= mes)
    .reduce((s, q) => s + num(q.montoCuota), 0)
  Object.keys(nueva).forEach(k => { nueva[k] = r2(nueva[k]) })
  const problematica = r2(nueva.refi + nueva.recarga + nueva.super + nueva.cargos)
  return { mes, nueva: r2(totalNueva), porCat: nueva, problematica, previa: r2(previa) }
}

/**
 * Los meses cerrados de referencia (los últimos N antes del actual) que
 * tienen alguna compra con tarjeta. Sin ninguno no hay "comportamiento
 * reciente" que repetir.
 */
export function mesesDeReferencia(cuotas = [], mesActual, cuantos = 3) {
  const con = new Set(cuotas.map(q => q.mesCompra))
  const out = []
  for (let i = 1; i <= cuantos; i++) {
    const m = sumarMeses(mesActual, -i)
    if (con.has(m)) out.push(m)
  }
  return out
}

/**
 * 🔥 Qué comportamiento agrega más plata nueva por mes: el promedio de lo que
 * se compró (monto entero) en cada categoría, en los meses de referencia.
 * Solo las que se pueden cortar o cambiar (no las cuotas puras ni el consumo).
 */
export function fuentesDePresion(comprobantes = [], tarjetas = [], meses = [], bloqueDe) {
  if (!meses.length) return []
  const ids = new Set((tarjetas || []).map(t => t.id))
  const set = new Set(meses)
  const suma = vacio()
  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || !ids.has(c.cuenta_origen_id) || !set.has(mesDe(c))) return
    suma[categoriaDeCompra(c, bloqueDe)] += num(c.monto)
  })
  return CATEGORIAS_SALIDA
    .filter(c => c.grupo !== 'normal')
    .map(c => ({ ...c, porMes: r2(suma[c.id] / meses.length) }))
    .filter(c => c.porMes > 0)
    .sort((a, b) => b.porMes - a.porMes)
}

/**
 * El PATRÓN de compras de los meses de referencia: por cada distancia d (en
 * meses) entre la compra y el resumen, cuánto cae por categoría, promediado.
 * Repetir el patrón es "seguir igual": sin crecimiento y sin inventar.
 */
function patronDeCompras(cuotas = [], meses = []) {
  if (!meses.length) return {}
  const set = new Set(meses)
  const patron = {}
  cuotas.forEach(q => {
    if (!set.has(q.mesCompra)) return
    const d = distancia(q.mesCompra, q.mesVence)
    if (d < 0) return
    patron[d] = patron[d] || vacio()
    patron[d][q.cat] += num(q.montoCuota) / meses.length
  })
  return patron
}
const distancia = (desde, hasta) => mesesEntreKeys(desde, hasta) ?? -1

// Cómo cambia cada categoría en el plan de salida
const EN_EL_PLAN = {
  refi: 'cortar', recarga: 'cortar', cargos: 'cortar',
  super: 'unPago',          // el súper se sigue comprando, pero en 1 pago
}

/**
 * 📉 La carga de los próximos meses en tres versiones:
 *   programado   solo lo que ya existe (sin ninguna compra nueva)
 *   seguirIgual  lo que ya existe + repetir el patrón de los meses de referencia
 *   plan         lo que ya existe + el patrón sin refinanciar, sin recargas,
 *                sin cargos nuevos y con el súper en 1 pago
 *
 * Las compras nuevas se proyectan desde el mes que viene: las de este mes ya
 * están cargadas (o se están cargando) y contarlas dos veces inflaría todo.
 */
export function proyeccionDeCarga(cuotas = [], mesActual, meses = [], horizonte = 12) {
  const patron = patronDeCompras(cuotas, meses)
  // en el plan, el súper en cuotas pasa entero al primer resumen (d = 1)
  const patronPlan = {}
  Object.entries(patron).forEach(([d, cats]) => {
    const dd = Number(d)
    patronPlan[dd] = patronPlan[dd] || vacio()
    Object.entries(cats).forEach(([cat, m]) => {
      const regla = EN_EL_PLAN[cat]
      if (regla === 'cortar') return
      if (regla === 'unPago') {
        patronPlan[1] = patronPlan[1] || vacio()
        patronPlan[1].consumo += m
        return
      }
      patronPlan[dd][cat] += m
    })
  })
  const serie = []
  for (let i = 0; i <= horizonte; i++) {
    const mes = sumarMeses(mesActual, i)
    const base = cargaDelMes(cuotas, mes)
    const extra = (p) => {
      const acc = vacio()
      for (let j = 1; j < i; j++) {   // compras de los meses mesActual+1 … mes−1
        const cats = p[i - j]
        if (cats) Object.entries(cats).forEach(([k, v]) => { acc[k] += v })
      }
      // una compra hecha en el mismo mes puede caer en él si fue antes del cierre
      if (i >= 1 && p[0]) Object.entries(p[0]).forEach(([k, v]) => { acc[k] += v })
      return acc
    }
    const sumar = (a, b) => {
      const porCat = vacio()
      Object.keys(porCat).forEach(k => { porCat[k] = r2(num(a[k]) + num(b[k])) })
      return { porCat, total: r2(Object.values(porCat).reduce((s, v) => s + v, 0)) }
    }
    serie.push({
      i, mes,
      programado: base,
      seguirIgual: sumar(base.porCat, extra(patron)),
      plan: sumar(base.porCat, extra(patronPlan)),
    })
  }
  return serie
}

/**
 * 📉 Cuánto se libera SOLO: los planes en cuotas (de más de 1) que terminan.
 * Una cuota que no está el mes que viene es plata que deja de salir, siempre
 * que no se la vuelva a ocupar.
 */
export function alivioProgramado(cuotas = [], mesActual, horizonte = 12) {
  // la última cuota de cada plan
  const ultima = new Map()
  cuotas.forEach(q => {
    if (q.n <= 1) return
    const id = q.comp?.id || `${q.tarjetaId}-${q.mesCompra}-${q.montoCuota}`
    const prev = ultima.get(id)
    if (!prev || q.mesVence > prev.mesVence) ultima.set(id, q)
  })
  const meses = []
  let acumulado = 0
  for (let i = 1; i <= horizonte; i++) {
    const mes = sumarMeses(mesActual, i)
    const anterior = sumarMeses(mes, -1)
    const terminan = [...ultima.values()].filter(q => q.mesVence === anterior && anterior >= mesActual)
    const libera = r2(terminan.reduce((s, q) => s + num(q.montoCuota), 0))
    acumulado = r2(acumulado + libera)
    meses.push({ mes, libera, acumulado, planes: terminan.length,
      detalle: terminan.map(q => ({ nombre: q.comp?.nombre_real || q.comp?.receptor || q.comp?.concepto || 'Compra', cuota: r2(q.montoCuota), cat: q.cat })) })
  }
  return meses
}

/**
 * 📅 Normalización: el primer mes en que, siguiendo el plan, lo problemático
 * (refinanciaciones, recargas y súper en cuotas que quedan) pesa 10% o menos
 * de la carga. Sin meses de referencia no hay plan que proyectar: null.
 */
export function fechaDeNormalizacion(serie = [], hayReferencia = true) {
  if (!serie.length) return { estado: 'sinDatos' }
  const problema = (p) => problematicoDe(p.porCat)
  const pct = (p) => (p.total > 0 ? (problema(p) / p.total) * 100 : 0)
  if (pct(serie[0].plan) <= UMBRAL_NORMALIZADO && serie[0].plan.total > 0) return { estado: 'ya', mes: serie[0].mes }
  if (!hayReferencia) return { estado: 'sinDatos' }
  const hit = serie.find(s => s.plan.total > 0 && pct(s.plan) <= UMBRAL_NORMALIZADO)
  return hit ? { estado: 'fecha', mes: hit.mes, meses: hit.i } : { estado: 'masAlla', horizonte: serie[serie.length - 1].mes }
}

/**
 * Todo el plan, de una.
 * @param bloqueDe  (categoria) => bloque, para leer las categorías del hogar
 */
export function planDeSalida({ tarjetas = [], comprobantes = [], mesActual, bloqueDe, horizonte = 12, historia = 5 } = {}) {
  const cuotas = cuotasClasificadas({ tarjetas, comprobantes, bloqueDe })
  if (!cuotas.length) return { hay: false }
  const hoy = cargaDelMes(cuotas, mesActual)
  const referencia = mesesDeReferencia(cuotas, mesActual, 3)
  const serie = proyeccionDeCarga(cuotas, mesActual, referencia, Math.max(horizonte, 24))
  const en = (i) => serie[i]
  const fuentes = fuentesDePresion(comprobantes, tarjetas, referencia, bloqueDe)
  const alivio = alivioProgramado(cuotas, mesActual, horizonte)
  const historico = []
  for (let i = -historia; i <= 3; i++) {
    const m = sumarMeses(mesActual, i)
    historico.push({ ...cargaDelMes(cuotas, m), futuro: i > 0 })
  }
  const a6 = en(6)
  return {
    hay: true,
    mesActual,
    hoy,
    partes: pagandoVsGenerando(cuotas, mesActual),
    indice: indiceDeNormalizacion(hoy),
    generado: deudaNuevaYPrevia(cuotas, comprobantes, tarjetas, mesActual, bloqueDe),
    generadoAnterior: deudaNuevaYPrevia(cuotas, comprobantes, tarjetas, sumarMeses(mesActual, -1), bloqueDe),
    referencia,
    fuentes,
    principal: fuentes.find(f => f.grupo === 'genera') || fuentes[0] || null,
    alivio,
    serie: serie.slice(0, horizonte + 1),
    hitos: [0, 1, 3, 6, 12].filter(i => i <= horizonte).map(i => en(i)),
    normalizacion: fechaDeNormalizacion(serie, referencia.length > 0),
    // cuánto de la mejora es solo esperar y cuánto es cortar (a 6 meses)
    mejora: a6 ? {
      mes: a6.mes,
      porTerminar: r2(hoy.total - a6.programado.total),
      porCortar: referencia.length ? r2(a6.seguirIgual.total - a6.plan.total) : null,
    } : null,
    historico,
  }
}

/**
 * 🧭 El camino: los pasos, ordenados por lo que liberan. Cada uno con el
 * número que lo justifica; sin ese comportamiento en los datos, no aparece.
 */
export function caminoDeSalida(plan) {
  if (!plan?.hay) return []
  const f = Object.fromEntries((plan.fuentes || []).map(x => [x.id, x.porMes]))
  const pasos = []
  if (f.recarga) pasos.push({ id: 'recarga', titulo: 'Cortar recargas con tarjeta', impacto: f.recarga,
    texto: 'Dejás de sumar esto por mes al resumen que viene.' })
  if (f.super) pasos.push({ id: 'super', titulo: 'Dejar de financiar el supermercado', impacto: f.super,
    texto: 'El súper se sigue comprando, pero en 1 pago: deja de apilarse en los meses que vienen.' })
  if (f.refi) pasos.push({ id: 'refi', titulo: 'No volver a refinanciar', impacto: f.refi,
    texto: 'Evita agregar esto por mes de deuda refinanciada (con sus intereses).' })
  if (f.unPago) {
    const minimo = Math.min(...plan.referencia.map(m => {
      const h = plan.historico.find(x => x.mes === m)
      return h ? num(h.porCat.unPago) : Infinity
    }).filter(Number.isFinite))
    pasos.push({ id: 'unPago', titulo: 'Controlar las compras en 1 pago', impacto: f.unPago,
      objetivo: Number.isFinite(minimo) ? r2(minimo) : null,
      texto: 'Promedio de los últimos meses. Como objetivo, el mes en que menos gastaste así.' })
  }
  const libera6 = plan.alivio.slice(0, 6).reduce((s, m) => s + m.libera, 0)
  if (libera6 > 0) pasos.push({ id: 'esperar', titulo: 'Mantener las cuotas actuales y esperar que terminen', impacto: r2(libera6),
    texto: 'Lo que se libera solo en 6 meses si no se vuelve a ocupar.' })
  pasos.push({ id: 'bajar', titulo: 'Usar parte de lo liberado para bajar deuda', impacto: null,
    texto: 'Simulalo abajo con tu dinero libre del mes: no se aplica solo.' })
  return pasos
}

/**
 * 🧠 Decidir conoce el objetivo: una compra simulada, contra "normalizar las
 * tarjetas". NO la prohíbe: dice cuánto agrega y de qué tipo es.
 * @param a       lo que devuelve `analizarCompra`
 * @param indice  `indiceDeNormalizacion` de hoy (o null)
 */
export function compraContraObjetivo(a, indice = null, fmt = (n) => String(n)) {
  const c = a?.compra
  if (!c || c.medio !== 'tarjeta') return null
  const n = Math.max(1, num(c.cuotas))
  const hoy = indice ? ` Hoy el ${indice.pct}% de la carga de tus tarjetas está normalizado.` : ''
  if (n > 1) {
    return {
      nivel: 'atencion',
      texto: `Esta compra agrega ${fmt(c.cuota)}/mes durante ${n} meses y genera nueva deuda mientras tu objetivo actual es reducir la dependencia de financiación.${hoy}`,
      nota: 'Si es una compra real que vas a usar años (una heladera, un arreglo), puede tener sentido: lo que complica es sumar cuotas todos los meses.',
    }
  }
  return {
    nivel: 'info',
    texto: `Esta compra suma ${fmt(c.total || c.precio)} al próximo resumen, en 1 pago: no se arrastra a los meses que vienen, pero ocupa parte de lo que se libera.${hoy}`,
    nota: null,
  }
}
