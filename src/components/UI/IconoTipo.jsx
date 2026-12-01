// src/components/UI/IconoTipo.jsx
// v2.134.0: ícono del tipo de movimiento. Casi todos son un emoji, pero el QR
// no tiene uno decente (se venía usando "◳", que no se entiende), así que se
// dibuja el mismo SVG que ya mostraba la carga manual.
//
// OJO: IconoTipo devuelve un SVG para el QR, así que NO sirve dentro de un
// <option> ni en un `title`. Para esos casos seguí usando TIPO_ICON.
import { TIPO_ICON, varianteComprobante } from '../../utils/tiposComprobante'

export const IconoQR = ({ className = 'w-6 h-6' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm12-2h2v2h-2v-2zm-4 0h2v2h-2v-2zm2 2h2v2h-2v-2zm-2 2h2v2h-2v-2zm2 2h2v2h-2v-2zm2-2h2v2h-2v-2zm2-2h2v2h-2v-2zm0 4h2v2h-2v-2z"/>
  </svg>
)

// v2.168.0: pasándole el `comprobante` (en vez de solo el tipo) el ícono lo
// decide la variante: un cobro en efectivo muestra 💰 y no la flecha de
// transferencia, y un QR cobrado con crédito muestra el QR.
// v2.950.0: `perspectiva` ({ cuentaId } o { signo }): la flecha de una
// transferencia apunta para donde fue la plata en ESA cuenta.
export default function IconoTipo({ tipo, comprobante = null, cuentas = null, perspectiva = undefined, className = 'w-3 h-3', fallback = '•' }) {
  const v = comprobante ? varianteComprobante(comprobante, cuentas, perspectiva) : null
  if (v ? v.iconoQR : tipo === 'pago_qr') {
    return <IconoQR className={`inline-block align-[-0.15em] ${className}`} />
  }
  return <>{(v ? v.icon : TIPO_ICON[tipo]) || fallback}</>
}
