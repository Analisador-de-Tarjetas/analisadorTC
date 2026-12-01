// src/utils/desglose.js
//
// v2.689.0: LAS CLAVES DE LOS DESGLOSES DE MOVIMIENTOS, EN UN SOLO LUGAR.
//
// Cada vista del desglose agrupa los movimientos por algo distinto: el medio
// con que se pagó, el tipo de ingreso, la categoría, quién lo mandó. Ahora
// además cada renglón se compara con los meses de antes, así que la MISMA regla
// tiene que servir para este mes (la lista) y para los anteriores (la
// comparación). Si la lista agrupara con una regla y la comparación con otra,
// el renglón diría "$400.000" y su chip compararía otro número.
//
// Funciones puras: lo que depende del hogar (`claseDe`, `labelCategoria`, el
// diccionario de clases) entra por parámetro.
import { medioDeEgreso } from './porMedio'
import { esEntradaDeRecarga } from './recargas'
import { ajusteEsCorreccion } from './flujo'
import { categoriasPorMes } from './informes/bloquesMes'
import { variacion } from './informes/comparar' // v2.844.0
import { sumarMesesKey } from './fechasMes' // v2.848.0
import { cuotasDelGasto } from './tarjetas' // v2.901.0

const esUSD = (c) => c?.moneda === 'USD'
const monto = (c) => Number(c?.monto) || 0

/** 💳 Con qué pagué: el medio, y los tipos propios por su nombre (`otro:Retención IIBB`). */
export function claveMedioEgreso(c) {
  if (esUSD(c)) return null
  const medio = medioDeEgreso(c)
  if (!medio) return null
  return medio === 'otro' ? `otro:${(c.tipo_personalizado || '').trim() || 'Sin nombre'}` : medio
}

/**
 * v2.900.0: 🏷️ EL GASTO CON TARJETA DEL MES — la MISMA regla que el bloque
 * "Con tarjeta" de Movimientos (`pago_tarjeta`, sin internas, en pesos). La
 * usan el total, su comparación con los meses de atrás y el desglose por
 * categoría y por plan de cuotas: tres vistas, una regla.
 */
export const esGastoConTarjeta = (c) => !!c && c.tipo === 'pago_tarjeta' && !c.interna && !esUSD(c)
export const claveGastoConTarjeta = (c) => (esGastoConTarjeta(c) ? 'tarjeta' : null)
export const claveCategoriaConTarjeta = (c) => (esGastoConTarjeta(c) ? (c.categoria || 'otro') : null)
/** En cuántas cuotas se compró (Plan Z: entra en 1, como la cobra el banco). */
export const cuotasDeLaCompra = (c) => Math.max(1, Math.round(Number(c?.cuotas) || 1))
export const clavePlanConTarjeta = (c) => (esGastoConTarjeta(c) ? `plan:${cuotasDeLaCompra(c)}` : null)

/**
 * Qué se compró con tarjeta: por categoría y por plan de cuotas. Las dos
 * listas suman EXACTO `total` (el número del bloque). `porMes` de un plan es
 * lo que esas compras van a pedir por mes (monto ÷ cuotas): informa, no es lo
 * que vence este mes — eso lo dice la tarjeta.
 */
export function desgloseGastoConTarjeta(comprobantes = []) {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
  const porCat = {}, porPlan = {}
  let total = 0, cantidad = 0
  ;(comprobantes || []).forEach(c => {
    if (!esGastoConTarjeta(c)) return
    const m = monto(c)
    if (!m) return
    total += m; cantidad += 1
    const cat = claveCategoriaConTarjeta(c)
    const a = porCat[cat] || (porCat[cat] = { id: cat, monto: 0, cantidad: 0 })
    a.monto += m; a.cantidad += 1
    const n = cuotasDeLaCompra(c)
    const k = `plan:${n}`
    const b = porPlan[k] || (porPlan[k] = { id: k, cuotas: n, monto: 0, cantidad: 0, porMes: 0 })
    b.monto += m; b.cantidad += 1; b.porMes += m / n
  })
  const limpio = (x) => ({ ...x, monto: r2(x.monto), ...(x.porMes != null ? { porMes: r2(x.porMes) } : {}) })
  return {
    total: r2(total), cantidad,
    porCategoria: Object.values(porCat).map(limpio).sort((a, b) => b.monto - a.monto),
    porPlan: Object.values(porPlan).map(limpio).sort((a, b) => a.cuotas - b.cuotas),
  }
}

