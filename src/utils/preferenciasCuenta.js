// src/utils/preferenciasCuenta.js
//
// v2.953.0: 🗂️ qué secciones del detalle de una cuenta dejaste abiertas.
//
// Es presentación pura: nunca toca un número. Vive en el teléfono
// (localStorage), por USUARIO y por CUENTA, así cada uno ordena su pantalla
// sin cambiarle la del otro, y no viaja a la base. Una preferencia rota o un
// navegador que no deja guardar arrancan en los valores iniciales.

export const VERSION_PREFERENCIAS = 1

/** Las secciones plegables y cómo arrancan en una cuenta sin preferencias. */
export const SECCIONES_CUENTA = {
  gasto:       false,   // 🛒 v2.958.0: el bloque del gasto real (plegado queda el número)
  exclusiones: false,   // el detalle de lo que no es gasto
  desglose:    false,   // 💸 por tipo de movimiento
  rendimientos: false,  // 💰 el detalle (la banda se ve siempre)
  comparacion: false,   // 📊 v2.954.0: el mes entero y las barritas de Ingresos / Egresos / Neto
  porCuenta:   false,   // 📂 v2.956.0: en los movimientos de una persona
}

/** La clave: espacio de nombres + versión + usuario + cuenta. */
export function clavePreferencias(uid, cuentaId) {
  return `gh:v${VERSION_PREFERENCIAS}:detalleCuenta:${uid || 'anon'}:${cuentaId || 'sin-cuenta'}`
}

/** Lo guardado, limpio: solo secciones conocidas y booleanas; el resto, lo inicial. */
export function leerPreferencias(texto) {
  let crudo = null
  try { crudo = texto ? JSON.parse(texto) : null } catch { crudo = null }
  const ok = crudo && typeof crudo === 'object' && !Array.isArray(crudo) ? crudo : {}
  return Object.fromEntries(Object.entries(SECCIONES_CUENTA)
    .map(([id, inicial]) => [id, typeof ok[id] === 'boolean' ? ok[id] : inicial]))
}

export function conSeccion(prefs, id, abierta) {
  return { ...prefs, [id]: !!abierta }
}
