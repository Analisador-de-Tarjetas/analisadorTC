// src/components/UI/UsarAdelanto.jsx
// v2.331.0: "de este pago, ¿cuánto sale del adelanto?".
//
// El problema es el de siempre cuando la plata y el mes no coinciden: cobrás un
// adelanto en agosto pero es sueldo de septiembre, y cuando pagás la tarjeta
// hacés UN solo pago con las dos platas mezcladas. Si ese pago entra entero en
// agosto, agosto queda pagando algo que no es suyo y septiembre se queda con un
// ingreso suelto.
//
// La app ya sabía imputar un movimiento a otro mes (`aplicarImputacion`); lo que
// faltaba era poder partir UN pago entre dos meses. Eso es todo lo que hace este
// bloque: preguntar cuánto sale del adelanto y devolver DOS comprobantes —el
// mismo pago, partido— para que cada mes cargue lo suyo.
//
// En la cuenta y en la tarjeta no cambia nada: los dos movimientos salen de la
// misma cuenta el mismo día y suman exactamente el pago que hiciste.

import { aplicarImputacion } from './SelectorMesImputacion'

const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100

/**
 * Parte un pago en la parte que sale del adelanto y la que sale del mes en curso.
 *
 * @param datos    payload del comprobante YA armado (con su `monto` total)
 * @param usa      cuánto de ese monto sale del adelanto
 * @param mes      mes del adelanto ('YYYY-MM')
 * @param fecha    fecha real del pago
 * @returns array de 1 o 2 payloads listos para guardar
 */
export function partirPagoConAdelanto(datos, { usa = 0, mes = null, fecha = null } = {}) {
  const total = r2(datos?.monto)
  const delAdelanto = r2(Math.min(Math.max(usa, 0), total))
  if (!mes || delAdelanto <= 0) return [datos]

  const resto = r2(total - delAdelanto)
  const fechaPago = fecha || datos.fecha
  const partes = []

  partes.push(aplicarImputacion({ ...datos, monto: delAdelanto }, mes, {
    esIngreso: false,
    fecha: fechaPago,
    concepto: `${datos.concepto || ''}${resto > 0 ? ' — parte pagada con el adelanto' : ''}`.trim(),
  }))
  if (resto > 0) {
    partes.push({ ...datos, monto: resto, concepto: `${datos.concepto || ''} — parte pagada con plata del mes`.trim() })
  }
  return partes
}

export default function UsarAdelanto({
  bolsa,                 // { mes, label, disponible, ... } de utils/adelantos
  valor,                 // string del input (cuánto se usa)
  onCambio,
  montoPago = 0,         // el pago completo, para los atajos y el resto
  fmt = (v) => String(v),
  className = '',
}) {
  if (!bolsa || bolsa.disponible <= 0) return null

  const usa   = Math.max(Number(valor) || 0, 0)
  const tope  = r2(Math.min(bolsa.disponible, montoPago || bolsa.disponible))
  const resto = r2(Math.max((Number(montoPago) || 0) - usa, 0))
  const activo = usa > 0
  const seExcede = usa > bolsa.disponible + 0.01 || (montoPago > 0 && usa > montoPago + 0.01)

  return (
    <div className={`p-3 rounded-xl border ${activo ? 'bg-brand-50 border-brand-200' : 'bg-white border-gray-200'} ${className}`}>
      <p className="text-aux font-semibold text-gray-800">
        💵 Tenés {fmt(bolsa.disponible)} de adelanto imputado a <span className="capitalize">{bolsa.label}</span>
      </p>
      <p className="text-aux text-gray-500 leading-relaxed mt-0.5">
        Esa plata ya está en la cuenta, pero contablemente es de{' '}
        <span className="capitalize">{bolsa.label}</span>. Si parte de este pago sale de ahí, decime
        cuánto y lo guardo partido: cada mes carga lo suyo y el pago sigue siendo uno solo.
      </p>

      <div className="flex flex-wrap gap-1.5 mt-2">
        <button type="button" onClick={() => onCambio('')}
                className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                  !activo ? 'bg-gray-700 text-white border-gray-700' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}>
          Nada, es todo del mes
        </button>
        <button type="button" onClick={() => onCambio(String(tope))}
                className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                  Math.abs(usa - tope) < 0.01 ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-brand-700 border-brand-200 hover:bg-brand-50'
                }`}>
          Usar {fmt(tope)}
        </button>
      </div>

      <div className="mt-2">
        <label className="label">¿Cuánto de este pago sale del adelanto?</label>
        <input type="number" step="0.01" min="0" inputMode="decimal" className="input font-semibold"
               value={valor ?? ''} onChange={(e) => onCambio(e.target.value)} placeholder="0.00" />
      </div>

      {seExcede && (
        <p className="text-aux text-rose-600 mt-1.5">
          ⚠️ No podés usar más de {fmt(Math.min(bolsa.disponible, montoPago || bolsa.disponible))}:
          {usa > bolsa.disponible + 0.01 ? ' es lo que queda del adelanto.' : ' es lo que estás pagando.'}
        </p>
      )}

      {activo && !seExcede && (
        <div className="mt-2 pt-2 border-t border-brand-200/70 space-y-1">
          <p className="text-aux font-semibold text-brand-900">Se van a guardar dos movimientos:</p>
          <div className="flex justify-between text-aux text-brand-800">
            <span>💵 Con el adelanto · cuenta en <span className="capitalize">{bolsa.label}</span></span>
            <strong>{fmt(usa)}</strong>
          </div>
          <div className="flex justify-between text-aux text-gray-700">
            <span>📅 Con plata del mes · cuenta ahora</span>
            <strong>{fmt(resto)}</strong>
          </div>
          <p className="text-aux text-brand-700/80 leading-relaxed">
            Del adelanto te quedan {fmt(r2(Math.max(bolsa.disponible - usa, 0)))} para el resto de{' '}
            <span className="capitalize">{bolsa.label}</span>.
          </p>
        </div>
      )}
    </div>
  )
}
