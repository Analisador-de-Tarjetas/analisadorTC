// src/utils/planZ.js
//
// v2.859.0: 🍊 PLAN Z DE NARANJA: SE DECIDE AL PAGAR.
//
// "Hay que agregar la lógica de cuando yo quiera pagar una compra en Z, mirá
// cómo aparece en el resumen de Naranja."
//
// Una compra "en Z" entra ENTERA en el resumen (el total a pagar la incluye) y
// recién al pagar elegís: o la pagás entera, o la pasás a 3 cuotas sin
// interés. El resumen de Naranja lo muestra así:
//
//   TOTAL $2.215.339,12 · PLAN Z EN 3 CERO INTERÉS $2.152.089,12 y 2 cuotas de
//   $31.625,00 (las compras en Z sumaban $94.875,00)
//
// En la app la compra en Z es `plan_z: true` con `cuotas: 1`. Elegir Plan Z al
// pagar la pasa a `cuotas: 3` (`plan_z_en: 3`): la cuota 1 queda en ESTE
// resumen y las otras dos caen solas en los dos que siguen, porque así reparte
// `cuotasDelGasto` cualquier compra en cuotas. No hay otra cuenta.
import { cuotasDelGasto } from './tarjetas'

const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100

export const CUOTAS_PLAN_Z = 3

/** ¿La tarjeta es de Naranja? (solo ahí existe el Plan Z) */
export const esTarjetaNaranja = (t) => /naranja/i.test(`${t?.nombre || ''} ${t?.banco || ''}`)

/**
 * Las compras en Z que TODAVÍA se pueden pasar a cuotas en este resumen: en Z,
 * en 1 pago, y con esa cuota venciendo en el mes del resumen.
 */
export function comprasEnZDelResumen(comprobantes = [], tarjeta, mes) {
  if (!tarjeta || !mes) return []
  return comprobantes.filter(c =>
    c?.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id && c.plan_z
    && (Number(c.cuotas) || 1) === 1
    && cuotasDelGasto(c, tarjeta).some(q => q.mesVence === mes))
}

/**
 * La opción "Plan Z en 3" del pago, con los números del papel del banco.
 * @param falta lo que falta pagar del resumen (con las compras en Z enteras)
 * @returns { totalZ, cuotas, cuota, resto, pagarAhora, compras } | null
 */
export function opcionPlanZ({ falta, compras = [], cuotas = CUOTAS_PLAN_Z }) {
  const totalZ = r2(compras.reduce((s, c) => s + (Number(c.monto) || 0), 0))
  if (totalZ <= 0 || !(falta > 0)) return null
  const cuota = r2(totalZ / cuotas)
  const resto = r2(totalZ - cuota)          // lo que pasa a los próximos resúmenes
  return { totalZ, cuotas, cuota, resto, compras,
           pagarAhora: r2(Math.max(falta - resto, 0)) }
}

/** Lo que se escribe en cada compra en Z al elegir pagarla en cuotas. */
export const camposPlanZ = (cuotas = CUOTAS_PLAN_Z) => ({ cuotas, plan_z_en: cuotas })
