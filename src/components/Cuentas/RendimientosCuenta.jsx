// src/components/Cuentas/RendimientosCuenta.jsx
//
// v2.877.0: 💰 LA TIRA DE RENDIMIENTOS de una cuenta (sale de `DetalleCuenta`).
//
// Muestra, NO calcula: todo número sale de `utils/rendimientoReal.js`, la misma
// cuenta que usa Admin → Ahorro. Sigue al mes de la barra de meses.
//
// ⚠️ Lo que se separa siempre, porque mezclarlo es mentir:
//   · lo ACREDITADO (los movimientos) de lo ESTIMADO (la tasa de referencia,
//     la inflación prorrateada del mes en curso);
//   · cada MONEDA por su lado (una cuenta con pesos y dólares tiene dos líneas);
//   · un mes en curso de un mes cerrado: el veredicto del mes en curso es "≈".
import { useMemo, useState } from 'react'
import { useCuentas } from '../../context/CuentasContext'
import { mesLabelKey } from '../../utils/fechasMes'
import { aNumero } from '../../utils/numeros'
import {
  serieDeCuenta, rendimientoDelMes, monedasDeCuenta, diasSinRegistrar, AVISO_SIN_REGISTRAR,
  tasasDeCuenta, conTasaNueva, rendimientoTeorico,
} from '../../utils/rendimientoReal'
import HistorialRendimientos from './HistorialRendimientos'
import ModalIndiceInflacion from '../Servicios/ModalIndiceInflacion'
import { useIPCAutomatico } from '../../hooks/useIPCAutomatico'
import { mesesEntre } from '../../services/inflacionService'
import { fechaCorta, lecturaDelMes, ResumenDelMes, Fila, pctTxt } from './ResumenRendimiento'
import { hoyISO } from '../../utils/fechas' // v2.957.0: la de siempre, no una copia


