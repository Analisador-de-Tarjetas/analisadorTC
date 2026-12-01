// src/utils/reintegro.js
// v2.272.0: las promos no vienen con el monto del reintegro, vienen con la
// regla: "25% de reintegro, tope $30.000". Sacar la cuenta a mano es un
// laburo y además se presta a error —hay que acordarse del tope, que solo
// aparece cuando la compra fue grande—.
//
// Con la regla cargada, el monto sale solo:
//
//   compra $89.999 · 25% · tope $30.000  →  $22.499,75   (el tope no llegó)
//   compra $200.000 · 25% · tope $30.000 →  $30.000      (el tope mandó)
//
// El tope es POR COMPRA. Los topes mensuales (que se van consumiendo entre
// varias compras) no se modelan acá: eso es otra cosa y necesitaría saber
// cuánto llevás usado del mes.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Los porcentajes que ponen las promos, para no tipearlos. */
export const PORCENTAJES_REINTEGRO = [10, 15, 20, 25, 30, 35, 40, 50]

/**
 * El reintegro que te corresponde por una compra.
 *
 * @param montoCompra  lo que gastaste
 * @param pct          el porcentaje de la promo
 * @param tope         el máximo que devuelven por compra (0 o vacío = sin tope)
 * @returns { monto, bruto, tope, pct, aplicoTope, valido }
 *          `bruto` es lo que daría sin tope: sirve para explicar la diferencia.
 */
export function calcularReintegro(montoCompra, pct, tope) {
  const compra = num(montoCompra)
  const p      = num(pct)
  const t      = num(tope)

  if (compra <= 0 || p <= 0) {
    return { monto: 0, bruto: 0, tope: t, pct: p, aplicoTope: false, valido: false }
  }
  const bruto = r2(compra * p / 100)
  const monto = t > 0 ? Math.min(bruto, t) : bruto
  return {
    monto: r2(monto),
    bruto,
    tope: t,
    pct: p,
    // El tope solo "aplica" si de verdad recortó algo
    aplicoTope: t > 0 && bruto > t,
    valido: true,
  }
}

/**
 * La regla en una línea, para mostrarla sin que haya que interpretarla.
 * `fmt` se inyecta (formatMonto vive en otro lado y depende de la moneda).
 */
export function explicarReintegro(calc, fmt = (v) => String(v)) {
  if (!calc?.valido) return ''
  if (calc.aplicoTope) {
    return `${calc.pct}% serían ${fmt(calc.bruto)}, pero el tope de ${fmt(calc.tope)} lo deja en ${fmt(calc.monto)}`
  }
  if (calc.tope > 0) {
    return `${calc.pct}% = ${fmt(calc.monto)} · no llegaste al tope de ${fmt(calc.tope)}`
  }
  return `${calc.pct}% = ${fmt(calc.monto)}`
}

/**
 * ⚠️ v2.618.0: LO QUE TE COSTÓ DE VERDAD.
 *
 * "Yo cargo 30, me hace un 10% y me resta 3.000."
 *
 * Es la cuenta que uno hace en la cabeza y la que nunca estaba escrita. Ojo
 * con lo que NO significa: de la cuenta salieron los $30.000 igual. El
 * reintegro es plata que vuelve —a otra cuenta, después—, no un precio más
 * bajo, y por eso el gasto se registra por el total y el reintegro aparte.
 * Netearlos en un solo movimiento dejaría el saldo mal y escondería el crédito.
 */
export const costoNeto = (monto, reintegro) => r2(num(monto) - num(reintegro))

/**
 * ⚠️ v2.618.0: EL MOVIMIENTO DEL REINTEGRO, UNA SOLA VEZ.
 *
 * Esta forma estaba escrita dos veces —`FormManual` y el modal de gasto de
 * Tarjeta—, campo por campo, y al sumar el tercer lugar (el modal de pago de un
 * servicio, que es por donde entra la nafta) iban a ser tres copias de la misma
 * regla contable. La clase, la categoría y el `interna` del caso "en el
 * resumen" son decisiones que no pueden estar tres veces.
 *
 * El reintegro es plata que VUELVE: `transferencia_recibida` de clase
 * `reintegro`. Suma al saldo y al mes, pero queda separada del ingreso genuino
 * (sueldo, honorarios) en el desglose de Recibidos.
 *
 * @param origen        cómo se llama de dónde vino ("Naranja X", "YPF")
 * @param cuentaDestinoId  a qué cuenta entra la plata
 * @param enResumen     true = te lo descuentan del resumen de la tarjeta
 * @param resumenMes    'YYYY-MM' del resumen donde cae (solo con enResumen)
 * @param resumenLabel  cómo se escribe ese mes, si se sabe
 * @param origenId      el id del gasto que lo generó
 */
