// src/utils/edicionCambio.js
//
// v2.962.0: 💱 EDITAR UNA COMPRA O VENTA DE MONEDA.
//
// "Cuando vendo euros o dólares y tengo que modificarlo no me aparecen los
// precios de venta para ajustar." El editor mostraba solo el monto de lo que
// salió: los pesos que entraron (`monto_destino`) y el precio quedaban con lo
// viejo, y el destino seguía sumando lo de antes.
//
// Un cambio tiene DOS LADOS: lo que sale y lo que entra, cada uno en su moneda.
//   - Entre dos cuentas es UN movimiento: `monto`/`moneda` sale y
//     `monto_destino`/`moneda_destino` entra (`impactoEnCuenta` le da al
//     destino `monto_destino`). Corregir los dos campos corrige las dos cuentas.
//   - En la misma cuenta son DOS patas (`cambio_id`): la que se edita trae el
//     otro lado (`monto_destino` en la que sale, `monto_origen` en la que
//     entra) y `cambiosParaLaOtraPata` lleva lo nuevo a la otra.
//
// El precio son PESOS por unidad de la otra moneda (el de la pizarra). Se
// guarda en `precio_dolar`; no se guarda ningún número que no salga de los dos
// montos. Sin pesos de ningún lado (dólares → euros) no hay precio.

import { tipoDeCambio, patasDeCambioEnCuenta } from './cambioEnCuenta'

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const r2 = (n) => Math.round(num(n) * 100) / 100
const r4 = (n) => Math.round(num(n) * 10000) / 10000

/**
 * Los dos lados del cambio, o null si el movimiento no es un cambio de moneda.
 * Cada lado: { moneda, campo } (el campo del movimiento que guarda su monto).
 * `pesos`: qué lado está en pesos ('sale' | 'entra' | null).
 */
export function ladosDelCambio(c) {
  if (!c) return null
  const moneda = c.moneda || 'ARS'
  let sale, entra
  if (c.cambio_id && c.cambio_rol === 'entra') {
    if (!c.moneda_origen || c.moneda_origen === moneda) return null
    sale = { moneda: c.moneda_origen, campo: 'monto_origen' }
    entra = { moneda, campo: 'monto' }
  } else {
    if (!c.moneda_destino || c.moneda_destino === moneda) return null
    sale = { moneda, campo: 'monto' }
    entra = { moneda: c.moneda_destino, campo: 'monto_destino' }
  }
  const pesos = sale.moneda === 'ARS' ? 'sale' : entra.moneda === 'ARS' ? 'entra' : null
  const venta = pesos === 'entra'
  return { sale, entra, pesos, venta, extranjera: pesos === 'sale' ? entra.moneda : pesos === 'entra' ? sale.moneda : null }
}

/** Los montos de los dos lados como números. */
export function montosDelCambio(c, lados = ladosDelCambio(c)) {
  if (!lados) return null
  return { sale: num(c[lados.sale.campo]), entra: num(c[lados.entra.campo]) }
}

/** Pesos por unidad de la otra moneda, o null. */
export function precioDelCambio(lados, montos) {
  if (!lados?.pesos || !montos) return null
  const pesos = lados.pesos === 'sale' ? montos.sale : montos.entra
  const otra = lados.pesos === 'sale' ? montos.entra : montos.sale
  return pesos > 0 && otra > 0 ? r4(pesos / otra) : null
}

/**
 * Cambiar un número arrastra al que le corresponde, para que los tres sigan
 * cerrando (pesos = cantidad × precio):
 *   - el PRECIO recalcula los pesos;
 *   - la cantidad en la OTRA moneda recalcula los pesos (con el mismo precio);
 *   - los PESOS recalculan el precio (es lo que dice el banco: manda).
 * Sin pesos de ningún lado, cada monto se cambia solo.
 * @param campo 'sale' | 'entra' | 'precio'
 * @returns { sale, entra, precio } (el precio, null si no hay)
 */
