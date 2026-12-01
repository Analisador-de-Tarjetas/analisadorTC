// src/utils/montoPlan.js
// v2.273.0: de dónde sale el monto de cada renglón del plan mensual.
//
// El planificador ya calculaba los servicios y las tarjetas solo, pero con UN
// criterio fijo: el promedio histórico para los servicios y el total de cuotas
// para las tarjetas. El problema es que casi siempre hay un dato MEJOR que el
// promedio y estaba ahí al lado sin usarse:
//
//   · si el servicio ya lo pagaste este mes, ese ES el número. No hay estimación
//     que le gane a un hecho.
//   · si te llegó la boleta y la cargaste en "A pagar", ese es el número exacto
//     que vas a pagar.
//   · el promedio recién sirve cuando no hay ninguna de las dos cosas.
//
// Así que el monto tiene FUENTE, y la fuente se elige. En 'auto' gana el dato
// más firme que haya para ese renglón, que es lo que hace que no haya que
// cargar nada a mano.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

export const FUENTES_SERVICIO = [
  { id: 'auto',      label: '✨ El mejor dato', ayuda: 'Lo pagado si ya pagaste; si no, la boleta; si no, el promedio' },
  { id: 'pagado',    label: '✅ Ya pagado',     ayuda: 'Lo que efectivamente salió este mes' },
  { id: 'pendiente', label: '🧾 Boleta',        ayuda: 'El importe exacto que cargaste en "A pagar"' },
  { id: 'estimado',  label: '📊 Promedio',      ayuda: 'El promedio de lo que venís pagando' },
]

export const FUENTES_TARJETA = [
  { id: 'auto',    label: '✨ El mejor dato', ayuda: 'Lo pagado si ya pagaste; si no, el total del resumen' },
  { id: 'pagado',  label: '✅ Ya pagado',     ayuda: 'Lo que ya le pagaste a esta tarjeta este mes' },
  { id: 'resumen', label: '💳 Todo el resumen', ayuda: 'Las cuotas que vencen, menos los reintegros acreditados' },
  { id: 'minimo',  label: '🔻 Pago mínimo',   ayuda: 'El mínimo que informó el banco, si lo cargaste' },
]

// El orden en que 'auto' se decide. Primero los hechos, después las promesas,
// al final las estimaciones.
const PRIORIDAD_SERVICIO = ['pagado', 'pendiente', 'estimado']
const PRIORIDAD_TARJETA  = ['pagado', 'resumen', 'minimo']

const prioridadDe = (tipo) => tipo === 'tarjeta' ? PRIORIDAD_TARJETA : PRIORIDAD_SERVICIO

/** Las fuentes del tipo, con el monto de cada una y si hay dato o no. */
export function opcionesDeMonto(tipo, valores = {}) {
  const lista = tipo === 'tarjeta' ? FUENTES_TARJETA : FUENTES_SERVICIO
  return lista.map(f => {
    if (f.id === 'auto') {
      const elegida = fuenteAutomatica(tipo, valores)
      return { ...f, monto: elegida ? r2(num(valores[elegida])) : 0, hay: !!elegida, resuelveA: elegida }
    }
    const monto = r2(num(valores[f.id]))
    return { ...f, monto, hay: monto > 0 }
  })
}

/** Cuál usa 'auto' para estos valores. null si no hay ningún dato. */
function fuenteAutomatica(tipo, valores = {}) {
  return prioridadDe(tipo).find(id => num(valores[id]) > 0) || null
}

/**
 * El monto de un renglón.
 *
 * @param fuente  'auto' | una fuente concreta. Cualquier cosa desconocida cae en 'auto'.
 * @param manual  el override que se escribió a mano. Si tiene algo, MANDA sobre
 *                todo lo demás: es la última palabra del que está planificando.
 */
export function montoDelRenglon(tipo, valores = {}, fuente = 'auto', manual = '') {
  if (manual !== '' && manual !== null && manual !== undefined) return r2(num(manual))
  const conocidas = (tipo === 'tarjeta' ? FUENTES_TARJETA : FUENTES_SERVICIO).map(f => f.id)
  const f = conocidas.includes(fuente) ? fuente : 'auto'
  if (f === 'auto') {
    const elegida = fuenteAutomatica(tipo, valores)
    return elegida ? r2(num(valores[elegida])) : 0
  }
  return r2(num(valores[f]))
}

/** Qué fuente terminó usando un renglón, para poder mostrarlo. */
export function fuenteEfectiva(tipo, valores = {}, fuente = 'auto', manual = '') {
  if (manual !== '' && manual !== null && manual !== undefined) return 'manual'
  const conocidas = (tipo === 'tarjeta' ? FUENTES_TARJETA : FUENTES_SERVICIO).map(f => f.id)
  const f = conocidas.includes(fuente) ? fuente : 'auto'
  return f === 'auto' ? (fuenteAutomatica(tipo, valores) || null) : f
}

export const ETIQUETA_FUENTE = {
  pagado:    { corto: '✅ pagado',   clase: 'bg-emerald-100 text-emerald-700' },
  pendiente: { corto: '🧾 boleta',   clase: 'bg-amber-100 text-amber-700' },
  estimado:  { corto: '📊 promedio', clase: 'bg-gray-100 text-gray-500' },
  resumen:   { corto: '💳 resumen',  clase: 'bg-purple-100 text-purple-700' },
  minimo:    { corto: '🔻 mínimo',   clase: 'bg-orange-100 text-orange-700' },
  manual:    { corto: '✍️ a mano',   clase: 'bg-blue-100 text-blue-700' },
}
/**
 * v2.274.0: cuánto le falta a un renglón para estar saldado.
 * Es lo que decide si mostrar el botón de pagar: si ya está pago, no hay nada
 * que ofrecer.
 */
export function deudaDelRenglon(aPagar, pagado) {
  const plan = num(aPagar), ya = num(pagado)
  const falta = r2(Math.max(0, plan - ya))
  return { plan: r2(plan), pagado: r2(ya), falta, saldado: plan > 0 && falta < 1, hayPlan: plan > 0 }
}
