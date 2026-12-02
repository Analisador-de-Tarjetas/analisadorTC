// src/utils/informes/ejecutivoTarjeta.js
//
// v3.25.0: 🧠 EL RESUMEN EJECUTIVO DE UNA TARJETA (o de todas juntas).
//
// ⚠️ EL PERÍODO ES EL RESUMEN DE CADA TARJETA: de su cierre anterior a su
// cierre, con sus fechas exactas (las corregidas en 📅 Cierres incluidas). No
// el mes calendario. "El resumen de diciembre" es el que VENCE en diciembre,
// como en toda la sección Tarjeta. Con todas las tarjetas, cada una aporta SU
// resumen de ese mes aunque cierren en días distintos.
//
// ⚠️ ACÁ NO SE CALCULA PLATA NUEVA. Cada número sale de la función que ya usa
// la pantalla de Tarjeta:
//   total / pagado / créditos / próximo resumen → `datosDeMes`
//   de qué está hecho (nuevas / arrastradas / FLEX / cargos) → `desgloseResumen`
//   los resúmenes anteriores y los que vienen → `historicoMensual`
//   deuda → `deudaPorCuotas` · fechas → `fechasDelResumen`
//   costo financiero por clase → `costoFinancieroDe` + `tipoDeCostoFinanciero`
//   cuánto cuesta pagar el mínimo → `calcularCostoDelMinimo` (Costo de tarjeta)
//   dólares → `dolaresDeLaTarjeta` · en qué se usó → `gastoPorCategoria`
//
// Puro. Lo dibuja `Analisis/tarjetas/ResumenEjecutivoTarjeta`.
import {
  datosDeMes, desgloseResumen, historicoMensual, deudaPorCuotas, cuotasDelGasto, pagoMinimoDe,
  esCargoFinanciero, sumarMeses, esRefiPlan, mesDelPago,
} from '../tarjetas'
import { fechasDelResumen, dolaresDeLaTarjeta } from '../tarjetaDolares'
import { costoFinancieroDe, tipoDeCostoFinanciero, TIPOS_COSTO_FINANCIERO } from './tarjetasInforme'
import { gastoPorCategoria, categoriasComparadas, variacion } from './comparar'
import { cambiosDelPeriodo } from './ejecutivo'
import { tasasDeTarjeta, calcularCostoDelMinimo } from '../costoTarjeta'
import { esRefinanciacion } from '../gastoReal'
import { estadoLimite } from '../limiteTarjeta'
import { mesLabelKey, mesCortoKey } from '../fechasMes'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])
const sumar = (xs, f) => r2(lista(xs).reduce((s, x) => s + num(f(x)), 0))
// Analisador: acá NO se registran pagos (la app analiza lo que se carga; ver utils/saldoTarjeta →
// impagoQuePasaAlProximo). Todo lo que en el Gestor salía de "lo pagado" —vencido sin cubrir el mínimo,
// pagado a medias, el resumen anterior sin pagar, pagos fuera de término, dólares vencidos sin pagar,
// "Pagado / Falta pagar"— acá no se evalúa ni se dice: sería decirle a alguien que debe lo que pagó.
// Lo que sale del propio resumen del banco (intereses, mora, FLEX, límite) sigue igual.
export const SIN_PAGOS = true
const REGLAS_DE_PAGOS = new Set(['impago', 'parcial', 'anteriorParcial', 'atraso', 'dolares'])

const PRIORIDAD_REC = { impago: 1, mora: 2, atraso: 3, flexEncadenado: 4, minimo: 5, financiacion: 6, limite: 7, arrastre: 8, comisiones: 9, sube: 10 }
const fechaDM = (f) => (f ? f.split('-').reverse().slice(0, 2).join('/') : '')
const diasEntre = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000)

export const SEMAFORO_TARJETA = {
  verde:    { id: 'verde',    icono: '🟢', label: 'En orden', tono: 'emerald' },
  amarillo: { id: 'amarillo', icono: '🟡', label: 'Atención', tono: 'amber' },
  rojo:     { id: 'rojo',     icono: '🔴', label: 'Alerta',   tono: 'rose' },
}

/** Las reglas del semáforo de una tarjeta: cada una con su fórmula y su umbral. */
export const REGLAS_TARJETA = [
  { id: 'impago',          color: 'rojo',     label: 'Vencido sin cubrir el mínimo', formula: 'después del vencimiento, pagado del resumen', umbral: '< mínimo (o $0 sin mínimo cargado)' },
  { id: 'mora',            color: 'rojo',     label: 'Intereses por mora', formula: 'punitorios en el resumen', umbral: '> $0' },
  { id: 'parcial',         color: 'amarillo', label: 'Resumen pagado a medias', formula: 'después del vencimiento, pagado < total (cubrió el mínimo)', umbral: 'falta > $0' },
  { id: 'anteriorParcial', color: 'amarillo', label: 'El resumen anterior no se pagó entero', formula: 'resumen anterior: total − pagado', umbral: '> $1' },
  { id: 'financiacion',    color: 'amarillo', label: 'Intereses de financiación', formula: 'intereses por pago parcial, FLEX o refinanciación en el resumen', umbral: '> $0' },
  { id: 'limite',          color: 'amarillo', label: 'Cerca del límite', formula: 'deuda ÷ límite', umbral: '≥ 80%' },
  { id: 'arrastre',        color: 'amarillo', label: 'Resumen hecho de cuotas viejas', formula: '(arrastradas + FLEX) ÷ total del resumen', umbral: '≥ 60%' },
  { id: 'cargaProxima',    color: 'amarillo', label: 'Próximo resumen pesado', formula: 'próximo resumen ÷ ingreso mensual de referencia', umbral: '≥ 30%' },
  { id: 'dolares',         color: 'amarillo', label: 'Dólares vencidos', formula: 'resúmenes en US$ vencidos sin pagar ni convertir', umbral: '≥ 1' },
  // v3.26.0
  { id: 'atraso',          color: 'amarillo', label: 'Pagos fuera de término', formula: 'de los últimos 6 resúmenes, los cubiertos (mínimo o total) después del vencimiento', umbral: '≥ 1' },
  { id: 'flexEncadenado',  color: 'amarillo', label: 'FLEX sobre FLEX', formula: 'planes FLEX tomados mientras otro FLEX seguía con cuotas', umbral: '≥ 1' },
]

