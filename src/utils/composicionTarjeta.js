// src/utils/composicionTarjeta.js
//
// ─── v2.712.0: DE QUÉ ESTÁ HECHO LO QUE IMPACTA EN EL RESUMEN ───
//
// "Una compra en cuotas no es lo mismo que financiar una deuda." Cada cargo de
// la tarjeta es UNA de estas cosas, y nunca dos:
//
//   compra  · plata que gastaste comprando algo (1 pago o en cuotas)
//   flex    · Pago FLEX: el resto de un resumen financiado en cuotas
//   refi    · otra refinanciación: deuda anterior convertida en un plan nuevo
//   costo   · intereses, punitorios, IVA, sellos: lo que cuesta financiar
//   recarga · plata sacada con la tarjeta: la cobra el resumen, pero no es
//             consumo ni financiación (se cuenta aparte, fuera del impacto)
//
// Acá no se inventa ninguna regla: se reusan las que ya deciden en el resto de
// la app (`esCargoDeRecarga`, `esCargoFinanciero`, `esRefiPlan`). Lo único
// nuevo es partir `esRefiPlan` en dos, por el NOMBRE con que el banco trae el
// FLEX ("OPCION ELEGIDA 07/26") o con que lo registra la app ("Pago FLEX").
//
// ⚠️ Lo lee también 🧠 Decidir: "de lo que impacta este mes, cuánto es deuda
// financiada y no compras nuevas". Por eso vive en utils y no en la pantalla.
import { esCargoFinanciero, esRefiPlan } from './tarjetas'
import { esCargoDeRecarga } from './recargas'

const RE_FLEX = /opci[oó]n\s*eleg|pago\s*flex|pago\s*digi/i
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/** ¿Es un plan FLEX (y no otra refinanciación)? */
export const esPagoFlex = (c) =>
  esRefiPlan(c) && RE_FLEX.test(`${c?.nombre_real || ''} ${c?.receptor || ''} ${c?.concepto || ''}`)

/** Qué es un cargo de la tarjeta: 'compra' | 'flex' | 'refi' | 'costo' | 'recarga'. */
export function naturalezaDelCargo(c) {
  if (esCargoDeRecarga(c)) return 'recarga'
  if (esCargoFinanciero(c)) return 'costo'
  if (esRefiPlan(c)) return esPagoFlex(c) ? 'flex' : 'refi'
  return 'compra'
}

/**
 * La composición de un conjunto de cuotas (las que vencen en un resumen).
 *
 * @param cuotas  [{ comp, montoCuota }] — lo que devuelve `cuotasDelGasto`
 * @returns {{ compras, flex, refi, financiacion, costos, impacto, recargas,
 *             cant: { compras, flex, refi, financiacion, costos, impacto, recargas } }}
 *
 * impacto = compras + financiación + costos. Las recargas quedan afuera y se
 * devuelven aparte: sumadas, el mes en que más plata sacaste parecería el mes
 * en que más compraste.
 */
export function composicionDelImpacto(cuotas = []) {
  const monto = { compra: 0, flex: 0, refi: 0, costo: 0, recarga: 0 }
  const cant  = { compra: 0, flex: 0, refi: 0, costo: 0, recarga: 0 }
  ;(cuotas || []).forEach(q => {
    const k = naturalezaDelCargo(q?.comp)
    monto[k] += Number(q?.montoCuota) || 0
    cant[k] += 1
  })
  const compras = r2(monto.compra), flex = r2(monto.flex), refi = r2(monto.refi), costos = r2(monto.costo)
  const financiacion = r2(flex + refi)
  return {
    compras, flex, refi, financiacion, costos,
    impacto: r2(compras + financiacion + costos),
    recargas: r2(monto.recarga),
    cant: {
      compras: cant.compra, flex: cant.flex, refi: cant.refi, financiacion: cant.flex + cant.refi,
      costos: cant.costo, impacto: cant.compra + cant.flex + cant.refi + cant.costo, recargas: cant.recarga,
    },
  }
}

/**
 * v2.723.0: LO QUE PAGÁS ESTE RESUMEN, PARTIDO COMO SE LEE EN LA CARD.
 *
 * Consumos (1 pago · en cuotas) por un lado y ajustes del banco (FLEX, otras
 * refinanciaciones, intereses y cargos) por el otro: comprar en cuotas y
 * financiar una deuda no pueden verse como la misma cosa. Las recargas van
 * aparte —ni consumo ni ajuste—. Las partes suman EXACTO todas las cuotas, así
 * que junto al número del resumen no queda un peso sin explicar.
 */
export function partesDelResumen(cuotas = []) {
  const m = { unPago: 0, enCuotas: 0, flex: 0, refi: 0, costos: 0, recargas: 0 }
  const c = { unPago: 0, enCuotas: 0, flex: 0, refi: 0, costos: 0, recargas: 0 }
  ;(cuotas || []).forEach(q => {
    const k = naturalezaDelCargo(q?.comp)
    const clave = k === 'compra' ? ((Number(q?.n) || 1) > 1 ? 'enCuotas' : 'unPago')
      : k === 'costo' ? 'costos' : k === 'recarga' ? 'recargas' : k
    m[clave] += Number(q?.montoCuota) || 0
    c[clave] += 1
  })
  Object.keys(m).forEach(k => { m[k] = r2(m[k]) })
  const consumos = r2(m.unPago + m.enCuotas)
  const ajustes  = r2(m.flex + m.refi + m.costos)
  return { ...m, consumos, ajustes, total: r2(consumos + ajustes + m.recargas), cant: c }
}

/**
 * v2.725.0: EL TIPO DE UN RENGLÓN DEL RESUMEN, para los filtros del detalle.
 * 'unpago' | 'cuotas' | 'flex' | 'cargo' | 'recarga' — excluyentes: "cuotas"
 * son SOLO compras en cuotas (el FLEX y las refinanciaciones son 'flex').
 * Misma regla que `partesDelResumen`, así el filtro y la composición de la
 * card no pueden contar distinto.
 */
export function tipoDelRenglon(q) {
  const k = naturalezaDelCargo(q?.comp)
  if (k === 'costo') return 'cargo'
  if (k === 'flex' || k === 'refi') return 'flex'
  if (k === 'recarga') return 'recarga'
  return (Number(q?.n) || 1) > 1 ? 'cuotas' : 'unpago'
}
