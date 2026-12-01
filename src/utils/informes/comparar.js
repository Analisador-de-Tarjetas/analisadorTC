// src/utils/informes/comparar.js
//
// v2.515.0: CONTRA QUÉ SE COMPARA, Y QUÉ SE DETECTA SOLO.
//
// Un número sin comparación no dice si está bien o mal. $627.383 de gastos
// puede ser un mes tranquilo o el peor del año: la única forma de saberlo es
// mirarlo contra otro período.
//
// Reglas que este archivo respeta y que parecen detalles pero no lo son:
//
// 1. UN PORCENTAJE SOBRE CERO NO EXISTE. Si el mes pasado una categoría no
//    tuvo gastos, este mes no "aumentó un 100%": apareció. Se dice así.
// 2. UNA VARIACIÓN CHICA NO ES UNA NOTICIA. Todo se mueve un 2% de un mes a
//    otro; marcarlo como hallazgo entrena a ignorar los avisos.
// 3. NO SE INVENTA NADA. Si no hay período anterior cargado, se dice que no
//    hay con qué comparar en vez de comparar contra cero y gritar.
import { montoGastoReal, esIngresoReal, desglosarGasto, categoriaDelGasto } from '../gastoReal'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])

// Debajo de esto, "sin cambios relevantes". Un 5% de variación entre dos meses
// es ruido: el mes tiene días distintos y los vencimientos caen corridos.
export const UMBRAL_RELEVANTE = 5

/**
 * Compara dos números y devuelve la variación lista para mostrar.
 * @returns { valor, previo, delta, pct, direccion, relevante, hayBase }
 */
export function variacion(valor, previo, { umbral = UMBRAL_RELEVANTE } = {}) {
  const v = num(valor), p = num(previo)
  const delta = r2(v - p)
  // Sin base no hay porcentaje. "Apareció" no es "subió infinito".
  const hayBase = Math.abs(p) > 0.005
  const pct = hayBase ? Math.round((delta / Math.abs(p)) * 1000) / 10 : null
  const relevante = hayBase ? Math.abs(pct) >= umbral : Math.abs(delta) > 0
  return {
    valor: r2(v), previo: r2(p), delta, pct, hayBase, relevante,
    direccion: !relevante ? '→' : delta > 0 ? '↑' : '↓',
  }
}

/** Cuánto se gastó por categoría en una lista de movimientos. */
export function gastoPorCategoria(movimientos = []) {
  const acc = {}
  lista(movimientos).forEach(m => {
    const real = montoGastoReal(m)
    if (real <= 0) return
    const k = categoriaDelGasto(m)   // v2.676.0: la comisión de una recarga es costo financiero
    acc[k] = acc[k] || { categoria: k, total: 0, cantidad: 0 }
    acc[k].total = r2(acc[k].total + real)
    acc[k].cantidad += 1
  })
  const total = r2(Object.values(acc).reduce((s, c) => s + c.total, 0))
  return Object.values(acc)
    .map(c => ({
      ...c,
      promedio: c.cantidad ? r2(c.total / c.cantidad) : 0,
      pct: total > 0 ? Math.round((c.total / total) * 1000) / 10 : null,
    }))
    .sort((a, b) => b.total - a.total)   // de mayor a menor, como pide el informe
}

/** Lo que ENTRÓ por categoría. El espejo del de arriba. */
export function ingresoPorCategoria(movimientos = []) {
  const acc = {}
  lista(movimientos).forEach(m => {
    if (!esIngresoReal(m)) return
    const k = m.categoria || 'otro'
    acc[k] = acc[k] || { categoria: k, total: 0, cantidad: 0 }
    acc[k].total = r2(acc[k].total + num(m.monto))
    acc[k].cantidad += 1
  })
  return Object.values(acc).sort((a, b) => b.total - a.total)
}

/** Cada categoría con lo de ahora, lo de antes y la variación. */
export function categoriasComparadas(movimientos = [], previos = []) {
  const ahora = gastoPorCategoria(movimientos)
  const antes = gastoPorCategoria(previos)
  const mapAntes = Object.fromEntries(antes.map(c => [c.categoria, c.total]))
  const claves = [...new Set([...ahora.map(c => c.categoria), ...antes.map(c => c.categoria)])]
  return claves.map(k => {
    const a = ahora.find(c => c.categoria === k)
    return {
      categoria: k,
      total: a?.total || 0,
      cantidad: a?.cantidad || 0,
      promedio: a?.promedio || 0,
      pct: a?.pct ?? null,
      comparacion: variacion(a?.total || 0, mapAntes[k] || 0),
    }
  }).sort((a, b) => b.total - a.total)
}

/**
 * §16: LO QUE EL INFORME DETECTA SOLO.
 *
 * Cada hallazgo es un dato, no una frase armada: el texto se escribe donde se
 * dibuja. Así el mismo hallazgo se puede leer en la pantalla, en el PDF y en
 * el CSV sin escribirlo tres veces.
 *
 * @returns [{ id, tono, titulo, dato, detalle }] ordenados por importancia
 */
