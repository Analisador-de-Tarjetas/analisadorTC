// src/utils/nombreMovimiento.js
//
// v2.832.0: CON QUIÉN FUE UN MOVIMIENTO, UNA SOLA REGLA.
//
// Estaba escrita en siete utils con cuatro criterios (revisión del 2026-10-06),
// y como de ahí sale la clave del comercio, la misma compra caía en un comercio
// para la recurrencia y en otro para la memoria de finalidad. El caso que lo
// hacía peligroso: en un GASTO sin receptor, `emisor` es quien paga —o sea,
// uno mismo— y la memoria agrupaba todo bajo el nombre del dueño de la cuenta.
//
//   entra plata (transferencia recibida) → quien la manda
//   sale plata (todo lo demás)            → a quién se le paga
//
// `nombre_real` (lo que corregiste a mano) manda siempre; `comercio` es el
// campo de una LECTURA (foto, texto compartido) antes de guardarse.
export function nombreDeContraparte(c) {
  if (!c) return ''
  const n = c.tipo === 'transferencia_recibida'
    ? (c.nombre_real || c.emisor || c.comercio)
    : (c.nombre_real || c.receptor || c.comercio)
  return String(n || '').trim()
}

/** Para MOSTRAR: el nombre, o lo que se pueda decir de él. */
export const nombreParaMostrar = (c, respaldo = 'Movimiento') =>
  nombreDeContraparte(c) || String(c?.concepto || '').trim() || respaldo
