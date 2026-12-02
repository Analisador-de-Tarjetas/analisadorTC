// src/utils/proyeccionTarjetas.js
// Analisador: 📅 LO QUE VIENE — la proyección de los próximos resúmenes.
//
// Cada mes tiene DOS capas que nunca se mezclan:
//   · comprometido: lo que YA está cargado y cae en ese resumen (cuotas de compras hechas, y en el
//     próximo resumen las compras del ciclo abierto). Es `datosDeMes().totalEsteMes`: el mismo
//     número de la card.
//   · estimado: lo que PROBABLEMENTE vas a gastar si seguís como los últimos N resúmenes:
//       - consumo en 1 pago (promedio, sin las suscripciones)
//       - suscripciones y débitos (el último cobro de cada una)
//       - cuotas nuevas: si todos los meses financiás algo, eso suma cuotas a los meses que vienen
//         (se simula una compra promedio por mes, en la cantidad de cuotas promedio)
//       - intereses y cargos (promedio)
//     ajustado por inflación (IPC del INDEC; para lo que no se publicó, la proyección de siempre).
// En el próximo resumen, lo estimado es lo que FALTA para llegar al promedio (lo ya cargado del
// ciclo abierto ya está en "comprometido"). El resumen de ahora ya cerró: es todo comprometido.

import { datosDeMes, esCargoFinanciero, esRefiPlan, sumarMeses } from './tarjetas'
import { suscripcionesDe, claveDeComercio } from './suscripciones'
import { factorEntre, inflacionProyectada } from './cuotasInflacion'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const esTarjeta = (t) => t?.tipo === 'tarjeta_credito'

/** Lo que tuvo un resumen, por tipo. */
function composicion(ts, comprobantes, mes, clavesSus) {
  const out = { unPago: 0, suscripciones: 0, cargos: 0, nuevas: [], hay: false }
  ts.forEach(t => {
    ;(datosDeMes(t, comprobantes, mes).cuotasEsteMes || []).forEach(q => {
      out.hay = true
      const c = q.comp || {}
      if (esCargoFinanciero(c)) { out.cargos += q.montoCuota; return }
      if ((q.n || 1) <= 1) {
        if (clavesSus.has(claveDeComercio(c.nombre_real || c.receptor || ''))) out.suscripciones += q.montoCuota
        else out.unPago += q.montoCuota
        return
      }
      if ((q.k || 1) === 1 && !esRefiPlan(c)) out.nuevas.push({ monto: Number(c.monto) || q.montoCuota * q.n, n: q.n })
    })
  })
  return out
}

/**
 * @param opciones.historia   cuántos resúmenes hacia atrás se promedian (3, 6 o 12)
 * @param opciones.horizonte  cuántos meses se muestran desde el resumen de ahora (6)
 */
export function proyeccion(tarjetas = [], comprobantes = [], indices = {}, { hoy = new Date(), historia = 3, horizonte = 6 } = {}) {
  const ts = (tarjetas || []).filter(esTarjeta)
  const m0 = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const sus = suscripcionesDe(ts, comprobantes, { hoy, mesesAtras: Math.max(historia, 3) })
  const clavesSus = new Set(sus.lista.map(x => x.clave))

  // ── la historia: los últimos `historia` resúmenes (el de ahora incluido, que ya cerró) ──
  const meses = Array.from({ length: historia }, (_, i) => sumarMeses(m0, -i))
  const comps = meses.map(m => composicion(ts, comprobantes, m, clavesSus)).filter(c => c.hay)
  const conDatos = comps.length
  const prom = (k) => conDatos ? comps.reduce((s, c) => s + c[k], 0) / conDatos : 0
  const unPago = prom('unPago'), cargos = prom('cargos')
  const nuevas = comps.flatMap(c => c.nuevas)
  const financiadoPorMes = conDatos ? nuevas.reduce((s, x) => s + x.monto, 0) / conDatos : 0
  const cuotasProm = nuevas.length ? Math.max(2, Math.round(nuevas.reduce((s, x) => s + x.monto * x.n, 0) / nuevas.reduce((s, x) => s + x.monto, 0))) : 0
  const suscripciones = sus.totalMensual

  const { mensual } = inflacionProyectada(indices, m0)
  const proy = mensual ?? 0

  // ── los meses que vienen ──
  const salida = []
  for (let j = 0; j < horizonte; j++) {
    const mes = sumarMeses(m0, j)
    const comprometido = ts.reduce((s, t) => s + (datosDeMes(t, comprobantes, mes).totalEsteMes || 0), 0)
    const d = { unPago: 0, suscripciones: 0, cuotasNuevas: 0, cargos: 0 }
    if (j >= 1 && conDatos) {
      const f = factorEntre(indices, m0, mes, proy)
      d.unPago = unPago * f
      d.suscripciones = suscripciones * f
      d.cargos = cargos * f
      // una compra en cuotas "promedio" por mes desde el próximo resumen: cada una aporta su cuota
      if (financiadoPorMes > 0 && cuotasProm > 0) {
        for (let s = 1; s <= j; s++) {
          if (j - s < cuotasProm) d.cuotasNuevas += (financiadoPorMes * factorEntre(indices, m0, sumarMeses(m0, s), proy)) / cuotasProm
        }
      }
      if (j === 1) {
        // lo que ya se cargó del ciclo abierto cuenta contra lo estimado (no se suma dos veces)
        const ya = composicion(ts, comprobantes, mes, clavesSus)
        d.unPago = Math.max(0, d.unPago - ya.unPago)
        d.suscripciones = Math.max(0, d.suscripciones - ya.suscripciones)
        d.cargos = Math.max(0, d.cargos - ya.cargos)
        const primerasYa = ya.nuevas.reduce((s, x) => s + x.monto / x.n, 0)
        d.cuotasNuevas = Math.max(0, d.cuotasNuevas - primerasYa)
      }
    }
    const estimado = d.unPago + d.suscripciones + d.cuotasNuevas + d.cargos
    salida.push({
      mes, comprometido: r2(comprometido), estimado: r2(estimado), total: r2(comprometido + estimado),
      desglose: { unPago: r2(d.unPago), suscripciones: r2(d.suscripciones), cuotasNuevas: r2(d.cuotasNuevas), cargos: r2(d.cargos) },
    })
  }

  return {
    meses: salida,
    historia: { pedida: historia, conDatos },
    base: { unPago: r2(unPago), suscripciones: r2(suscripciones), cargos: r2(cargos),
            financiadoPorMes: r2(financiadoPorMes), cuotasProm },
    mensualInflacion: mensual,
  }
}
