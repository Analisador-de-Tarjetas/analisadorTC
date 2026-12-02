// src/utils/cuotasInflacion.js
// Analisador: 📈 TUS CUOTAS CONTRA LA INFLACIÓN.
//
// Una cuota fija pierde valor mes a mes: $20.000 dentro de seis meses "valen" menos que $20.000
// hoy. Acá se lleva cada cuota a pesos de un mes base dividiéndola por la inflación acumulada:
//     real = cuota / Π(1 + i_k)   para k = mes base + 1 … mes en que vence la cuota
// Con el IPC del INDEC para los meses que ya pasaron; para los que no, una PROYECCIÓN: el promedio
// de los últimos meses publicados (la pantalla lo dice así, con el número). Nada se inventa.
//
// Las cuotas salen de cuotasDelGasto (la misma de todas las pantallas); solo pesos.

import { cuotasDelGasto, sumarMeses } from './tarjetas'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10

/** Promedio mensual de los últimos `ventana` meses con dato, hasta `mes` (incluido). */
export function inflacionProyectada(indices = {}, mes, ventana = 3) {
  const meses = Object.keys(indices || {}).filter(k => /^\d{4}-\d{2}$/.test(k) && k <= mes && Number.isFinite(Number(indices[k]))).sort()
  const usados = meses.slice(-ventana)
  if (!usados.length) return { mensual: null, meses: [] }
  const mensual = usados.reduce((s, k) => s + Number(indices[k]), 0) / usados.length
  return { mensual: r2(mensual), meses: usados }
}

/** Factor de inflación acumulada de `base` (excluido) a `hasta` (incluido): Π(1 + i). */
export function factorEntre(indices = {}, base, hasta, proyectada = 0) {
  let f = 1
  for (let m = sumarMeses(base, 1); m <= hasta; m = sumarMeses(m, 1)) {
    const v = Number(indices?.[m])
    f *= 1 + (Number.isFinite(v) ? v : proyectada) / 100
  }
  return f
}

/**
 * @param opciones.hoy      Date
 * @param opciones.ventana  meses para la proyección (3)
 * @returns {
 *   mensualProyectada, mesesProyeccion, sinIndices,
 *   pendientes: { nominal, real, ahorro, ahorroPct },   // lo que falta pagar, en pesos de HOY
 *   planes: [{ id, nombre, tarjetaId, cuotas, monto, real, ahorro, ahorroPct, mesCompra, quedan }]
 * }
 */
export function cuotasContraInflacion(tarjetas = [], comprobantes = [], indices = {}, { hoy = new Date(), ventana = 3 } = {}) {
  const mes = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const ts = (tarjetas || []).filter(t => t?.tipo === 'tarjeta_credito')
  const { mensual, meses } = inflacionProyectada(indices, mes, ventana)
  const proy = mensual ?? 0
  const pend = { nominal: 0, real: 0 }
  const planes = []

  ts.forEach(t => {
    ;(comprobantes || []).forEach(c => {
      if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== t.id) return
      const qs = cuotasDelGasto(c, t)
      if (qs.length < 2) return                      // solo compras en cuotas
      const ultima = qs[qs.length - 1].mesVence
      if (ultima < mes) return                       // ya terminada
      const mesCompra = String(c.fecha || '').slice(0, 7)
      let real = 0, quedan = 0
      qs.forEach(q => {
        real += q.montoCuota / factorEntre(indices, mesCompra, q.mesVence, proy)
        if (q.mesVence >= mes) {
          quedan += 1
          pend.nominal += q.montoCuota
          pend.real += q.montoCuota / factorEntre(indices, mes, q.mesVence, proy)
        }
      })
      const monto = qs.reduce((s, q) => s + q.montoCuota, 0)
      planes.push({
        id: c.id, nombre: c.nombre_real || c.receptor || c.concepto || 'Compra', tarjetaId: t.id,
        cuotas: qs.length, quedan, monto: r2(monto), real: r2(real), ahorro: r2(monto - real),
        ahorroPct: monto > 0 ? r1((monto - real) / monto * 100) : 0, mesCompra,
      })
    })
  })

  planes.sort((a, b) => b.ahorro - a.ahorro)
  const ahorroPend = pend.nominal - pend.real
  return {
    mensualProyectada: mensual, mesesProyeccion: meses, sinIndices: mensual == null,
    pendientes: { nominal: r2(pend.nominal), real: r2(pend.real), ahorro: r2(ahorroPend),
                  ahorroPct: pend.nominal > 0 ? r1(ahorroPend / pend.nominal * 100) : 0 },
    planes,
  }
}
