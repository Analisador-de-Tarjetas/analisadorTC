// src/components/Cuentas/ModalChequeoBanco.jsx
//
// v2.960.0: ✅ CHEQUEO CON EL BANCO — los movimientos del mes de la cuenta como
// una lista para tildar mientras mirás la app del banco. Lo que queda sin
// tildar es lo que el banco no muestra (o está cargado distinto), y lo que el
// banco muestra y no está acá se carga con "➕ Falta en la app".
//
// El tilde es una nota de quien revisa (`cuenta.chequeoBanco`, ver
// utils/chequeoBanco.js): no cambia ningún movimiento ni ningún saldo. El
// saldo que dice el banco tampoco se guarda: es para ver la diferencia ahora.
// Los renglones, sus montos y el saldo tras cada uno llegan hechos de la
// pantalla de la cuenta: acá no se calcula plata.
import { useEffect, useMemo, useState } from 'react'
import BarraMeses from '../UI/BarraMeses'
import { useRecordado } from '../../hooks/useRecordado'
import AvisoError from '../UI/AvisoError'
import { confirmar } from '../UI/Dialogos'
import { mesLabelKey, sumarMesesKey, mesesEntreKeys, hoyMesKey } from '../../utils/fechasMes'
import { nombreParaMostrar } from '../../utils/nombreMovimiento'
import { aNumero } from '../../utils/numeros'
import {
  chequeoDelMes, conTilde, conTildes, estadoDelChequeo, diferenciaConElBanco, FILTROS_CHEQUEO, pasaFiltroChequeo, pasaBusquedaChequeo,
} from '../../utils/chequeoBanco'
import { guardarChequeoBanco } from '../../services/cuentasService'
import { useCuentas } from '../../context/CuentasContext' // v3.19.0
import { tildadosDeLaCuenta, tildesEnOtrasCuentas } from '../../utils/controlRevision' // v3.19.0
import { actualizarComprobante } from '../../services/comprobantesService'
import { CLASES_RENDIMIENTO, claseDeRendimiento, cambiosDeClaseRendimiento } from '../../utils/claseRendimiento'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const tituloDia = (iso) => {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return 'Sin fecha'
  return `${DIAS[new Date(y, m - 1, d).getDay()]} ${d}`
}

