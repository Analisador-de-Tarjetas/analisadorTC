// src/utils/numeros.js
//
// v2.392.0: leer un número escrito por una persona.
//
// Vivía suelto adentro de TarjetasSuite.jsx y lo usaban seis pantallas de ese
// archivo. Salió acá porque no tiene nada de tarjetas: es el parseo de un campo
// de texto donde alguien copia y pega un importe del homebanking, con el punto
// de miles y la coma decimal de acá.
//
// v2.448.0: SE USA EN TODA LA APP, NO SOLO EN TARJETAS.
//
// Se llamaba `numeroComa` y solo la conocían las pantallas de Tarjeta. Los
// formularios del auto y del colegio hacían `Number(x)` o, en el mejor de los
// casos, `Number(String(x).replace(',', '.'))`. Con la forma en que se escriben
// los números acá, eso daba mal en silencio:
//
//   "79.850"    → 79,85          (mil veces menos: es el odómetro del auto)
//   "1.234,50"  → 0
//   "12,5"      → 0              con el `Number()` pelado
//   "1.000.000" → 0
//
// Y el silencio es lo peor: no hay error, queda guardado un número que parece
// razonable —o un cero— y recién se nota cuando un total no cierra.
//
// Acá se decide cuál separador es el decimal mirando el número entero, que es
// lo que hace una persona al leerlo:
//
//   · si están los dos (. y ,), el ÚLTIMO es el decimal
//   · si está uno solo y aparece varias veces, es separador de miles
//   · si está uno solo, una vez, y lo siguen 3 dígitos → miles ("79.850")
//   · si lo siguen 1 o 2 dígitos → decimal ("12,5" · "1234.50")
//
// El caso "1.000" queda como MIL y no como uno coma cero. En una app de plata
// argentina esa es la lectura correcta, y la otra no la escribe nadie.
//
// Respecto de la versión de v2.392.0 hay una sola diferencia: ahora también
// aguanta que venga basura pegada ("18,41 L", "$ 40.000,00") en vez de
// devolver 0.
export function aNumero(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0
  if (valor == null) return 0

  // Fuera todo lo que no sea dígito, separador o el signo de adelante
  let t = String(valor).trim().replace(/[^\d.,-]/g, '')
  if (!t) return 0
  const negativo = t.startsWith('-')
  t = t.replace(/-/g, '')
  if (!t) return 0

  const puntos = (t.match(/\./g) || []).length
  const comas  = (t.match(/,/g)  || []).length

  let decimal = null
  if (puntos && comas) {
    decimal = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ','
  } else if (puntos === 1 || comas === 1) {
    const sep = puntos ? '.' : ','
    const despues = t.length - t.lastIndexOf(sep) - 1
    decimal = despues === 3 ? null : sep     // 3 dígitos detrás ⇒ separador de miles
  }
  // (puntos > 1 o comas > 1, o ninguno ⇒ no hay decimal: todo es separador de miles)

  const limpio = decimal
    ? t.split(decimal).map(p => p.replace(/[.,]/g, '')).join('.')
    : t.replace(/[.,]/g, '')

  const n = parseFloat(limpio)
  if (!Number.isFinite(n)) return 0
  return negativo ? -n : n
}

/** Lo mismo pero devuelve null si no había nada que leer, para distinguir
 *  "escribió cero" de "no escribió nada". */
export function aNumeroONull(valor) {
  if (valor === '' || valor == null) return null
  const n = aNumero(valor)
  return n === 0 && !/\d/.test(String(valor)) ? null : n
}

/**
 * v2.557.0: UN IMPORTE EN POCOS CARACTERES — "1,8M", "650k", "870".
 *
 * Para las series y los gráficos, donde cada valor tiene 60px de ancho y
 * "$ 1.850.000,00" se corta al 57% (medido en 412px por `scripts/humo/anchos`).
 * Los centavos —y los miles— de una barra no le cambian la decisión a nadie;
 * el número exacto vive en la tarjeta de al lado.
 *
 * ⚠️ Solo para etiquetas de gráfico. Un importe que el usuario va a comparar
 * contra el banco se muestra entero, con `formatMonto`.
 */
export function montoCorto(n) {
  const v = Math.abs(Number(n) || 0)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',').replace(',0', '')}M`
  if (v >= 1e3) return `${Math.round(v / 1e3)}k`
  return String(Math.round(v))
}
