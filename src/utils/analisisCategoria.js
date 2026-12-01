// src/utils/analisisCategoria.js
//
// v2.470.0: QUÉ FORMA TIENE EL GASTO DE UNA CATEGORÍA.
//
// El total solo no dice cómo se gastó. $457.579 en "Extras / Antojos" puede
// ser una compra grande o treinta chicas, y son dos problemas distintos: uno
// se corrige con una decisión, el otro con un hábito. Esto contesta esa
// pregunta con lo que ya está cargado.
//
// La regla de los tramos (pequeños / medios / altos / grandes) es RELATIVA AL
// PROMEDIO de la propia categoría, no un monto fijo. Un corte fijo no puede
// servir para el kiosco y para el alquiler a la vez, y con la inflación
// quedaría viejo en tres meses. Contra el promedio, "grande" siempre significa
// lo mismo: se salió de lo que gastás normalmente acá.
import { montoGastoReal, esIngresoReal } from './gastoReal'
import { FINALIDADES, pideFinalidad } from '../data/finalidades' // v2.471.0

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/**
 * Cuánto pesa un movimiento en el análisis. Los que no son plata (recargas,
 * ajustes, pagos de resumen) valen 0 y quedan afuera: adentro inflarían el
 * promedio con operaciones que nunca fueron un gasto.
 */
export function valorDelMovimiento(c) {
  const gasto = montoGastoReal(c)
  if (gasto > 0) return gasto
  return esIngresoReal(c) ? num(c.monto) : 0
}

// Los cortes, en veces el promedio. Ver el comentario de arriba.
export const TRAMOS = [
  { id: 'pequenos', label: 'Pequeños', emoji: '🟢', color: 'emerald', hasta: 0.5 },
  { id: 'medios',   label: 'Medios',   emoji: '🟡', color: 'amber',   hasta: 1 },
  { id: 'altos',    label: 'Altos',    emoji: '🟠', color: 'orange',  hasta: 2 },
  { id: 'grandes',  label: 'Grandes',  emoji: '🔴', color: 'rose',    hasta: Infinity },
]

const diasEntreISO = (a, b) => {
  const d1 = Date.parse(`${a}T00:00:00`)
  const d2 = Date.parse(`${b}T00:00:00`)
  if (!Number.isFinite(d1) || !Number.isFinite(d2)) return 0
  return Math.round((d2 - d1) / 86400000)
}

/**
 * @param movs        los movimientos de la categoría (ya filtrados por período)
 * @param opciones.dias  cuántos días abarca lo que se está mirando. Si no se
 *                    pasa, se toma del primer al último movimiento.
 * @returns {{
 *   total, cantidad, promedio, porSemana, dias, semanas,
 *   mayor, excluidos, tramos
 * }}
 */