/**
 * v2.901.0: 🗓️ CUÁNDO SE PAGA lo que se compró con tarjeta: cuota por cuota,
 * en el resumen donde cae cada una (`cuotasDelGasto`, la regla de toda la capa
 * de tarjetas: cierre, ⏭️/⏮️, salteadas). Sin esto el bloque decía "se paga
 * en noviembre" al lado del precio entero, y parecía que todo vencía junto.
 *
 * Por resumen: lo que entra de compras en 1 pago y lo que entra de cuotas.
 * La suma de los meses = el total del bloque, salvo cuotas que ya figuran
 * pagadas (`yaPagadas`, se dice aparte, no se esconde).
 * @param tarjetaDe (id) => la cuenta de la tarjeta (con su día de cierre)
 */
export function calendarioDeCuotas(comprobantes = [], { tarjetaDe = () => null } = {}) {
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
  const meses = {}
  let total = 0, enCalendario = 0
  ;(comprobantes || []).forEach(c => {
    if (!esGastoConTarjeta(c) || !monto(c)) return
    total += monto(c)
    const unPago = cuotasDeLaCompra(c) === 1
    cuotasDelGasto(c, tarjetaDe(c.cuenta_origen_id)).forEach(q => {
      if (!q?.mesVence) return
      const m = meses[q.mesVence] || (meses[q.mesVence] = { mes: q.mesVence, total: 0, unPago: 0, cuotas: 0, compras: 0 })
      const v = Number(q.montoCuota) || 0
      m.total += v; enCalendario += v; m.compras += 1
      if (unPago) m.unPago += v; else m.cuotas += v
    })
  })
  const lista = Object.values(meses).sort((a, b) => a.mes.localeCompare(b.mes))
    .map(m => ({ ...m, total: r2(m.total), unPago: r2(m.unPago), cuotas: r2(m.cuotas) }))
  // Los centavos de redondear cada mes van al último (como la última cuota de
  // un plan): así la suma de los meses da exacto, no un centavo de más.
  const sobra = r2(r2(enCalendario) - lista.reduce((s, m) => s + m.total, 0))
  if (lista.length && sobra) {
    const u = lista[lista.length - 1]
    u.total = r2(u.total + sobra)
    if (u.cuotas) u.cuotas = r2(u.cuotas + sobra); else u.unPago = r2(u.unPago + sobra)
  }
  const yaPagadas = r2(total - enCalendario)
  return { meses: lista, total: r2(total), yaPagadas: Math.abs(yaPagadas) >= 1 ? yaPagadas : 0 }
}

/**
 * v2.902.0: las mismas dos partes de "Cuándo se paga" para TODOS los meses,
 * para compararlas con `compararPor`: por cada mes de compra, lo que entra en
 * su PRIMER resumen (`primero`) y lo que queda para los siguientes
 * (`despues`). Cada pieza lleva la fecha de su compra, así el corte "al mismo
 * día" del mes en curso es el de siempre. El primer resumen de un mes es el
 * más temprano de TODAS sus compras (como el renglón del bloque).
 * @returns [{ fecha, monto, cuando: 'primero' | 'despues' }]
 */
export function piezasDeCuandoSePaga(comprobantes = [], { tarjetaDe = () => null } = {}) {
  const porMes = {}
  ;(comprobantes || []).forEach(c => {
    if (!esGastoConTarjeta(c) || !monto(c)) return
    const mk = String(c.fecha || '').slice(0, 7)
    if (!mk) return
    const qs = cuotasDelGasto(c, tarjetaDe(c.cuenta_origen_id)).filter(q => q?.mesVence)
    ;(porMes[mk] || (porMes[mk] = [])).push({ c, qs })
  })
  const out = []
  Object.values(porMes).forEach(lista => {
    const primero = lista.flatMap(x => x.qs.map(q => q.mesVence)).sort()[0]
    lista.forEach(({ c, qs }) => qs.forEach(q => out.push({
      fecha: c.fecha, monto: Number(q.montoCuota) || 0, cuando: q.mesVence === primero ? 'primero' : 'despues',
    })))
  })
  return out
}

/**
 * 💼 Qué tipo de ingreso. Las recargas NO son ingreso (v2.676.0) y los
 * rendimientos van en su propio renglón, así que acá no entran.
 */
export function claveClaseIngreso(c, { claseDe, dicc = null }) {
  if (esUSD(c)) return null
  if (c.tipo === 'transferencia_recibida' && (!c.interna || c.recarga_id)) {
    return esEntradaDeRecarga(c, dicc) ? null : claseDe(c)
  }
  if (c.tipo === 'otro' && c.es_ingreso && !c.interna && !c.rendimiento && !ajusteEsCorreccion(c)) return 'otro'
  return null
}

/**
 * v2.842.0: 💰/💸 a qué TILE suma un movimiento (Ingresos / Egresos), con las
 * MISMAS reglas que el tile: ingresos = la clase de ingreso + rendimientos;
 * egresos = el medio de salida. Para comparar el tile contra los meses de atrás.
 */
