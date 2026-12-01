// src/utils/informes/tarjetasInforme.js
//
// v2.938.0: 💳 LO QUE EL INFORME DICE DE CADA TARJETA, más allá del consumo.
//
// · Pagos del período: los pagos de resumen que entraron a esa tarjeta
//   (`esPagoResumen`). Cancelan deuda: NO son gasto.
// · Costo financiero: lo que cuesta financiarse CON esa tarjeta, con las
//   reglas de siempre — la comisión de una recarga (`comisionDeRecarga`), el
//   interés de una refinanciación (`montoGastoReal` de un FLEX) y los cargos
//   del banco (`esCargoFinanciero`). Lo que es costo financiero pero no se
//   puede atar a una tarjeta va aparte como "sin tarjeta".
// · 🛒 Compras en 1 pago por MES DEL RESUMEN: `comprasUnPago`, la fuente de
//   Tarjeta → 🛒 1 pago, con su clasificación y sus topes.
import { esPagoResumen } from '../flujo'
import { esCargoDeRecarga, comisionDeRecarga, CATEGORIA_COSTO_FINANCIERO } from '../recargas'
import { esRefinanciacion, montoGastoReal, categoriaDelGasto } from '../gastoReal'
import { esCargoFinanciero } from '../tarjetas'
import { comprasUnPago, composicionPorMes, estadoTopesUnPago, hayTopesUnPago } from '../unPago'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])

/** Cuánto de este movimiento es costo de financiarse (0 si nada). */
export function costoFinancieroDe(c, comprobantes = null) {
  if (!c) return 0
  if (esCargoDeRecarga(c)) return comisionDeRecarga(c, comprobantes)
  if (esRefinanciacion(c)) return montoGastoReal(c)
  if (c.tipo === 'pago_tarjeta' && esCargoFinanciero(c)) return montoGastoReal(c)
  return 0
}

/**
 * @param o.movimientos  los del período CON los traspasos (los pagos de resumen
 *                       a una tarjeta propia son traspasos)
 * @param o.tarjetas     las de la moneda del informe
 * @returns { porTarjeta: { [id]: { pagos, costoFinanciero } }, sinTarjeta }
 */
/**
 * v3.24.0: QUÉ CLASE de costo financiero es. "Costo financiero" no es lo mismo
 * que "intereses": se separa con lo que los datos dicen de verdad —el texto del
 * cargo que trae el resumen, si es la comisión de una recarga, si es una
 * refinanciación, si es un impuesto del pago—. Lo que no se reconoce queda
 * "sin identificar": no se adivina.
 * El orden importa: "IVA S/ INTERESES" es un impuesto, no un interés; un
 * "INTERES PUNITORIO" es mora.
 */
export const TIPOS_COSTO_FINANCIERO = [
  { id: 'interes_financiacion', label: 'Intereses de financiación', ayuda: 'pago parcial del resumen, FLEX o refinanciación' },
  { id: 'interes_mora',         label: 'Intereses por mora',        ayuda: 'punitorios por pagar después del vencimiento' },
  { id: 'comision',             label: 'Comisiones y seguros',      ayuda: 'comisión de recarga, mantenimiento, renovación, seguros' },
  { id: 'impuesto',             label: 'Impuestos y cargos',        ayuda: 'IVA, sellos, percepciones' },
  { id: 'otro',                 label: 'Otros cargos sin identificar', ayuda: 'el texto del cargo no dice qué es' },
]
export function tipoDeCostoFinanciero(c) {
  if (!c) return 'otro'
  if (esCargoDeRecarga(c)) return 'comision'
  if (esRefinanciacion(c)) return 'interes_financiacion'
  if (c.impuesto_al_pago) return 'impuesto'
  const t = `${c.nombre_real || ''} ${c.receptor || ''} ${c.concepto || ''}`
  if (/punit|\bmora\b/i.test(t)) return 'interes_mora'
  if (/impuesto|sello|\biva\b|percepci|retenci/i.test(t)) return 'impuesto'
  if (/inter[eé]s|financiaci/i.test(t)) return 'interes_financiacion'
  if (/comisi|gasto adm|seguro|mantenimiento|renovaci|adelanto|membres/i.test(t)) return 'comision'
  return 'otro'
}

export function pagosYCostosDelPeriodo({ movimientos = [], tarjetas = [], comprobantes = null } = {}) {
  const ids = new Set(lista(tarjetas).map(t => t.id))
  const porTarjeta = Object.fromEntries([...ids].map(id => [id, { pagos: 0, costoFinanciero: 0 }]))
  let sinTarjeta = 0
  // v3.24.0: el mismo total, partido por clase de costo
  const porTipo = Object.fromEntries(TIPOS_COSTO_FINANCIERO.map(t => [t.id, 0]))
  const sumarTipo = (c, monto) => { const k = tipoDeCostoFinanciero(c); porTipo[k] = r2(porTipo[k] + monto) }
  lista(movimientos).forEach(c => {
    if (esPagoResumen(c) && ids.has(c.cuenta_destino_id)) {
      porTarjeta[c.cuenta_destino_id].pagos = r2(porTarjeta[c.cuenta_destino_id].pagos + num(c.monto))
      return
    }
    const costo = costoFinancieroDe(c, comprobantes)
    if (costo > 0 && ids.has(c.cuenta_origen_id)) {
      porTarjeta[c.cuenta_origen_id].costoFinanciero = r2(porTarjeta[c.cuenta_origen_id].costoFinanciero + costo)
      sumarTipo(c, costo)
    } else if (costo > 0 || (montoGastoReal(c) > 0 && categoriaDelGasto(c) === CATEGORIA_COSTO_FINANCIERO)) {
      sinTarjeta = r2(sinTarjeta + (costo || montoGastoReal(c)))
      sumarTipo(c, costo || montoGastoReal(c))
    }
  })
  return { porTarjeta, sinTarjeta, porTipo }
}

/**
 * 🛒 Las compras en 1 pago de los resúmenes del período.
 * @param o.meses  los meses de RESUMEN que entran ('YYYY-MM')
 * @param o.validas  `opcionesDeClasificacion(categorias)` como Set de values
 */
export function unPagoDelInforme({
  comprobantes = [], tarjetas = [], clasificacion = {}, validas = null, meses = [], topesUnPago = null,
} = {}) {
  const enMeses = new Set(meses)
  const todos = comprasUnPago(comprobantes, { tarjetas, clasificacion, validas })
  const items = todos.filter(x => enMeses.has(x.mes))
  const porMes = composicionPorMes(items, meses)
  const acc = {}
  Object.values(porMes).flat().forEach(f => {
    const a = acc[f.clave] || (acc[f.clave] = { clave: f.clave, total: 0, cantidad: 0 })
    a.total = r2(a.total + f.total); a.cantidad += f.cantidad
  })
  const total = r2(items.reduce((s, x) => s + num(x.monto), 0))
  const porCategoria = Object.values(acc)
    .map(f => ({ ...f, pct: total > 0 ? Math.round(f.total / total * 1000) / 10 : 0 }))
    .sort((a, b) => b.total - a.total)
  const unMes = meses.length === 1 ? meses[0] : null
  return {
    meses, total, cantidad: items.length,
    promedio: items.length ? r2(total / items.length) : 0,
    porCategoria,
    pendientes: items.filter(x => !x.clase).length,
    // Los topes en 1 pago son de UN resumen
    topes: unMes && hayTopesUnPago(topesUnPago) ? estadoTopesUnPago(todos, unMes, topesUnPago) : null,
  }
}
