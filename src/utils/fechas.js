// src/utils/fechas.js
//
// v2.440.0: LAS FECHAS, UNA SOLA VEZ.
//
// En la app una fecha es un string 'YYYY-MM-DD' y un mes es 'YYYY-MM'. Suena
// simple y tiene dos trampas, las dos de zona horaria, y las dos estaban
// puestas en decenas de archivos:
//
// 1. LEER — `new Date('2026-09-01')` se interpreta como medianoche UTC. En
//    Argentina (UTC-3) eso es el 31 de agosto a las 21:00, así que preguntarle
//    el día devuelve 31. Por eso `fechaLocal` parte el string a mano.
//
// 2. ESCRIBIR — `new Date().toISOString().slice(0, 10)` devuelve el día EN UTC.
//    Como acá son las 21:00 cuando allá ya es el día siguiente, todo lo que se
//    cargaba de noche quedaba fechado MAÑANA: un gasto del martes a las 22:15
//    se guardaba como del miércoles. Estaba en el valor por defecto de casi
//    todos los formularios de la app.
//
// De acá salen las dos operaciones bien hechas. No hay motivo para escribir
// `new Date` con un string ni `toISOString().slice` en ningún otro lado, y hay
// un check en el build (`scripts/check-fechas.mjs`) que lo hace cumplir.

import { MESES_CORTOS } from './fechasMes' // v2.831.0: el catálogo vive ahí

/** 'YYYY-MM-DD' → Date en hora LOCAL. null si no es una fecha. */
export function fechaLocal(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

/** Date → 'YYYY-MM-DD' con el día que muestra el reloj de acá. */
export const isoDe = (fecha) => fecha instanceof Date && !isNaN(fecha)
  ? `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
  : ''

/** Hoy, como lo diría alguien parado acá. */
export const hoyISO = () => isoDe(new Date())

/** Date → 'YYYY-MM'. */
export const mesDe = (fecha) => isoDe(fecha).slice(0, 7)

/** El mes en curso, 'YYYY-MM'. */
export const mesHoy = () => hoyISO().slice(0, 7)

/** El mes de una fecha: 'YYYY-MM-DD' → 'YYYY-MM'. */
export const mesKeyDe = (iso) => String(iso || '').slice(0, 7)

/** N días para adelante (o para atrás con negativo), cruzando meses y años. */
export function sumarDias(iso, n) {
  const f = fechaLocal(iso)
  if (!f) return ''
  f.setDate(f.getDate() + Number(n || 0))
  return isoDe(f)
}

/** N meses para adelante o para atrás. Acepta 'YYYY-MM' y 'YYYY-MM-DD'. */
export function sumarMeses(clave, n) {
  const [y, m, d] = String(clave || '').split('-').map(Number)
  if (!y || !m) return ''
  const base = new Date(y, m - 1 + Number(n || 0), 1)
  const mes = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`
  if (!d) return mes
  // Un día que no existe en el mes destino cae al último: 31 de enero + 1 mes
  // es el 28 de febrero, no el 3 de marzo.
  const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
  return `${mes}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}

/** Días de `desde` a `hasta` (positivo si `hasta` es posterior). null si falta alguna. */
export function diasEntre(desde, hasta) {
  const a = fechaLocal(desde), b = fechaLocal(hasta)
  if (!a || !b) return null
  return Math.round((b - a) / 86400000)
}

/** ¿Es una fecha con forma de fecha? */
export const esFechaISO = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))

// ── Cómo se muestran ───────────────────────────────────────────────────────
// Estaban copiadas en una docena de archivos, cada una con su nombre.

/** '2026-09-02' → '02/09' */
export const fechaCorta = (iso) => {
  const [, m, d] = String(iso || '').split('-')
  return m && d ? `${d}/${m}` : ''
}

/** '2026-09-02' → '02/09/2026' */
export const fechaAR = (iso) => {
  const [y, m, d] = String(iso || '').split('-')
  return y && m && d ? `${d}/${m}/${y}` : ''
}

const MESES = ['enero','febrero','marzo','abril','mayo','junio',
               'julio','agosto','septiembre','octubre','noviembre','diciembre']

/** '2026-09-02' → '2 sep' */
export const fechaLarga = (iso) => {
  const [, m, d] = String(iso || '').split('-')
  return m && d ? `${Number(d)} ${MESES_CORTOS[Number(m) - 1] || ''}`.trim() : ''
}

/** '2026-09' → 'Septiembre 2026' */
export const labelMes = (mesKey) => {
  const [y, m] = String(mesKey || '').split('-').map(Number)
  if (!y || !m || m < 1 || m > 12) return ''
  return `${MESES[m - 1].charAt(0).toUpperCase()}${MESES[m - 1].slice(1)} ${y}`
}

/** '2026-09' → 'sep 2026' */
export const labelMesCorto = (mesKey) => {
  const [y, m] = String(mesKey || '').split('-').map(Number)
  if (!y || !m || m < 1 || m > 12) return ''
  return `${MESES_CORTOS[m - 1]} ${y}`
}
