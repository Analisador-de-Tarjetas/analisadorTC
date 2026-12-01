// src/components/Analisis/unPago/TopesUnPago.jsx
//
// v2.933.0: 🎯 TOPES EN 1 PAGO — "en 1 pago, tanto en total y tanto en
// comida". Por MES DEL RESUMEN (el del análisis), para todas las tarjetas.
// v2.934.0: el mes es el de la barra de arriba (la de toda la app); acá solo
// se avisa en qué resumen entran las compras de hoy y se ofrece ir.
// Lo gastado es `estadoTopesUnPago` sobre las mismas compras del análisis y la
// barra es `BarraTope` (el semáforo de siempre). Lo único que escribe es
// `hogar.topesUnPago`, al tocar Guardar o Quitar. Los avisos al cargar un gasto
// los da `UI/TopeUnPagoAlCargar`.
import { useMemo, useState } from 'react'
import BarraTope from '../../UI/BarraTope'
import { aNumero } from '../../../utils/numeros'
import { mensajeDeError } from '../../../utils/erroresFirebase'
import {
  TOPE_TOTAL_UN_PAGO, CLAVE_PENDIENTE, estadoTopesUnPago, conTopeUnPago, topesUnPagoDe, mesDeLasComprasDeHoy,
} from '../../../utils/unPago'
import { mesNombre } from './PartesUnPago'


function EditarTope({ valor, onGuardar, onQuitar, onCancelar, fmt }) {
  const [texto, setTexto] = useState(valor ? String(valor).replace('.', ',') : '')
  const n = aNumero(texto)
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1" data-editar-tope-un-pago>
      <input className="input w-36" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)}
             placeholder="$ por mes" aria-label="Tope por mes" autoFocus />
      <button type="button" disabled={!(n > 0)} onClick={() => onGuardar(n)} data-guardar-tope-un-pago
              className="px-3 py-2 rounded-lg text-aux font-semibold bg-brand-600 text-white disabled:opacity-50">
        Guardar{n > 0 ? ` ${fmt(n)}` : ''}
      </button>
      {valor > 0 && (
        <button type="button" onClick={onQuitar} data-quitar-tope-un-pago
                className="px-3 py-2 rounded-lg text-aux text-rose-700 border border-rose-200 bg-white">Quitar</button>
      )}
      <button type="button" onClick={onCancelar} className="px-3 py-2 rounded-lg text-aux text-gray-600">Cancelar</button>
    </div>
  )
}

