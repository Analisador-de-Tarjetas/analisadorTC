// src/components/Cuentas/ControlRevision.jsx
//
// v2.980.0: ✅ REVISADO HASTA ACÁ — las piezas de pantalla del punto de control
// de una cuenta. El cálculo es `utils/controlRevision.js` (sobre
// `saldosDeLaCuenta`, la MISMA cuenta del saldo de cada renglón); el guardado,
// `guardarControlRevision` (transacción: si el otro miembro lo cambió mientras
// mirabas, no se pisa).
//
// ⚠️ Es una nota: nada de acá escribe movimientos, ni toca el ✅ del chequeo con
// el banco, ni concilia.
import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../../context/AuthContext'
import { useHogar } from '../../context/HogarContext'
import { guardarControlRevision } from '../../services/cuentasService'
import {
  puntoDeControl, movimientoParaMarcar, controlParaGuardar, entradaDeHistorial, accionDeMarcar,
  textoDelControl, fechaCortaControl, haceCuanto, ICONO_ACCION_CONTROL, TEXTO_ACCION_CONTROL,
  MOTIVOS_CONTROL, TEXTO_SIN_PENDIENTES, estadoDelControl,
} from '../../utils/controlRevision'

// v2.981.0: el motivo en pocas palabras, para el historial
const TEXTO_CORTO_MOTIVO = { importe: 'cambió un importe', agregado: 'se cargó uno retroactivo', entro: 'entró uno por fecha o cuenta',
  salio: 'falta uno', cambio: 'cambiaron los movimientos', base: 'cambió el saldo de partida', marca: 'se borró el marcado' }
import { saldosDeLaCuenta } from '../../utils/trazabilidad'
import { impactoEnCuenta } from '../../utils/tiposComprobante'
import { nombreParaMostrar } from '../../utils/nombreMovimiento'
import { confirmar } from '../UI/Dialogos'
import AvisoError from '../UI/AvisoError'

const fechaLarga = (f) => (f && f.length >= 10 ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '—')
const cuandoFue = (ms) => {
  if (!ms) return ''
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// el nombre del que marca: el del hogar, si no el de Google
function useQuienSoy() {
  const { user } = useAuth() || {}
  const { hogar } = useHogar() || {}
  return { uid: user?.uid || null, nombre: hogar?.miembrosInfo?.[user?.uid]?.nombre || user?.displayName || '' }
}

// ⚠️ una transacción no se encola offline: sin señal se dice antes de intentar
const sinSenal = () => typeof navigator !== 'undefined' && navigator.onLine === false
const errorSinSenal = () => Object.assign(new Error('Necesitás conexión: el control lo comparten todos los del hogar y se guarda en el momento.'), { code: 'sin-senal' })

function Ventana({ children, onClose, etiqueta }) {
  const contenido = (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }} role="dialog" aria-label={etiqueta}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="relative z-[90] w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '90dvh', overscrollBehavior: 'contain' }}>
        {children}
      </div>
    </div>
  )
  return typeof document !== 'undefined' ? createPortal(contenido, document.body) : contenido
}

const Renglon = ({ rotulo, children, ...rest }) => (
  <div className="flex items-baseline justify-between gap-3 py-1.5" {...rest}>
    <span className="text-aux text-gray-500 flex-shrink-0">{rotulo}</span>
    <span className="text-aux font-medium text-gray-800 text-right min-w-0 break-words">{children}</span>
  </div>
)

/** El resumen de arriba, adentro de la parte de color de la cuenta. Chico: no le
 *  pelea el lugar al saldo actual. Tocar el texto abre el detalle; la acción de
 *  la derecha lleva a lo que hay que mirar (v2.981.0). */
