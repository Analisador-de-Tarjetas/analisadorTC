// src/data/ocasiones.js
//
// v2.929.0: 🍽️ OCASIÓN DE CONSUMO — en qué momento se consumió (desayuno,
// almuerzo, merienda, cena, picada…). Es una dimensión APARTE: no es la
// categoría (qué se compró), ni la finalidad (para qué, en la plata del
// hogar), ni el comportamiento (cómo se repite), ni el comercio, ni el medio.
//
// Se guarda en el movimiento (`ocasion`), porque dos compras en el mismo lugar
// pueden ser de ocasiones distintas. Solo la pone una persona: las sugerencias
// (`utils/ocasionConsumo.js`) se calculan al mirar y nunca se guardan solas.

export const OCASIONES = [
  { id: 'desayuno', emoji: '🍳', label: 'Desayuno' },
  { id: 'almuerzo', emoji: '🍽️', label: 'Almuerzo' },
  { id: 'merienda', emoji: '☕', label: 'Merienda' },
  { id: 'cena',     emoji: '🌙', label: 'Cena' },
  { id: 'picada',   emoji: '🍟', label: 'Picada / antojo' },
  { id: 'varias',   emoji: '🔄', label: 'Varias ocasiones',
    ayuda: 'Una compra que junta consumos de momentos distintos y no se puede partir' },
  { id: 'otro',     emoji: '📦', label: 'Otro' },
  { id: 'sin_identificar', emoji: '❔', label: 'Sin identificar',
    ayuda: 'Lo marcaste así: no hay datos para saber la ocasión' },
]

/** El renglón de lo que todavía nadie miró (no es una ocasión: es un estado). */
export const PENDIENTE = { id: 'pendiente', emoji: '⏳', label: 'Pendiente de revisar' }

export const ocasionInfo = (id) => OCASIONES.find(o => o.id === id) || (id === 'pendiente' ? PENDIENTE : null)
export const esOcasionValida = (id) => OCASIONES.some(o => o.id === id)

/**
 * En qué categorías se usa. Por NOMBRE (plano), porque la categoría es del
 * hogar: "Comidas con gusto" es el nombre que le pusieron, no un id fijo. Para
 * sumar otra categoría de comida, se agrega su nombre acá.
 */
export const CATEGORIAS_CON_OCASION = ['comidas con gusto']
