// src/components/UI/CobroEnOtraMoneda.jsx
// v3.16.0: 💱 "¿Te lo cobraron en otra moneda?" — la pieza `cobroMoneda` de
// las puertas de carga (`scripts/puertas.mjs`) y de la ficha.
//
// Cerrada es una línea; no frena la carga. Abierta pide en qué moneda te
// cobraron, cuánto, y (opcional) el precio que figuraba en pesos. Con eso
// muestra el cambio que te aplicaron y cuánto pagaste de más. El importe del
// movimiento NO se toca: sigue siendo lo que salió de la cuenta.
import { formatMonto } from '../../utils/dinero'
import { MONEDAS_COBRO, camposCobroMoneda, conversionDelCobro } from '../../utils/cobroEnOtraMoneda'

export default function CobroEnOtraMoneda({ valor, onCambiar, monto, monedaCuenta = 'ARS', abiertoDeEntrada = false }) {
  const abierto = !!valor || abiertoDeEntrada
  if (!abierto) {
    return (
      <button type="button" onClick={() => onCambiar({ moneda: 'USD', original: '', esperado: '' })} data-abrir-cobro-moneda
              className="py-2 text-aux font-medium text-brand-700 text-left">
        💱 ¿Te lo cobraron en otra moneda?
      </button>
    )
  }
  const v = valor || { moneda: 'USD', original: '', esperado: '' }
  const set = (k, x) => onCambiar({ ...v, [k]: x })
  const lectura = conversionDelCobro({ ...camposCobroMoneda(v, monedaCuenta), moneda: monedaCuenta }, monto)
  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2" data-cobro-moneda>
      <div className="flex items-center justify-between gap-2">
        <p className="text-aux font-semibold text-gray-800">💱 Te lo cobraron en otra moneda</p>
        <button type="button" onClick={() => onCambiar(null)} className="toque px-2 py-2 text-aux text-gray-500" data-quitar-cobro-moneda>Quitar</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="label">Moneda del cobro</span>
          <select className="input" value={v.moneda} onChange={e => set('moneda', e.target.value)} data-moneda-cobro>
            {MONEDAS_COBRO.filter(m => m !== monedaCuenta).map(m => <option key={m} value={m}>{m}</option>)}
          </select></label>
        <label className="block"><span className="label">Cuánto en {v.moneda}</span>
          <input className="input tabular-nums" inputMode="decimal" value={v.original} placeholder="25,40"
                 onChange={e => set('original', e.target.value)} data-monto-original /></label>
      </div>
      <label className="block"><span className="label">Precio que figuraba en {monedaCuenta === 'ARS' ? 'pesos' : monedaCuenta} (opcional)</span>
        <input className="input tabular-nums" inputMode="decimal" value={v.esperado} placeholder="Lo que decía la app antes de pagar"
               onChange={e => set('esperado', e.target.value)} data-monto-esperado /></label>
      {lectura ? (
        <div className="text-aux text-gray-700 space-y-0.5" data-lectura-cobro>
          {lectura.tipoCambio && <p>Te lo cambiaron a <strong>{formatMonto(lectura.tipoCambio, monedaCuenta)}</strong> por {lectura.moneda}.</p>}
          {lectura.extra !== null && (lectura.extra > 0
            ? <p className="text-rose-700" data-extra-cobro>Pagaste <strong>{formatMonto(lectura.extra, monedaCuenta)}</strong> más que el precio ({Math.round(lectura.pct)}%).</p>
            : <p className="text-emerald-700">No pagaste de más: salió igual o menos que el precio.</p>)}
        </div>
      ) : (
        <p className="text-nota text-gray-500">El monto del movimiento es lo que te descontaron en {monedaCuenta}; acá va lo que te cobraron en la otra moneda.</p>
      )}
    </div>
  )
}
