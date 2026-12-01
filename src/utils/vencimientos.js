// src/utils/vencimientos.js
// v2.276.0: lo que se viene, mes a mes, con las cuotas de tarjeta.
//
// La app ya sabía cuánto se debe HOY y cuánto vence este mes, pero no contestaba
// la pregunta que uno se hace cuando piensa a futuro: "¿cuándo me libero?".
//
// Un plan en cuotas tiene una propiedad linda: cada vez que termina uno, la
// plata de esa cuota queda LIBRE a partir del mes siguiente. Así que además de
// lo que se paga cada mes, importa cuánto se LIBERA — porque eso es lo que vas
// a poder usar para otra cosa sin ganar un peso más.
//
// `cuotasDe(comprobante, diaCierre)` se inyecta: es `cuotasDelGasto`, que vive
// en TarjetasSuite. Acá solo hay agrupación por mes.

import { sumarMesesKey as sumarMes } from './fechasMes' // v2.957.0: la de siempre, no una copia
const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Cualquier cosa → 'YYYY-MM-DD' o null. Acepta Date por si el que llama lo tiene así. */
const aTexto = (v) => {
  if (!v) return null
  if (v instanceof Date) {
    if (isNaN(v)) return null
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
  }
  const s = String(v)
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null
}


/**
 * Las cuotas que todavía no vencieron, agrupadas por mes.
 *
 * @param gastos      los consumos con tarjeta (tipo pago_tarjeta)
 * @param opciones.cuotasDe(comp, diaCierre) → [{ comp, k, n, montoCuota, mesVence }]
 * @param opciones.cierreDe(comp)  → el día de cierre de la tarjeta de ese gasto
 * @param opciones.tarjetaDe(comp) → el id de la tarjeta
 * @param opciones.desde  mes desde el cual mirar (por defecto, el actual)
 * @param opciones.meses  cuántos meses hacia adelante (0 = todos)
 * @param opciones.venceDe(tarjetaId, mes) → 'YYYY-MM-DD', el día que hay que
 *                 pagar ESE resumen. v2.277.0: el vencimiento es por tarjeta,
 *                 no por mes — dos tarjetas del mismo mes vencen días distintos.
 *
 * @returns [{ mes, total, cantidad, libera, ultimas, porTarjeta, items }]
 *   · libera  = lo que dejás de pagar A PARTIR DEL MES SIGUIENTE, porque esas
 *               cuotas eran las últimas de su plan
 *   · ultimas = esas cuotas, para poder marcarlas
 */
