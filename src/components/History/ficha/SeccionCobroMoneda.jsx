// src/components/History/ficha/SeccionCobroMoneda.jsx
// v3.16.0: 💱 en la ficha: si te cobraron en otra moneda, qué cambio te
// aplicaron y cuánto pagaste de más. Se puede cargar o corregir en un
// movimiento que ya existe (el de ayer, por ejemplo).
// ⚠️ Escribe SOLO moneda_original / monto_original / monto_esperado: el monto
// (lo que salió de la cuenta), la fecha y el saldo no se tocan.
import { useState } from 'react'
import { formatMonto } from '../../../utils/dinero'
import { actualizarComprobante } from '../../../services/comprobantesService'
import { mensajeDeError } from '../../../utils/erroresFirebase'
import { camposCobroMoneda, cobroDesde, conversionDelCobro } from '../../../utils/cobroEnOtraMoneda'
import CobroEnOtraMoneda from '../../UI/CobroEnOtraMoneda'

export const llevaSeccionCobroMoneda = (c, esIngreso) => !!c?.id && !esIngreso && !c.interna

export default function SeccionCobroMoneda({ c }) {
  const moneda = c.moneda || 'ARS'
  const conv = conversionDelCobro(c)
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState(() => cobroDesde(c))
  const [estado, setEstado] = useState(null)

  const guardar = async () => {
    setEstado('guardando')
    try { await actualizarComprobante(c.id, camposCobroMoneda(valor, moneda, { borrar: true })); setEstado(null); setEditando(false) }
    catch (e) { setEstado(mensajeDeError(e).detalle) }
  }

  if (!editando) {
    return (
      <div className="space-y-2" data-seccion-cobro-moneda>
        {conv ? (
          <div className="text-aux text-gray-700 space-y-0.5" data-lectura-ficha-cobro>
            <p>Te cobraron <strong>{conv.moneda} {conv.original.toLocaleString('es-AR')}</strong> y salieron <strong>{formatMonto(conv.pagado, moneda)}</strong>
              {conv.tipoCambio ? <> (a {formatMonto(conv.tipoCambio, moneda)} por {conv.moneda})</> : null}.</p>
            {conv.extra !== null && (conv.extra > 0
              ? <p className="text-rose-700" data-extra-ficha>El precio era {formatMonto(conv.esperado, moneda)}: pagaste <strong>{formatMonto(conv.extra, moneda)}</strong> más ({Math.round(conv.pct)}%) por la conversión.</p>
              : <p className="text-emerald-700">El precio era {formatMonto(conv.esperado, moneda)}: no pagaste de más.</p>)}
          </div>
        ) : (
          <p className="text-aux text-gray-500">Si te lo cobraron en dólares (u otra moneda) y la billetera lo convirtió, cargalo para ver cuánto pagaste de más.</p>
        )}
        <button type="button" onClick={() => { setValor(cobroDesde(c) || { moneda: 'USD', original: '', esperado: '' }); setEditando(true) }}
                className="px-3 py-2 rounded-lg text-aux font-semibold border border-gray-300 bg-white text-gray-700" data-editar-cobro-moneda>
          💱 {conv ? 'Corregir' : 'Me lo cobraron en otra moneda'}
        </button>
      </div>
    )
  }
  return (
    <div className="space-y-2" data-seccion-cobro-moneda>
      <CobroEnOtraMoneda valor={valor} onCambiar={setValor} monto={Number(c.monto) || 0} monedaCuenta={moneda} abiertoDeEntrada />
      <div className="flex gap-2">
        <button type="button" className="btn-primary" onClick={guardar} disabled={estado === 'guardando'} data-guardar-cobro-moneda>Guardar</button>
        <button type="button" className="btn-secondary" onClick={() => setEditando(false)}>Cancelar</button>
      </div>
      {estado && estado !== 'guardando' && <p className="text-aux text-rose-700">{estado}</p>}
    </div>
  )
}
