// src/utils/pagoDividido.js
//
// ─── v2.633.0: UN GASTO PAGADO DESDE DOS CUENTAS ───
//
// "Hice una salida con los chicos. Son 22.000 y le di 18.000 en efectivo y
// 4.000 desde Naranja. ¿Podríamos agregar una opción que active pagar desde dos
// cuentas, que yo ponga el monto total y diga desde esta cuenta tanto y desde
// esta tanto? No siempre va a ser así."
//
// ⚠️ NO ES UN MOVIMIENTO CON DOS CUENTAS: SON DOS MOVIMIENTOS ATADOS.
//
// La tentación es guardar un comprobante con una lista de pagos adentro. Sería
// un error grande: TODO el cálculo de saldos lee `cuenta_origen_id` —uno solo,
// en singular— y `impactoEnCuenta` no sabría de qué cuenta sacar cuánto. El
// saldo de las dos cuentas quedaría mal, que es lo único que esta app no se
// puede permitir.
//
// Se modela como ya se modelan las recargas desde la v2.53.2: varias patas
// atadas por un id (`pago_dividido_id`), cada una con SU cuenta y SU importe.
// Así cada saldo baja lo que le toca sin que nada nuevo tenga que entenderlo.
//
// ⚠️ Y a diferencia de una recarga, acá NINGUNA pata es interna. En una recarga
// las dos patas son la misma plata cambiando de lugar; acá son dos platas
// distintas que salieron de verdad, cada una de su cuenta, para pagar la misma
// cosa. Las dos son gasto. Lo que NO puede pasar es que el gasto se cuente dos
// veces, y no pasa: los importes son PARTES del total, no copias de él.
const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(num(n) * 100) / 100

/** Un id para atar las patas de un mismo pago. */
export const nuevoPagoDivididoId = () =>
  `pd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

/** ¿Este movimiento es una pata de un pago dividido? */
export const esPagoDividido = (c) => !!c?.pago_dividido_id

/**
 * ⚠️ ¿LAS PARTES SUMAN EL TOTAL?
 *
 * Exacto, y no se ajusta solo. Si falta un peso, el gasto quedaría registrado
 * por menos de lo que costó; si sobra, por más. Las dos cosas son plata
 * inventada, y "redondear la última parte" sería la app decidiendo sola cuánto
 * salió de tu cuenta.
 *
 * Se toleran diferencias de menos de un centavo, que son del punto flotante y
 * no de la plata.
 *
 * @param partes [{ cuentaId, monto }]
 * @returns { ok, suma, resto, error }  `resto` = lo que falta (o sobra, en
 *          negativo) para llegar al total.
 */
export function validarPartes(total, partes = []) {
  const t = r2(num(total))
  const lista = Array.isArray(partes) ? partes : []
  const suma = r2(lista.reduce((s, p) => s + num(p?.monto), 0))
  const resto = r2(t - suma)

  if (t <= 0) return { ok: false, suma, resto, error: 'Poné primero el monto total del gasto.' }
  if (lista.length < 2) return { ok: false, suma, resto, error: 'Un pago dividido necesita al menos dos cuentas.' }
  if (lista.some(p => !p?.cuentaId)) return { ok: false, suma, resto, error: 'Elegí la cuenta de cada parte.' }
  if (lista.some(p => !(num(p?.monto) > 0))) return { ok: false, suma, resto, error: 'Cada parte tiene que tener su importe.' }
  // ⚠️ Dos partes desde la MISMA cuenta no son un pago dividido: es un solo
  // pago escrito en dos renglones, y dejarlo pasar duplicaría el movimiento.
  const ids = lista.map(p => p.cuentaId)
  if (new Set(ids).size !== ids.length) {
    return { ok: false, suma, resto, error: 'Las dos partes salen de la misma cuenta: elegí cuentas distintas.' }
  }
  if (Math.abs(resto) >= 0.01) return { ok: false, suma, resto, error: null }

  return { ok: true, suma, resto: 0, error: null }
}

/**
 * Lo que falta para llegar al total, para poder completar la última parte sola.
 * Devuelve 0 —y no un negativo— cuando ya se pasó: proponer "-3.000" en un
 * campo de importe no ayuda a nadie.
 */
export function restoParaCompletar(total, partes = [], salteando = -1) {
  const t = num(total)
  const otras = (Array.isArray(partes) ? partes : [])
    .filter((_, i) => i !== salteando)
    .reduce((s, p) => s + num(p?.monto), 0)
  return r2(Math.max(0, t - otras))
}

/**
 * ⚠️ LA OPERACIÓN ENTERA, DESDE CUALQUIERA DE SUS PATAS.
 *
 * Igual que `armarRecarga`: se abre el detalle de una pata y hay que poder ver
 * el pago completo. Un movimiento de $4.000 suelto, sin decir que es parte de
 * una salida de $22.000, no se entiende ni se puede auditar.
 *
 * @returns { id, patas, total, cuantas, esperadas, completa } o null
 */
export function armarPagoDividido(comp, comprobantes = []) {
  const id = comp?.pago_dividido_id
  if (!id) return null

  const patas = (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => c?.pago_dividido_id === id)
  // La pata que estoy mirando puede no estar en la lista (recién borrada, o el
  // Directorio todavía cargando): se agrega para no quedarnos sin nada.
  if (!patas.some(c => c.id === comp.id)) patas.push(comp)

  const ordenadas = [...patas].sort((a, b) => (num(a.pago_parte) || 0) - (num(b.pago_parte) || 0))
  const esperadas = num(comp.pago_partes) || ordenadas.length

  return {
    id,
    patas: ordenadas,
    total: r2(ordenadas.reduce((s, c) => s + num(c.monto), 0)),
    cuantas: ordenadas.length,
    esperadas,
    // ⚠️ Falta alguna pata: pasa si se borró una a mano. Vale decirlo en vez de
    // mostrar un total que ya no es el de la salida.
    completa: ordenadas.length >= esperadas,
    estaEs: num(comp.pago_parte) || 0,
  }
}
