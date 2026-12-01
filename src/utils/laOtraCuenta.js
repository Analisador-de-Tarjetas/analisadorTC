// src/utils/laOtraCuenta.js
//
// ─── v2.660.0: DE QUÉ CUENTA A QUÉ CUENTA ───
//
// "Estaría bueno que se sepa a qué cuenta se mandó plata, y también cuando
// recibamos plata internamente que esté bien detallado. Si puede ser con el
// color que tiene cada tarjeta estaría de 10."
//
// ⚠️ ADENTRO DE UNA CUENTA, EL NOMBRE DE LA PERSONA NO DICE NADA.
//
// El renglón mostraba `otraParteDe`, que en una transferencia interna devuelve
// el nombre del titular: parado en ASTROPAY se leían tres renglones seguidos
// que decían "Ana Pérez · Transferencia enviada". Las tres son tuyas, sí
// — pero la pregunta de esa pantalla no es de QUIÉN es, es A DÓNDE FUE. Y esa
// no se contestaba en ningún lado: había que abrir el movimiento.
//
// En un movimiento interno las dos puntas son cuentas del hogar, así que
// SIEMPRE hay una respuesta mejor que el nombre: la otra cuenta.
//
// ⚠️ Esto no sabe dibujar. Devuelve la CUENTA y el sentido; el color, el ícono
// y el rótulo los arma la pantalla con lo que ya tiene (`iconoDeCuenta`,
// `cuenta.color`). Así la lista de una cuenta, la de Movimientos y cualquier
// pantalla nueva muestran lo mismo sin repetir la decisión.
const id = (v) => String(v || '').trim()

/**
 * ¿Este movimiento mueve plata entre DOS cuentas conocidas?
 *
 * ⚠️ No alcanza con `interna: true`. Un ajuste de saldo o un rendimiento
 * también van marcados internos y tienen UNA sola punta: ahí no hay "otra
 * cuenta" que mostrar, y decir que la hay sería inventarla.
 */
export const tieneDosPuntas = (c) =>
  !!id(c?.cuenta_origen_id) && !!id(c?.cuenta_destino_id)
  && id(c.cuenta_origen_id) !== id(c.cuenta_destino_id)

/**
 * La cuenta del OTRO lado, mirando desde `cuentaId`.
 *
 * @returns { cuenta, sentido, otraId } | null
 *          sentido: 'sale' (se fue para allá) | 'entra' (vino de allá)
 *
 * ⚠️ Devuelve `otraId` aunque la cuenta no esté en la lista: una cuenta borrada
 * o todavía no cargada no puede hacer que el renglón mienta diciendo que no hay
 * otra punta. La pantalla decide qué mostrar cuando `cuenta` viene en null.
 */
export function laOtraCuenta(comp, cuentaId, cuentas = []) {
  if (!tieneDosPuntas(comp)) return null
  const yo = id(cuentaId)
  if (!yo) return null

  const origen = id(comp.cuenta_origen_id)
  const destino = id(comp.cuenta_destino_id)
  // Parado en una punta, la otra es la que importa. Si no soy ninguna de las
  // dos, este movimiento no es de esta cuenta y no hay nada que contestar.
  const otraId = yo === origen ? destino : yo === destino ? origen : null
  if (!otraId) return null

  const lista = Array.isArray(cuentas) ? cuentas : []
  return {
    otraId,
    cuenta: lista.find(c => id(c?.id) === otraId) || null,
    sentido: yo === origen ? 'sale' : 'entra',
  }
}

/**
 * El rótulo del renglón: la flecha y el nombre de la otra cuenta.
 *
 * ⚠️ La flecha va PEGADA al nombre y no en un chip aparte: "→ Brubank" se lee
 * de un saque, y un sello más al lado de los que ya hay compite con el importe.
 *
 * @param nombreSiNoEsta  qué decir cuando la otra cuenta no está en la lista
 */
export function rotuloDeLaOtra(otra, nombreDeCuenta = (c) => c?.nombre || '') {
  if (!otra) return null
  const flecha = otra.sentido === 'sale' ? '→' : '←'
  const nombre = otra.cuenta ? nombreDeCuenta(otra.cuenta) : 'otra cuenta'
  return `${flecha} ${nombre}`
}

/**
 * v2.662.0: el color de una cuenta, SOLO si es un hex de verdad.
 *
 * Va directo a un `style`, así que se valida: un valor raro guardado a mano no
 * puede meter cualquier cosa en el CSS de la fila. Sin color válido, null — y
 * la fila se queda con su tinte de interna, que alcanza para leerla.
 */
export function colorDeCuenta(cuenta) {
  const c = String(cuenta?.color || '').trim()
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : null
}

/**
 * v2.663.0: un hex de cuenta con transparencia, para teñir la fila entera.
 * Acepta la forma corta (#f90) porque `colorDeCuenta` la deja pasar.
 * Con un color inválido devuelve null: la fila vuelve a su fondo de siempre.
 */
export function conAlfa(hex, alfa = 1) {
  const c = colorDeCuenta({ color: hex })
  if (!c) return null
  let h = c.slice(1)
  if (h.length === 3) h = h.split('').map(x => x + x).join('')
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${alfa})`
}
