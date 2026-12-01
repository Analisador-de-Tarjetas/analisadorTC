// src/utils/busquedaCuenta.js
//
// v2.975.0: lo que suma una búsqueda adentro de una cuenta. Lo usan la
// pantalla (el número grande y las bandas de cada día) y el PDF, así los dos
// dicen lo mismo. Cada moneda va aparte: nunca se suman pesos con dólares.
//
// `filas` son las de la lista (un ticket dividido = una fila, con el impacto de
// todas sus partes). `impacto(f)` es lo que movió ESTA cuenta, con signo.

const r2 = (n) => Math.round(n * 100) / 100

function sumar(filas, { impacto, moneda, principal }) {
  const por = {}
  for (const f of filas || []) {
    const i = Number(impacto(f)) || 0
    const mo = moneda(f) || principal
    const t = por[mo] || (por[mo] = { moneda: mo, entra: 0, sale: 0, cantidad: 0 })
    if (i > 0) t.entra += i
    else if (i < 0) t.sale += -i
    t.cantidad += 1
  }
  for (const t of Object.values(por)) {
    t.entra = r2(t.entra); t.sale = r2(t.sale); t.total = r2(t.entra - t.sale)
    // con entradas Y salidas el total es un neto, y conviene decir de qué
    t.mixto = t.entra > 0 && t.sale > 0
  }
  return por
}

/** El total de lo filtrado: `principal` (la moneda de la cuenta) y `otras`. */
export function totalDeBusqueda(filas, opciones) {
  const por = sumar(filas, opciones)
  const { principal } = opciones
  return {
    principal: por[principal] || { moneda: principal, entra: 0, sale: 0, total: 0, cantidad: 0, mixto: false },
    otras: Object.values(por).filter(t => t.moneda !== principal),
    cantidad: (filas || []).length,
  }
}

/** Los días en el orden de la lista, cada uno con SUS filas y lo que suman. */
export function diasDeBusqueda(filas, opciones) {
  const dias = []
  for (const f of filas || []) {
    const fecha = f.fecha || ''
    const ultimo = dias[dias.length - 1]
    if (ultimo && ultimo.fecha === fecha) ultimo.filas.push(f)
    else dias.push({ fecha, filas: [f] })
  }
  return dias.map(d => ({ ...d, porMoneda: sumar(d.filas, opciones) }))
}

// v2.976.0: el rango de fechas de la búsqueda. Si vienen dadas vuelta se
// acomodan (el que elige "desde" 30 y "hasta" 1 quiso decir del 1 al 30).
export function rangoDeBusqueda(desde, hasta) {
  let d = /^\d{4}-\d{2}-\d{2}$/.test(desde || '') ? desde : ''
  let h = /^\d{4}-\d{2}-\d{2}$/.test(hasta || '') ? hasta : ''
  if (d && h && d > h) [d, h] = [h, d]
  return { desde: d, hasta: h, activo: !!(d || h) }
}

export const dentroDelRango = (fecha, { desde, hasta }) =>
  !!fecha && (!desde || fecha >= desde) && (!hasta || fecha <= hasta)

const dma = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** "Del 01/09/2026 al 30/09/2026" · "Desde …" · "Hasta …" · '' */
export function textoDelRango({ desde, hasta }) {
  if (desde && hasta) return desde === hasta ? `El ${dma(desde)}` : `Del ${dma(desde)} al ${dma(hasta)}`
  if (desde) return `Desde el ${dma(desde)}`
  if (hasta) return `Hasta el ${dma(hasta)}`
  return ''
}
