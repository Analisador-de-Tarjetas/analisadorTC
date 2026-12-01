// src/utils/servicios/cuotasYaPagadas.js
//
// v2.900.0: UNA CUOTA DEL PLAN YA PAGADA QUE SIGUE EN "A PAGAR".
//
// "Me marca que debo el total de la SAT cuando ya pagué parte: lo que se pagó
// fue la cuota 2 del plan de pago de la deuda."
//
// Pagar una cuota y sacar su renglón de la cola son DOS escrituras (v2.607.0).
// Cuando un camino hace la primera sin la segunda —un pago cargado de otra
// forma, un renglón viejo que no guardaba de qué cuota era— el plan dice
// "pagada" y la cola la sigue cobrando: se suma al tile, al faltante y a ☀️ Hoy.
//
// El PLAN es el que sabe si una cuota está pagada (`progresoDeuda`: un pago
// con `deuda_id` + `deuda_cuota`, o marcada a mano). Esto solo cruza la cola
// contra el plan. ⚠️ No escribe nada: las pantallas dejan de contar el
// renglón, y sacarlo de la cola es un botón (con confirmación).
//
// `progresos` = [{ deuda, prog }] con `progresoDeuda` ya corrido (vive en un
// service que trae Firebase y se INYECTA).

const num = (v) => Number(v) || 0
const iguales = (a, b) => Math.abs(num(a) - num(b)) < 0.01

/** Las cuotas (o boletas) de un plan, con la forma común { nro, fecha, monto, pagada, pago }. */
function cuotasDe(prog) {
  if (prog?.esBoleta) {
    return (prog.boletas || []).map((b, i) => ({
      nro: b.nro ?? i + 1, id: b.id, fecha: b.fechaVenc || '', pagada: !!b.pagada, pago: b.pago || null,
      montos: [b.montoOriginal, b.estimado, b.monto].filter(v => num(v) > 0),
    }))
  }
  return (prog?.plan || []).map(c => ({
    nro: c.nro, fecha: c.fecha || '', pagada: !!c.pagada, pago: c.pago || null, montos: [c.monto].filter(v => num(v) > 0),
  }))
}

/**
 * ¿Este renglón de "A pagar" es una cuota de un plan que YA está pagada?
 *   · con `deuda_id` + `cuota_nro` (lo que guarda la cola desde la v2.324.0):
 *     esa cuota de ese plan;
 *   · un renglón viejo de un plan (`origen: 'deuda'`, sin ids): por su firma
 *     —mismo importe y mismo vencimiento— en un plan de ESTE servicio. Una
 *     firma que coincide con más de una cuota no decide nada.
 * @returns { deuda, cuota, pago } | null
 */
export function cuotaYaPagada(pendiente, progresos = [], servicioId = null) {
  if (!pendiente) return null
  if (pendiente.deuda_id && pendiente.cuota_nro) {
    const x = progresos.find(p => p?.deuda?.id === pendiente.deuda_id)
    const cuota = x ? cuotasDe(x.prog).find(c => Number(c.nro) === Number(pendiente.cuota_nro)) : null
    return cuota?.pagada ? { deuda: x.deuda, cuota, pago: cuota.pago } : null
  }
  if (pendiente.origen !== 'deuda' || !pendiente.vence) return null
  const candidatas = progresos
    .filter(p => !servicioId || p?.deuda?.servicioImputar === servicioId)
    .flatMap(p => cuotasDe(p.prog).map(c => ({ deuda: p.deuda, cuota: c })))
    .filter(({ cuota }) => cuota.fecha === pendiente.vence && cuota.montos.some(m => iguales(m, pendiente.monto)))
  if (candidatas.length !== 1 || !candidatas[0].cuota.pagada) return null
  return { ...candidatas[0], pago: candidatas[0].cuota.pago }
}

/**
 * Los renglones de un servicio, partidos en los que se deben y las cuotas que
 * el plan ya da por pagadas.
 * @returns { vigentes: pendiente[], yaPagadas: [{ pendiente, deuda, cuota, pago }] }
 */
export function separarCuotasYaPagadas(servicio, progresos = []) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  const yaPagadas = []
  const vigentes = lista.filter(p => {
    const hit = cuotaYaPagada(p, progresos, servicio?.id)
    if (hit) yaPagadas.push({ pendiente: p, ...hit })
    return !hit
  })
  return { vigentes, yaPagadas }
}

/**
 * Los servicios como los ven las CUENTAS (faltante, tile, ☀️ Hoy): sin las
 * cuotas ya pagadas en la cola, y con ellas aparte en `_cuotasYaPagadas` para
 * poder ofrecer sacarlas. Un servicio sin ninguna vuelve tal cual (mismo
 * objeto). ⚠️ Es para LEER: las escrituras de la cola parten del servicio de
 * verdad (el del contexto), nunca de este.
 */
export function sinCuotasYaPagadas(servicios = [], progresos = []) {
  if (!progresos.length) return servicios
  return (servicios || []).map(s => {
    const { vigentes, yaPagadas } = separarCuotasYaPagadas(s, progresos)
    return yaPagadas.length ? { ...s, pendientes: vigentes, _cuotasYaPagadas: yaPagadas } : s
  })
}
