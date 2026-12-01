// src/components/History/ficha/SeccionPagoDividido.jsx
//
// v2.836.0: 💸 el pago repartido entre varias cuentas. Cada parte baja el saldo
// de su cuenta; el total es la suma de las partes, no una copia.
import { formatMonto } from '../../../utils/dinero'

export default function SeccionPagoDividido({ c, dividido, cuentaDe }) {
  return (
    <>
    {/* ─── v2.633.0: EL PAGO ENTERO, REPARTIDO ENTRE DOS CUENTAS ───
        Una salida de $22.000 pagada con $18.000 en efectivo y $4.000 de
        una tarjeta son dos movimientos de verdad, cada uno bajando el
        saldo de su cuenta. Vistos de a uno no se entienden: $4.000 suelto
        no es lo que costó la salida. */}
    {dividido && (() => {
      const money = (v) => formatMonto(v, c.moneda)
      return (
        <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl space-y-1">
          <p className="text-aux font-semibold text-blue-900 uppercase tracking-wide">
            🔀 Pagado entre {dividido.cuantas} cuentas
          </p>
          <p className="text-aux text-gray-700">
            En total salieron <strong>{money(dividido.total)}</strong>, repartidos así:
          </p>
          <div className="pt-1.5 mt-1 border-t border-blue-200/70 space-y-1">
            {dividido.patas.map(p => {
              const cta = cuentaDe(p.cuenta_origen_id)
              const esEste = p.id === c.id
              return (
                <div key={p.id} className="flex items-center gap-2 text-nota">
                  <span className="w-4 text-center shrink-0">{cta?.icono || '•'}</span>
                  <span className={`min-w-0 truncate ${esEste ? 'font-bold text-blue-900' : 'text-gray-600'}`}>
                    {cta?.nombre || 'Sin cuenta'}{esEste ? ' · estás acá' : ''}
                  </span>
                  <span className="ml-auto shrink-0 text-gray-600">{money(p.monto)}</span>
                </div>
              )
            })}
          </div>
          <p className="text-nota text-gray-500 leading-relaxed pt-1">
            Cada parte le baja el saldo a su propia cuenta. El gasto no se cuenta dos
            veces: los importes son partes del total, no copias.
          </p>
          {!dividido.completa && (
            <p className="text-nota text-amber-800 leading-relaxed">
              ⚠️ Este pago se cargó en {dividido.esperadas} partes y acá hay{' '}
              {dividido.cuantas}. Si borraste una a mano, el total de arriba ya no es
              el de la salida.
            </p>
          )}
        </div>
      )
    })()}
    </>
  )
}
