// src/components/History/ficha/SeccionRecarga.jsx
//
// v2.836.0: 🔄 la recarga con tarjeta, vista desde cualquiera de sus patas.
// Salió de ComprobanteModal tal cual: liquidez, deuda y costo NUNCA se suman,
// y el reparto se guarda en la pata que ENTRA (`guardarDestinoRecarga`).
import { formatMonto } from '../../../utils/dinero'
import { destinoDeLaCompra, mesLabel } from '../../../utils/tarjetas'
import { rolDeLaPata } from '../../../utils/recargaTarjeta'
import { claseElegida } from '../../../utils/claseIngreso'
import { TEXTO_RECARGA, destinoDeLaRecarga } from '../../../utils/recargas'
import EditorDestinoRecarga from '../../UI/DestinoRecarga'

export default function SeccionRecarga({ c, recarga, recargaSuelta, esIngreso, cuentaDe, cuentaDestino,
                                         guardando, guardarDestinoRecarga, onClasificar }) {
  return (
    <>
    {/* ⚠️ v2.676.0: UNA RECARGA NO ES UN INGRESO. Preguntarle "¿qué tipo
        de ingreso es?" ya daba por hecho lo que no es. Con `recarga_id`
        no hay nada que elegir: se dice qué es y dónde cuenta. */}
    {esIngreso && c.recarga_id && (
      <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl">
        <p className="text-aux text-amber-900 font-medium">🔄 ¿Qué tipo de movimiento es?</p>
        <p className="text-cuerpo font-semibold text-amber-900 mt-1">💳 Recarga con tarjeta</p>
        <p className="text-aux text-amber-800 mt-0.5 leading-relaxed">{TEXTO_RECARGA}</p>
      </div>
    )}
    {esIngreso && recargaSuelta && (
      <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl">
        <p className="text-aux text-amber-900 font-medium">🔄 ¿Qué tipo de movimiento es?</p>
        <p className="text-cuerpo font-semibold text-amber-900 mt-1">💳 Recarga con tarjeta</p>
        <p className="text-aux text-amber-800 mt-0.5 leading-relaxed">{TEXTO_RECARGA}</p>
        <p className="text-nota text-amber-800/80 mt-1">
          {claseElegida(c) ? 'Lo marcaste como recarga.' : 'Deducido de las recargas que ya marcaste.'}
          {onClasificar ? ' Si no lo es, cambialo en 💼 Tipo de ingreso.' : ''}
        </p>
      </div>
    )}
    {/* v2.697.0: LA RECARGA CARGADA A MANO — lo que se sabe, y lo que no */}
    {recargaSuelta && (
      <div className="p-3 bg-orange-50 border border-orange-100 rounded-xl space-y-1.5">
        <p className="text-aux font-semibold text-orange-900 uppercase tracking-wide">
          💳 Recarga con tarjeta · cargada a mano
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-lg bg-white border border-emerald-200 px-2 py-1.5">
            <p className="text-nota font-semibold text-emerald-700 uppercase">💰 Disponés ahora</p>
            <p className="text-cuerpo font-bold text-emerald-700">+{formatMonto(c.monto, c.moneda)}</p>
            <p className="text-nota text-gray-500">de liquidez{cuentaDestino ? ` en ${cuentaDestino.nombre}` : ''}</p>
          </div>
          <div className="rounded-lg bg-white border border-gray-200 px-2 py-1.5">
            <p className="text-nota font-semibold text-gray-500 uppercase">💳 Debés</p>
            <p className="text-aux font-semibold text-gray-500">sin dato</p>
            <p className="text-nota text-gray-500">no está atada al cargo en la tarjeta</p>
          </div>
          <div className="rounded-lg bg-white border border-gray-200 px-2 py-1.5">
            <p className="text-nota font-semibold text-gray-500 uppercase">💸 Te cuesta</p>
            <p className="text-aux font-semibold text-gray-500">sin dato</p>
            <p className="text-nota text-gray-500">sin el cargo no se puede calcular la comisión</p>
          </div>
        </div>
        <EditorDestinoRecarga neto={Number(c.monto) || 0} destino={destinoDeLaRecarga(c)}
                              guardando={guardando === 'recarga_destino'}
                              onGuardar={guardarDestinoRecarga} />
        <p className="text-nota text-gray-500 leading-relaxed">
          Se cargó como una transferencia, no con el botón 💳 Recargar: por eso no se ve la deuda en la
          tarjeta ni la comisión. {TEXTO_RECARGA}
        </p>
      </div>
    )}
    {recarga && (() => {
      const cIngreso = cuentaDe(recarga.ingreso?.cuenta_destino_id)
      const cTarjeta = cuentaDe(recarga.cargo?.cuenta_origen_id)
      const cDestino = cuentaDe(recarga.traspaso?.cuenta_destino_id)
      const enResumen = recarga.cargo && cTarjeta
        ? destinoDeLaCompra(recarga.cargo, cTarjeta) : null
      const money = (v) => formatMonto(v, c.moneda)
      const ROL = {
        cargo_tarjeta:  { icono: '💳', que: 'Cargo en la tarjeta' },
        ingreso_cuenta: { icono: '✅', que: 'Entrada de la plata' },
        traspaso:       { icono: '🔀', que: 'Salida hacia la otra cuenta' },
      }
      return (
        <div className="p-3 bg-orange-50 border border-orange-100 rounded-xl space-y-1.5">
          <p className="text-aux font-semibold text-orange-900 uppercase tracking-wide">
            💳 Recarga con tarjeta{recarga.via ? ` · ${recarga.via}` : ''}
          </p>
          {/* ─── v2.676.0: LOS TRES NÚMEROS, Y NINGUNO SE SUMA CON OTRO ───
              "Quiero que cuando vea una recarga entienda inmediatamente:
              esta plata está disponible ahora, pero no es plata que gané."
              Liquidez (sube la caja), deuda (la tarjeta) y costo (el único
              gasto de la operación). */}
          {/* Con una pata de menos los números saldrían a medias: se avisa abajo. */}
          {!recarga.incompleta && <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-lg bg-white border border-emerald-200 px-2 py-1.5">
              <p className="text-nota font-semibold text-emerald-700 uppercase">💰 Disponés ahora</p>
              <p className="text-cuerpo font-bold text-emerald-700">+{money(recarga.neto)}</p>
              <p className="text-nota text-gray-500">de liquidez{cIngreso ? ` en ${cIngreso.nombre}` : ''}</p>
            </div>
            <div className="rounded-lg bg-white border border-rose-200 px-2 py-1.5">
              <p className="text-nota font-semibold text-rose-700 uppercase">💳 Debés</p>
              <p className="text-cuerpo font-bold text-rose-700">{money(recarga.total)}</p>
              {/* v2.677.0: CUÁNDO se paga, en su propia línea. Con varias
                  recargas a la vez, es lo que dice cuándo pega cada una. */}
              {enResumen && !enResumen.enNinguno && (
                <p className="text-nota font-semibold text-rose-800 mt-0.5">
                  📅 Se paga en el resumen de <span className="capitalize">{mesLabel(enResumen.mes)}</span>
                </p>
              )}
              <p className="text-nota text-gray-500">
                1 pago · {cTarjeta?.nombre || 'la tarjeta'}
              </p>
            </div>
            <div className="rounded-lg bg-white border border-orange-300 px-2 py-1.5">
              <p className="text-nota font-semibold text-orange-700 uppercase">💸 Te cuesta</p>
              <p className="text-cuerpo font-bold text-orange-700">{money(recarga.interes)}</p>
              <p className="text-nota text-gray-500">
                de comisión{recarga.pct ? ` (${String(recarga.pct).replace('.', ',')}%)` : ''} · es gasto financiero
              </p>
            </div>
          </div>}
          {/* v2.679.0: en qué se va esta plata — se guarda en la pata que
              ENTRA, estés parado en la pata que estés */}
          {!recarga.incompleta && recarga.ingreso && (
            <EditorDestinoRecarga neto={recarga.neto} destino={destinoDeLaRecarga(recarga.ingreso)}
                                  guardando={guardando === 'recarga_destino'}
                                  onGuardar={guardarDestinoRecarga} />
          )}
          {recarga.traspaso && (
            <p className="text-aux text-gray-700">
              🔀 La plata entró {cIngreso ? `a ${cIngreso.nombre}` : ''} y salió hacia{' '}
              <strong>{cDestino?.nombre || 'otra cuenta'}</strong>, que es donde queda
            </p>
          )}
          <p className="text-nota text-gray-500 leading-relaxed">
            {TEXTO_RECARGA} El gasto real aparece cuando usás esa plata para comprar algo.
          </p>

          {/* LA TRAZABILIDAD: las patas, y cuál estás mirando */}
          <div className="pt-1.5 mt-1 border-t border-orange-200/70 space-y-1">
            {recarga.patas.map(p => {
              // Con `rolDeLaPata` y no con `p.recarga_rol`: las recargas
              // viejas no traen el campo y el rol se deduce del tipo.
              const rol = ROL[rolDeLaPata(p)] || { icono: '•', que: 'Movimiento' }
              const esEste = p.id === c.id
              return (
                <div key={p.id} className="flex items-center gap-2 text-nota">
                  <span className="w-4 text-center shrink-0">{rol.icono}</span>
                  <span className={`min-w-0 truncate ${esEste ? 'font-bold text-orange-900' : 'text-gray-600'}`}>
                    {rol.que}{esEste ? ' · estás acá' : ''}
                  </span>
                  <span className="ml-auto shrink-0 text-gray-600">{money(p.monto)}</span>
                </div>
              )
            })}
          </div>
          {recarga.incompleta && (
            <p className="text-nota text-amber-800 leading-relaxed pt-1">
              ⚠️ Falta una de las patas de esta recarga. Si borraste una a mano, los
              números de arriba quedan a medias — se borran las dos juntas.
            </p>
          )}
        </div>
      )
    })()}
    </>
  )
}
