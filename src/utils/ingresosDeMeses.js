// src/utils/ingresosDeMeses.js
//
// v2.612.0: TRAER LOS INGRESOS DE VARIOS MESES, NO SOLO DEL ANTERIOR.
//
// "Además de traer lo del mes anterior me gustaría poder traer lo de meses
// pasados, que tenga la posibilidad de importar varios, no solo el anterior."
//
// El plan ofrecía UN botón: copiar lo que entró el mes pasado. Y el mes pasado
// es una muestra de uno: si ese mes cobraste el aguinaldo, o justo no te pagó
// un cliente, el plan de este mes arranca torcido.
//
// ⚠️ VARIOS MESES NO SE SUMAN. Dos meses de sueldo no son el ingreso de un mes.
// Lo que se trae es el PROMEDIO por fuente, que es lo que contesta "¿cuánto
// suelo cobrar?" — la pregunta que uno hace al planificar.
//
// ⚠️ Y EL PROMEDIO ES SOBRE LOS MESES EN QUE ESA FUENTE APARECIÓ, no sobre
// todos. Un cliente que te pagó una vez en tres meses no cobra "un tercio":
// cobró lo que cobró, y apareció una vez de tres. Dividirlo por tres inventaría
// un ingreso mensual que nunca existió; por eso viaja `meses` y `deCuantos`,
// para que la pantalla pueda decirlo en vez de esconderlo.
import { sumarMeses } from './fechas'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** Los ingresos de UN mes, por quién te los mandó. */
export function fuentesDelMes(comprobantes = [], mes = '') {
  const map = {}
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    if (c?.tipo !== 'transferencia_recibida' || c.interna) return
    if (String(c.fecha || '').slice(0, 7) !== mes) return
    const nombre = String(c.emisor || '').trim()
    if (!nombre) return
    map[nombre] = num(map[nombre]) + num(c.monto)
  })
  return map
}

/**
 * Qué meses hay para ofrecer, del más nuevo al más viejo, con su total.
 *
 * ⚠️ Solo los que TIENEN algo. Ofrecer "traer agosto" cuando en agosto no entró
 * un peso es un botón que deja el plan vacío sin decir por qué.
 */
export function mesesConIngresos(comprobantes = [], { hasta = '', cuantos = 6 } = {}) {
  if (!hasta) return []
  const out = []
  for (let i = 1; i <= Math.max(1, Math.min(24, cuantos)); i++) {
    const mes = sumarMeses(hasta, -i)
    const fuentes = fuentesDelMes(comprobantes, mes)
    const total = r2(Object.values(fuentes).reduce((s, v) => s + v, 0))
    if (total > 0) out.push({ mes, total, fuentes, cantidad: Object.keys(fuentes).length })
  }
  return out
}

/**
 * El promedio por fuente de los últimos `cuantos` meses con datos.
 *
 * @returns { meses: ['2026-08', …], lista: [{ nombre, monto, veces, deCuantos }], total }
 */
export function promedioDeIngresos(comprobantes = [], { hasta = '', cuantos = 3 } = {}) {
  const disponibles = mesesConIngresos(comprobantes, { hasta, cuantos: 24 })
    .slice(0, Math.max(1, cuantos))
  if (disponibles.length === 0) return { meses: [], lista: [], total: 0 }

  const acc = {}
  disponibles.forEach(({ fuentes }) => {
    Object.entries(fuentes).forEach(([nombre, monto]) => {
      if (!acc[nombre]) acc[nombre] = { nombre, suma: 0, veces: 0 }
      acc[nombre].suma += num(monto)
      acc[nombre].veces += 1
    })
  })
  const lista = Object.values(acc)
    .map(f => ({
      nombre: f.nombre,
      // ⚠️ Dividido por las veces que APARECIÓ, no por los meses mirados.
      monto: r2(f.suma / f.veces),
      veces: f.veces,
      deCuantos: disponibles.length,
    }))
    .sort((a, b) => b.monto - a.monto)
  return {
    meses: disponibles.map(d => d.mes),
    lista,
    total: r2(lista.reduce((s, f) => s + f.monto, 0)),
  }
}