export function vencimientosPorMes(gastos = [], opciones = {}) {
  const {
    cuotasDe = () => [], cierreDe = () => null, tarjetaDe = () => null,
    venceDe = () => null, desde = '', meses = 0,
  } = opciones

  const hasta = meses > 0 ? sumarMes(desde, meses - 1) : null
  const porMes = {}

  ;(Array.isArray(gastos) ? gastos : []).forEach(c => {
    if (!c) return
    cuotasDe(c, cierreDe(c)).forEach(q => {
      if (desde && q.mesVence < desde) return
      if (hasta && q.mesVence > hasta) return
      const m = porMes[q.mesVence] || (porMes[q.mesVence] = {
        mes: q.mesVence, total: 0, cantidad: 0, libera: 0,
        ultimas: [], items: [], porTarjeta: {},
      })
      // v2.278.0: `termina` = esta cuota es la ÚLTIMA de esa compra, así que
      // ahí se termina de pagar. Incluye las compras de 1 pago, que se saldan
      // en el resumen donde caen.
      // `esUltima` es más angosto: solo los planes de varias cuotas. Es lo que
      // de verdad LIBERA plata recurrente (una compra de 1 pago no libera una
      // cuota mensual, porque nunca la tuvo).
      const item = {
        ...q, tarjetaId: tarjetaDe(c),
        termina: q.k === q.n,
        esUnPago: q.n === 1,
        esUltima: q.k === q.n && q.n > 1,
      }
      m.items.push(item)
      m.total = r2(m.total + num(q.montoCuota))
      m.cantidad += 1
      // La última cuota de un plan: el mes que viene esta plata ya no sale
      if (item.esUltima) {
        m.ultimas.push(item)
        m.libera = r2(m.libera + num(q.montoCuota))
      }
      const t = item.tarjetaId || 'sin_tarjeta'
      m.porTarjeta[t] = r2((m.porTarjeta[t] || 0) + num(q.montoCuota))
    })
  })

  // v2.277.0: el mismo mes, partido por TARJETA. Es lo que hace falta para
  // contestar "¿qué tengo que pagar y cuándo?": el vencimiento no es del mes
  // sino de cada resumen, y dos tarjetas vencen días distintos.
  Object.values(porMes).forEach(m => {
    const porT = {}
    m.items.forEach(it => {
      const id = it.tarjetaId || 'sin_tarjeta'
      const t = porT[id] || (porT[id] = {
        tarjetaId: id, total: 0, cantidad: 0, libera: 0, items: [],
        // Siempre texto 'YYYY-MM-DD' o null: acá las fechas se comparan y se
        // ordenan como strings, y un Date suelto rompía el sort.
        vence: aTexto(venceDe(id, m.mes)),
      })
      t.items.push(it)
      t.total = r2(t.total + num(it.montoCuota))
      t.cantidad += 1
      if (it.esUltima) t.libera = r2(t.libera + num(it.montoCuota))
    })
    m.tarjetas = Object.values(porT).sort((a, b) => {
      // Primero la que vence antes; si no hay fecha, la más cara
      if (a.vence && b.vence && a.vence !== b.vence) return a.vence.localeCompare(b.vence)
      if (a.vence && !b.vence) return -1
      if (!a.vence && b.vence) return 1
      return b.total - a.total
    })
    m.tarjetas.forEach(t => t.items.sort((x, y) => y.montoCuota - x.montoCuota))
    // El primero que vence del mes, para poder mostrarlo en la banda
    m.primerVence = m.tarjetas.find(t => t.vence)?.vence || null
  })

  const lista = Object.values(porMes).sort((a, b) => a.mes.localeCompare(b.mes))

  // Acumulados: cuánto falta en total y cuánto se va liberando mes a mes. Es la
  // lectura que importa — "en marzo bajo de 400 a 250 por mes".
  let restante = r2(lista.reduce((s, m) => s + m.total, 0))
  let liberado = 0
  lista.forEach((m, i) => {
    m.pendienteDesdeAca = restante
    restante = r2(restante - m.total)
    liberado = r2(liberado + m.libera)
    m.liberadoAcumulado = liberado
    // Lo que vas a pagar el mes que viene, para poder decir "bajás X"
    m.siguiente = lista[i + 1]?.total ?? 0
    m.baja = r2(m.total - m.siguiente)
    m.items.sort((a, b) => b.montoCuota - a.montoCuota)
  })

  return lista
}
/**
 * v2.278.0: LO QUE SE VENCE cada mes.
 *
 * "Vencerse" es que una compra se termine de pagar: la última cuota de un plan
 * largo, o una compra de 1 pago el mes en que cae. NO es "todas las cuotas que
 * caen ese mes" —eso es cuánto pagás, y ya está en la pantalla de la tarjeta—.
 *
 * Se arma sobre lo que devuelve `vencimientosPorMes`, filtrando los ítems que
 * terminan y reagrupándolos por tarjeta (que es donde vive la fecha real de
 * vencimiento del resumen).
 *
 * @returns [{ mes, total, cantidad, libera, totalDelMes, tarjetas: [...] }]
 *   · total       = lo que se termina de pagar ese mes
 *   · libera      = de eso, cuánto era una cuota mensual que deja de salir
 *   · totalDelMes = todo lo que se paga ese mes, como referencia
 */
export function loQueVence(lista = []) {
  return (Array.isArray(lista) ? lista : []).map(m => {
    const porT = {}
    ;(m.tarjetas || []).forEach(t => {
      const items = (t.items || []).filter(it => it.termina)
      if (items.length === 0) return
      porT[t.tarjetaId] = {
        tarjetaId: t.tarjetaId,
        vence: t.vence,
        items,
        cantidad: items.length,
        total:  r2(items.reduce((s, i) => s + num(i.montoCuota), 0)),
        libera: r2(items.filter(i => i.esUltima).reduce((s, i) => s + num(i.montoCuota), 0)),
      }
    })
    const tarjetas = Object.values(porT).sort((a, b) => {
      if (a.vence && b.vence && a.vence !== b.vence) return a.vence.localeCompare(b.vence)
      if (a.vence && !b.vence) return -1
      if (!a.vence && b.vence) return 1
      return b.total - a.total
    })
    tarjetas.forEach(t => t.items.sort((x, y) => y.montoCuota - x.montoCuota))
    return {
      mes: m.mes,
      tarjetas,
      cantidad: tarjetas.reduce((s, t) => s + t.cantidad, 0),
      total:    r2(tarjetas.reduce((s, t) => s + t.total, 0)),
      libera:   r2(tarjetas.reduce((s, t) => s + t.libera, 0)),
      totalDelMes: m.total,
      primerVence: tarjetas.find(t => t.vence)?.vence || null,
    }
  }).filter(m => m.cantidad > 0)
}

/** Los números del encabezado: solo sobre lo que se vence. */
export function resumenLoQueVence(meses = []) {
  const lista = Array.isArray(meses) ? meses : []
  const total  = r2(lista.reduce((s, m) => s + m.total, 0))
  const libera = r2(lista.reduce((s, m) => s + m.libera, 0))
  const cantidad = lista.reduce((s, m) => s + m.cantidad, 0)
  const proximo = lista[0] || null
  const mayor = lista.reduce((mx, m) => m.total > (mx?.total || 0) ? m : mx, null)
  return {
    total, libera, cantidad,
    meses: lista.length,
    proximo,
    mayor,
    ultimoMes: lista.length ? lista[lista.length - 1].mes : null,
  }
}
