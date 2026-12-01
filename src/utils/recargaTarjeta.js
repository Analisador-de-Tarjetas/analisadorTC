// src/utils/recargaTarjeta.js
// v2.282.0: los servicios que dejan recargar plata con la tarjeta de crédito.
//
// Todos hacen lo mismo de fondo —te cobran en la tarjeta y te dan la plata
// ahora— pero cambian dos cosas que importan:
//
//   · el porcentaje que cobran (AstroPay ~4,5%, Mercado Pago 6,99%)
//   · a dónde va la plata: AstroPay te la deja en la misma billetera, y
//     Mercado Pago SIEMPRE la manda como transferencia a una cuenta.
//
// Por eso el modal necesita saber de qué servicio se trata: para arrancar con
// el porcentaje que corresponde y, si el servicio transfiere, pedir la cuenta
// destino en vez de dar por hecho que la plata queda donde estabas parado.

const PCT_POR_DEFECTO = 4.5

export const SERVICIOS_RECARGA = [
  {
    id: 'astropay', nombre: 'AstroPay', icono: '🚀', pct: 4.5,
    transfiere: false,
    patron: /astro\s*-?\s*pay/i,
    nota: 'La plata queda en la misma billetera',
  },
  {
    id: 'mercadopago', nombre: 'Mercado Pago', icono: '💙', pct: 6.99,
    transfiere: true,
    patron: /mercado\s*-?\s*pago|merpago|^\s*mp\s*$/i,
    nota: 'Mercado Pago la manda sí o sí como transferencia a una cuenta',
  },
]

/** ¿Con qué servicio estoy recargando? Se deduce del nombre/banco de la cuenta. */
export function servicioDeRecarga(cuenta) {
  const texto = `${cuenta?.nombre || ''} ${cuenta?.banco || ''}`
  return SERVICIOS_RECARGA.find(s => s.patron.test(texto)) || null
}

/** El % con el que conviene arrancar el modal. */
export const pctSugerido = (cuenta) => servicioDeRecarga(cuenta)?.pct ?? PCT_POR_DEFECTO

/**
 * ¿La plata queda en esta cuenta o se transfiere a otra?
 * Mercado Pago arranca en 'transferencia'; el resto, en 'misma'.
 */
export const modoSugerido = (cuenta) => servicioDeRecarga(cuenta)?.transfiere ? 'transferencia' : 'misma'

const r2 = (x) => Math.round(x * 100) / 100

/**
 * Las tres cifras de una recarga.
 * A la cuenta entra el NETO; a la tarjeta va neto + interés, en 1 pago.
 */
export function calcularRecarga(monto, pct) {
  const neto = Number(monto) || 0
  const p = Number(pct) || 0
  const interes = r2(neto * (p / 100))
  return { neto, pct: p, interes, total: r2(neto + interes) }
}

/**
 * Las cuentas que pueden recibir la plata de una recarga: cualquiera que no
 * sea una tarjeta de crédito (no se recarga una tarjeta con otra) y, si se
 * transfiere, tampoco la de origen —eso es "queda acá"—.
 */
export function cuentasDestino(cuentas = [], origenId = null) {
  return (Array.isArray(cuentas) ? cuentas : []).filter(c =>
    c && c.tipo !== 'tarjeta_credito' && c.id !== origenId)
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.533.0: LA RECARGA ENTERA, DESDE CUALQUIERA DE SUS PATAS.
//
// Una recarga son DOS o TRES movimientos atados por `recarga_id`:
//
//   💳 cargo_tarjeta   la compra en 1 pago (neto + interés) → próximo resumen
//   ✅ ingreso_cuenta  el neto que entra a la billetera
//   🔀 traspaso        (solo si el servicio transfiere) la salida hacia otra cuenta
//
// El vínculo existía desde la v2.53.2 y se usaba para borrar las dos juntas,
// pero NO se mostraba: abrías el ingreso y no había forma de saber que había un
// cargo esperando en un resumen, ni cuánto interés te habían cobrado. El resumen
// que arma el modal al cargar —"entra $50.400, interés $2.268, a la tarjeta van
// $52.668"— se veía una sola vez y se perdía.
//
// ⚠️ El interés sale de los MONTOS guardados (total − neto), no de recalcular
// el porcentaje. Si alguien editó una pata, lo que vale es lo que quedó
// escrito: un número recalculado taparía justamente el caso que hay que ver.

/** El rol de una pata. Las recargas viejas no lo tienen: se deduce del tipo. */
export function rolDeLaPata(c) {
  if (!c?.recarga_id) return null
  if (c.recarga_rol) return c.recarga_rol
  if (c.tipo === 'pago_tarjeta') return 'cargo_tarjeta'
  if (c.tipo === 'transferencia_recibida') return 'ingreso_cuenta'
  if (c.tipo === 'transferencia_enviada') return 'traspaso'
  return null
}

/**
 * @param comp          cualquiera de las patas
 * @param comprobantes  todos, para encontrar a las hermanas
 * @returns null si no es una recarga
 */
export function armarRecarga(comp, comprobantes = []) {
  const id = comp?.recarga_id
  if (!id) return null

  const patas = (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => c?.recarga_id === id)
  // La pata que estoy mirando puede no estar en la lista (recién borrada, o el
  // Directorio todavía cargando): se agrega para no quedarnos sin nada.
  if (!patas.some(c => c.id === comp.id)) patas.push(comp)

  const de = (rol) => patas.find(c => rolDeLaPata(c) === rol) || null
  const cargo    = de('cargo_tarjeta')
  const ingreso  = de('ingreso_cuenta')
  const traspaso = de('traspaso')

  const neto  = Number(ingreso?.monto) || 0
  const total = Number(cargo?.monto) || 0
  // Solo con las dos patas se puede hablar del interés. Con una sola, cualquier
  // resta es un número inventado.
  const completa = !!(cargo && ingreso)
  const interes = completa ? r2(total - neto) : 0
  const pct = Number(comp.recarga_pct ?? cargo?.recarga_pct ?? ingreso?.recarga_pct) || 0

  return {
    id, patas, cargo, ingreso, traspaso, completa,
    neto, total, interes, pct,
    // Por dónde entró (AstroPay, Mercado Pago…), aunque la plata haya seguido viaje
    via: comp.recarga_via || cargo?.recarga_via || ingreso?.recarga_via || '',
    viaId: comp.recarga_via_id || cargo?.recarga_via_id || ingreso?.recarga_via_id || '',
    rolDeEste: rolDeLaPata(comp),
    // Falta alguna pata: pasa si se borró una a mano. Vale decirlo en vez de
    // dibujar una operación que no cierra.
    incompleta: !completa,
  }
}
