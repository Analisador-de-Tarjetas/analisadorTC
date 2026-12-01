// src/components/Cuentas/ModalRetencionesIIBB.jsx
//
// v2.982.0: 🧾 el anexo de retenciones de Ingresos Brutos (F.611/A Web de
// Rentas de Tucumán) de un mes, armado SOLO con lo cargado en la app: las
// retenciones que la app genera al entrar plata a una cuenta que retiene, más
// las que se cargan a mano. Se abre desde una cuenta que retiene y muestra
// TODAS las cuentas de la misma persona.
//
// Qué escribe (y nada más):
//   · `retencion_confirmada` en una retención (✓ confirmada con el banco);
//   · una retención NUEVA (la que faltaba de un ingreso, o una a mano);
//   · `agenteIIBB` en la cuenta (nombre y CUIT del agente);
//   · `hogar.datosFiscales[uid]` y `hogar.presentacionesIIBB[uid_mes]`.
// No toca saldos ni el chequeo con el banco: una retención es un movimiento
// más, igual que las que crea la app sola.
import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useHogar } from '../../context/HogarContext'
import { useCuentas } from '../../context/CuentasContext'
import { guardarComprobante, actualizarComprobante } from '../../services/comprobantesService'
import { guardarDatosFiscales, guardarPresentacionesIIBB } from '../../services/hogarService'
import {
  reporteRetenciones, comprobanteDeRetencion, retencionAMano,
  agenteSugerido, cuitValido, formatoCuit,
} from '../../utils/retencionesIIBB'
import { exportarF611 } from '../../utils/pdfF611'
import { formatMonto } from '../../utils/dinero'
import { aNumero } from '../../utils/numeros'
import { hoyISO, fechaAR } from '../../utils/fechas'
import { hoyMesKey, sumarMesesKey, mesLabelKey } from '../../utils/fechasMes'
import { nombreParaMostrar } from '../../utils/nombreMovimiento'
import BarraMeses from '../UI/BarraMeses'
import AvisoError from '../UI/AvisoError'

const $ = (n) => formatMonto(n, 'ARS')

// Nombre + CUIT del agente de UNA cuenta, con la sugerencia conocida (nunca sola)
function AgenteDeCuenta({ cuenta, onGuardar }) {
  const [nombre, setNombre] = useState(cuenta.agenteIIBB?.nombre || '')
  const [cuit, setCuit] = useState(cuenta.agenteIIBB?.cuit || '')
  const [estado, setEstado] = useState(null)
  const sug = agenteSugerido(cuenta)
  const cambio = nombre !== (cuenta.agenteIIBB?.nombre || '') || cuit !== (cuenta.agenteIIBB?.cuit || '')
  const guardar = async () => {
    setEstado('guardando')
    try { await onGuardar({ nombre: nombre.trim().toUpperCase(), cuit: formatoCuit(cuit) }); setEstado('ok') }
    catch (e) { setEstado(e) }
  }
  return (
    <div className="rounded-lg border border-gray-200 p-2.5 space-y-1.5" data-agente-cuenta={cuenta.id}>
      <p className="text-aux font-semibold text-gray-800">{cuenta.icono || '🏦'} {cuenta.nombre}
        <span className="block text-nota font-normal text-gray-500" data-cbu-cuenta>
          {cuenta.cbu ? `CBU/CVU ${String(cuenta.cbu).replace(/\D/g, '')}` : '⚠️ Sin CBU/CVU: cargalo en Editar cuenta'}
          {cuenta.retieneIngresosBrutos ? ` · retiene ${cuenta.porcentajeIIBB}%` : ''}
        </span>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <input className="input" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Agente (ej: MERCADO LIBRE S.R.L.)" data-input-agente />
        <input className="input" value={cuit} onChange={(e) => setCuit(e.target.value)} placeholder="CUIT del agente" inputMode="numeric" data-input-cuit-agente />
      </div>
      {cuit && !cuitValido(cuit) && <p className="text-nota text-amber-800">Ese CUIT no da con el dígito verificador.</p>}
      <div className="flex flex-wrap gap-1.5">
        {sug && (sug.nombre !== nombre || sug.cuit !== cuit) && (
          <button type="button" onClick={() => { setNombre(sug.nombre); setCuit(sug.cuit) }} data-usar-agente-sugerido
                  className="px-2.5 py-2 rounded-lg bg-blue-50 border border-blue-200 text-nota font-semibold text-blue-800">
            Usar {sug.nombre} · {sug.cuit}
          </button>
        )}
        {cambio && (
          <button type="button" onClick={guardar} disabled={estado === 'guardando'} data-guardar-agente
                  className="px-3 py-2 rounded-lg bg-brand-600 text-white text-nota font-semibold disabled:opacity-50">
            {estado === 'guardando' ? 'Guardando…' : 'Guardar agente'}
          </button>
        )}
        {estado === 'ok' && !cambio && <span className="text-nota text-emerald-700 py-2">✓ Guardado</span>}
      </div>
      {estado && estado !== 'ok' && estado !== 'guardando' && <AvisoError error={estado} />}
    </div>
  )
}