export function analizarCategoria(movs = [], opciones = {}) {
  const lista = Array.isArray(movs) ? movs : []
  const conValor = []
  let excluidos = 0

  lista.forEach(c => {
    const valor = valorDelMovimiento(c)
    if (valor <= 0) { excluidos++; return }
    conValor.push({
      valor,
      fecha: String(c?.fecha || ''),
      concepto: c?.concepto || c?.receptor || c?.emisor || 'Movimiento',
    })
  })

  const cantidad = conValor.length
  const total = r2(conValor.reduce((s, m) => s + m.valor, 0))
  const promedio = cantidad ? r2(total / cantidad) : 0

  // El movimiento más grande, con su nombre y su fecha: "el más grande fue
  // $33.000" sin decir cuál obliga a ir a buscarlo a mano.
  const mayor = conValor.reduce((mx, m) => (!mx || m.valor > mx.valor ? m : mx), null)

  // Los días que abarca. Con un solo movimiento no hay ventana que medir, así
  // que el promedio por semana no se inventa: se devuelve null.
  const fechas = conValor.map(m => m.fecha).filter(Boolean).sort()
  const dias = Number(opciones.dias) > 0
    ? Math.round(Number(opciones.dias))
    : (fechas.length >= 2 ? diasEntreISO(fechas[0], fechas[fechas.length - 1]) + 1 : 0)
  const semanas = dias > 0 ? dias / 7 : 0
  const porSemana = semanas >= 1 ? r2(total / semanas) : null

  const tramos = TRAMOS.map((t, i) => {
    const desde = i === 0 ? 0 : TRAMOS[i - 1].hasta * promedio
    const hasta = t.hasta === Infinity ? Infinity : t.hasta * promedio
    const dentro = conValor.filter(m => m.valor > desde && m.valor <= hasta)
    const totalTramo = r2(dentro.reduce((s, m) => s + m.valor, 0))
    return {
      ...t,
      desde: r2(desde),
      hasta: hasta === Infinity ? null : r2(hasta),
      cantidad: dentro.length,
      total: totalTramo,
      // Los dos porcentajes, porque cuentan cosas distintas: doce compras
      // chicas pueden ser más plata que dos grandes, y ahí está el hallazgo.
      pctCantidad: cantidad ? Math.round((dentro.length / cantidad) * 100) : 0,
      pctMonto: total > 0 ? Math.round((totalTramo / total) * 100) : 0,
    }
  })

  return {
    total, cantidad, promedio, porSemana, dias, semanas, mayor, excluidos, tramos,
    finalidades: porFinalidad(lista),   // v2.471.0
  }
}

/**
 * v2.471.0: LA MISMA CATEGORÍA, REPARTIDA POR PARA QUÉ FUE.
 *
 * Es el número que faltaba: "🍬 Golosinas $100.823" no dice nada, pero
 * "$60.000 de eso fue para el colegio y $40.000 porque pintó" sí. Los que
 * todavía no están clasificados van al final, contados aparte: esconderlos
 * haría que los porcentajes mientan.
 */
