// src/components/UI/BloqueReintegro.jsx
// v2.211.0: el reintegro de la tarjeta, en un solo lugar.
//
// Los bancos devuelven un porcentaje de algunas compras con crédito. Esa plata
// NO es un gasto menor: es un ingreso que entra a otra cuenta, días después,
// y se registra aparte (como `transferencia_recibida` de clase `reintegro`).
//
// Este bloque se preguntaba igual —palabra por palabra— en la carga manual y en
// el modal de gasto de la pestaña Tarjeta. Estaba duplicado: si cambiaba el
// criterio había que acordarse de tocar los dos. Ahora es uno solo.
//
// v2.268.0: el reintegro no siempre cae en una cuenta. Muchas promos lo
// acreditan DIRECTO EN EL PRÓXIMO RESUMEN: no te entra plata a ningún lado,
// te viene más barato lo que tenés que pagar. Son dos destinos distintos y
// mueven cosas distintas, así que ahora se elige cuál.
//
// v2.272.0: las promos no vienen con el monto, vienen con la REGLA —"25% de
// reintegro, tope $30.000"—. Con la regla cargada, el monto se calcula solo y
// el tope no se olvida (que es el error típico: solo aparece en las compras
// grandes, justo donde más duele equivocarse).
//
// ⚠️ v2.618.0: EL REINTEGRO NO ES DE LA TARJETA. Este bloque vivía solo en los
// dos formularios de compra con crédito, y la promo que devuelve plata no
// necesita una tarjeta: cargás nafta en YPF, pagás con débito y el 10% de Club
// La Gaceta te queda en el saldo de la app de YPF. Ahora entra también en el
// modal de pago de un servicio, y la opción "en el resumen" —que sí es de
// tarjeta— se ofrece solo cuando hay una (`permiteResumen`).

import { useEffect } from 'react'
import SelectorCuenta from '../Cuentas/SelectorCuenta'
import { calcularReintegro, explicarReintegro, costoNeto, PORCENTAJES_REINTEGRO } from '../../utils/reintegro'

