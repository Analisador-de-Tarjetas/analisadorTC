// src/components/History/BotonVerCuenta.jsx
//
// v2.684.0: 🔍 DE UN MOVIMIENTO A SU CUENTA.
//
// "Desde los movimientos, con una lupa, poder ir a la cuenta en la que está
// ese movimiento por si necesito ver algo."
//
// El detalle de la cuenta se abre ENCIMA de Movimientos, no navegando a
// Cuentas: lo mirás, cerrás y seguís donde estabas en la lista, con los
// mismos filtros. Es el mismo `DetalleCuenta` de Cuentas, no una copia.
import { Suspense } from 'react'
import { pantalla } from '../../utils/pantallaLazy'

// Entra recién al tocar la lupa: es una pantalla grande que la lista no necesita.
const DetalleCuenta = pantalla(() => import('../Cuentas/DetalleCuenta'))

/**
 * La lupa chiquita, al lado del nombre de la cuenta. No abre el movimiento.
 * v2.698.0: con `comp`, la cuenta se abre EN ese movimiento (su mes y su día),
 * no en el mes de hoy: ir a la cuenta es ir a buscar ESE movimiento ahí.
 */
export default function BotonVerCuenta({ cuenta, comp = null, onVer, className = '' }) {
  if (!cuenta || !onVer) return null
  return (
    <button type="button"
            onClick={(e) => { e.stopPropagation(); onVer(cuenta, comp) }}
            title={`Ver la cuenta ${cuenta.nombre}`}
            aria-label={`Ver la cuenta ${cuenta.nombre}`}
            className={`toque flex-shrink-0 rounded-md px-1 text-aux text-gray-500 hover:text-brand-700 hover:bg-brand-50 transition-colors ${className}`}>
      🔍
    </button>
  )
}

/** El detalle de la cuenta, flotando sobre la pantalla que lo pidió. */
export function CuentaAbierta({ cuenta, foco = null, onClose }) {
  if (!cuenta) return null
  return (
    <Suspense fallback={null}>
      <DetalleCuenta cuenta={cuenta} foco={foco} onClose={onClose} />
    </Suspense>
  )
}