export default function ModalRetencionesIIBB({ cuenta: cuentaInicial, comprobantes = [], onClose, onAbrirMovimiento }) {
  const { user } = useAuth() || {}
  const { hogar } = useHogar() || {}
  const { cuentas = [], editar } = useCuentas() || {}
  const uid = cuentaInicial?.propietario || user?.uid
  const miembro = hogar?.miembrosInfo?.[uid]
  const [offset, setOffset] = useState(-1) // el anticipo se presenta por el mes anterior
  const mes = sumarMesesKey(hoyMesKey(), offset)
  const fiscalGuardado = hogar?.datosFiscales?.[uid] || {}
  const claveP = `${uid}_${mes}`
  const presentacion = hogar?.presentacionesIIBB?.[claveP] || {}

  const [denominacion, setDenominacion] = useState(fiscalGuardado.denominacion || '')
  const [cuit, setCuit] = useState(fiscalGuardado.cuit || '')
  const [pres, setPres] = useState(null) // edición de la presentación del mes (null = la guardada)
  const [verManual, setVerManual] = useState(false)
  const [manual, setManual] = useState({ cuentaId: cuentaInicial?.id || '', fecha: '', monto: '' })
  const [trabajando, setTrabajando] = useState(null)
  const [error, setError] = useState(null)

  const fiscal = { denominacion: fiscalGuardado.denominacion || '', cuit: fiscalGuardado.cuit || '' }
  const rep = useMemo(() => reporteRetenciones({ comprobantes, cuentas, uid, mes, fiscal }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [comprobantes, cuentas, uid, mes, fiscal.denominacion, fiscal.cuit])
  const p = pres || { secuencia: presentacion.secuencia || '', fecha: presentacion.fecha || '', obligacion: presentacion.obligacion || '' }

  const hacer = async (id, fn) => {
    setTrabajando(id); setError(null)
    try { await fn() } catch (e) { setError(e) } finally { setTrabajando(null) }
  }
  const guardarFiscal = () => hacer('fiscal', async () => {
    const previo = hogar?.datosFiscales || {}
    await guardarDatosFiscales(hogar.id, { ...previo, [uid]: { denominacion: denominacion.trim().toUpperCase(), cuit: formatoCuit(cuit) } }, previo)
  })
  const guardarPresentacion = () => hacer('presentacion', async () => {
    const previo = hogar?.presentacionesIIBB || {}
    await guardarPresentacionesIIBB(hogar.id, { ...previo, [claveP]: { secuencia: p.secuencia.trim(), fecha: p.fecha, obligacion: p.obligacion.trim() } }, previo)
    setPres(null)
  })
  const crearFaltante = (x) => hacer(`crear:${x.mov.id}`, () => guardarComprobante({
    ...comprobanteDeRetencion(x.mov, x.cuenta, x.retencion, { cuentaId: x.cuenta.id }),
    comprobante_origen_id: x.mov.id,
  }, hogar.id, user))
  const guardarManual = () => hacer('manual', async () => {
    const c = cuentas.find(x => x.id === manual.cuentaId)
    const monto = aNumero(manual.monto)
    if (!c || !manual.fecha || !(monto > 0)) throw new Error('Elegí la cuenta, la fecha y el importe que retuvo el banco.')
    await guardarComprobante(retencionAMano({ cuenta: c, fecha: manual.fecha, monto }), hogar.id, user)
    setManual(m => ({ ...m, monto: '' })); setVerManual(false)
  })

  const datosParaPapel = { rep, mes, fiscal, presentacion: { ...presentacion }, hoy: hoyISO(), hogar: hogar?.nombre || '' }
  const bajarF611 = async () => {
    setTrabajando('f611'); setError(null)
    try { await exportarF611(datosParaPapel) } catch (e) { setError(e) } finally { setTrabajando(null) }
  }
  const fiscalCambio = denominacion !== (fiscalGuardado.denominacion || '') || cuit !== (fiscalGuardado.cuit || '')

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }} role="dialog" aria-label="Retenciones de Ingresos Brutos"
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '92dvh', overscrollBehavior: 'contain' }} data-modal-retenciones>
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-4 pt-4 pb-2 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-titulo font-semibold text-gray-900">🧾 Retenciones de Ingresos Brutos</h3>
              <p className="text-aux text-gray-500">Anexo de recaudaciones (F.611/A) · {miembro?.nombre || 'titular'}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="toque px-2 py-2 text-gray-500 hover:text-gray-700">✕</button>
          </div>
          <BarraMeses offset={offset} onOffset={setOffset} onCentro={() => setOffset(-1)}
                      label={mesLabelKey(mes)} subLabel={offset === -1 ? 'el mes pasado (el que se presenta)' : 'tocá: el mes pasado'} />
        </div>

        <div className="p-4 space-y-4">
          {/* el total y cuántas están confirmadas */}
          <div className="rounded-xl bg-gray-50 border border-gray-200 px-3 py-2.5 flex flex-wrap items-baseline justify-between gap-2" data-total-retenciones={rep.total}>
            <span className="text-aux text-gray-600">Total de recaudaciones · {rep.filas.length} {rep.filas.length === 1 ? 'retención' : 'retenciones'}</span>
            <span className="text-2xl font-bold text-gray-900">{$(rep.total)}</span>
            {rep.filas.length > 0 && (
              <span className={`w-full text-nota font-medium ${rep.sinConfirmar ? 'text-amber-800' : 'text-emerald-700'}`} data-confirmadas={rep.confirmadas}>
                {rep.sinConfirmar ? `🟡 ${rep.confirmadas} de ${rep.filas.length} confirmadas con el banco` : '✅ Todas confirmadas con el banco'}
              </span>
            )}
          </div>

          {rep.faltantes.length > 0 && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2" data-faltantes-retenciones>
              <p className="text-aux font-semibold text-amber-900">Para que el formulario quede completo falta:</p>
              <ul className="text-aux text-amber-900 list-disc pl-5">
                {rep.faltantes.map(f => <li key={f.id} data-faltante={f.id}>{f.texto}</li>)}
              </ul>
            </div>
          )}

          {/* los renglones del anexo */}
          <section className="space-y-1.5">
            <h4 className="text-aux font-semibold text-gray-700 uppercase tracking-wide">Detalle de recaudaciones</h4>
            {rep.filas.length === 0 ? (
              <p className="text-aux text-gray-500 py-2" data-sin-retenciones>No hay retenciones en {mesLabelKey(mes)}.</p>
            ) : rep.filas.map(f => (
              <div key={f.id} data-renglon-retencion={f.id} data-confirmada={f.confirmada || undefined}
                   className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 ${f.confirmada ? 'border-emerald-200 bg-emerald-50/50' : 'border-gray-200'}`}>
                <button type="button" aria-pressed={f.confirmada} data-confirmar-retencion={f.id}
                        disabled={trabajando === `conf:${f.id}`}
                        title={f.confirmada ? 'Confirmada con el banco (tocá para desmarcar)' : 'Marcar como confirmada con el banco'}
                        onClick={() => hacer(`conf:${f.id}`, () => actualizarComprobante(f.id, { retencion_confirmada: !f.confirmada }))}
                        className={`toque flex-shrink-0 w-7 h-7 rounded-md border flex items-center justify-center text-aux ${
                          f.confirmada ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-gray-300 text-transparent'}`}>
                  ✓
                </button>
                <button type="button" onClick={() => onAbrirMovimiento?.(f.comp)} className="flex-1 min-w-0 text-left" data-abrir-retencion={f.id}>
                  <span className="block text-aux font-medium text-gray-800">
                    {fechaAR(f.fecha)} · {f.agente || <span className="text-amber-700">falta el agente</span>}
                  </span>
                  <span className="block text-nota text-gray-500 break-words">
                    {f.cuenta?.nombre}{f.cbu ? ` · ${f.cbu}` : ''}{f.manual ? ' · cargada a mano' : ''}
                  </span>
                </button>
                <span className="flex-shrink-0 text-aux font-semibold text-gray-900">{$(f.importe)}</span>
              </div>
            ))}
            {rep.filas.length > 0 && (
              <p className="text-nota text-gray-600 leading-relaxed">
                ✓ = lo controlaste con el banco. Las que crea la app son el % de la cuenta sobre cada ingreso: si el banco retuvo otro importe, tocá el renglón y corregilo.
              </p>
            )}
          </section>

          {/* lo que falta: ingresos que llevaban retención y no la tienen */}
          {rep.sinRetencion.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-1.5" data-sin-retencion={rep.sinRetencion.length}>
              <p className="text-aux font-semibold text-amber-900">⚠️ Ingresos de {mesLabelKey(mes)} sin su retención en la app</p>
              <p className="text-nota text-amber-900">Entraron a una cuenta que retiene y la app no tiene la retención (por ejemplo, se cargaron antes de marcar la cuenta). Si el banco retuvo, creala:</p>
              {rep.sinRetencion.map(x => (
                <div key={x.mov.id} className="rounded-lg bg-white border border-amber-200 px-2.5 py-2 flex items-center gap-2" data-ingreso-sin-retencion={x.mov.id}>
                  <span className="flex-1 min-w-0">
                    <span className="block text-aux text-gray-800 break-words">{fechaAR(x.mov.fecha_real || x.mov.fecha)} · {nombreParaMostrar(x.mov)}</span>
                    <span className="block text-nota text-gray-500">{x.cuenta.nombre} · entró {$(x.retencion.base)}</span>
                  </span>
                  <button type="button" onClick={() => crearFaltante(x)} disabled={trabajando === `crear:${x.mov.id}`} data-crear-retencion={x.mov.id}
                          className="flex-shrink-0 px-2.5 py-2 rounded-lg bg-amber-600 text-white text-nota font-semibold disabled:opacity-50">
                    Crear {x.retencion.pct}% · {$(x.retencion.monto)}
                  </button>
                </div>
              ))}
            </section>
          )}

          {/* una retención del banco que la app no generó */}
          <section>
            {!verManual ? (
              <button type="button" onClick={() => setVerManual(true)} data-abrir-retencion-manual
                      className="w-full px-3 py-2 rounded-lg border border-dashed border-gray-300 text-aux font-semibold text-gray-700 hover:bg-gray-50">
                ➕ Cargar una retención que hizo el banco
              </button>
            ) : (
              <div className="rounded-xl border border-gray-200 p-3 space-y-2" data-retencion-manual>
                <p className="text-aux font-semibold text-gray-800">➕ Retención según el banco</p>
                <select className="input w-full" value={manual.cuentaId} data-manual-cuenta
                        onChange={(e) => setManual(m => ({ ...m, cuentaId: e.target.value }))}>
                  <option value="">Elegí la cuenta</option>
                  {(rep.cuentas.length ? rep.cuentas : cuentas.filter(c => c.propietario === uid && c.tipo !== 'tarjeta_credito'))
                    .map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" className="input" value={manual.fecha} data-manual-fecha
                         onChange={(e) => setManual(m => ({ ...m, fecha: e.target.value }))} />
                  <input className="input" inputMode="decimal" placeholder="Importe" value={manual.monto} data-manual-monto
                         onChange={(e) => setManual(m => ({ ...m, monto: e.target.value }))} />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setVerManual(false)} className="flex-1 px-3 py-2 rounded-lg border border-gray-200 text-aux font-semibold text-gray-700">Cancelar</button>
                  <button type="button" onClick={guardarManual} disabled={trabajando === 'manual'} data-guardar-retencion-manual
                          className="flex-1 px-3 py-2 rounded-lg bg-brand-600 text-white text-aux font-semibold disabled:opacity-50">Guardar</button>
                </div>
              </div>
            )}
          </section>

          {/* los datos del formulario: titular, agente de cada cuenta, presentación */}
          <section className="space-y-2" data-datos-formulario>
            <h4 className="text-aux font-semibold text-gray-700 uppercase tracking-wide">Datos del formulario</h4>
            <div className="rounded-lg border border-gray-200 p-2.5 space-y-1.5" data-datos-titular>
              <p className="text-aux font-semibold text-gray-800">Titular (como figura en Rentas)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <input className="input" value={denominacion} onChange={(e) => setDenominacion(e.target.value)}
                       placeholder="Apellido y nombre (ej: ASLAN BEATRIZ SOLEDAD)" data-input-denominacion />
                <input className="input" value={cuit} onChange={(e) => setCuit(e.target.value)} inputMode="numeric"
                       placeholder="CUIT / CUIL" data-input-cuit />
              </div>
              {cuit && !cuitValido(cuit) && <p className="text-nota text-amber-800">Ese CUIT no da con el dígito verificador.</p>}
              {fiscalCambio && (
                <button type="button" onClick={guardarFiscal} disabled={trabajando === 'fiscal'} data-guardar-titular
                        className="px-3 py-2 rounded-lg bg-brand-600 text-white text-nota font-semibold disabled:opacity-50">Guardar titular</button>
              )}
            </div>
            {rep.cuentas.map(c => (
              <AgenteDeCuenta key={c.id} cuenta={c} onGuardar={(agente) => editar(c.id, { agenteIIBB: agente })} />
            ))}
            <div className="rounded-lg border border-gray-200 p-2.5 space-y-1.5" data-presentacion>
              <p className="text-aux font-semibold text-gray-800">Presentación de {mesLabelKey(mes)} <span className="font-normal text-gray-500">(lo que te da Rentas; para rectificar)</span></p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                <input className="input" value={p.secuencia} placeholder="Secuencia (Original, Rectificativa 1…)" data-input-secuencia
                       onChange={(e) => setPres({ ...p, secuencia: e.target.value })} />
                <input type="date" className="input" value={p.fecha} data-input-fecha-presentacion
                       onChange={(e) => setPres({ ...p, fecha: e.target.value })} />
                <input className="input" value={p.obligacion} placeholder="N° de obligación" data-input-obligacion
                       onChange={(e) => setPres({ ...p, obligacion: e.target.value })} />
              </div>
              {pres && (
                <button type="button" onClick={guardarPresentacion} disabled={trabajando === 'presentacion'} data-guardar-presentacion
                        className="px-3 py-2 rounded-lg bg-brand-600 text-white text-nota font-semibold disabled:opacity-50">Guardar</button>
              )}
            </div>
          </section>

          <AvisoError error={error} />

          <section className="space-y-2 border-t border-gray-100 pt-3" data-exportar-retenciones>
            <p className="text-nota text-gray-600">Sale sobre el formulario F.611/A de Rentas, con estos datos, para cargarlo en la web de Rentas. La presentación se hace allá.</p>
            {/* v2.983.0: el F.611/A con el MISMO formato del de Rentas */}
            <button type="button" onClick={bajarF611} disabled={trabajando === 'f611'} data-exportar-f611
                    className="w-full px-3 py-2 rounded-lg bg-brand-600 text-white text-aux font-semibold disabled:opacity-50">
              {trabajando === 'f611' ? 'Armando…' : '🧾 F.611/A en PDF (formato Rentas)'}
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
