// src/utils/fechasMes.js
// v2.76.0: helpers de claves de mes YYYY-MM compartidos
// (antes duplicados en HistoryPage, CuentasView y ServiciosView)

export const hoyMesKey = () => {
  const h = new Date()
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`
}

// v2.957.0: con una clave inválida devuelve lo que recibió (como hacían las
// diez copias que había en la app), en vez de romper o armar "NaN-NaN".
export const sumarMesesKey = (mesKey, n) => {
  const [y, m] = String(mesKey || '').split('-').map(Number)
  if (!y || !m) return mesKey
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * v2.702.0: cuántos meses hay de `desde` a `hasta` ('2026-03' → '2026-07' = 4).
 * Negativo si `hasta` es anterior. null si alguna clave no es 'YYYY-MM'.
 * ⚠️ Estaba escrita a mano nueve veces (revisión del 2026-09-25): es LA cuenta.
 */
export const mesesEntreKeys = (desde, hasta) => {
  const ok = (k) => /^\d{4}-\d{2}$/.test(String(k || ''))
  if (!ok(desde) || !ok(hasta)) return null
  const [a1, m1] = desde.split('-').map(Number)
  const [a2, m2] = hasta.split('-').map(Number)
  return (a2 - a1) * 12 + (m2 - m1)
}

/**
 * v2.831.0: el nombre corto del mes. ⚠️ La lista estaba copiada en ~20
 * archivos y en otros cuatro salía de `toLocaleDateString({ month: 'short' })`,
 * que según el teléfono dice "sep" o "sept": el mismo mes con dos nombres.
 */
// v2.957.0: los meses de `desde` a `hasta` (las dos incluidas), en orden. Tope
// de 240 (20 años) por si llega algo raro. Estaba escrita en inflacionService
// y en el informe.
export const rangoDeMeses = (desde, hasta) => {
  const out = []
  let m = String(desde || '').slice(0, 7)
  const fin = String(hasta || '').slice(0, 7)
  while (m && m <= fin && out.length < 240) { out.push(m); m = sumarMesesKey(m, 1) }
  return out
}

export const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** '2026-09' → 'sep' · con `anio` → 'sep/26' · con `mayus` → 'Sep/26'. Sin clave válida, la clave. */
export const mesCortoKey = (key, { anio = false, mayus = false } = {}) => {
  const [a, m] = String(key || '').split('-')
  const nombre = MESES_CORTOS[Number(m) - 1]
  if (!nombre) return String(key || '')
  const t = anio ? `${nombre}/${String(a).slice(2)}` : nombre
  return mayus ? t.charAt(0).toUpperCase() + t.slice(1) : t
}

export const mesLabelKey = (key) => {
  const [y, m] = key.split('-').map(Number)
  const l = new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
  return l.charAt(0).toUpperCase() + l.slice(1)
}
