// src/components/History/ficha/SeccionCambio.jsx
//
// v2.930.0: 💱 un cambio de moneda ADENTRO de una cuenta, entero, desde
// cualquiera de sus dos patas (`armarCambio`). Solo muestra: borrar o copiar
// una pata ya lleva a la otra (comprobantesService / copiarMovimiento).
import { formatMonto } from '../../../utils/dinero'
import { armarCambio } from '../../../utils/cambioEnCuenta'

export default function SeccionCambio({ c, comprobantes = [] }) {
  const cb = armarCambio(c, comprobantes)
  if (!cb) return null
  return (
    <div className="space-y-1 text-aux" data-seccion-cambio>
      {cb.sale && (
        <p className="flex justify-between gap-2"><span className="text-gray-600">↗️ Salió</span>
          <strong className="tabular-nums text-rose-700">−{formatMonto(cb.sale.monto, cb.sale.moneda)}</strong></p>
      )}
      {cb.entra && (
        <p className="flex justify-between gap-2"><span className="text-gray-600">↘️ Entró</span>
          <strong className="tabular-nums text-emerald-700">+{formatMonto(cb.entra.monto, cb.entra.moneda)}</strong></p>
      )}
      {cb.tipoCambio && <p className="text-nota text-gray-500">Tipo de cambio: ${cb.tipoCambio.toLocaleString('es-AR', { maximumFractionDigits: 2 })}</p>}
      <p className="text-nota text-gray-500">
        Los dos en la misma cuenta, cada uno en su saldo. No es ingreso ni gasto: borrar o copiar uno lleva al otro.
      </p>
      {!cb.completo && <p className="text-nota text-amber-700">⚠️ No encuentro la otra mitad del cambio.</p>}
    </div>
  )
}
