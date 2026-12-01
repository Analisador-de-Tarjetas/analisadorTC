// src/components/Analisis/tarjetas/TablaImpactoTarjeta.jsx
//
// v2.884.0: 📊 la vista TABLA del "Impacto en el resumen" de Tarjeta →
// Movimientos, como la de Servicios: una fila por plan (1 pago, 3 cuotas,
// FLEX…), agrupadas por sección con su subtotal, y el total del resumen al
// pie. Con más de una tarjeta, una columna por tarjeta.
//
// Muestra, NO calcula: todo sale de `tablaDelImpacto` (utils/tablaTarjeta.js),
// la misma cuenta de los tiles. Tocar una fila hace lo mismo que tocar el tile:
// filtra la lista de abajo y abre su detalle.
import { useState } from 'react'
import { Chip, Serie } from '../../History/ComparacionCategorias'
import { mesLabelKey } from '../../../utils/fechasMes'

export default function TablaImpactoTarjeta({ tabla, nombrePlan, nombreTarjeta = (id) => id, fmt, onElegir, activo = null }) {
  const [cerradas, setCerradas] = useState(() => new Set())
  if (!tabla?.secciones?.length) return null
  const porTarjeta = tabla.tarjetas.length > 1
  const contra = tabla.anterior ? `vs ${mesLabelKey(tabla.anterior)}` : ''
  const m = (v) => (v ? fmt(v) : '—')
  const toggle = (id) => setCerradas(prev => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n
  })
  const th = 'px-3 py-2 text-nota font-semibold uppercase tracking-wide text-gray-600 whitespace-nowrap'
  const td = 'px-3 py-2 text-aux tabular-nums whitespace-nowrap text-right'
  const celdasComparacion = (fila, titulo) => tabla.anterior ? (
    <>
      <td className="px-3 py-2 text-left whitespace-nowrap">{fila?.comparacion ? <Chip v={fila.comparacion} contra={contra} compacto /> : <span className="text-nota text-gray-500">—</span>}</td>
      {/* El div hace de la serie un ítem flex: suelta en la celda, la caja en
          línea medía 67px y cada fila de la planilla salía el triple de alta. */}
      <td className="px-3 py-2 text-left">{fila ? <div className="flex items-center"><Serie porMes={fila.porMes} maximo={fila.maximo} titulo={titulo} /></div> : null}</td>
    </>
  ) : null

  return (
    <div className="rounded-xl bg-white text-gray-900 overflow-hidden" data-tabla-impacto>
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className={`${th} text-left sticky left-0 bg-gray-50 z-10`}>Plan</th>
              <th className={`${th} text-right`}>Mov.</th>
              {porTarjeta && tabla.tarjetas.map(t => (
                <th key={t} className={`${th} text-right`} data-columna-tarjeta={t}>{nombreTarjeta(t)}</th>
              ))}
              <th className={`${th} text-right`}>Total</th>
              <th className={`${th} text-right`}>%</th>
              {tabla.anterior && <th className={`${th} text-left`}>{contra}</th>}
              {tabla.anterior && <th className={`${th} text-left`}>6 meses</th>}
            </tr>
          </thead>
          {tabla.secciones.map(s => {
            const cerrada = cerradas.has(s.id)
            return (
              <tbody key={s.id} data-tabla-seccion={s.id}>
                <tr className="bg-slate-100 border-y border-slate-200 cursor-pointer hover:bg-slate-200/60"
                    onClick={() => toggle(s.id)} aria-expanded={!cerrada}>
                  <td className="px-3 py-2 text-aux font-semibold text-slate-800 whitespace-nowrap sticky left-0 bg-slate-100 z-10">
                    <span className={`inline-block transition-transform mr-1 ${cerrada ? '-rotate-90' : ''}`}>▾</span>
                    {s.titulo}
                  </td>
                  <td className={`${td} font-semibold text-slate-800`}>{s.subtotal.cantidad}</td>
                  {porTarjeta && tabla.tarjetas.map(t => (
                    <td key={t} className={`${td} font-semibold text-slate-800`}>{m(s.subtotal.porTarjeta[t])}</td>
                  ))}
                  <td className={`${td} font-bold text-gray-900`} data-subtotal-seccion>{fmt(s.subtotal.total)}</td>
                  <td className={`${td} font-semibold text-slate-800`}>{Math.round(s.subtotal.pct)}%</td>
                  {celdasComparacion(s.subtotal.comparacion, s.titulo)}
                </tr>
                {!cerrada && s.filas.map(f => (
                  <tr key={f.clave} data-tabla-plan={f.clave} onClick={() => onElegir?.(f.plan)}
                      className={`border-b border-gray-100 cursor-pointer ${activo === f.clave ? 'bg-brand-50' : 'hover:bg-gray-50'}`}>
                    <td className="px-3 py-2 text-aux text-gray-900 sticky left-0 bg-white z-10 whitespace-nowrap">
                      {nombrePlan(f.n)}
                    </td>
                    <td className={`${td} text-gray-700`}>{f.cantidad}</td>
                    {porTarjeta && tabla.tarjetas.map(t => (
                      <td key={t} className={`${td} text-gray-700`}>{m(f.porTarjeta[t])}</td>
                    ))}
                    <td className={`${td} font-semibold text-gray-900`}>{fmt(f.total)}</td>
                    <td className={`${td} text-gray-600`}>{Math.round(f.pct)}%</td>
                    {celdasComparacion(f.comparacion, nombrePlan(f.n))}
                  </tr>
                ))}
              </tbody>
            )
          })}
          <tfoot className="bg-gray-100 border-t-2 border-gray-300">
            <tr data-tabla-total-impacto>
              <td className="px-3 py-2.5 text-aux font-bold text-gray-900 sticky left-0 bg-gray-100 z-10 whitespace-nowrap">Impacto total</td>
              <td className={`${td} font-bold text-gray-900`}>{tabla.total.cantidad}</td>
              {porTarjeta && tabla.tarjetas.map(t => (
                <td key={t} className={`${td} font-bold text-gray-900`}>{m(tabla.total.porTarjeta[t])}</td>
              ))}
              <td className={`${td} font-bold text-gray-900`} data-total-impacto>{fmt(tabla.total.total)}</td>
              <td className={`${td} font-bold text-gray-900`}>100%</td>
              {celdasComparacion(tabla.total.comparacion, 'Impacto total')}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="px-3 py-2 text-nota text-gray-600 border-t border-gray-100">
        Tocá una fila para ver sus movimientos. {tabla.anterior ? 'Cada resumen se compara entero contra el anterior; las barritas son los últimos 6.' : ''}
      </p>
    </div>
  )
}
