// src/hooks/useTicketDividido.js
//
// v2.869.0: 🧾 LAS ACCIONES DE UN TICKET DIVIDIDO (varias partes, un pago).
// Qué escribir lo decide `utils/divisionCategorias.js`; acá solo se escribe.
//   · cambiar el reparto (importe / categoría / finalidad / concepto de cada
//     parte, sumar o sacar partes) y, si se pide, el total del ticket;
//   · juntar todo en UN movimiento;
//   · borrar el ticket entero.
// Llevar lo del pago (fecha, cuenta, medio…) a las otras partes al editar UNA
// no está acá: lo hace `actualizarComprobante` para todos los que editan.
import { useAuth } from '../context/AuthContext'
import { useHogar } from '../context/HogarContext'
import { useDirectorio } from '../context/DirectorioContext'
import { actualizarComprobante, eliminarComprobante, guardarComprobante } from '../services/comprobantesService'
import { armarDivision, planDeReparto, planDeJuntar } from '../utils/divisionCategorias'

export function useTicketDividido() {
  const { user } = useAuth() || {}
  const { hogar } = useHogar() || {}
  const dir = useDirectorio() || {}

  const ticketDe = (c) => armarDivision(c, dir.comprobantes || [])

  /** @returns el plan aplicado, o { ok: false, error } sin escribir nada */
  const cambiarReparto = async (division, nuevas, opciones) => {
    const plan = planDeReparto(division, nuevas, opciones)
    if (!plan.ok) return plan
    // soloEste: cada parte ya trae lo suyo; no hay nada del pago que llevar a las otras
    for (const { id, cambios } of plan.actualizar) await actualizarComprobante(id, cambios, { soloEste: true })
    for (const pata of plan.crear) await guardarComprobante(pata, hogar.id, user)
    for (const id of plan.borrar) await eliminarComprobante(id)
    return plan
  }

  const juntar = async (division, datos) => {
    const plan = planDeJuntar(division, datos)
    if (!plan) return null
    // soloEste: cada parte ya trae lo suyo; no hay nada del pago que llevar a las otras
    for (const { id, cambios } of plan.actualizar) await actualizarComprobante(id, cambios, { soloEste: true })
    for (const id of plan.borrar) await eliminarComprobante(id)
    return plan
  }

  const borrarTicket = async (division) => {
    for (const p of division?.partes || []) await eliminarComprobante(p.id)
  }

  return { ticketDe, cambiarReparto, juntar, borrarTicket }
}