export function claveFlujoDelMes(c, { claseDe, dicc = null }) {
  if (esUSD(c)) return null
  if (claveClaseIngreso(c, { claseDe, dicc }) || c.rendimiento) return 'ingresos'
  if (claveMedioEgreso(c)) return 'egresos'
  return null
}

/** ¿Entra en "De qué" / "De quién"? Con los rendimientos, sin las recargas. */
export function esIngresoDelDesglose(c, dicc = null) {
  if (esUSD(c) || !monto(c)) return false
  const es = c.rendimiento
    || (c.tipo === 'transferencia_recibida' && (!c.interna || c.recarga_id))
    || (c.tipo === 'otro' && c.es_ingreso && !c.interna && !ajusteEsCorreccion(c))
  return !!es && !esEntradaDeRecarga(c, dicc)
}

/** 🏷️ De qué: la categoría, por su nombre (es lo que muestra la lista). */
export function claveCategoriaIngreso(c, { labelCategoria, dicc = null }) {
  if (!esIngresoDelDesglose(c, dicc)) return null
  return labelCategoria(c.categoria) || '🏷️ Sin categoría'
}

/** 👤 De quién. */
export function claveEmisorIngreso(c, { dicc = null } = {}) {
  if (!esIngresoDelDesglose(c, dicc)) return null
  return (c.emisor || '').trim() || 'Sin nombre'
}

/** Suma los montos por la clave; los que dan `null` no entran. */
export function sumarPor(movimientos = [], clave) {
  const acc = {}
  movimientos.forEach(c => {
    const k = clave(c)
    if (k == null) return
    acc[k] = (acc[k] || 0) + monto(c)
  })
  return acc
}

/**
 * La comparación de cada clave contra los meses de atrás, con el mismo formato
 * que la de categorías (`categoriasPorMes`): chips, promedio y serie.
 *
 * ⚠️ Con el mes en curso se corta al MISMO día en todos los meses: 15 días
 * contra meses enteros es la comparación que siempre dice "bajaste".
 */
// v2.848.0: `sinCortar(c)` = los movimientos de un ingreso marcado ✅ Terminó.
// Esos NO se cortan al día en los meses anteriores: se comparan enteros. Cada
// fila dice contra qué quedó (`ajuste`: 'entero' si todo lo suyo del mes
// anterior va entero, 'mixto' si se mezclan, null si es al mismo día), para
// que el rótulo del chip no diga "del 1 al 7" sobre algo que no lo es.
export function compararPor({ movimientos = [], clave, hasta, cortarAlDia = null, meses = 6, sinCortar = null }) {
  if (!hasta) return null
  const anterior = sumarMesesKey(hasta, -1)
  const delMes = {}
  const ajuste = {}
  movimientos.forEach(c => {
    const f = String(c?.fecha || '')
    const mk = f.slice(0, 7)
    if (!mk) return
    const entero = !!(cortarAlDia && sinCortar && mk < hasta && sinCortar(c))
    if (cortarAlDia && sinCortar && mk === anterior) {
      const k = clave(c)
      if (k != null) {
        const a = ajuste[k] || (ajuste[k] = { entero: 0, cortado: 0 })
        if (entero) a.entero++; else a.cortado++
      }
    }
    if (cortarAlDia && !entero && Number(f.slice(8, 10)) > cortarAlDia) return
    ;(delMes[mk] = delMes[mk] || []).push(c)
  })
  const porMes = {}
  const claves = new Set()
  Object.entries(delMes).forEach(([mk, lista]) => {
    porMes[mk] = sumarPor(lista, clave)
    Object.keys(porMes[mk]).forEach(k => claves.add(k))
  })
  // v2.763.0: el mes entero, para mostrarlo al lado del cortado
  const enteros = {}
  const completoDeMes = cortarAlDia ? (mk) => {
    if (!enteros[mk]) enteros[mk] = sumarPor(movimientos.filter(c => String(c?.fecha || '').startsWith(mk)), clave)
    return enteros[mk]
  } : null
  const datos = categoriasPorMes({
    porCategoriaDeMes: (mk) => porMes[mk] || {},
    categorias: [...claves].map(k => ({ value: k, label: k })),
    hasta, meses, alDia: cortarAlDia, completoDeMes,
  })
  if (!datos || !sinCortar || !cortarAlDia) return datos
  const ajusteDe = (id) => {
    const a = ajuste[id]
    if (!a?.entero) return null
    return a.cortado ? 'mixto' : 'entero'
  }
  const filas = (datos.filas || []).map(f => ({ ...f, ajuste: ajusteDe(f.id) }))
  return { ...datos, filas, ajustadas: filas.filter(f => f.ajuste).length }
}

/**
 * v2.846.0: la serie del SOBRANTE (o del neto): A − B mes por mes, con la
 * misma forma que una fila de `categoriasPorMes`. No suma nada nuevo: resta
 * las dos series que ya dibujan sus tiles, así las barritas no pueden decir
 * otra cosa que los tiles.
 */
