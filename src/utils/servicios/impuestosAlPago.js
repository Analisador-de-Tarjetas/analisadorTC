// src/utils/servicios/impuestosAlPago.js
//
// v2.994.0: 🧾 LOS IMPUESTOS QUE EL BANCO COBRA APARTE. YouTube Premium sale
// $10.299 y la cuenta muestra TRES débitos: el servicio, "IVA Servicios
// digitales RG 4.240" (21%) y "PERC. RG 5.617 ARCA" (30%). Se guardan como
// movimientos SEPARADOS en la misma cuenta, igual que en el banco: así el
// saldo, el ✓ de cada renglón y el chequeo coinciden línea por línea.
//
// ⚠️ No llevan `servicio_id`: un servicio con tres "pagos" por mes rompería el
// promedio, el estimado y lo "pagado del mes". Se atan al pago con
// `impuesto_de_pago_id` (y el servicio en `impuesto_de_servicio_id`); borrar el
// pago los borra (comprobantesService).
//
// Puro: no escribe nada.

export const IMPUESTOS_AL_PAGO = [
  { id: 'iva_rg4240',  nombre: 'IVA Servicios digitales RG 4.240', corto: 'IVA 21%',          pct: 21, finalidad: 'del_pago' },
  { id: 'perc_rg5617', nombre: 'PERC. RG 5.617 ARCA',               corto: 'Percepción 30%',   pct: 30, finalidad: 'financiero' },
]

const centavos = (n) => Math.round((Number(n) || 0) * 100) / 100

export const impuestoInfo = (id) => IMPUESTOS_AL_PAGO.find(x => x.id === id) || null

/** Los que el servicio tiene anotados (ids desconocidos se ignoran). */
export const impuestosDelServicio = (servicio) =>
  (Array.isArray(servicio?.impuestosAlPago) ? servicio.impuestosAlPago : []).filter(id => impuestoInfo(id))

/**
 * Cada impuesto sobre la base, al centavo, y el total que sale de la cuenta.
 * v3.22.0: `manuales` = { id: monto } con lo que DE VERDAD debitó el banco. Con
 * un servicio en dólares pagado en pesos el banco no los calcula sobre lo que
 * te cobró sino sobre los dólares al cambio oficial (Google One: $4.183,20 de
 * servicio, IVA y percepción sobre $3.996,43): el % no da el número del banco.
 */
export function calcularImpuestos(base, ids = [], manuales = {}) {
  const b = centavos(base)
  const lineas = (ids || []).map(impuestoInfo).filter(Boolean)
    .map(x => {
      const aMano = centavos(manuales?.[x.id])
      return aMano > 0
        ? { ...x, monto: aMano, aMano: true, baseDelBanco: centavos(aMano * 100 / x.pct) }
        : { ...x, monto: centavos(b * x.pct / 100) }
    })
    .filter(x => x.monto > 0)
  const impuestos = centavos(lineas.reduce((s, x) => s + x.monto, 0))
  return { base: b, lineas, impuestos, total: centavos(b + impuestos) }
}

/**
 * Los movimientos de los impuestos, con lo del pago que ya se guardó:
 * misma cuenta, tipo, moneda, fecha, hora, mes imputado y (con tarjeta) 1 cuota.
 */
export function movimientosDeImpuestos(pago, pagoId, servicio, ids = [], manuales = {}) {
  const { lineas } = calcularImpuestos(pago?.monto, ids, manuales)
  const del = (k) => (pago?.[k] !== undefined ? { [k]: pago[k] } : {})
  return lineas.map(x => ({
    tipo:             pago.tipo,
    monto:            x.monto,
    moneda:           pago.moneda || 'ARS',
    fecha:            pago.fecha,
    hora:             pago.hora,
    ...del('fecha_real'), ...del('imputado_a_mes'),
    emisor:           pago.emisor || '',
    receptor:         x.nombre,
    categoria:        'impuestos',
    ...(x.finalidad === 'del_pago'
      ? (pago.finalidad ? { finalidad: pago.finalidad } : {})
      : { finalidad: x.finalidad }),
    cuenta_origen_id: pago.cuenta_origen_id,
    banco_origen:     pago.banco_origen || '',
    ...(pago.tipo === 'pago_tarjeta' ? { cuotas: 1 } : {}),
    ...(pago.debito_automatico ? { debito_automatico: true } : {}),
    concepto:         `${x.nombre} — ${x.pct}% de ${servicio?.nombre || 'el servicio'}${x.aMano ? ' (lo que debitó el banco)' : ''}`,
    impuesto_al_pago:        x.id,
    impuesto_pct:            x.pct,
    impuesto_base:           x.aMano ? x.baseDelBanco : centavos(pago.monto),
    impuesto_de_pago_id:     pagoId,
    impuesto_de_servicio_id: servicio?.id || null,
  }))
}

