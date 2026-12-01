// src/utils/lectorResumen/numeros.js
// Analisador: lectura de números y fechas como los imprimen los resúmenes argentinos.
// Punto = miles, coma = decimal. "12.500" es doce mil quinientos, nunca 12,5.

/** Un importe argentino: "1.234,56", "1.234,56-", "-1.234,56", "$ 12.500", "(1.234,56)". */
export const RE_MONTO = /(?:^|[\s$])(-?\(?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}\)?-?)(?=\s|$)/g

export function leerMonto(txt) {
  const s = String(txt ?? '').trim()
  if (!s) return null
  const negativo = /^-|-$|^\(.*\)$/.test(s)
  const limpio = s.replace(/[()$\s-]/g, '')
  if (!/^\d{1,3}(?:\.\d{3})*,\d{2}$/.test(limpio) && !/^\d+,\d{2}$/.test(limpio)) return null
  const n = Number(limpio.replace(/\./g, '').replace(',', '.'))
  if (!Number.isFinite(n)) return null
  return { monto: n, negativo }
}

/** Todos los importes de un renglón, de izquierda a derecha. */
export function montosDelRenglon(linea) {
  const out = []
  for (const m of String(linea).matchAll(RE_MONTO)) {
    const v = leerMonto(m[1])
    if (v) out.push({ ...v, texto: m[1], pos: m.index })
  }
  return out
}

const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12,
  jan: 1, apr: 4, aug: 8, dec: 12 }

/**
 * Fecha al principio de un renglón → { iso, largo }.
 * Acepta 05/06/26, 05-06-2026, 05.06.26, 05-Jun-26, 05 JUN 26, 05/06 (sin año: usa `anio`).
 */
export function fechaAlPrincipio(linea, anio = null) {
  const s = String(linea).trimStart()
  const off = String(linea).length - s.length
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?=\s)/)
  let d, mes, a
  if (m) { d = +m[1]; mes = +m[2]; a = m[3] }
  else {
    m = s.match(/^(\d{1,2})[\s.-]([A-Za-zÁÉÍÓÚáéíóú]{3})[a-z.]*[\s.-](\d{2,4})(?=\s)/)
    if (!m) return null
    d = +m[1]; mes = MESES[m[2].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')]; a = m[3]
  }
  if (!mes || mes > 12 || d < 1 || d > 31) return null
  let y = a ? +a : anio
  if (!y) return null
  if (y < 100) y += 2000
  const iso = `${y}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return { iso, largo: off + m[0].length }
}

/** Fecha suelta en cualquier lugar del texto (para vencimiento / cierre). */
export function fechaEn(txt) {
  const m = String(txt).match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/)
    || String(txt).match(/(\d{1,2})[\s.-]([A-Za-z]{3})[a-z.]*[\s.-](\d{2,4})/)
  if (!m) return null
  const f = fechaAlPrincipio(`${m[0]} `)
  return f?.iso || null
}

/** Cuota del renglón: "C.05/12", "CUOTA 05/12", "Cuota 5 de 12", "05/12" suelto. */
export function cuotaDelRenglon(texto) {
  const s = String(texto)
  const m = s.match(/\bC(?:UOTA|uota|\.)?\s?(\d{1,2})\s?(?:\/|DE|de)\s?(\d{1,2})\b/)
    || s.match(/(?:^|\s)(\d{2})\/(\d{2})(?=\s|$)/)
  if (!m) return null
  const actual = +m[1], total = +m[2]
  if (!(actual >= 1 && total >= 1 && actual <= total && total <= 72)) return null
  return { actual, total, texto: m[0].trim() }
}
