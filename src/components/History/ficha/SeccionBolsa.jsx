// src/components/History/ficha/SeccionBolsa.jsx
import { formatMonto } from '../../../utils/dinero'
import { candidatosDeBolsa } from '../../../utils/encargo'

/**
 * ─── v2.644.0: LA BOLSA, VISTA DESDE EL INGRESO ───
 *
 * Plata que entró con destino y en qué se fue yendo. El usuario la usa para
 * cosas puntuales —una boleta que lleva un par de meses, la tarjeta de
 * invitación de una comunión— así que lo único que importa es cuánto queda.
 *
 * ⚠️ NO AVISA NI PROHÍBE NADA (decisión del usuario, 2026-09-20). Gastar esta
 * plata en otra cosa es una decisión de financiamiento legítima, no un error.
 */
export default function SeccionBolsa({ comp, bolsa, comprobantes, onMarcar }) {
  const fmt = (v) => formatMonto(v, comp.moneda || 'ARS')
  const candidatos = bolsa?.vacia ? candidatosDeBolsa(comp, comprobantes).slice(0, 4) : []
  if (!bolsa) return null

  return (
    <div className="mt-2 pt-2 border-t border-emerald-100 space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-aux font-semibold text-gray-800">🧾 De esta plata</p>
        <p className="text-aux text-gray-700">
          usaste <strong>{fmt(bolsa.usado)}</strong> · queda <strong>{fmt(bolsa.queda)}</strong>
        </p>
      </div>

      {/* La barra es el número que se mira de un vistazo para saber si alcanza
          para la próxima cosa puntual. */}
      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
        <div className="h-full rounded-full bg-emerald-500 transition-all"
             style={{ width: `${Math.min(100, bolsa.recibido > 0 ? (bolsa.usado / bolsa.recibido) * 100 : 0)}%` }} />
      </div>

      {bolsa.gastos.length > 0 && (
        <div className="space-y-1 pt-0.5">
          {bolsa.gastos.map(g => (
            <div key={g.id} className="flex items-center gap-2 text-nota">
              <span className="min-w-0 truncate text-gray-700">
                {g.receptor || g.concepto || 'Gasto'}
                <span className="text-gray-500"> · {g.fecha}</span>
                {Number(g.cuotas) > 1 && <span className="text-gray-500"> · {g.cuotas} cuotas</span>}
              </span>
              <span className="ml-auto shrink-0 text-gray-600">{fmt(g.monto)}</span>
              <button type="button" onClick={() => onMarcar(g.id, null)}
                      title={`Sacar ${g.receptor || 'este gasto'} de la bolsa`}
                      className="text-gray-400 hover:text-rose-600 shrink-0 px-1 py-2">✕</button>
            </div>
          ))}
        </div>
      )}

      {/* Lo que sobró es tuyo; lo que faltó lo pusiste vos. Dos cosas distintas. */}
      {bolsa.sobra < 0 && (
        <p className="text-nota text-gray-600">
          Gastaste {fmt(Math.abs(bolsa.sobra))} más de lo que te dieron: esa parte la pusiste vos.
        </p>
      )}

      {bolsa.vacia && (candidatos.length > 0 ? (
        <div className="space-y-1">
          <p className="text-nota text-gray-600">¿Era para alguno de estos?</p>
          {candidatos.map(g => (
            <button key={g.id} type="button" onClick={() => onMarcar(g.id, comp.id)}
                    title={`Marcar ${g.receptor || 'ese gasto'} como salido de esta plata`}
                    className="w-full text-left px-3 py-2 rounded-lg bg-white border border-gray-200 hover:border-emerald-400 transition-colors">
              <span className="text-aux font-semibold text-gray-800">{g.receptor || g.concepto || 'Gasto'}</span>
              <span className="text-nota text-gray-500">
                {' '}· {fmt(g.monto)} · {g.fecha}{Number(g.cuotas) > 1 ? ` · ${g.cuotas} cuotas` : ''}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-nota text-gray-500 leading-relaxed">
          Todavía no marcaste ningún gasto. Se hace desde el gasto: abrilo y elegí
          "sale de esta plata".
        </p>
      ))}
    </div>
  )
}
