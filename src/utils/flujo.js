// src/utils/flujo.js
// v2.95.0: ÚNICA FUENTE DE VERDAD de los predicados contables que antes estaban
// copiados letra por letra en Movimientos, Sobrante, Conciliación, Calendario,
// Dashboard e Informe IA. Cada vista sigue armando SU propia clasificación
// (caja vs consumo, cashflow externo, etc.) — lo que se centraliza acá son los
// "átomos" compartidos, para que un flag nuevo se defina una sola vez.
//
// Todos devuelven booleanos estrictos y son PUROS (no dependen de contexto):
// se pueden testear aislados y reutilizar en cualquier vista.

/** ¿Es una transferencia interna del hogar (cuenta propia → cuenta propia)? */
export const esInterna = (c) => c?.interna === true

/** ¿Es un rendimiento diario acreditado en una cuenta? */
export const esRendimiento = (c) => !!c?.rendimiento
/**
 * ¿Es el pago del resumen de una tarjeta de crédito?
 * Es plata que SALE de tus cuentas aunque el movimiento sea interno
 * (cuenta → tarjeta). Se contempla el flag histórico `pago_tarjeta_credito`
 * además del actual `pago_resumen_tarjeta`.
 */
export const esPagoResumen = (c) => !!(c?.pago_resumen_tarjeta || c?.pago_tarjeta_credito)

/** ¿El movimiento es un ajuste manual de saldo (de cualquier tipo)? */
export const esAjuste = (c) => !!c?.ajuste_saldo

/**
 * Ajuste "real": plata que existía y no estaba registrada. SÍ afecta el
 * resultado del período (cuenta como ingreso/egreso según `es_ingreso`).
 */
export const ajusteEsReal = (c) => !!(c?.ajuste_saldo && c?.ajuste_tipo === 'real')

/**
 * Ajuste de "corrección": arregla un error de carga. Solo mueve el saldo de la
 * cuenta, NO cuenta como ingreso/egreso del mes.
 * (Equivale a la expresión histórica `c.ajuste_saldo && c.ajuste_tipo !== 'real'`.)
 */
export const ajusteEsCorreccion = (c) => !!(c?.ajuste_saldo && c?.ajuste_tipo !== 'real')

/**
 * CONTRIBUCIÓN (con signo) de un comprobante al SOBRANTE del mes, en modo "caja"
 * (plata que entra/sale de tus cuentas). Es la fuente de verdad que comparten el
 * panel de Movimientos (modo Caja) y el informe de Conciliación.
 *
 *   +monto → suma al sobrante (ingreso real de caja)
 *   -monto → resta del sobrante (egreso real de caja)
 *    0     → neutro (transferencia interna, compra con tarjeta, corrección, etc.)
 *
 * OJO: solo tiene sentido para movimientos en la moneda base (pesos). El llamador
 * debe filtrar los USD aparte. La compra con tarjeta (`pago_tarjeta`) da 0: recién
 * impacta la caja cuando se paga el resumen (`esPagoResumen`).
 *
 * El orden de las reglas replica exactamente la lógica histórica y está cubierto
 * por un arnés de equivalencia (ver commit v2.98.0).
 */
export function contribucionSobrante(c) {
  const monto = Number(c?.monto) || 0
  if (!monto) return 0
  // Ingresos
  if (c.tipo === 'transferencia_recibida' && (!c.interna || c.recarga_id)) return monto
  if (esRendimiento(c)) return monto
  if (c.tipo === 'otro' && c.es_ingreso && !c.interna && !ajusteEsCorreccion(c)) return monto
  // Egresos
  if (esPagoResumen(c)) return -monto
  if (!c.interna && ['transferencia_enviada', 'pago_qr', 'pago_debito', 'pago_efectivo'].includes(c.tipo)) return -monto
  if (!c.interna && c.tipo === 'otro' && !esRendimiento(c) && !c.es_ingreso && !ajusteEsCorreccion(c)) return -monto
  return 0
}

