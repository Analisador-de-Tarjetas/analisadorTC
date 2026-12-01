// src/utils/terceros.js
//
// v2.556.0: "ESTA COMPRA NO ES MÍA".
//
// "Yo hago compras para otras personas, ellos me pagan antes del vencimiento,
// está perfecto. Lo que sí, me resta del límite: compro una cocina de 700 mil y
// ahora me quedan 200. ¿Podemos poner una opción para marcar que el movimiento
// no es mío?"
//
// Son dos cosas distintas y las dos son ciertas:
//
//   · el BANCO no sabe nada de esto. La compra usa tu límite, entra en tu
//     resumen y la tenés que pagar vos. Eso NO se toca: si la app te descontara
//     la compra del resumen, el número dejaría de coincidir con el papel del
//     banco, que es el único que manda.
//   · pero NO ES TU GASTO. No lo consumiste vos y la plata vuelve. Contarlo en
//     "gastaste $X este mes" es mentirte, y arrastra la categoría, el bloque,
//     el tope y el informe.
//
// Así que la marca hace exactamente eso: saca el movimiento del GASTO y lo
// deja intacto en la TARJETA, diciendo en cada pantalla cuánto de lo que ves
// es de otro.
//
// ⚠️ Una sola marca para los dos lados. En un egreso significa "lo puse yo y me
// lo devuelven"; en el ingreso de la devolución, "no es plata que gané". Sin lo
// segundo el hogar cerraría el mes ganando una cocina.
const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** ¿Este movimiento es de otra persona? */
export const esDeTercero = (c) => c?.de_tercero === true

/** De quién es. Vacío = marcado sin nombre, que también vale. */
export const terceroDe = (c) => String(c?.tercero || '').trim()

/** Cómo nombrarlo en pantalla. */
export const labelTercero = (c) => {
  const n = terceroDe(c)
  return n ? `De ${n}` : 'De un tercero'
}

/**
 * Cuánto de una lista es de terceros, y de quién.
 *
 * Sirve igual para cuotas de un resumen (`{ comp, montoCuota }`) y para
 * movimientos sueltos (`{ monto }`): se le pasa de dónde sacar el importe.
 *
 * @returns {{ total, cantidad, porPersona: [{nombre, total, cantidad}] }}
 */
export function repartoDeTerceros(items = [], importeDe = (x) => num(x?.monto)) {
  const acc = {}
  let total = 0, cantidad = 0
  ;(items || []).forEach(x => {
    // una cuota trae el comprobante adentro; un movimiento ES el comprobante
    const comp = x?.comp || x
    if (!esDeTercero(comp)) return
    const monto = num(importeDe(x))
    if (monto <= 0) return
    total = r2(total + monto)
    cantidad += 1
    const nombre = terceroDe(comp) || 'Sin nombre'
    const a = acc[nombre] || (acc[nombre] = { nombre, total: 0, cantidad: 0 })
    a.total = r2(a.total + monto)
    a.cantidad += 1
  })
  return {
    total, cantidad,
    porPersona: Object.values(acc).sort((a, b) => b.total - a.total),
  }
}

/**
 * Un total partido en lo tuyo y lo de otros.
 * ⚠️ `total` es el número del banco y no se toca: `tuyo` sale de restarle.
 */
export function partirPorTercero(total, deTerceros) {
  const t = num(total), o = Math.min(num(deTerceros), num(total))
  return { total: r2(t), terceros: r2(o), tuyo: r2(t - o), hay: o > 0 }
}
