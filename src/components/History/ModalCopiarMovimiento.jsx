// src/components/History/ModalCopiarMovimiento.jsx
//
// v2.888.0: 📋 ANTES DE COPIAR, ¿EN QUÉ DÍA?
//
// La copia nacía siempre hoy. Copiar se usa para cargar algo que se repite
// —la misma pizza del viernes pasado— y muchas veces es de otro día: había que
// abrir la copia y corregirle la fecha, que es el paso que uno se olvida.
// Acá se elige ANTES, y se dice qué se va a copiar (un ticket se copia entero).
//
// No guarda nada: `onCopiar({ fecha, hora })` lo hace `ficha/CopiarDesdeLaFicha`
// con `duplicarComprobante` (v2.889.0: una sola vez, para todas las pantallas).
import { useRef, useState } from 'react'
import ModalBase from '../UI/ModalBase'
import ChipsFecha from '../UI/ChipsFecha'
import { formatMonto } from '../../utils/dinero'
import { hoyISO, fechaCorta } from '../../utils/fechas'
import { partesACopiar, resumenDeCopia } from '../../utils/copiarMovimiento'
import { movimientosEnMemoria } from '../../services/ticketsEnMemoria'
import { nombreParaMostrar } from '../../utils/nombreMovimiento'

const horaAhora = () => new Date().toTimeString().slice(0, 5)

export default function ModalCopiarMovimiento({ comp, onCopiar, onClose }) {
  const hoy = hoyISO()
  const partes = partesACopiar(comp, movimientosEnMemoria())
  const r = resumenDeCopia(partes)
  const moneda = partes[0]?.moneda || 'ARS'
  const [fecha, setFecha] = useState(hoy)
  const [hora, setHora] = useState(horaAhora())
  const [horaTocada, setHoraTocada] = useState(false)
  const [copiando, setCopiando] = useState(false)
  const enCurso = useRef(false)

  const cambiarFecha = (f) => {
    setFecha(f)
    // la hora de ahora solo tiene sentido para hoy; otro día queda vacía
    if (!horaTocada) setHora(f === hoy ? horaAhora() : (f === r.fechaOriginal ? (comp?.hora || '') : ''))
  }

  const copiar = async () => {
    if (enCurso.current || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return
    enCurso.current = true
    setCopiando(true)
    try { await onCopiar({ fecha, hora }) }
    finally { enCurso.current = false; setCopiando(false) }
  }

  const nombre = nombreParaMostrar ? nombreParaMostrar(partes[0] || comp) : ''
  const pie = (
    <div className="flex gap-2">
      <button type="button" onClick={onClose} disabled={copiando} className="btn-secondary flex-1 justify-center">Cancelar</button>
      <button type="button" onClick={copiar} disabled={copiando} data-confirmar-copia
              className="btn-primary flex-1 justify-center disabled:opacity-50">
        {copiando ? 'Copiando…' : `📋 Copiar al ${fechaCorta(fecha)}`}
      </button>
    </div>
  )

  return (
    <ModalBase titulo="📋 Copiar en uno nuevo" sub={nombre || undefined} color="from-brand-600 to-brand-700"
               onClose={onClose} pie={pie}>
      <div className="space-y-4" data-modal-copiar>
        <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5 text-aux" data-que-se-copia>
          {r.tipo === 'uno' ? (
            <p className="text-gray-800">Se copia <strong>{formatMonto(r.total, moneda)}</strong>
              {partes[0]?.concepto ? <> · {partes[0].concepto}</> : null}</p>
          ) : (
            <>
              <p className="font-semibold text-gray-900">
                {r.tipo === 'cambio' ? '💱 Se copia el cambio entero (las dos monedas)'
                  : <>{r.tipo === 'ticket' ? '🧾 Se copia el ticket entero' : '🔀 Se copia el pago entero'}: {r.cantidad} partes · {formatMonto(r.total, moneda)}</>}
              </p>
              <ul className="mt-1 space-y-0.5 text-gray-700">
                {partes.map((p, i) => (
                  <li key={p.id || i} className="flex justify-between gap-2" data-parte-copia>
                    <span className="min-w-0 truncate">· {p.concepto || p.categoria || `Parte ${i + 1}`}</span>
                    <span className="tabular-nums flex-shrink-0">{formatMonto(Number(p.monto) || 0, p.moneda || moneda)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div>
          <ChipsFecha value={fecha} onChange={cambiarFecha} required />
          {r.fechaOriginal && r.fechaOriginal !== fecha && (
            <button type="button" onClick={() => cambiarFecha(r.fechaOriginal)} data-fecha-original
                    className="mt-1 text-aux font-semibold text-brand-700 py-2">
              📅 El mismo día que el original ({fechaCorta(r.fechaOriginal)})
            </button>
          )}
        </div>

        <div>
          <label className="label" htmlFor="copia-hora">Hora</label>
          <input id="copia-hora" type="time" className="input" value={hora}
                 onChange={(e) => { setHora(e.target.value); setHoraTocada(true) }} />
        </div>

        <p className="text-nota text-gray-600 leading-relaxed">
          La copia es un pago nuevo: no se lleva el comprobante, el número de operación ni las marcas del original
          (controlado, cuotas pagas, imputación). Después de copiar se abre para que la ajustes.
        </p>
      </div>
    </ModalBase>
  )
}