export default function ModalChequeoBanco({ cuenta, filasDelMes, mesInicial, saldoApp, fmt, saldoTrasFila,
                                            etiquetaTipo, detalleDe, onVer, onNuevoMovimiento, onNuevoRendimiento, onClose,
                                            porLaMarca = null }) {
  const mesHoy = hoyMesKey()
  const [offset, setOffset] = useState(() => mesesEntreKeys(mesHoy, mesInicial || mesHoy) ?? 0)
  const mes = sumarMesesKey(mesHoy, offset)
  const [filtro, setFiltro] = useState('todos')
  const [busqueda, setBusqueda] = useState('') // v2.961.0: 🔎 por nombre o monto
  const [saldoBanco, setSaldoBanco] = useState('')
  const [error, setError] = useState(null)
  // v2.965.0: 📋 el detalle de cada renglón (de dónde vino, a dónde fue…); se recuerda en el teléfono
  const [conDetalle, setConDetalle] = useRecordado('gf_chequeo_detalle', true)

  // Lo tildado acá se ve YA (sin esperar al servidor ni a la señal); cuando la
  // cuenta trae otro valor (lo guardado, o lo que tildó la otra persona) manda ese.
  const guardado = useMemo(() => chequeoDelMes(cuenta, mes), [cuenta, mes])
  const [local, setLocal] = useState(null)
  const firma = guardado.join('|')
  useEffect(() => { setLocal(null) }, [firma, mes])
  const propios = local ?? guardado

  const filas = useMemo(() => filasDelMes(mes), [filasDelMes, mes])
  // v2.997.0: ✅ lo que está debajo de "Revisado hasta acá" ya está revisado:
  // cuenta como tildado sin escribir nada (se deduce de la marca, como el control)
  const deLaMarca = useMemo(() => new Set(porLaMarca ? filas.filter(porLaMarca).map(f => String(f.id)) : []),
    [filas, porLaMarca])
  // v3.19.0: ↔️ lo tildado del OTRO lado de una transferencia entre cuentas tuyas
  // (es el mismo movimiento): cuenta como tildado acá, sin copiarlo
  const { cuentas: todasLasCuentas = [] } = useCuentas() || {}
  const delOtroLado = useMemo(() => {
    const otras = tildadosDeLaCuenta(null, todasLasCuentas.filter(c => c.id !== cuenta.id))
    return new Set(filas.filter(f => f.cuenta_origen_id && f.cuenta_destino_id && otras.has(String(f.id))).map(f => String(f.id)))
  }, [todasLasCuentas, cuenta.id, filas])
  const tildados = useMemo(() => [...new Set([...propios.map(String), ...deLaMarca, ...delOtroLado])], [propios, deLaMarca, delOtroLado])
  const estado = useMemo(() => estadoDelChequeo(filas, tildados), [filas, tildados])
  const visibles = filas.filter(f => pasaFiltroChequeo(f, tildados, filtro)
    && pasaBusquedaChequeo(f, busqueda, { nombre: nombreParaMostrar(f), tipo: etiquetaTipo?.(f) }))
  const porDia = useMemo(() => {
    const m = new Map()
    visibles.forEach(f => {
      const d = String(f.fecha || '')
      if (!m.has(d)) m.set(d, [])
      m.get(d).push(f)
    })
    return [...m.entries()]
  }, [visibles])

  const guardar = (nueva) => {
    const antes = propios
    setLocal(nueva)
    setError(null)
    // sin esperar: sin señal la promesa no vuelve hasta que haya conexión,
    // pero el cambio ya quedó en el teléfono
    guardarChequeoBanco(cuenta.id, mes, nueva).catch(e => { setLocal(antes); setError(e) })
  }
  const alternar = (f) => {
    if (deLaMarca.has(String(f.id))) return
    // v3.19.0: tildado del otro lado → destildar es sacarlo de allá también
    if (delOtroLado.has(String(f.id))) {
      for (const o of tildesEnOtrasCuentas(f, cuenta.id, todasLasCuentas)) {
        guardarChequeoBanco(o.cuenta.id, o.mes, o.lista.filter(k => k !== String(f.id))).catch(e => setError(e))
      }
      if (propios.map(String).includes(String(f.id))) guardar(conTilde(propios, f.id, false))
      return
    }
    guardar(conTilde(propios, f.id, !propios.map(String).includes(String(f.id))))
  }
  const alternarDia = (lista) => {
    const sueltos = lista.filter(f => !deLaMarca.has(String(f.id)))
    if (!sueltos.length) return
    const todos = sueltos.every(f => tildados.includes(String(f.id)))
    guardar(conTildes(propios, sueltos.map(f => f.id), !todos))
  }
  const empezarDeNuevo = async () => {
    if (!(await confirmar(`¿Destildar los ${propios.length} renglones de ${mesLabelKey(mes)}? Los movimientos no cambian${deLaMarca.size ? ' y lo que está antes de "Revisado hasta acá" sigue revisado' : ''}.`))) return
    guardar([])
  }

  // v2.964.0: 📈 → 🎁 los rendimientos del mes, todos de una (escribe solo los nombres)
  const [pasando, setPasando] = useState(false)
  const rendDelMes = filas.filter(f => f.rendimiento && f.id && !String(f.id).startsWith('ticket:'))
  const pasables = CLASES_RENDIMIENTO
    .map(k => ({ ...k, lista: rendDelMes.filter(f => claseDeRendimiento(f) !== k.id) }))
    .filter(k => k.lista.length > 0)
  const pasarTodos = async (k) => {
    if (!(await confirmar(`¿Pasar ${k.lista.length === 1 ? 'el movimiento' : `los ${k.lista.length} movimientos`} de ${mesLabelKey(mes)} a ${k.icono} ${k.label}? Cambia solo cómo se llaman: los importes y el saldo quedan igual.`))) return
    setPasando(true)
    setError(null)
    try {
      for (const f of k.lista) {
        const cambios = cambiosDeClaseRendimiento(f, k.id)
        if (cambios) await actualizarComprobante(f.id, cambios)
      }
    } catch (e) { setError(e) }
    setPasando(false)
  }

  const saldoLeido = saldoBanco.trim() === '' ? null : aNumero(saldoBanco)
  // el saldo de HOY: sirve en cualquier mes, porque es lo que muestra la app del banco ahora
  const dif = diferenciaConElBanco(saldoLeido, saldoApp)
  const pct = estado.total ? Math.round((estado.hechos / estado.total) * 100) : 0

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()} data-chequeo-banco>
      <div className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col"
           style={{ maxHeight: '92dvh' }}>
        <div className="flex-none border-b border-emerald-100 bg-emerald-50 rounded-t-2xl">
          <div className="flex items-start justify-between gap-2 px-4 pt-3">
            <div className="min-w-0">
              <p className="text-titulo font-semibold text-emerald-900">✅ Chequeo con el banco</p>
              <p className="text-aux text-emerald-800 break-words">{cuenta?.nombre}</p>
              <p className="text-nota text-emerald-800">Tildá lo que ves en la app del banco</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar"
                    className="px-3 py-2 rounded-lg text-aux font-medium text-emerald-800 hover:bg-emerald-100">✕</button>
          </div>
          <div className="px-3 pb-2 pt-1">
            <BarraMeses offset={offset} onOffset={setOffset} onCentro={() => setOffset(mesesEntreKeys(mesHoy, mesInicial || mesHoy) ?? 0)}
                        label={mesLabelKey(mes)} subLabel={estado.total ? `${estado.hechos} de ${estado.total} chequeados` : 'sin movimientos'} />
            {/* v2.961.0: 🔎 buscar lo que ves en el banco, por nombre o por monto */}
            {estado.total > 0 && (
              <label className="mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-3" data-buscar-chequeo>
                <span aria-hidden className="text-aux">🔎</span>
                <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                       placeholder="Buscar un nombre o un monto" aria-label="Buscar en el chequeo"
                       className="flex-1 min-w-0 py-2 bg-transparent outline-none text-cuerpo" data-input-buscar-chequeo />
                {busqueda && (
                  <button type="button" onClick={() => setBusqueda('')} aria-label="Borrar la búsqueda"
                          className="px-2 py-2 text-aux text-gray-500 hover:text-gray-700">✕</button>
                )}
              </label>
            )}
          </div>
          {/* el avance: la barra y lo que falta chequear, de cada lado */}
          {estado.total > 0 && (
            <div className="px-4 pb-3" data-avance-chequeo>
              <div className="h-2 rounded-full bg-white overflow-hidden ring-1 ring-emerald-200">
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-nota text-emerald-900 mt-1">
                {estado.completo
                  ? <span data-chequeo-completo>🎉 Chequeaste todo el mes</span>
                  : <>Faltan <strong>{estado.faltan}</strong>
                      {estado.saleSinChequear > 0 && <> · salidas <strong className="text-rose-700">−{fmt(estado.saleSinChequear)}</strong></>}
                      {estado.entraSinChequear > 0 && <> · entradas <strong className="text-emerald-700">+{fmt(estado.entraSinChequear)}</strong></>}
                    </>}
              </p>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          {/* el saldo del banco contra el de la app: dice cuánto falta encontrar */}
          {(
            <div className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5" data-saldo-banco>
              <div className="flex items-center justify-between gap-2">
                <p className="text-aux text-gray-600">Saldo hoy en la app</p>
                <p className="text-cuerpo font-semibold text-gray-900 tabular-nums">{fmt(saldoApp)}</p>
              </div>
              <label className="flex items-center justify-between gap-2 mt-1.5">
                <span className="text-aux text-gray-600">Saldo hoy en el banco</span>
                <input className="input w-40 text-right" inputMode="decimal" placeholder="$ 0,00" value={saldoBanco}
                       onChange={(e) => setSaldoBanco(e.target.value)} data-input-saldo-banco aria-label="Saldo que dice el banco" />
              </label>
              {dif && (
                <p className={`text-aux mt-1.5 ${dif.coincide ? 'text-emerald-700' : 'text-amber-800'}`} data-diferencia-banco>
                  {dif.coincide
                    ? '✅ Coincide con el banco'
                    : dif.dif > 0
                      ? <>El banco tiene <strong>{fmt(dif.dif)}</strong> más: falta cargar una entrada, o hay una salida de más.</>
                      : <>El banco tiene <strong>{fmt(-dif.dif)}</strong> menos: falta cargar una salida, o hay una entrada de más.</>}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5" data-filtros-chequeo>
            {FILTROS_CHEQUEO.map(o => (
              <button key={o.id} type="button" onClick={() => setFiltro(o.id)} aria-pressed={filtro === o.id} data-filtro-chequeo={o.id}
                      className={`px-3 py-2 rounded-full text-aux border ${filtro === o.id ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                {o.label}{o.id === 'faltan' && estado.faltan ? ` (${estado.faltan})` : o.id === 'hechos' && estado.hechos ? ` (${estado.hechos})` : ''}
              </button>
            ))}
            {detalleDe && (
              <button type="button" onClick={() => setConDetalle(v => !v)} aria-pressed={!!conDetalle} data-alternar-detalle-chequeo
                      className={`ml-auto px-3 py-2 rounded-full text-aux border ${conDetalle ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-white text-gray-600 border-gray-200'}`}>
                📋 {conDetalle ? 'Con detalle' : 'Sin detalle'}
              </button>
            )}
          </div>

          <AvisoError error={error} />

          {rendDelMes.length > 0 && pasables.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 space-y-1.5" data-clase-rendimientos-mes>
              <p className="text-aux text-emerald-900">💰 {rendDelMes.length === 1 ? '1 rendimiento' : `${rendDelMes.length} rendimientos`} este mes. ¿El banco los llama de otra forma?</p>
              <div className="flex flex-wrap gap-2">
                {pasables.map(k => (
                  <button key={k.id} type="button" onClick={() => pasarTodos(k)} disabled={pasando} data-pasar-rendimientos={k.id}
                          className="px-3 py-2 rounded-lg text-aux font-semibold border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
                    {pasando ? 'Pasando…' : `Pasar ${k.lista.length === 1 ? '1' : `los ${k.lista.length}`} a ${k.icono} ${k.label}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filas.length === 0 && (
            <p className="text-cuerpo text-gray-500 text-center py-6">No hay movimientos de esta cuenta en {mesLabelKey(mes)}.</p>
          )}
          {filas.length > 0 && visibles.length === 0 && (
            <p className="text-cuerpo text-gray-500 text-center py-6">
              {busqueda.trim()
                ? <span data-sin-resultados>Nada con “{busqueda.trim()}” en {mesLabelKey(mes)}. Si está en el banco, cargalo con ➕.</span>
                : filtro === 'faltan' ? '🎉 No queda nada sin chequear.' : 'Todavía no tildaste ninguno.'}
            </p>
          )}

          {porDia.map(([dia, lista]) => {
            const todosDia = lista.every(f => tildados.includes(String(f.id)))
            const todoDeLaMarca = lista.every(f => deLaMarca.has(String(f.id)))
            return (
              <div key={dia} data-dia-chequeo={dia}>
                <div className="flex items-center justify-between gap-2 px-1 mb-1">
                  <p className="text-nota font-semibold text-gray-500 uppercase tracking-wide">{tituloDia(dia)}</p>
                  <span className="flex items-center gap-1">
                    {!todoDeLaMarca && <button type="button" onClick={() => alternarDia(lista)} data-tildar-dia={dia}
                            className="px-2 py-2 rounded-lg text-nota text-emerald-700 hover:bg-emerald-50">
                      {todosDia ? 'Destildar el día' : '✓ Todo el día'}
                    </button>}
                    {/* v2.961.0: ➕ lo que falta, cargado ya en ESE día */}
                    {onNuevoMovimiento && /^\d{4}-\d{2}-\d{2}$/.test(dia) && (
                      <button type="button" onClick={() => onNuevoMovimiento(dia)} data-agregar-en-dia={dia}
                              aria-label={`Cargar un movimiento que falta el ${tituloDia(dia)}`} title="Cargar un movimiento que falta este día"
                              className="w-9 h-9 rounded-lg border border-brand-200 bg-brand-50 text-brand-700 text-titulo leading-none hover:bg-brand-100">＋</button>
                    )}
                    {/* v2.963.0: 💰 el rendimiento / cashback que falta ese día */}
                    {onNuevoRendimiento && /^\d{4}-\d{2}-\d{2}$/.test(dia) && (
                      <button type="button" onClick={() => onNuevoRendimiento(dia)} data-rendimiento-en-dia={dia}
                              aria-label={`Cargar el rendimiento o cashback del ${tituloDia(dia)}`} title="Cargar el rendimiento o cashback de este día"
                              className="w-9 h-9 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-aux leading-none hover:bg-emerald-100">💰</button>
                    )}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {lista.map(f => {
                    const hecho = tildados.includes(String(f.id))
                    const marca = deLaMarca.has(String(f.id))
                    const imp = Number(f._impacto) || 0
                    const sd = saldoTrasFila?.(f)
                    return (
                      <div key={f.id} data-fila-chequeo={f.id} data-chequeado={hecho ? 'si' : 'no'} data-por-la-marca={marca || undefined}
                           className={`flex items-stretch rounded-xl border transition-colors ${hecho ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-gray-200'}`}>
                        <button type="button" role="checkbox" aria-checked={hecho} onClick={() => alternar(f)}
                                data-tildar-chequeo={f.id} aria-disabled={marca || undefined}
                                title={marca ? 'Revisado con la marca "Revisado hasta acá"' : undefined}
                                className="flex-1 min-w-0 flex items-start gap-3 px-3 py-2.5 text-left">
                          <span aria-hidden className={`flex-shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center text-aux font-bold ${
                            hecho ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-gray-300 text-transparent'}`}>✓</span>
                          <span className="min-w-0 flex-1">
                            <span className={`block text-aux font-semibold break-words leading-snug ${hecho ? 'text-gray-500' : 'text-gray-900'}`}>
                              {nombreParaMostrar(f)}
                            </span>
                            <span className="block text-nota text-gray-500 truncate">
                              {f.hora ? `${f.hora} · ` : ''}{etiquetaTipo?.(f) || ''}
                            </span>
                            {conDetalle && detalleDe && (() => {
                              const lineas = detalleDe(f)
                              return lineas.length > 0 && (
                                <span className="mt-1.5 block space-y-0.5 border-t border-gray-100 pt-1.5" data-detalle-chequeo={f.id}>
                                  {lineas.map(l => (
                                    <span key={l.id} className="flex gap-1.5 text-nota text-gray-600 leading-snug" data-linea-detalle={l.id}>
                                      <span aria-hidden className="flex-shrink-0">{l.icono}</span>
                                      <span className="min-w-0 break-words"><span className="font-semibold text-gray-700">{l.rotulo}:</span> {l.texto}</span>
                                    </span>
                                  ))}
                                </span>
                              )
                            })()}
                          </span>
                          <span className="flex-shrink-0 self-start text-right">
                            <span className={`block text-aux font-bold tabular-nums ${imp >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {imp >= 0 ? '+' : '−'}{fmt(Math.abs(imp))}
                            </span>
                            {sd && <span className="block text-nota text-gray-500 tabular-nums" data-saldo-chequeo>saldo {fmt(sd.saldo)}</span>}
                          </span>
                        </button>
                        {onVer && (
                          <button type="button" onClick={() => onVer(f)} aria-label="Ver el movimiento" data-ver-chequeo={f.id}
                                  className="flex-shrink-0 px-2.5 border-l border-gray-100 text-aux text-gray-500 hover:bg-gray-50 rounded-r-xl">🔎</button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex-none border-t border-gray-100 px-4 py-3 flex flex-wrap items-center gap-2" data-pie-chequeo>
          {onNuevoMovimiento && (
            <button type="button" onClick={() => onNuevoMovimiento()} data-falta-en-la-app
                    className="flex-1 min-w-[10rem] px-3 py-2 rounded-xl text-aux font-semibold bg-brand-600 text-white hover:bg-brand-700">
              ➕ Falta en la app: cargarlo
            </button>
          )}
          {onNuevoRendimiento && (
            <button type="button" onClick={() => onNuevoRendimiento()} data-falta-rendimiento
                    className="px-3 py-2 rounded-xl text-aux font-semibold border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100">
              💰 Rendimiento / cashback
            </button>
          )}
          {propios.length > 0 && (
            <button type="button" onClick={empezarDeNuevo} data-destildar-todo
                    className="px-3 py-2 rounded-xl text-aux border border-gray-200 text-gray-600 hover:bg-gray-50">
              Empezar de nuevo
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
