// src/components/History/ficha/SeccionDivision.jsx
//
// v2.866.0: ✂️ el pago dividido en categorías, visto desde cualquiera de sus
// partes. Cada parte es un movimiento con su categoría y su finalidad; el
// total del pago es la suma de las partes, no una copia.
// v2.869.0: 🧾 es la ficha del TICKET: se cambia el reparto, se junta en un
// solo movimiento o se borra entero. Lo que se escribe lo decide
// `utils/divisionCategorias.js` (planDeReparto / planDeJuntar).
import { useEffect, useRef, useState } from 'react'
import { formatMonto } from '../../../utils/dinero'
import { aNumero } from '../../../utils/numeros'
import { finalidadInfo } from '../../../data/finalidades'
import { partesParaEditar } from '../../../utils/divisionCategorias'
import { useTicketDividido } from '../../../hooks/useTicketDividido'
import BloqueDividirCategorias from '../../UI/BloqueDividirCategorias'
import { confirmar } from '../../UI/Dialogos'

// v2.890.0: `pedido` (un número que sube) abre el reparto desde afuera: el ✏️
// del monto de arriba, en un ticket, viene acá en vez de cambiar UNA parte.
export default function SeccionDivision({ c, division, categorias = [], onCerrarFicha, pedido = 0 }) {
  const ticket = useTicketDividido()
  const [modo, setModo] = useState(null)          // null | 'reparto' | 'juntar'
  const [partes, setPartes] = useState([])
  const [totalTxt, setTotalTxt] = useState('')     // v2.890.0: el total del ticket se corrige acá
  const caja = useRef(null)
  const [deCual, setDeCual] = useState(0)          // al juntar: la categoría de qué parte
  const [error, setError] = useState(null)
  const [hecho, setHecho] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const abrirReparto = () => {
    setPartes(partesParaEditar(division)); setTotalTxt(String(division.total).replace('.', ','))
    setHecho(null); setError(null); setModo('reparto')
  }
  useEffect(() => {
    if (!pedido || !division) return
    abrirReparto()
    setTimeout(() => caja.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 50)
  }, [pedido]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!division) return null
  const money = (v) => formatMonto(v, c.moneda)
  const totalNuevo = aNumero(totalTxt) > 0 ? aNumero(totalTxt) : division.total
  const cambiaTotal = Math.abs(totalNuevo - division.total) >= 0.005
  const nombreCat = (v) => categorias.find(x => x.value === v)?.label || v || 'Sin categoría'

  const correr = async (fn) => {
    setTrabajando(true); setError(null)
    try { await fn() } catch (e) { setError(`No pude guardarlo: ${e?.message || e}`) } finally { setTrabajando(false) }
  }

  const guardarReparto = () => correr(async () => {
    const plan = await ticket.cambiarReparto(division, partes, { total: totalNuevo })
    if (!plan.ok) { setError(plan.error); return }
    setModo(null)
    setHecho(cambiaTotal
      ? `✓ Ticket actualizado: ahora es de ${money(plan.total)} y cada parte cuenta en su categoría.`
      : '✓ Reparto actualizado: cada parte ya cuenta en su categoría y su finalidad.')
  })

  const juntar = () => correr(async () => {
    const p = division.partes[deCual] || division.partes[0]
    if (!await confirmar(`¿Juntar las ${division.cuantas} partes en UN movimiento de ${money(division.total)} en ${nombreCat(p.categoria)}?`,
      { aceptar: 'Sí, juntar' })) return
    await ticket.juntar(division, { categoria: p.categoria, finalidad: p.finalidad || null })
    onCerrarFicha?.()
  })

  const borrar = () => correr(async () => {
    if (!await confirmar(`¿Borrás el ticket entero (${division.cuantas} partes, ${money(division.total)})?`,
      { aceptar: 'Sí, borrar todo' })) return
    await ticket.borrarTicket(division)
    onCerrarFicha?.()
  })

  return (
    <div className="space-y-2 scroll-mt-24" data-division-ficha ref={caja}>
      <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl space-y-1">
        <p className="text-aux text-gray-700">
          Un solo pago de <strong>{money(division.total)}</strong>, repartido en {division.cuantas} cosas:
        </p>
        <div className="pt-1.5 mt-1 border-t border-blue-200/70 space-y-1.5">
          {division.partes.map(p => {
            const fin = finalidadInfo(p.finalidad)
            const esEste = p.id === c.id
            return (
              <div key={p.id || p.division_parte} className="flex items-start gap-2 text-nota" data-division-parte>
                <span className="min-w-0 flex-1">
                  <span className={`block break-words ${esEste ? 'font-bold text-blue-900' : 'text-gray-700'}`}>
                    {nombreCat(p.categoria)}
                  </span>
                  <span className="block text-gray-500 break-words">
                    {[fin ? `${fin.emoji} ${fin.label}` : 'Sin finalidad', p.concepto].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="shrink-0 text-gray-700 font-semibold">{money(p.monto)}</span>
              </div>
            )
          })}
        </div>
        <p className="text-nota text-gray-500 leading-relaxed pt-1">
          Cada parte suma en su categoría y su finalidad. La cuenta bajó una sola vez el total. Si cambiás la fecha,
          la cuenta, el medio o el comercio, cambia en todas las partes.
        </p>
        {!division.completa && (
          <p className="text-nota text-amber-800 leading-relaxed">
            ⚠️ Este pago se cargó en {division.esperadas} partes y acá hay {division.cuantas}. Si borraste una a mano,
            el total de arriba ya no es el del pago.
          </p>
        )}
      </div>

      {hecho && <p className="text-aux text-emerald-700 font-semibold" role="status" data-ticket-hecho>{hecho}</p>}
      {error && <p className="text-aux text-rose-700" role="alert">{error}</p>}

      {modo === 'reparto' && (
        <div className="space-y-2">
          {/* v2.890.0: el total del TICKET. Si estaba mal, se corrige acá y las
              partes tienen que sumar el nuevo: así nunca queda descuadrado. */}
          <div className="p-3 rounded-xl border border-brand-200 bg-brand-50/50" data-total-ticket-editar>
            <label className="label" htmlFor="ticket-total">💵 Total del ticket (lo que pagaste)</label>
            <input id="ticket-total" className="input tabular-nums" inputMode="decimal" value={totalTxt}
                   onChange={(e) => { setTotalTxt(e.target.value.replace(/[^\d.,]/g, '')); setError(null) }} />
            {cambiaTotal && (
              <p className="text-nota text-brand-800 mt-1" data-total-cambia>
                Antes: {money(division.total)} → ahora: {money(totalNuevo)}. Repartí el nuevo total entre las partes.
              </p>
            )}
          </div>
          <BloqueDividirCategorias partes={partes} onPartes={setPartes} onCerrar={() => setModo(null)}
                                   textoCerrar="Cancelar" titulo="✏️ Cambiar el reparto" explicacion={false}
                                   total={totalNuevo} moneda={c.moneda || 'ARS'} base={c}
                                   mes={String(c.fecha || '').slice(0, 7)} fecha={c.fecha} />
          <button type="button" onClick={guardarReparto} disabled={trabajando} data-guardar-reparto
                  className="btn-primary w-full justify-center disabled:opacity-50">
            {trabajando ? 'Guardando…' : 'Guardar el reparto'}
          </button>
        </div>
      )}

      {modo === 'juntar' && (
        <div className="p-3 rounded-xl border border-gray-200 space-y-2" data-panel-juntar>
          <p className="text-aux text-gray-700">
            Queda UN movimiento de <strong>{money(division.total)}</strong>. ¿Con la categoría y la finalidad de cuál parte?
          </p>
          {division.partes.map((p, i) => (
            <label key={p.id} className="flex items-center gap-2 py-2 text-aux text-gray-700">
              <input type="radio" name="juntar-de" className="h-5 w-5" checked={deCual === i} onChange={() => setDeCual(i)} />
              <span>{nombreCat(p.categoria)}{finalidadInfo(p.finalidad) ? ` · ${finalidadInfo(p.finalidad).emoji} ${finalidadInfo(p.finalidad).label}` : ''}</span>
            </label>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => setModo(null)} className="btn-secondary flex-1 justify-center">Cancelar</button>
            <button type="button" onClick={juntar} disabled={trabajando} data-juntar
                    className="btn-primary flex-1 justify-center disabled:opacity-50">Juntar</button>
          </div>
        </div>
      )}

      {!modo && (
        <div className="flex flex-wrap gap-2">
          <button type="button" data-cambiar-reparto onClick={abrirReparto}
                  className="px-3 py-2 rounded-lg text-aux font-semibold bg-brand-50 text-brand-700 border border-brand-200">
            ✏️ Cambiar montos o reparto
          </button>
          <button type="button" data-abrir-juntar onClick={() => { setHecho(null); setModo('juntar') }}
                  className="px-3 py-2 rounded-lg text-aux font-semibold bg-white text-gray-700 border border-gray-200">
            🔗 Juntar en uno
          </button>
          <button type="button" data-borrar-ticket onClick={borrar} disabled={trabajando}
                  className="px-3 py-2 rounded-lg text-aux font-semibold bg-white text-rose-700 border border-rose-200">
            🗑️ Borrar el ticket
          </button>
        </div>
      )}
    </div>
  )
}
