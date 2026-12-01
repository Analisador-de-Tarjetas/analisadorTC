// src/utils/encargo.js
//
// ─── v2.643.0 / v2.644.0: LA BOLSA — PLATA QUE ENTRÓ CON DESTINO ───
//
// "Me dieron $80.000 para comprar un destornillador. Lo conseguí al mismo
// precio en seis cuotas, así que me quedo con el efectivo y lo compro con la
// tarjeta. ¿Cómo categorizo esa plata? No es genuino y tampoco es ayuda."
//
// Y después: "mi idea es usar esa plata para cubrir unos gastos que llevan un
// par de meses, o algo puntual que no se va a repetir —pagar la tarjeta de
// invitación de una comunión, por ejemplo—."
//
// ⚠️ NO ES UN INGRESO: ES PLATA QUE YA TIENE DESTINO.
//
// El patrimonio del hogar no sube: hay $80.000 en la mano Y $80.000 de deuda en
// la tarjeta. Neto cero. Misma forma contable que un REINTEGRO, al revés en el
// tiempo: el reintegro vuelve DESPUÉS de pagar, esto llega ANTES.
//
// ⚠️ EL VÍNCULO VA DEL GASTO A LA BOLSA, NO AL REVÉS (v2.644.0).
//
// La v2.643.0 lo puso en el ingreso (`compra_encargada_id`): una plata, una
// compra. Pero el uso real es una BOLSA que se gasta de a poco en varias cosas
// puntuales, y con el puntero en el ingreso eso pedía un segundo mecanismo.
//
// Dado vuelta hay UNO SOLO: cada gasto lleva `sale_de_id` con el id de la
// bolsa. "Atado a una compra" pasa a ser, simplemente, una bolsa con un gasto
// adentro. Y además se puede marcar desde el gasto, que es donde uno está
// parado cuando carga la tarjeta de la comunión.
//
// ⚠️ ACÁ NO SE AVISA NADA NI SE PROHÍBE NADA (decisión del usuario, 2026-09-20).
// Gastar esa plata en otra cosa es una decisión de financiamiento legítima, no
// un error: se registra y se muestra, sin retar.
import { hoyMesKey } from './fechasMes'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(num(n) * 100) / 100

export const CLASE = 'encargo'

/** ¿Este ingreso es una bolsa: plata que te dieron con destino? */
export const esBolsa = (c) => c?.clase_ingreso === CLASE

/** La bolsa de la que sale este gasto, si alguien lo marcó. */
export const saleDe = (g) => g?.sale_de_id || null

const TIPOS_GASTO = ['pago_tarjeta', 'pago_debito', 'pago_qr', 'pago_efectivo', 'transferencia_enviada']

/** ¿Es un gasto que puede salir de una bolsa? */
export const puedeSalirDeBolsa = (c) =>
  !!c && !c.interna && TIPOS_GASTO.includes(c.tipo)

/** Días entre dos fechas YYYY-MM-DD, parseadas como hora LOCAL. */
function diasEntre(a, b) {
  const p = (f) => {
    const [y, m, d] = String(f || '').split('-').map(Number)
    return (y && m && d) ? new Date(y, m - 1, d) : null
  }
  const x = p(a), y = p(b)
  if (!x || !y) return Infinity
  return Math.abs(Math.round((y - x) / 86400000))
}

// Cuánto se puede desviar el monto y la fecha para que un gasto se PROPONGA
// solo. Es una sugerencia, no un filtro: cualquier gasto se puede marcar a
// mano, y los de meses atrás —que son justamente los que esta plata viene a
// cubrir— nunca van a entrar acá.
export const TOLERANCIA_PCT  = 0.05
export const TOLERANCIA_DIAS = 7

/**
 * ⚠️ LOS CANDIDATOS SE PROPONEN, NO SE ADIVINAN.
 *
 * Cuando la plata es para una compra puntual, las dos cosas pasan el mismo día
 * y por el mismo monto: no hace falta buscarla entre doscientos movimientos.
 * Pero dos gastos del mismo importe el mismo día existen, y marcar el
 * equivocado haría que la bolsa muestre un saldo que no es.
 */
export function candidatosDeBolsa(ingreso, comprobantes = []) {
  const monto = num(ingreso?.monto)
  const fecha = ingreso?.fecha
  if (!(monto > 0) || !fecha) return []

  return (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => c.id !== ingreso.id && puedeSalirDeBolsa(c) && !saleDe(c)
      && Math.abs(num(c.monto) - monto) <= monto * TOLERANCIA_PCT
      && diasEntre(fecha, c.fecha) <= TOLERANCIA_DIAS)
    .map(c => ({ comp: c, dif: Math.abs(num(c.monto) - monto), dias: diasEntre(fecha, c.fecha) }))
    .sort((a, b) => (a.dif - b.dif) || (a.dias - b.dias))
    .map(x => x.comp)
}

/** Los gastos marcados como salidos de esta bolsa, del más nuevo al más viejo. */
export function gastosDeLaBolsa(ingreso, comprobantes = []) {
  const id = ingreso?.id
  if (!id) return []
  return (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => saleDe(c) === id
      // Compat v2.643.0: el vínculo vivía en el ingreso y apuntaba a una compra.
      || (ingreso.compra_encargada_id && c?.id === ingreso.compra_encargada_id))
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
}

/**
 * ⚠️ CUÁNTO DE ESA PLATA YA SE USÓ Y CUÁNTO QUEDA.
 *
 * Una compra con tarjeta cuenta ENTERA el día que se hace, por el precio
 * completo — el mismo criterio que `gastoRealPorCategoria` usa en toda la app.
 * Que el banco te la cobre en seis veces no la hace más barata ni deja plata
 * libre en la bolsa: ya te la comprometiste.
 *
 * @returns { recibido, gastos, usado, queda, sobra, vacia }
 */
export function armarBolsa(ingreso, comprobantes = [], mes = hoyMesKey()) {
  if (!esBolsa(ingreso)) return null

  const recibido = r2(num(ingreso?.monto))
  const gastos = gastosDeLaBolsa(ingreso, comprobantes)
  const usado = r2(gastos.reduce((s, g) => s + num(g.monto), 0))

  return {
    recibido, gastos, usado, mes,
    // Nunca negativo: lo que se pasó se dice aparte, en `sobra`.
    queda: r2(Math.max(0, recibido - usado)),
    // ⚠️ Positivo = te sobró plata de la bolsa (eso SÍ es tuyo).
    //    Negativo = gastaste más de lo que te dieron (la diferencia la ponés vos).
    sobra: r2(recibido - usado),
    vacia: gastos.length === 0,
  }
}

/** Las bolsas con plata sin usar, para ofrecerlas desde un gasto. */
export function bolsasAbiertas(comprobantes = [], { incluir = null } = {}) {
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  return lista
    .filter(esBolsa)
    .map(c => ({ ingreso: c, ...armarBolsa(c, lista) }))
    // La que ya está marcada en este gasto se ofrece aunque esté sin saldo:
    // si no, editarlo le sacaría el vínculo sin avisar.
    .filter(b => b.queda > 0 || b.ingreso.id === incluir)
    .sort((a, b) => String(b.ingreso.fecha || '').localeCompare(String(a.ingreso.fecha || '')))
}
