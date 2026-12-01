// src/utils/moraServicio.js
// v2.285.0: recargo por pagar fuera de término.
//
// Hay servicios que no te mandan una boleta con dos importes (uno hasta el 10 y
// otro después): te dicen una regla y listo. La cochera es así — "después del
// 10 se recarga". Eso no se puede cargar como `monto2` porque el importe no lo
// sabés de antemano: depende del día en que pagues.
//
// Así que se guarda la REGLA en el servicio (`servicio.mora`) y el importe se
// calcula solo el día que pagás:
//
//   { activo, dia, tipo: 'porcentaje'|'fijo', valor, porDia, tope }
//
//   dia    = desde qué día del mes corre el recargo (10 = "después del 10")
//   tipo   = un % del importe, o un monto fijo
//   porDia = si el recargo se cobra UNA vez, o por cada día de atraso
//   tope   = máximo del recargo, en plata (0 = sin tope)
//
// Sin dependencias a propósito: `pendientes.js` importa de acá, y si esto
// importara de allá quedaría un ciclo.

import { diasEntre } from './fechas' // v2.957.0: la de siempre, no una copia
export { diasEntre } from './fechas'
const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0

/** Hoy en YYYY-MM-DD, hora LOCAL (con toISOString a la tarde ya es mañana). */
const hoyLocal = () => {
  const h = new Date()
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`
}

const aFecha = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return null
  return new Date(y, m - 1, d)
}

/**
 * La regla del servicio, normalizada — o null si no tiene o está apagada.
 * Un recargo de 0 es lo mismo que no tener recargo.
 */
function configMora(servicio) {
  const m = servicio?.mora
  if (!m || m.activo !== true) return null
  const valor = num(m.valor)
  if (valor <= 0) return null
  return {
    activo: true,
    dia:    Math.min(Math.max(Math.round(num(m.dia)) || 10, 1), 31),
    tipo:   m.tipo === 'fijo' ? 'fijo' : 'porcentaje',
    valor,
    porDia: m.porDia === true,
    tope:   Math.max(num(m.tope), 0),
  }
}

/**
 * Desde qué día se cuenta el atraso de un pendiente.
 * Si la boleta trae vencimiento, ese; si no, el día de la regla dentro del mes
 * del período (y si tampoco hay período, el mes de hoy).
 */
function fechaTopeMora(pendiente, config, hoy = hoyLocal()) {
  if (pendiente?.vence) return pendiente.vence
  if (!config) return ''
  const clave = String(pendiente?.periodoKey || pendiente?.periodo || '')
  const mes = /^\d{4}-\d{2}/.test(clave) ? clave.slice(0, 7) : String(hoy).slice(0, 7)
  const [y, m] = mes.split('-').map(Number)
  // Un día 31 en un mes de 30 cae en el último día del mes, no en el siguiente
  const ultimo = new Date(y, m, 0).getDate()
  const d = Math.min(config.dia, ultimo)
  return `${mes}-${String(d).padStart(2, '0')}`
}

/**
 * Cuánto recargo corresponde hoy sobre un importe base.
 * @returns { aplica, monto, dias, unidades, topeado }
 */
function calcularMora(base, config, { hoy = hoyLocal(), vence = '' } = {}) {
  const vacio = { aplica: false, monto: 0, dias: 0, unidades: 0, topeado: false }
  if (!config || num(base) <= 0 || !vence) return vacio
  const dias = diasEntre(vence, hoy)
  if (dias === null || dias <= 0) return vacio
  const unidades = config.porDia ? dias : 1
  const bruto = config.tipo === 'fijo'
    ? config.valor * unidades
    : num(base) * (config.valor / 100) * unidades
  const topeado = config.tope > 0 && bruto > config.tope
  return {
    aplica: true,
    monto: r2(topeado ? config.tope : bruto),
    dias, unidades, topeado,
  }
}

/** El recargo de un pendiente, listo para mostrar. */
export function moraDePendiente(pendiente, servicio, base, hoy = hoyLocal()) {
  const config = configMora(servicio)
  if (!config) return { aplica: false, monto: 0, dias: 0, config: null }
  const vence = fechaTopeMora(pendiente, config, hoy)
  return { ...calcularMora(base, config, { hoy, vence }), config, vence }
}

/** "10% por atrasarte 6 días (desde el 10/08)" */
export function explicarMora(calc, fmt = (n) => n) {
  if (!calc?.aplica) return ''
  const c = calc.config
  const cuanto = c.tipo === 'fijo' ? fmt(c.valor) : `${c.valor}%`
  return `${cuanto}${c.porDia ? ' por día' : ''} por atrasarte ${calc.dias} ${calc.dias === 1 ? 'día' : 'días'}`
       + (calc.topeado ? ` (topeado en ${fmt(c.tope)})` : '')
}
