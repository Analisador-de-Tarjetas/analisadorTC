// src/utils/tablaTarjeta.js
//
// v2.884.0: LOS TILES DEL "IMPACTO EN EL RESUMEN", COMO DATOS.
//
// Tarjeta → Movimientos arma los tiles (1 pago, 3 cuotas, FLEX, intereses…)
// con las cuotas que VENCEN en el resumen del mes. Esa cuenta vivía adentro de
// la pantalla; salió acá para que los tiles, la vista 📊 Tabla y las barritas
// de mes a mes lean LA MISMA. Si la tabla sumara por su cuenta, el total de la
// planilla y el número grande de la card dirían dos cosas distintas.
//
// ⚠️ Acá no se decide qué es cada movimiento: `claseDe` y `cierreDe` se
// INYECTAN desde la pantalla (necesitan las tarjetas del hogar), y el reparto
// en cuotas es `cuotasDelGasto`, el de toda la app.
import { cuotasDelGasto } from './tarjetas'
import { sumarMeses } from './fechas'
import { categoriasPorMes } from './informes/bloquesMes'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const PLANES_ORDEN = [1, 3, 6, 9, 12, 18]
const ESPECIALES = ['recarga', 'flex', 'refi', 'cargo']

/** Las tres secciones que forman el impacto (la recarga queda afuera). */
export const SECCIONES_IMPACTO = [
  { id: 'consumos',     titulo: '🛒 Consumos · compras reales' },
  { id: 'financiacion', titulo: '🔄 Financiación / refinanciación' },
  { id: 'costos',       titulo: '💸 Costos financieros' },
]

/** En qué sección cae un plan: número = compra en N cuotas. */
export function seccionDelPlan(n) {
  if (typeof n === 'number') return 'consumos'
  if (n === 'flex' || n === 'refi') return 'financiacion'
  if (n === 'cargo') return 'costos'
  if (n === 'recarga') return 'recarga'
  return null
}

/** Compras por plan primero (1, 3, 6…), después recargas, FLEX, refi y cargos. */
export function ordenarPlanes(planes = []) {
  return [...planes].sort((a, b) => {
    const ea = ESPECIALES.indexOf(a.n), eb = ESPECIALES.indexOf(b.n)
    if (ea !== -1 || eb !== -1) return (ea === -1 ? -1 : ea) - (eb === -1 ? -1 : eb)
    const ia = PLANES_ORDEN.indexOf(a.n), ib = PLANES_ORDEN.indexOf(b.n)
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.n - b.n
  })
}

/**
 * Las cuotas que entran, agrupadas por plan.
 * @param comps    los movimientos de tarjeta, YA filtrados (tarjeta, categoría…)
 * @param o.entra  (cuota) => bool — p. ej. `q.mesVence === mes`
 * @param o.claseDe  (comp) => 'compra' | 'recarga' | 'flex' | 'refi' | 'cargo' | …
 * @param o.cierreDe (comp) => la tarjeta (sus cierres)
 * @returns [{ n, total, cantidad, items: [cuota] }] ordenados
 */
export function cuotasPorPlan(comps = [], { entra = () => true, claseDe = () => 'compra', cierreDe = () => null } = {}) {
  const porPlan = {}
  for (const c of comps || []) {
    if (c?.tipo !== 'pago_tarjeta') continue
    const cl = claseDe(c)
    for (const q of cuotasDelGasto(c, cierreDe(c))) {
      if (!entra(q)) continue
      const n = cl === 'compra' ? q.n : cl
      if (!porPlan[n]) porPlan[n] = { n, total: 0, cantidad: 0, items: [] }
      porPlan[n].total += q.montoCuota
      porPlan[n].cantidad += 1
      porPlan[n].items.push(q)
    }
  }
  return ordenarPlanes(Object.values(porPlan))
}

/** Lo que impacta de una lista de planes: consumos + financiación + costos. */
export const planesDelImpacto = (planes = []) =>
  (planes || []).filter(p => SECCIONES_IMPACTO.some(s => s.id === seccionDelPlan(p.n)))

/**
 * La serie de 6 meses de cada plan, de cada sección y del total, con la misma
 * cuenta de las barritas de Movimientos (`categoriasPorMes`). Los resúmenes se
 * comparan ENTEROS: un resumen es uno solo.
 * @param planesDeMes (mes) => planes de ese mes (los de `cuotasPorPlan`)
 */
