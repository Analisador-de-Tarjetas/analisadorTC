// src/utils/usoCuentas.js
// v2.327.0: ordenar las cuentas por cuánto las usás, no por cuándo las creaste.
//
// El selector las listaba en el orden en que estaban cargadas, así que la
// cuenta de todos los días podía quedar sexta y la que casi no tocás, primera.
// Con dos cuentas da igual; con ocho, cada transferencia son dos scrolls.
//
// Cómo se mide el "uso":
//
//   · Cuenta cuántos movimientos tocaron esa cuenta, de origen o de destino.
//   · Los de los últimos 90 días valen TRIPLE. Lo que importa es la cuenta que
//     usás ahora, no la que usabas el año pasado: si cambiaste de banco en
//     marzo, el nuevo tiene que subir aunque el viejo acumule años de historia.
//   · Empates: gana el que tenga más movimientos en total y, si siguen
//     empatados, se respeta el orden que ya tenían. Así la lista no baila
//     sola entre una apertura y la siguiente.
//
// El peso por recencia también evita el otro extremo: una cuenta nueva con
// pocos movimientos pero todos de esta semana sube igual, que es lo que uno
// espera cuando acaba de empezar a usarla.

const DIAS_RECIENTE = 90
const PESO_RECIENTE = 3

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** La fecha desde la que un movimiento cuenta como "reciente". */
function desdeReciente(hoy = new Date(), dias = DIAS_RECIENTE) {
  const d = new Date(hoy)
  d.setDate(d.getDate() - dias)
  return iso(d)
}

/**
 * Cuánto se usó cada cuenta.
 * @returns { [cuentaId]: { total, recientes, score } }
 */
export function usoDeCuentas(comprobantes = [], opciones = {}) {
  const corte = opciones.desde || desdeReciente(opciones.hoy || new Date(), opciones.dias)
  const acc = {}
  const tocar = (id, reciente) => {
    if (!id) return
    const a = acc[id] || (acc[id] = { total: 0, recientes: 0, score: 0 })
    a.total += 1
    if (reciente) a.recientes += 1
  }
  ;(comprobantes || []).forEach(c => {
    if (!c) return
    const reciente = String(c.fecha || '') >= corte
    tocar(c.cuenta_origen_id, reciente)
    tocar(c.cuenta_destino_id, reciente)
  })
  Object.values(acc).forEach(a => { a.score = a.total + a.recientes * (PESO_RECIENTE - 1) })
  return acc
}

/**
 * Las cuentas ordenadas de más usada a menos, sin alterar el array original.
 * Las que nunca se usaron quedan al final, en el orden en que venían.
 */
export function ordenarPorUso(cuentas = [], uso = {}) {
  return (cuentas || [])
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      const ua = uso[a.c?.id] || { score: 0, total: 0 }
      const ub = uso[b.c?.id] || { score: 0, total: 0 }
      return (ub.score - ua.score)
          || (ub.total - ua.total)
          || (a.i - b.i)          // estable: mismo orden que traían
    })
    .map(x => x.c)
}
