// src/utils/evolucionTarjetas.js
//
// v2.491.0: ¿ESTOY MEJORANDO O EMPEORANDO?
//
// Es la pregunta de 📈 Evolución, y no se contesta con un total: se contesta
// comparando meses. Este archivo arma la serie y saca las conclusiones.
//
// Cuatro números por mes, y son cuatro cosas distintas que no hay que mezclar:
//
//   consumo1Pago  lo que se compró y se termina en el resumen que viene
//   consumoCuotas lo que se compró y se ató a varios meses (precio ENTERO,
//                 el día de la compra — no la cuota)
//   compromiso    lo que HABÍA QUE PAGAR ese mes (las cuotas que vencieron)
//   refi          cuánto de ese compromiso era deuda reciclada
//   costo         intereses y cargos de ese mes
//
// ⚠️ `consumo*` y `compromiso` miran la misma plata desde dos lados y NO se
// suman: una compra en 6 cuotas aparece entera en el mes que se hizo (consumo)
// y de a pedacitos en los seis meses siguientes (compromiso). Están en la
// misma serie porque juntas cuentan la historia —comprás mucho hoy, pagás
// mucho después— pero cada una en su gráfico.
import { cuotasDelGasto, esRefiPlan, esCargoFinanciero, hoyMes } from './tarjetas'

const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0
const mesDe = (c) => String(c?.fecha || '').slice(0, 7)

const restarMes = (mesKey, n) => {
  const [a, m] = String(mesKey).split('-').map(Number)
  const d = new Date(a, m - 1 - n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * @param meses  cuántos meses hacia atrás (contando el actual)
 * @returns [{ mes, consumo1Pago, consumoCuotas, consumo, compromiso, refi, costo }]
 */
export function serieDeTarjetas(tarjetas = [], comprobantes = [], {
  meses = 6, hasta = hoyMes(),
} = {}) {
  const claves = []
  for (let i = meses - 1; i >= 0; i--) claves.push(restarMes(hasta, i))
  const acc = {}
  claves.forEach(k => {
    acc[k] = { mes: k, consumo1Pago: 0, consumoCuotas: 0, compromiso: 0, refi: 0, costo: 0 }
  })

  const ids = new Set(tarjetas.map(t => t.id))
  const porId = Object.fromEntries(tarjetas.map(t => [t.id, t]))

  ;(comprobantes || []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || !ids.has(c.cuenta_origen_id)) return
    const cargo = esCargoFinanciero(c)
    const refi  = esRefiPlan(c)
    const n = Math.max(Math.round(num(c.cuotas)) || 1, 1)

    // ── El CONSUMO va al mes de la compra, entero ──
    const mCompra = acc[mesDe(c)]
    if (mCompra) {
      if (cargo) mCompra.costo += num(c.monto)
      else if (!refi) {
        if (n > 1) mCompra.consumoCuotas += num(c.monto)
        else mCompra.consumo1Pago += num(c.monto)
      }
      // una refi no es consumo: su capital son compras viejas ya contadas
    }

    // ── El COMPROMISO va al mes en que vence cada cuota ──
    cuotasDelGasto(c, porId[c.cuenta_origen_id]).forEach(q => {
      const m = acc[q?.mesVence]
      if (!m) return
      const v = num(q.montoCuota)
      m.compromiso += v
      if (refi) m.refi += v
    })
  })

  return claves.map(k => {
    const m = acc[k]
    return {
      ...m,
      consumo1Pago: r2(m.consumo1Pago),
      consumoCuotas: r2(m.consumoCuotas),
      consumo: r2(m.consumo1Pago + m.consumoCuotas),
      compromiso: r2(m.compromiso),
      refi: r2(m.refi),
      costo: r2(m.costo),
    }
  })
}

/**
 * Hasta TRES conclusiones, y ninguna trivial.
 *
 * "Trivial" tiene una definición acá adentro: un cambio de menos del 15% no
 * dice nada —los meses no son iguales entre sí— y una racha de dos meses
 * tampoco es una racha. Sin ese piso, la pantalla escupe una conclusión por
 * mes y se dejan de leer.
 */
export function conclusionesDeEvolucion(serie = []) {
  const out = []
  const conDato = serie.filter(m => m.consumo > 0 || m.compromiso > 0)
  if (conDato.length < 2) return out

  const ultimo = serie[serie.length - 1]
  const previos = serie.slice(0, -1).filter(m => m.compromiso > 0)

  // 1. El compromiso mensual: ¿pesa más o menos que antes?
  if (previos.length >= 2) {
    const prom = previos.reduce((s, m) => s + m.compromiso, 0) / previos.length
    if (prom > 0) {
      const pct = Math.round(((ultimo.compromiso - prom) / prom) * 100)
      if (Math.abs(pct) >= 15) {
        out.push({
          id: 'compromiso', nivel: pct < 0 ? 'bien' : 'mal',
          pct: Math.abs(pct),
          texto: pct < 0
            ? `Tu compromiso mensual bajó ${Math.abs(pct)}% contra el promedio de los meses anteriores.`
            : `Tu compromiso mensual subió ${pct}% contra el promedio de los meses anteriores.`,
        })
      }
    }
  }

  // 2. Rachas de compras en cuotas: tres meses seguidos subiendo es una
  //    tendencia; dos son dos meses.
  const cuotas = serie.map(m => m.consumoCuotas)
  let racha = 0
  for (let i = 1; i < cuotas.length; i++) {
    if (cuotas[i] > cuotas[i - 1] && cuotas[i] > 0) racha++
    else racha = 0
  }
  if (racha >= 2) {
    out.push({
      id: 'racha', nivel: 'mal', pct: racha + 1,
      texto: `Tus compras en cuotas crecieron ${racha + 1} meses seguidos.`,
    })
  }

  // 3. Cuánto de lo que se paga es deuda reciclada. Es el número que más
  //    duele y el que menos se ve: una refi no compró nada.
  if (ultimo.compromiso > 0 && ultimo.refi > 0) {
    const pct = Math.round((ultimo.refi / ultimo.compromiso) * 100)
    if (pct >= 15) {
      out.push({
        id: 'refi', nivel: 'aviso', pct,
        texto: `El ${pct}% de lo que pagás este mes es refinanciación, no compras.`,
      })
    }
  }

  return out.slice(0, 3)
}