const estadoDelResumen = ({ total, falta, cierre, vence, hoy }) => {
  if (!(total > 0)) return 'sinConsumos'
  if (!SIN_PAGOS && falta <= 0.009) return 'pagado'
  if (cierre && hoy <= cierre) return 'abierto'
  if (vence && hoy > vence) return 'vencido'
  return 'aPagar'
}
export const ESTADOS_RESUMEN = {
  sinConsumos: { label: 'Sin consumos', tono: 'gray' },
  pagado: { label: 'Pagado', tono: 'emerald' },
  abierto: { label: 'Todavía no cerró', tono: 'blue' },
  aPagar: { label: SIN_PAGOS ? 'Cerrado, por vencer' : 'Cerrado, a pagar', tono: 'amber' },
  vencido: SIN_PAGOS ? { label: 'Ya venció', tono: 'gray' } : { label: 'Vencido', tono: 'rose' },
}

/** Los números de UNA tarjeta para el resumen de `mes`. */
export function datosDeLaTarjeta(t, comprobantes = [], { mes, hoy, mesHoy, atras = 5 } = {}) {
  const comps = lista(comprobantes)
  const { cierre, vence } = fechasDelResumen(t, mes)
  const cierreAnterior = fechasDelResumen(t, sumarMeses(mes, -1)).cierre
  const d = datosDeMes(t, comps, mes)
  const dPrev = datosDeMes(t, comps, sumarMeses(mes, -1))
  const total = r2(d.totalEsteMes), pagado = r2(Math.min(num(d.saldadoEsteMes), total))
  const falta = r2(Math.max(0, total - num(d.saldadoEsteMes)))
  const comp = desgloseResumen(d.cuotasEsteMes)
  const gastos = comps.filter(c => c?.tipo === 'pago_tarjeta' && c.cuenta_origen_id === t.id)
  const hist = historicoMensual(gastos, { cuotasDe: (c) => cuotasDelGasto(c, t), mesActual: mes, atras, adelante: 6 })
  // Lo comprado en el ciclo de ESTE resumen (su primera cuota cae acá): consumo nuevo
  const delCiclo = (m) => gastos.filter(c => cuotasDelGasto(c, t)[0]?.mesVence === m)
  const ciclo = delCiclo(mes), cicloPrev = delCiclo(sumarMeses(mes, -1))
  // v3.26.0: un FLEX importado ("OPCION ELEGIDA") tampoco es consumo nuevo
  const consumo = ciclo.filter(c => !esCargoFinanciero(c) && !esRefinanciacion(c) && !esRefiPlan(c))
  // Costo financiero que cae en un resumen, por clase (prorrateado por cuota)
  const costosDe = (cuotas) => {
    const out = Object.fromEntries(TIPOS_COSTO_FINANCIERO.map(x => [x.id, 0]))
    lista(cuotas).forEach(q => {
      const c = costoFinancieroDe(q.comp, comps)
      if (!(c > 0)) return
      const parte = num(q.comp?.monto) > 0 ? c * num(q.montoCuota) / num(q.comp.monto) : c
      const k = tipoDeCostoFinanciero(q.comp)
      out[k] = r2(out[k] + Math.min(parte, num(q.montoCuota)))
    })
    return out
  }
  const costos = costosDe(d.cuotasEsteMes)

  // ── v3.26.0: 💸 lo que costó la tarjeta en los últimos 12 resúmenes ──
  const meses12 = Array.from({ length: 12 }, (_, i) => sumarMeses(mes, i - 11))
  const datosMes = Object.fromEntries(meses12.map(m => [m, m === mes ? d : datosDeMes(t, comps, m)]))
  const costoAnual = meses12.map(m => {
    const k = costosDe(datosMes[m].cuotasEsteMes)
    return { mes: m, ...k, total: r2(Object.values(k).reduce((a, v) => a + v, 0)) }
  })

  // ── v3.26.0: ⏰ ¿se pagó a tiempo? Los últimos 6 resúmenes ──
  const pagosDe = (m) => comps.filter(c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito) && c.cuenta_destino_id === t.id && mesDelPago(c) === m)
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
  const puntualidad = meses12.slice(-6).map(m => {
    const dm = datosMes[m]
    const tot = r2(dm.totalEsteMes)
    const f = fechasDelResumen(t, m)
    const min = pagoMinimoDe(t, m)
    const meta = min > 0 ? Math.min(min, tot) : tot      // lo que hay que cubrir para no caer en mora
    let acum = 0, cubierto = null
    const ps = pagosDe(m)
    for (const p of ps) { acum += num(p.monto); if (!cubierto && acum >= meta - 1) cubierto = String(p.fecha).slice(0, 10) }
    const pagado = r2(Math.min(num(dm.saldadoEsteMes), tot))
    const vencido = !!f.vence && !!hoy && hoy > f.vence
    const atraso = cubierto && f.vence ? Math.max(0, diasEntre(f.vence, cubierto)) : null
    const sig = m < mes ? costosDe(datosMes[sumarMeses(m, 1)]?.cuotasEsteMes || []).interes_mora : null
    const estado = !(tot > 0) ? 'sinConsumos'
      : cubierto ? (atraso > 0 ? 'tarde' : 'aTiempo')
      : vencido ? 'noCubierto' : 'pendiente'
    return { mes: m, label: mesLabelKey(m), vence: f.vence, total: tot, pagado, minimo: min, fechaCubierto: cubierto,
             atraso, estado, completo: pagado >= tot - 1, punitoriosDespues: sig, pagos: ps.length }
  })

  // ── v3.26.0: 🍊 FLEX / refinanciación ──
  const flexPlanes = gastos.filter(c => esRefiPlan(c)).map(c => {
    const qs = cuotasDelGasto(c, t)
    const n = Math.max(1, Math.round(num(c.cuotas)) || qs.length || 1)
    const interes = num(c.interes_total)
    const porCuota = interes > 0 ? interes / n : null
    const resto = qs.filter(q => q.mesVence > mes)
    const enEste = qs.filter(q => q.mesVence === mes)
    return {
      id: c.id, nombre: c.nombre_real || c.receptor || 'FLEX', fecha: String(c.fecha || '').slice(0, 10), monto: r2(c.monto), cuotas: n,
      primera: qs[0]?.mesVence || null, ultima: qs[qs.length - 1]?.mesVence || null,
      enEsteResumen: sumar(enEste, q => q.montoCuota), restante: sumar(resto, q => q.montoCuota), cuotasRestantes: resto.length,
      interes: interes > 0 ? r2(interes) : null, interesEsteResumen: porCuota != null ? r2(porCuota * enEste.length) : null,
      interesRestante: porCuota != null ? r2(porCuota * resto.length) : null,
      capital: num(c.capital_refinanciado) > 0 ? r2(c.capital_refinanciado) : null,
    }
  }).filter(f => f.ultima && f.ultima >= mes)
  const flex = {
    activos: flexPlanes.length,
    planes: flexPlanes.sort((a, b) => String(a.ultima).localeCompare(String(b.ultima))),
    enEsteResumen: sumar(flexPlanes, f => f.enEsteResumen),
    restante: sumar(flexPlanes, f => f.restante),
    interesEsteResumen: sumar(flexPlanes, f => f.interesEsteResumen),
    interesRestante: sumar(flexPlanes, f => f.interesRestante),
    sinDeclarar: flexPlanes.filter(f => f.interes == null).length,
    termina: flexPlanes.map(f => f.ultima).sort().pop() || null,
    // planes que se tomaron mientras otro FLEX todavía tenía cuotas
    encadenados: flexPlanes.filter(f => flexPlanes.some(o => o.id !== f.id && o.primera && f.primera && o.primera < f.primera && o.ultima >= f.primera)).length,
  }

  // ── v3.26.0: 📉 cuándo termina la deuda (con lo cargado, sin compras nuevas) ──
  let ultimaCuota = null
  gastos.forEach(c => cuotasDelGasto(c, t).forEach(q => { if (q.mesVence >= mes && (!ultimaCuota || q.mesVence > ultimaCuota)) ultimaCuota = q.mesVence }))
  // las 3 compras más grandes del ciclo
  const topCompras = [...consumo].sort((a, b) => num(b.monto) - num(a.monto)).slice(0, 3)
    .map(c => ({ id: c.id, nombre: c.nombre_real || c.receptor || 'Compra', monto: r2(c.monto), cuotas: Math.max(1, Math.round(num(c.cuotas)) || 1), fecha: String(c.fecha || '').slice(0, 10) }))
  // Cuándo se libera: lo que deja de cobrarse cuando termina cada plan
  const libera = {}
  gastos.forEach(c => {
    const qs = cuotasDelGasto(c, t)
    if (qs.length < 1 || num(c.cuotas) <= 1) return
    const ultimo = qs[qs.length - 1]
    if (!ultimo?.mesVence || ultimo.mesVence < mes) return
    const mk = sumarMeses(ultimo.mesVence, 1)
    ;(libera[mk] = libera[mk] || { monto: 0, planes: 0 })
    libera[mk].monto = r2(libera[mk].monto + num(ultimo.montoCuota)); libera[mk].planes += 1
  })
  const minimo = pagoMinimoDe(t, mes)
  const tasas = tasasDeTarjeta(t, mes)
  const costoMinimo = minimo > 0 && falta > minimo && num(tasas.tna) > 0
    ? calcularCostoDelMinimo({ total: falta, minimo, tasas }) : null
  const deuda = deudaPorCuotas(t, comps, mesHoy)
  // v3.26.0: el límite es un OBJETO (total, criterio, ajuste por lectura): la
  // MISMA cuenta que la card de la tarjeta (`estadoLimite`, con los datos de hoy)
  const lim = estadoLimite(t, mesHoy === mes ? d : datosDeMes(t, comps, mesHoy), deuda.total)
  const limite = lim.hayLimite ? lim.total : 0
  const usd = dolaresDeLaTarjeta(t, comps, hoy)
  return {
    id: t.id, nombre: t.nombre || 'Tarjeta', moneda: t.moneda || 'ARS',
    cierre, cierreAnterior, vence, total, pagado, falta, credito: r2(d.creditoEsteMes), minimo,
    estado: estadoDelResumen({ total, falta, cierre, vence, hoy }),
    diasParaVencer: vence && hoy ? diasEntre(hoy, vence) : null,
    composicion: { nuevas: r2(comp.nuevas.total), arrastradas: r2(comp.arrastradas.total), flex: r2(comp.flex.total), cargos: r2(comp.cargos.total), bruto: r2(comp.total) },
    anterior: { total: r2(dPrev.totalEsteMes), pagado: r2(Math.min(num(dPrev.saldadoEsteMes), num(dPrev.totalEsteMes))),
                falta: r2(Math.max(0, num(dPrev.totalEsteMes) - num(dPrev.saldadoEsteMes))) },
    proximo: { total: r2(d.totalProxMes), cicloAbierto: r2(d.comprasCicloTotal), credito: r2(d.creditoProxMes) },
    serie: hist.meses.map(m => ({ mes: m.mes, futuro: m.futuro, nuevas: r2(m.nuevas.total), arrastradas: r2(m.arrastradas.total),
      flex: r2(m.flex.total), cargos: r2(m.cargos.total), total: r2(m.total) })),
    consumo, ciclo, cicloPrev,
    costos, costoTotal: r2(Object.values(costos).reduce((s, v) => s + v, 0)),
    costoMinimo, tasas,
    libera,
    deuda: { total: r2(deuda.total), futuro: r2(deuda.futuro), cuotas: deuda.cuotas, planes: deuda.planes },
    limite, utilizacion: lim.hayLimite ? lim.pct : null,
    disponible: lim.hayLimite ? lim.disponible : null, usadoLimite: lim.hayLimite ? lim.usado : null,
    dolares: usd.hay ? { pendiente: usd.pendiente, vencidos: usd.resumenes.filter(r => r.estado === 'vencido').length,
                          aPagar: usd.resumenes.filter(r => r.estado === 'aPagar' || r.estado === 'antesDelCierre').map(r => ({ mes: r.mes, pendiente: r.pendiente, vence: r.vence })) } : null,
    cicloTotalApp: r2(datosDeMes(t, comps, sumarMeses(mes, -1)).comprasCicloTotal),
    costoAnual, puntualidad, flex, ultimaCuota, topCompras,
  }
}