export default function BloqueReintegro({
  activo, onActivo, monto, onMonto, cuentaId, onCuenta, className = '',
  // v2.268.0: 'cuenta' (default) | 'resumen'
  destino = 'cuenta', onDestino,
  // v2.618.0: sin tarjeta no hay resumen donde acreditarlo
  permiteResumen = true,
  titulo = '🎁 ¿Te hicieron un reintegro por este pago?',
  ayudaCuenta = '💡 Por lo general es la misma cuenta desde la que se paga esta tarjeta',
  tarjeta = null,        // para nombrar dónde se acredita
  mesResumenLabel = '',  // "agosto 2026", si se sabe en qué resumen cae
  // v2.272.0: calcular el monto con la regla de la promo
  montoCompra = 0,       // lo que se está gastando, para sacar el %
  modo = 'pct', onModo,  // 'pct' (calculado) | 'manual'
  pct = '', onPct,
  tope = '', onTope,
  fmt = (v) => String(v),
}) {
  const enResumen = permiteResumen && destino === 'resumen'
  const porPct = modo !== 'manual'
  const calc = calcularReintegro(montoCompra, pct, tope)

  // En modo % el monto es DERIVADO: se recalcula ante cualquier cambio, incluido
  // el monto de la compra. Si no, editabas la compra después de cargar la promo
  // y el reintegro quedaba con el número viejo, que es justo el error que este
  // bloque vino a evitar. Para ponerlo a mano está el otro modo.
  useEffect(() => {
    if (!activo || !porPct) return
    const valor = calc.valido ? String(calc.monto) : ''
    if (String(monto ?? '') !== valor) onMonto(valor)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, porPct, calc.monto, calc.valido])

  return (
    <div className={className}>
      <p className="text-aux font-medium text-gray-700 mb-1.5">{titulo}</p>
      <div className="flex gap-1.5 mb-2">
        <button type="button" onClick={() => onActivo(false)}
                className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                  !activo ? 'bg-gray-600 text-white' : 'bg-white text-gray-500 border border-gray-200'
                }`}>No</button>
        <button type="button" onClick={() => onActivo(true)}
                className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                  activo ? 'bg-emerald-600 text-white' : 'bg-white text-gray-500 border border-gray-200'
                }`}>Sí, tuvo reintegro</button>
      </div>
      {activo && (
        <div className="space-y-2 animate-slide-up">

          {/* v2.272.0: ¿lo sabés de memoria o lo sacamos de la promo? */}
          <div className="flex gap-1.5">
            <button type="button" onClick={() => onModo?.('pct')}
                    className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                      porPct ? 'bg-emerald-600 text-white' : 'bg-white text-gray-500 border border-gray-200'
                    }`}>% de la promo</button>
            <button type="button" onClick={() => onModo?.('manual')}
                    className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                      !porPct ? 'bg-emerald-600 text-white' : 'bg-white text-gray-500 border border-gray-200'
                    }`}>Monto exacto</button>
          </div>

          {porPct && (
            <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-lg space-y-2">
              <div>
                <label className="label">¿Qué porcentaje devuelven?</label>
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {PORCENTAJES_REINTEGRO.map(p => (
                    <button key={p} type="button"
                            onClick={() => onPct?.(String(p))}
                            className={`px-2.5 py-2 rounded-full text-aux font-semibold transition-colors ${
                              Number(pct) === p
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white text-gray-600 border border-gray-200 hover:border-emerald-300'
                            }`}>{p}%</button>
                  ))}
                </div>
                <input type="number" step="0.01" min="0" max="100" className="input text-cuerpo" inputMode="decimal"
                       value={pct} onChange={(e) => onPct?.(e.target.value)}
                       placeholder="…o escribilo (ej: 25)" />
              </div>

              <div>
                <label className="label">Tope de reintegro por compra (opcional)</label>
                <input type="number" step="0.01" min="0" className="input text-cuerpo" inputMode="decimal"
                       value={tope} onChange={(e) => onTope?.(e.target.value)}
                       placeholder="Ej: 30000 — dejalo vacío si no hay tope" />
              </div>

              {/* La cuenta, dicha en una línea */}
              {calc.valido ? (
                <div className={`p-2 rounded-lg ${calc.aplicoTope ? 'bg-amber-50 border border-amber-100' : 'bg-emerald-50 border border-emerald-100'}`}>
                  <p className={`text-aux leading-relaxed ${calc.aplicoTope ? 'text-amber-800' : 'text-emerald-800'}`}>
                    {calc.aplicoTope ? '⚠️ ' : '✅ '}
                    Sobre {fmt(montoCompra)}: {explicarReintegro(calc, fmt)}
                  </p>
                  {/* ⚠️ v2.618.0: la cuenta que uno hace en la cabeza, escrita —
                      y con la aclaración que la hace cierta: de la cuenta salen
                      los $30.000 igual. El reintegro vuelve después y a otro
                      lado; no es un precio más bajo. */}
                  <p className="text-nota text-gray-600 mt-1 leading-relaxed">
                    En limpio te cuesta <strong>{fmt(costoNeto(montoCompra, calc.monto))}</strong> —
                    pero de la cuenta salen {fmt(montoCompra)} igual: el reintegro te vuelve aparte.
                  </p>
                </div>
              ) : (
                <p className="text-aux text-gray-500">
                  {montoCompra > 0
                    ? 'Elegí el porcentaje y te calculo el monto.'
                    : 'Cargá primero el monto de la compra y te calculo el reintegro solo.'}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="label">
              {porPct ? 'Monto del reintegro (lo calculo yo)' : 'Monto del reintegro'}
            </label>
            <input type="number" step="0.01" min="0" inputMode="decimal"
                   className={`input ${porPct ? 'bg-gray-100 font-semibold' : ''}`}
                   value={monto} onChange={(e) => onMonto(e.target.value)}
                   disabled={porPct} placeholder="0" />
            {porPct && (
              <p className="text-aux text-gray-500 mt-1">
                Se recalcula solo si cambiás el monto de la compra. Si el banco redondeó
                distinto, pasá a “Monto exacto” y ponelo a mano.
              </p>
            )}
          </div>

          {/* v2.268.0: dónde te lo acreditan.
              v2.618.0: sin tarjeta hay un solo destino posible —una cuenta—, y
              una elección con una sola opción no es una elección. */}
          {permiteResumen && (
          <div>
            <label className="label">¿Dónde te lo acreditan?</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" onClick={() => onDestino?.('cuenta')}
                      className={`rounded-lg px-2 py-2 text-left transition-colors border ${
                        !enResumen ? 'bg-emerald-600 text-white border-emerald-600'
                                   : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300'
                      }`}>
                <p className="text-aux font-semibold">🏦 En una cuenta</p>
                <p className={`text-nota leading-tight mt-0.5 ${!enResumen ? 'text-white/80' : 'text-gray-500'}`}>
                  Te entra la plata
                </p>
              </button>
              <button type="button" onClick={() => onDestino?.('resumen')}
                      className={`rounded-lg px-2 py-2 text-left transition-colors border ${
                        enResumen ? 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-white text-gray-600 border-gray-200 hover:border-emerald-300'
                      }`}>
                <p className="text-aux font-semibold">💳 En el resumen</p>
                <p className={`text-nota leading-tight mt-0.5 ${enResumen ? 'text-white/80' : 'text-gray-500'}`}>
                  Pagás menos el mes que viene
                </p>
              </button>
            </div>
          </div>
          )}

          {enResumen ? (
            <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-lg">
              <p className="text-aux text-emerald-800 leading-relaxed">
                Se descuenta de la deuda de <strong>{tarjeta?.nombre || 'la tarjeta'}</strong>
                {mesResumenLabel && <> y del resumen de <strong className="capitalize">{mesResumenLabel}</strong></>}:
                no te entra plata a ninguna cuenta, te viene más barato lo que tenés que pagar.
              </p>
              <p className="text-aux text-emerald-600 mt-1 leading-relaxed">
                No suma como ingreso del mes, y está bien que no lo haga: el gasto de tarjeta se
                cuenta cuando pagás el resumen, y ese resumen ya te va a venir más chico. Contarlo
                además como ingreso sería quedarte con el descuento dos veces.
              </p>
            </div>
          ) : (
            <>
              <SelectorCuenta
                label="¿A qué cuenta va el reintegro?"
                value={cuentaId}
                onChange={onCuenta}
                placeholder="— Elegí la cuenta —"
                tiposCompatibles={['banco', 'billetera']}
                autoSeleccionar={true}
              />
              {ayudaCuenta && <p className="text-aux text-gray-500">{ayudaCuenta}</p>}
            </>
          )}
        </div>
      )}
    </div>
  )
}
