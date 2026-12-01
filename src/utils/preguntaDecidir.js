// src/utils/preguntaDecidir.js
//
// v2.690.0: 💬 "PREGUNTALE A TU CEREBRO".
//
// Entiende las preguntas de siempre —"¿puedo gastar $300.000?", "¿qué pasa si
// compro un celular de $800.000 en 12 cuotas?", "¿Naranja o Macro?", "¿cuánto
// puedo gastar?", "¿y si espero un mes?", "¿y si primero pago $300.000?"— y
// las contesta con el MISMO motor que el formulario (`utils/decidir.js`).
//
// ⚠️ No es un chat que improvisa: saca de la frase el monto, las cuotas y la
// tarjeta, y corre la simulación. Si no entiende, lo dice y muestra qué sabe
// contestar. Así la respuesta nunca tiene un número que la app no calculó.

const sinTildes = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/**
 * El monto que aparece en la frase, en pesos. Entiende "$300.000", "300000",
 * "300 mil", "1,5 millones", "800k". Devuelve 0 si no hay.
 */
export function montoDeLaFrase(texto) {
  const t = sinTildes(texto)
  // "1,5 millones" / "2 palos"
  let m = t.match(/(\d+(?:[.,]\d+)?)\s*(millones|millon|palos?|m\b)/)
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1_000_000)
  // "300 mil" / "800k"
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(mil|k)\b/)
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 1000)
  // "$ 1.234.567,89" o "300000" — el número más largo de la frase que no sea de cuotas
  const sinCuotas = t.replace(/\d+\s*(cuotas?|pagos?|meses|mes)\b/g, ' ')
  const nums = [...sinCuotas.matchAll(/\$?\s*(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d{4,}(?:,\d+)?)/g)]
    .map(x => parseFloat(x[1].replace(/\./g, '').replace(',', '.')))
    .filter(n => n > 0)
  return nums.length ? Math.max(...nums) : 0
}

/** Cuántas cuotas dice la frase ("en 12 cuotas", "contado" = 1). null si no dice. */
export function cuotasDeLaFrase(texto) {
  const t = sinTildes(texto)
  const m = t.match(/(\d+)\s*(cuotas?|pagos)\b/)
  if (m) return Math.max(1, parseInt(m[1], 10))
  if (/\b(contado|un pago|1 pago|en un solo pago)\b/.test(t)) return 1
  return null
}

/** Las tarjetas que se nombran en la frase, por cualquier palabra de su nombre. */
export function tarjetasDeLaFrase(texto, tarjetas = []) {
  const t = sinTildes(texto)
  return tarjetas.filter(tj => sinTildes(tj.nombre).split(/[^a-z0-9]+/)
    .some(p => p.length >= 3 && new RegExp(`\\b${p}\\b`).test(t)))
}

/**
 * Qué se pregunta. Devuelve la intención y lo que se pudo sacar de la frase.
 * intencion: 'cuanto' | 'tarjeta' | 'esperar' | 'pagarPrimero' | 'disponible' | 'bajarUso'
 *            | 'compra' | 'nada'
 */
export function interpretarPregunta(texto, { tarjetas = [] } = {}) {
  const t = sinTildes(texto)
  const monto = montoDeLaFrase(texto)
  const cuotas = cuotasDeLaFrase(texto)
  const nombradas = tarjetasDeLaFrase(texto, tarjetas)
  const base = { monto, cuotas, tarjetaIds: nombradas.map(x => x.id) }

  // v2.691.0: "¿cuánto tengo que pagar para bajar el uso al 50%?" — va antes
  // que "pagar primero", que también habla de pagar
  const pctUso = t.match(/(\d{1,3})\s*%/)
  if (/bajar (el )?uso|uso de la tarjeta al|utilizacion al|bajar .*al \d{1,3}\s*%/.test(t)) {
    return { intencion: 'bajarUso', ...base, pct: pctUso ? Math.min(100, parseInt(pctUso[1], 10)) : 50 }
  }
  // "¿cuándo voy a volver a tener disponible la tarjeta?"
  if (/cuando .*(disponible|se libera|liberar|libre)/.test(t)) {
    return { intencion: 'disponible', ...base }
  }

  if (/primero pago|si pago|pagando primero|adelanto (el )?pago|pago primero/.test(t) && monto > 0) {
    return { intencion: 'pagarPrimero', ...base }
  }
  if (/espero|esperar|el mes que viene|mas adelante|dentro de un mes/.test(t)) {
    return { intencion: 'esperar', ...base }
  }
  if (/que tarjeta|cual tarjeta|con cual|me conviene usar/.test(t) || nombradas.length >= 2) {
    return { intencion: 'tarjeta', ...base }
  }
  if (/cuanto puedo|cuanto podria|cuanto me queda|hasta cuanto/.test(t) && !monto) {
    return { intencion: 'cuanto', ...base }
  }
  if (monto > 0) return { intencion: 'compra', ...base }
  if (/cuanto/.test(t)) return { intencion: 'cuanto', ...base }
  return { intencion: 'nada', ...base }
}

export const EJEMPLOS_PREGUNTA = [
  '¿Puedo gastar $300.000 este mes?',
  '¿Qué pasa si compro un celular de $800.000 en 12 cuotas?',
  '¿Qué tarjeta me conviene usar?',
  '¿Cuánto puedo gastar sin aumentar demasiado mi compromiso?',
  '¿Qué pasa si espero un mes?',
  '¿Qué pasa si primero pago $300.000 de la tarjeta?',
  '¿Cuándo voy a volver a tener disponible la tarjeta?',
  '¿Cuánto tengo que pagar para bajar el uso de la tarjeta al 50%?',
]