function semaforoTarjeta(x, { ingresoMensual = null, fmt }) {
  const despuesDelVence = x.estado === 'vencido'
  const arr = x.total > 0 ? Math.round(((x.composicion.arrastradas + x.composicion.flex) / x.composicion.bruto || 0) * 1000) / 10 : null
  const carga = ingresoMensual > 0 ? Math.round((x.proximo.total / ingresoMensual) * 1000) / 10 : null
  const ev = {
    impago: () => ({ cumple: despuesDelVence && (x.minimo > 0 ? x.pagado < x.minimo - 1 : x.pagado <= 0), valor: fmt(x.pagado),
      texto: `Venció y se pagaron ${fmt(x.pagado)}${x.minimo > 0 ? ` de un mínimo de ${fmt(x.minimo)}` : ''}.` }),
    mora: () => ({ cumple: x.costos.interes_mora > 0, valor: fmt(x.costos.interes_mora), texto: `${fmt(x.costos.interes_mora)} de punitorios en el resumen.` }),
    parcial: () => ({ cumple: despuesDelVence && x.falta > 0 && !(x.minimo > 0 ? x.pagado < x.minimo - 1 : x.pagado <= 0), valor: fmt(x.falta),
      texto: `Quedaron ${fmt(x.falta)} sin pagar del resumen: se financian.` }),
    anteriorParcial: () => ({ cumple: x.anterior.falta > 1, valor: fmt(x.anterior.falta), texto: `Del resumen anterior quedaron ${fmt(x.anterior.falta)} sin pagar.` }),
    financiacion: () => ({ cumple: x.costos.interes_financiacion > 0, valor: fmt(x.costos.interes_financiacion), texto: `${fmt(x.costos.interes_financiacion)} de intereses de financiación en el resumen.` }),
    limite: () => x.utilizacion == null ? null : ({ cumple: x.utilizacion >= 80, valor: `${x.utilizacion}%`, texto: `Usa el ${x.utilizacion}% del límite.` }),
    arrastre: () => arr == null ? null : ({ cumple: arr >= 60, valor: `${arr}%`, texto: `El ${arr}% del resumen son cuotas de compras anteriores o FLEX.` }),
    cargaProxima: () => carga == null ? null : ({ cumple: carga >= 30, valor: `${carga}%`, texto: `El próximo resumen (${fmt(x.proximo.total)}) es el ${carga}% de un mes de ingresos.` }),
    dolares: () => x.dolares == null ? ({ cumple: false, valor: '—', texto: '' }) : ({ cumple: x.dolares.vencidos > 0, valor: String(x.dolares.vencidos), texto: `${x.dolares.vencidos} resumen(es) en dólares vencidos sin pagar.` }),
    atraso: () => {
      const tarde = lista(x.puntualidad).filter(p => p.estado === 'tarde' || p.estado === 'noCubierto')
      return { cumple: tarde.length > 0, valor: String(tarde.length),
        texto: `${tarde.length} de los últimos 6 resúmenes se cubrieron tarde o no se cubrieron (${tarde.map(p => p.estado === 'tarde' ? `${p.label}: ${p.atraso} día(s)` : `${p.label}: sin cubrir`).join(', ')}).` }
    },
    flexEncadenado: () => ({ cumple: num(x.flex?.encadenados) > 0, valor: String(x.flex?.encadenados || 0),
      texto: `${x.flex?.encadenados} plan(es) FLEX se tomaron mientras otro seguía activo: cada FLEX nuevo se suma a las cuotas de los anteriores.` }),
  }
  const reglas = REGLAS_TARJETA.filter(r => !(SIN_PAGOS && REGLAS_DE_PAGOS.has(r.id)))
    .map(r => { const e = ev[r.id](); return { ...r, evaluable: !!e, cumple: !!e?.cumple, valor: e ? e.valor : 'sin dato', texto: e?.texto || '' } })
  const motivos = reglas.filter(r => r.cumple).map(r => ({ id: r.id, color: r.color, texto: r.texto }))
  const color = motivos.some(m => m.color === 'rojo') ? 'rojo' : motivos.length ? 'amarillo' : 'verde'
  if (!motivos.length) motivos.push({ id: 'enOrden', color: 'verde', texto: SIN_PAGOS ? 'Sin intereses ni cargos de financiación y con margen en el límite.' : 'Sin intereses, sin atrasos y con margen en el límite.' })
  return { ...SEMAFORO_TARJETA[color], color, motivos, reglas }
}

