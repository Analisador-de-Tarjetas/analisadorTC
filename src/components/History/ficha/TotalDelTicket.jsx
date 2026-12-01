// src/components/History/ficha/TotalDelTicket.jsx
//
// v2.890.0: 🧾 EN UN TICKET, ARRIBA DE LA FICHA VA EL TOTAL, y debajo cada parte.
//
// La ficha se abre desde una parte, y arriba mostraba el importe de ESA parte
// como si fuera el del pago. Lo natural era "corregirlo" al total en esa parte,
// y el ticket quedaba descuadrado. El ✏️ no cambia una parte sola: abre el
// reparto (`SeccionDivision`), donde se cambian el total y las partes juntos.
import { formatMonto } from '../../../utils/dinero'

export default function TotalDelTicket({ c, division, categorias = [], esIngreso = false, onEditar }) {
  const nombreCat = (v) => categorias.find(cat => cat.value === v)?.label || v || 'Sin categoría'
  return (
    <>
      <button onClick={onEditar} data-total-ticket title="Cambiar el total o los montos de las partes"
              className="text-2xl font-bold mt-0.5 flex items-center gap-1.5 hover:bg-white/15 rounded-lg px-1 -mx-1 transition-colors">
        {esIngreso ? '+' : '-'}{formatMonto(division.total, c.moneda)}
        <span className="text-aux opacity-60">✏️</span>
      </button>
      <div className="mt-0.5 space-y-0.5" data-partes-encabezado>
        <p className="text-nota opacity-90 font-semibold">🧾 Ticket en {division.cuantas} partes:</p>
        {division.partes.map(p => (
          <p key={p.id} className={`text-nota flex justify-between gap-3 ${p.id === c.id ? 'font-bold' : 'opacity-90'}`}
             data-parte-encabezado={p.id}>
            <span className="min-w-0 truncate">{nombreCat(p.categoria)}{p.id === c.id ? ' · esta' : ''}</span>
            <span className="tabular-nums flex-shrink-0">{formatMonto(p.monto, c.moneda)}</span>
          </p>
        ))}
      </div>
    </>
  )
}
