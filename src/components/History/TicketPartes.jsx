// src/components/History/TicketPartes.jsx
//
// v2.869.0: 🧾 las partes de un ticket dentro de UN renglón de Movimientos:
// categoría, finalidad e importe de cada una. Tocar el renglón abre la ficha
// del ticket, que es donde se cambia el reparto.
import { finalidadInfo } from '../../data/finalidades'

export default function TicketPartes({ ticket, fmt, labelCategoria }) {
  if (!ticket?.partes?.length) return null
  return (
    <span className="flex flex-wrap gap-1" data-ticket-partes>
      {ticket.partes.map(p => {
        const fin = finalidadInfo(p.finalidad)
        return (
          <span key={p.id} className="text-nota text-gray-600 bg-gray-50 px-1.5 py-0.5 rounded whitespace-nowrap"
                title={p.concepto || undefined} data-ticket-parte>
            {labelCategoria(p.categoria) || 'Sin categoría'}{fin ? ` ${fin.emoji}` : ''} · {fmt(p.monto, p.moneda)}
          </span>
        )
      })}
    </span>
  )
}