/** Suma las de varias tarjetas (misma moneda), resumen por resumen. */
function juntar(xs) {
  if (xs.length === 1) return xs[0]
  const s = (f) => sumar(xs, f)
  const serie = {}
  xs.forEach(x => x.serie.forEach(m => {
    const a = (serie[m.mes] = serie[m.mes] || { mes: m.mes, futuro: m.futuro, nuevas: 0, arrastradas: 0, flex: 0, cargos: 0, total: 0 })
    ;['nuevas', 'arrastradas', 'flex', 'cargos', 'total'].forEach(k => { a[k] = r2(a[k] + m[k]) })
  }))
  const libera = {}
  xs.forEach(x => Object.entries(x.libera).forEach(([mk, v]) => {
    const a = (libera[mk] = libera[mk] || { monto: 0, planes: 0 }); a.monto = r2(a.monto + v.monto); a.planes += v.planes
  }))
  const limite = s(x => x.limite)
  const deudaTotal = s(x => x.deuda.total)
  const conLimite = xs.filter(x => x.limite > 0)
  return {
    id: 'todas', nombre: 'Todas las tarjetas', moneda: xs[0].moneda, varias: true,
    cierre: null, vence: xs.map(x => x.vence).filter(Boolean).sort()[0] || null,
    total: s(x => x.total), pagado: s(x => x.pagado), falta: s(x => x.falta), credito: s(x => x.credito), minimo: s(x => x.minimo),
    estado: xs.some(x => x.estado === 'vencido') ? 'vencido' : xs.some(x => x.estado === 'aPagar') ? 'aPagar'
      : xs.some(x => x.estado === 'abierto') ? 'abierto' : xs.every(x => x.estado === 'sinConsumos') ? 'sinConsumos' : 'pagado',
    diasParaVencer: (() => { const ds = xs.map(x => x.diasParaVencer).filter(v => Number.isFinite(v)); return ds.length ? Math.min(...ds) : null })(),
    composicion: Object.fromEntries(['nuevas', 'arrastradas', 'flex', 'cargos', 'bruto'].map(k => [k, s(x => x.composicion[k])])),
    anterior: { total: s(x => x.anterior.total), pagado: s(x => x.anterior.pagado), falta: s(x => x.anterior.falta) },
    proximo: { total: s(x => x.proximo.total), cicloAbierto: s(x => x.proximo.cicloAbierto), credito: s(x => x.proximo.credito) },
    serie: Object.values(serie).sort((a, b) => a.mes.localeCompare(b.mes)),
    consumo: xs.flatMap(x => x.consumo), ciclo: xs.flatMap(x => x.ciclo), cicloPrev: xs.flatMap(x => x.cicloPrev),
    costos: Object.fromEntries(TIPOS_COSTO_FINANCIERO.map(t => [t.id, s(x => x.costos[t.id])])),
    costoTotal: s(x => x.costoTotal),
    costoMinimo: xs.some(x => x.costoMinimo) ? { costo: s(x => x.costoMinimo?.costo), financiado: s(x => x.costoMinimo?.financiado) } : null,
    libera,
    deuda: { total: deudaTotal, futuro: s(x => x.deuda.futuro), cuotas: s(x => x.deuda.cuotas), planes: s(x => x.deuda.planes) },
    limite, utilizacion: conLimite.length === xs.length && limite > 0 ? Math.min(100, Math.round((s(x => x.usadoLimite) / limite) * 100)) : null,
    disponible: conLimite.length === xs.length && limite > 0 ? s(x => x.disponible) : null,
    dolares: xs.some(x => x.dolares) ? { pendiente: s(x => x.dolares?.pendiente), vencidos: s(x => x.dolares?.vencidos),
      aPagar: xs.flatMap(x => (x.dolares?.aPagar || []).map(a => ({ ...a, tarjeta: x.nombre }))) } : null,
    cicloTotalApp: s(x => x.cicloTotalApp),
    costoAnual: xs[0].costoAnual.map((m, i) => {
      const o = { mes: m.mes }
      ;[...TIPOS_COSTO_FINANCIERO.map(t => t.id), 'total'].forEach(k => { o[k] = s(x => x.costoAnual[i]?.[k]) })
      return o
    }),
    puntualidad: xs.flatMap(x => x.puntualidad.map(p => ({ ...p, tarjeta: x.nombre }))),
    flex: {
      activos: s(x => x.flex.activos), planes: xs.flatMap(x => x.flex.planes.map(f => ({ ...f, tarjeta: x.nombre }))),
      enEsteResumen: s(x => x.flex.enEsteResumen), restante: s(x => x.flex.restante),
      interesEsteResumen: s(x => x.flex.interesEsteResumen), interesRestante: s(x => x.flex.interesRestante),
      sinDeclarar: s(x => x.flex.sinDeclarar), encadenados: s(x => x.flex.encadenados),
      termina: xs.map(x => x.flex.termina).filter(Boolean).sort().pop() || null,
    },
    ultimaCuota: xs.map(x => x.ultimaCuota).filter(Boolean).sort().pop() || null,
    topCompras: xs.flatMap(x => x.topCompras.map(c => ({ ...c, tarjeta: x.nombre }))).sort((a, b) => b.monto - a.monto).slice(0, 3),
    porTarjeta: xs,
  }
}