export function ResumenControl({ estado, control, onAbrir, onContinuar, onValidar = null, fmtSaldo = null }) {
  if (!estado) return null
  const t = textoDelControl(estado, control, { fmtSaldo })
  const e = estado.estado
  const afectado = e === 'afectado'
  const accion = afectado
    ? { texto: '⚠️ Revisar cambios', datos: { 'data-revisar-cambios': '' }, onClick: onAbrir }
    : e === 'pendiente' && onContinuar
    ? { texto: '▶ Continuar revisión', datos: { 'data-continuar-revision': '' }, onClick: onContinuar }
    // v3.7.0: todo tildado → lo que falta es validar el saldo del último
    : e === 'pendiente' && estado.todoTildado && onValidar
    ? { texto: '✅ Validar el saldo', datos: { 'data-validar-saldo': '' }, onClick: onValidar }
    : null
  return (
    <div data-resumen-control={e}
         className={`mt-1.5 w-full flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-lg ${
           afectado ? 'bg-orange-300 text-orange-950' : 'bg-white/15'}`}>
      <button type="button" onClick={onAbrir} title="Ver el punto de control de esta cuenta" data-abrir-control
              className="flex-1 min-w-0 py-1 text-left">
        <span className="block text-aux font-semibold leading-snug">{t.titulo}</span>
        {e !== 'sinControl' && <span className={`block text-nota leading-snug ${afectado ? '' : 'opacity-90'}`}>{t.detalle}</span>}
      </button>
      {accion ? (
        <button type="button" onClick={accion.onClick} {...accion.datos}
                className={`flex-shrink-0 px-2.5 py-2 rounded-md text-nota font-bold whitespace-nowrap shadow-sm ${
                  afectado ? 'bg-white text-orange-800 hover:bg-orange-50' : 'bg-white text-gray-900 hover:bg-gray-50'}`}>
          {accion.texto}
        </button>
      ) : (
        <span aria-hidden className="text-aux flex-shrink-0 opacity-80 pr-1">›</span>
      )}
    </div>
  )
}

/** La línea en el historial: arriba de lo revisado, debajo de lo pendiente. */
export function LineaControl({ control, estado, fmtSaldo, onAbrir }) {
  if (!control) return null
  const afectado = estado?.estado === 'afectado'
  const color = afectado ? 'bg-orange-400' : 'bg-emerald-500'
  const nombre = String(control.nombre || '').trim().split(/\s+/)[0]
  return (
    <div className="flex items-center gap-2 my-2" data-linea-control={afectado ? 'afectado' : 'ok'}>
      <span aria-hidden className={`flex-1 min-w-[12px] h-0.5 rounded ${color}`} />
      <button type="button" onClick={onAbrir}
              className={`max-w-[88%] px-3 py-2 rounded-2xl ring-1 text-nota font-semibold text-center leading-snug ${
                afectado ? 'bg-orange-50 text-orange-800 ring-orange-300' : 'bg-emerald-50 text-emerald-800 ring-emerald-300'}`}>
        {afectado ? '🟠 Control afectado · ' : '✅ '}Revisado hasta el {fechaCortaControl(control.fecha)}{control.hora ? ` ${control.hora}` : ''}
        {' · '}<span data-saldo-control>{fmtSaldo(control.saldo, control.moneda)}</span>
        {nombre ? ` · ${nombre}` : ''}
      </button>
      <span aria-hidden className={`flex-1 min-w-[12px] h-0.5 rounded ${color}`} />
    </div>
  )
}

/** Lo que va en la ficha del movimiento cuando se abre desde la cuenta. */
export function BotonMarcarRevisado({ esLaMarca, onMarcar }) {
  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3" data-ficha-control>
      {esLaMarca && <p className="text-aux font-semibold text-emerald-800 mb-1.5">✅ Este es el punto de control de la cuenta</p>}
      <button type="button" onClick={onMarcar} data-marcar-revisado
              className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300 text-aux font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors">
        {esLaMarca ? '🔁 Volver a validar acá' : '✅ Marcar como revisado hasta acá'}
      </button>
      <p className="text-nota text-gray-600 mt-1.5 leading-relaxed">
        Para cuando ya lo comparaste con el banco: todo lo de esta cuenta hasta este movimiento queda revisado.
      </p>
    </div>
  )
}

/**
 * La confirmación: qué movimiento, el saldo en ese punto y qué pasa con lo de
 * después. Recién "Confirmar control" escribe.
 */
