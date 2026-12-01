// src/utils/recomendaciones.js
// v2.300.0: recomendaciones financieras, sacadas de tus propios números.
//
// No hay IA acá, y es a propósito: estas cuentas son deterministas, se pueden
// hacer con los datos que ya están cargados y así salen al instante, gratis y
// siempre iguales. La IA sirve para REDACTAR (eso es el Informe); para decidir
// "estás gastando $180.000 más de lo que entra" alcanza con restar.
//
// Cada regla devuelve un hallazgo con:
//   nivel  'critico' | 'atencion' | 'bien'
//   titulo  la frase corta
//   detalle por qué, con el número que lo prueba
//   accion  qué hacer, en plata concreta (no "gastá menos")
//   monto   el número que ordena la lista: cuánto está en juego por mes
//
// El orden NO es por gusto: primero lo que más plata mueve por mes. Una lista
// de veinte consejos no sirve; tres que muevan la aguja, sí.
//
// v2.376.0: LAS REGLAS DE TARJETA NO VIVEN MÁS ACÁ.
//
// Había tres duplicadas contra `planTarjetas.js` —el % comprometido en cuotas,
// los intereses y el alivio, esta última hasta con el mismo emoji 🔓— y encima
// cada motor calculaba el ingreso por su cuenta, así que los dos podían decir
// porcentajes distintos de la misma plata. Ahora esas reglas se importan de
// allá, con el ingreso de acá, y quedan idénticas en las dos pantallas.
//
// Este archivo se queda con lo que es del HOGAR: entra vs sale, la deuda contra
// lo que tenés, los fijos y las categorías.

import { planDeAccion } from './planTarjetas'
import { sumarMesesKey as sumarMes } from './fechasMes' // v2.957.0: la de siempre, no una copia
export { sumarMesesKey as sumarMes } from './fechasMes'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100
const pct = (a, b) => b > 0 ? Math.round((a / b) * 1000) / 10 : 0

const mesDe = (iso) => String(iso || '').slice(0, 7)

/**
 * Los meses cerrados que se usan de base. El mes en curso NO entra: está a
 * medio andar y arruinaría cualquier promedio (el día 3 parecerías un asceta).
 */
function mesesBase(mesActual, cuantos = 3) {
  return Array.from({ length: cuantos }, (_, i) => sumarMes(mesActual, -(i + 1)))
}

/**
 * El diagnóstico de fondo: entra vs sale, promedio de los últimos meses cerrados.
 *
 * @param opciones.contribucion(c) → +entra / −sale con el criterio del hogar
 *        (se inyecta `contribucionSobrante`, que ya sabe de internas y tarjetas)
 */
export function diagnostico(comprobantes = [], opciones = {}) {
  const { contribucion = () => 0, mesActual = '', meses = 3 } = opciones
  const claves = mesesBase(mesActual, meses)
  const set = new Set(claves)
  const porMes = {}
  claves.forEach(m => { porMes[m] = { mes: m, entra: 0, sale: 0 } })

  ;(comprobantes || []).forEach(c => {
    const m = mesDe(c?.fecha)
    if (!set.has(m)) return
    const v = contribucion(c)
    if (v > 0) porMes[m].entra = r2(porMes[m].entra + v)
    else if (v < 0) porMes[m].sale = r2(porMes[m].sale + -v)
  })

  const serie = claves.map(m => porMes[m]).reverse()   // del más viejo al más nuevo
  const conDatos = serie.filter(m => m.entra > 0 || m.sale > 0)
  const n = conDatos.length || 1
  const entra = r2(conDatos.reduce((s, m) => s + m.entra, 0) / n)
  const sale  = r2(conDatos.reduce((s, m) => s + m.sale, 0) / n)
  const neto  = r2(entra - sale)

  return {
    serie, meses: conDatos.length,
    entra, sale, neto,
    tasaAhorro: entra > 0 ? Math.round((neto / entra) * 1000) / 10 : 0,
    deficit: neto < 0 ? Math.abs(neto) : 0,
    // Cuántos meses seguidos cerraste en rojo: uno es un mal mes, tres es un rumbo
    mesesEnRojo: conDatos.filter(m => m.entra - m.sale < 0).length,
  }
}

// v2.376.0: acá vivía `compromisoCuotas`. Hacía la misma serie mes a mes que
// `planDeAccion` en planTarjetas.js, así que se fue con las reglas que la usaban.

/** Gasto por categoría en un mes, con el criterio de gasto real que le pases. */
export function porCategoria(comprobantes = [], mes, opciones = {}) {
  const { contribucion = () => 0 } = opciones
  const acc = {}
  ;(comprobantes || []).forEach(c => {
    if (mesDe(c?.fecha) !== mes) return
    const v = contribucion(c)
    if (v >= 0) return
    const cat = c.categoria || 'otro'
    acc[cat] = r2((acc[cat] || 0) + -v)
  })
  return acc
}

