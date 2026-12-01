// src/utils/analisisCompletoCategoria.js
//
// v2.926.0: 📊 EL ANÁLISIS DE UNA CATEGORÍA, ENTERO, COMO DATOS.
//
// "¿Cuánto gasté de verdad? ¿Más o menos que antes? ¿Porque compré más veces o
// porque cada compra salió más cara? ¿Dónde, con qué, para qué, y cómo voy
// contra el tope?" La pantalla (📊 Análisis del detalle de la categoría) y el
// PDF leen ESTE objeto: ninguno de los dos suma nada por su cuenta.
//
// ⚠️ No hay otra cuenta de gasto. El valor de cada movimiento es
// `montoGastoReal` (gasto) o lo que entró si es un ingreso real (categoría de
// ingreso): lo mismo que el número grande del encabezado (`desglosarGasto`) y
// que `analizarCategoria`. Recargas, internos, ajustes, terceros, pagos de
// resumen y capital refinanciado valen 0 y quedan fuera de TODO indicador; se
// cuentan aparte (`resumen.registrados` vs `resumen.cantidad`).
// ⚠️ El mes de un movimiento es `fecha.slice(0, 7)`, la misma ventana de la
// pantalla de Categorías.
// ⚠️ Importes NOMINALES: nada se ajusta por inflación.
// ⚠️ Comparar el mes en curso: al MISMO DÍA (1–N) contra los meses de
// referencia cortados igual. Un mes completo contra uno a medias no compara.
// ⚠️ Meses ANTERIORES a la primera aparición de la categoría no son ceros: no
// votan en ningún promedio (`sinHistorial` en la serie). Después de la primera
// aparición, un mes sin movimientos sí es 0: la app ya registraba ese mes.
// Puro: no escribe nada, no lee Firestore.
import { montoGastoReal, esIngresoReal, desglosarGasto } from './gastoReal'
import { analizarCategoria, porFinalidad, movimientosParaClasificar } from './analisisCategoria'
import { variacion } from './comparacionMensual'
import { agruparPorComercio } from './recurrencia'
import { tilesPorMedioDePago } from './porMedio'
import { medioDePago } from './tiposComprobante'
import { estadoDeTope, topeDelMes } from './topes'
import { sumarMesesKey, mesLabelKey, mesCortoKey } from './fechasMes'
import { RECURRENCIAS, normalizarRecurrencia } from '../data/recurrencia'
import { OCASIONES, PENDIENTE, esOcasionValida } from '../data/ocasiones'
import { usaOcasion } from './ocasionConsumo'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100
const mesDe = (c) => String(c?.fecha || '').slice(0, 7)
const diaDe = (c) => Number(String(c?.fecha || '').slice(8, 10)) || 0

/** Cuántos movimientos hacen falta para decir algo de los hábitos. */
export const UMBRALES_ANALISIS = {
  minimoHabitos: 8,        // compras para hablar de días de la semana / frecuencia
  minimoComercios: 2,      // compras de un comercio para compararlo con otro mes
  cambioRelevante: 10,     // % de variación por debajo del cual "se mantuvo"
  concentracion: 60,       // % que juntan los 3 primeros comercios para decirlo
  mesesSerie: 12,
}

export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

/**
 * Una categoría de lo que ENTRA (sin gasto y con ingresos) se analiza por lo
 * que entró; todas las demás, por el gasto real. La misma regla del encabezado
 * del detalle (`esEntrada`).
 */
export function modoDeCategoria(movs = []) {
  const d = desglosarGasto(movs)
  return d.gasto === 0 && d.ingresos > 0 ? 'ingreso' : 'gasto'
}

/** El valor de un movimiento en el análisis: gasto real, o lo que entró. */
export const valorEnAnalisis = (c, modo = 'gasto') =>
  modo === 'ingreso' ? (esIngresoReal(c) ? num(c?.monto) : 0) : montoGastoReal(c)

const conValor = (movs, modo) => (movs || [])
  .map(c => ({ c, valor: valorEnAnalisis(c, modo) }))
  .filter(x => x.valor > 0)

const sumar = (xs) => r2(xs.reduce((s, x) => s + x.valor, 0))
const ticket = (total, n) => (n > 0 ? r2(total / n) : null)

