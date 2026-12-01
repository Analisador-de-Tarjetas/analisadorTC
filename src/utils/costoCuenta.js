// src/utils/costoCuenta.js
//
// v2.410.0: ¿CUÁNTO TE CUESTA TENER ESTA CUENTA?
//
// La app sabía todo lo necesario para contestarlo y no lo contestaba nunca. Las
// retenciones de Ingresos Brutos se generan solas desde la v2.136.0, el interés
// de cada recarga con tarjeta queda guardado desde la v2.52.0, y los impuestos
// y comisiones caen en la categoría que les pusiste. Pero eso vivía suelto,
// mezclado en el gasto general: nadie los había sumado nunca por cuenta.
//
// Y es el número que decide si te conviene tenerla. Una caja de ahorro que te
// retiene el 0,5% de cada transferencia entrante puede costarte más en un año
// que todo lo que te rinde.
//
// Qué tan confiable es cada parte:
//   · IIBB      → total. Lo genera la app sola, con su flag.
//   · Recargas  → total. El interés sale de la diferencia entre lo que se
//                 cargó a la tarjeta y lo que entró a la cuenta.
//   · Cargos    → depende de VOS. Son los egresos que categorizaste como
//                 impuestos. Si nunca los categorizaste, acá no aparecen — y
//                 se dice en la pantalla en vez de inventar una heurística
//                 sobre el texto del concepto.

import { impactoEnCuenta } from './tiposComprobante'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Categorías que, cuando salen de la cuenta, son costo de tenerla. */
const CATEGORIAS_COSTO = ['impuestos', 'comisiones', 'banco']

const enRango = (c, desde, hasta) => {
  const f = String(c?.fecha || '').slice(0, 10)
  if (!f) return false
  if (desde && f < desde) return false
  if (hasta && f > hasta) return false
  return true
}

/**
 * @param cuenta      la cuenta a medir
 * @param comprobantes todos los movimientos del hogar
 * @param desde/hasta  ISO 'YYYY-MM-DD', o null para no acotar
 */
export function costoDeCuenta(cuenta, comprobantes = [], { desde = null, hasta = null } = {}) {
  const id = cuenta?.id
  const vacio = { iibb: { total: 0, cantidad: 0, items: [] },
                  recargas: { total: 0, cantidad: 0, items: [] },
                  cargos: { total: 0, cantidad: 0, items: [] },
                  total: 0, entro: 0, pct: null, hay: false }
  if (!id) return vacio

  const lista = (comprobantes || []).filter(c => enRango(c, desde, hasta))

  // ── 1. Retenciones de IIBB que le cobraron A ESTA cuenta ──
  const iibb = lista.filter(c => c.retencion_iibb && c.cuenta_origen_id === id)

  // ── 2. Interés de las recargas con tarjeta que entraron acá ──
  //
  // La recarga son dos comprobantes con el mismo `recarga_id`: el cargo a la
  // tarjeta (neto + interés) y el ingreso a la cuenta (neto). El interés es la
  // diferencia. Se le atribuye a la cuenta porque es lo que pagaste para meter
  // esa plata acá, aunque el banco se lo cobre a la tarjeta.
  const recargas = []
  const ingresos = lista.filter(c => c.recarga_rol === 'ingreso_cuenta' && c.cuenta_destino_id === id)
  ingresos.forEach(ing => {
    const cargo = (comprobantes || []).find(
      c => c.recarga_id && c.recarga_id === ing.recarga_id && c.recarga_rol === 'cargo_tarjeta')
    const interes = cargo ? r2(num(cargo.monto) - num(ing.monto)) : 0
    if (interes > 0.005) recargas.push({ ...ing, _costo: interes, _pct: num(ing.recarga_pct) })
  })

  // ── 3. Impuestos y comisiones que categorizaste vos ──
  const cargos = lista.filter(c =>
    !c.retencion_iibb &&
    CATEGORIAS_COSTO.includes(c.categoria) &&
    impactoEnCuenta(c, id) < 0)

  const sum = (arr, f) => r2(arr.reduce((s, c) => s + f(c), 0))
  const tIibb = sum(iibb, c => Math.abs(num(c.monto)))
  const tReca = sum(recargas, c => c._costo)
  const tCarg = sum(cargos, c => Math.abs(impactoEnCuenta(c, id)))
  const total = r2(tIibb + tReca + tCarg)

  // Contra qué se compara: lo que ENTRÓ a la cuenta en el mismo período. Un
  // costo de $12.000 no dice nada; "$12.000 sobre $1.100.000 que entraron" sí.
  const entro = sum(lista.filter(c => impactoEnCuenta(c, id) > 0), c => impactoEnCuenta(c, id))

  return {
    iibb:     { total: tIibb, cantidad: iibb.length,     items: iibb },
    recargas: { total: tReca, cantidad: recargas.length, items: recargas },
    cargos:   { total: tCarg, cantidad: cargos.length,   items: cargos },
    total, entro,
    pct: entro > 0 ? r2((total / entro) * 100) : null,
    hay: total > 0.005,
  }
}

/** Los últimos 12 meses, para poner el costo del mes en perspectiva. */
export function costoUltimoAnio(cuenta, comprobantes = [], hoy = new Date()) {
  const d = new Date(hoy.getFullYear() - 1, hoy.getMonth(), hoy.getDate())
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  return costoDeCuenta(cuenta, comprobantes, { desde: iso(d), hasta: iso(hoy) })
}