/**
 * LAS RECOMENDACIONES.
 *
 * Las de tarjeta llegan desde `planTarjetas.js` (ver la nota de arriba); acá
 * están las del hogar.
 *
 * @param datos.comprobantes  todos
 * @param datos.servicios     los servicios activos
 * @param datos.deudaTarjetas cuánto se debe hoy en tarjetas
 * @param datos.ahorros       saldo de las cuentas (lo que hay)
 * @param opciones.contribucion, cuotasDe, cierreDe, mesActual, labelCategoria,
 *        esCargoFinanciero(c), tarjetas, esRefi(c)
 */
export function recomendaciones(datos = {}, opciones = {}) {
  const {
    comprobantes = [], servicios = [], deudaTarjetas = 0, ahorros = 0,
  } = datos
  const {
    contribucion = () => 0, cuotasDe = () => [], cierreDe = () => null,
    mesActual = '', labelCategoria = (v) => v, esCargoFinanciero = () => false,
    // v2.376.0: lo que hace falta para pedirle sus reglas al motor de tarjetas
    tarjetas = [], esRefi = () => false,
  } = opciones

  const dg = diagnostico(comprobantes, { contribucion, mesActual })
  const out = []
  const add = (h) => { if (h) out.push(h) }

  // Las reglas de tarjeta salen del único motor que las tiene, y con EL MISMO
  // ingreso que usa el resto de este archivo: es lo que garantiza que las dos
  // pantallas digan el mismo porcentaje.
  const plan = tarjetas.length
    ? planDeAccion({
        tarjetas, comprobantes,
        cuotasDe: (c, t) => cuotasDe(c, t || cierreDe(c)),
        esRefi, esCargo: esCargoFinanciero,
        mesActual, ingresoMensual: dg.entra,
        fmt: fmtSeguro, mesLabel: (m) => m,
      })
    : null
  ;(plan?.generales || []).forEach(add)

  // ── 1. El número que manda: ¿entra más de lo que sale? ──
  if (dg.meses > 0 && dg.deficit > 0) {
    add({
      id: 'deficit', nivel: 'critico', icono: '🔴',
      titulo: `Se te van ${fmtSeguro(dg.deficit)} más por mes de los que entran`,
      detalle: `En los últimos ${dg.meses} ${dg.meses === 1 ? 'mes cerrado' : 'meses cerrados'} entraron `
             + `${fmtSeguro(dg.entra)} por mes y salieron ${fmtSeguro(dg.sale)}. `
             + `${dg.mesesEnRojo === dg.meses ? 'Todos cerraron en rojo' : `${dg.mesesEnRojo} de ${dg.meses} cerraron en rojo`}.`,
      accion: `Este es EL número: mientras siga en rojo, la deuda crece sola. `
            + `Hay que cerrar ${fmtSeguro(dg.deficit)} por mes — recortando, sumando ingreso, o las dos.`,
      monto: dg.deficit,
    })
  } else if (dg.meses > 0) {
    add({
      id: 'superavit', nivel: 'bien', icono: '🟢',
      titulo: `Te sobran ${fmtSeguro(dg.neto)} por mes`,
      detalle: `Entran ${fmtSeguro(dg.entra)} y salen ${fmtSeguro(dg.sale)}: ahorrás el ${dg.tasaAhorro}% de lo que entra.`,
      accion: dg.tasaAhorro < 10
        ? 'Está bien, pero es un margen fino: un mes malo se lo come. Apuntá al 10%.'
        : 'Buen margen. Que ese sobrante tenga destino antes de que se gaste solo.',
      monto: dg.neto,
    })
  }

  // ── 2. y 3. (cuotas comprometidas e intereses) se mudaron a planTarjetas.js ──

  // ── 4. La deuda contra lo que tenés ──
  if (deudaTarjetas > 0) {
    const mesesDeIngreso = dg.entra > 0 ? Math.round((deudaTarjetas / dg.entra) * 10) / 10 : 0
    add({
      id: 'deuda', nivel: mesesDeIngreso >= 1 ? 'critico' : 'atencion', icono: '🏦',
      titulo: `Debés ${fmtSeguro(deudaTarjetas)} en tarjetas`
            + (mesesDeIngreso ? ` — ${mesesDeIngreso} ${mesesDeIngreso === 1 ? 'mes' : 'meses'} de ingreso` : ''),
      detalle: ahorros > 0
        ? `Tenés ${fmtSeguro(ahorros)} en cuentas. `
          + (ahorros >= deudaTarjetas
              ? 'Alcanza para cancelarla entera.'
              : `Cubre el ${pct(ahorros, deudaTarjetas)}% de la deuda.`)
        : 'No hay saldo en cuentas para cubrirla.',
      accion: ahorros > deudaTarjetas * 0.5
        ? 'Plata parada mientras pagás intereses es plata perdiendo. Salvo que la necesites ya, conviene bajar deuda.'
        : 'Prioridad 1: no agrandar el pozo. Prioridad 2: la deuda más cara primero, no la más chica.',
      monto: deudaTarjetas,
    })
  }

  // ── 5. Los fijos: cuánto del mes está atado antes de vivir ──
  const fijos = (servicios || [])
    .filter(s => s?.activo !== false)
    .reduce((s, sv) => s + num(sv.montoEstimado), 0)
  if (fijos > 0 && dg.entra > 0) {
    const p = pct(fijos, dg.entra)
    add({
      id: 'fijos', nivel: p >= 50 ? 'critico' : p >= 35 ? 'atencion' : 'bien', icono: '🏠',
      titulo: `Los gastos fijos se llevan el ${p}% de lo que entra`,
      detalle: `${fmtSeguro(fijos)} por mes entre servicios, alquiler e impuestos, sobre ${fmtSeguro(dg.entra)} de ingreso.`,
      accion: p >= 35
        ? 'Los fijos son los más difíciles de bajar pero los que más pesan. Vale la pena revisar uno por uno: suscripciones que no usás, planes más baratos, seguros repetidos.'
        : 'Está en un rango sano. El margen para moverte está en el día a día, no acá.',
      monto: fijos,
    })
  }

  // ── 6. Dónde se te fue de más este mes vs tu promedio ──
  const catMes = porCategoria(comprobantes, sumarMes(mesActual, -1), { contribucion })
  const catsPrevias = mesesBase(mesActual, 4).slice(1)
    .map(m => porCategoria(comprobantes, m, { contribucion }))
  const saltos = Object.entries(catMes).map(([cat, monto]) => {
    const previos = catsPrevias.map(x => x[cat] || 0).filter(v => v > 0)
    if (previos.length === 0) return null
    const prom = previos.reduce((s, v) => s + v, 0) / previos.length
    return { cat, monto, prom, exceso: r2(monto - prom) }
  }).filter(x => x && x.exceso > 0 && x.exceso > x.prom * 0.25)
    .sort((a, b) => b.exceso - a.exceso)

  if (saltos.length > 0) {
    const s = saltos[0]
    add({
      id: 'salto', nivel: 'atencion', icono: '📈',
      titulo: `${labelCategoria(s.cat)} se disparó ${Math.round((s.exceso / s.prom) * 100)}%`,
      detalle: `El mes pasado gastaste ${fmtSeguro(s.monto)} y venías en ${fmtSeguro(s.prom)} de promedio: `
             + `${fmtSeguro(s.exceso)} más de lo habitual.`,
      accion: `Si fue algo puntual, listo. Si se volvió costumbre, son ${fmtSeguro(s.exceso)} por mes `
            + 'que estaban en otro lado hace tres meses.',
      monto: s.exceso,
    })
  }

  // ── 7. Dónde está el recorte más fácil ──
  const ordenadas = Object.entries(catMes).sort((a, b) => b[1] - a[1])
  if (ordenadas.length > 0 && dg.deficit > 0) {
    const [cat, monto] = ordenadas[0]
    const diez = r2(monto * 0.1)
    add({
      id: 'recorte', nivel: 'atencion', icono: '✂️',
      titulo: `Donde más se te va es ${labelCategoria(cat)}: ${fmtSeguro(monto)} al mes`,
      detalle: `Es tu categoría más grande. Bajarla un 10% son ${fmtSeguro(diez)} por mes; `
             + `un 20%, ${fmtSeguro(r2(monto * 0.2))}.`,
      accion: dg.deficit > monto * 0.2
        ? `Ojo: aun recortando un 20% acá te faltarían ${fmtSeguro(r2(dg.deficit - monto * 0.2))} para cerrar el mes. `
          + 'El recorte solo no alcanza — hay que mirar también los ingresos.'
        : `Con recortar el ${Math.ceil((dg.deficit / monto) * 100)}% de esta sola categoría ya cerrás el mes en cero.`,
      monto: diez,
    })
  }

  // ── 8. (el alivio de las cuotas) también vive ahora en planTarjetas.js ──

  // Primero lo crítico y, dentro de eso, un orden editorial antes que el monto.
  //
  // El monto no alcanza para ordenar porque mezcla peras con manzanas: la deuda
  // es un STOCK (1 millón) y el déficit es un FLUJO (180 mil POR MES). Ordenar
  // por número pondría la deuda arriba, y la deuda es la consecuencia: mientras
  // el mes cierre en rojo, pagarla no sirve de nada porque se vuelve a llenar.
  // Así que primero lo que agranda el pozo, después el pozo.
  const peso = { critico: 0, atencion: 1, bien: 2 }
  // v2.376.0: entran las reglas de tarjeta al mismo orden editorial. `atacar`
  // va después del déficit y los intereses (que son los que agrandan el pozo)
  // pero antes de `deuda`, porque es lo accionable y `deuda` es la consecuencia.
  const prio = { deficit: 0, intereses: 1, cuotas_mes: 2, atacar: 3, deuda: 4, fijos: 5, alivio: 6 }
  const p = (h) => prio[h.id] ?? 5
  return out.sort((a, b) =>
    (peso[a.nivel] - peso[b.nivel]) || (p(a) - p(b)) || (b.monto - a.monto))
}

// El formateo real lo pone la vista; acá solo hace falta que el texto no quede
// roto si alguien llama al util sin `fmt`.
let fmtSeguro = (n) => `$${Math.round(num(n)).toLocaleString('es-AR')}`
export const usarFormato = (fn) => { if (typeof fn === 'function') fmtSeguro = fn }