/** Total y cantidad de una lista (opcionalmente cortada al día `dia`). */
function totalesDe(movs, modo, dia = null) {
  const xs = conValor(dia ? movs.filter(c => diaDe(c) <= dia) : movs, modo)
  const total = sumar(xs)
  return { total, cantidad: xs.length, ticket: ticket(total, xs.length) }
}

/**
 * Cuánto del cambio se explica por COMPRAR MÁS VECES y cuánto por que cada
 * compra salió más cara (la misma descomposición de ¿Qué cambió?):
 * Δ = (n₁−n₀)·t₀ + n₁·(t₁−t₀). Sin base anterior no se descompone.
 */
export function descomponerCambio(actual, previo) {
  if (!previo?.cantidad || !actual) return null
  const t0 = previo.total / previo.cantidad
  const t1 = actual.cantidad ? actual.total / actual.cantidad : 0
  const porCantidad = r2((actual.cantidad - previo.cantidad) * t0)
  const porTicket = r2(actual.cantidad * (t1 - t0))
  return { porCantidad, porTicket, delta: r2(actual.total - previo.total) }
}

function comparar(id, label, actual, ref, { meses = [], promedio = false } = {}) {
  const sinBase = !(ref?.total > 0)
  const pct = sinBase ? null : variacion(actual.total, ref.total)
  return {
    id, label, meses, promedio,
    actual, previo: ref,
    delta: sinBase ? null : r2(actual.total - ref.total),
    pct: pct == null ? null : Math.round(pct * 10) / 10,
    sinBase,
    // El "por qué" solo contra un mes (un promedio no tiene compras propias)
    descomposicion: !promedio && !sinBase ? descomponerCambio(actual, ref) : null,
  }
}

const promedioDe = (lista) => {
  if (!lista.length) return null
  const total = r2(lista.reduce((s, x) => s + x.total, 0) / lista.length)
  const cantidad = Math.round((lista.reduce((s, x) => s + x.cantidad, 0) / lista.length) * 10) / 10
  return { total, cantidad, ticket: cantidad > 0 ? r2(total / cantidad) : null }
}

/**
 * @param o.movs       los movimientos de la categoría en el período mirado (los
 *                     MISMOS del encabezado y de Uno por uno)
 * @param o.historial  los de la categoría en TODOS los meses (con el mismo
 *                     filtro de medio de la pantalla)
 * @param o.mes        'YYYY-MM' del período, o '' si no es un mes calendario
 *                     (todos los meses, un resumen de tarjeta): sin comparativa
 * @param o.hoy        Date (para saber si el mes está en curso)
 * @param o.cat        la categoría ({ value, tope, topes })
 * @param o.bloque     { id, nombre, icono, tope, topes, categorias: [values] } o null
 * @param o.historialBloque  los movimientos de las categorías del bloque, todos los meses
 * @param o.modo       'gasto' | 'ingreso'
 * @param o.conOcasion 🍽️ partir por ocasión de consumo (por defecto: si la
 *                     categoría la usa, `usaOcasion`)
 */
