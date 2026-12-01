// src/utils/bimonetaria.js
//
// ─── v2.730.0: UNA CUENTA CON PESOS Y DÓLARES ───
//
// "Agregué una cuenta en la que pago con dólares las plataformas: quisiera que
// pueda recibir dólares, sin convertirlos." Una cuenta como Cocos o un banco con
// caja en dólares tiene DOS saldos, uno por moneda, que nunca se suman entre sí.
//
// La cuenta tiene su `moneda` de siempre (la principal) y `monedasExtra:
// ['USD']`. Cada movimiento cae en el saldo de SU moneda dentro de esa cuenta:
// la que figura en el movimiento, o `moneda_destino` si es el destino de un
// cambio de moneda. Lo que no está en una moneda extra va al saldo principal,
// que es exactamente lo que pasaba antes: una cuenta sin `monedasExtra` calcula
// igual que siempre.
//
// ⚠️ `saldoActual` SIGUE siendo el de la moneda principal. Todos los totales en
// pesos de la app lo leen así, y los dólares de una cuenta en pesos no pueden
// colarse en esos totales. Los otros saldos van en `saldosExtra: { USD: n }`.

/** Las monedas que maneja la cuenta, la principal primero. */
export const monedasDe = (c) => [...new Set([c?.moneda || 'ARS', ...(c?.monedasExtra || [])])]

/** v2.883.0: ¿la cuenta tiene un saldo en esa moneda? (la principal o una extra) */
export const manejaMoneda = (c, moneda) => monedasDe(c).includes(moneda || 'ARS')

/**
 * v2.883.0: A QUÉ TIPOS DE CUENTA PUEDE ENTRAR PLATA EN OTRA MONEDA.
 * Los dólares físicos se guardan casi siempre en una cuenta "Ahorro" (el
 * colchón, la caja fuerte), no en la caja de efectivo del día a día: con el
 * filtro de pesos (efectivo → solo `efectivo`) un regalo de US$ 100 no tenía
 * dónde entrar. En pesos queda todo igual.
 */
export function tiposParaIngreso(tipos, moneda) {
  if (!tipos || (moneda || 'ARS') === 'ARS') return tipos
  return tipos.includes('ahorro') ? tipos : [...tipos, 'ahorro']
}

/** ¿Tiene más de una moneda? */
export const esBimonetaria = (c) => monedasDe(c).length > 1

/** En qué moneda impacta un movimiento en ESTA cuenta. */
export function monedaEnCuenta(comp, cuentaId) {
  const esDestino = comp?.cuenta_destino_id === cuentaId && comp?.cuenta_origen_id !== cuentaId
  if (esDestino && comp?.moneda_destino) return comp.moneda_destino
  return comp?.moneda || 'ARS'
}

/** En qué saldo de la cuenta cae esa moneda: una extra, o la principal. */
export function bolsilloDe(cuenta, moneda) {
  const principal = cuenta?.moneda || 'ARS'
  return (cuenta?.monedasExtra || []).includes(moneda) && moneda !== principal ? moneda : principal
}

/**
 * v2.735.0: cuánto hay en cada moneda sumando las cuentas, CON el bolsillo en
 * dólares de las bimonetarias. El tile de cada persona sumaba solo
 * `saldoActual` (la moneda principal) y los dólares guardados en una billetera
 * de pesos no aparecían en ningún lado. Las tarjetas no suman: su deuda es
 * informativa. Cada moneda va aparte: nunca se suman entre sí.
 */
export function saldosPorMoneda(cuentas = []) {
  const out = {}
  for (const c of cuentas || []) {
    if (!c || c.tipo === 'tarjeta_credito') continue
    const m = c.moneda || 'ARS'
    out[m] = (out[m] || 0) + (Number(c.saldoActual) || 0)
    for (const [mx, v] of Object.entries(c.saldosExtra || {})) {
      out[mx] = (out[mx] || 0) + (Number(v) || 0)
    }
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 100) / 100
  return out
}
