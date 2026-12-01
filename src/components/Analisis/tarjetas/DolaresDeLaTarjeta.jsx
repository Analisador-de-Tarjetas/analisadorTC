// src/components/Analisis/tarjetas/DolaresDeLaTarjeta.jsx
// v3.20.0: 💵 LOS DÓLARES DE LA TARJETA, debajo de su número en pesos.
//
// Cada resumen con consumos en dólares dice cuánto falta y qué se puede hacer:
//   💵 Pagar en dólares — desde una cuenta con dólares; salda sin conversión
//   🔁 Vino en pesos    — cargás lo que cobró el resumen por esos dólares y sus
//                          impuestos; los dólares quedan saldados y el resumen
//                          en pesos lo suma
// Todo sale de `utils/tarjetaDolares.js`; acá no se calcula nada.
import { useMemo, useState } from 'react'
import ModalBase from '../../UI/ModalBase'
import { useAuth } from '../../../context/AuthContext'
import { useHogar } from '../../../context/HogarContext'
import { useCuentas } from '../../../context/CuentasContext'
import { guardarComprobante } from '../../../services/comprobantesService'
import { formatMonto } from '../../../utils/dinero'
import { fechaAR, hoyISO } from '../../../utils/fechas'
import { mesLabel } from '../../../utils/tarjetas'
import { mensajeDeError } from '../../../utils/erroresFirebase'
import { nombreParaMostrar } from '../../../utils/nombreMovimiento'
import { IMPUESTOS_AL_PAGO, calcularImpuestos } from '../../../utils/servicios/impuestosAlPago'
import { dolaresDeLaTarjeta, pagoEnDolares, conversionAPesos, cuentasConDolares, MONEDA_DOLARES } from '../../../utils/tarjetaDolares'

const num = (v) => Number(String(v ?? '').replace(',', '.')) || 0
const usd = (v) => formatMonto(v, MONEDA_DOLARES)
const ars = (v) => formatMonto(v, 'ARS')

const ESTADO = {
  antesDelCierre: { tono: 'text-emerald-800', texto: (r) => `Todavía no cerró${r.cierre ? ` (cierra el ${fechaAR(r.cierre)})` : ''}: pagalo en dólares y no se convierte.` },
  aPagar:         { tono: 'text-amber-800',   texto: (r) => `Ya cerró: pagalo en dólares${r.vence ? ` hasta el ${fechaAR(r.vence)}` : ''}, o cargá cómo vino en pesos.` },
  vencido:        { tono: 'text-rose-700',    texto: () => 'Venció: si el resumen lo pasó a pesos, cargá cuánto cobró.' },
  saldado:        { tono: 'text-gray-500',    texto: () => 'Saldado.' },
}

