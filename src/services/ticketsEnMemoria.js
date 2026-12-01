// src/services/ticketsEnMemoria.js
//
// v2.869.0: 🧾 los movimientos que la app YA tiene en memoria (los de la
// escucha del Directorio), para que `actualizarComprobante` sepa si lo que
// edita es una parte de un ticket y lleve lo del pago a las otras partes —
// sin leer nada de Firestore: la escucha ya los trajo.
//
// ⚠️ Es estado de módulo a propósito: hay ~50 lugares que editan un
// movimiento (lista, ficha, editor, tarjeta, conciliador…) y todos pasan por
// el service. Repetir la propagación en cada uno es olvidarla en alguno.
let lista = []

/** Lo llama el Directorio cada vez que la escucha trae los movimientos. */
export function recordarComprobantes(comprobantes) {
  lista = Array.isArray(comprobantes) ? comprobantes : []
}

export const comprobanteEnMemoria = (id) => lista.find(c => c?.id === id) || null

/** Las otras partes del mismo ticket (vacío si no es un ticket). */
export const otrasPartesDe = (comp) => comp?.division_id
  ? lista.filter(c => c?.division_id === comp.division_id && c.id !== comp.id)
  : []

/** v2.888.0: todos los movimientos en memoria (para copiar un ticket entero). */
export const movimientosEnMemoria = () => lista

/** v2.930.0: 💱 la otra pata de un cambio adentro de una cuenta (`cambio_id`). */
export const otrasPatasDeCambio = (comp) => comp?.cambio_id
  ? lista.filter(c => c?.cambio_id === comp.cambio_id && c.id !== comp.id)
  : []

/** v2.994.0: 🧾 los impuestos que el banco cobró aparte de un pago (`impuesto_de_pago_id`). */
export const impuestosDelPago = (comp) => comp?.id
  ? lista.filter(c => c?.impuesto_de_pago_id === comp.id)
  : []
