// src/utils/pagoBanco.js
// v2.258.0: pagar de una sola vez todas las tarjetas de un banco.
//
// Los bancos no se comportan igual. En el Nación cada tarjeta se paga por
// separado: aunque la plata salga de la misma cuenta, hay que mandar un débito
// para cada una. En Naranja es un pago solo que cubre las dos tarjetas.
//
// Adentro, igual hay que registrar UN movimiento POR TARJETA: el saldo de cada
// una tiene que bajar lo suyo. Lo que cambia es que se carga una sola vez y la
// app reparte. Este archivo hace ese reparto.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/**
 * Reparte un pago entre varias tarjetas, en proporción a lo que debe cada una.
 *
 *   partes = [{ id, debe }]
 *
 * Los centavos del redondeo van todos a la última tarjeta, así la suma de las
 * partes da EXACTAMENTE el monto pagado. Si se redondeara cada parte por su
 * cuenta, faltaría o sobraría un centavo y quedaría una deuda fantasma que
 * nunca se termina de saldar.
 */
export function repartirPago(monto, partes = []) {
  const total = r2(num(monto))
  const lista = (Array.isArray(partes) ? partes : [])
    .map(p => ({ id: p.id, debe: r2(Math.max(0, num(p.debe))) }))
    .filter(p => p.id)

  if (total <= 0 || lista.length === 0) return []

  const suma = r2(lista.reduce((s, p) => s + p.debe, 0))

  // Si ninguna debe nada (o no sabemos cuánto), se parte en partes iguales
  if (suma <= 0) {
    const cada = r2(total / lista.length)
    const out = lista.map(p => ({ ...p, monto: cada }))
    out[out.length - 1].monto = r2(total - cada * (lista.length - 1))
    return out
  }

  // Cuando el pago cubre todo, cada una recibe justo lo que debe: nada de
  // proporciones que dejen diferencias de centavos.
  if (Math.abs(total - suma) < 0.01) {
    return lista.map(p => ({ ...p, monto: p.debe }))
  }

  // Pago parcial (o de más): se reparte proporcional a la deuda
  let acumulado = 0
  return lista.map((p, i) => {
    const esUltima = i === lista.length - 1
    const monto = esUltima
      ? r2(total - acumulado)            // el resto exacto, con los centavos
      : r2((p.debe / suma) * total)
    acumulado = r2(acumulado + monto)
    return { ...p, monto }
  })
}

/**
 * Lo que hay que pagar de cada tarjeta de un banco en el resumen en curso.
 *
 * `pendienteDe(tarjeta)` se inyecta: sale de los totales que ya calcula la
 * suite (total del resumen menos lo que ya pagaste).
 */
export function pendientesDelBanco(tarjetas = [], pendienteDe) {
  return (Array.isArray(tarjetas) ? tarjetas : [])
    .map(t => ({ tarjeta: t, id: t.id, debe: r2(Math.max(0, num(pendienteDe(t)))) }))
    .filter(p => p.debe > 0)
}

/** ¿Tiene sentido ofrecer el pago junto? Solo con 2+ tarjetas que deban algo. */
export function admitePagoJunto(tarjetas = [], pendienteDe) {
  return pendientesDelBanco(tarjetas, pendienteDe).length >= 2
}

/** Total a pagar de todo el banco. */
export function totalDelBanco(tarjetas = [], pendienteDe) {
  return r2(pendientesDelBanco(tarjetas, pendienteDe).reduce((s, p) => s + p.debe, 0))
}