export function analisisCompletoDeCategoria({
  movs = [], historial = [], mes = '', hoy = new Date(), cat = null,
  bloque = null, historialBloque = [], modo = 'gasto', etiquetaPeriodo = '',
  conOcasion = null,
} = {}) {
  const U = UMBRALES_ANALISIS
  const mesHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const enCurso = !!mes && mes === mesHoy
  const dia = enCurso ? hoy.getDate() : null
  const diasMes = mes ? new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate() : null

  // ── Lo que hay en el período (el mismo conjunto del encabezado) ──
  const xs = conValor(movs, modo)
  const total = sumar(xs)
  const cantidad = xs.length
  const des = desglosarGasto(movs)
  const mayorX = xs.reduce((m, x) => (!m || x.valor > m.valor ? x : m), null)
  const porDia = {}
  xs.forEach(x => { const f = String(x.c.fecha || ''); if (f) porDia[f] = r2((porDia[f] || 0) + x.valor) })
  const diaMayor = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0] || null

  // ── La historia, mes por mes ──
  const porMes = {}
  ;(historial || []).forEach(c => { const k = mesDe(c); if (k) (porMes[k] = porMes[k] || []).push(c) })
  const primerMes = Object.keys(porMes).filter(k => conValor(porMes[k], modo).length).sort()[0] || null
  const tieneHistoria = (k) => !!primerMes && k >= primerMes
  const hasta = mes || mesHoy
  const serie = []
  for (let i = U.mesesSerie - 1; i >= 0; i--) {
    const k = sumarMesesKey(hasta, -i)
    const t = totalesDe(porMes[k] || [], modo)
    serie.push({
      mes: k, label: mesCortoKey(k, { anio: true }), ...t,
      parcial: k === mesHoy, sinHistorial: !tieneHistoria(k),
    })
  }

  // ── Comparativa (solo con un mes calendario) ──
  let comparativa = null
  if (mes) {
    const actual = enCurso ? totalesDe(porMes[mes] || [], modo, dia) : totalesDe(movs, modo)
    const ref = (k) => (tieneHistoria(k) ? totalesDe(porMes[k] || [], modo, dia) : null)
    const anteriores = (n) => Array.from({ length: n }, (_, i) => sumarMesesKey(mes, -(i + 1)))
      .filter(tieneHistoria)
    const kAnt = sumarMesesKey(mes, -1)
    const prom = (n) => {
      const ks = anteriores(n)
      return ks.length ? { ks, p: promedioDe(ks.map(k => ref(k))) } : null
    }
    const p3 = prom(3), p6 = prom(6)
    const corte = enCurso ? ` (1–${dia})` : ''
    comparativa = {
      enCurso, dia,
      lista: [
        ref(kAnt)
          ? comparar('anterior', `vs ${mesLabelKey(kAnt)}${corte}`, actual, ref(kAnt), { meses: [kAnt] })
          : { id: 'anterior', label: `vs ${mesLabelKey(kAnt)}`, actual, previo: null, sinBase: true, meses: [kAnt] },
        p3 && comparar('prom3', `vs promedio de ${p3.ks.length} ${p3.ks.length === 1 ? 'mes' : 'meses'}${corte}`,
          actual, p3.p, { meses: p3.ks, promedio: true }),
        p6 && p6.ks.length > (p3?.ks.length || 0) && comparar('prom6',
          `vs promedio de ${p6.ks.length} meses${corte}`, actual, p6.p, { meses: p6.ks, promedio: true }),
      ].filter(Boolean),
    }
  }
  const vsAnterior = comparativa?.lista.find(x => x.id === 'anterior' && !x.sinBase) || null

  // ── El promedio mensual, dicho con sus meses (v2.928.0) ──
  // Con un mes: los MISMOS meses del promedio más largo de la comparativa (al
  // mismo día si está en curso). Con todos los meses: los meses COMPLETOS desde
  // la primera aparición, sin el mes en curso. Un mes sin movimientos después de
  // la primera aparición cuenta como $0 — y se dice cuántos son y cuánto daría
  // sin ellos, porque "no hubo registros" no siempre es "no hubo gasto".
  const promedio = (() => {
    let ks, dCorte = null
    if (mes) {
      const largo = comparativa?.lista.filter(x => x.promedio).sort((x, y) => y.meses.length - x.meses.length)[0]
      if (!largo) return null
      ks = [...largo.meses]; dCorte = enCurso ? dia : null
    } else {
      if (!primerMes) return null
      ks = []
      for (let k = primerMes; k < mesHoy; k = sumarMesesKey(k, 1)) ks.push(k)
      if (!ks.length) return { valor: null, meses: [], soloMesEnCurso: true }
    }
    ks.sort()
    const totales = ks.map(k => totalesDe(porMes[k] || [], modo, dCorte).total)
    const conGasto = totales.filter(t => t > 0)
    return {
      valor: r2(totales.reduce((x, y) => x + y, 0) / ks.length),
      meses: ks, desde: ks[0], hasta: ks[ks.length - 1], cantidadMeses: ks.length,
      alDia: dCorte, excluyeMesEnCurso: !mes && ks[ks.length - 1] < mesHoy,
      sinMovimientos: totales.length - conGasto.length,
      soloConGasto: conGasto.length && conGasto.length < totales.length
        ? r2(conGasto.reduce((x, y) => x + y, 0) / conGasto.length) : null,
    }
  })()
  // ── 🍽️ Ocasión de consumo (v2.929.0): los MISMOS meses y cortes de arriba ──
  const ocasiones = modo === 'gasto' && (conOcasion ?? usaOcasion(cat))
    ? ocasionesDeLaCategoria({ movs, porMes, mes, enCurso, dia, total, comparativa, promedio, serie })
    : null

  const movsAnt = mes ? (porMes[sumarMesesKey(mes, -1)] || []).filter(c => !enCurso || diaDe(c) <= dia) : []
  const movsAct = mes && enCurso ? (porMes[mes] || []).filter(c => diaDe(c) <= dia) : movs

  // ── Por comercio (la MISMA agrupación de 🧮 Agrupados) ──
  const conV = (lista) => conValor(lista, modo).map(x => ({ ...x.c, _valor: x.valor }))
  const gruposAnt = new Map(agruparPorComercio(conV(movsAnt)).map(g => [g.clave, g]))
  const gruposAct = new Map(agruparPorComercio(conV(movsAct)).map(g => [g.clave, g]))
  // `agruparPorComercio` junta lo que no tiene nombre bajo "Sin nombre"
  const esSinComercio = (g) => g.clave === 'sin-nombre' || g.nombre === 'Sin nombre'
  const comercios = agruparPorComercio(conV(movs)).map(g => {
    const ant = gruposAnt.get(g.clave)
    const act = gruposAct.get(g.clave)
    const comparable = !!mes && (act?.cant || 0) + (ant?.cant || 0) >= U.minimoComercios
    return {
      clave: g.clave,
      nombre: esSinComercio(g) ? 'Sin comercio identificado' : g.nombre,
      sinComercio: esSinComercio(g),
      total: g.total, cantidad: g.cant, ticket: ticket(g.total, g.cant),
      pct: total > 0 ? Math.round((g.total / total) * 1000) / 10 : 0,
      anterior: ant ? ant.total : (mes ? 0 : null),
      delta: comparable ? r2((act?.total || 0) - (ant?.total || 0)) : null,
      pctCambio: comparable && ant?.total ? Math.round(variacion(act?.total || 0, ant.total) * 10) / 10 : null,
      nuevo: comparable && !ant,
      ids: g.movs.map(m => m.id),
    }
  })
  const top3 = comercios.slice(0, 3)
  const concentracionTop3 = total > 0 ? Math.round((top3.reduce((s, g) => s + g.total, 0) / total) * 100) : 0

  // ── Por medio de pago (los MISMOS tiles de arriba) ──
  const valorDe = (c) => valorEnAnalisis(c, modo)
  const mediosAnt = new Map(tilesPorMedioDePago(conV(movsAnt), valorDe).map(t => [t.id, t]))
  const mediosAct = new Map(tilesPorMedioDePago(conV(movsAct), valorDe).map(t => [t.id, t]))
  const medios = tilesPorMedioDePago(conV(movs), valorDe).map(t => {
    const ant = mediosAnt.get(t.id), act = mediosAct.get(t.id)
    return {
      id: t.id, label: t.label, icono: t.icono,
      total: t.monto, cantidad: t.cant, ticket: ticket(t.monto, t.cant),
      pct: total > 0 ? Math.round((t.monto / total) * 1000) / 10 : 0,
      delta: mes ? r2((act?.monto || 0) - (ant?.monto || 0)) : null,
      pctCambio: mes && ant?.monto ? Math.round(variacion(act?.monto || 0, ant.monto) * 10) / 10 : null,
      ids: conV(movs).filter(c => medioDePago(c).id === t.id).map(c => c.id),
    }
  })

  // ── Finalidad (la de siempre) y comportamiento: dos dimensiones aparte ──
  const finalidades = modo === 'gasto' ? porFinalidad(movs) : null
  // v2.928.0: los movimientos de cada casillero (también "sin clasificar"), con
  // la MISMA regla del reparto: para abrirlos, no para clasificarlos
  if (finalidades) {
    finalidades.ids = { sin: movimientosParaClasificar(movs, { finalidad: 'sin' }).map(c => c.id) }
    finalidades.filas.forEach(f => { finalidades.ids[f.id] = movimientosParaClasificar(movs, { finalidad: f.id }).map(c => c.id) })
  }
  const compAcc = {}
  let sinComportamiento = { cantidad: 0, total: 0, ids: [] }
  conValor(movs, modo).forEach(({ c, valor }) => {
    const id = normalizarRecurrencia(c.recurrencia)
    if (!id) {
      sinComportamiento = { cantidad: sinComportamiento.cantidad + 1, total: r2(sinComportamiento.total + valor),
                            ids: [...sinComportamiento.ids, c.id] }
      return
    }
    compAcc[id] = compAcc[id] || { cantidad: 0, total: 0, ids: [] }
    compAcc[id].cantidad += 1; compAcc[id].total = r2(compAcc[id].total + valor); compAcc[id].ids.push(c.id)
  })
  const comportamiento = {
    filas: RECURRENCIAS.filter(r => compAcc[r.id]).map(r => ({
      id: r.id, emoji: r.emoji, label: r.label, ...compAcc[r.id],
      pct: total > 0 ? Math.round((compAcc[r.id].total / total) * 100) : 0,
    })),
    sinClasificar: { ...sinComportamiento, pct: total > 0 ? Math.round((sinComportamiento.total / total) * 100) : 0 },
  }

  // ── Tramos (la regla de siempre: relativos al promedio de la categoría) ──
  const base = analizarCategoria(movs, { dias: mes ? (enCurso ? dia : diasMes) : 0 })
  const tramos = base.tramos.map(t => ({ ...t, ticket: ticket(t.total, t.cantidad) }))

  // ── Frecuencia y hábitos (solo con muestra suficiente) ──
  const dias = mes ? (enCurso ? dia : diasMes) : base.dias
  const semanas = dias > 0 ? dias / 7 : 0
  const porDiaSemana = DIAS_SEMANA.map((label, i) => ({ id: i, label, cantidad: 0, total: 0 }))
  xs.forEach(({ c, valor }) => {
    const f = String(c.fecha || '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return
    const d = new Date(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10))).getDay()
    porDiaSemana[d].cantidad += 1
    porDiaSemana[d].total = r2(porDiaSemana[d].total + valor)
  })
  const habitos = {
    suficiente: cantidad >= U.minimoHabitos,
    minimo: U.minimoHabitos,
    porSemana: semanas >= 1 ? Math.round((cantidad / semanas) * 10) / 10 : null,
    gastoPorSemana: semanas >= 1 ? r2(total / semanas) : null,
    dias,
    porDiaSemana,
    diaMasCompras: cantidad >= U.minimoHabitos ? [...porDiaSemana].sort((a, b) => b.cantidad - a.cantidad)[0] : null,
    diaMasPlata: cantidad >= U.minimoHabitos ? [...porDiaSemana].sort((a, b) => b.total - a.total)[0] : null,
  }

  // ── Tope (de la categoría y del bloque, por separado) y bloque ──
  let tope = null, topeBloque = null, enBloque = null
  if (mes && modo === 'gasto') {
    const tc = topeDelMes(cat, mes)
    if (tc > 0) tope = { ...estadoDeTope({ tope: tc, gastado: total }), de: 'categoria' }
    if (bloque) {
      const bloqueDelMes = (k, d = null) => {
        const acc = {}
        ;(historialBloque || []).forEach(c => {
          if (mesDe(c) !== k || (d && diaDe(c) > d)) return
          const v = montoGastoReal(c)
          if (v > 0) acc[c.categoria || 'otro'] = r2((acc[c.categoria || 'otro'] || 0) + v)
        })
        return acc
      }
      const ahora = bloqueDelMes(mes), antes = bloqueDelMes(sumarMesesKey(mes, -1), dia)
      const ahoraCorte = enCurso ? bloqueDelMes(mes, dia) : ahora
      const suma = (o) => r2(Object.values(o).reduce((s, v) => s + v, 0))
      const totalBloque = suma(ahora)
      const tb = topeDelMes(bloque, mes)
      if (tb > 0) topeBloque = { ...estadoDeTope({ tope: tb, gastado: totalBloque }), de: 'bloque' }
      if (totalBloque > 0) {
        const catV = cat?.value
        const pctAhora = Math.round(((ahoraCorte[catV] || 0) / (suma(ahoraCorte) || 1)) * 1000) / 10
        const sAntes = suma(antes)
        enBloque = {
          nombre: bloque.nombre, icono: bloque.icono || '', total: totalBloque,
          pct: Math.round(((ahora[catV] || 0) / totalBloque) * 1000) / 10,
          pctComparable: pctAhora,
          pctAntes: sAntes > 0 ? Math.round(((antes[catV] || 0) / sAntes) * 1000) / 10 : null,
          top: Object.entries(ahora).sort((a, b) => b[1] - a[1]).slice(0, 5)
            .map(([value, t]) => ({ value, total: t, pct: Math.round((t / totalBloque) * 1000) / 10, esEsta: value === catV })),
        }
      }
    }
  }

  const resumen = {
    total, cantidad, registrados: (movs || []).length,
    ticket: ticket(total, cantidad),
    mayor: mayorX ? { valor: mayorX.valor, id: mayorX.c.id, fecha: mayorX.c.fecha || '',
                      nombre: mayorX.c.nombre_real || mayorX.c.receptor || mayorX.c.emisor || mayorX.c.concepto || 'Movimiento' } : null,
    diaMayor: diaMayor && cantidad > 1 ? { fecha: diaMayor[0], total: diaMayor[1] } : null,
    // Promedio mensual con sus meses (ver `promedio` arriba)
    promedio,
    promedioMensual: promedio?.valor ?? null,
    excluidos: {
      internos: des.internos, terceros: des.terceros, refinanciado: des.refinanciado,
      ingresos: modo === 'gasto' ? des.ingresos : 0,
      cantidad: (movs || []).length - cantidad,
    },
  }

  const a = {
    modo, mes, etiquetaPeriodo: etiquetaPeriodo || (mes ? mesLabelKey(mes) : 'Todos los meses'),
    enCurso, dia, primerMes,
    resumen, comparativa, vsAnterior, serie, comercios, concentracionTop3, medios,
    finalidades, comportamiento, tramos, habitos, tope, topeBloque, enBloque, ocasiones,
  }
  a.conclusiones = conclusionesDeCategoria(a)
  return a
}