function ModalPagarDolares({ tarjeta, resumen, onClose }) {
  const { user } = useAuth() || {}
  const { hogar } = useHogar() || {}
  const { cuentas = [] } = useCuentas() || {}
  const opciones = cuentasConDolares(cuentas)
  const [cuentaId, setCuentaId] = useState(opciones[0]?.id || '')
  const [monto, setMonto] = useState(String(resumen.pendiente))
  const [fecha, setFecha] = useState(hoyISO())
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const cuenta = opciones.find(c => c.id === cuentaId)
  const saldoUsd = (c) => ((c.moneda || 'ARS') === MONEDA_DOLARES ? Number(c.saldoActual) || 0 : Number(c.saldosExtra?.USD) || 0)
  const guardar = async () => {
    if (!cuenta) return setError('Elegí de qué cuenta salen los dólares')
    if (!(num(monto) > 0)) return setError('Poné cuánto pagás')
    setGuardando(true); setError(null)
    try {
      await guardarComprobante(pagoEnDolares({ tarjeta, cuenta, monto: num(monto), fecha, hora: new Date().toTimeString().slice(0, 5), mes: resumen.mes }), hogar.id, user)
      onClose()
    } catch (e) { setError(mensajeDeError(e).detalle) } finally { setGuardando(false) }
  }
  const pie = (
    <div className="flex gap-2 justify-end">
      <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button type="button" className="btn-primary" onClick={guardar} disabled={guardando || !cuenta} data-confirmar-pago-dolares>Pagar {usd(num(monto))}</button>
    </div>
  )
  return (
    <ModalBase titulo="💵 Pagar en dólares" sub={`${tarjeta.nombre} · resumen de ${mesLabel(resumen.mes)}`} color="from-emerald-600 to-emerald-700" onClose={onClose} pie={pie}>
      <div className="space-y-3" data-modal-pagar-dolares>
        {opciones.length === 0 ? (
          <p className="text-aux text-amber-800">No tenés ninguna cuenta con dólares. Creá una (o agregale dólares a una cuenta en ⚙️ Editar cuenta) para pagar desde ahí.</p>
        ) : (
          <label className="block"><span className="label">Desde</span>
            <select className="input" value={cuentaId} onChange={e => setCuentaId(e.target.value)} data-cuenta-dolares>
              {opciones.map(c => <option key={c.id} value={c.id}>{c.nombre} — {usd(saldoUsd(c))}</option>)}
            </select></label>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="label">Cuánto (US$)</span>
            <input className="input tabular-nums" inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} data-monto-pago-dolares /></label>
          <label className="block"><span className="label">Fecha</span>
            <input type="date" className="input" value={fecha} onChange={e => setFecha(e.target.value)} /></label>
        </div>
        <p className="text-nota text-gray-500">Sale de los dólares de esa cuenta y salda los dólares de la tarjeta. Es entre tus cuentas: no es un gasto (el gasto fue la compra). El resumen en pesos no cambia.</p>
        {error && <p className="text-aux text-rose-700">{error}</p>}
      </div>
    </ModalBase>
  )
}

function ModalVinoEnPesos({ tarjeta, resumen, onClose }) {
  const { user } = useAuth() || {}
  const { hogar } = useHogar() || {}
  const [dolares, setDolares] = useState(String(resumen.pendiente))
  const [pesos, setPesos] = useState('')
  const [elegidos, setElegidos] = useState(() => new Set(IMPUESTOS_AL_PAGO.map(i => i.id)))
  const [montosImp, setMontosImp] = useState({})
  const [error, setError] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const calc = calcularImpuestos(num(pesos), [...elegidos])
  // lo que dice el resumen manda: si escribiste un importe, ese; si no, el %
  const lineas = calc.lineas.map(l => ({ ...l, monto: montosImp[l.id] !== undefined && montosImp[l.id] !== '' ? num(montosImp[l.id]) : l.monto }))
  const conv = useMemo(() => (num(dolares) > 0 && num(pesos) > 0
    ? conversionAPesos({ tarjeta, mes: resumen.mes, dolares: num(dolares), pesos: num(pesos), impuestos: lineas.map(l => ({ id: l.id, monto: l.monto })) })
    : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [dolares, pesos, JSON.stringify(lineas), tarjeta, resumen.mes])

  const guardar = async () => {
    if (!conv) return setError('Poné los dólares y cuánto cobró el resumen en pesos')
    setGuardando(true); setError(null)
    try {
      const [credito, cargo, ...imps] = conv.docs
      await guardarComprobante(credito, hogar.id, user)
      const cargoId = await guardarComprobante(cargo, hogar.id, user)
      for (const x of imps) await guardarComprobante({ ...x, impuesto_de_pago_id: cargoId }, hogar.id, user)
      onClose()
    } catch (e) { setError(mensajeDeError(e).detalle) } finally { setGuardando(false) }
  }
  const pie = (
    <div className="flex gap-2 justify-end">
      <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button type="button" className="btn-primary" onClick={guardar} disabled={guardando || !conv} data-confirmar-conversion>Guardar</button>
    </div>
  )
  return (
    <ModalBase titulo="🔁 El resumen lo trajo en pesos" sub={`${tarjeta.nombre} · resumen de ${mesLabel(resumen.mes)}`} color="from-amber-600 to-amber-700" onClose={onClose} pie={pie}>
      <div className="space-y-3" data-modal-vino-en-pesos>
        <p className="text-aux text-gray-700">Copiá lo que dice el resumen: cuánto te cobró en pesos por esos dólares, y los impuestos aparte.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="label">Dólares convertidos</span>
            <input className="input tabular-nums" inputMode="decimal" value={dolares} onChange={e => setDolares(e.target.value)} data-dolares-convertidos /></label>
          <label className="block"><span className="label">Te cobraron en pesos</span>
            <input className="input tabular-nums" inputMode="decimal" value={pesos} placeholder="Sin impuestos" onChange={e => setPesos(e.target.value)} data-pesos-convertidos /></label>
        </div>
        {conv?.cambio && <p className="text-aux text-gray-600" data-cambio-conversion>Te lo pasaron a <strong>{ars(conv.cambio)}</strong> por dólar.</p>}
        <div className="space-y-1.5" data-impuestos-conversion>
          <p className="label">Impuestos que cobró aparte</p>
          {IMPUESTOS_AL_PAGO.map(i => {
            const on = elegidos.has(i.id)
            const l = lineas.find(x => x.id === i.id)
            return (
              <div key={i.id} className="flex items-center gap-2">
                <label className="flex items-center gap-2 py-2 text-aux text-gray-700 min-w-0 flex-1">
                  <input type="checkbox" checked={on} data-impuesto={i.id}
                         onChange={() => setElegidos(s => { const n = new Set(s); n.has(i.id) ? n.delete(i.id) : n.add(i.id); return n })} />
                  <span className="truncate">{i.nombre} ({i.pct}%)</span>
                </label>
                {on && <input className="input tabular-nums max-w-[8rem]" inputMode="decimal" value={montosImp[i.id] ?? (l ? String(l.monto) : '')}
                              onChange={e => setMontosImp(m => ({ ...m, [i.id]: e.target.value }))} data-monto-impuesto={i.id} />}
              </div>
            )
          })}
        </div>
        {conv && (
          <p className="text-cuerpo text-gray-900" data-total-conversion>
            En el resumen de {mesLabel(resumen.mes)}: <strong className="tabular-nums">{ars(conv.totalPesos)}</strong>
            <span className="block text-nota text-gray-500">Los {usd(num(dolares))} quedan saldados. El gasto sigue siendo la compra; los impuestos sí suman como gasto nuevo.</span>
          </p>
        )}
        {error && <p className="text-aux text-rose-700">{error}</p>}
      </div>
    </ModalBase>
  )
}

export default function DolaresDeLaTarjeta({ tarjeta, comprobantes = [] }) {
  const d = useMemo(() => dolaresDeLaTarjeta(tarjeta, comprobantes, hoyISO()), [tarjeta, comprobantes])
  const [pagando, setPagando] = useState(null)
  const [convirtiendo, setConvirtiendo] = useState(null)
  const [verSaldados, setVerSaldados] = useState(false)
  if (!d.hay) return null
  const abiertos = d.resumenes.filter(r => r.estado !== 'saldado')
  const saldados = d.resumenes.filter(r => r.estado === 'saldado')
  return (
    <div className="mx-3 mb-3 rounded-2xl border border-emerald-200 bg-white p-3 space-y-2" data-dolares-tarjeta={tarjeta.id}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-aux font-semibold text-gray-800">💵 Dólares de la tarjeta</p>
        <p className="text-cuerpo font-semibold tabular-nums text-gray-900" data-pendiente-dolares>
          {d.pendiente > 0 ? <>{usd(d.pendiente)} <span className="text-nota font-normal text-gray-500">a pagar</span></> : <span className="text-aux text-emerald-700">✓ Todo saldado</span>}
        </p>
      </div>
      {abiertos.map(r => {
        const e = ESTADO[r.estado]
        return (
          <div key={r.mes} className="rounded-lg border border-gray-200 p-2.5 space-y-1.5" data-resumen-dolares={r.mes}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-aux font-semibold text-gray-800 capitalize">Resumen de {mesLabel(r.mes)}</span>
              <strong className="text-aux tabular-nums">{usd(r.pendiente)}</strong>
            </div>
            <ul className="text-nota text-gray-600">
              {r.consumos.map(x => <li key={`${x.comp.id}|${x.k}`} className="flex justify-between gap-2"><span className="truncate">{nombreParaMostrar(x.comp)} · {fechaAR(x.comp.fecha)}</span><span className="tabular-nums shrink-0">{usd(x.monto)}</span></li>)}
              {r.pagado > 0 && <li className="flex justify-between text-emerald-700"><span>Pagado en dólares</span><span className="tabular-nums">−{usd(r.pagado)}</span></li>}
              {r.convertido > 0 && <li className="flex justify-between text-amber-800"><span>Pasado a pesos</span><span className="tabular-nums">−{usd(r.convertido)}</span></li>}
            </ul>
            <p className={`text-nota ${e.tono}`} data-estado-dolares={r.estado}>{e.texto(r)}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPagando(r)} data-pagar-dolares={r.mes}
                      className="px-3 py-2 rounded-lg text-aux font-semibold bg-emerald-600 text-white">💵 Pagar en dólares</button>
              <button type="button" onClick={() => setConvirtiendo(r)} data-vino-en-pesos={r.mes}
                      className="px-3 py-2 rounded-lg text-aux font-semibold border border-amber-300 bg-white text-amber-900">🔁 Vino en pesos</button>
            </div>
          </div>
        )
      })}
      {saldados.length > 0 && (
        <button type="button" onClick={() => setVerSaldados(v => !v)} className="py-2 text-nota text-gray-500">
          {verSaldados ? '▾' : '▸'} {saldados.length} resumen(es) en dólares ya saldado(s)
        </button>
      )}
      {verSaldados && saldados.map(r => (
        <p key={r.mes} className="text-nota text-gray-500 capitalize">
          {mesLabel(r.mes)}: {usd(r.total)}{r.pagado ? ` · pagado en dólares ${usd(r.pagado)}` : ''}{r.convertido ? ` · pasado a pesos ${usd(r.convertido)}` : ''}
        </p>
      ))}
      {pagando && <ModalPagarDolares tarjeta={tarjeta} resumen={pagando} onClose={() => setPagando(null)} />}
      {convirtiendo && <ModalVinoEnPesos tarjeta={tarjeta} resumen={convirtiendo} onClose={() => setConvirtiendo(null)} />}
    </div>
  )
}
