// src/components/Analisis/ConsumoAnalisis.jsx
//
// v2.490.0: EL ANÁLISIS DE 🛒 CONSUMO — ¿en qué estoy usando las tarjetas?
//
// La pantalla de Consumo ya mostraba el desglose por plan de cuotas y la lista
// de compras. Le faltaba lo que contesta la pregunta de la vista: en qué se
// gastó (categoría), para qué (finalidad) y con cuál tarjeta.
//
// ⚠️ Todo sale de `consumoConTarjeta`, que ya deja afuera los cargos
// financieros y las refinanciaciones. Eso no es un detalle: si se contaran,
// la categoría más grande del mes terminaría siendo "Interno / Financiero" —
// plata que no compró nada— y el análisis de consumo diría cualquier cosa.
// Es la regla 7.4 del pedido, y por eso el filtro vive en el cálculo y no en
// esta pantalla: acá sería una decisión de dibujo, allá es una definición.
import { ordenarFinalidades } from '../../utils/tarjetaFinalidad'
import { finalidadInfo, labelFinalidad } from '../../data/finalidades'

const PUNTO = {
  emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500',
  blue: 'bg-blue-500', purple: 'bg-purple-500', slate: 'bg-slate-500', gray: 'bg-gray-400',
}

function Filas({ titulo, filas, etiqueta, color, fmt, vacio = 'Nada este mes.' }) {
  if (!filas.length) return (
    <div className="card p-3">
      <p className="label">{titulo}</p>
      <p className="text-aux text-gray-500 py-2">{vacio}</p>
    </div>
  )
  const max = Math.max(...filas.map(f => f.total), 1)
  return (
    <div className="card p-3 space-y-2">
      <p className="label">{titulo}</p>
      {filas.map(f => (
        <div key={f.id}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-aux text-gray-800 min-w-0 flex-1 truncate">
              {etiqueta(f)}
              <span className="text-nota text-gray-400"> · {f.cantidad}</span>
            </span>
            <span className="text-aux font-bold text-gray-900 flex-shrink-0">
              {fmt(f.total)} <span className="text-nota text-gray-500 font-normal">{f.pct}%</span>
            </span>
          </div>
          <span className="flex h-1.5 rounded-full bg-gray-100 overflow-hidden mt-1">
            <span className={color(f)} style={{ width: `${Math.max(2, (f.total / max) * 100)}%` }} />
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * @param datos     lo que devuelve `consumoConTarjeta` para el mes elegido
 * @param nombreCat cómo se llama una categoría (viene del contexto)
 * @param nombreTar cómo se llama una tarjeta
 */
export default function ConsumoAnalisis({ datos, nombreCat = (v) => v, nombreTar = (v) => v, fmt }) {
  const { modalidad, total } = datos
  const pct = (v) => total > 0 ? Math.round((v / total) * 100) : 0

  return (
    <div className="space-y-3">
      {/* 1 pago vs cuotas: la primera pregunta de esta pantalla, porque es la
          que separa "gasté" de "me até a algo". */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
          <p className="text-nota text-emerald-700">🟢 En 1 pago</p>
          <p className="text-titulo font-bold text-emerald-800 truncate">{fmt(modalidad.unPago.total)}</p>
          <p className="text-nota text-emerald-700/80">
            {modalidad.unPago.cantidad} {modalidad.unPago.cantidad === 1 ? 'compra' : 'compras'}
            {' · '}{pct(modalidad.unPago.total)}%
          </p>
        </div>
        <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
          <p className="text-nota text-blue-700">🔵 En cuotas</p>
          <p className="text-titulo font-bold text-blue-800 truncate">{fmt(modalidad.enCuotas.total)}</p>
          <p className="text-nota text-blue-700/80">
            {modalidad.enCuotas.cantidad} {modalidad.enCuotas.cantidad === 1 ? 'compra' : 'compras'}
            {' · '}{pct(modalidad.enCuotas.total)}%
          </p>
        </div>
      </div>
      <p className="text-nota text-gray-500 leading-relaxed">
        En cuotas se cuenta el precio ENTERO de la compra el día que se hizo, no
        la cuota. La cuota se ve en 📅 Vencimientos.
      </p>

      <Filas titulo="Para qué fue" fmt={fmt}
             filas={ordenarFinalidades(datos.porFinalidad.filas)}
             etiqueta={(f) => f.id === 'sin' ? '⚪ Sin clasificar' : labelFinalidad(f.id)}
             color={(f) => PUNTO[finalidadInfo(f.id)?.color] || 'bg-gray-300'}
             vacio="Todavía no clasificaste ninguna compra del mes." />

      <Filas titulo="En qué se gastó" fmt={fmt}
             filas={datos.porCategoria.filas.slice(0, 10)}
             etiqueta={(f) => nombreCat(f.id)}
             color={() => 'bg-brand-400'} />

      {datos.porTarjeta.filas.length > 1 && (
        <Filas titulo="Con qué tarjeta" fmt={fmt}
               filas={datos.porTarjeta.filas}
               etiqueta={(f) => `💳 ${nombreTar(f.id)}`}
               color={() => 'bg-gray-400'} />
      )}
    </div>
  )
}