// v3.21.0: 🧾 BOLETAS QUE QUEDARON "A MEDIAS" POR LOS IMPUESTOS.
// Un pago guardado antes de que los impuestos contaran para saldar (v2.995.0)
// dejó la boleta como pago parcial: lo que "falta" son justo el IVA y la
// percepción que el banco ya debitó con ese pago. Se reconoce porque el resto
// del renglón es el `pendiente_restante` del último pago parcial y los
// impuestos atados a ese pago (`impuesto_de_pago_id`) lo cubren.
const tolerancia = (n) => 0.009 + 0.01 * n

/** Si lo que falta de una boleta ya lo pagaron los impuestos de su pago: { pago, impuestos, cubre }; si no, null. */
export function restoCubiertoPorImpuestos(pendiente, comprobantes = []) {
  const resto = centavos(pendiente?.monto)
  if (!pendiente?.id || resto <= 0) return null
  const pagos = (comprobantes || [])
    .filter(c => c?.pendiente_id === pendiente.id && c.pago_parcial && !c.moneda_original
      && Math.abs(centavos(c.pendiente_restante) - resto) <= 0.01)
    .sort((a, b) => `${b.fecha || ''} ${b.hora || ''}`.localeCompare(`${a.fecha || ''} ${a.hora || ''}`))
  for (const pago of pagos) {
    const impuestos = comprobantes.filter(c => c?.impuesto_de_pago_id === pago.id && c.impuesto_al_pago
      && (c.moneda || 'ARS') === (pago.moneda || 'ARS'))
    const cubre = centavos(impuestos.reduce((s, c) => s + (Number(c.monto) || 0), 0))
    if (impuestos.length && cubre + tolerancia(impuestos.length) >= resto) return { pago, impuestos, cubre }
  }
  return null
}

/** Lo que hay que cambiar en el pago al darlo por completo: deja de ser parcial y el concepto deja de decir "quedan …". */
export const pagoYaNoParcial = (pago) => ({
  pago_parcial: false,
  pendiente_restante: 0,
  concepto: String(pago?.concepto || '').replace(/ — pago parcial \(quedan [^)]*\)/, ''),
})

/** Todas las boletas de todos los servicios en ese caso: [{ servicio, pendiente, pago, impuestos, cubre }]. */
export function boletasCubiertasPorImpuestos(servicios = [], comprobantes = []) {
  const out = []
  for (const s of servicios || []) for (const p of (Array.isArray(s?.pendientes) ? s.pendientes : [])) {
    const r = restoCubiertoPorImpuestos(p, comprobantes)
    if (r) out.push({ servicio: s, pendiente: p, ...r })
  }
  return out
}

/**
 * v3.22.0: 💵 lo que te salió de verdad un servicio en dólares pagado en pesos.
 * @returns { dolares, servicio, impuestos, total, cambioCobrado, cambioReal, recargoPct } o null
 */
export function costoEnPesosDeDolares(dolares, servicioPesos, impuestos = 0) {
  const d = centavos(dolares), sv = centavos(servicioPesos), im = centavos(impuestos)
  if (!(d > 0) || !(sv > 0)) return null
  const total = centavos(sv + im)
  return { dolares: d, servicio: sv, impuestos: im, total,
    cambioCobrado: centavos(sv / d), cambioReal: centavos(total / d),
    recargoPct: Math.round((total / sv - 1) * 1000) / 10 }
}