export function TopesUnPago({ items = [], tarjetas = [], hoy, mesActual, mes, onIrAMes, topes = {}, onGuardar, opciones = [],
                              labelCat, fmt, filtroTarjeta = '' }) {
  const base = useMemo(() => mesDeLasComprasDeHoy(tarjetas, hoy, mesActual), [tarjetas, hoy, mesActual])
  const [editando, setEditando] = useState(null)
  const [estadoGuardado, setEstadoGuardado] = useState(null)    // { clave, tipo: 'guardando'|'ok'|'error', texto }
  const [otra, setOtra] = useState('')
  const e = useMemo(() => estadoTopesUnPago(items, mes, topes), [items, mes, topes])
  const actuales = topesUnPagoDe(topes)

  const guardar = async (clave, valor) => {
    setEstadoGuardado({ clave, tipo: 'guardando' })
    try {
      await onGuardar(conTopeUnPago(topes, clave, valor))
      setEditando(null)
      setEstadoGuardado({ clave, tipo: 'ok', texto: valor > 0 ? `✓ Tope guardado: ${fmt(valor)} por mes` : '✓ Tope quitado' })
    } catch (err) {
      setEstadoGuardado({ clave, tipo: 'error', texto: `No pude guardar: ${mensajeDeError(err)}` })
    }
  }
  const aviso = (clave) => estadoGuardado?.clave === clave && (
    <p role={estadoGuardado.tipo === 'error' ? 'alert' : 'status'} data-estado-tope-un-pago={estadoGuardado.tipo}
       className={`text-nota mt-1 ${estadoGuardado.tipo === 'error' ? 'text-rose-700' : estadoGuardado.tipo === 'ok' ? 'text-emerald-700' : 'text-gray-500'}`}>
      {estadoGuardado.tipo === 'guardando' ? 'Guardando…' : estadoGuardado.texto}
    </p>
  )
  const fila = (clave, etiqueta, estado, extra = null) => (
    <div key={clave} className="rounded-xl border border-gray-200 bg-white p-2" data-tope-un-pago={clave}>
      {/* el nombre va como rótulo, en su propio renglón: al lado de "$X de $Y" no entraba en 412px */}
      <BarraTope tope={estado} medida={etiqueta} compacta
                 onDefinir={clave === CLAVE_PENDIENTE ? null : () => setEditando(clave)} />
      {!estado.hay && clave !== CLAVE_PENDIENTE && editando !== clave && (
        <p className="text-nota text-gray-600 mt-0.5">Llevás {fmt(estado.gastado)} este resumen.</p>
      )}
      {clave === CLAVE_PENDIENTE && (
        <p className="text-nota text-gray-600">
          ⏳ {labelCat(clave)}: {fmt(estado.gastado)}. Cuentan en el total; para que cuenten en una categoría, clasificalas.
        </p>
      )}
      {estado.hay && editando !== clave && (
        <button type="button" onClick={() => setEditando(clave)} className="text-nota text-brand-700 font-semibold py-2" data-cambiar-tope-un-pago={clave}>
          ✏️ Cambiar el tope
        </button>
      )}
      {editando === clave && (
        <EditarTope valor={actuales[clave] || 0} fmt={fmt} onCancelar={() => setEditando(null)}
                    onGuardar={(n) => guardar(clave, n)} onQuitar={() => guardar(clave, 0)} />
      )}
      {extra}
      {aviso(clave)}
    </div>
  )
  const sinFila = opciones.filter(o => !e.categorias.some(f => f.clave === o.value))

  return (
    <section className="space-y-3" data-topes-un-pago>
      <div className="space-y-1">
        <p className="text-cuerpo font-semibold text-gray-900">🎯 Cuánto querés comprar en 1 pago</p>
        <p className="text-aux text-gray-600">
          Por mes del resumen y para todas las tarjetas. Al cargar una compra con tarjeta en 1 pago te avisa cómo queda; no te frena.
        </p>
        {filtroTarjeta && <p className="text-nota text-amber-800">💳 Los topes miran todas las tarjetas, no solo {filtroTarjeta}.</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2" data-mes-topes-un-pago={mes}>
        <p className="text-aux text-gray-700">
          Resumen de <strong>{mesNombre(mes)}</strong>{mes === base ? ' · acá entran las compras que hagas hoy' : ''}
        </p>
        {mes !== base && onIrAMes && (
          <button type="button" onClick={() => onIrAMes(base)} data-ir-mes-de-hoy
                  className="px-3 py-2 rounded-lg text-aux font-semibold border border-brand-300 text-brand-700 bg-white">
            Ir al de las compras de hoy ({mesNombre(base)})
          </button>
        )}
      </div>

      {fila(TOPE_TOTAL_UN_PAGO, 'Todo en 1 pago', e.total)}

      <p className="text-aux font-semibold text-gray-700 pt-1">Por categoría</p>
      {e.categorias.length === 0 && <p className="text-aux text-gray-600">Este resumen todavía no tiene compras en 1 pago.</p>}
      <div className="space-y-2">
        {e.categorias.map(f => fila(f.clave, labelCat(f.clave), f.estado))}
      </div>

      {sinFila.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-tope-otra-categoria>
          <select className="input flex-1 min-w-[12rem]" value={otra} onChange={(ev) => setOtra(ev.target.value)} aria-label="Otra categoría">
            <option value="">➕ Tope para otra categoría…</option>
            {sinFila.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="button" disabled={!otra} onClick={() => { setEditando(otra); setOtra('') }}
                  className="px-3 py-2 rounded-lg text-aux font-semibold border border-brand-300 text-brand-700 bg-white disabled:opacity-50">
            Poner tope
          </button>
        </div>
      )}
      {editando && editando !== TOPE_TOTAL_UN_PAGO && !e.categorias.some(f => f.clave === editando) && (
        fila(editando, labelCat(editando), estadoTopesUnPago([], mes, {}).total)
      )}
    </section>
  )
}