/**
 * v2.149.0: FECHA REAL en la que ocurrió el movimiento.
 *
 * Cuando un movimiento se imputa a otro mes (un adelanto que cobrás hoy y
 * contás en el mes que viene, o plata de ese adelanto que gastás hoy), el
 * campo `fecha` pasa a ser el mes de imputación y la fecha verdadera queda
 * guardada aparte. Entonces:
 *   - `fecha`      → define A QUÉ MES pertenece (imputación contable)
 *   - `fechaReal`  → cuándo pasó de verdad: se muestra y ordena por esta
 */
export const fechaReal = (c) => c?.fecha_real || c?.fecha_cobro || c?.fecha || ''

/** ¿El movimiento está imputado a un mes distinto de cuando ocurrió? */
export const estaImputado = (c) => !!(c?.fecha_real || c?.fecha_cobro)

/**
 * v2.195.0: comparador ÚNICO para listar movimientos, del más nuevo al más viejo.
 *
 * Ordena por la fecha REAL + hora. Con `fecha` a secas, los imputados (que la
 * tienen clavada en el 1° del mes destino) se mezclaban mal entre sí: un gasto
 * del 31 a las 11:00 quedaba arriba de uno del 1° a las 00:15, porque solo se
 * comparaba la hora. Movimientos ya lo hacía bien desde la v2.173.0; el resto de
 * las listas seguía ordenando por `fecha`.
 *
 * Uso: `lista.sort(ordenMovimientos)` · para viejo→nuevo: `.sort(ordenMovimientosAsc)`
 */
export const claveOrdenMovimiento = (c) => `${fechaReal(c)} ${c?.hora || '00:00'}`

export const ordenMovimientos = (a, b) => {
  const cmp = claveOrdenMovimiento(b).localeCompare(claveOrdenMovimiento(a))
  if (cmp !== 0) return cmp
  // Desempate: lo último cargado primero, para que dos movimientos de la misma
  // hora no bailen de posición entre renders
  return (b?.creadoEn?.seconds || 0) - (a?.creadoEn?.seconds || 0)
}

const ordenMovimientosAsc = (a, b) => ordenMovimientos(b, a)

/**
 * v2.564.0: ⚠️ PLATA QUE PEDISTE NO ES PLATA QUE GANASTE.
 *
 * `contribucionSobrante` contesta "¿cuánta plata se movió por tus cuentas?" y
 * para eso está bien que una recarga cuente como entrada: la plata llegó, es
 * caja. Pero hay OTRA pregunta —"¿te alcanzó lo que ganás?"— donde tratar eso
 * como ingreso es exactamente al revés:
 *
 *   Sin la recarga:  entra 1.000.000, sale 1.500.000 → te faltaron 500.000
 *   Con la recarga:  entra 1.700.000, sale 1.500.000 → "no te faltó nada"
 *
 * El mes que pedís plata para llegar, el indicador se apaga justo cuando el
 * problema ocurre. Y cuanto más pedís, mejor se ve el mes.
 *
 * Por eso existe esta variante: la misma cuenta, sacando las entradas que son
 * DEUDA disfrazada de ingreso.
 *
 *   · la pata `ingreso_cuenta` de una recarga con tarjeta (`recarga_id`)
 *   · el desembolso de un préstamo (una transferencia recibida con `deuda_id`)
 *
 * ⚠️ Los dos siguen contando como caja en 🧮 Sobrante, que es donde esa
 * pregunta sí es la correcta. Acá no se borra nada: se separa.
 */
export function esIngresoDeFinanciamiento(c) {
  if (c?.tipo !== 'transferencia_recibida') return false
  // La plata que entra de una recarga: te la prestó la tarjeta
  if (c?.recarga_id) return true
  // El desembolso de un préstamo. Ojo: la CUOTA de ese mismo préstamo también
  // lleva `deuda_id` y es un egreso — por eso el filtro es por tipo.
  if (c?.deuda_id) return true
  return false
}

/** `contribucionSobrante` sin la plata que te prestaron. */
export function contribucionSinFinanciamiento(c) {
  if (esIngresoDeFinanciamiento(c)) return 0
  return contribucionSobrante(c)
}
