// src/utils/porMedio.js
//
// v2.671.0: POR DÓNDE SALIÓ LA PLATA — QR, transferencia, débito, efectivo,
// pago de resúmenes.
//
// "La barrita de QR, transferencia… ¿la podríamos agregar dentro de cada
// cuenta, para que calcule en base a los movimientos de cada una?"
//
// ⚠️ La barra vivía en Movimientos con la cuenta escrita ahí adentro. Para que
// la de una cuenta y la de Movimientos no den dos números distintos por el
// mismo criterio, la pregunta "¿por qué medio salió esto?" se contesta ACÁ y
// las dos pantallas la piden.
import { ICONOS } from '../data/iconosUI'
import { esPagoResumen, ajusteEsCorreccion } from './flujo'
import { medioDePago } from './tiposComprobante' // v2.777.0

export const MEDIOS_EGRESO = [
  { tipo: 'transferencia_enviada', label: `${ICONOS.egreso} Transferencias` },
  { tipo: 'pago_qr',       label: `${ICONOS.qr} QR` },
  { tipo: 'pago_debito',   label: `${ICONOS.tarjeta} Débito` },
  { tipo: 'pago_efectivo', label: `${ICONOS.efectivo} Efectivo` },
  { tipo: 'pago_resumen',  label: `${ICONOS.cuenta} Pago de resúmenes` },
  { tipo: 'otro',          label: `${ICONOS.editar} Otros (personalizados)` },
]

const TIPOS_DIRECTOS = ['transferencia_enviada', 'pago_qr', 'pago_debito', 'pago_efectivo']

/**
 * El medio de un egreso, o null si no es un egreso que cuente acá.
 *
 * ⚠️ Pagar el resumen de la tarjeta ES plata que sale de tus cuentas aunque el
 * movimiento sea interno (cuenta → tarjeta): va como medio propio. Cualquier
 * otra interna (a otra cuenta tuya) no cuenta: no salió del hogar.
 */
export function medioDeEgreso(c) {
  if (!c) return null
  if (esPagoResumen(c)) return 'pago_resumen'
  if (c.interna) return null
  if (TIPOS_DIRECTOS.includes(c.tipo)) return c.tipo
  if (c.tipo === 'otro' && !c.rendimiento && !c.es_ingreso && !ajusteEsCorreccion(c)) return 'otro'
  return null
}

/**
 * Cuánto salió por cada medio.
 *
 * @param montoDe  qué importe sumar. Por defecto `c.monto`; el resumen de una
 *                 persona pasa el impacto que ya anotó (v2.672.0), que es lo que
 *                 salió de SUS cuentas.
 */
export function egresosPorMedio(comprobantes = [], montoDe = (c) => Number(c.monto) || 0) {
  const out = {}
  for (const c of Array.isArray(comprobantes) ? comprobantes : []) {
    const m = medioDeEgreso(c)
    if (!m) continue
    out[m] = (out[m] || 0) + (Number(montoDe(c)) || 0)
  }
  return out
}

/**
 * Los tiles de la barra: los medios con plata, el más grande primero.
 * "Otros" queda afuera: tiene su propio desglose por nombre y en un tile
 * chico "Otros (personalizados)" no le dice nada a nadie.
 */
export function tilesPorMedio(porMedio = {}) {
  return MEDIOS_EGRESO
    .filter(m => m.tipo !== 'otro' && (porMedio[m.tipo] || 0) > 0)
    .map(m => ({ ...m, monto: porMedio[m.tipo] }))
    .sort((a, b) => b.monto - a.monto)
}

/**
 * v2.777.0: LOS TILES POR MEDIO, para una lista de gastos cualquiera (el
 * detalle de una finalidad). Usa `medioDePago`, el mismo que dice cada renglón
 * de esa lista ("Tarjeta de crédito", "QR con crédito"…), así el tile y el
 * renglón no pueden decir dos medios distintos. Incluye la tarjeta, que en
 * `medioDeEgreso` no está (ahí se mira lo que sale de las cuentas).
 * @returns [{ id, label, icono, monto, cant }] de mayor a menor
 */
export function tilesPorMedioDePago(movs = [], montoDe = (c) => Number(c.monto) || 0) {
  const acc = new Map()
  for (const c of Array.isArray(movs) ? movs : []) {
    const m = medioDePago(c)
    const t = acc.get(m.id) || { id: m.id, label: m.label, icono: m.icono, monto: 0, cant: 0 }
    t.monto = Math.round((t.monto + (Number(montoDe(c)) || 0)) * 100) / 100
    t.cant += 1
    acc.set(m.id, t)
  }
  return [...acc.values()].sort((a, b) => b.monto - a.monto)
}
