// src/utils/estadisticasCuenta.js
//
// v2.398.0: UNA sola calculadora de "cuánto entró y cuánto salió".
//
// La pregunta se contestaba en tres pantallas y cada una tenía su propia
// cuenta: el detalle de la cuenta, el 📊 de la card, y el listado por miembro.
// No eran variantes de estilo — daban números distintos:
//
//   · El 📊 sumaba `comprobante.monto` en vez del impacto real. En una compra
//     de US$20 a $30.400, la cuenta en dólares mostraba "ingresos US$ 30.400":
//     el número de la otra moneda con el símbolo de esta. Es exactamente el
//     bug que se arregló en el detalle en la v2.330.0 y que acá seguía vivo,
//     porque nadie sabía que había una segunda implementación.
//   · El 📊 contaba las transferencias internas como egresos. El detalle las
//     separa desde la v2.105.0, porque pasar plata a otra cuenta tuya no es
//     gastarla. Así, "Egresos de agosto" daba distinto según por dónde entraras.
//
// Los criterios que vivían sueltos en DetalleCuenta.jsx viven acá y se exportan:
// si mañana cambia qué es un gasto real, cambia en un lugar.

import { impactoEnCuenta } from './tiposComprobante'
import { esPagoResumen, ajusteEsCorreccion } from './flujo'
import { esEntradaDeRecarga } from './recargas' // v2.676.0

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/**
 * ¿Esta SALIDA de la cuenta es un gasto real? (v2.105.0)
 *
 * NO lo son: las transferencias internas (la plata sigue siendo tuya, solo
 * cambió de cuenta) ni las correcciones de saldo (arreglan un error de carga).
 * SÍ lo es el pago del resumen de la tarjeta, aunque esté marcado como interno:
 * esa plata se fue de verdad y paga consumo que ya hiciste.
 */
export function esGastoRealDeCuenta(c) {
  if (ajusteEsCorreccion(c)) return false
  if (esPagoResumen(c)) return true
  return !c?.interna
}

/**
 * Movimiento INTERNO: plata que se movió entre cuentas propias (transferencia
 * interna, compra de dólares) en cualquier dirección. El pago del resumen queda
 * afuera: aunque sea interno, cuenta como gasto real. (v2.106.0)
 */
export function esMovimientoInterno(c) {
  return !!c?.interna && !esPagoResumen(c)
}

/**
 * Anota cada comprobante con su impacto en ESTAS cuentas y descarta los que no
 * las mueven.
 *
 * `ids` puede ser una cuenta sola o el conjunto de cuentas de una persona. Con
 * varias, un movimiento entre dos de ellas da impacto 0 y se cae solo: mover
 * plata de un bolsillo tuyo a otro tuyo no te cambia nada.
 */
export function anotarMovimientos(comprobantes = [], ids, { conNeutros = false } = {}) {
  const set = ids instanceof Set ? ids : new Set([ids].flat().filter(Boolean))
  const toca = (c) => set.has(c?.cuenta_origen_id) || set.has(c?.cuenta_destino_id)
  return (comprobantes || [])
    .filter(c => !conNeutros || toca(c))
    .map(c => {
      // Con varias cuentas el impacto es la suma: lo que sale de una y entra a
      // otra se cancela, que es justo lo que queremos.
      let imp = 0
      set.forEach(id => { imp += impactoEnCuenta(c, id) })
      return { ...c, _impacto: imp, _signo: Math.sign(imp) }
    })
    // Los de impacto 0 son los que van de una cuenta tuya a otra tuya: no te
    // mueven el total. `conNeutros` los deja igual en la lista, porque pasaron
    // y el que mira el historial quiere verlos — se marcan con 🔄 y no suman.
    .filter(c => conNeutros ? toca(c) : c._signo !== 0)
}

/**
 * Las estadísticas de un conjunto de movimientos YA anotados y YA filtrados por
 * período. Se recibe la lista hecha —y no el período— para que la pantalla
 * decida qué es "este mes" (hay una que mira todos los meses juntos).
 */
export function estadisticasDeMovimientos(movs = []) {
  const abs = (c) => Math.abs(num(c._impacto))
  const entradas = movs.filter(c => c._signo > 0)
  const salidas  = movs.filter(c => c._signo < 0)
  const ingresos = entradas.reduce((s, c) => s + abs(c), 0)
  const egresos  = salidas.reduce((s, c) => s + abs(c), 0)
  const gastoReal = salidas.filter(esGastoRealDeCuenta).reduce((s, c) => s + abs(c), 0)
  const internos    = movs.filter(esMovimientoInterno)
  const internosIn  = internos.filter(c => c._signo > 0).reduce((s, c) => s + abs(c), 0)
  const internosOut = internos.filter(c => c._signo < 0).reduce((s, c) => s + abs(c), 0)
  return {
    ingresos: r2(ingresos),
    egresos:  r2(egresos),
    neto:     r2(ingresos - egresos),
    gastoReal: r2(gastoReal),
    internas:  r2(egresos - gastoReal),   // lo que solo se movió de lugar
    pctGasto:  ingresos > 0 ? (gastoReal / ingresos) * 100 : null,
    internosCount: internos.length,
    internosIn:  r2(internosIn),
    internosOut: r2(internosOut),
    // v2.676.0: cuánto de lo que ENTRÓ fue una recarga con tarjeta. Acá sigue
    // sumando en `ingresos` —en una cuenta, ingresos es lo que entró, y tiene
    // que cuadrar con el saldo—, pero la pantalla lo aclara: no es plata ganada.
    recargas: r2(entradas.filter(c => esEntradaDeRecarga(c)).reduce((s, c) => s + abs(c), 0)),
    count: movs.length,
    entradas, salidas,
  }
}

/**
 * Atajo: de los comprobantes crudos a las estadísticas de un mes.
 * @param mesKey 'YYYY-MM', o null para todos los meses.
 */
export function estadisticasDeCuenta(comprobantes, ids, mesKey = null) {
  const anotados = anotarMovimientos(comprobantes, ids)
  const movs = mesKey
    ? anotados.filter(c => String(c.fecha || '').slice(0, 7) === mesKey)
    : anotados
  return { ...estadisticasDeMovimientos(movs), movimientos: movs }
}

/**
 * El gasto real agrupado por categoría, para el desglose que muestra el 📊.
 * Solo las salidas que son gasto: mezclar ahí una transferencia interna hace
 * que "Otro" figure primero por plata que nunca se gastó.
 */
export function gastoPorCategoria(movs = []) {
  const acc = {}
  movs.filter(c => c._signo < 0 && esGastoRealDeCuenta(c)).forEach(c => {
    const cat = c.categoria || 'otro'
    if (!acc[cat]) acc[cat] = { cat, total: 0, cantidad: 0 }
    acc[cat].total += Math.abs(num(c._impacto))
    acc[cat].cantidad += 1
  })
  return Object.values(acc)
    .map(x => ({ ...x, total: r2(x.total) }))
    .sort((a, b) => b.total - a.total)
}