export function seriesDelImpacto(planesDeMes, { hasta, meses = 6 } = {}) {
  if (!hasta || typeof planesDeMes !== 'function') return null
  const deMes = (mk) => {
    const out = {}
    for (const p of planesDelImpacto(planesDeMes(mk))) {
      const sec = seccionDelPlan(p.n)
      out[String(p.n)] = r2((out[String(p.n)] || 0) + p.total)
      out[`sec:${sec}`] = r2((out[`sec:${sec}`] || 0) + p.total)
      out.__total = r2((out.__total || 0) + p.total)
    }
    return out
  }
  const claves = new Set()
  for (let i = 0; i < meses; i++) Object.keys(deMes(sumarMeses(hasta, -i))).forEach(k => claves.add(k))
  return categoriasPorMes({ porCategoriaDeMes: deMes,
    categorias: [...claves].map(k => ({ value: k, label: k })), hasta, meses })
}

/**
 * La planilla del impacto: una fila por plan, agrupadas por sección, con su
 * subtotal, y el total al pie. El total es EXACTAMENTE el número grande de la
 * card (suma de los planes del impacto, redondeada una vez).
 *
 * @param planes     los del mes (los de `cuotasPorPlan`)
 * @param o.tarjetaDe (comp) => id de la tarjeta, para las columnas por tarjeta
 * @param o.series    lo de `seriesDelImpacto` (opcional): la comparación de cada fila
 */
export function tablaDelImpacto(planes = [], { tarjetaDe = () => null, series = null } = {}) {
  const enImpacto = planesDelImpacto(planes)
  const totalRaw = enImpacto.reduce((s, p) => s + p.total, 0)
  const total = r2(totalRaw)
  const compDe = (id) => (series?.anterior ? series.filas.find(f => f.id === id) || null : null)
  const tarjetasUsadas = new Set()

  const porTarjetaDe = (items) => {
    const out = {}
    for (const q of items) {
      const t = tarjetaDe(q.comp) || '—'
      tarjetasUsadas.add(t)
      out[t] = (out[t] || 0) + q.montoCuota
    }
    for (const k of Object.keys(out)) out[k] = r2(out[k])
    return out
  }

  const secciones = SECCIONES_IMPACTO.map(s => {
    const delSec = enImpacto.filter(p => seccionDelPlan(p.n) === s.id)
    if (!delSec.length) return null
    const filas = delSec.map(p => ({
      clave: String(p.n), n: p.n,
      cantidad: p.cantidad,
      total: r2(p.total),
      pct: totalRaw ? (p.total / totalRaw) * 100 : 0,
      porTarjeta: porTarjetaDe(p.items),
      comparacion: compDe(String(p.n)),
      plan: p,
    }))
    const subRaw = delSec.reduce((a, p) => a + p.total, 0)
    return {
      ...s, filas,
      subtotal: {
        cantidad: delSec.reduce((a, p) => a + p.cantidad, 0),
        total: r2(subRaw),
        pct: totalRaw ? (subRaw / totalRaw) * 100 : 0,
        porTarjeta: porTarjetaDe(delSec.flatMap(p => p.items)),
        comparacion: compDe(`sec:${s.id}`),
      },
    }
  }).filter(Boolean)

  return {
    secciones,
    total: {
      cantidad: enImpacto.reduce((a, p) => a + p.cantidad, 0),
      total,
      porTarjeta: porTarjetaDe(enImpacto.flatMap(p => p.items)),
      comparacion: compDe('__total'),
    },
    tarjetas: [...tarjetasUsadas],
    anterior: series?.anterior || null,
  }
}

/**
 * Las entradas de un grupo, sumadas por la clave con que las agrupa el detalle
 * del tile (comercio o categoría). La usa la serie de cada renglón: si agrupara
 * con otra clave, el renglón y su última barrita dirían dos números.
 */
export function sumarPorClave(entradas = [], claveDe = () => '') {
  const out = {}
  for (const e of entradas || []) {
    const m = Number(e?.monto) || 0
    if (!m) continue
    const k = claveDe(e)
    out[k] = r2((out[k] || 0) + m)
  }
  return out
}
