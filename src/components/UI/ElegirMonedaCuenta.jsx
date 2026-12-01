// src/components/UI/ElegirMonedaCuenta.jsx
//
// v2.731.0: "¿pesos o dólares?" para una cuenta que tiene los dos
// (utils/bimonetaria.js). Va pegado al selector de la cuenta, en todos los
// formularios que mueven plata: la moneda es parte de "de dónde sale", no un
// detalle que se busca al final. Con una cuenta de una sola moneda no se dibuja.
import { formatMonto } from '../../utils/dinero'
import { monedasDe, esBimonetaria } from '../../utils/bimonetaria'

const NOMBRE = { ARS: '🇦🇷 Pesos', USD: '💵 Dólares', EUR: '💶 Euros' }

export default function ElegirMonedaCuenta({ cuenta, valor, onElegir, titulo = '¿En qué moneda?', className = '' }) {
  if (!cuenta || !esBimonetaria(cuenta)) return null
  const principal = cuenta.moneda || 'ARS'
  const saldo = (m) => m === principal ? cuenta.saldoActual : cuenta.saldosExtra?.[m]
  return (
    <div className={`space-y-1 ${className}`} role="group" aria-label={titulo}>
      <p className="text-aux text-gray-500">{titulo}</p>
      <div className="flex gap-1.5">
        {monedasDe(cuenta).map(m => (
          <button key={m} type="button" aria-pressed={valor === m} onClick={() => onElegir(m)}
                  className={`flex-1 px-2.5 py-2 rounded-lg border text-aux font-semibold transition-colors ${
                    valor === m ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:border-brand-300'}`}>
            {NOMBRE[m] || m}
            <span className="block text-nota font-normal opacity-80">{formatMonto(Number(saldo(m)) || 0, m)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