export function porFinalidad(movs = []) {
  const acc = {}
  let sinClasificar = { cantidad: 0, total: 0 }
  ;(Array.isArray(movs) ? movs : []).forEach(c => {
    // v2.474.0: SOLO LOS GASTOS. Un ingreso no lleva finalidad —no se hizo
    // "para" nada— así que si entrara acá viviría para siempre en "sin
    // clasificar": el contador nunca llegaría a cero y el porcentaje de lo
    // evitable se calcularía sobre plata que ni siquiera se gastó.
    if (!pideFinalidad(c)) return
    const valor = valorDelMovimiento(c)
    if (valor <= 0) return
    const id = c?.finalidad
    if (!id) {
      sinClasificar = { cantidad: sinClasificar.cantidad + 1, total: r2(sinClasificar.total + valor) }
      return
    }
    if (!acc[id]) acc[id] = { cantidad: 0, total: 0 }
    acc[id].cantidad += 1
    acc[id].total = r2(acc[id].total + valor)
  })

  const total = r2(Object.values(acc).reduce((s, x) => s + x.total, 0) + sinClasificar.total)
  const filas = FINALIDADES
    .filter(f => acc[f.id])
    .map(f => ({
      ...f,
      cantidad: acc[f.id].cantidad,
      total: acc[f.id].total,
      pct: total > 0 ? Math.round((acc[f.id].total / total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total)

  return {
    filas,
    total,
    sinClasificar: {
      ...sinClasificar,
      pct: total > 0 ? Math.round((sinClasificar.total / total) * 100) : 0,
    },
  }
}

/**
 * v2.471.0: ¿EN QUÉ SE NOS VA LA PLATA?
 *
 * Lo mismo que `porFinalidad`, pero abriendo cada finalidad en las categorías
 * que la componen: "🔴 Extra / Ocio $1.700.000" y adentro Restaurante,
 * Golosinas, Suscripciones… Es la vuelta completa a la pregunta del principio,
 * porque ahora una categoría puede aparecer en DOS finalidades distintas sin
 * haberla duplicado.
 *
 * @param labelDe  (value) => "🍬 Golosinas". Se inyecta para no atar esto a
 *                 ninguna fuente de categorías.
 */
export function finalidadesConCategorias(movs = [], labelDe = (v) => v) {
  const acc = {}
  ;(Array.isArray(movs) ? movs : []).forEach(c => {
    if (!pideFinalidad(c)) return   // v2.474.0: ver el porqué en `porFinalidad`
    const valor = valorDelMovimiento(c)
    if (valor <= 0) return
    const id = c?.finalidad || 'sin'
    const cat = c?.categoria || 'otro'
    if (!acc[id]) acc[id] = { total: 0, cantidad: 0, cats: {} }
    acc[id].total = r2(acc[id].total + valor)
    acc[id].cantidad += 1
    if (!acc[id].cats[cat]) acc[id].cats[cat] = { value: cat, total: 0, cantidad: 0 }
    acc[id].cats[cat].total = r2(acc[id].cats[cat].total + valor)
    acc[id].cats[cat].cantidad += 1
  })

  const total = r2(Object.values(acc).reduce((s, x) => s + x.total, 0))
  const arma = (base, datos) => ({
    ...base,
    total: datos.total,
    cantidad: datos.cantidad,
    pct: total > 0 ? Math.round((datos.total / total) * 100) : 0,
    categorias: Object.values(datos.cats)
      .map(c => ({ ...c, label: labelDe(c.value) }))
      .sort((a, b) => b.total - a.total),
  })

  const filas = FINALIDADES
    .filter(f => acc[f.id])
    .map(f => arma(f, acc[f.id]))
    .sort((a, b) => b.total - a.total)

  // Las que faltan clasificar van SIEMPRE al final y siempre visibles: son la
  // lista de tareas, y esconderlas haría que los porcentajes mientan.
  const sin = acc.sin
    ? arma({ id: 'sin', emoji: '⬜', label: 'Sin clasificar', color: 'gray',
             ayuda: 'Todavía no dijiste para qué fueron' }, acc.sin)
    : null

  const evitable = filas.filter(f => f.evitable).reduce((s, f) => s + f.total, 0)

  return { filas, sinClasificar: sin, total, evitable: r2(evitable) }
}

/**
 * v2.474.0: LOS QUE FALTAN CLASIFICAR, en una lista.
 *
 * El aviso decía "faltan clasificar 6 movimientos" y ahí terminaba: había que
 * ir a buscarlos a mano a Movimientos. Un pendiente que no se puede tocar no
 * es un aviso, es un reproche.
 *
 * Vienen ordenados por monto de mayor a menor a propósito: si vas a marcar
 * cinco y dejar el resto para después, que los cinco sean los que mueven la
 * aguja.
 */
export function pendientesDeFinalidad(movs = []) {
  return movimientosParaClasificar(movs, { finalidad: 'sin' })
}

/**
 * v2.475.0: LOS MOVIMIENTOS DE UN CASILLERO, para marcarlos o corregirlos.
 *
 * El mismo camino sirve para las dos cosas, y tiene que servir: uno se
 * equivoca de chip, y si el error solo se pudiera arreglar buscando el
 * movimiento a mano en Movimientos, no se arreglaría nunca.
 *
 * @param filtro.finalidad  'sin' = los que faltan · un id = los de esa
 *                          finalidad · nada = todos los gastos
 * @param filtro.categoria  para acotar a una categoría
 */
export function movimientosParaClasificar(movs = [], filtro = {}) {
  const { finalidad, categoria } = filtro
  return (Array.isArray(movs) ? movs : [])
    .filter(c => pideFinalidad(c) && valorDelMovimiento(c) > 0)
    .filter(c => {
      if (finalidad === 'sin') return !c.finalidad
      if (finalidad) return c.finalidad === finalidad
      return true
    })
    .filter(c => !categoria || (c.categoria || 'otro') === categoria)
    .map(c => ({ ...c, _valor: valorDelMovimiento(c) }))
    .sort((a, b) => b._valor - a._valor)
}
