// src/utils/suscripciones.js
// Analisador: 🔁 SUSCRIPCIONES Y AUMENTOS.
//
// Una suscripción es un cobro que se repite: el mismo comercio en meses distintos (o un servicio
// conocido: Netflix, Spotify, el gimnasio, el celular…). Para cada una: cuánto cobró la última vez,
// cuánto la anterior y cuánto subió. Sale de lo que ya está cargado o importado: no se pregunta nada.
// Solo compras en 1 pago y en pesos (las cuotas no son suscripciones).

import { cuotasDelGasto, sumarMeses } from './tarjetas'
import { plano } from './textoPlano'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// Servicios que casi siempre son suscripción, aunque haya un solo cobro cargado.
const CONOCIDAS = [
  'netflix', 'spotify', 'disney', 'hbo', 'max.com', 'amazon prime', 'prime video', 'youtube', 'google one',
  'google storage', 'icloud', 'apple.com', 'apple music', 'paramount', 'star+', 'crunchyroll', 'mubi',
  'chatgpt', 'openai', 'microsoft', 'xbox', 'playstation', 'nintendo', 'steam', 'adobe', 'canva', 'dropbox',
  'flow', 'directv', 'telecentro', 'personal', 'claro', 'movistar', 'tuenti', 'fibertel',
  'megatlon', 'smartfit', 'smart fit', 'sportclub', 'gimnasio', 'rappi pro', 'pedidosya plus', 'mercado libre nivel', 'meli+',
]
// Prefijos de procesadores de pago que no son el comercio ("DLO*SPOTIFY", "MERPAGO*GYM"…)
// Cuánto pueden variar dos cobros seguidos de algo que se paga todos los meses
const PARECIDO = 0.3

const PREFIJOS = /^(dlo|merpago|mercadopago|mp|payu|paypal|pago|google|apple|ebanx|dlocal)\s*\*\s*/

export function claveDeComercio(nombre) {
  const p = plano(nombre).replace(PREFIJOS, '').replace(/[*#.,]/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim()
  return p.split(' ').slice(0, 2).join(' ')
}
const esConocida = (nombre) => { const p = plano(nombre); return CONOCIDAS.some(k => p.includes(k)) }

/**
 * @returns { lista: [{ clave, nombre, monto, mes, anterior, mesAnterior, variacionPct, veces, conocida }],
 *            totalMensual, conAumento }
 */
export function suscripcionesDe(tarjetas = [], comprobantes = [], { hoy = new Date(), mesesAtras = 6, umbralAumento = 5 } = {}) {
  const mes = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const ts = (tarjetas || []).filter(t => t?.tipo === 'tarjeta_credito')
  const porClave = {}
  ts.forEach(t => {
    ;(comprobantes || []).forEach(c => {
      if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== t.id) return
      if (Math.max(Number(c.cuotas) || 1, 1) > 1 || c.es_cargo_financiero) return
      const q = cuotasDelGasto(c, t)[0]       // en qué resumen cayó (solo pesos)
      if (!q) return
      const nombre = c.nombre_real || c.receptor || ''
      const clave = claveDeComercio(nombre)
      if (!clave) return
      const x = porClave[clave] || (porClave[clave] = { clave, nombre, cobros: {}, veces: {} })
      x.cobros[q.mesVence] = (x.cobros[q.mesVence] || 0) + (Number(c.monto) || 0)
      x.veces[q.mesVence] = (x.veces[q.mesVence] || 0) + 1
      x.nombre = nombre
    })
  })
  const desde = sumarMeses(mes, -mesesAtras)
  const lista = Object.values(porClave).map(x => {
    const meses = Object.keys(x.cobros).filter(m => m >= desde).sort()
    if (!meses.length) return null
    const conocida = esConocida(x.nombre)
    if (!conocida) {
      // Que se repita no alcanza: el súper también se repite. Una suscripción cobra UNA vez por mes
      // y por un monto parecido (un aumento de hasta 30% entre un cobro y el siguiente).
      if (meses.length < 2) return null
      if (meses.some(m => x.veces[m] > 1)) return null
      for (let i = 1; i < meses.length; i++) {
        const a = x.cobros[meses[i - 1]], b = x.cobros[meses[i]]
        if (!(a > 0) || Math.abs(b - a) / a > PARECIDO) return null
      }
    }
    const ult = meses[meses.length - 1], ant = meses.length > 1 ? meses[meses.length - 2] : null
    const monto = r2(x.cobros[ult]), anterior = ant ? r2(x.cobros[ant]) : null
    return {
      clave: x.clave, nombre: x.nombre, monto, mes: ult, anterior, mesAnterior: ant,
      variacionPct: anterior > 0 ? Math.round((monto - anterior) / anterior * 100) : null,
      veces: meses.length, conocida,
    }
  }).filter(Boolean).sort((a, b) => b.monto - a.monto)
  return {
    lista,
    totalMensual: r2(lista.reduce((s, x) => s + x.monto, 0)),
    conAumento: lista.filter(x => x.variacionPct != null && x.variacionPct >= umbralAumento),
  }
}