export function recalcularCambio(lados, montos, precioActual, campo, valor) {
  const v = num(valor)
  const out = { sale: num(montos?.sale), entra: num(montos?.entra), precio: precioActual == null ? null : num(precioActual) }
  if (!lados?.pesos) {
    if (campo === 'sale' || campo === 'entra') out[campo] = v
    return out
  }
  const ladoPesos = lados.pesos
  const ladoOtra = ladoPesos === 'sale' ? 'entra' : 'sale'
  if (campo === 'precio') {
    out.precio = v
    if (v > 0 && out[ladoOtra] > 0) out[ladoPesos] = r2(out[ladoOtra] * v)
  } else if (campo === ladoOtra) {
    out[ladoOtra] = v
    if (out.precio > 0 && v > 0) out[ladoPesos] = r2(v * out.precio)
  } else if (campo === ladoPesos) {
    out[ladoPesos] = v
    out.precio = v > 0 && out[ladoOtra] > 0 ? r4(v / out[ladoOtra]) : out.precio
  }
  return out
}

const CONCEPTO_AUTOMATICO = /^(Venta|Compra) de /

/**
 * Lo que se escribe en el movimiento editado: los dos montos, el tipo de
 * cambio (con la misma regla con que se cargó), el precio y el concepto, si
 * era el automático ("Venta de …" / "Compra de …"; uno escrito a mano no se toca).
 */
export function camposDelCambio(c, lados, montos) {
  if (!lados || !montos) return {}
  const sale = r2(montos.sale), entra = r2(montos.entra)
  const precio = precioDelCambio(lados, { sale, entra })
  const out = { [lados.sale.campo]: sale, [lados.entra.campo]: entra }
  if (lados.pesos) out.precio_dolar = precio
  const automatico = CONCEPTO_AUTOMATICO.test(String(c?.concepto || ''))
  if (c?.cambio_id) {
    if (c.cambio_rol !== 'entra') out.tipo_cambio = tipoDeCambio({ moneda: lados.sale.moneda, monto: sale }, { moneda: lados.entra.moneda, monto: entra })
    if (automatico) {
      const [p] = patasDeCambioEnCuenta({ cuenta: { id: '' }, sale: { moneda: lados.sale.moneda, monto: sale },
        entra: { moneda: lados.entra.moneda, monto: entra }, venta: lados.venta, contraparte: c.contraparte || null })
      out.concepto = p.concepto
    }
    return out
  }
  // Entre cuentas, `tipo_cambio` se guardó como lo que salió por unidad de lo que entró
  out.tipo_cambio = sale > 0 && entra > 0 ? sale / entra : null
  if (automatico) {
    out.concepto = lados.venta
      ? `Venta de ${sale} ${lados.sale.moneda}${c.contraparte ? ` a ${c.contraparte}` : ''} a $${num(precio).toFixed(2)} = $${entra.toLocaleString('es-AR')}`
      : `Compra de ${lados.entra.moneda}: ${entra} ${lados.entra.moneda} a ${out.tipo_cambio ? '$' + out.tipo_cambio.toFixed(2) + '/' + lados.entra.moneda : 'cambio s/d'}`
  }
  return out
}

/**
 * Cambio en la misma cuenta: lo que hay que escribir en la OTRA pata para que
 * diga lo mismo (montos, precio y concepto). {} si no cambió nada de eso.
 */
export function cambiosParaLaOtraPata(antes, datos = {}) {
  if (!antes?.cambio_id) return {}
  const despues = { ...antes, ...datos }
  const out = {}
  if (antes.cambio_rol === 'entra') {
    if ('monto' in datos && num(datos.monto) !== num(antes.monto)) out.monto_destino = r2(despues.monto)
    if ('monto_origen' in datos && num(datos.monto_origen) !== num(antes.monto_origen)) out.monto = r2(despues.monto_origen)
  } else {
    if ('monto' in datos && num(datos.monto) !== num(antes.monto)) out.monto_origen = r2(despues.monto)
    if ('monto_destino' in datos && num(datos.monto_destino) !== num(antes.monto_destino)) out.monto = r2(despues.monto_destino)
  }
  if (!Object.keys(out).length) return {}
  // el tipo de cambio vive en la pata que sale
  const sale = antes.cambio_rol === 'entra'
    ? { moneda: despues.moneda_origen, monto: despues.monto_origen }
    : { moneda: despues.moneda, monto: despues.monto }
  const entra = antes.cambio_rol === 'entra'
    ? { moneda: despues.moneda, monto: despues.monto }
    : { moneda: despues.moneda_destino, monto: despues.monto_destino }
  if (antes.cambio_rol === 'entra') out.tipo_cambio = tipoDeCambio(sale, entra)
  if ('precio_dolar' in datos) out.precio_dolar = datos.precio_dolar
  if ('concepto' in datos && datos.concepto !== antes.concepto) out.concepto = datos.concepto
  return out
}