export function ModalMarcarRevisado({ cuenta, comprobantes, comp, fmt, fmtSaldo, onClose, onHecho }) {
  const yo = useQuienSoy()
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const porId = saldosDeLaCuenta(cuenta, comprobantes).porId
  const mov = movimientoParaMarcar(comp, comprobantes, porId)
  const punto = puntoDeControl(cuenta, comprobantes, mov?.id)
  // v2.981.0: si el otro lo cambió mientras mirabas, el conflicto trae el que
  // quedó (`conocido`): se muestra y la próxima confirmación parte de ESE
  const [conocido, setConocido] = useState(undefined)
  const vivo = cuenta?.controlRevision || null
  const previo = conocido !== undefined && (vivo?.id || null) !== (conocido?.id || null) ? conocido : vivo
  const accion = punto.error ? null : accionDeMarcar(punto, previo)
  const impacto = mov ? impactoEnCuenta(mov, cuenta.id) : 0
  const ticket = comp?.division_id ? (comprobantes || []).filter(c => c.division_id === comp.division_id) : null
  const otrasMonedas = punto.saldos ? Object.entries(punto.saldos).filter(([m]) => m !== punto.moneda) : []

  const confirmarControl = async () => {
    if (guardando || punto.error) return
    if (sinSenal()) { setError(errorSinSenal()); return }
    setGuardando(true); setError(null)
    try {
      const nuevo = controlParaGuardar(punto, yo)
      await guardarControlRevision(cuenta.id, {
        control: nuevo, previoId: previo?.id || null,
        entrada: entradaDeHistorial({ accion, control: nuevo, previo, ...yo,
                                      estadoPrevio: previo ? estadoDelControl(cuenta, comprobantes, previo) : null }),
      })
      onHecho?.(nuevo)
      onClose()
    } catch (e) {
      if (e?.code === 'control-cambiado') setConocido(e.actual ?? null)
      setError(e)
      setGuardando(false)
    }
  }

  return (
    <Ventana onClose={onClose} etiqueta="Marcar como revisado hasta acá">
      <div className="p-4 sm:p-5 space-y-3" data-modal-marcar-control>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-titulo font-semibold text-gray-900">✅ Revisado hasta acá</h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="toque px-2 py-2 text-gray-500 hover:text-gray-700">✕</button>
        </div>

        {mov && (
          <div className="rounded-xl border border-gray-200 px-3 py-1 divide-y divide-gray-100" data-punto-propuesto={mov.id}>
            <Renglon rotulo="Fecha">{fechaLarga(punto.fecha || mov.fecha)}</Renglon>
            <Renglon rotulo="Hora">{mov.hora || 'sin hora'}</Renglon>
            <Renglon rotulo="Movimiento">
              {ticket?.length > 1 ? `🧾 Ticket de ${ticket.length} partes · ` : ''}{nombreParaMostrar(mov) || mov.concepto || '—'}
              {mov.concepto && nombreParaMostrar(mov) !== mov.concepto && <span className="block text-nota text-gray-500 font-normal">💬 {mov.concepto}</span>}
            </Renglon>
            <Renglon rotulo="Importe">
              <span className={impacto >= 0 ? 'text-emerald-700' : 'text-rose-700'}>{impacto >= 0 ? '+' : '−'}{fmt(Math.abs(impacto), punto.moneda || cuenta.moneda)}</span>
            </Renglon>
            <Renglon rotulo="Cuenta">{cuenta.icono || ''} {cuenta.nombre}</Renglon>
            {!punto.error && (
              <Renglon rotulo="Saldo en ese punto" data-saldo-propuesto>
                <span className="text-cuerpo font-bold text-emerald-700">{punto.dudoso ? '≈ ' : ''}{fmtSaldo(punto.saldo, punto.moneda)}</span>
                {otrasMonedas.map(([m, v]) => <span key={m} className="block">{fmtSaldo(v, m)}</span>)}
              </Renglon>
            )}
          </div>
        )}

        {punto.error === 'noCuadra' && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-aux text-amber-900" data-control-no-cuadra>
            🧮 No se puede marcar todavía: la cuenta de movimientos no llega al saldo de la cuenta (hay una diferencia sin explicar arriba, en «de dónde sale»).
            Un saldo validado que no se puede reconstruir no valida nada: resolvé eso primero.
          </p>
        )}
        {punto.error === 'fuera' && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-aux text-amber-900" data-control-fuera>
            Este movimiento no suma al saldo de la cuenta (es anterior a su punto de partida). Elegí uno posterior.
          </p>
        )}

        {!punto.error && (
          <>
            <p className="text-aux text-gray-700 leading-relaxed">
              Todos los movimientos hasta este punto quedarán identificados como revisados. Los movimientos posteriores seguirán pendientes.
            </p>
            {punto.pendientes > 0 && (
              <p className="text-aux text-amber-800" data-pendientes-propuesto={punto.pendientes}>
                🟡 Quedan {punto.pendientes} {punto.pendientes === 1 ? 'movimiento' : 'movimientos'} después, sin revisar.
              </p>
            )}
            {punto.dudoso && (
              <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-aux text-amber-900" data-control-dudoso>
                ≈ Ese día hay movimientos sin hora: el orden entre ellos puede no ser el real y el saldo de este punto es aproximado.
                Para que sea exacto, ponele hora a los de ese día.
              </p>
            )}
            {accion === 'retroceder' && (
              <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-aux text-amber-900" data-control-retrocede>
                ⏪ Vas a mover el punto de control hacia atrás. Los movimientos posteriores volverán a quedar pendientes de revisión.
              </p>
            )}
            {accion === 'avanzar' && previo && (
              <p className="text-aux text-gray-600" data-control-avanza>
                ⏩ Reemplaza el control del {fechaCortaControl(previo.fecha)}. El anterior queda en el historial.
              </p>
            )}
            {accion === 'revalidar' && (
              <p className="text-aux text-gray-600" data-control-revalida>
                🔁 Es el mismo punto: el control vuelve a tomar los movimientos y el saldo de hoy.
              </p>
            )}
          </>
        )}

        {error?.code === 'control-cambiado' || error?.code === 'sin-senal' ? (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-aux text-amber-900" data-error-control={error.code}>
            <p>{error.message}</p>
            {error.code === 'control-cambiado' && (
              <p className="mt-1 font-semibold" data-control-actual>
                {previo
                  ? `Ahora está revisado hasta el ${fechaLarga(previo.fecha)}${previo.hora ? ` ${previo.hora}` : ''}${previo.nombre ? `, por ${String(previo.nombre).split(' ')[0]}` : ''}. Si igual querés este punto, confirmá de nuevo.`
                  : 'Ahora la cuenta quedó sin control. Si igual querés este punto, confirmá de nuevo.'}
              </p>
            )}
          </div>
        ) : <AvisoError error={error} />}

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose}
                  className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-aux font-semibold text-gray-700 hover:bg-gray-50">
            Cancelar
          </button>
          <button type="button" onClick={confirmarControl} disabled={!!punto.error || guardando} data-confirmar-control
                  className="flex-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-aux font-semibold hover:bg-emerald-700 disabled:opacity-50">
            {guardando ? 'Guardando…' : 'Confirmar control'}
          </button>
        </div>
      </div>
    </Ventana>
  )
}

