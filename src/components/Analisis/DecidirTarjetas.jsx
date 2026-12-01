// src/components/Analisis/DecidirTarjetas.jsx
//
// v2.690.0: 🧠 DECIDIR — el cerebro de la suite de Tarjetas.
//
// "Si gasto $500.000 hoy, ¿qué pasa con mis tarjetas, mis cuotas, mi próximo
// vencimiento, mis próximos meses y mi objetivo de bajar deuda?"
//
// El recorrido es SIMULAR → ANALIZAR → DECIDIR → recién ahí REGISTRAR. Nada se
// guarda mientras simulás: la compra vive en memoria y el análisis se rehace
// con cada cambio. Registrarla abre el mismo formulario de siempre, ya cargado.
//
// ⚠️ Todos los datos salen de donde ya salen en el resto de la suite —las
// tarjetas y los movimientos de los contextos, el objetivo del hogar, los
// ingresos del mismo `diagnostico` que usa el "% comprometido" de Panorama—.
// Acá no se carga nada de nuevo y no se calcula nada: eso es `utils/decidir.js`.
import { useMemo, useState } from 'react'
import { useCuentas } from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useHogar } from '../../context/HogarContext'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { formatMonto } from '../../utils/dinero'
import { hoyMes, mesLabel, deudaPorCuotas } from '../../utils/tarjetas'
import { hoyISO } from '../../utils/fechas'
import { diagnostico } from '../../utils/recomendaciones'
import { contribucionSobrante } from '../../utils/flujo'
import { patrimonioNeto } from '../../utils/patrimonio'
import { analizarCompra, compararEscenarios } from '../../utils/decidir'
import ResultadoDecision from './ResultadoDecision'
import EscenariosDecision from './EscenariosDecision' // v2.691.0
import PreguntaCerebro from './PreguntaCerebro'
import { useCajaDelMes } from '../../hooks/useCajaDelMes' // v2.692.0
import { useCentinela } from '../../hooks/useCentinela'   // v2.804.0
import { senalesParaDecidir } from '../../utils/centinela'
import SinRomper from '../UI/SinRomper'
import { compraDeDecidir } from '../../utils/cajaDelMes'
import { cuotasClasificadas, cargaDelMes, indiceDeNormalizacion, compraContraObjetivo } from '../../utils/planSalida' // v2.693.0
import ModalRegistrarMovimiento from '../Cuentas/ModalRegistrarMovimiento'

const MEDIOS = [
  { id: 'tarjeta',       label: '💳 Tarjeta' },
  { id: 'contado',       label: '💵 Contado' },
  { id: 'transferencia', label: '🔁 Transfer.' },
  { id: 'otro',          label: '✏️ Otro' },
]
const PLANES = [1, 3, 6, 9, 12, 18, 24]
const INTERESES = [
  { id: 'sin',         label: 'Sin interés' },
  { id: 'con',         label: 'Con interés' },
  { id: 'desconocido', label: 'No sé' },
]

/** "600.000" / "600000" / "1.234,50" → número. */
const leerMonto = (s) => {
  const t = String(s || '').trim().replace(/\s|\$/g, '')
  if (!t) return 0
  const n = /,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/[.,]/g, '')
  return Number(n) || 0
}

const chip = (on) => `px-3 py-2 rounded-lg text-aux font-semibold border transition-colors ${
  on ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`

