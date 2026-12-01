// src/utils/compromisoTarjetas.js
//
// v2.494.0: UNA SOLA DEFINICIÓN DE "CUÁNTO TENGO QUE PAGAR".
//
// Este archivo nace de un defecto concreto: 📊 Panorama y la card de cada
// tarjeta mostraban números distintos para el mismo mes.
//
//   · La card usaba `datosDeMes` → resta lo que YA SALDASTE (el pago del
//     resumen y lo que refinanciaste con un FLEX) y los reintegros que el
//     banco acredita en ese mismo resumen.
//   · El Panorama usaba `planDeAccion` → suma las cuotas crudas.
//
// Resultado: pagabas el resumen y el Panorama seguía diciendo que lo debías.
// Medido: $200.000 contra $0 sobre los mismos datos.
//
// La regla, entonces, es la que el propio pedido del rediseño llamaba
// "no calcular lo mismo de dos formas": el compromiso de un mes se define
// UNA vez, acá, y las dos pantallas leen de acá.
//
// ─── QUÉ ES CADA NÚMERO ───
//
//   total    lo que vence ese mes, antes de restar nada
//   saldado  lo ya pagado o refinanciado de ese resumen
//   falta    lo que todavía tenés que poner = total − saldado
//
// `falta` es el que va en pantalla: es la respuesta a "¿cuánto tengo que
// pagar?". `total` queda disponible porque en 📅 Vencimientos la pregunta es
// otra —cuánto vence, hayas pagado o no.
import { datosDeMes, sumarMeses, hoyMes } from './tarjetas'
import { ratioEndeudamiento } from './patrimonio'

const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0

/** Solo las de pesos: mezclar monedas en un total es inventar una cotización. */
const enPesos = (t) => (t?.moneda || 'ARS') === 'ARS'

/**
 * El compromiso de un mes, sumando todas las tarjetas.
 *
 * @returns { total, saldado, falta, porTarjeta: [{ id, nombre, total, falta }] }
 */
export function compromisoDelMes(tarjetas = [], comprobantes = [], mesKey = hoyMes()) {
  const filas = (Array.isArray(tarjetas) ? tarjetas : []).filter(enPesos).map(t => {
    const d = datosDeMes(t, comprobantes, mesKey)
    // ⚠️ v2.509.0: el total sale TAL CUAL de `datosDeMes`, que ya le restó los
    // créditos del resumen —incluido el saldo a favor imputado—. En la v2.507.0
    // acá se volvía a restar el arrastre calculado y quedaba contado dos veces.
    // El saldo a favor se aplica imputándolo (queda un crédito en los datos) y
    // ninguna pantalla lo descuenta por su cuenta.
    const total = num(d.totalEsteMes)
    // `saldadoEsteMes` ya junta el pago del resumen y lo refinanciado con FLEX.
    const saldado = Math.min(num(d.saldadoEsteMes ?? d.pagadoEsteMes), total)
    return {
      id: t.id, nombre: t.nombre || 'Tarjeta',
      total: r2(total), saldado: r2(saldado), falta: r2(Math.max(0, total - saldado)),
      // Los créditos que ya bajaron este resumen, para poder explicarlo
      credito: r2(num(d.creditoEsteMes)),
    }
  })
  const suma = (k) => r2(filas.reduce((s, f) => s + f[k], 0))
  return { total: suma('total'), saldado: suma('saldado'), falta: suma('falta'), porTarjeta: filas }
}

/**
 * Qué parte de lo que entra por mes está comprometida en tarjetas.
 *
 * ⚠️ Se mide sobre el PRÓXIMO mes, no sobre el actual, y eso es a propósito:
 * es la cuota que todavía podés mover con lo que comprás (o dejás de comprar)
 * hoy. La del mes en curso ya está cerrada — saberla no cambia ninguna
 * decisión.
 *
 * Antes cada pantalla elegía su base: la barra de 💳 Tarjetas medía sobre el
 * mes que viene y 📊 Panorama sobre el actual, así que la misma app mostraba
 * dos porcentajes distintos de lo mismo.
 */
export function porcentajeComprometido(tarjetas = [], comprobantes = [], {
  ingresoMensual = 0, mesActual = hoyMes(),
} = {}) {
  const prox = compromisoDelMes(tarjetas, comprobantes, sumarMeses(mesActual, 1))
  return {
    mes: sumarMeses(mesActual, 1),
    cuota: prox.total,     // el próximo resumen todavía no se pagó: total = falta
    ...(ratioEndeudamiento(prox.total, ingresoMensual) || {}),
  }
}