/**
 * El detalle del control: el punto, el saldo validado, qué lo afectó (con el
 * movimiento que lo causó), el historial y quitarlo.
 */
export default function ModalControlRevision({ cuenta, estado, fmt, fmtSaldo, onClose, onAbrirMovimiento, onIrAlMovimiento, onRevalidar, onChequear = null, onContinuar = null, comprobantes = [] }) {
  const yo = useQuienSoy()
  const control = cuenta?.controlRevision || null
  const historial = Array.isArray(cuenta?.controlesRevision) ? cuenta.controlesRevision : []
  const [verHistorial, setVerHistorial] = useState(false)
  const [verTodosLosDias, setVerTodosLosDias] = useState(false)
  const historialRef = useRef(null)
  const [quitando, setQuitando] = useState(false)
  const [error, setError] = useState(null)
  const [conocido, setConocido] = useState(undefined) // v2.981.0: lo que trajo un conflicto
  const t = textoDelControl(estado, control, { fmtSaldo })
  const mov = control ? (comprobantes || []).find(c => c.id === control.movId) : null
  const e = estado?.estado || 'sinControl'
  const tono = e === 'afectado' ? 'bg-orange-50 border-orange-200 text-orange-900'
    : e === 'pendiente' ? 'bg-amber-50 border-amber-200 text-amber-900'
    : e === 'integro' ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
    : 'bg-gray-50 border-gray-200 text-gray-700'

  const quitar = async () => {
    if (!control || quitando) return
    if (!await confirmar('¿Quitar el punto de control?\n\nLa cuenta queda sin control y todos sus movimientos vuelven a estar sin revisar. El historial de controles se conserva.')) return
    if (sinSenal()) { setError(errorSinSenal()); return }
    setQuitando(true); setError(null)
    try {
      await guardarControlRevision(cuenta.id, {
        control: null, previoId: conocido !== undefined ? (conocido?.id || null) : control.id,
        entrada: entradaDeHistorial({ accion: 'quitar', previo: control, estadoPrevio: estado, ...yo }),
      })
      onClose()
    } catch (err) {
      if (err?.code === 'control-cambiado') setConocido(err.actual ?? null)
      setError(err)
      setQuitando(false)
    }
  }

  return (
    <Ventana onClose={onClose} etiqueta="Punto de control de la cuenta">
      <div className="p-4 sm:p-5 space-y-3" data-modal-control={e}>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-titulo font-semibold text-gray-900">✅ Control · {cuenta.nombre}</h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="toque px-2 py-2 text-gray-500 hover:text-gray-700">✕</button>
        </div>

        <div className={`rounded-xl border px-3 py-2.5 ${tono}`}>
          <p className="text-cuerpo font-semibold">{t.titulo}</p>
          {control ? <p className="text-aux mt-0.5">{t.detalle}</p> : <p className="text-aux mt-0.5">{t.detalle}</p>}
        </div>

        {control && (
          <div className="rounded-xl border border-gray-200 px-3 py-1 divide-y divide-gray-100" data-detalle-control>
            <Renglon rotulo="Revisado hasta">{fechaLarga(control.fecha)}{control.hora ? ` · ${control.hora}` : ''}</Renglon>
            <Renglon rotulo="Movimiento">
              {mov ? (nombreParaMostrar(mov) || mov.concepto || '—') : <span className="text-orange-700">ya no está en esta cuenta</span>}
            </Renglon>
            <Renglon rotulo="Saldo validado" data-saldo-validado>
              <span className="text-cuerpo font-bold">{fmtSaldo(control.saldo, control.moneda)}</span>
              {Object.entries(control.saldos || {}).filter(([m]) => m !== control.moneda).map(([m, v]) => (
                <span key={m} className="block">{fmtSaldo(v, m)}</span>
              ))}
            </Renglon>
            <Renglon rotulo="Marcado">{[String(control.nombre || '').split(' ')[0], cuandoFue(control.marcadoEn), haceCuanto(control.marcadoEn) && `(${haceCuanto(control.marcadoEn)})`].filter(Boolean).join(' · ')}</Renglon>
            {control.dudoso && <Renglon rotulo="Ojo">≈ ese día había movimientos sin hora</Renglon>}
            {e !== 'afectado' && (
              <Renglon rotulo="Después del control" data-pendientes-control={estado?.pendientes || 0}>
                {estado?.pendientes ? `${estado.pendientes} sin revisar` : 'nada: está al día'}
              </Renglon>
            )}
          </div>
        )}

        {e === 'integro' && (
          <p className="text-aux text-emerald-800" data-sin-pendientes>{TEXTO_SIN_PENDIENTES}</p>
        )}

        {/* ─── v3.5.1: UNA SOLA PUERTA ───
            Controlar una cuenta se hace de tres maneras que comparten el dato
            (los ✓ son los mismos acá, en la lista y en el chequeo). Estaban en
            tres lugares con tres nombres; esta es la entrada a las tres. */}
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2" data-como-controlar>
          <p className="text-aux font-semibold text-gray-800">Tres formas de controlar, un solo control</p>
          <div className="space-y-2">
            <div data-forma-control="tilde">
              <p className="text-aux text-gray-800"><strong>✓ De a uno.</strong> El tilde a la izquierda de cada movimiento: lo viste en el banco y está bien.</p>
              {onContinuar && (
                <button type="button" onClick={onContinuar} data-continuar-desde-control
                        className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-gray-300 text-aux font-semibold text-gray-800 hover:bg-gray-100">
                  ▶ Ir al primero sin revisar
                </button>
              )}
            </div>
            <div data-forma-control="chequeo">
              <p className="text-aux text-gray-800"><strong>📋 El mes entero.</strong> La lista del mes con el saldo después de cada uno, para ir tildando con la app del banco al lado.</p>
              {onChequear && (
                <button type="button" onClick={onChequear} data-abrir-chequeo-desde-control
                        className="mt-1 w-full px-3 py-2 rounded-lg bg-white border border-emerald-300 text-aux font-semibold text-emerald-800 hover:bg-emerald-50">
                  📋 Abrir el chequeo del mes
                </button>
              )}
            </div>
            <div data-forma-control="marca">
              <p className="text-aux text-gray-800"><strong>✅ Hasta acá.</strong> Abrí un movimiento y tocá "Marcar como revisado hasta acá": todo lo anterior queda controlado y el saldo de ese momento, validado.</p>
            </div>
          </div>
          <p className="text-nota text-gray-600">Los tildes son los mismos en los tres lados: lo que tildás en uno aparece en los otros.</p>
        </div>

        {e === 'afectado' && (
          <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3 space-y-2.5" data-control-afectado>
            <p className="text-cuerpo font-semibold text-orange-900">⚠️ Este control necesita una nueva revisión.</p>
            {(estado.diferencias || []).map(d => (
              <div key={d.moneda} className="rounded-lg bg-white border border-orange-200 px-3 py-1 divide-y divide-orange-100" data-diferencia-control={d.moneda}>
                <Renglon rotulo="Saldo validado originalmente">{d.antes == null ? '—' : fmtSaldo(d.antes, d.moneda)}</Renglon>
                <Renglon rotulo="Saldo recalculado">{d.ahora == null ? '—' : fmtSaldo(d.ahora, d.moneda)}</Renglon>
                <Renglon rotulo="Diferencia">
                  <span className="font-bold text-orange-800" data-dif-control>{d.dif == null ? '—' : `${d.dif > 0 ? '+' : '−'}${fmtSaldo(Math.abs(d.dif), d.moneda)}`}</span>
                </Renglon>
              </div>
            ))}
            {(estado.diferencias || []).length === 0 && (
              <p className="text-aux text-orange-900">El saldo en ese punto da igual, pero cambiaron los movimientos de lo revisado.</p>
            )}

            {/* v2.981.0: por DÍA, con el motivo y solo los movimientos de ese día */}
            {(estado.dias || []).length > 0 ? (
              <div className="space-y-2">
                {(verTodosLosDias ? estado.dias : estado.dias.slice(0, 4)).map((d, k) => (
                  <div key={`${d.fecha}-${d.motivo}-${k}`} className="rounded-lg bg-white border border-orange-200 p-2.5 space-y-1.5"
                       data-dia-afectado={d.fecha || ''} data-motivo-control={d.motivo}>
                    <p className="text-aux text-gray-800">
                      {d.fecha && <span className="font-semibold">{fechaLarga(d.fecha)} · </span>}
                      {MOTIVOS_CONTROL[d.motivo] || 'Cambió algo de lo revisado.'}
                      {d.dif != null && Math.abs(d.dif) >= 0.01 && (
                        <span className="font-semibold text-orange-800"> ({d.dif > 0 ? '+' : '−'}{fmtSaldo(Math.abs(d.dif), control?.moneda || cuenta.moneda)})</span>
                      )}
                    </p>
                    {(d.movimientos || []).map(({ mov: c, tipo }) => (
                      <div key={c.id} className="rounded-md bg-orange-50/70 px-2.5 py-1.5" data-causa-control={c.id}>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block text-aux font-medium text-gray-800 break-words">{nombreParaMostrar(c) || c.concepto || 'Movimiento'}</span>
                            <span className="block text-nota text-gray-600">
                              {c.hora ? `${c.hora} · ` : ''}{tipo === 'nuevo' ? '🆕 cargado después del control' : '✏️ editado después del control'}
                              {estado.tildado?.(c) && <span className="font-semibold text-emerald-700" data-causa-tildada> · ✓ ya lo tildaste</span>}
                            </span>
                          </span>
                          <span className="text-aux font-semibold text-gray-700 flex-shrink-0">{fmt(Math.abs(impactoEnCuenta(c, cuenta.id)), c.moneda || cuenta.moneda)}</span>
                        </div>
                        <div className="flex gap-1.5 mt-1">
                          <button type="button" onClick={() => onAbrirMovimiento?.(c)} data-ver-afectado={c.id}
                                  className="flex-1 px-2 py-2 rounded-md bg-white border border-orange-200 text-nota font-semibold text-gray-700 hover:bg-orange-50">
                            🔎 Ver movimiento
                          </button>
                          {onIrAlMovimiento && (
                            <button type="button" onClick={() => onIrAlMovimiento(c)} data-revisar-desde={c.id}
                                    className="flex-1 px-2 py-2 rounded-md bg-white border border-orange-200 text-nota font-semibold text-gray-700 hover:bg-orange-50">
                              ➡️ Revisar desde acá
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
                {estado.dias.length > 4 && (
                  <button type="button" onClick={() => setVerTodosLosDias(v => !v)} data-ver-todos-afectados
                          className="w-full px-3 py-2 rounded-lg text-aux font-semibold text-orange-800 hover:bg-orange-100">
                    {verTodosLosDias ? 'Ver menos' : `Ver los ${estado.dias.length} días con cambios`}
                  </button>
                )}
                {(estado.cambios || []).filter(x => x.tipo === 'movido').length > 0 && (
                  <div className="space-y-1" data-movidos-control>
                    <p className="text-nota text-gray-600">Puede ser alguno de estos, que se editaron después del control y ahora quedan después:</p>
                    {estado.cambios.filter(x => x.tipo === 'movido').map(({ mov: c }) => (
                      <button key={c.id} type="button" onClick={() => onAbrirMovimiento?.(c)} data-causa-control={c.id}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-orange-200 text-left hover:bg-orange-50">
                        <span className="min-w-0 text-aux text-gray-800 break-words">{fechaLarga(c.fecha)} · {nombreParaMostrar(c) || 'Movimiento'}</span>
                        <span className="text-aux font-semibold text-gray-700 flex-shrink-0">{fmt(Math.abs(impactoEnCuenta(c, cuenta.id)), c.moneda || cuenta.moneda)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (estado.cambios || []).length > 0 && (
              // un control de antes de la huella por día: lo tocado después, sin separar
              <div className="space-y-1">
                {estado.cambios.map(({ mov: c, tipo }) => (
                  <button key={c.id} type="button" onClick={() => onAbrirMovimiento?.(c)} data-causa-control={c.id}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-orange-200 text-left hover:bg-orange-50">
                    <span className="min-w-0">
                      <span className="block text-aux font-medium text-gray-800 break-words">{nombreParaMostrar(c) || c.concepto || 'Movimiento'}</span>
                      <span className="block text-nota text-gray-500">
                        {fechaLarga(c.fecha)}{c.hora ? ` ${c.hora}` : ''} · {tipo === 'nuevo' ? '🆕 cargado después del control' : '✏️ editado después del control'}
                      </span>
                    </span>
                    <span className="text-aux font-semibold text-gray-700 flex-shrink-0">{fmt(Math.abs(impactoEnCuenta(c, cuenta.id)), c.moneda || cuenta.moneda)}</span>
                  </button>
                ))}
              </div>
            )}
            {!estado.dias?.length && estado.salieron > 0 && (
              <p className="text-aux text-orange-900" data-salieron-control={estado.salieron}>
                {estado.salieron === 1 ? 'Salió 1 movimiento' : `Salieron ${estado.salieron} movimientos`} de lo revisado: se borró, o se le cambió la fecha, el importe o la cuenta.
              </p>
            )}
            {estado.cambiosTildados && (
              <p className="text-aux font-semibold text-emerald-800" data-cambios-tildados>
                ✓ Todo lo que cambió ya lo tildaste. Si el saldo coincide con el banco, tocá 🔁 Actualizar control.
              </p>
            )}
            <p className="text-nota text-gray-600 leading-relaxed">
              El control no se movió y el saldo validado se conserva: revisá esos cambios contra el banco y, cuando esté bien, actualizá el control.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {mov && onRevalidar && (
                <button type="button" onClick={() => onRevalidar(mov)} data-revalidar-control
                        className="px-3 py-2 rounded-lg bg-white border border-emerald-300 text-aux font-semibold text-emerald-800 hover:bg-emerald-50">
                  🔁 Actualizar control
                </button>
              )}
              {historial.length > 0 && (
                <button type="button" data-consultar-historial
                        onClick={() => { setVerHistorial(true); setTimeout(() => historialRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), 50) }}
                        className="px-3 py-2 rounded-lg bg-white border border-gray-200 text-aux font-semibold text-gray-700 hover:bg-gray-50">
                  📋 Consultar historial
                </button>
              )}
            </div>
          </div>
        )}

        {control && mov && onIrAlMovimiento && (
          <button type="button" onClick={() => onIrAlMovimiento(mov)} data-ir-al-control
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 text-aux font-semibold text-gray-700 hover:bg-gray-50">
            ➡️ Ir al movimiento en la lista
          </button>
        )}

        {historial.length > 0 && (
          <div className="rounded-xl border border-gray-200" ref={historialRef}>
            <button type="button" onClick={() => setVerHistorial(v => !v)} aria-expanded={verHistorial} data-abrir-historial-control
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left">
              <span className="text-aux font-semibold text-gray-800">📋 Historial de controles</span>
              <span className="text-nota text-gray-500">{historial.length} {verHistorial ? '▴' : '▾'}</span>
            </button>
            {verHistorial && (
              <ul className="divide-y divide-gray-100 border-t border-gray-100" data-historial-control>
                {historial.map((h, i) => (
                  <li key={`${h.en}-${i}`} className="px-3 py-2" data-entrada-control={h.accion}>
                    <p className="text-aux font-medium text-gray-800">
                      {ICONO_ACCION_CONTROL[h.accion] || '•'} {TEXTO_ACCION_CONTROL[h.accion] || h.accion}
                      {h.accion !== 'quitar' && h.fecha ? ` · hasta el ${fechaLarga(h.fecha)}${h.hora ? ` ${h.hora}` : ''}` : ''}
                    </p>
                    <p className="text-nota text-gray-500">
                      {[String(h.nombre || '').split(' ')[0], cuandoFue(h.en),
                        h.accion !== 'quitar' && h.saldo != null ? `saldo ${fmtSaldo(h.saldo, h.moneda || cuenta.moneda)}` : null,
                        h.desde?.fecha ? `antes: hasta el ${fechaLarga(h.desde.fecha)}` : null,
                        h.motivo || null].filter(Boolean).join(' · ')}
                    </p>
                    {h.previoAfectado && (
                      <p className="text-nota text-orange-800" data-detectados-control>
                        ⚠️ El control anterior estaba afectado: {(h.detectados || []).map(d =>
                          [d.fecha ? fechaLarga(d.fecha) : null, TEXTO_CORTO_MOTIVO[d.motivo] || d.motivo,
                           d.dif != null && Math.abs(d.dif) >= 0.01 ? `${d.dif > 0 ? '+' : '−'}${fmtSaldo(Math.abs(d.dif), h.moneda || cuenta.moneda)}` : null]
                            .filter(Boolean).join(' ')).join(' · ') || 'cambios en lo revisado'}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <AvisoError error={error?.code === 'control-cambiado' || error?.code === 'sin-senal' ? null : error} />
        {(error?.code === 'control-cambiado' || error?.code === 'sin-senal') && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-aux text-amber-900" data-error-control={error.code}>{error.message}</p>
        )}

        {control && (
          <button type="button" onClick={quitar} disabled={quitando} data-quitar-control
                  className="w-full px-3 py-2 rounded-lg text-aux font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50">
            {quitando ? 'Quitando…' : '🗑️ Quitar punto de control'}
          </button>
        )}
      </div>
    </Ventana>
  )
}
