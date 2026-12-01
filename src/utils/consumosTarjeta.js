// src/utils/consumosTarjeta.js
//
// v2.862.0: QUÉ ES CADA MOVIMIENTO DE UNA TARJETA — una clase, y una sola.
//
// Vivía adentro de `Analisis/MovimientosTarjeta.jsx` (la pantalla de
// Movimientos de tarjeta). Salió a la capa de cálculo para que 📊 Evolución de
// Un Pago lea EXACTAMENTE el mismo grupo "🛒 Consumos · compras reales → 1 pago
// / contado": dos funciones distintas para decidir lo mismo son dos números que
// no cierran (y no cerraban: ver `comprasUnPagoDeTarjetas`).
//
// El ORDEN de CLASES importa: gana la primera que cumple, así ningún
// movimiento cuenta en dos totales.
import { esPagoResumen, esAjuste } from './flujo'
import { esCargoDeRecarga } from './recargas'
import { esPagoFlex } from './composicionTarjeta'
import { cuotasDelGasto, esCargoFinanciero, esRefiPlan } from './tarjetas'

export const CLASES_TARJETA = [
  { key: 'pago',    label: '🏦 Pagos de resumen',   ayuda: 'Plata para cancelar el resumen',
    test: (c) => esPagoResumen(c) },
  { key: 'recarga', label: '💵 Recargas',            ayuda: 'Efectivo o saldo sacado con la tarjeta',
    test: (c) => c.tipo === 'pago_tarjeta' && esCargoDeRecarga(c) },
  { key: 'cargo',   label: '💸 Intereses y cargos', ayuda: 'Costos financieros del banco',
    test: (c) => c.tipo === 'pago_tarjeta' && esCargoFinanciero(c) },
  { key: 'flex',    label: '🟣 Pago FLEX',           ayuda: 'Saldo de un resumen financiado en cuotas',
    test: (c) => c.tipo === 'pago_tarjeta' && esRefiPlan(c) && esPagoFlex(c) },
  { key: 'refi',    label: '🔴 Refinanciaciones',    ayuda: 'Deuda anterior convertida en un nuevo plan',
    test: (c) => c.tipo === 'pago_tarjeta' && esRefiPlan(c) },
  { key: 'compra',  label: '🛒 Compras',             ayuda: 'Compras realizadas con la tarjeta',
    test: (c) => c.tipo === 'pago_tarjeta' },
  { key: 'ajuste',  label: '⚖️ Ajustes',             ayuda: 'Ajustes de saldo',
    test: (c) => esAjuste(c) },
]
// El reintegro depende de qué cuentas son tarjetas: se resuelve con `tarjetaIds`.
export const CLASE_CREDITO = { key: 'credito', label: '🎁 A favor', ayuda: 'Reintegros que acreditan la tarjeta' }
export const claseBaseTarjeta = (c) => CLASES_TARJETA.find(x => x.test(c))?.key || null

/**
 * Plata que ACREDITA la tarjeta sin ser un pago de resumen: los reintegros que
 * el banco descuenta del resumen y el capital refinanciado de un Pago FLEX. No
 * son consumos ni pagos.
 */
export const esCreditoTarjeta = (c, tarjetaIds) =>
  !esPagoResumen(c)
  && !!tarjetaIds?.has(c?.cuenta_destino_id)
  && (c.tipo === 'transferencia_recibida' || !!c.ajuste_saldo || !!c.credito_resumen)

/** La clase de un movimiento de tarjeta (la misma de Movimientos de tarjeta). */
export function claseDeMovimientoTarjeta(c, tarjetaIds) {
  if (esPagoResumen(c)) return 'pago'
  if (esCreditoTarjeta(c, tarjetaIds)) return 'credito'
  return claseBaseTarjeta(c) || 'otro'
}

/** La tarjeta "dueña": el consumo sale de la tarjeta; el pago va hacia ella. */
export const tarjetaDelMovimiento = (c, tarjetaIds) =>
  (tarjetaIds?.has(c?.cuenta_origen_id) ? c.cuenta_origen_id : c?.cuenta_destino_id)

/**
 * 🛒 EL GRUPO "1 PAGO / CONTADO", movimiento por movimiento.
 *
 * Es lo que suma el tile de Movimientos de tarjeta en cada mes: las cuotas de
 * clase `compra` con plan de 1 (`q.n === 1`) que VENCEN en ese mes
 * (`q.mesVence`, el mes del RESUMEN que la cobra — no el de la fecha de
 * compra). Por eso:
 *   · el mes sale de `cuotasDelGasto` con la tarjeta entera: día de cierre,
 *     fechas corregidas del resumen, ⏭️/⏮️ y cuotas ya pagas;
 *   · una compra sin cuotas cargadas es de 1 pago (como en toda la app);
 *   · una compra pasada a Plan Z (`cuotas: 3`) ya no es de 1 pago: el banco la
 *     cobra en 3, y va con las de 3 cuotas;
 *   · lo de terceros SÍ entra: el banco lo cobra igual y el tile lo suma.
 * Afuera (otra clase): pagos de resumen, recargas, intereses y cargos, FLEX y
 * refinanciaciones, créditos y ajustes.
 *
 * @param tarjetas  las cuentas tipo tarjeta (enteras: cierres y overrides)
 * @param tarjetaId opcional: solo esa tarjeta (el chip de tarjeta)
 * @returns [{ id, c, mes, monto, tarjetaId }] — una por compra, nunca dos
 */
export function comprasUnPagoDeTarjetas(comprobantes = [], { tarjetas = [], tarjetaId = null } = {}) {
  const porId = Object.fromEntries((tarjetas || []).map(t => [t.id, t]))
  const tarjetaIds = new Set(Object.keys(porId))
  const out = []
  const vistos = new Set()
  for (const c of comprobantes || []) {
    if (!c || c.tipo !== 'pago_tarjeta') continue
    if (!tarjetaIds.has(c.cuenta_origen_id) && !tarjetaIds.has(c.cuenta_destino_id)) continue
    const tj = tarjetaDelMovimiento(c, tarjetaIds)
    if (tarjetaId && tj !== tarjetaId) continue
    if (claseDeMovimientoTarjeta(c, tarjetaIds) !== 'compra') continue
    // un id repetido (dos snapshots del mismo doc) no puede sumar dos veces
    if (c.id && vistos.has(c.id)) continue
    for (const q of cuotasDelGasto(c, porId[tj])) {
      if (q.n !== 1) continue
      out.push({ id: c.id, c, mes: q.mesVence, monto: q.montoCuota, tarjetaId: tj })
    }
    if (c.id) vistos.add(c.id)
  }
  return out
}