/** La ocasión de un movimiento para sumar: la guardada, o "pendiente". */
export const claveDeOcasion = (c) => (esOcasionValida(c?.ocasion) ? c.ocasion : PENDIENTE.id)

const pct1 = (v, de) => (de > 0 ? Math.round((v / de) * 1000) / 10 : 0)

/**
 * v2.929.0: 🍽️ el gasto de la categoría partido por OCASIÓN DE CONSUMO.
 *
 * ⚠️ Solo cuenta lo que una persona puso (`c.ocasion`). Lo que no tiene ocasión
 * va en "⏳ Pendiente" y lo marcado "❔ Sin identificar" en su renglón: los dos
 * SUMAN, así Σ renglones + pendiente = el gasto real de la categoría, exacto.
 * Las sugerencias no entran acá (se calculan al revisar, no son datos).
 * Compara con los MISMOS meses y el mismo corte al día que la comparativa de la
 * categoría; si la base tiene gasto pendiente de revisar se dice cuánto
 * (`pendienteEnBase`), porque ahí la ocasión puede estar escondida.
 */
function ocasionesDeLaCategoria({ movs, porMes, mes, enCurso, dia, total, comparativa, promedio, serie }) {
  const modo = 'gasto'
  const de = (lista, id) => (lista || []).filter(c => claveDeOcasion(c) === id)
  const corte = enCurso ? dia : null
  const delMes = (k, id) => totalesDe(de(porMes[k], id), modo, corte)
  const pendienteDeMes = (k) => ({ pend: delMes(k, PENDIENTE.id).total, todo: totalesDe(porMes[k] || [], modo, corte).total })

  const fila = (o) => {
    const xs = conValor(de(movs, o.id), modo)
    const t = sumar(xs)
    const actual = mes ? (enCurso ? delMes(mes, o.id) : totalesDe(de(movs, o.id), modo)) : null
    const comparaciones = (comparativa?.lista || []).map(x => {
      if (!x.previo) return { id: x.id, label: x.label, actual, previo: null, sinBase: true, meses: x.meses }
      const refs = x.meses.map(k => delMes(k, o.id))
      const ref = x.promedio ? promedioDe(refs) : refs[0]
      const base = x.meses.map(pendienteDeMes)
      const todo = base.reduce((s, b) => s + b.todo, 0)
      return { ...comparar(x.id, x.label, actual, ref, { meses: x.meses, promedio: x.promedio }),
               pendienteEnBase: pct1(base.reduce((s, b) => s + b.pend, 0), todo) }
    })
    const prom = promedio?.meses?.length
      ? { valor: r2(promedio.meses.reduce((s, k) => s + totalesDe(de(porMes[k], o.id), modo, promedio.alDia).total, 0) / promedio.meses.length),
          meses: promedio.meses, alDia: promedio.alDia }
      : null
    return {
      id: o.id, emoji: o.emoji, label: o.label,
      total: t, cantidad: xs.length, ticket: ticket(t, xs.length), pct: pct1(t, total),
      ids: xs.map(x => x.c.id),
      comparaciones,
      vsAnterior: comparaciones.find(x => x.id === 'anterior' && !x.sinBase) || null,
      promedio: prom,
      serie: serie.map(s => ({ mes: s.mes, label: s.label, parcial: s.parcial, sinHistorial: s.sinHistorial,
                               ...totalesDe(de(porMes[s.mes], o.id), modo) })),
    }
  }
  const todas = OCASIONES.map(fila)
  const pendiente = fila(PENDIENTE)
  // Se muestra la ocasión con gasto ahora, o con gasto en el mes anterior (bajó a 0)
  const filas = todas.filter(f => f.cantidad > 0 || f.vsAnterior || (f.comparaciones.find(x => x.id === 'anterior')?.previo?.total > 0))
  const sinIdentificar = todas.find(f => f.id === 'sin_identificar')
  const confirmadas = todas.filter(f => f.id !== 'sin_identificar')
  const identificado = sumar(confirmadas.map(f => ({ valor: f.total })))
  const cantIdentificado = confirmadas.reduce((s, f) => s + f.cantidad, 0)
  const suma = sumar([...todas, pendiente].map(f => ({ valor: f.total })))
  return {
    filas, pendiente, sinIdentificar,
    identificado: { total: identificado, cantidad: cantIdentificado, pct: pct1(identificado, total) },
    total, cuadra: Math.abs(suma - total) < 0.01,
    // la comparación del mes anterior, por ocasión, en una tabla corta
    hayComparacion: !!comparativa?.lista.some(x => x.id === 'anterior' && x.previo),
  }
}