export function hallazgos({
  movimientos = [], previos = [], plata = null, consumoTarjeta = 0,
  hayAnterior = true, nombreCategoria = (v) => v, umbral = 20,
  // v2.937.0: el nombre del comercio por su identidad de la Agenda
  // (`claveCanonicaCon`): "EKOMARKET SA" y "Eko Market" son el mismo.
  nombreComercio = null,
} = {}) {
  const out = []
  const p = plata || {}
  // ⚠️ Los totales del período salen de LOS MISMOS movimientos con los que se
  // arman los hallazgos por categoría, no de `plata`. Tomar el total de un lado
  // y el detalle del otro deja la puerta abierta a que no coincidan: "tus
  // gastos aumentaron 527%" mientras ninguna categoría subió. Ya pasó al
  // escribir la primera versión de esto, y lo cazó la prueba del 3%.
  // `plata` queda para lo que no está en los movimientos: el saldo y lo
  // comprometido.
  const flujo = desglosarGasto(lista(movimientos))
  const gastos = r2(flujo.gasto), ingresos = r2(flujo.ingresos)

  // 1. ¿El período cerró en rojo?
  if (gastos > 0 || ingresos > 0) {
    if (gastos > ingresos) {
      out.push({ id: 'deficit', tono: 'rose', titulo: 'Gastaste más de lo que entró',
        dato: r2(gastos - ingresos),
        detalle: 'El período cierra en déficit: la diferencia salió de lo que ya tenías.' })
    } else if (ingresos > 0) {
      out.push({ id: 'superavit', tono: 'emerald', titulo: 'El período cierra con excedente',
        dato: r2(ingresos - gastos), detalle: 'Entró más de lo que se gastó.' })
    }
  }

  // 2. ¿Los gastos se movieron contra el período anterior?
  if (hayAnterior) {
    const previosGasto = r2(lista(previos).reduce((s, m) => s + montoGastoReal(m), 0))
    const v = variacion(gastos, previosGasto)
    if (v.relevante && v.hayBase) {
      out.push({ id: 'gasto_total', tono: v.delta > 0 ? 'amber' : 'emerald',
        titulo: v.delta > 0 ? 'Tus gastos aumentaron' : 'Tus gastos bajaron',
        dato: Math.abs(v.delta), pct: v.pct,
        detalle: 'Respecto del período anterior.' })
    }
  }

  // 3. ¿Qué categoría se disparó? Solo las que se movieron de verdad.
  if (hayAnterior) {
    categoriasComparadas(movimientos, previos)
      .filter(c => c.comparacion.hayBase && c.comparacion.pct >= umbral && c.total > 0)
      .slice(0, 3)
      .forEach(c => out.push({
        id: `sube_${c.categoria}`, tono: 'amber',
        titulo: `${nombreCategoria(c.categoria)} aumentó`,
        dato: c.total, pct: c.comparacion.pct,
        detalle: `Pasó de ${c.comparacion.previo} a ${c.comparacion.valor}.`,
      }))
    // Y lo que bajó, que también es información: sirve para saber qué funcionó.
    const bajo = categoriasComparadas(movimientos, previos)
      .filter(c => c.comparacion.hayBase && c.comparacion.pct <= -umbral)
      .sort((a, b) => a.comparacion.pct - b.comparacion.pct)[0]
    if (bajo) out.push({
      id: `baja_${bajo.categoria}`, tono: 'emerald',
      titulo: `${nombreCategoria(bajo.categoria)} bajó`,
      dato: bajo.total, pct: bajo.comparacion.pct,
      detalle: `Pasó de ${bajo.comparacion.previo} a ${bajo.comparacion.valor}.`,
    })
  }

  // 4. ¿Cuánto del gasto se hizo con tarjeta?
  if (gastos > 0 && num(consumoTarjeta) > 0) {
    const share = Math.round((num(consumoTarjeta) / gastos) * 1000) / 10
    out.push({ id: 'share_tarjeta', tono: share >= 50 ? 'amber' : 'blue',
      titulo: 'De tus gastos se pagaron con tarjeta', dato: r2(consumoTarjeta), pct: share,
      detalle: share >= 50
        ? 'Más de la mitad del gasto es compromiso a futuro, no plata que ya salió.'
        : 'El resto salió de las cuentas en el momento.' })
  }

  // 5. ¿Hay más prometido que plata?
  if (p.podesUsar != null && num(p.podesUsar) < 0) {
    out.push({ id: 'sin_colchon', tono: 'rose', titulo: 'Tenés más comprometido que disponible',
      dato: Math.abs(num(p.podesUsar)),
      detalle: 'Lo que está prometido este mes supera lo que hay en las cuentas.' })
  }

  // 6. Gastos repetidos: el mismo comercio y el mismo importe, varias veces.
  //    Es la firma de una suscripción, o de un movimiento cargado dos veces.
  const repes = {}
  const nombreDe = (m) => String((nombreComercio ? nombreComercio(m) : m.receptor) || m.receptor || '').trim()
  lista(movimientos).forEach(m => {
    if (montoGastoReal(m) <= 0) return
    const nombre = nombreDe(m)
    const k = `${nombre.toUpperCase()}|${r2(m.monto)}`
    if (nombre) (repes[k] = repes[k] || { nombre, ms: [] }).ms.push(m)
  })
  Object.entries(repes).filter(([, x]) => x.ms.length >= 3).slice(0, 2).forEach(([k, { nombre, ms }]) => {
    out.push({ id: `repetido_${k}`, tono: 'blue', titulo: `${nombre} se repite`,
      dato: r2(ms.length * num(ms[0].monto)), veces: ms.length,
      detalle: `${ms.length} movimientos por el mismo importe: puede ser una suscripción (no está confirmado).` })
  })

  return out
}
