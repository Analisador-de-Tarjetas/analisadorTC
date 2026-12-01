// src/utils/punteoResumen.js
//
// v2.857.0: 📄 PUNTEAR EL RESUMEN CONTRA EL PAPEL, APARTE DEL ✅ DEL PLAN.
//
// "Que pueda destildar todas las compras sin destildar las que ya controlé en
// la vista por plan, y que pueda con una flecha acomodarlas en su orden como
// van en el resumen."
//
// ⚠️ El ✅ `controlado` es de la COMPRA (todo el plan) y lo usan las vistas
// por plan y por grupo. Puntear un resumen es otra cosa: es de ESE mes y de ESE
// renglón (la cuota 3 de septiembre, no la compra). Por eso vive en la tarjeta,
// por mes, y destildar el resumen no toca un solo `controlado`.
//
//   tarjeta.punteoResumen = { 'YYYY-MM': { tildados: [clave], orden: [clave] } }
//
// `orden` es el orden del papel del banco cuando difiere del de la fecha (dos
// compras del mismo día que el banco lista al revés). Un renglón que no está en
// `orden` (cargado después) entra por su fecha.

/** La clave de un renglón: la compra y QUÉ cuota (la misma compra puede tener
 * dos cuotas en un mes si una se cobró atrasada). */
export const claveFila = (q) => `${q?.comp?.id}-${q?.k}`

/** El punteo de un mes, siempre con las dos listas. */
export function punteoDelMes(tarjeta, mes) {
  const p = tarjeta?.punteoResumen?.[mes] || {}
  return {
    tildados: Array.isArray(p.tildados) ? p.tildados : [],
    orden: Array.isArray(p.orden) ? p.orden : [],
  }
}

/** El mapa entero con el mes cambiado. Un mes vacío se borra. */
export function conPunteo(mapa, mes, punteo) {
  const out = { ...(mapa || {}) }
  const tildados = [...new Set(punteo?.tildados || [])]
  const orden = [...new Set(punteo?.orden || [])]
  if (tildados.length || orden.length) out[mes] = { tildados, orden }
  else delete out[mes]
  return out
}

const porFecha = (a, b) =>
  String(a.comp.fecha || '').localeCompare(String(b.comp.fecha || '')) || (a.montoCuota - b.montoCuota)

/**
 * Los renglones como van en el papel: por fecha (y monto), salvo los que
 * acomodaste a mano, que van en tu orden. Los nuevos entran por su fecha.
 * @returns renglones de más viejo a más nuevo
 */
export function ordenarComoResumen(cuotas = [], orden = []) {
  const base = [...cuotas].sort(porFecha)
  const pos = new Map(orden.map((k, i) => [k, i]))
  const fijos = base.filter(q => pos.has(claveFila(q))).sort((a, b) => pos.get(claveFila(a)) - pos.get(claveFila(b)))
  const sueltos = base.filter(q => !pos.has(claveFila(q)))
  const out = [...fijos]
  sueltos.forEach(q => {
    const f = String(q.comp.fecha || '')
    const i = out.findIndex(x => String(x.comp.fecha || '') > f)
    if (i === -1) out.push(q); else out.splice(i, 0, q)
  })
  return out
}

/**
 * Mueve un renglón un lugar (-1 = arriba, +1 = abajo) en la lista de más vieja
 * a más nueva. Devuelve el `orden` nuevo (TODOS los renglones del mes, para que
 * el orden quede fijo aunque después se cargue algo), o null si no se mueve.
 */
export function moverFila(cuotas = [], orden = [], clave, delta) {
  const lista = ordenarComoResumen(cuotas, orden).map(claveFila)
  const i = lista.indexOf(clave)
  const j = i + delta
  if (i === -1 || j < 0 || j >= lista.length) return null
  ;[lista[i], lista[j]] = [lista[j], lista[i]]
  return lista
}
