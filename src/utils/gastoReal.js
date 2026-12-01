// src/utils/gastoReal.js
// v2.262.0: qué parte de un movimiento es GASTO de verdad.
//
// Sumar el `monto` de todos los movimientos de una categoría da un número
// inflado, porque ahí adentro hay cosas que no son plata que se fue:
//
//  · Las RECARGAS son dos movimientos atados (recarga_id): el cargo que te hace
//    la tarjeta y la plata que entra a la billetera. Los dos van marcados
//    `interna` porque la plata no salió del hogar, solo cambió de lugar —
//    pero sumados daban el doble de una operación que ni siquiera fue un gasto.
//
//  · El CAPITAL REFINANCIADO de un Pago FLEX es un ajuste de saldo: acredita en
//    la tarjeta la parte del resumen que no pagaste hoy. No es un gasto nuevo.
//
//  · El PLAN del Pago FLEX sí es un compromiso nuevo, pero de sus $256.431 hay
//    $180.360 que son deuda vieja refinanciada — esas compras ya se contaron
//    como gasto cuando las hiciste. Lo único que agrega el FLEX son los
//    $76.071 de interés. Contarlo entero es contar dos veces lo mismo.
//
// Esta es la única definición: la usan el presupuesto por categoría y los
// totales de la pantalla de Categorías, así los dos dicen lo mismo.

import { esDeTercero, labelTercero } from './terceros' // v2.556.0
import { grupoDePago, grupoPagoInfo } from './tiposComprobante' // v2.592.0
import { esCargoDeRecarga, comisionDeRecarga, esEntradaDeRecarga,
         CATEGORIA_RECARGA, CATEGORIA_COSTO_FINANCIERO, TEXTO_RECARGA } from './recargas' // v2.676.0 · v2.677.0

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Los tipos que mueven plata para afuera del hogar. */
const TIPOS_EGRESO = [
  'transferencia_enviada', 'pago_qr', 'pago_debito', 'pago_tarjeta', 'pago_efectivo',
]

/**
 * ¿Es una refinanciación (Pago FLEX)? Lo nuevo lleva el flag; lo que ya estaba
 * cargado se reconoce por el concepto, que lo escribe siempre la app.
 */
export function esRefinanciacion(c) {
  if (!c) return false
  if (c.refinanciacion === true) return true
  return c.tipo === 'pago_tarjeta'
      && num(c.interes_total) > 0
      && /financiaci[oó]n flex/i.test(String(c.concepto || ''))
}

/** ¿Este movimiento es plata que se fue del hogar? */
export function esGastoReal(c) {
  if (!c) return false
  // ⚠️ v2.676.0: LA COMISIÓN DE UNA RECARGA SÍ ES GASTO. La pata del cargo va
  // marcada interna (los $100.000 no se fueron del hogar), pero adentro de sus
  // $104.500 hay $4.500 que sí: es lo que costó financiarse. Cuenta SOLO eso,
  // igual que el interés de un plan FLEX (`montoGastoReal`).
  if (esCargoDeRecarga(c)) return comisionDeRecarga(c) > 0
  // Internas (incluidas las dos patas de una recarga y los pagos de resumen),
  // rendimientos y ajustes de saldo: la plata no salió, cambió de lugar.
  if (c.interna || c.rendimiento || c.ajuste_saldo) return false
  // v2.937.0: el pago del resumen cancela lo que ya se contó al comprar. La app
  // lo guarda `interna`, pero uno cargado a mano sin esa marca contaba la misma
  // compra dos veces.
  if (c.pago_resumen_tarjeta || c.pago_tarjeta_credito) return false
  // v2.556.0: lo comprado para otro no lo consumiste vos y la plata vuelve.
  // ⚠️ Esto NO lo saca de la tarjeta: el banco te lo cobra igual y el resumen
  // tiene que seguir coincidiendo con el papel. Sale del GASTO, nada más.
  if (esDeTercero(c)) return false
  if (!TIPOS_EGRESO.includes(c.tipo)) return false
  return num(c.monto) > 0
}

/**
 * Cuánto GASTASTE de verdad en este movimiento.
 *   · 0 si no es un gasto
 *   · solo el interés si es una refinanciación (el capital ya se contó antes)
 *   · el monto completo en cualquier otro caso
 */
export function montoGastoReal(c) {
  if (!esGastoReal(c)) return 0
  if (esCargoDeRecarga(c)) return comisionDeRecarga(c)   // v2.676.0: solo la comisión
  if (esRefinanciacion(c)) return r2(num(c.interes_total))
  return r2(num(c.monto))
}

