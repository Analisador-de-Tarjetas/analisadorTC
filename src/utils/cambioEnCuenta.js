// src/utils/cambioEnCuenta.js
//
// v2.930.0: 💱 COMPRAR (O VENDER) MONEDA SIN SALIR DE LA CUENTA.
//
// "A veces compro dólares y los dejo ahí nomás": en una cuenta con pesos y
// dólares (`monedasExtra`), salen pesos y entran dólares en la MISMA cuenta.
//
// ⚠️ Son DOS movimientos atados por `cambio_id`, uno por moneda, y no un
// movimiento con la cuenta de los dos lados: todo el cálculo de saldos
// (`impactoEnCuenta` + `monedaEnCuenta`, ~30 lugares) lee UNA cuenta y UNA
// moneda por movimiento. Con dos patas, cada saldo (pesos y dólares) se mueve
// con la regla de siempre y nada aprende un caso nuevo.
//   · sale  → `transferencia_enviada` desde la cuenta, en la moneda que sale.
//             Lleva `moneda_destino` / `monto_destino` / `tipo_cambio`: es la
//             que dice "esto fue un cambio" (cotización propia, rendimiento en
//             dólares, 🔎 seguir la plata). Sin cuenta de destino, así que
//             nada lo suma como entrada en otra cuenta.
//   · entra → `transferencia_recibida` a la cuenta, en la moneda que entra.
// Las dos son `interna`: no son ingreso ni gasto del hogar. Borrar una borra
// la otra (comprobantesService) y copiar copia las dos (copiarMovimiento).
import { monedasDe } from './bimonetaria'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

export const nuevoCambioId = () => `cb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

/** ¿Es una pata de un cambio dentro de una cuenta? */
export const esCambioEnCuenta = (c) => !!c?.cambio_id

/** ¿Se puede cambiar de `sale` a `entra` sin salir de esta cuenta? */
export function puedeCambiarEnLaCuenta(cuenta, sale, entra) {
  if (!cuenta || cuenta.tipo === 'tarjeta_credito' || !sale || !entra || sale === entra) return false
  const m = monedasDe(cuenta)
  return m.includes(sale) && m.includes(entra)
}

/** Pesos por unidad de la otra moneda (null si no hay pesos de un lado). */
export function tipoDeCambio(sale, entra) {
  if (!(num(sale?.monto) > 0) || !(num(entra?.monto) > 0)) return null
  if (sale.moneda === 'ARS') return Math.round((num(sale.monto) / num(entra.monto)) * 10000) / 10000
  if (entra.moneda === 'ARS') return Math.round((num(entra.monto) / num(sale.monto)) * 10000) / 10000
  return null
}

/**
 * Las dos patas listas para guardar.
 * @param o.cuenta   la cuenta (con las dos monedas)
 * @param o.sale     { moneda, monto }
 * @param o.entra    { moneda, monto }
 * @param o.emisor   el dueño de la cuenta (nombre)
 * @param o.venta    true si es una venta (sale la moneda extranjera)
 */
export function patasDeCambioEnCuenta({ cuenta, sale, entra, fecha, hora = '', concepto = '', emisor = '',
                                        precioDolar = null, venta = false, contraparte = null,
                                        cambioId = nuevoCambioId() } = {}) {
  const tc = tipoDeCambio(sale, entra)
  const extranjera = sale.moneda === 'ARS' ? entra.moneda : sale.moneda
  const texto = concepto || (venta
    ? `Venta de ${r2(sale.monto)} ${sale.moneda} en la cuenta${contraparte ? ` a ${contraparte}` : ''}${tc ? ` a $${tc.toFixed(2)}` : ''}`
    : `Compra de ${r2(entra.monto)} ${entra.moneda} en la cuenta${tc ? ` a $${tc.toFixed(2)}/${extranjera}` : ''}`)
  const comun = {
    fecha, hora, concepto: texto, categoria: 'transferencia', plataforma: 'Cambio en la cuenta',
    interna: true, cambio_id: cambioId, emisor, receptor: emisor,
    ...(num(precioDolar) > 0 ? { precio_dolar: num(precioDolar) } : {}),
    ...(venta ? { venta_dolares: true } : {}),
    ...(contraparte ? { contraparte } : {}),
  }
  return [
    {
      ...comun, tipo: 'transferencia_enviada', cambio_rol: 'sale', cambio_parte: 1,
      monto: r2(sale.monto), moneda: sale.moneda,
      moneda_destino: entra.moneda, monto_destino: r2(entra.monto), tipo_cambio: tc,
      cuenta_origen_id: cuenta.id, cuenta_destino_id: null, banco_origen: cuenta.banco || '',
    },
    {
      ...comun, tipo: 'transferencia_recibida', cambio_rol: 'entra', cambio_parte: 2,
      monto: r2(entra.monto), moneda: entra.moneda,
      // lo que salió, para mostrarlo en esta pata (no se suma en ningún lado)
      moneda_origen: sale.moneda, monto_origen: r2(sale.monto),
      cuenta_origen_id: null, cuenta_destino_id: cuenta.id, banco_destino: cuenta.banco || '',
    },
  ]
}

/**
 * El cambio entero desde cualquiera de sus patas (para la ficha).
 * @returns { sale, entra, tipoCambio, completo } o null si no es un cambio
 */
export function armarCambio(comp, enMemoria = []) {
  if (!esCambioEnCuenta(comp)) return null
  const patas = [comp, ...(enMemoria || []).filter(c => c?.cambio_id === comp.cambio_id && c.id !== comp.id)]
  const sale = patas.find(p => p.cambio_rol === 'sale') || null
  const entra = patas.find(p => p.cambio_rol === 'entra') || null
  return {
    sale, entra, completo: !!(sale && entra),
    tipoCambio: num(sale?.tipo_cambio) > 0 ? num(sale.tipo_cambio)
      : tipoDeCambio(sale && { moneda: sale.moneda, monto: sale.monto }, entra && { moneda: entra.moneda, monto: entra.monto }),
  }
}
