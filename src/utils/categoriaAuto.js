// src/utils/categoriaAuto.js
//
// v2.483.0: QUÉ CATEGORÍA LE PONE EL MÓDULO DEL AUTO A UN GASTO.
//
// Los arreglos y los lavados se guardaban SIEMPRE en la categoría 'transporte',
// escrita a mano en el modal. Y las categorías se renombran: en este hogar
// 'transporte' quedó como "UBER", así que un cambio de focos aparecía en
// Movimientos como si hubiera sido un viaje en Uber, arriba de un concepto que
// decía "Focos / ópticas". El dato no estaba mal cargado — estaba decidido por
// una pantalla que no tenía cómo saberlo.
//
// Ahora la elige quien carga. Esto es solo la memoria de la última que usó,
// POR TIPO de arreglo: la segunda vez que cargás focos ya viene la que
// elegiste la primera, y no hay que buscarla de nuevo cada vez.
//
// Vive en localStorage y no en Firestore a propósito: es una comodidad de
// quien está cargando, no un dato del hogar. Si se pierde, lo único que pasa
// es que hay que volver a elegirla una vez.
import { categoriaDeServicio } from './memoriaCategoria' // v2.924.0

const CATEGORIA_AUTO = 'transporte'
// v2.602.0: el bloque "Interno y financiero" — plata que se mueve entre cuentas
// propias y NO es gasto. Es donde cae un pago de resumen si nadie eligió otra.
export const CATEGORIA_FINANCIERA = 'interno'

const CLAVE = 'gf_cat_auto'

/** La última categoría usada para ese tipo de arreglo. */
export function categoriaRecordada(tipo, porDefecto = CATEGORIA_AUTO) {
  try {
    return localStorage.getItem(`${CLAVE}_${tipo}`)
        || localStorage.getItem(CLAVE)
        || porDefecto
  } catch { return porDefecto }
}

/** Se guarda recién cuando el gasto se registró de verdad. */
export function recordarCategoria(tipo, categoria) {
  if (!categoria) return
  try {
    localStorage.setItem(`${CLAVE}_${tipo}`, categoria)
    localStorage.setItem(CLAVE, categoria)
  } catch { /* modo privado: se sigue sin recordar */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.513.0: LA NAFTA NO ES UN SERVICIO.
//
// El pago de un servicio cae en la categoría del servicio, y el alta la deja
// en 'servicios'. Para la luz y el gas está bien; para la nafta no: llenar el
// tanque es transporte, y así la carga aparecía en Movimientos como
// "💡 Servicios" aunque el servicio estuviera tildado como combustible — que
// es justamente el dato que sabe que no lo es.
//
// Tomar 'servicios' como "todavía no la eligió nadie" es a propósito: es lo
// que escribe el alta sola, no una decisión. Si querés la nafta en otra
// categoría, elegila en el servicio y manda esa.
/**
 * ⚠️ v2.650.0: "TRANSPORTE" NO ES LA CATEGORÍA DE LA NAFTA EN TODOS LADOS.
 *
 * "Cuando uso la opción de cargar nafta me sigue figurando la categoría
 * movilidad / UBER, y es en realidad movilidad / nafta."
 *
 * El literal `CATEGORIA_AUTO = 'transporte'` es el VALOR de la categoría
 * default "Transporte" — y las categorías se renombran. En este hogar
 * 'transporte' pasó a llamarse "UBER" y hay una categoría NAFTA aparte, así
 * que cada carga de combustible salía etiquetada como un viaje en Uber.
 *
 * Es el mismo defecto que el encabezado de este archivo describe desde la
 * v2.483.0 para los arreglos del auto ("en este hogar 'transporte' quedó como
 * UBER"). Se arregló allá eligiéndola a mano, y acá quedó el literal.
 *
 * Ahora se busca entre las categorías DEL HOGAR una que sea de combustible. No
 * es una lista de nombres escrita en el código decidiendo por el usuario: es
 * leer las que el usuario ya creó, con las mismas palabras que
 * `esServicioNafta` usa para reconocer el servicio.
 *
 * @param categorias las del hogar. Sin ellas se comporta como antes.
 */
// v2.924.0: con `comprobantes`, aprende de lo que elegiste en los últimos
// pagos (memoriaCategoria.js): la genérica ya no gana sola.
export function categoriaDelPagoDeServicio(servicio, categorias = [], comprobantes = []) {
  return reglaDeCategoriaDeServicio(servicio, categorias, comprobantes).categoria
}

/** v2.924.0: la categoría del pago Y de dónde sale (📌 / 🧠 / ⛽ / 💡). */
export function reglaDeCategoriaDeServicio(servicio, categorias = [], comprobantes = []) {
  return categoriaDeServicio(servicio, { categorias, comprobantes, categoriaDeCombustible })
}

// Las mismas palabras con las que `esServicioNafta` reconoce el servicio.
const RE_COMBUSTIBLE = /nafta|combustible|gasoil|gas.?oil|surtidor|nafteria/i

/**
 * La categoría del hogar que habla de combustible, si existe.
 *
 * ⚠️ Mira el NOMBRE, no el value: `nafta` puede ser el id de una categoría
 * propia —que es un id generado— o no existir. El nombre es lo que el usuario
 * escribió y lo único que dice de qué es.
 */
export function categoriaDeCombustible(categorias = []) {
  const lista = Array.isArray(categorias) ? categorias : []
  const c = lista.find(x => x && x.direccion !== 'ingreso'
    && RE_COMBUSTIBLE.test(`${x.nombre || ''} ${x.label || ''}`))
  return c?.value || null
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.602.0: PAGAR UN RESUMEN NO ES PAGAR UN SERVICIO.
//
// "Cuando se paga un resumen de tarjeta se elige solo Servicios, y tendría que
// ser Deuda / financiación / tarjeta."
//
// Tenía razón y además estaba escrito a mano en TRES lugares: el modal de pago
// de resumen, el pago del banco entero y el de la pantalla de Cuentas. Los tres
// ponían `categoria: 'servicios'` como literal, así que la etiqueta del
// movimiento decía "💡 Servicios" — la luz, el gas y el pago de la tarjeta
// mezclados en la misma categoría.
//
// ⚠️ Un pago de resumen es plata que va de una cuenta propia a otra propia: ya
// se guarda con `interna: true` justamente por eso, así que nunca contó como
// gasto. Lo que estaba mal era la ETIQUETA, y una etiqueta mal puesta es un
// número mal puesto en la pantalla de Categorías.
//
// El default es 'interno' (el bloque "Interno y financiero", cuya ayuda dice
// textualmente "movimientos entre cuentas. NO son gasto"), que es a donde
// pertenece. Pero cada hogar arma sus categorías, así que la tarjeta puede
// fijar la suya en `categoriaPago` —igual que ya fija `cuentaPagoId`— y desde
// ahí manda esa. Es una decisión del hogar y vive en el dato de la tarjeta, no
// en una lista escrita en el código que no podría conocer "Deuda /
// financiación / tarjeta".
/** Con qué categoría se guarda el movimiento que paga el resumen de esta tarjeta. */
export function categoriaDelPagoDeResumen(tarjeta) {
  const elegida = String(tarjeta?.categoriaPago || '').trim()
  return elegida || CATEGORIA_FINANCIERA
}