export function filaDiferencia(a, b) {
  if (!a && !b) return null
  const base = (a || b).porMes || []
  const de = (f, i, k) => Number(f?.porMes?.[i]?.[k]) || 0
  const porMes = base.map((m, i) => ({
    mes: m.mes, label: m.label, tope: 0, paso: false,
    gastado: Math.round((de(a, i, 'gastado') - de(b, i, 'gastado')) * 100) / 100,
    completo: m.completo == null ? null
      : Math.round(((Number(a?.porMes?.[i]?.completo) || 0) - (Number(b?.porMes?.[i]?.completo) || 0)) * 100) / 100,
  }))
  return {
    porMes, alDia: (a || b).alDia || null,
    maximo: porMes.length ? Math.max(...porMes.map(m => Math.abs(m.gastado))) : 0,
  }
}

/**
 * v2.844.0: los tiles de una CUENTA (o de las cuentas de una persona) contra
 * los meses de atrás, con las MISMAS reglas que los tiles: ingresos/egresos
 * por el impacto en la cuenta (`_signo`, `_impacto`, de `anotarMovimientos`),
 * neto = ingresos − egresos, y cada medio de salida con `medioDeEgreso`.
 * @param montoMedio  cómo suma la barra por medio de esa pantalla
 * @returns { anterior, ingresos, egresos, neto, medio: { tipo: variacion } } | null
 */
export function compararTilesDeCuenta({ movimientos = [], hasta, cortarAlDia = null,
                                        montoMedio = (c) => Math.abs(Number(c._impacto) || 0),
                                        filtroMedio = () => true, esGasto = null }) {
  if (!hasta) return null
  const abs = (c) => Math.abs(Number(c._impacto) || 0)
  const flujo = compararPor({ movimientos: movimientos.map(c => ({ ...c, monto: abs(c) })), hasta, cortarAlDia,
    clave: (c) => (c._signo > 0 ? 'ingresos' : c._signo < 0 ? 'egresos' : null) })
  if (!flujo?.anterior) return null
  const salidas = movimientos.filter(c => c._signo < 0 && filtroMedio(c)).map(c => ({ ...c, monto: montoMedio(c) }))
  const porMedio = compararPor({ movimientos: salidas, hasta, cortarAlDia, clave: (c) => {
    const m = medioDeEgreso(c)
    return m && m !== 'otro' ? m : null
  } })
  const de = (d, id) => d?.filas?.find(f => f.id === id)?.comparacion || null
  const ing = de(flujo, 'ingresos'), egr = de(flujo, 'egresos')
  const n = (v, k) => Number(v?.[k]) || 0
  const medio = {}
  const enteroMedio = {}
  ;(porMedio?.filas || []).forEach(f => {
    if (f.comparacion) medio[f.id] = f.comparacion
    if (f.mesEnteroAnterior != null) enteroMedio[f.id] = f.mesEnteroAnterior
  })
  // v2.845.0: con el mes en curso, el mes anterior ENTERO al lado del chip
  // (el chip compara al mismo día).
  const ent = (id) => flujo.filas.find(f => f.id === id)?.mesEnteroAnterior ?? null
  // v2.846.0: las filas enteras, para las barritas de cada tile
  const fI = flujo.filas.find(f => f.id === 'ingresos') || null
  const fE = flujo.filas.find(f => f.id === 'egresos') || null
  const eIng = ent('ingresos'), eEgr = ent('egresos')
  // v2.879.0: el GASTO REAL de la cuenta (lo que salió y no fue interno) mes a
  // mes, con la misma regla de corte. Quién es gasto lo decide quien llama
  // (`esGastoRealDeCuenta`): esta capa no sabe de internas ni de resúmenes.
  const gastoMes = esGasto ? compararPor({
    movimientos: movimientos.filter(c => c._signo < 0 && esGasto(c)).map(c => ({ ...c, monto: abs(c) })),
    hasta, cortarAlDia, clave: () => 'gasto' }) : null
  const fG = gastoMes?.filas?.find(f => f.id === 'gasto') || null
  return {
    gasto: fG?.comparacion || null,
    anterior: flujo.anterior, alDia: flujo.alDia || null, ingresos: ing, egresos: egr,
    neto: (ing || egr) ? variacion(n(ing, 'valor') - n(egr, 'valor'), n(ing, 'previo') - n(egr, 'previo')) : null,
    medio,
    filas: { ingresos: fI, egresos: fE, neto: filaDiferencia(fI, fE), gasto: fG },
    entero: cortarAlDia ? {
      ingresos: eIng, egresos: eEgr, gasto: fG?.mesEnteroAnterior ?? null,
      neto: (eIng != null || eEgr != null) ? (eIng || 0) - (eEgr || 0) : null,
      medio: enteroMedio,
    } : null,
  }
}