export function comprobanteDeReintegro({
  monto, moneda = 'ARS', fecha, hora,
  origen = '', receptor = '',
  cuentaDestinoId = null,
  enResumen = false, resumenMes = '', resumenLabel = '',
  pct = 0, tope = 0,
  plataforma = undefined,
  origenId = null,
} = {}) {
  const porCompra = receptor ? ` por compra en ${receptor}` : ''
  return {
    tipo:          'transferencia_recibida',
    clase_ingreso: 'reintegro',
    ...(plataforma !== undefined ? { plataforma } : {}),
    monto:         num(monto),
    moneda,
    fecha,
    hora,
    emisor:        `Reintegro ${origen || 'promoción'}`,
    receptor,
    categoria:     'reintegros',
    // v2.272.0: queda registrada la regla con la que se calculó el monto, así
    // después se puede ver POR QUÉ el número es ese.
    ...(num(pct) > 0
      ? { reintegro_pct: num(pct), ...(num(tope) > 0 ? { reintegro_tope: num(tope) } : {}) }
      : {}),
    // v2.268.0: o entra a una cuenta, o se lo descuentan de la propia tarjeta y
    // el resumen de ese mes viene más barato.
    cuenta_destino_id: cuentaDestinoId,
    ...(enResumen ? { credito_resumen: true, resumen_mes: resumenMes } : {}),
    concepto: enResumen
      ? `Reintegro de ${origen || 'la tarjeta'} acreditado en el resumen${resumenLabel ? ` de ${resumenLabel}` : ''}${porCompra}`
      : `Reintegro de ${origen || 'la promoción'}${porCompra}`,
    // ⚠️ El que va a una CUENTA es plata que entró → ingreso del mes. El que va
    // al RESUMEN no: el gasto de tarjeta se cuenta cuando pagás el resumen, y
    // ese resumen ya viene más chico. Contarlo además como ingreso sería
    // quedarse con el descuento dos veces.
    interna:           enResumen,
    reintegro_tarjeta: true,  // marca para no aplicarle retención de IIBB
    ...(origenId ? { comprobante_origen_id: origenId } : {}),
  }
}

/**
 * v2.943.0: los reintegros de un movimiento. Desde la compra, los que la
 * nombran (`comprobante_origen_id`); desde el reintegro, él mismo.
 */
export function reintegrosDe(c, comprobantes = []) {
  if (!c) return []
  if (c.reintegro_tarjeta) return [c]
  return (comprobantes || []).filter(x => x?.reintegro_tarjeta && x.comprobante_origen_id === c.id)
}

const CONCEPTO_AUTOMATICO = /^Reintegro de /

/**
 * v2.943.0: MOVER un reintegro ya cargado entre "entró a una cuenta" y "me lo
 * descontaron del resumen de la tarjeta". Son las dos formas de
 * `comprobanteDeReintegro`, y el cambio deja el movimiento IGUAL que si se
 * hubiera cargado así de entrada:
 *
 *   a una cuenta   cuenta_destino_id = la cuenta · ingreso del mes (interna: false)
 *   al resumen     cuenta_destino_id = la tarjeta · credito_resumen + resumen_mes
 *                  · interna: true (el resumen ya viene más chico: contarlo
 *                  además como ingreso sería quedarse con el descuento dos veces)
 *
 * No toca el importe, la fecha ni la compra. El concepto se reescribe solo si
 * es el que puso la app ("Reintegro de …"); uno escrito a mano se respeta.
 * @returns los campos a escribir, o null si falta el destino
 */
export function cambiosAlMoverReintegro(r, { aResumen, tarjeta = null, cuentaId = null,
                                            resumenMes = '', resumenLabel = '', origen = '', receptor = '' } = {}) {
  if (!r) return null
  if (aResumen && !tarjeta?.id) return null
  if (!aResumen && !cuentaId) return null
  const porCompra = receptor ? ` por compra en ${receptor}` : ''
  const quien = origen || tarjeta?.nombre || ''
  const concepto = CONCEPTO_AUTOMATICO.test(String(r.concepto || '')) || !r.concepto
    ? (aResumen
      ? `Reintegro de ${quien || 'la tarjeta'} acreditado en el resumen${resumenLabel ? ` de ${resumenLabel}` : ''}${porCompra}`
      : `Reintegro de ${quien || 'la promoción'}${porCompra}`)
    : r.concepto
  return aResumen
    ? { cuenta_destino_id: tarjeta.id, credito_resumen: true, resumen_mes: resumenMes || null, interna: true, concepto }
    : { cuenta_destino_id: cuentaId, credito_resumen: false, resumen_mes: null, interna: false, concepto }
}