/**
 * 🧠 LA LECTURA EJECUTIVA de una tarjeta (o de todas las de una moneda).
 * @param o.mes  el resumen ('YYYY-MM', el mes en que VENCE); por defecto el de hoy
 * @param o.ingresoMensual  referencia para "próximo resumen pesado" (opcional)
 */
export function lecturaDeTarjetas({ tarjetas = [], comprobantes = [], mes = null, hoy = '', ingresoMensual = null,
  nombreCategoria = (v) => v, claseDe = null, fmt = (v) => String(v), atras = 5 } = {}) {
  const ts = lista(tarjetas).filter(t => t?.tipo === 'tarjeta_credito')
  if (!ts.length) return null
  const mesHoy = (hoy || '').slice(0, 7)
  const mk = mes || mesHoy
  const porTarjeta = ts.map(t => datosDeLaTarjeta(t, comprobantes, { mes: mk, hoy, mesHoy, atras }))
  const x = juntar(porTarjeta)
  const fmtM = (v) => fmt(v)
  const situacion = x.varias
    ? (() => {   // todas: la PEOR de las tarjetas, con el nombre en cada motivo
        const sems = porTarjeta.map(t => ({ t, s: semaforoTarjeta(t, { ingresoMensual: null, fmt: fmtM }) }))
        const peor = sems.find(z => z.s.color === 'rojo') || sems.find(z => z.s.color === 'amarillo') || sems[0]
        const motivos = sems.flatMap(z => z.s.motivos.filter(m => m.id !== 'enOrden').map(m => ({ ...m, texto: `${z.t.nombre}: ${m.texto}` })))
        return { ...peor.s, motivos: motivos.length ? motivos : peor.s.motivos, reglas: peor.s.reglas, porTarjeta: sems.map(z => ({ id: z.t.id, nombre: z.t.nombre, color: z.s.color, icono: z.s.icono })) }
      })()
    : semaforoTarjeta(x, { ingresoMensual, fmt: fmtM })

  // ── En qué se usó (lo comprado en el ciclo) y qué cambió contra el anterior ──
  const porCat = gastoPorCategoria(x.consumo)
  const consumoTotal = sumar(porCat, c => c.total)
  const unPago = sumar(x.consumo.filter(c => num(c.cuotas) <= 1), c => c.monto)
  const enCuotas = sumar(x.consumo.filter(c => num(c.cuotas) > 1), c => c.monto)
  const consPrev = x.cicloPrev.filter(c => !esCargoFinanciero(c) && !esRefinanciacion(c) && !esRefiPlan(c))
  const cambios = cambiosDelPeriodo({ categorias: categoriasComparadas(x.consumo, consPrev), previas: gastoPorCategoria(consPrev),
    nombreCategoria, claseDe, totalGasto: consumoTotal })
  const cmpConsumo = variacion(consumoTotal, sumar(gastoPorCategoria(consPrev), c => c.total))
  const cmpTotal = variacion(x.total, x.anterior.total)
  const libera = Object.entries(x.libera).filter(([m2]) => m2 > mk).sort(([a], [b]) => a.localeCompare(b)).slice(0, 6)
    .map(([m2, v]) => ({ mes: m2, label: mesLabelKey(m2), monto: v.monto, planes: v.planes }))
  const label = mesLabelKey(mk)
  const est = ESTADOS_RESUMEN[x.estado]
  // v3.26.0: 💸 lo que costó la tarjeta en los últimos 12 resúmenes
  const anual = (() => {
    const meses = lista(x.costoAnual)
    const porTipo = Object.fromEntries(TIPOS_COSTO_FINANCIERO.map(t => [t.id, sumar(meses, m => m[t.id])]))
    const total = sumar(meses, m => m.total)
    const conCosto = meses.filter(m => m.total > 0).length
    return { meses: meses.map(m => ({ ...m, corto: mesCortoKey(m.mes, { mayus: true }), label: mesLabelKey(m.mes) })), porTipo, total,
      promedio: r2(total / Math.max(1, meses.length)), conCosto, desde: meses[0]?.mes || null }
  })()
  // 📉 cuándo termina la deuda (con lo cargado hoy, sin compras nuevas)
  const finDeuda = x.ultimaCuota ? { ultimoResumen: x.ultimaCuota, label: mesLabelKey(x.ultimaCuota), libreDesde: mesLabelKey(sumarMeses(x.ultimaCuota, 1)),
    meses: Math.max(0, (Number(x.ultimaCuota.slice(0, 4)) - Number(mk.slice(0, 4))) * 12 + Number(x.ultimaCuota.slice(5)) - Number(mk.slice(5))) } : null
  const pctIngreso = ingresoMensual > 0 && x.total > 0 ? Math.round((x.total / ingresoMensual) * 1000) / 10 : null

  // ── Diagnóstico ──
  const diag = []
  const vto = x.vence ? x.vence.split('-').reverse().slice(0, 2).join('/') : ''
  diag.push({ id: 'estado', tono: est.tono, texto:
    x.estado === 'sinConsumos' ? `El resumen de ${label} no tiene consumos.`
    : x.estado === 'pagado' ? `El resumen de ${label} (${fmt(x.total)}) está pagado.`
    : x.estado === 'abierto' ? `El resumen de ${label} todavía no cerró: por ahora suma ${fmt(x.total)}${x.varias ? '' : ` (cierra el ${x.cierre.split('-').reverse().slice(0, 2).join('/')})`}.`
    : SIN_PAGOS ? (x.estado === 'vencido'
        ? `El resumen de ${label} fue de ${fmt(x.total)} y venció el ${vto}.`
        : `El resumen de ${label} es de ${fmt(x.total)} y vence el ${vto}${x.diasParaVencer != null ? ` (en ${x.diasParaVencer} días)` : ''}${x.minimo > 0 ? `. Pago mínimo: ${fmt(x.minimo)}` : ''}.`)
    : x.estado === 'vencido' ? `El resumen de ${label} venció el ${vto} y faltan ${fmt(x.falta)} de ${fmt(x.total)}.`
    : `El resumen de ${label} es de ${fmt(x.total)}: pagado ${fmt(x.pagado)}, faltan ${fmt(x.falta)}; vence el ${vto}${x.diasParaVencer != null ? ` (en ${x.diasParaVencer} días)` : ''}.` })
  if (x.composicion.bruto > 0) {
    const partes = [['consumo nuevo', x.composicion.nuevas], ['cuotas de compras anteriores', x.composicion.arrastradas],
      ['FLEX', x.composicion.flex], ['intereses y cargos', x.composicion.cargos]].filter(([, v]) => v > 0)
    diag.push({ id: 'composicion', tono: 'gray', texto: `Está hecho de ${partes.map(([n, v]) => `${fmt(v)} de ${n}`).join(', ')}${x.credito > 0 ? `, menos ${fmt(x.credito)} de créditos` : ''}.` })
  }
  if (cmpTotal.hayBase && cmpTotal.relevante) {
    const sube = cambios.importantes.suben[0]
    diag.push({ id: 'cambio', tono: cmpTotal.delta > 0 ? 'amber' : 'emerald', texto:
      `${cmpTotal.delta > 0 ? 'Subió' : 'Bajó'} ${fmt(Math.abs(cmpTotal.delta))} contra el resumen anterior (${cmpTotal.pct > 0 ? '+' : ''}${cmpTotal.pct}%)${sube && cmpTotal.delta > 0 ? `; en compras, lo que más subió fue ${sube.nombre} (+${fmt(sube.delta)})` : ''}.` })
  }
  // v3.26.0: con el resumen pagado, la alerta es por lo que se COBRÓ en él (no hay deuda impaga)
  diag.push({ id: 'situacion', tono: situacion.tono, texto: x.estado === 'pagado' && situacion.color !== 'verde'
    ? `Situación de la tarjeta: ${situacion.label.toLowerCase()}, aunque el resumen esté pagado: es por lo que se cobró o pasó en él. ${situacion.motivos[0]?.texto || ''}`.trim()
    : `Situación de la tarjeta: ${situacion.label.toLowerCase()}. ${situacion.motivos[0]?.texto || ''}`.trim() })
  if (x.flex.activos > 0 && x.composicion.flex > 0) {
    diag.push({ id: 'flex', tono: 'amber', texto: `El FLEX es el ${Math.round((x.composicion.flex / Math.max(1, x.composicion.bruto)) * 100)}% del resumen: sin él serían ${fmt(Math.max(0, x.total - x.composicion.flex))}. Quedan ${fmt(x.flex.restante)} de FLEX hasta ${mesLabelKey(x.flex.termina)}.` })
  }
  if (x.proximo.total > 0 || libera.length) {
    const l = libera[0]
    diag.push({ id: 'viene', tono: 'blue', texto: `El próximo resumen ya tiene ${fmt(x.proximo.total)}${l ? `; en ${l.label} se liberan ${fmt(l.monto)} por mes porque terminan ${l.planes} plan(es)` : ''}${finDeuda ? `. Sin compras nuevas, la deuda termina con el resumen de ${finDeuda.label}` : ''}.` })
  }

  // ── Recomendaciones (problema → dato → recomendación) ──
  const recs = []
  const reg = (id) => situacion.reglas.find(r => r.id === id)
  if (reg('impago')?.cumple) recs.push({ id: 'impago', tono: 'rose', problema: 'El resumen venció sin cubrir el mínimo',
    evidencia: reg('impago').texto, accion: 'Pagar ya, como mínimo el pago mínimo: por debajo de eso corren punitorios por cada día.', impacto: null, horizonte: 'Hoy' })
  if (x.costos.interes_mora > 0) recs.push({ id: 'mora', tono: 'rose', problema: 'Se pagaron intereses por mora',
    evidencia: `${fmt(x.costos.interes_mora)} de punitorios en este resumen.`, accion: 'Pagar antes del vencimiento, aunque sea el mínimo.', impacto: `Hasta ${fmt(x.costos.interes_mora)} menos`, horizonte: 'Próximo vencimiento' })
  if (x.costoMinimo && x.estado !== 'pagado') recs.push({ id: 'minimo', tono: 'amber', problema: 'Pagar solo el mínimo sale caro',
    evidencia: `Pagando el mínimo (${fmt(x.minimo)}) se financian ${fmt(x.costoMinimo.financiado)} y cuesta unos ${fmt(x.costoMinimo.costo)} entre intereses, IVA y sellos (estimado con la tasa cargada).`,
    accion: 'Pagar el total del resumen; si no se puede, lo más que se pueda por encima del mínimo.', impacto: `${fmt(x.costoMinimo.costo)} menos`, horizonte: `Antes del ${vto}` })
  if (x.costos.interes_financiacion > 0) recs.push({ id: 'financiacion', tono: 'amber', problema: 'Se pagaron intereses de financiación',
    evidencia: `${fmt(x.costos.interes_financiacion)} en este resumen (pago parcial anterior, FLEX o refinanciación).`, accion: 'Pagar el total del resumen: lo que queda sin pagar genera intereses el mes siguiente.', impacto: `Hasta ${fmt(x.costos.interes_financiacion)} menos`, horizonte: 'Próximo resumen' })
  if (x.costos.comision > 0) recs.push({ id: 'comisiones', tono: 'amber', problema: 'Comisiones y seguros',
    evidencia: `${fmt(x.costos.comision)} en este resumen.`, accion: 'Revisar con el banco si se pueden dar de baja o bonificar (y evitar recargas con tarjeta).', impacto: `${fmt(x.costos.comision)} por resumen`, horizonte: 'Próximo resumen' })
  if (reg('limite')?.cumple) recs.push({ id: 'limite', tono: 'amber', problema: 'La tarjeta está cerca del límite',
    evidencia: `${reg('limite').texto} Disponible: ${fmt(x.disponible)}.`, accion: 'Evitar compras en cuotas nuevas hasta que se liberen planes.', impacto: libera[0] ? `En ${libera[0].label} se liberan ${fmt(libera[0].monto)}` : null, horizonte: 'Próximos meses' })
  if (reg('arrastre')?.cumple) recs.push({ id: 'arrastre', tono: 'amber', problema: 'El resumen es sobre todo pasado',
    evidencia: reg('arrastre').texto, accion: 'Antes de sumar cuotas nuevas, mirar cuándo terminan las que hay: cada plan nuevo se suma a este piso.', impacto: libera[0] ? `Baja ${fmt(libera[0].monto)} en ${libera[0].label}` : null, horizonte: 'Próximos meses' })
  // v3.26.0: ⏰ pagos fuera de término y 🍊 FLEX
  const tarde = lista(x.puntualidad).filter(p => p.estado === 'tarde')
  if (!SIN_PAGOS && tarde.length) {
    const ult = tarde[tarde.length - 1]
    recs.push({ id: 'atraso', tono: 'amber', problema: 'Hubo pagos fuera de término',
      evidencia: `${tarde.map(p => `${p.label}${p.tarjeta ? ` (${p.tarjeta})` : ''}: se cubrió el ${fechaDM(p.fechaCubierto)}, ${p.atraso} día(s) después del vencimiento${p.punitoriosDespues > 0 ? ` → ${fmt(p.punitoriosDespues)} de punitorios en el resumen siguiente` : ''}`).join('; ')}.`,
      accion: 'Pagar al menos el mínimo antes del vencimiento (o dejar un débito automático del mínimo): un día tarde ya genera punitorios.',
      impacto: ult.punitoriosDespues > 0 ? `${fmt(ult.punitoriosDespues)} por atraso` : null, horizonte: 'Próximo vencimiento' })
  }
  if (x.flex.encadenados > 0) recs.push({ id: 'flexEncadenado', tono: 'amber', problema: 'Se está refinanciando sobre lo refinanciado',
    evidencia: `${x.flex.activos} planes FLEX activos (${x.flex.encadenados} tomados mientras otro seguía): quedan ${fmt(x.flex.restante)}${x.flex.interesRestante > 0 ? `, de los cuales ${fmt(x.flex.interesRestante)} son intereses` : ''}.`,
    accion: 'Evitar un FLEX nuevo: cada uno suma cuotas al piso del resumen y alarga la deuda. Si hace falta, mejor uno solo y más corto.',
    impacto: `Termina en ${mesLabelKey(x.flex.termina)} si no se toma otro`, horizonte: 'Próximos resúmenes' })
  const subeNoEsencial = cambios.suben.find(c => c.clase === 'no_esencial' && c.importante)
  if (subeNoEsencial) recs.push({ id: `sube_${subeNoEsencial.categoria}`, tono: 'amber', problema: `${subeNoEsencial.nombre} subió con la tarjeta`,
    evidencia: `De ${fmt(subeNoEsencial.previo)} a ${fmt(subeNoEsencial.actual)} en el ciclo${subeNoEsencial.porque ? `: ${subeNoEsencial.porque}` : ''}.`,
    accion: 'Es lo primero para mirar del consumo nuevo.', impacto: `${fmt(subeNoEsencial.delta)}`, horizonte: 'Próximo ciclo' })

  // ── Plan de acción (concreto) ──
  const plan = []
  if (SIN_PAGOS) {
    // solo el resumen que todavía no venció: "tenés que pagar tanto, antes de tal día"
    ;(x.porTarjeta || [x]).filter(t => t.total > 0 && t.estado === 'aPagar').forEach(t => plan.push({ prioridad: 2, tipo: 'pagar',
      accion: `Tenés que pagar el resumen${x.varias ? ` de ${t.nombre}` : ''}${t.minimo > 0 ? ` (mínimo ${fmt(t.minimo)})` : ''}`, importe: t.total, cuando: t.vence }))
  } else {
  const tarjetasConFalta = (x.porTarjeta || [x]).filter(t => t.falta > 0 && t.estado !== 'abierto')
  tarjetasConFalta.forEach(t => plan.push({ prioridad: t.estado === 'vencido' ? 1 : 2, tipo: 'pagar',
    accion: `Pagar el total del resumen${x.varias ? ` de ${t.nombre}` : ''}${t.minimo > 0 ? ` (mínimo ${fmt(t.minimo)})` : ''}`, importe: t.falta, cuando: t.estado === 'vencido' ? 'ya' : t.vence }))
  }
  ;(x.dolares?.aPagar || []).forEach(a => plan.push({ prioridad: 3, tipo: 'pagar', accion: `Pagar en dólares el resumen de ${mesLabelKey(a.mes)}${a.tarjeta ? ` (${a.tarjeta})` : ''} para no pagar conversión ni percepción`,
    importe: a.pendiente, moneda: 'USD', cuando: a.vence }))
  ;(x.porTarjeta || [x]).filter(t => t.estado !== 'sinConsumos' && t.estado !== 'pagado' && t.minimo <= 0 && t.estado !== 'abierto')
    .forEach(t => plan.push({ prioridad: 4, tipo: 'cargar', accion: `Cargar el pago mínimo${x.varias ? ` de ${t.nombre}` : ''} (para saber cuánto cuesta no pagar el total)`, importe: null, cuando: 'con el resumen' }))
  if (x.flex.sinDeclarar > 0) plan.push({ prioridad: 4, tipo: 'cargar', accion: `Declarar el capital de ${x.flex.sinDeclarar} FLEX (🍊 FLEX → declarar) para saber cuánto es interés`, importe: null, cuando: 'cuando puedas' })
  if (!x.varias && !(x.limite > 0)) plan.push({ prioridad: 7, tipo: 'cargar', accion: 'Cargar el límite de la tarjeta (para medir qué tan usada está)', importe: null, cuando: 'cuando puedas', limite: true })
  if (x.proximo.total > 0) plan.push({ prioridad: 5, tipo: 'separar', accion: `Separar el próximo resumen (${mesLabelKey(sumarMeses(mk, 1))}): ya tiene ${fmt(x.proximo.total)} en cuotas`, importe: x.proximo.total, cuando: 'al cobrar' })
  if (reg('limite')?.cumple || reg('arrastre')?.cumple) plan.push({ prioridad: 6, tipo: 'frenar', accion: 'No sumar compras en cuotas nuevas hasta que terminen planes', importe: null, cuando: libera[0] ? `hasta ${libera[0].label}` : 'por ahora' })
  const planOrdenado = plan.sort((a, b) => a.prioridad - b.prioridad).slice(0, 8).map((p, i) => ({ ...p, orden: i + 1, importe: p.importe == null ? null : r2(p.importe) }))

  // ── Verificación contra la pantalla de Tarjeta ──
  const ctl = (id, indicador, valor, { contra = null, tipo, fuente, donde }) => ({ id, indicador, valor: r2(valor), contra: contra == null ? null : r2(contra), tipo, fuente, donde,
    estado: contra == null ? (tipo === 'independiente' ? 'sinDato' : 'ok') : Math.abs(r2(valor) - r2(contra)) <= 0.01 ? 'ok' : 'difiere' })
  const proxSerie = x.serie.find(m => m.mes === sumarMeses(mk, 1))
  const controles = [
    ctl('total', 'Total del resumen', x.total, { tipo: 'misma', fuente: 'datosDeMes', donde: 'Tarjeta → la tarjeta → número grande del resumen' }),
    ctl('composicion', 'Partes del resumen − créditos = total', Math.max(0, x.composicion.bruto - x.credito), { contra: x.total, tipo: 'identidad', fuente: 'desgloseResumen', donde: '—' }),
    ctl('falta', 'Falta = total − pagado', x.falta, { contra: Math.max(0, x.total - x.pagado), tipo: 'identidad', fuente: 'datosDeMes', donde: '—' }),
    ctl('ciclo', 'Compras del ciclo', sumar(x.ciclo, c => c.monto), { contra: x.cicloTotalApp, tipo: 'independiente', fuente: 'comprasCicloTotal de la tarjeta', donde: 'Tarjeta → Movimientos, ese ciclo' }),
    ctl('proximo', 'Próximo resumen', x.proximo.total, { contra: proxSerie ? Math.max(0, proxSerie.total - x.proximo.credito) : (x.proximo.total > 0 ? 0 : null), tipo: 'independiente', fuente: 'histórico mes a mes (armado aparte)', donde: 'Tarjeta → ⋯ Más → Histórico' }),
    ctl('deuda', 'Deuda', x.deuda.total, { tipo: 'misma', fuente: 'deudaPorCuotas', donde: 'Tarjeta → la tarjeta → Deuda' }),
  ]
  const difieren = controles.filter(c => c.estado === 'difiere').length

  const calidad = []
  if ((x.porTarjeta || [x]).some(t => t.estado !== 'sinConsumos' && t.minimo <= 0)) calidad.push({ id: 'sinMinimo', texto: 'Falta cargar el pago mínimo: sin él no se puede estimar cuánto cuesta no pagar el total.' })
  if ((x.porTarjeta || [x]).some(t => !(num(t.tasas?.tna) > 0))) calidad.push({ id: 'sinTasa', texto: 'Sin tasa de financiación cargada (Costo de tarjeta): el costo del mínimo no se estima.' })
  if (x.flex.sinDeclarar > 0) calidad.push({ id: 'flexSinDeclarar', texto: `${x.flex.sinDeclarar} FLEX sin el capital declarado: no se sabe cuánto de esas cuotas es interés.` })
  if (x.limite <= 0) calidad.push({ id: 'sinLimite', texto: 'Sin límite cargado: no se puede medir qué tanto está usada.' })
  if (x.costos.otro > 0) calidad.push({ id: 'cargosSinIdentificar', texto: `${fmt(x.costos.otro)} de cargos que no dicen qué son: quedan como "sin identificar".` })

  return {
    titulo: x.varias ? 'Todas las tarjetas' : x.nombre, varias: !!x.varias, moneda: x.moneda,
    mes: mk, mesLabel: label, mesAnterior: sumarMeses(mk, -1), mesProximo: sumarMeses(mk, 1),
    resumen: { estado: x.estado, estadoLabel: est.label, estadoTono: est.tono, total: x.total, pagado: x.pagado, falta: x.falta,
      minimo: x.minimo, credito: x.credito, cierre: x.cierre, cierreAnterior: x.cierreAnterior || null, vence: x.vence, diasParaVencer: x.diasParaVencer, cmp: cmpTotal },
    composicion: x.composicion,
    situacion,
    diagnostico: diag.slice(0, 5),
    serie: x.serie.map(m => ({ ...m, corto: mesCortoKey(m.mes, { mayus: true }), label: mesLabelKey(m.mes), esActual: m.mes === mk })),
    consumo: { total: consumoTotal, cantidad: x.consumo.length, unPago, enCuotas, cmp: cmpConsumo,
      porCategoria: porCat.slice(0, 8).map(c => ({ ...c, nombre: nombreCategoria(c.categoria) })) },
    cambios,
    costos: Object.entries(x.costos).filter(([, v]) => v > 0).map(([id, monto]) => ({ id, monto })), costoTotal: x.costoTotal,
    costoMinimo: x.costoMinimo,
    deuda: x.deuda, limite: x.limite, utilizacion: x.utilizacion, disponible: x.disponible,
    proximo: { ...x.proximo, label: mesLabelKey(sumarMeses(mk, 1)) },
    libera,
    dolares: x.dolares,
    porTarjeta: x.varias ? x.porTarjeta.map(t => ({ id: t.id, nombre: t.nombre, total: t.total, falta: t.falta, estado: t.estado, vence: t.vence,
      deuda: t.deuda.total, utilizacion: t.utilizacion, color: situacion.porTarjeta?.find(p => p.id === t.id) })) : null,
    flex: x.flex, puntualidad: x.puntualidad, anual, finDeuda, pctIngreso, ingresoMensual: ingresoMensual || null,
    topCompras: x.topCompras,
    // por importancia: lo que cuesta plata por día primero, lo informativo al final
    recomendaciones: recs.map(r0 => ({ ...r0, prioridad: PRIORIDAD_REC[r0.id.startsWith('sube_') ? 'sube' : r0.id] || 99 }))
      .sort((a, b) => a.prioridad - b.prioridad).slice(0, 5),
    plan: planOrdenado,
    verificacion: { controles, difieren, ok: !difieren, resumen: difieren ? `${difieren} número(s) no coinciden: mirá cuáles abajo.` : 'Todos los controles cierran.' },
    calidad,
  }
}