/** Por qué un movimiento no cuenta (o cuenta a medias). Para explicarlo en la UI. */
export function motivoExcluido(c) {
  if (!c) return null
  if (c.rendimiento)  return { corto: 'Rendimiento', largo: 'Lo generó tu plata, no es un gasto' }
  if (c.ajuste_saldo) return { corto: 'Ajuste',      largo: 'Corrige el saldo, no es plata que se fue' }
  // v2.676.0: de la pata del cargo solo cuenta la comisión
  if (esCargoDeRecarga(c)) return { corto: 'Recarga con tarjeta', largo: 'Solo cuenta la comisión: el resto es plata que te adelantó la tarjeta y se paga con el resumen' }
  if (c.recarga_id)   return { corto: 'Recarga con tarjeta', largo: 'Plata que te adelantó la tarjeta: te da liquidez, no es un ingreso ni un gasto' }
  if (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
    return { corto: 'Pago de resumen', largo: 'El gasto se contó cuando compraste, no al pagar la tarjeta' }
  if (c.interna)      return { corto: 'Interna',     largo: 'Movimiento entre cuentas tuyas' }
  if (esDeTercero(c)) return { corto: labelTercero(c), largo: 'Lo pagaste vos pero es de otra persona: te lo devuelve' }
  if (esRefinanciacion(c))
    return { corto: 'Refinanciación', largo: 'Solo cuenta el interés: el capital ya se contó cuando compraste' }
  if (!TIPOS_EGRESO.includes(c?.tipo)) return { corto: 'Ingreso', largo: 'Es plata que entró' }
  return null
}

/**
 * v2.670.0: EL SELLO DE UN MOVIMIENTO INTERNO, diciendo QUÉ es.
 *
 * "¿Por qué el pago de la tarjeta figura como Interna?" — técnicamente lo es
 * (el gasto se contó al comprar, pagar el resumen no es gastar de nuevo), pero
 * "Interna" se lee como "pasé plata de una cuenta mía a otra", y eso no es lo
 * que pasó. El sello dice lo que es; la explicación va en el `title`.
 *
 * Mismo orden de preguntas que `motivoExcluido`, para que el sello y el "por
 * qué no cuenta" nunca digan dos cosas distintas del mismo movimiento.
 * @returns { texto, title } | null (si no es interno)
 */
export function selloDeInterna(c) {
  if (!c?.interna) return null
  if (c.rendimiento)  return { texto: '📈 Rendimiento', title: 'Lo generó tu plata: no es un gasto ni un ingreso del hogar' }
  if (c.ajuste_saldo) return { texto: '⚖️ Ajuste',      title: 'Corrige el saldo: no es plata que se fue' }
  if (c.recarga_id)   return { texto: '💳 Recarga con tarjeta', title: TEXTO_RECARGA }   // v2.677.0
  if (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
    return { texto: '💳 Pago de tarjeta', title: 'El gasto se contó cuando compraste: pagar el resumen no es gastar de nuevo' }
  return { texto: '🔄 Interna', title: 'Movimiento entre cuentas tuyas' }
}

/**
 * v2.464.0: ¿ESTE MOVIMIENTO ES PLATA QUE ENTRÓ?
 *
 * El espejo de `esGastoReal`. Estaba escrito adentro de `desglosarGasto` y en
 * ningún lado más, así que la pantalla de Categorías no tenía cómo preguntarlo
 * y las categorías de ingreso mostraban $0 aunque tuvieran movimientos.
 *
 * Los rendimientos NO cuentan acá, igual que en el desglose: los genera tu
 * propia plata, no entra nada nuevo al hogar.
 */
export function esIngresoReal(c) {
  if (!c) return false
  if (montoGastoReal(c) > 0) return false
  if (TIPOS_EGRESO.includes(c.tipo)) return false
  if (c.interna || c.ajuste_saldo || c.rendimiento) return false
  // v2.676.0: una recarga cargada a mano (sin `interna`) tampoco: te da plata,
  // pero te la presta la tarjeta
  if (esEntradaDeRecarga(c)) return false
  // v2.556.0: la devolución de una compra que hiciste para otro no es plata que
  // ganaste. Sin esto el hogar cerraría el mes ganando una cocina.
  if (esDeTercero(c)) return false
  return num(c.monto) > 0
}

/**
 * Desglose de una lista de movimientos: lo que se gastó de verdad y lo que
 * quedó afuera, con el motivo. Sirve para que el total nunca sea un número
 * que salió de la nada.
 */
export function desglosarGasto(movs = []) {
  const lista = Array.isArray(movs) ? movs : []
  let gasto = 0, internos = 0, ingresos = 0, refinanciado = 0, terceros = 0
  const excluidos = []

  lista.forEach(c => {
    const real = montoGastoReal(c)
    gasto = r2(gasto + real)

    if (esCargoDeRecarga(c)) {
      // v2.676.0: de la pata del cargo, la comisión es gasto y el resto no
      internos = r2(internos + Math.max(0, num(c.monto) - real))
      excluidos.push(c)
    } else if (esGastoReal(c) && esRefinanciacion(c)) {
      // La parte de capital de un FLEX: no es gasto nuevo pero se explica aparte
      refinanciado = r2(refinanciado + Math.max(0, num(c.monto) - real))
      excluidos.push(c)
    } else if (real === 0) {
      // v2.556.0: lo de terceros va en su propio balde. Sumarlo a "internos"
      // lo mezclaba con las recargas y los pagos de resumen, que son otra
      // cosa: acá la plata SÍ salió, solo que vuelve.
      if (esDeTercero(c))        terceros = r2(terceros + num(c?.monto))
      // v2.464.0: el mismo `esIngresoReal` que usa la pantalla de Categorías,
      // así los dos números no pueden discrepar
      else if (esIngresoReal(c)) ingresos = r2(ingresos + num(c?.monto))
      else                       internos = r2(internos + num(c?.monto))
      excluidos.push(c)
    }
  })

  return {
    gasto, internos, ingresos, refinanciado, terceros,
    excluidos,
    cantidad: lista.length,
    cantidadGasto: lista.filter(c => montoGastoReal(c) > 0).length,
    // El total crudo, el que se mostraba antes. Sirve para explicar la diferencia.
    bruto: r2(lista.reduce((s, c) => s + num(c?.monto), 0)),
  }
}

/** v2.464.0: lo que ENTRÓ por categoría. El espejo del de abajo. */
export function ingresoRealPorCategoria(comprobantes = []) {
  const acc = {}
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    if (!esIngresoReal(c)) return
    const cat = c.categoria || 'otro'
    if (!acc[cat]) acc[cat] = { total: 0, cantidad: 0 }
    acc[cat].total = r2(acc[cat].total + num(c.monto))
    acc[cat].cantidad += 1
  })
  return acc
}

