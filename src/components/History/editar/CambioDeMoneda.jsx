// src/components/History/editar/CambioDeMoneda.jsx
//
// v2.962.0: 💱 los tres números de una compra o venta de moneda en el editor:
// cuánto salió, a qué precio y cuánto entró. Ligados (`recalcularCambio`):
// tocar uno arrastra al que corresponde. No guarda nada: cambia el `form` del
// editor, y al guardar `camposDelCambio` escribe los dos lados.
import { useState } from 'react'
import { montosDelCambio, precioDelCambio, recalcularCambio } from '../../../utils/edicionCambio'
import { formatMonto } from '../../../utils/dinero'

export default function CambioDeMoneda({ form, lados, onCambiar }) {
  const montos = montosDelCambio(form, lados)
  const [precioTxt, setPrecioTxt] = useState(() => {
    const p = precioDelCambio(lados, montos)
    return p == null ? '' : String(p)
  })
  const [texto, setTexto] = useState(() => ({ sale: String(montos.sale || ''), entra: String(montos.entra || '') }))

  const tocar = (campo, valor) => {
    const r = recalcularCambio(lados, montos, precioTxt === '' ? null : precioTxt, campo, valor)
    setTexto({ sale: campo === 'sale' ? valor : String(r.sale || ''), entra: campo === 'entra' ? valor : String(r.entra || '') })
    if (campo === 'precio') setPrecioTxt(valor)
    else if (r.precio != null) setPrecioTxt(String(r.precio))
    onCambiar({ [lados.sale.campo]: r.sale, [lados.entra.campo]: r.entra })
  }

  const etiquetaSale = lados.venta ? `${lados.sale.moneda} que vendiste` : `${lados.sale.moneda} que pagaste`
  const etiquetaEntra = lados.venta ? `${lados.entra.moneda} que recibiste` : `${lados.entra.moneda} que compraste`
  const pesosCalc = lados.pesos && Number(precioTxt) > 0
    ? (lados.pesos === 'entra' ? montos.sale : montos.entra) * Number(precioTxt) : null

  return (
    <div className="col-span-2 rounded-lg border border-emerald-200 bg-white/70 p-3 space-y-2" data-cambio-moneda>
      <p className="text-aux font-semibold text-gray-800">
        💱 {lados.venta ? `Venta de ${lados.sale.moneda}` : lados.pesos ? `Compra de ${lados.entra.moneda}` : `Cambio ${lados.sale.moneda} → ${lados.entra.moneda}`}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">{etiquetaSale}</label>
          <input type="number" step="0.01" min="0" className="input" inputMode="decimal"
                 value={texto.sale} onChange={(e) => tocar('sale', e.target.value)} data-cambio-sale />
        </div>
        {lados.pesos && (
          <div>
            <label className="label">Precio ($ por {lados.extranjera})</label>
            <input type="number" step="0.01" min="0" className="input" inputMode="decimal"
                   value={precioTxt} onChange={(e) => tocar('precio', e.target.value)} data-cambio-precio />
          </div>
        )}
        <div className={lados.pesos ? 'col-span-2' : ''}>
          <label className="label">{etiquetaEntra}</label>
          <input type="number" step="0.01" min="0" className="input" inputMode="decimal"
                 value={texto.entra} onChange={(e) => tocar('entra', e.target.value)} data-cambio-entra />
        </div>
      </div>
      {pesosCalc != null && (
        <p className="text-nota text-gray-600" data-cambio-cuenta>
          {formatMonto(lados.pesos === 'entra' ? montos.sale : montos.entra, lados.extranjera)} × ${Number(precioTxt).toLocaleString('es-AR')} = {formatMonto(Math.round(pesosCalc * 100) / 100, 'ARS')}
        </p>
      )}
      <p className="text-nota text-gray-600">
        Se corrigen los dos lados: lo que sale de una cuenta y lo que entra en la otra. Si cambiás el precio se recalculan los pesos; si cambiás los pesos, el precio.
      </p>
    </div>
  )
}
