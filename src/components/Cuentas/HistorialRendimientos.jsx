// src/components/Cuentas/HistorialRendimientos.jsx
//
// v2.877.0: 📅 EL HISTORIAL COMPLETO de los rendimientos de una cuenta, mes por
// mes (del primero a hoy, el más nuevo arriba). Un mes sin registros también
// aparece: no haberlo cargado es un dato.
//
// Muestra, NO calcula: cada fila es `historialDeRendimientos` (la misma
// `rendimientoDelMes` de la tira). Tocar un registro abre la ficha del
// movimiento original; "Ver este mes en la cuenta" mueve la barra de meses.
import { useMemo, useState } from 'react'
import ModalBase from '../UI/ModalBase'
import { mesLabelKey } from '../../utils/fechasMes'
import { historialDeRendimientos } from '../../utils/rendimientoReal'
import { fechaCorta, lecturaDelMes, ResumenDelMes, pctTxt } from './ResumenRendimiento'


export default function HistorialRendimientos({ cuenta, series = [], indices = {}, hoy, fmt, onClose, onAbrirMovimiento, onIrAlMes, onTraerIPC }) {
  // Una solapa por moneda solo si hay más de una con registros: nunca se suman.
  const conDatos = series.filter(s => s.rendimientos.length > 0)
  const solapas = conDatos.length ? conDatos : series.slice(0, 1)
  const [moneda, setMoneda] = useState(solapas[0]?.moneda || 'ARS')
  const serie = solapas.find(s => s.moneda === moneda) || solapas[0]
  const filas = useMemo(() => historialDeRendimientos(serie, { indices, hoy }), [serie, indices, hoy])
  const [abierto, setAbierto] = useState(() => filas.find(f => f.cantidad > 0)?.mes || null)
  const total = filas.reduce((s, f) => s + f.generado, 0)
  const conRegistros = filas.filter(f => f.cantidad > 0).length

  return (
    <ModalBase titulo="📅 Historial de rendimientos" sub={cuenta?.nombre} color="from-emerald-600 to-emerald-700"
               onClose={onClose} grande ancho="sm:max-w-lg"
               pie={<button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>}>
      <div data-historial-rendimientos className="space-y-3">
        {solapas.length > 1 && (
          <div className="flex gap-2" role="tablist">
            {solapas.map(s => (
              <button key={s.moneda} role="tab" aria-selected={s.moneda === serie.moneda}
                      onClick={() => setMoneda(s.moneda)} data-rend-moneda={s.moneda}
                      className={`px-3 py-2 rounded-lg text-aux font-semibold border ${s.moneda === serie.moneda
                        ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-700 border-gray-200'}`}>
                {s.moneda}
              </button>
            ))}
          </div>
        )}

        {filas.length === 0 ? (
          <p className="text-cuerpo text-gray-600 text-center py-6">Todavía no hay rendimientos registrados en esta cuenta.</p>
        ) : (
          <>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-nota text-emerald-800 uppercase tracking-wide">Acreditado en total</p>
              <p className="text-2xl font-bold text-emerald-700" data-hist-total>+{fmt(total, serie.moneda)}</p>
              <p className="text-aux text-emerald-800">
                {conRegistros} {conRegistros === 1 ? 'mes' : 'meses'} con registros de {filas.length} desde {mesLabelKey(filas[filas.length - 1].mes)}
              </p>
            </div>

            <div className="space-y-2">
              {filas.map(f => (
                <MesDelHistorial key={f.mes} f={f} fmt={fmt} abierto={abierto === f.mes}
                  onToggle={() => setAbierto(a => (a === f.mes ? null : f.mes))}
                  onAbrirMovimiento={onAbrirMovimiento} onIrAlMes={onIrAlMes} onTraerIPC={onTraerIPC} />
              ))}
            </div>
          </>
        )}
      </div>
    </ModalBase>
  )
}

function MesDelHistorial({ f, fmt, abierto, onToggle, onAbrirMovimiento, onIrAlMes, onTraerIPC }) {
  const lectura = lecturaDelMes(f)
  const ultimo = f.registros[0]
  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden" data-hist-mes={f.mes}>
      <button onClick={onToggle} aria-expanded={abierto} className="w-full px-3 py-2.5 text-left hover:bg-gray-50">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-cuerpo font-semibold text-gray-900 capitalize min-w-0 truncate">
            {mesLabelKey(f.mes)}
            {f.estado === 'enCurso' && <span className="text-nota font-normal text-gray-600 normal-case"> · en curso</span>}
          </p>
          <p className={`text-cuerpo font-bold tabular-nums ${f.generado > 0 ? 'text-emerald-700' : 'text-gray-500'}`}>
            +{fmt(f.generado, f.moneda)}
          </p>
        </div>
        <p className="text-nota text-gray-600 mt-0.5">
          {f.cantidad === 0 ? 'Sin registros'
            : `${f.cantidad} ${f.cantidad === 1 ? 'registro' : 'registros'} · con registro en ${f.diasConRegistro} de ${f.estado === 'enCurso' ? f.dias : f.diasDelMes} días`}
          {ultimo && <> · último {fechaCorta(ultimo.fecha)}</>}
        </p>
        {f.variacion && (
          <p className={`text-nota mt-0.5 ${f.variacion.delta >= 0 ? 'text-emerald-700' : 'text-rose-700'}`} data-hist-variacion>
            {f.variacion.delta >= 0 ? '▲' : '▼'} {fmt(Math.abs(f.variacion.delta), f.moneda)} ({pctTxt(f.variacion.pct)}) vs el mes anterior
          </p>
        )}
        {lectura && f.cantidad > 0 && <p className={`text-nota mt-0.5 font-medium ${lectura.tono}`}>{lectura.texto}</p>}
      </button>

      {abierto && (
        <div className="px-3 pb-3 space-y-2 border-t border-gray-100 pt-2">
          {f.cantidad > 0 && <ResumenDelMes r={f} fmt={fmt} onTraerIPC={onTraerIPC} />}
          {f.registros.length > 0 && (
            <div className="space-y-0.5">
              {f.registros.map(c => (
                <button key={c.id} onClick={() => onAbrirMovimiento?.(c)} data-hist-registro
                        className="w-full flex items-center justify-between gap-2 px-1.5 py-2 rounded hover:bg-emerald-50 text-left">
                  <span className="min-w-0">
                    <span className="block text-aux text-gray-800">{fechaCorta(c.fecha)}{c.hora ? ` · ${c.hora}` : ''}</span>
                    {c.concepto && <span className="block text-nota text-gray-600 line-clamp-2 break-words">{c.concepto}</span>}
                  </span>
                  <span className="text-aux font-semibold text-emerald-700 tabular-nums flex-shrink-0">
                    +{fmt(Number(c.monto) || 0, c.moneda || f.moneda)}
                  </span>
                </button>
              ))}
            </div>
          )}
          <button onClick={() => onIrAlMes?.(f.mes)} data-hist-ir-al-mes
                  className="w-full py-2 rounded-lg text-aux font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100">
            Ver {mesLabelKey(f.mes)} en la cuenta
          </button>
        </div>
      )}
    </div>
  )
}