export default function DecidirTarjetas() {
  const { cuentas = [] } = useCuentas() || {}
  const { comprobantes = [] } = useDirectorio() || {}
  const { hogar } = useHogar() || {}
  const { oculto } = useOcultarSaldos()
  const fmt = (v) => oculto ? enmascarar(formatMonto(v)) : formatMonto(v)

  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito' && (c.moneda || 'ARS') === 'ARS'), [cuentas])
  const cuentasPlata = useMemo(() => cuentas.filter(c => c.tipo !== 'tarjeta_credito' && (c.moneda || 'ARS') === 'ARS'), [cuentas])
  const mesActual = hoyMes()
  const hoy = hoyISO()

  // ── El formulario ──
  const [montoTxt, setMontoTxt] = useState('')
  const [que, setQue] = useState('')
  const [medio, setMedio] = useState('tarjeta')
  const [tarjetaId, setTarjetaId] = useState(null)
  const [cuotas, setCuotas] = useState(1)
  const [interes, setInteres] = useState('sin')
  const [totalTxt, setTotalTxt] = useState('')
  const [cuentaId, setCuentaId] = useState('')
  const [registrando, setRegistrando] = useState(false)
  const [pagoTxt, setPagoTxt] = useState('')   // v2.691.0: ¿y si primero pago?
  const idTarjeta = tarjetaId || tarjetas[0]?.id || null

  // ── Lo que ya sabe la app (una sola fuente, la misma que el resto) ──
  const ingresoMensual = useMemo(
    () => diagnostico(comprobantes, { contribucion: contribucionSobrante, mesActual }).entra,
    [comprobantes, mesActual])
  const objetivo = Number(hogar?.objetivoTarjetas) || 0
  const enCuentas = useMemo(() => patrimonioNeto(cuentas, 'ARS', {
    deudaDe: (t) => deudaPorCuotas(t, comprobantes).total,
  }).activos, [cuentas, comprobantes])

  const monto = leerMonto(montoTxt)
  const compra = {
    monto, medio, tarjetaId: idTarjeta, cuotas: medio === 'tarjeta' ? cuotas : 1,
    interes: medio === 'tarjeta' && cuotas > 1 ? interes : 'sin',
    totalFinanciado: leerMonto(totalTxt), que, fecha: hoy,
  }
  const base = {
    compra, tarjetas, comprobantes, mesActual, hoy, ingresoMensual, objetivo, enCuentas,
    fmt: formatMonto, mesLabel,
  }
  const listo = monto > 0 && (medio !== 'tarjeta' || idTarjeta)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const analisis = useMemo(() => listo ? analizarCompra(base) : null,
    [listo, monto, medio, idTarjeta, cuotas, interes, totalTxt, que, tarjetas, comprobantes, ingresoMensual, objetivo, enCuentas])
  // v2.692.0: la compra contra la caja del mes (el mismo cálculo que Sobrante)
  const cajaMes = useCajaDelMes()
  const libre = analisis
    ? (cajaMes.sinPlan ? { sinPlan: true } : cajaMes.caja ? { x: compraDeDecidir(cajaMes.caja, analisis, mesActual) } : null)
    : null
  // v2.693.0: el objetivo del 🧠 Plan de salida — normalizar las tarjetas
  const indiceSalida = useMemo(
    () => indiceDeNormalizacion(cargaDelMes(cuotasClasificadas({ tarjetas, comprobantes }), mesActual)),
    [tarjetas, comprobantes, mesActual])
  const objetivoSalida = analisis ? compraContraObjetivo(analisis, indiceSalida, fmt) : null
  // v2.691.0: los escenarios —ahora, esperar, pagar primero, otras cuotas—
  const pagoPrevio = leerMonto(pagoTxt)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const escenarios = useMemo(() => listo && medio === 'tarjeta' ? compararEscenarios(base, { pagoPrevio }) : null,
    [listo, monto, medio, idTarjeta, cuotas, interes, totalTxt, tarjetas, comprobantes, ingresoMensual, objetivo, pagoPrevio])

  // Para registrar: la tarjeta, o la cuenta de la que sale la plata
  const cuentaParaRegistrar = medio === 'tarjeta'
    ? tarjetas.find(t => t.id === idTarjeta)
    : cuentasPlata.find(c => c.id === cuentaId)

  const cargarCompra = (c) => {
    setMontoTxt(String(c.monto || ''))
    setMedio('tarjeta')
    if (c.tarjetaId) setTarjetaId(c.tarjetaId)
    setCuotas(c.cuotas || 1)
    if (c.que) setQue(c.que)
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }
  const limpiar = () => { setMontoTxt(''); setQue(''); setTotalTxt(''); setCuotas(1); setInteres('sin') }

  return (
    <div className="space-y-3">
      {/* v2.804.0: lo que el Centinela ya sabe y pesa en una compra */}
      <SinRomper nombre="señales"><SenalesDelCentinela /></SinRomper>
      {/* ── 🧠 ¿QUÉ ESTÁS PENSANDO COMPRAR? ── */}
      <section className="rounded-2xl border-2 border-brand-200 bg-white p-4 space-y-3">
        <div>
          <h2 className="text-titulo font-bold text-gray-900">🧠 ¿Qué estás pensando comprar?</h2>
          <p className="text-aux text-gray-500">Simulá antes de gastar: nada se guarda hasta que decidas registrarlo.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="block">
            <span className="text-aux font-semibold text-gray-700">Monto</span>
            <input type="text" inputMode="decimal" value={montoTxt} onChange={(e) => setMontoTxt(e.target.value)}
                   placeholder="$ 600.000" aria-label="Monto"
                   className="input text-2xl font-bold tabular-nums mt-1" />
          </label>
          <label className="block">
            <span className="text-aux font-semibold text-gray-700">¿Qué vas a comprar? <span className="font-normal text-gray-500">(opcional)</span></span>
            <input type="text" value={que} onChange={(e) => setQue(e.target.value)}
                   placeholder="Heladera, celular, salida familiar…" aria-label="Qué vas a comprar"
                   className="input text-cuerpo mt-1" />
          </label>
        </div>

        <div>
          <p className="text-aux font-semibold text-gray-700 mb-1">Tipo de pago</p>
          <div className="grid grid-cols-4 gap-1.5">
            {MEDIOS.map(m => (
              <button key={m.id} type="button" onClick={() => setMedio(m.id)} aria-pressed={medio === m.id}
                      className={`${chip(medio === m.id)} px-1 truncate`}>{m.label}</button>
            ))}
          </div>
        </div>

        {medio === 'tarjeta' ? (
          <>
            {tarjetas.length === 0 ? (
              <p className="text-aux text-amber-800 bg-amber-50 rounded-lg px-3 py-2">No tenés tarjetas de crédito en pesos cargadas.</p>
            ) : (
              <div>
                <p className="text-aux font-semibold text-gray-700 mb-1">Tarjeta</p>
                <div className="flex flex-wrap gap-1.5">
                  {tarjetas.map(t => (
                    <button key={t.id} type="button" onClick={() => setTarjetaId(t.id)} aria-pressed={idTarjeta === t.id}
                            className={chip(idTarjeta === t.id)}>💳 {t.nombre}</button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <p className="text-aux font-semibold text-gray-700 mb-1">Cantidad de cuotas</p>
              <div className="flex flex-wrap gap-1.5">
                {PLANES.map(n => (
                  <button key={n} type="button" onClick={() => setCuotas(n)} aria-pressed={cuotas === n}
                          className={chip(cuotas === n)}>{n === 1 ? '1 pago' : n}</button>
                ))}
              </div>
            </div>
            {cuotas > 1 && (
              <div>
                <p className="text-aux font-semibold text-gray-700 mb-1">Interés / costo financiero</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {INTERESES.map(i => (
                    <button key={i.id} type="button" onClick={() => setInteres(i.id)} aria-pressed={interes === i.id}
                            className={chip(interes === i.id)}>{i.label}</button>
                  ))}
                </div>
                {interes === 'con' && (
                  <label className="block mt-2">
                    <span className="text-aux text-gray-700">¿Cuánto pagás en total financiado?</span>
                    <input type="text" inputMode="decimal" value={totalTxt} onChange={(e) => setTotalTxt(e.target.value)}
                           placeholder={monto ? `más de ${formatMonto(monto)}` : '$ 900.000'} aria-label="Total financiado"
                           className="input text-cuerpo tabular-nums mt-1" />
                    <span className="text-nota text-gray-500">Es lo que dice la simulación del comercio o del banco. No lo calculo: no conozco la tasa de esta compra.</span>
                  </label>
                )}
              </div>
            )}
          </>
        ) : (
          <label className="block">
            <span className="text-aux font-semibold text-gray-700">¿De qué cuenta sale? <span className="font-normal text-gray-500">(para registrarla después)</span></span>
            <select value={cuentaId} onChange={(e) => setCuentaId(e.target.value)} aria-label="Cuenta"
                    className="input text-cuerpo mt-1">
              <option value="">Elegí una cuenta…</option>
              {cuentasPlata.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </label>
        )}
      </section>

      {!listo && (
        <p className="text-aux text-gray-500 text-center py-2">Cargá el monto y te muestro qué pasa si hacés la compra.</p>
      )}

      {analisis && (
        <>
          <ResultadoDecision a={analisis} fmt={fmt} mesLabel={mesLabel} libre={libre} objetivoSalida={objetivoSalida} />
          <EscenariosDecision e={escenarios} fmt={fmt} mesLabel={mesLabel}
                              pagoTxt={pagoTxt} onPago={setPagoTxt}
                              onElegirCuotas={(n) => { setCuotas(n); if (n > 1 && interes === 'con') setInteres('desconocido'); window.scrollTo?.({ top: 0, behavior: 'smooth' }) }} />

          {/* ── ¿Querés registrarla? El último paso, y recién acá ── */}
          <section className="card p-3.5 space-y-2">
            <p className="text-cuerpo font-semibold text-gray-900">¿Querés registrar esta compra?</p>
            {!cuentaParaRegistrar && medio !== 'tarjeta' && (
              <p className="text-aux text-amber-800">Elegí arriba de qué cuenta sale para poder registrarla.</p>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={limpiar}
                      className="flex-1 px-3 py-2 rounded-lg text-aux font-semibold border border-gray-200 text-gray-700 hover:bg-gray-50">
                Cancelar
              </button>
              <button type="button" onClick={() => setRegistrando(true)} disabled={!cuentaParaRegistrar}
                      className="flex-1 px-3 py-2 rounded-lg text-aux font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40">
                Registrar gasto
              </button>
            </div>
          </section>
        </>
      )}

      <PreguntaCerebro onCargarCompra={cargarCompra}
                       contexto={{
                         tarjetas, comprobantes, mesActual, hoy, ingresoMensual, objetivo, enCuentas,
                         fmt, mesLabel, cajaMes: cajaMes.caja, indiceSalida,
                         form: { monto, cuotas, tarjetaId: idTarjeta, interes: compra.interes, que },
                       }} />

      {registrando && cuentaParaRegistrar && (
        <ModalRegistrarMovimiento cuenta={cuentaParaRegistrar}
                                  montoInicial={compra.interes === 'con' && compra.totalFinanciado > 0 ? compra.totalFinanciado : monto}
                                  cuotasInicial={compra.cuotas} conceptoInicial={que}
                                  onClose={() => setRegistrando(false)} />
      )}
    </div>
  )
}

// v2.804.0: 🛡️ "Antes de decidir": las alertas del Centinela que cambian una
// compra (sobrante bajo, deuda nueva, topes pasados, cuotas que suben). No es
// otro motor: son las mismas alertas, aunque las hayas dado por vistas — para
// decidir importan igual.
function SenalesDelCentinela() {
  const { todo } = useCentinela()
  const senales = senalesParaDecidir(todo.alertas)
  if (!senales.length) return null
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50 p-3 space-y-1" data-senales-decidir>
      <p className="text-aux font-bold text-amber-900">🛡️ Antes de decidir, tené en cuenta</p>
      {senales.map(a => (
        <p key={a.id} className="text-aux text-amber-900">{a.icono} <strong>{a.titulo}.</strong> {a.texto}</p>
      ))}
    </section>
  )
}
