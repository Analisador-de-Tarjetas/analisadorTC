// src/utils/atrasoTarjeta.js
// v2.794.0 · v2.831.0: LOS DATOS DEL RESUMEN que usa 💸 Costo de tarjeta.
//
// ⚠️ El costo de pagar tarde NO se calcula acá: lo calcula `costoTarjeta.js`
// (financiación ≠ mora, punitorio sobre el mínimo impago). Este archivo tenía
// su propia fórmula (`costoDelAtraso`) que nadie usaba desde la v2.796.0: dos
// cuentas del mismo costo son dos números que tarde o temprano no coinciden.
// Queda lo que `costoTarjeta.js` le pide: días entre fechas, cuánto pide el
// resumen y qué cargos ya cobró el banco.
import { cuotasDelGasto, creditosDelResumen, esCargoFinanciero } from './tarjetas'
import { diasEntre } from './fechas' // v2.957.0: la de siempre, no una copia
export { diasEntre } from './fechas'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** El total de un resumen: cuotas que vencen ese mes menos los créditos (igual que el pago mínimo). */
export function totalDelResumen(tarjeta, comprobantes = [], mesKey) {
  if (!tarjeta) return 0
  const cuotas = (comprobantes || [])
    .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
    .flatMap(c => cuotasDelGasto(c, tarjeta))
    .filter(q => q.mesVence === mesKey)
    .reduce((s, q) => s + q.montoCuota, 0)
  const credito = creditosDelResumen(comprobantes, tarjeta.id, mesKey).total
  return r2(Math.max(0, cuotas - credito))
}

/**
 * Lo que el banco YA te cobró en cargos e intereses en un resumen (los
 * renglones "Cargo: INTERESES…", "IMPUESTO DE SELLOS", "IVA"…): la referencia
 * real al lado de la estimación.
 */
export function cargosDelResumen(tarjeta, comprobantes = [], mesKey) {
  if (!tarjeta) return { total: 0, items: [] }
  const items = (comprobantes || [])
    .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id && esCargoFinanciero(c))
    .flatMap(c => cuotasDelGasto(c, tarjeta).filter(q => q.mesVence === mesKey)
      .map(q => ({ id: c.id, concepto: c.concepto || c.receptor || 'Cargo', monto: r2(q.montoCuota) })))
  return { total: r2(items.reduce((a, x) => a + x.monto, 0)), items }
}
