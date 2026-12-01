// src/components/History/ficha/SeccionReintegro.jsx
//
// v2.943.0: 🎁 el reintegro de una compra, y DÓNDE se acreditó. Se ve desde la
// compra (los reintegros que la nombran) y desde el reintegro mismo.
//
// El banco a veces avisa "te lo devolvemos en la cuenta" y termina
// descontándolo del resumen (o al revés). Desde acá se pasa de un destino al
// otro con `cambiosAlMoverReintegro`: queda igual que si se hubiera cargado
// así desde el principio. Escribe SOLO el movimiento del reintegro, y solo al
// tocar "Guardar". El importe y la compra no se tocan.
import { useMemo, useState } from 'react'
import { formatMonto } from '../../../utils/dinero'
import { reintegrosDe, cambiosAlMoverReintegro } from '../../../utils/reintegro'
import { resumenDeLaCompra, mesLabel } from '../../../utils/tarjetas'
import { sumarMesesKey } from '../../../utils/fechasMes'
import { actualizarComprobante } from '../../../services/comprobantesService'
import { mensajeDeError } from '../../../utils/erroresFirebase'
import SelectorCuenta from '../../Cuentas/SelectorCuenta'

const MESES_A_ELEGIR = 4

function Reintegro({ r, compra, cuentas }) {
  const tarjetas = cuentas.filter(x => x.tipo === 'tarjeta_credito')
  const tarjetaDeLaCompra = compra?.tipo === 'pago_tarjeta' ? cuentas.find(x => x.id === compra.cuenta_origen_id) : null
  const enResumen = !!r.credito_resumen
  const destino = cuentas.find(x => x.id === r.cuenta_destino_id)
  const [editando, setEditando] = useState(false)
  const [aResumen, setAResumen] = useState(enResumen)
  const [tarjetaId, setTarjetaId] = useState((enResumen ? destino?.id : tarjetaDeLaCompra?.id) || tarjetas[0]?.id || '')
  const tarjeta = cuentas.find(x => x.id === tarjetaId) || null
  // de entrada, el resumen que cobra la compra; el banco suele acreditarlo ahí,
  // en el anterior (si lo cobró antes del cierre) o en alguno de los que siguen
  const primero = useMemo(() => resumenDeLaCompra(compra?.fecha || r.fecha, tarjeta || 0), [compra?.fecha, r.fecha, tarjeta])
  const meses = useMemo(() => Array.from({ length: MESES_A_ELEGIR + 1 }, (_, i) => sumarMesesKey(primero, i - 1)), [primero])
  const [mes, setMes] = useState(r.resumen_mes || '')
  const mesElegido = meses.includes(mes) || (mes && mes === r.resumen_mes) ? mes : primero
  const [cuentaId, setCuentaId] = useState(!enResumen ? r.cuenta_destino_id : null)
  const [estado, setEstado] = useState(null) // null | 'guardando' | 'ok' | error

  const cambios = cambiosAlMoverReintegro(r, {
    aResumen, tarjeta, cuentaId, resumenMes: mesElegido, resumenLabel: mesLabel(mesElegido).toLowerCase(),
    origen: tarjeta?.nombre || '', receptor: compra?.receptor || '',
  })
  const guardar = async () => {
    if (!cambios) return
    setEstado('guardando')
    try { await actualizarComprobante(r.id, cambios); setEstado('ok'); setEditando(false) }
    catch (e) { setEstado(mensajeDeError(e)) }
  }

  return (
    <div className="space-y-2" data-reintegro={r.id}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-aux text-gray-700 min-w-0">
          {enResumen
            ? <>💳 Descontado del resumen de <strong>{destino?.nombre || 'la tarjeta'}</strong>{r.resumen_mes ? <> · <span className="capitalize">{mesLabel(r.resumen_mes)}</span></> : ''}</>
            : <>🏦 Entró a <strong>{destino?.nombre || 'una cuenta'}</strong></>}
        </span>
        <strong className="text-aux tabular-nums text-emerald-700 shrink-0">+{formatMonto(r.monto, r.moneda)}</strong>
      </div>
      {estado === 'ok' && <p className="text-nota text-emerald-700" data-reintegro-movido>✓ Listo: el reintegro quedó en su nuevo destino.</p>}
      {!editando ? (
        <button type="button" onClick={() => { setEditando(true); setEstado(null) }} data-cambiar-destino-reintegro
                className="px-3 py-2 rounded-lg text-aux font-semibold border border-gray-300 bg-white text-gray-700">
          ✏️ Cambiar dónde se acreditó
        </button>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-2 space-y-2" data-editar-destino-reintegro>
          <div className="grid grid-cols-2 gap-1.5">
            {[[false, '🏦 En una cuenta', 'Te entró la plata'], [true, '💳 En el resumen', 'Pagás menos la tarjeta']].map(([v, t, d]) => (
              <button key={t} type="button" onClick={() => setAResumen(v)} aria-pressed={aResumen === v}
                      data-destino-reintegro={v ? 'resumen' : 'cuenta'}
                      className={`rounded-lg px-2 py-2 text-left border ${aResumen === v ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-700 border-gray-200'}`}>
                <span className="block text-aux font-semibold">{t}</span>
                <span className={`block text-nota ${aResumen === v ? 'text-white/80' : 'text-gray-500'}`}>{d}</span>
              </button>
            ))}
          </div>
          {aResumen ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {!tarjetaDeLaCompra && (
                <select className="input" value={tarjetaId} onChange={(e) => setTarjetaId(e.target.value)} aria-label="Tarjeta" data-tarjeta-reintegro>
                  {tarjetas.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
              )}
              <select className="input" value={mesElegido} onChange={(e) => setMes(e.target.value)} aria-label="Resumen" data-mes-reintegro>
                {[...new Set([...meses, ...(r.resumen_mes ? [r.resumen_mes] : [])])].sort().map(m => (
                  <option key={m} value={m}>Resumen de {mesLabel(m).toLowerCase()}</option>
                ))}
              </select>
            </div>
          ) : (
            <SelectorCuenta label="¿A qué cuenta entró?" value={cuentaId} onChange={setCuentaId}
                            placeholder="— Elegí la cuenta —" tiposCompatibles={['banco', 'billetera']} />
          )}
          <p className="text-nota text-gray-600">
            {aResumen
              ? 'No suma como ingreso: el resumen te viene más chico. Baja la deuda de la tarjeta.'
              : 'Suma al saldo de esa cuenta y cuenta como ingreso del mes (tipo reintegro).'}
          </p>
          <div className="flex gap-1.5">
            <button type="button" disabled={!cambios || estado === 'guardando'} onClick={guardar} data-guardar-destino-reintegro
                    className="px-3 py-2 rounded-lg text-aux font-semibold bg-brand-600 text-white disabled:opacity-50">
              {estado === 'guardando' ? 'Guardando…' : 'Guardar'}
            </button>
            <button type="button" onClick={() => setEditando(false)} className="px-3 py-2 rounded-lg text-aux text-gray-600">Cancelar</button>
          </div>
          {estado && estado !== 'guardando' && estado !== 'ok' && <p className="text-nota text-rose-700" role="alert">No pude guardarlo: {estado}</p>}
        </div>
      )}
    </div>
  )
}

/** Nada que mostrar si el movimiento no es un reintegro ni tiene uno atado. */
export function tieneReintegro(c, comprobantes) {
  return reintegrosDe(c, comprobantes).length > 0
}

export default function SeccionReintegro({ c, comprobantes = [], cuentas = [] }) {
  const lista = reintegrosDe(c, comprobantes)
  if (!lista.length) return null
  const compra = c.reintegro_tarjeta ? comprobantes.find(x => x.id === c.comprobante_origen_id) || null : c
  return (
    <div className="space-y-3" data-seccion-reintegro>
      {c.reintegro_tarjeta && compra && (
        <p className="text-nota text-gray-500">Por la compra en {compra.receptor || 'el comercio'} del {String(compra.fecha || '').split('-').reverse().join('/')}.</p>
      )}
      {lista.map(r => <Reintegro key={r.id} r={r} compra={compra} cuentas={cuentas} />)}
    </div>
  )
}