/**
 * v2.676.0: EN QUÉ CATEGORÍA CUENTA EL GASTO DE UN MOVIMIENTO.
 *
 * Casi siempre es la suya. La excepción es la pata del cargo de una recarga:
 * el movimiento es una recarga (💳 Recarga con tarjeta), pero lo que cuenta
 * como gasto es la comisión, y la comisión es 💸 Costo financiero. Sin esto la
 * comisión aparecería sumando en "Recarga con tarjeta", que no es un gasto.
 * Toda suma de gasto POR CATEGORÍA pasa por acá.
 */
export function categoriaDelGasto(c) {
  if (esCargoDeRecarga(c)) return CATEGORIA_COSTO_FINANCIERO
  return c?.categoria || 'otro'
}

/**
 * v2.676.0: a qué categoría "que no es gasto" va un movimiento interno.
 * Las recargas tienen la suya (💳 Recarga con tarjeta); los ajustes de saldo y
 * los planes de refinanciación siguen en 🔁 Interno.
 */
export const categoriaInternaDe = (c) => (c?.recarga_id ? CATEGORIA_RECARGA : 'interno')

/** Gasto real por categoría, listo para totales y ordenamientos. */
export function gastoRealPorCategoria(comprobantes = []) {
  const acc = {}
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const real = montoGastoReal(c)
    if (real <= 0) return
    const cat = categoriaDelGasto(c)
    if (!acc[cat]) acc[cat] = { total: 0, cantidad: 0 }
    acc[cat].total = r2(acc[cat].total + real)
    acc[cat].cantidad += 1
  })
  return acc
}

/**
 * ¿Este movimiento merece vivir en la categoría "Interno / Financiero"?
 *
 * Son los que no son un gasto pero venían cayendo en cualquier categoría e
 * inflaban su total: las dos patas de una recarga, los ajustes de saldo y los
 * planes de refinanciación. NO se tocan los pagos de resumen ni las
 * transferencias entre cuentas comunes: esos ya tienen su categoría natural y
 * moverlos sería más confuso que útil.
 */
/**
 * v2.592.0: EL GASTO, SEPARADO POR CÓMO SE PAGÓ.
 *
 * "Podríamos poner un botón ahí para que lo separemos en base a qué tipo de
 * pago es, y que los números obvio se acomoden a eso."
 *
 * ⚠️ Es el MISMO gasto que cuentan las categorías (`montoGastoReal`), mirado
 * por otro lado. Si acá se sumara distinto, el total de los chips no daría el
 * total de arriba y no habría forma de saber cuál de los dos miente.
 *
 * @returns [{ id, label, icono, total, cantidad }] de mayor a menor, SOLO con
 *          los grupos que existen en esa lista. Ofrecer "Efectivo" en un mes
 *          sin un solo pago en efectivo es un filtro que deja la pantalla vacía.
 */
export function gastoRealPorMedio(comprobantes = []) {
  const acc = {}
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const monto = montoGastoReal(c)
    if (!(monto > 0)) return
    const id = grupoDePago(c)
    acc[id] = acc[id] || { id, total: 0, cantidad: 0 }
    acc[id].total = r2(acc[id].total + monto)
    acc[id].cantidad += 1
  })
  return Object.values(acc)
    .map(g => ({ ...g, ...(grupoPagoInfo(g.id) || { label: g.id, icono: '•' }) }))
    .sort((a, b) => b.total - a.total)
}

export function vaACategoriaInterna(c) {
  if (!c) return false
  if (c.recarga_id) return true
  if (c.ajuste_saldo) return true
  if (esRefinanciacion(c)) return true
  return false
}