const fmt = (v) => '$ ' + Math.round(num(v)).toLocaleString('es-AR')
const pc = (p) => `${p > 0 ? '+' : ''}${num(p).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`
const pa = (p) => `${num(p).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`

/**
 * Las conclusiones: reglas EXPLÍCITAS sobre los números de arriba. Cada una
 * trae su `id` (para las pruebas) y solo aparece si los datos la sostienen. Sin
 * base de comparación no hay "aumentó" ni porcentaje.
 */
export function conclusionesDeCategoria(a) {
  const out = []
  const U = UMBRALES_ANALISIS
  const v = a.vsAnterior
  const r = a.resumen
  if (!r.cantidad) {
    out.push({ id: 'sinMovimientos', tono: 'suave', texto: 'No hay movimientos que cuenten en este período.' })
    return out
  }
  if (a.mes && !v) {
    out.push({ id: 'sinBase', tono: 'suave', texto: 'Sin base anterior comparable: el mes pasado no hubo movimientos en esta categoría.' })
  }
  if (v) {
    const sube = v.pct > U.cambioRelevante, baja = v.pct < -U.cambioRelevante
    const cuando = a.enCurso ? ` (al mismo día, 1–${a.dia})` : ''
    if (!sube && !baja) {
      out.push({ id: 'estable', tono: 'suave', texto: `Se mantuvo parecido al mes anterior${cuando}: ${pc(v.pct)}.` })
    } else {
      const d = v.descomposicion
      const masCompras = v.actual.cantidad > v.previo.cantidad
      const menosCompras = v.actual.cantidad < v.previo.cantidad
      const ticketSube = (v.actual.ticket || 0) > (v.previo.ticket || 0)
      const verbo = sube ? 'aumentó' : 'bajó'
      let porque = ''
      if (d) {
        const pesoCant = Math.abs(d.porCantidad), pesoTicket = Math.abs(d.porTicket)
        const mismoSentido = (x) => Math.sign(x) === Math.sign(d.delta)
        if (pesoCant >= pesoTicket && mismoSentido(d.porCantidad)) {
          porque = masCompras ? ', principalmente porque hubo más compras' : ', principalmente porque hubo menos compras'
        } else if (mismoSentido(d.porTicket)) {
          porque = ticketSube ? ', principalmente porque cada compra salió más cara' : ', principalmente porque cada compra salió más barata'
        }
      }
      out.push({ id: sube ? 'aumento' : 'baja', tono: sube ? 'negativo' : 'positivo',
                 texto: `El gasto ${verbo} ${fmt(Math.abs(v.delta))} (${pc(v.pct)}) contra el mes anterior${cuando}${porque}.` })
      if (sube && menosCompras) out.push({ id: 'masCaroMenosVeces', tono: 'atencion', texto: 'El total aumentó, aunque la cantidad de compras bajó: cada compra fue más cara.' })
      if (baja && !menosCompras && v.actual.cantidad === v.previo.cantidad) out.push({ id: 'mismasComprasMenosPlata', tono: 'suave', texto: 'El gasto bajó con la misma cantidad de compras.' })
    }
    if (v.actual.ticket && v.previo.ticket) {
      const vt = variacion(v.actual.ticket, v.previo.ticket)
      if (Math.abs(vt) > U.cambioRelevante && !out.some(o => o.id === 'masCaroMenosVeces')) {
        out.push({ id: vt > 0 ? 'ticketSube' : 'ticketBaja', tono: 'suave',
                   texto: `El ticket promedio ${vt > 0 ? 'subió' : 'bajó'} de ${fmt(v.previo.ticket)} a ${fmt(v.actual.ticket)}.` })
      }
    }
  }
  const comerciosReales = a.comercios.filter(c => !c.sinComercio)
  if (comerciosReales.length >= 4 && a.concentracionTop3 >= U.concentracion) {
    out.push({ id: 'concentracion', tono: 'info', texto: `Tres comercios juntan el ${pa(a.concentracionTop3)} del gasto: ${a.comercios.slice(0, 3).map(c => c.nombre).join(', ')}.` })
  } else if (a.comercios[0] && a.comercios[0].pct >= 50 && r.cantidad >= 3) {
    out.push({ id: 'unComercio', tono: 'info', texto: `${a.comercios[0].nombre} es el ${pa(a.comercios[0].pct)} de lo que va en esta categoría.` })
  }
  if (a.medios.length > 1 && a.medios[0].pct >= 50) {
    out.push({ id: 'medioPrincipal', tono: 'info', texto: `${a.medios[0].label} es el ${pa(a.medios[0].pct)} del importe.` })
  }
  if (a.tope?.hay && a.tope.pct >= 100) {
    out.push({ id: 'topeSuperado', tono: 'negativo', texto: `Se pasó del tope de la categoría: ${fmt(a.tope.gastado)} de ${fmt(a.tope.tope)} (${pa(a.tope.pct)}).` })
  } else if (a.tope?.hay && a.tope.pct >= 80) {
    out.push({ id: 'topeCerca', tono: 'atencion', texto: `Va por el ${pa(a.tope.pct)} del tope de la categoría.` })
  }
  if (a.finalidades?.sinClasificar?.cantidad > 0 && a.finalidades.sinClasificar.pct >= 30) {
    out.push({ id: 'sinFinalidad', tono: 'atencion', texto: `El ${pa(a.finalidades.sinClasificar.pct)} del gasto todavía no tiene finalidad: los porcentajes por finalidad son parciales.` })
  }
  // v2.929.0: el reparto por ocasión con mucho sin revisar es parcial, y se dice
  if (a.ocasiones && a.ocasiones.pendiente.cantidad > 0 && a.ocasiones.pendiente.pct >= 30) {
    out.push({ id: 'ocasionPendiente', tono: 'atencion', texto: `El ${pa(a.ocasiones.pendiente.pct)} del gasto todavía no tiene ocasión de consumo revisada: el reparto por ocasión es parcial.` })
  }
  if (a.mes && r.cantidad < 3) {
    out.push({ id: 'pocosDatos', tono: 'suave', texto: 'Con tan pocos movimientos, las comparaciones son orientativas.' })
  }
  return out
}

/**
 * v2.928.0: de qué meses sale el promedio mensual, en palabras. Lo usan la
 * pantalla y el PDF: el número nunca va sin su período.
 */
export function textoDelPromedio(p) {
  if (!p || p.valor == null) return p?.soloMesEnCurso ? 'Solo hay datos del mes en curso, que no está completo' : 'Sin datos suficientes'
  const meses = p.cantidadMeses === 1 ? `1 mes (${mesLabelKey(p.desde)})` : `${p.cantidadMeses} meses (${mesLabelKey(p.desde)} a ${mesLabelKey(p.hasta)})`
  const corte = p.alDia ? `, cada uno del 1 al ${p.alDia}` : ', completos'
  const sin = p.sinMovimientos > 0
    ? ` · ${p.sinMovimientos} sin movimientos ${p.sinMovimientos === 1 ? 'cuenta' : 'cuentan'} como $0${p.soloConGasto != null ? ` (solo los meses con gasto: ${fmt(p.soloConGasto)})` : ''}`
    : ''
  return `${meses}${corte}${p.excluyeMesEnCurso ? ', sin el mes en curso' : ''}${sin}`
}