export default function RendimientosCuenta({
  cuenta, comprobantes = [], mesKey, verTodos = false, indices = {}, fmt,
  onRegistrar, onAbrirMovimiento, onIrAlMes,
  // v2.953.0: el detalle abierto puede venir de afuera (recordado por cuenta)
  abierto: abiertoAfuera, onAlternar,
}) {
  const { editar } = useCuentas() || {}
  const [abiertoLocal, setAbiertoLocal] = useState(false)
  const abierto = abiertoAfuera ?? abiertoLocal
  const setAbierto = (f) => {
    const v = typeof f === 'function' ? f(abierto) : f
    if (onAlternar) onAlternar(v); else setAbiertoLocal(v)
  }
  const [historial, setHistorial] = useState(false)
  const hoy = hoyISO()
  const mes = verTodos ? hoy.slice(0, 7) : mesKey

  // Una serie por moneda de la cuenta; la principal primero.
  const series = useMemo(() => monedasDeCuenta(cuenta).map(m => serieDeCuenta(cuenta, comprobantes, { moneda: m })),
    [cuenta, comprobantes])
  const meses = useMemo(() => series.map(s => rendimientoDelMes(s, mes, { indices, hoy })),
    [series, mes, indices, hoy])
  // v2.878.0: el IPC que falte de los meses con rendimientos se completa solo
  // (misma tabla y misma fuente que Servicios), y si no, está el botón.
  const [tablaIPC, setTablaIPC] = useState(false)
  const mesesConRend = useMemo(() => {
    const primero = series.flatMap(s => s.rendimientos.map(c => String(c.fecha || '').slice(0, 7))).filter(Boolean).sort()[0]
    return primero ? mesesEntre(primero, hoy.slice(0, 7)) : []
  }, [series, hoy])
  useIPCAutomatico(mesesConRend)
  const principal = meses[0]
  const otras = meses.slice(1).filter(r => r.cantidad > 0)
  const tasas = useMemo(() => tasasDeCuenta(cuenta), [cuenta])
  const teorico = useMemo(() => rendimientoTeorico(principal, tasas), [principal, tasas])
  const sinCargar = diasSinRegistrar(series[0], hoy)
  // El aviso es del día de hoy: solo mirando el mes actual, y solo si ya se cargó alguno alguna vez.
  const avisar = mes === hoy.slice(0, 7) && sinCargar !== null && sinCargar >= AVISO_SIN_REGISTRAR
  const lectura = lecturaDelMes(principal)
  const nombreMes = mesLabelKey(mes).split(' de ')[0]

  return (
    <>
      {/* v2.954.0: una tarjeta con borde, separada del gasto y del desglose */}
      <div className="rounded-xl border border-emerald-200 overflow-hidden bg-gradient-to-br from-emerald-50 to-emerald-100/50" data-seccion-tarjeta="rendimientos">
      <div data-rendimientos-cuenta>
        <button onClick={() => setAbierto(v => !v)} aria-expanded={abierto} data-alternar-seccion="rendimientos"
                className="w-full px-4 py-2.5 text-left hover:bg-emerald-100/60 transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-aux font-semibold text-emerald-800 min-w-0 truncate">
              💰 Rendimientos
              <span className="font-normal text-emerald-800 capitalize">{' · '}{nombreMes}</span>
            </p>
            <span className="flex items-center gap-2 flex-shrink-0">
              <span className="text-cuerpo font-bold text-emerald-700" data-rend-total>
                +{fmt(principal.generado, principal.moneda)}
              </span>
              <span className={`text-aux text-emerald-700 transition-transform ${abierto ? 'rotate-180' : ''}`}>▾</span>
            </span>
          </div>
          <p className="text-nota text-emerald-800 mt-0.5">
            {principal.cantidad} {principal.cantidad === 1 ? 'registro' : 'registros'}
            {principal.estado === 'enCurso' ? ' · mes en curso' : ''}
            {otras.map(r => <span key={r.moneda}> · +{fmt(r.generado, r.moneda)} en {r.moneda}</span>)}
          </p>
          {lectura && <p className={`text-nota mt-0.5 font-medium ${lectura.tono}`} data-rend-lectura>{lectura.texto}</p>}
          {avisar && (
            <p className="text-nota mt-0.5 text-amber-800" data-rend-sin-cargar>
              💡 Hace {sinCargar} días que no registrás rendimientos
            </p>
          )}
        </button>
      </div>

      {abierto && (
        <div className="px-4 pb-4 pt-1 animate-slide-up space-y-3"
             data-rendimientos-detalle>
          <div className="flex items-center justify-between gap-2">
            <p className="text-aux text-emerald-800 min-w-0">
              {principal.diasConRegistro > 0
                ? `Con registro en ${principal.diasConRegistro} de ${principal.dias} días`
                : 'Sin registros este mes'}
            </p>
            <button onClick={() => onRegistrar?.()} data-rend-registrar
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-aux font-medium rounded-lg transition-colors flex-shrink-0">
              + Registrar
            </button>
          </div>

          <ResumenDelMes r={principal} fmt={fmt} onTraerIPC={() => setTablaIPC(true)} />

          <TasaReferencia cuenta={cuenta} tasas={tasas} teorico={teorico} r={principal} fmt={fmt} editar={editar} hoy={hoy} />

          {series[0].rendimientos.length > 0 && (
            <div className="pt-2 border-t border-emerald-200/60">
              <p className="text-nota text-emerald-800 uppercase tracking-wide mb-1">Últimos registros</p>
              <div className="space-y-0.5">
                {series[0].rendimientos.slice(0, 5).map(c => (
                  <button key={c.id} onClick={() => onAbrirMovimiento?.(c)} data-rend-ultimo
                          className="w-full flex items-center justify-between gap-2 text-aux hover:bg-white/60 px-1.5 py-2 rounded transition-colors">
                    <span className="text-gray-700">{fechaCorta(c.fecha)}{c.hora ? ` · ${c.hora}` : ''}</span>
                    <span className="text-emerald-700 font-semibold">+{fmt(Number(c.monto) || 0, c.moneda || principal.moneda)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button onClick={() => setHistorial(true)} data-rend-ver-historial
                  className="w-full py-2 rounded-lg text-aux font-semibold text-emerald-800 bg-white/70 border border-emerald-200 hover:bg-white transition-colors">
            📅 Ver historial completo
          </button>
        </div>
      )}
      </div>

      {historial && (
        <HistorialRendimientos cuenta={cuenta} series={series} indices={indices} hoy={hoy} fmt={fmt}
          onTraerIPC={() => setTablaIPC(true)}
          onClose={() => setHistorial(false)}
          onAbrirMovimiento={(c) => { setHistorial(false); onAbrirMovimiento?.(c) }}
          onIrAlMes={(m) => { setHistorial(false); onIrAlMes?.(m) }} />
      )}
      {tablaIPC && <ModalIndiceInflacion onClose={() => setTablaIPC(false)} />}
    </>
  )
}

/** 📐 La TNA de referencia: lo que debería haber rendido, siempre como estimación. */
function TasaReferencia({ cuenta, tasas, teorico, r, fmt, editar, hoy }) {
  const [editando, setEditando] = useState(false)
  const [tna, setTna] = useState('')
  const [desde, setDesde] = useState(hoy)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const vigente = tasas[tasas.length - 1] || null

  const guardar = async (lista) => {
    setGuardando(true); setError(null)
    try { await editar(cuenta.id, { tasasReferencia: lista }); setEditando(false); setTna('') }
    catch (e) { console.error(e); setError('No se pudo guardar la tasa. Revisá la conexión y probá de nuevo.') }
    finally { setGuardando(false) }
  }

  return (
    <div className="p-2.5 rounded-xl border border-blue-200 bg-blue-50/70" data-rend-tasa>
      <div className="flex items-center justify-between gap-2">
        <p className="text-aux font-semibold text-blue-900">
          📐 Tasa de referencia{vigente ? `: ${vigente.tna.toLocaleString('es-AR')}% TNA` : ''}
        </p>
        <button type="button" onClick={() => setEditando(v => !v)} data-rend-tasa-editar
                className="text-nota font-semibold text-blue-800 py-2">
          {editando ? 'Cerrar' : vigente ? 'Cambiar' : 'Cargar TNA'}
        </button>
      </div>
      {!vigente && !editando && (
        <p className="text-nota text-blue-900">Opcional: con la TNA que te informa la cuenta, se estima cuánto debería rendir el saldo.</p>
      )}
      {teorico && (
        <div className="mt-1 space-y-0.5" data-rend-teorico>
          <Fila t="Estimado con la TNA" v={fmt(teorico.teorico, r.moneda)} />
          <Fila t="Acreditado" v={fmt(teorico.acreditado, r.moneda)} />
          <Fila t="Diferencia" v={`${teorico.diferencia >= 0 ? '+' : '−'}${fmt(Math.abs(teorico.diferencia), r.moneda)}${teorico.pct !== null ? ` (${pctTxt(teorico.pct)})` : ''}`} />
          <p className="text-nota text-blue-900 leading-relaxed">
            Estimación de {teorico.diasConTasa} días{teorico.diasSinTasa > 0 ? ` (${teorico.diasSinTasa} sin tasa cargada)` : ''}.
            {' '}{teorico.supuestos} No es plata acreditada ni que el banco deba pagar.
          </p>
        </div>
      )}
      {vigente && !teorico && (
        <p className="text-nota text-blue-900 mt-1">Este mes no tiene días con tasa vigente o saldo para estimar.</p>
      )}
      {editando && (
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">TNA (%)</label>
              <input className="input" inputMode="decimal" value={tna} placeholder="Ej: 32,5"
                     aria-label="TNA de referencia" onChange={(e) => setTna(e.target.value)} />
            </div>
            <div>
              <label className="label">Vale desde</label>
              <input type="date" className="input" value={desde} max={hoy}
                     aria-label="Vale desde" onChange={(e) => setDesde(e.target.value)} />
            </div>
          </div>
          <button type="button" disabled={guardando || !(aNumero(tna) > 0) || !desde} data-rend-tasa-guardar
                  onClick={() => guardar(conTasaNueva(tasas, { tna: aNumero(tna), desde }))}
                  className="btn-primary w-full justify-center text-aux disabled:opacity-50">
            {guardando ? 'Guardando…' : 'Guardar tasa'}
          </button>
          {tasas.length > 0 && (
            <div className="space-y-0.5">
              {tasas.slice().reverse().map(t => (
                <div key={t.desde} className="flex items-center justify-between gap-2 text-nota text-blue-900">
                  <span>{t.tna.toLocaleString('es-AR')}% desde {fechaCorta(t.desde)}</span>
                  <button type="button" disabled={guardando} className="text-rose-700 font-semibold py-2"
                          onClick={() => guardar(tasas.filter(x => x.desde !== t.desde))}>Quitar</button>
                </div>
              ))}
            </div>
          )}
          <p className="text-nota text-blue-900">Una tasa nueva no pisa la anterior: los días de antes se siguen estimando con la que tenían.</p>
          {error && <p className="text-nota text-rose-700" role="alert">{error}</p>}
        </div>
      )}
    </div>
  )
}
