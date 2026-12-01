// src/components/Analisis/ModalesGasto.jsx
//
// v2.392.0: cargar, editar y pagar — los formularios de la tarjeta.
//
// Salen de TarjetasSuite.jsx, que tenía las pantallas de LEER (cuánto debo, de
// qué está hecho el resumen) mezcladas con las de ESCRIBIR. Son dos modos de
// uso distintos: uno se mira, el otro se completa y se guarda. Acá quedaron
// las de escribir:
//   ➕ ModalGastoTarjeta  · un gasto nuevo en la tarjeta
//   ✏️ ModalEditarGasto   · corregir uno ya cargado
//   💸 ModalPagarResumen  · pagar el resumen (incluye el Pago FLEX de Naranja)
//   🧾 ModalPagosTarjeta  · los pagos que ya registraste
//   🏦 ModalPagarBanco    · pagar varias tarjetas del mismo banco de una

import { useMemo, useState, useEffect } from 'react'
import { clasificarMovimiento } from '../../utils/clasificar' // v2.579.0
import ModalBase from '../UI/ModalBase'
import { useCuentas } from '../../context/CuentasContext'
import SelectCategoria from '../Categorias/SelectCategoria'
import SelectorFinalidad from '../UI/SelectorFinalidad' // v2.472.0
import SelectorRecurrencia from '../UI/SelectorRecurrencia' // v2.546.0
import DeQuienEs, { tercerosConocidos } from '../UI/DeQuienEs' // v2.556.0
import ImpactoDelGasto from '../UI/ImpactoDelGasto' // v2.523.0: 📊 el impacto del gasto en sus topes, en una sola sección
import TopeUnPagoAlCargar from '../UI/TopeUnPagoAlCargar' // v2.933.0: 🎯 topes en 1 pago, al cargar
import SelectorCuenta from '../Cuentas/SelectorCuenta'
import Autocomplete from '../UI/Autocomplete'
import BloqueReintegro from '../UI/BloqueReintegro'
import UsarAdelanto, { partirPagoConAdelanto } from '../UI/UsarAdelanto'
import { guardarComprobante, actualizarComprobante } from '../../services/comprobantesService'
import { formatMonto } from '../../utils/dinero'
import { repartirPago } from '../../utils/pagoBanco'
import { sugerirCategoria } from '../../utils/detectores'
import { esServicioNafta } from '../../utils/nafta'
import { categoriaDelPagoDeResumen } from '../../utils/categoriaAuto' // v2.602.0
import { nombreFlex } from '../../utils/flexNaranja'
import { bolsaUsable } from '../../utils/adelantos'
import { compartirPagoFlexPDF } from '../../utils/pdfFlex'
import { gruposDelHogar, agruparEnFamilias } from '../../utils/gruposTarjeta'
import { costoDelMinimo, financiacionDe } from '../../utils/financiacionTarjeta' // v2.394.0
import { estadoDelResumen, diferenciaDelPago, creditoDeRedondeo, partirPorAnterior } from '../../utils/redondeoPago' // v2.858.0
import { comprasEnZDelResumen, opcionPlanZ, camposPlanZ, esTarjetaNaranja } from '../../utils/planZ' // v2.859.0
import { ESTILOS_PLAN, colorDePlan, creditosDelResumen, cuotasDelGasto, destinoDeLaCompra,
         fmtDia, hoyMes, isoADDMM, mesLabel, nombreEfectivo, pagoMinimoDe,
         resumenDeLaCompra, sumarMeses } from '../../utils/tarjetas'
import { hoyISO } from '../../utils/fechas' // v2.440.0
import { comprobanteDeReintegro } from '../../utils/reintegro' // v2.618.0
import IdentidadDetectada from '../UI/IdentidadDetectada' // v2.898.0
import { asociarIdentidad, conNombreDeLaFicha } from '../../utils/identidad' // v2.898.0
import BloqueDividirCategorias, { BotonDividirCategorias } from '../UI/BloqueDividirCategorias' // v2.898.0
import { validarDivision, partesDivisionIniciales, patasDeDivision } from '../../utils/divisionCategorias' // v2.898.0
import ElegirOcasion from '../UI/ElegirOcasion' // v2.930.0
import EventoDeLaCarga from '../Eventos/EventoDeLaCarga' // v3.9.0
import { llevaOcasion } from '../../utils/ocasionConsumo'


// Analisador: la carga de un gasto con tarjeta, simplificada. Se esconden las preguntas del
// Gestor que acá no se usan: ¿para qué fue? (finalidad), ocasión, evento, ¿cómo se comporta?
// (recurrencia), ¿de quién es?, ¿quién es? (agenda), pago de un servicio y dividir en
// categorías. Lo que no se pregunta no se guarda (esos campos van solo si tienen algo).
const CARGA_SIMPLE = true

export function ModalEditarGasto({ comp, tarjeta, onClose, ctx }) {
  const nInicial = Math.max(Number(comp.cuotas) || 1, 1)
  const [monto,    setMonto   ] = useState(String(comp.monto ?? ''))
  // v2.48.1: total y valor de cuota editables EN ESPEJO — cambiás uno y el otro
  // se recalcula. Así no importa cuál de los dos leyó mal la IA: cargás el que
  // ves en el resumen del banco y listo.
  const [valorCuota, setValorCuota] = useState(
    nInicial > 1 ? String(Math.round(((Number(comp.monto) || 0) / nInicial) * 100) / 100) : ''
  )
  const [cuotas,   setCuotas  ] = useState(nInicial)
  const [planZ,    setPlanZ   ] = useState(comp.plan_z === true) // v2.859.0
  const [fecha,    setFecha   ] = useState(comp.fecha || '')
  const [nombreReal, setNombreReal] = useState(comp.nombre_real || '') // v2.61.0
  const [comercio, setComercio] = useState(comp.receptor || '')        // nombre en comprobante
  const [concepto, setConcepto] = useState(comp.concepto || '')
  const [saving,   setSaving  ] = useState(false)
  const [error,    setError   ] = useState(null)
  // v2.57.0: pestaña Control — tildar que el movimiento coincide con el resumen
  const [tabModal,   setTabModal  ] = useState('datos') // 'datos' | 'control'
  const [controlado, setControlado] = useState(!!comp.controlado)
  // v2.233.0: correrlo al resumen siguiente
  const [pasaAlSiguiente, setPasaAlSiguiente] = useState(!!comp.pasa_al_siguiente)
  // v2.379.0: en qué grupo tuyo entra este gasto
  const [grupoSel, setGrupoSel] = useState(comp.grupo_tarjeta || '')
  // v2.539.0: la lista de grupos arranca plegada (son veinte), y los dos campos
  // de abajo también — salvo que ya tengan algo escrito.
  const [abrirGrupos, setAbrirGrupos] = useState(false)
  const [verDetalles, setVerDetalles] = useState(
    !!(comp.receptor || comp.concepto))
  // v2.385.0: cuántas cuotas de este plan YA pagaste. Lo normal es que salga de
  // las fechas —una cuota que venció hace tres meses está paga—, pero cuando el
  // plan viene de un resumen importado la fecha es deducida y puede quedar
  // corrida. Con esto lo corregís a mano y la deuda deja de contarlas.
  const [pagas, setPagas] = useState(Math.max(Number(comp.cuotas_pagas) || 0, 0))
  // v2.534.0: las cuotas que el banco NO cobró en su mes. Ver el porqué del
  // corrimiento al final del plan en `cuotasDelGasto`.
  const [salteadas, setSalteadas] = useState(
    () => (Array.isArray(comp.cuotas_salteadas) ? comp.cuotas_salteadas : []).map(Number))
  const toggleSalteada = (k) => setSalteadas(prev =>
    prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k].sort((a, b) => a - b))
  // v2.856.0: en qué mes te la cobraron al final (y si corrió las que siguen)
  const [reubicadas, setReubicadas] = useState(
    () => (comp.cuotas_reubicadas && typeof comp.cuotas_reubicadas === 'object') ? comp.cuotas_reubicadas : {})
  const reubicar = (k, cambio) => setReubicadas(prev => {
    const out = { ...prev }
    if (cambio === null) delete out[k]
    else out[k] = { siguientes: false, ...prev[k], ...cambio }
    return out
  })
  const gruposHogar = gruposDelHogar(ctx?.hogar)
  const cierreEs = Number(tarjeta.diaCierre) || 0
  // En qué resumen cae la 1ª cuota con lo que está tildado ahora
  const venceLabel = (() => {
    const q = cuotasDelGasto({ ...comp, fecha, cuotas, pasa_al_siguiente: pasaAlSiguiente, controlado }, tarjeta)
    if (q.length === 0) return ''
    return `${cuotas === 1 ? 'Cae' : '1ª cuota'} en el resumen de ${mesLabel(q[0].mesVence)}`
  })()

  const round2 = (x) => Math.round(x * 100) / 100
  const cambiarTotal = (v) => {
    setMonto(v)
    if (cuotas > 1 && Number(v)) setValorCuota(String(round2(Number(v) / cuotas)))
  }
  const cambiarValorCuota = (v) => {
    setValorCuota(v)
    if (Number(v)) setMonto(String(round2(Number(v) * cuotas)))
  }
  const cambiarCuotas = (n) => {
    setCuotas(n)
    // Al cambiar el plan, mantener el VALOR DE CUOTA (que es lo que dice el
    // resumen del banco) y recalcular el total
    if (n > 1 && Number(valorCuota)) setMonto(String(round2(Number(valorCuota) * n)))
    else if (n === 1) setValorCuota('')
  }

  const guardar = async () => {
    setError(null)
    if (!Number(monto)) { setError('Ingresá el monto total'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { setError('Ingresá una fecha válida'); return }
    setSaving(true)
    try {
      await actualizarComprobante(comp.id, {
        monto:      Number(monto),
        cuotas:     Number(cuotas),
        fecha,
        nombre_real: nombreReal.trim(), // v2.61.0: nombre principal editable
        receptor:   comercio.trim(),    // nombre en comprobante
        concepto:   concepto.trim(),
        controlado, // v2.57.0
        pasa_al_siguiente: pasaAlSiguiente, // v2.233.0
        // v2.716.0: correrlo para adelante saca la marca de "al anterior"
        ...(pasaAlSiguiente ? { vuelve_al_anterior: false } : {}),
        grupo_tarjeta: grupoSel || null,    // v2.379.0
        cuotas_pagas: Math.min(Math.max(pagas, 0), Number(cuotas) || 1), // v2.385.0
        plan_z: planZ,   // v2.859.0
        // v2.534.0: solo las que siguen existiendo en el plan (si achicaste las
        // cuotas, una salteada del 6 no tiene sentido con un plan de 3)
        cuotas_salteadas: salteadas.filter(k => k >= 1 && k <= (Number(cuotas) || 1)),
        // v2.856.0: solo de las que siguen marcadas como no cobradas
        cuotas_reubicadas: Object.fromEntries(Object.entries(reubicadas)
          .filter(([k, r]) => salteadas.includes(Number(k)) && Number(k) <= (Number(cuotas) || 1) && r?.mes)
          .map(([k, r]) => [k, { mes: r.mes, siguientes: !!r.siguientes }])),
      })
      try {
        if (ctx.dir?.recargar) await ctx.dir.recargar()
        await ctx.aplicarComprobante(); await ctx.recargar()
      } catch (e) { console.warn(e) }
      onClose()
    } catch (e) { console.error(e); setError('Error al guardar los cambios') }
    finally { setSaving(false) }
  }

  return (
    <ModalBase titulo={`⚙️ Editar gasto de ${tarjeta.nombre}`} onClose={onClose}
               color="from-slate-700 to-slate-900"
               sub="✏️ Datos es el gasto; ☑️ Control es cruzarlo contra el resumen">
      {/* v2.57.0: pestañas Datos / Control */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-lg">
        <button type="button" onClick={() => setTabModal('datos')}
                className={`flex-1 py-2 rounded-md text-aux font-medium transition-all ${
                  tabModal === 'datos' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>✏️ Datos</button>
        <button type="button" onClick={() => setTabModal('control')}
                className={`flex-1 py-2 rounded-md text-aux font-medium transition-all ${
                  tabModal === 'control' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>{controlado ? '✅' : '☑️'} Control{controlado ? ' ✓' : ''}{pasaAlSiguiente ? ' ⏭️' : ''}{salteadas.length > 0 ? ' 🚫' : ''}</button>
      </div>

      {tabModal === 'datos' && (<>
      {/* v2.379.0: el grupo es TUYO — el plan de cuotas lo decide el banco y
          dice cómo lo pagás; esto dice qué es. Los dos conviven.
          v2.539.0: PLEGADO. Con veinte grupos, la lista entera ocupaba media
          pantalla arriba de los campos que uno viene a tocar. Se muestra el que
          tiene puesto y se abre solo si lo vas a cambiar; adentro van agrupados
          por familia, como en el detalle. */}
      {gruposHogar.length > 0 && (() => {
        const puesto = gruposHogar.find(g => g.id === grupoSel) || null
        const est = puesto ? (ESTILOS_PLAN[puesto.color] || ESTILOS_PLAN.slate) : null
        return (
          <div>
            <label className="label">🏷️ Mi grupo</label>
            <button type="button" onClick={() => setAbrirGrupos(v => !v)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg
                               bg-gray-50 border border-gray-200 hover:bg-gray-100 transition-colors">
              <span className={`text-aux font-medium truncate ${
                puesto ? `px-2 py-0.5 rounded-full ${est.chip}` : 'text-gray-500'}`}>
                {puesto ? `${puesto.icono} ${puesto.nombre}` : '➖ Sin grupo'}
              </span>
              <span className="text-aux text-brand-600 font-semibold flex-shrink-0">
                {abrirGrupos ? 'Listo' : 'Cambiar'}
              </span>
            </button>
            {abrirGrupos && (
              <div className="mt-1.5 p-2 rounded-lg bg-gray-50 border border-gray-200 space-y-2 animate-slide-up">
                <button type="button" onClick={() => { setGrupoSel(''); setAbrirGrupos(false) }}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !grupoSel ? 'bg-slate-700 text-white' : 'bg-white text-gray-600 border border-gray-200'
                        }`}>➖ Sin grupo</button>
                {agruparEnFamilias(gruposHogar.map(g => ({ ...g, clave: g.id }))).map(fam => (
                  <div key={fam.clave} className="space-y-1">
                    {!fam.sola && (
                      <p className="text-nota text-gray-500 uppercase">🗂️ {fam.familia}</p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {fam.grupos.map(g => {
                        const e2 = ESTILOS_PLAN[g.color] || ESTILOS_PLAN.slate
                        return (
                          <button key={g.id} type="button"
                                  onClick={() => { setGrupoSel(g.id); setAbrirGrupos(false) }}
                                  className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                                    grupoSel === g.id
                                      ? e2.chip + ' ring-2 ring-offset-1 ring-gray-400'
                                      : 'bg-white text-gray-600 border border-gray-200'
                                  }`}>{g.icono} {fam.sola ? g.nombre : g.corto}</button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })()}

      <div>
        <label className="label">Cuotas</label>
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 3, 6, 9, 12, 18].map(n => (
            <button key={n} type="button" onClick={() => cambiarCuotas(n)}
                    className={`py-2 rounded-lg text-aux font-semibold transition-colors ${
                      cuotas === n ? 'bg-slate-700 text-white' : 'bg-gray-100 text-gray-600'
                    }`}>{n === 1 ? '1' : `${n}×`}</button>
          ))}
        </div>
        {![1, 3, 6, 9, 12, 18].includes(cuotas) && (
          <p className="text-aux text-gray-500 mt-1">Plan actual: {cuotas} cuotas</p>
        )}
        {/* v2.859.0: 🍊 marcarla en Plan Z (Naranja): se decide al pagar el resumen */}
        {esTarjetaNaranja(tarjeta) && (cuotas === 1 || planZ) && (
          <label className="flex items-center gap-2 mt-1.5 py-2 text-aux text-orange-800">
            <input type="checkbox" checked={planZ} onChange={(e) => setPlanZ(e.target.checked)} data-editar-plan-z />
            🍊 Compra en Plan Z {comp.plan_z_en ? `(ya pasada a ${comp.plan_z_en} cuotas)` : '(se decide al pagar el resumen)'}
          </label>
        )}
        <input type="number" min="1" max="60" className="input mt-1.5 text-cuerpo" value={cuotas}
               onChange={(e) => cambiarCuotas(Math.max(Number(e.target.value) || 1, 1))}
               placeholder="Otra cantidad de cuotas..." />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {cuotas > 1 && (
          <div>
            <label className="label">💵 Valor de CADA cuota</label>
            <input type="number" step="0.01" className="input font-semibold border-emerald-300" value={valorCuota}
                   onChange={(e) => cambiarValorCuota(e.target.value)} inputMode="decimal"
                   placeholder="Lo que dice el resumen" />
            <p className="text-aux text-emerald-600 mt-1">👈 Este es el número que ves en el resumen del banco</p>
          </div>
        )}
        <div className={cuotas > 1 ? '' : 'col-span-2'}>
          <label className="label">Monto TOTAL de la compra</label>
          <input type="number" step="0.01" className="input font-semibold" value={monto}
                 onChange={(e) => cambiarTotal(e.target.value)} inputMode="decimal" />
          {cuotas > 1 && (
            <p className="text-aux text-gray-500 mt-1">= cuota × {cuotas} (se calculan entre sí)</p>
          )}
        </div>
      </div>

      <div>
        <label className="label">Fecha de compra</label>
        <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        <p className="text-aux text-gray-500 mt-1">La 1ª cuota vence al mes siguiente</p>
      </div>

      <div>
        <label className="label">Nombre (cómo lo querés ver)</label>
        <input type="text" className="input font-medium" value={nombreReal} onChange={(e) => setNombreReal(e.target.value)}
               placeholder={comercio || 'Ej: Súper del barrio'} />
        <p className="text-aux text-gray-500 mt-1">Es el nombre que se muestra en el resumen. Si lo dejás vacío, se usa el del comprobante.</p>
      </div>

      {/* v2.539.0: los dos de abajo casi nunca se tocan —el del comprobante lo
          escribió el banco y la descripción es opcional—, así que van plegados.
          Si YA tienen algo, se abren solos: esconder un dato cargado sería
          peor que el renglón de más. */}
      {!verDetalles ? (
        <button type="button" onClick={() => setVerDetalles(true)}
                className="text-aux text-brand-600 font-semibold text-left py-2">
          ＋ Nombre en el comprobante y descripción
        </button>
      ) : (<>
        <div>
          <label className="label">Nombre en comprobante</label>
          <input type="text" className="input text-gray-500" value={comercio} onChange={(e) => setComercio(e.target.value)}
                 placeholder="Como vino en el resumen" />
        </div>

        <div>
          <label className="label">Descripción (opcional)</label>
          <input type="text" className="input" value={concepto} onChange={(e) => setConcepto(e.target.value)}
                 placeholder="¿Qué es este gasto?" />
        </div>
      </>)}
      </>)}

      {tabModal === 'control' && (
        <div className="space-y-3">
          <label className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-colors ${
            controlado ? 'bg-emerald-50 border-emerald-300' : 'bg-gray-50 border-gray-200'
          }`}>
            <input type="checkbox" checked={controlado} onChange={(e) => setControlado(e.target.checked)}
                   className="w-5 h-5 mt-0.5 accent-emerald-600 flex-shrink-0" />
            <div>
              <p className="text-cuerpo font-semibold text-gray-800">
                {controlado ? '✅ Movimiento controlado' : 'Marcar como controlado'}
              </p>
              <p className="text-aux text-gray-500 mt-0.5">
                Tildá esto cuando confirmaste que este movimiento coincide con lo que figura en el resumen del banco.
                Sirve para ir cruzando lo que cargaste contra lo que trajo el resumen.
              </p>
            </div>
          </label>

          {/* v2.233.0: correr el gasto al resumen siguiente */}
          <label className={`flex items-start gap-3 p-3.5 rounded-xl border-2 cursor-pointer transition-colors ${
            pasaAlSiguiente ? 'bg-blue-50 border-blue-300' : 'bg-gray-50 border-gray-200'
          }`}>
            <input type="checkbox" checked={pasaAlSiguiente} onChange={(e) => setPasaAlSiguiente(e.target.checked)}
                   className="w-5 h-5 mt-0.5 accent-blue-600 flex-shrink-0" />
            <div>
              <p className="text-cuerpo font-semibold text-gray-800">
                {pasaAlSiguiente ? '⏭️ Corrido al resumen siguiente' : 'No entró en ese resumen'}
              </p>
              <p className="text-aux text-gray-500 mt-0.5">
                Para las compras hechas justo el día del cierre, que el banco a veces manda al
                resumen siguiente. Corre este gasto (y todas sus cuotas) un mes para adelante, y la
                plata se descuenta de un resumen y se suma al otro.
              </p>
              {cierreEs > 0 && (
                <p className={`text-aux mt-1 font-medium ${pasaAlSiguiente ? 'text-blue-700' : 'text-gray-500'}`}>
                  {venceLabel}
                </p>
              )}
            </div>
          </label>

          {/* v2.385.0: cuántas cuotas ya pagaste de este plan */}
          {cuotas > 1 && (
            <div>
              <label className="label">✅ Cuotas ya pagadas</label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPagas(p => Math.max(p - 1, 0))}
                        className="px-3 py-2 rounded-lg bg-gray-100 text-cuerpo font-bold text-gray-700">−</button>
                <span className="text-titulo font-bold text-gray-900 w-16 text-center">
                  {pagas} <span className="text-aux font-normal text-gray-500">de {cuotas}</span>
                </span>
                <button type="button" onClick={() => setPagas(p => Math.min(p + 1, cuotas))}
                        className="px-3 py-2 rounded-lg bg-gray-100 text-cuerpo font-bold text-gray-700">+</button>
                <span className="text-aux text-gray-500 ml-1">
                  Quedan <strong className="text-gray-700">{Math.max(cuotas - pagas, 0)}</strong>
                  {Number(valorCuota) > 0 && <> · {formatMonto(Math.max(cuotas - pagas, 0) * Number(valorCuota), tarjeta.moneda)}</>}
                </span>
              </div>
              <p className="text-aux text-gray-500 mt-1 leading-relaxed">
                Normalmente sale solo de las fechas: una cuota que venció hace meses está paga. Tocalo
                cuando el plan vino de un resumen importado y la fecha quedó corrida — las cuotas que
                marques como pagadas dejan de contar en la deuda y en los resúmenes que vienen.
              </p>
            </div>
          )}

          {/* ─── v2.534.0: LA CUOTA QUE NO TE COBRARON ───
              Vas a puntear el resumen, la 1 estaba, y la 2 no aparece por ningún
              lado. No es un error de carga —el plan es de 6—: ese mes no la
              cobraron. Sin poder decirlo, el total de la app no cierra contra el
              papel y no hay forma de saber cuál de los dos está mal. */}
          {(() => {
            const datosPlan = { ...comp, fecha, cuotas, cuotas_pagas: pagas, cuotas_salteadas: salteadas,
              cuotas_reubicadas: reubicadas, pasa_al_siguiente: pasaAlSiguiente }
            const plan = cuotasDelGasto(datosPlan, tarjeta)
            if (!plan.length) return null
            const corto = (m) => mesLabel(m).replace(/ de \d{4}$/, '')
            const codigo = (k) => (cuotas === 1 ? '1 pago' : `${k}/${cuotas}`)
            return (
              <div data-cuotas-no-cobradas>
                <label className="label">🚫 ¿Alguna cuota no te la cobraron?</label>
                {/* v2.856.0: cada botón dice el mes en que TOCABA la cuota (antes
                    decía adónde se había ido —"febrero"— y parecía un error) */}
                <div className="flex flex-wrap gap-1.5">
                  {plan.map(q => (
                    <button key={q.k} type="button" onClick={() => toggleSalteada(q.k)} data-cuota-salteada={q.k}
                            aria-pressed={q.salteada}
                            title={q.salteada
                              ? `La cuota ${q.k} no se cobró en ${mesLabel(q.mesOriginal)}`
                              : `Marcar que la cuota ${q.k} no te la cobraron en ${mesLabel(q.mesOriginal)}`}
                            className={`px-2.5 py-2 rounded-lg text-aux font-semibold border transition-colors ${
                              q.salteada
                                ? 'bg-amber-500 border-amber-500 text-white'
                                : 'bg-gray-100 border-transparent text-gray-600 hover:bg-gray-200'
                            }`}>
                      {q.salteada ? '🚫 ' : ''}{codigo(q.k)}
                      <span className={`block text-nota font-normal ${q.salteada ? 'text-white/80' : 'text-gray-500'}`}>
                        {corto(q.mesOriginal)}
                      </span>
                    </button>
                  ))}
                </div>
                {plan.filter(q => q.salteada).map(q => {
                  const r = reubicadas[q.k]
                  // Lo que pasaría con la que sigue, en cada caso: así la pregunta
                  // se contesta mirando el resumen del banco, no la regla
                  const sigue = (siguientes) => cuotasDelGasto({ ...datosPlan,
                    cuotas_reubicadas: { ...reubicadas, [q.k]: { mes: r?.mes, siguientes } } }, tarjeta)
                    .find(x => x.k === q.k + 1 && !x.salteada)
                  const alFinal = cuotasDelGasto({ ...datosPlan,
                    cuotas_reubicadas: { ...reubicadas, [q.k]: undefined } }, tarjeta).find(x => x.k === q.k)
                  const opciones = Array.from({ length: 6 }, (_, i) => sumarMeses(q.mesOriginal, i + 1))
                  return (
                    <div key={q.k} className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2"
                         data-cuando-cobraron={q.k}>
                      <p className="text-aux text-amber-900">
                        <strong>{codigo(q.k)}</strong> no te la cobraron en <strong>{corto(q.mesOriginal)}</strong>.
                        ¿Cuándo te la cobraron?
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => reubicar(q.k, null)} aria-pressed={!r?.mes}
                                data-cobrada-en="final"
                                className={`px-2.5 py-2 rounded-lg text-aux font-semibold border ${!r?.mes
                                  ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-amber-200 text-gray-700'}`}>
                          Todavía no
                          <span className={`block text-nota font-normal ${!r?.mes ? 'text-white/80' : 'text-gray-500'}`}>
                            al final: {alFinal ? corto(alFinal.mesVence) : '—'}
                          </span>
                        </button>
                        {opciones.map(m => (
                          <button key={m} type="button" onClick={() => reubicar(q.k, { mes: m })}
                                  aria-pressed={r?.mes === m} data-cobrada-en={m}
                                  className={`px-2.5 py-2 rounded-lg text-aux font-semibold border ${r?.mes === m
                                    ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-amber-200 text-gray-700'}`}>
                            {corto(m)}
                            <span className={`block text-nota font-normal ${r?.mes === m ? 'text-white/80' : 'text-gray-500'}`}>
                              {m.slice(0, 4)}
                            </span>
                          </button>
                        ))}
                      </div>
                      {r?.mes && q.k < cuotas && (() => {
                        const quieta = sigue(false), corrida = sigue(true)
                        return (
                          <div className="space-y-1.5" data-siguientes>
                            <p className="text-aux text-amber-900">
                              ¿Y la {codigo(q.k + 1)}? Fijate en el resumen de {corto(r.mes)}:
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              <button type="button" onClick={() => reubicar(q.k, { siguientes: false })}
                                      aria-pressed={!r.siguientes} data-siguientes-quietas
                                      className={`px-3 py-2 rounded-lg text-aux text-left border ${!r.siguientes
                                        ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-amber-200 text-gray-700'}`}>
                                <strong>Vinieron las dos juntas</strong>
                                <span className="block text-nota">
                                  {quieta ? `${codigo(q.k + 1)} sigue en ${corto(quieta.mesVence)}` : 'las que siguen no se mueven'}
                                </span>
                              </button>
                              <button type="button" onClick={() => reubicar(q.k, { siguientes: true })}
                                      aria-pressed={!!r.siguientes} data-siguientes-corridas
                                      className={`px-3 py-2 rounded-lg text-aux text-left border ${r.siguientes
                                        ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-amber-200 text-gray-700'}`}>
                                <strong>Se corrió todo el plan</strong>
                                <span className="block text-nota">
                                  {corrida ? `${codigo(q.k + 1)} pasa a ${corto(corrida.mesVence)}, y así las demás` : 'las que siguen se corren'}
                                </span>
                              </button>
                            </div>
                          </div>
                        )
                      })()}
                    </div>
                  )
                })}
                <p className="text-aux text-gray-500 mt-1 leading-relaxed">
                  {salteadas.length > 0
                    ? '⚠️ La cuota NO se pierde: cuenta en el mes en que te la cobraron (aunque ese resumen ya esté '
                      + 'cerrado) o, si todavía no te la cobraron, al final del plan. La deuda no baja.'
                    : 'Si una cuota no figura en el resumen del banco, marcala acá: deja de contar en ese '
                      + 'mes y elegís cuándo te la cobraron.'}
                </p>
              </div>
            )
          })()}

          {/* Datos del movimiento para cruzar contra el resumen */}
          <div className="p-3 bg-gray-50 rounded-lg text-aux text-gray-500 space-y-1">
            <div className="flex justify-between gap-3"><span>Comercio</span><strong className="text-gray-700 truncate">{comercio || '—'}</strong></div>
            <div className="flex justify-between"><span>Fecha</span><strong className="text-gray-700">{isoADDMM(fecha)}</strong></div>
            <div className="flex justify-between"><span>Plan</span><strong className="text-gray-700">{cuotas === 1 ? '1 pago' : `${cuotas} cuotas`}</strong></div>
            {cuotas > 1 && Number(valorCuota) > 0 && (
              <div className="flex justify-between"><span>Valor de cuota</span><strong className="text-gray-700">{formatMonto(Number(valorCuota), tarjeta.moneda)}</strong></div>
            )}
            <div className="flex justify-between"><span>Monto total</span><strong className="text-gray-700">{formatMonto(Number(monto) || 0, tarjeta.moneda)}</strong></div>
          </div>
          <p className="text-aux text-gray-500">Se guarda al tocar "Guardar cambios".</p>
        </div>
      )}

      {error && <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
        <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center">
          {saving ? 'Guardando...' : '💾 Guardar cambios'}
        </button>
      </div>
    </ModalBase>
  )
}

// ═══ Modal: registrar gasto con tarjeta ═══
// v2.45.0: acepta `inicial` con datos extraídos por IA de un comprobante subido
export function ModalGastoTarjeta({ tarjeta, comercios, categorias, onClose, ctx, inicial }) {
  const [monto,     setMonto    ] = useState(inicial?.monto ? String(inicial.monto) : '')
  const [cuotas,    setCuotas   ] = useState(inicial?.cuotas || 1)
  // v3.20.0: 💵 la compra en dólares va a los DÓLARES de la tarjeta (en 1 pago):
  // no entra en el resumen en pesos hasta que el banco la convierta.
  const monedaTarjeta = tarjeta.moneda || 'ARS'
  const [monedaCompra, setMonedaCompra] = useState(inicial?.moneda === 'USD' && monedaTarjeta !== 'USD' ? 'USD' : monedaTarjeta)
  const enDolares = monedaCompra === 'USD' && monedaTarjeta !== 'USD'
  // v2.859.0: 🍊 compra en Plan Z: entra entera y se decide al pagar el resumen
  const [planZ,     setPlanZ    ] = useState(inicial?.plan_z === true)
  const [comercio,  setComercio ] = useState(inicial?.comercio || '')
  const [categoria, setCategoria] = useState('otro')
  const [fecha,     setFecha    ] = useState(() => {
    if (inicial?.fecha) return inicial.fecha
    const h = new Date()
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`
  })
  const [concepto,  setConcepto ] = useState(inicial?.concepto || '')
  const [finalidad, setFinalidad] = useState(inicial?.finalidad || '')   // v2.472.0
  const [ocasion, setOcasion] = useState(inicial?.ocasion || null)        // v2.930.0
  const [recurrencia, setRecurrencia] = useState(inicial?.recurrencia || '')   // v2.546.0
  // v2.556.0: compras que hacés para otro. Acá es donde más falta: es la
  // pantalla con la que se carga la compra de la tarjeta.
  const [deTercero, setDeTercero] = useState(inicial?.de_tercero === true)
  const [tercero,   setTercero  ] = useState(inicial?.tercero || '')
  // v2.210.0: la hora se elige, como en los demás modales de pago. Antes se
  // guardaba la del momento de la carga y el gasto quedaba último en su día.
  const [hora,      setHora     ] = useState(new Date().toTimeString().slice(0, 5))
  // v2.107.0: reintegro por promoción del banco (igual que en la carga manual)
  const [reintegro,       setReintegro      ] = useState(false)
  const [reintegroMonto,  setReintegroMonto ] = useState('')
  const [reintegroCuenta, setReintegroCuenta] = useState(null)
  // v2.268.0: 'cuenta' (te entra la plata) | 'resumen' (te lo descuentan de la tarjeta)
  const [reintegroDestino, setReintegroDestino] = useState('cuenta')
  // v2.272.0: la regla de la promo — "25% con tope de $30.000"
  const [reintegroModo, setReintegroModo] = useState('pct')
  const [reintegroPct,  setReintegroPct ] = useState('')
  const [reintegroTope, setReintegroTope] = useState('')
  // v2.211.0: a qué servicio del hogar se imputa este gasto (si es de alguno)
  const [servicioId, setServicioId] = useState(inicial?.servicio_id || null)
  const [saving,    setSaving   ] = useState(false)
  const [error,     setError    ] = useState(null)
  // v2.898.0: 🪪 "¿quién es?" (control: se guarda la relación) y ✂️ "fue para
  // dos cosas", igual que en Cargar → Manual y desde la cuenta.
  const [identidad, setIdentidad] = useState(null)
  const [porCategorias, setPorCategorias] = useState(false)
  const [partesCat, setPartesCat] = useState(() => partesDivisionIniciales())

  const serviciosActivos = (ctx.servicios || []).filter(s => s.activo !== false)
  const servicioElegido = serviciosActivos.find(s => s.id === servicioId) || null

  // Al elegir el servicio se completa lo que esté vacío, como en la carga manual
  const elegirServicio = (id) => {
    setServicioId(id)
    const s = serviciosActivos.find(x => x.id === id)
    if (!s) return
    if (!comercio.trim()) setComercio(s.nombre)
    if (categoria === 'otro' && s.categoria) setCategoria(s.categoria)
  }

  // v2.211.0: la categoría que sale del comercio — por la agenda o por lo que
  // ya categorizaste otras veces en ese mismo comercio
  const categoriaSugerida = useMemo(
    () => sugerirCategoria(comercio, comercios, ctx.dir?.comprobantes || [],
      { mov: { tipo: 'pago_tarjeta', receptor: comercio, concepto } }),   // v2.833.0
    [comercio, comercios, ctx.dir?.comprobantes, concepto])
  useEffect(() => {
    if (categoriaSugerida) setCategoria(c => c === 'otro' ? categoriaSugerida : c)
  }, [categoriaSugerida])

  // v2.268.0: el reintegro acreditado en el resumen cae en el MISMO resumen que
  // la compra — es la primera vez que el banco te pasa la factura de esto.
  const enResumen = reintegroDestino === 'resumen'
  const mesDelReintegro = resumenDeLaCompra(fecha, tarjeta)

  const montoCuota = cuotas > 0 ? (Number(monto) || 0) / cuotas : 0
  // v2.210.0: en qué resumen cae cada cuota, con el DÍA DE CIERRE de esta
  // tarjeta. Antes el modal decía siempre "el mes que viene": si comprabas
  // pasado el cierre eso era falso, y no coincidía con lo que después mostraba
  // el resumen (que sí usa cuotasDelGasto con el cierre).
  const planCuotas = fecha && Number(cuotas) > 0
    ? cuotasDelGasto({ fecha, monto, cuotas: enDolares ? 1 : cuotas, moneda: monedaCompra }, tarjeta, { moneda: monedaCompra })
    : []
  // v2.524.0: a qué resumen va a parar, y si ese resumen ya lo diste por
  // cerrado. Es la pregunta de quien está cargando algo que se le olvidó.
  const destino = fecha ? destinoDeLaCompra(fecha, tarjeta, cuotas) : null
  const esNaranja = /naranja/i.test(`${tarjeta.nombre || ''} ${tarjeta.banco || ''}`)

  // ✂️ No con el pago de un servicio: ese entra entero en su historial
  const divisionActiva = porCategorias && !servicioId
  const activarPorCategorias = (v) => {
    setPorCategorias(v)
    if (v) setPartesCat(partesDivisionIniciales({ categoria, finalidad, concepto }))
  }
  const movParaPiezas = { tipo: 'pago_tarjeta', receptor: comercio, categoria, concepto,
                          cuenta_origen_id: tarjeta.id, _identidad: identidad }
  const cambiarDesdeIdentidad = (c) => {
    if ('_identidad' in c) setIdentidad(c._identidad || null)
    if (c.categoria) setCategoria(c.categoria)   // la de la ficha, solo como valor por defecto
  }

  const guardar = async () => {
    setError(null)
    if (!Number(monto)) { setError('Ingresá el monto'); return }
    if (divisionActiva) {
      const v = validarDivision(Number(monto), partesCat)
      if (!v.ok) {
        setError(v.error || (v.resto > 0
          ? `Falta repartir ${formatMonto(v.resto, tarjeta.moneda)} entre las partes.`
          : `Las partes se pasan por ${formatMonto(Math.abs(v.resto), tarjeta.moneda)}.`))
        return
      }
    }
    if (reintegro) {
      if (!(Number(reintegroMonto) > 0)) { setError('Ingresá el monto del reintegro (o marcá "No" si no hubo).'); return }
      if (reintegroDestino === 'cuenta' && !reintegroCuenta) { setError('Elegí a qué cuenta va el reintegro.'); return }
    }
    setSaving(true)
    try {
      const horaFinal = hora || new Date().toTimeString().slice(0, 5)
      const base = {
        tipo:             'pago_tarjeta',
        monto:            Number(monto),
        moneda:           monedaCompra,   // v3.20.0: 💵 la de la tarjeta, o USD
        fecha,
        hora:             horaFinal,
        emisor:           tarjeta.nombre,
        receptor:         comercio || '',
        categoria,
        cuotas:           enDolares ? 1 : Number(cuotas),
        cuenta_origen_id: tarjeta.id,
        banco_origen:     tarjeta.banco || '',
        ...(planZ && Number(cuotas) === 1 ? { plan_z: true } : {}),   // v2.859.0
        // v2.211.0: si es el pago de un servicio, entra en su historial
        ...(servicioId ? { servicio_id: servicioId } : {}),
        ...(finalidad ? { finalidad } : {}),   // v2.472.0
        ...(recurrencia ? { recurrencia } : {}),   // v2.546.0
        // v2.930.0: 🍽️ solo si la categoría la lleva
        ...(llevaOcasion({ categoria, ocasion }, categorias) ? { ocasion } : {}),
        // v2.556.0: sigue en el resumen de la tarjeta; sale del gasto del hogar
        ...(deTercero ? { de_tercero: true, tercero: tercero.trim() } : {}),
        concepto,
      }
      // v2.898.0: 🪪 la relación con la identidad y, si se eligió, el nombre de la ficha
      const datos = conNombreDeLaFicha({
        ...base,
        ...(identidad?.accion === 'asociar' ? asociarIdentidad(base, identidad) : {}),
      }, ctx.dir?.indice, identidad)
      // ✂️ dividido: N compras de la MISMA tarjeta y el mismo plan, atadas por
      // `division_id` (en el resumen se ven como una: `cuotasComoElBanco`)
      const patas = divisionActiva ? patasDeDivision(datos, partesCat) : [datos]
      let compId = null
      for (const pata of patas) {
        const id = await guardarComprobante(pata, ctx.hogar.id, ctx.user)
        if (!compId) compId = id
      }
      try { await ctx.dir?.onComprobanteGuardado?.(patas[0], { identidad }) }
      catch (e) { console.warn('Guardado OK, la agenda no aprendió:', e) }

      // v2.107.0: el reintegro es plata que VUELVE a tu cuenta. Se registra como
      // transferencia recibida de clase "reintegro": suma al saldo y al resultado
      // del mes, pero separada de tu ingreso genuino. Mismo criterio que FormManual.
      if (reintegro && Number(reintegroMonto) > 0 && (reintegroCuenta || enResumen)) {
        // ⚠️ v2.618.0: una sola forma para el movimiento del reintegro.
        await guardarComprobante(comprobanteDeReintegro({
          monto:    Number(reintegroMonto),
          moneda:   tarjeta.moneda || 'ARS',
          fecha,
          hora:     horaFinal,
          origen:   tarjeta.nombre,
          receptor: comercio || '',
          cuentaDestinoId: enResumen ? tarjeta.id : reintegroCuenta,
          enResumen,
          resumenMes:   mesDelReintegro,
          resumenLabel: mesLabel(mesDelReintegro),
          ...(reintegroModo !== 'manual'
            ? { pct: Number(reintegroPct), tope: Number(reintegroTope) } : {}),
          origenId: compId,
        }), ctx.hogar.id, ctx.user)
      }
      try {
        if (ctx.dir?.recargar) await ctx.dir.recargar()
        await ctx.aplicarComprobante(); await ctx.recargar()
      } catch (e) { console.warn(e) }
      onClose()
    } catch (e) { console.error(e); setError('Error al guardar') }
    finally { setSaving(false) }
  }


  // ─── v2.579.0: LA CLASIFICACIÓN, POR UN SOLO LUGAR ───
  // La misma cadena que la carga manual, el editor y la carga por foto.
  const clasificacion = useMemo(() => clasificarMovimiento(
    { tipo: 'pago_tarjeta', receptor: comercio, concepto, categoria, monto },
    { comprobantes: ctx?.dir?.comprobantes || [], memoriaFinalidad: ctx?.hogar?.memoriaFinalidad }),
    [comercio, concepto, categoria, monto, ctx])

  return (
    <ModalBase titulo={`➕ Gasto con ${tarjeta.nombre}`} onClose={onClose}
               color="from-slate-700 to-slate-900"
               sub={planCuotas.length > 0
                 ? `Cae en el resumen de ${mesLabel(planCuotas[0].mesVence)}${planCuotas.length > 1 ? ' en adelante' : ''}`
                 : 'Va al resumen del próximo ciclo (o en cuotas)'}>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Monto total {enDolares ? '(US$)' : ''}</label>
          <input type="number" step="0.01" className="input font-semibold" value={monto}
                 onChange={(e) => setMonto(e.target.value)} placeholder="0.00" inputMode="decimal" />
          {/* v3.20.0: 💵 pesos o dólares */}
          {monedaTarjeta !== 'USD' && (
            <div className="flex gap-1.5 mt-1.5" data-moneda-compra>
              {[['ARS', '$ Pesos'], ['USD', 'US$ Dólares']].map(([m, l]) => (
                <button key={m} type="button" onClick={() => setMonedaCompra(m)} aria-pressed={monedaCompra === m} data-moneda={m}
                        className={`px-3 py-2 rounded-full text-aux font-semibold border ${monedaCompra === m ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-700 border-gray-200'}`}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <label className="label">Fecha de compra</label>
          <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
      </div>

      {/* v2.210.0: la hora también se elige */}
      <div className="grid grid-cols-[auto_1fr] gap-3 items-end">
        <div className="w-28">
          <label className="label">Hora</label>
          <input type="time" className="input" value={hora} onChange={(e) => setHora(e.target.value)} />
        </div>
        {Number(tarjeta.diaCierre) >= 1 && (
          <p className="text-aux text-gray-500 pb-2">
            Esta tarjeta cierra el {tarjeta.diaCierre}: lo que comprás después
            entra en el ciclo siguiente.
          </p>
        )}
      </div>

      {/* v3.20.0: 💵 en dólares no hay cuotas: va al saldo en dólares del resumen */}
      {enDolares && (
        <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-aux text-emerald-900" data-aviso-dolares>
          💵 Va a los dólares de la tarjeta{planCuotas[0] ? <> (resumen de <strong>{mesLabel(planCuotas[0].mesVence)}</strong>)</> : null}: no se suma al resumen en pesos.
          Desde 💳 Tarjeta lo pagás en dólares antes del vencimiento, o cargás lo que cobró el resumen en pesos.
        </p>
      )}
      <div className={enDolares ? 'hidden' : ''} data-bloque-cuotas>
        <div className="flex items-end justify-between gap-2 mb-1.5">
          <label className="label mb-0">Cuotas</label>
          {/* v2.210.0: cualquier plan, no solo los seis de siempre (10, 24...) */}
          <div className="flex items-center gap-1.5">
            <span className="text-aux text-gray-500">otro plan</span>
            <input type="number" min="1" max="60" inputMode="numeric"
                   className="input w-16 text-center font-semibold py-1"
                   value={cuotas} onChange={(e) => setCuotas(Number(e.target.value) || 1)} />
          </div>
        </div>
        {/* v2.210.0: con los colores por plan que después ves en el resumen */}
        <div className="grid grid-cols-6 gap-1.5">
          {[1, 3, 6, 9, 12, 18].map(n => {
            const est = ESTILOS_PLAN[colorDePlan(n)] || ESTILOS_PLAN.slate
            return (
              <button key={n} type="button" onClick={() => { setCuotas(n); setPlanZ(false) }}
                      className={`py-2 rounded-lg text-aux font-semibold transition-colors border ${
                        cuotas === n ? `${est.chip} border-transparent ring-2 ring-offset-1 ring-gray-300`
                                     : 'bg-gray-100 text-gray-600 border-transparent hover:bg-gray-200'
                      }`}>{n === 1 ? '1 pago' : `${n}×`}</button>
            )
          })}
        </div>
        {/* v2.859.0: 🍊 una compra en Z entra ENTERA en el resumen; recién al
            pagarlo elegís si la pasás a 3 cuotas sin interés (utils/planZ.js) */}
        {esNaranja && (
          <>
            <button type="button" onClick={() => { setPlanZ(z => !z); setCuotas(1) }}
                    aria-pressed={planZ} data-compra-plan-z
                    className={`mt-1.5 px-2.5 py-2 rounded-lg text-aux font-semibold border transition-colors ${
                      planZ ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-orange-50 text-orange-700 border-orange-200 hover:border-orange-400'}`}>
              🍊 Compra en Plan Z
            </button>
            {planZ && (
              <p className="text-aux text-orange-800 mt-1">
                Entra entera en el resumen. Al pagarlo elegís si la pasás a 3 cuotas sin interés.
              </p>
            )}
          </>
        )}
        {Number(monto) > 0 && cuotas > 1 && (
          <p className="text-aux text-gray-500 mt-1.5">
            💡 {cuotas} cuotas de <strong>{formatMonto(montoCuota, tarjeta.moneda)}</strong>
            {planCuotas.length > 0 && (
              <> — de <strong>{mesLabel(planCuotas[0].mesVence)}</strong> a{' '}
                {mesLabel(planCuotas[planCuotas.length - 1].mesVence)}</>
            )}
          </p>
        )}
        {Number(monto) > 0 && cuotas === 1 && planCuotas.length === 1 && (
          <p className="text-aux text-gray-500 mt-1.5">
            💡 Entero en el resumen de <strong>{mesLabel(planCuotas[0].mesVence)}</strong>
          </p>
        )}

        {/* v2.524.0: EL RESUMEN YA CERRADO.
            Cargar algo olvidado de un resumen que ya revisaste es el caso
            normal —te das cuenta justamente MIRANDO el resumen— y la duda es
            siempre la misma: "¿entra igual?". Sí. Y se dice acá, en vez de
            dejar que cada uno lo averigüe guardando y buscando. */}
        {destino?.cerrado && (
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2">
            <p className="text-aux font-semibold text-amber-900">
              📕 El resumen de {mesLabel(destino.mes)} ya lo marcaste como cerrado
            </p>
            <p className="text-nota text-amber-800 leading-relaxed mt-0.5">
              Entra igual, y está bien que entre: dónde cae una compra lo decide su fecha
              contra el cierre{destino.cierre ? ` del ${fmtDia(destino.cierre)}` : ''}, no la
              marca — que es tu nota de qué resúmenes ya revisaste. Si el banco te lo cobró
              en el siguiente, guardalo igual y movelo con el ⏭️ del detalle del resumen.
            </p>
          </div>
        )}
      </div>

      <div>
        <label className="label">Comercio</label>
        <Autocomplete value={comercio} onChange={setComercio}
                      onSelect={(item) => {
                        setComercio(item.nombre)
                        if (item.categoria && item.categoria !== 'otro' && categoria === 'otro') setCategoria(item.categoria)
                      }}
                      suggestions={comercios} placeholder="Nombre del comercio..." />
        {/* v2.211.0: sin comercio el gasto queda sin nombre en todas las listas */}
        {!comercio.trim() && (
          <p className="text-aux text-amber-600 mt-1">
            ⚠️ Sin comercio, este gasto va a figurar como "Consumo" en el resumen
          </p>
        )}
        {/* v2.898.0: 🪪 la misma pregunta que en Cargar y en la foto */}
        {!CARGA_SIMPLE && <div className="mt-1.5">
          <IdentidadDetectada data={movParaPiezas} minLetras={3} onCambiar={cambiarDesdeIdentidad} />
        </div>}
      </div>

      {/* v2.211.0: un gasto con tarjeta puede ser el pago de un servicio del
          hogar (el seguro, la nafta, una suscripción). Sin esto, pagarlo con la
          tarjeta lo dejaba afuera del historial y del promedio de ese servicio. */}
      {!CARGA_SIMPLE && serviciosActivos.length > 0 && (
        <div>
          <label className="label">¿Es el pago de un servicio?</label>
          <select className="input" value={servicioId || ''}
                  onChange={(e) => elegirServicio(e.target.value || null)}>
            <option value="">— No, es un gasto suelto —</option>
            {serviciosActivos.map(s => (
              <option key={s.id} value={s.id}>{s.icono} {s.nombre}</option>
            ))}
          </select>
          {servicioElegido && (
            <p className="text-aux text-emerald-700 mt-1">
              ✓ Va al historial de {servicioElegido.nombre} y le suma al promedio
            </p>
          )}
          {servicioElegido && esServicioNafta(servicioElegido) && (
            <p className="text-aux text-orange-600 mt-1 leading-relaxed">
              ⛽ Ojo: acá no se piden litros ni kilometraje, así que esta carga no entra
              en el consumo. Si querés el km/L, cargala desde el servicio con "💳 Pagar".
            </p>
          )}
        </div>
      )}

      {/* v2.898.0: ✂️ dividido, cada parte trae su categoría, su concepto y su
          finalidad: el bloque reemplaza a esos pasos (y a su impacto). */}
      {divisionActiva ? (
        <BloqueDividirCategorias partes={partesCat} onPartes={setPartesCat}
                                 onCerrar={() => activarPorCategorias(false)}
                                 total={Number(monto) || 0} moneda={tarjeta.moneda || 'ARS'}
                                 base={{ tipo: 'pago_tarjeta', receptor: comercio, concepto, cuenta_origen_id: tarjeta.id }}
                                 mes={String(fecha || '').slice(0, 7)} fecha={fecha} />
      ) : (
      <>
      <div>
        {!CARGA_SIMPLE && !servicioId && <BotonDividirCategorias onClick={() => activarPorCategorias(true)} />}
        <label className="label">Categoría</label>
        <SelectCategoria className="input" value={categoria} onChange={setCategoria} />
        {/* v2.211.0: la misma sugerencia que ofrece la carga manual */}
        {categoriaSugerida && categoria !== categoriaSugerida && (
          <button type="button" onClick={() => setCategoria(categoriaSugerida)}
                  className="mt-1.5 text-aux text-brand-600 hover:text-brand-700">
            💡 Sugerido: {categorias.find(c => c.value === categoriaSugerida)?.label} — usar
          </button>
        )}
      </div>

      {/* v2.483.0: el concepto va ANTES de la finalidad — el foquito lo lee
          para proponer, así que preguntar "¿para qué fue?" antes de "¿qué
          fue?" deja la ayuda siempre apagada. */}
      <div>
        <label className="label">Concepto (opcional)</label>
        <input type="text" className="input" value={concepto} onChange={(e) => setConcepto(e.target.value)}
               placeholder="¿Qué compraste?" />
      </div>

      {!CARGA_SIMPLE && (<>
      {/* v2.472.0: un gasto con tarjeta es un gasto como cualquier otro */}
      <div>
        <label className="label">🎯 ¿Para qué fue?</label>
        <SelectorFinalidad value={finalidad} onChange={setFinalidad}
                           sugerida={clasificacion.finalidad} />
      </div>
      {/* v2.930.0: 🍽️ en qué ocasión fue (solo si la categoría la lleva) */}
      <ElegirOcasion categoria={categoria} valor={ocasion} onCambiar={setOcasion}
                     mov={{ concepto, hora, receptor: comercio }} />
      {/* v3.9.0: 🎉 ¿de un evento o proyecto? (no cambia la categoría) */}
      <EventoDeLaCarga />
      </>)}
      </>
      )}

      {/* v2.546.0: y si se repite. Ojo con la diferencia que importa acá: una
          compra en cuotas es ÚNICA aunque genere una obligación de doce meses
          —eso es compromiso, no recurrencia—. Netflix con la tarjeta sí se
          repite. */}
      {!CARGA_SIMPLE && (<>
      <div>
        <label className="label">🔄 ¿Cómo se comporta este gasto?</label>
        <SelectorRecurrencia value={recurrencia} onChange={setRecurrencia}
                             sugerida={clasificacion.recurrencia} />
      </div>

      {/* ─── v2.556.0: ¿ES NUESTRO O DE OTRO? ───
          "Hago compras para otras personas y me pagan antes del vencimiento,
          pero me resta del límite." La compra queda igual en la tarjeta —el
          banco te la cobra a vos— y sale del gasto del hogar. */}
      <div>
        <label className="label">👤 ¿De quién es esta compra?</label>
        <DeQuienEs value={deTercero} nombre={tercero}
                   sugerencias={tercerosConocidos(ctx?.dir?.comprobantes || [])}
                   onChange={(v) => { setDeTercero(v.de_tercero); setTercero(v.tercero || '') }} />
      </div>
      </>)}

      {/* v2.523.0: un gasto con tarjeta consume los mismos topes que cualquier
          otro, el día que se hizo y por el precio completo. Dividido, cada
          parte muestra el suyo adentro del bloque. */}
      {!divisionActiva && !enDolares && (
        <ImpactoDelGasto categoria={categoria} finalidad={finalidad}
                         monto={monto} mes={String(fecha || '').slice(0, 7)}
                         fecha={fecha} />
      )}
      <TopeUnPagoAlCargar tarjetaId={tarjeta?.id} cuotas={enDolares ? 0 : cuotas} monto={enDolares ? 0 : monto} fecha={fecha}
                          categoria={divisionActiva ? '' : categoria} planZ={planZ} />

      {/* v2.107.0: reintegro por promoción del banco (igual que en la carga manual)
          v2.211.0: es el mismo bloque, compartido — antes estaba duplicado */}
      <BloqueReintegro className="pt-3 border-t border-gray-100"
                       activo={reintegro}      onActivo={setReintegro}
                       monto={reintegroMonto}  onMonto={setReintegroMonto}
                       cuentaId={reintegroCuenta} onCuenta={setReintegroCuenta}
                       destino={reintegroDestino} onDestino={setReintegroDestino}
                       tarjeta={tarjeta} mesResumenLabel={mesLabel(mesDelReintegro)}
                       montoCompra={Number(monto) || 0}
                       modo={reintegroModo} onModo={setReintegroModo}
                       pct={reintegroPct}   onPct={setReintegroPct}
                       tope={reintegroTope} onTope={setReintegroTope}
                       fmt={(v) => formatMonto(v, tarjeta.moneda)} />

      {error && <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
        <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center">
          {saving ? 'Guardando...' : 'Registrar gasto'}
        </button>
      </div>
    </ModalBase>
  )
}

// ═══ Modal: pagar el resumen (total o Pago FLEX de Naranja X) ═══
// FLEX: pagás un monto inicial y el resto del resumen se financia en cuotas
// fijas con interés (sistema francés). Acá cargás el valor de cuota que te
// muestra la app de Naranja y el sistema arma todo:
//   1. el pago inicial sale de tu cuenta (interno, baja deuda)
//   2. el capital financiado se acredita en la tarjeta (se refinancia)
//   3. se crea un gasto "Pago FLEX" en N cuotas (capital + interés)
// La deuda neta sube solo por el interés, y cada resumen futuro muestra su cuota.
export function ModalPagarResumen({ tarjeta, deudaSugerida, deudaTotal = 0, comprobantes = [], onGuardarMinimo, onClose, ctx }) {
  const [modo,     setModo    ] = useState('total') // 'total' | 'flex'
  // v2.240.0: si la tarjeta tiene fijada su cuenta de pago, arranca puesta —
  // no hay que elegirla cada vez que se paga
  const [cuentaId, setCuentaId] = useState(tarjeta.cuentaPagoId || null)
  const [fecha,    setFecha   ] = useState(() => {
    const h = new Date()
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`
  })
  // v2.858.0: la hora en que salió la plata (la del débito automático, si fue así)
  const [hora,     setHora    ] = useState(() => new Date().toTimeString().slice(0, 5))

  // v2.239.0: QUÉ RESUMEN estoy pagando. Es una decisión aparte de la fecha del
  // pago: lo normal es pagar el resumen de este mes unos días tarde, y antes eso
  // hacía que el pago se contara en el resumen equivocado.
  // v2.370.0: si venís mirando otro mes en la card, el modal arranca en ese
  const [mesResumen, setMesResumen] = useState(tarjeta.mesInicial || hoyMes())
  const opcionesMes = useMemo(() => {
    const base = [1, 0, -1].map(n => sumarMeses(hoyMes(), -n))
    const elegido = tarjeta.mesInicial
    return elegido && !base.includes(elegido)
      ? [...base, elegido].sort((a, b) => b.localeCompare(a))
      : base
  }, [tarjeta.mesInicial])

  // El estado del resumen elegido: cuánto vence, cuánto pagaste y cuánto falta
  // v2.858.0: la cuenta vive en utils/redondeoPago.js, para pedírsela también
  // al resumen anterior (lo que quedó de ahí puede venir sumado en este pago).
  const estado = useMemo(() => estadoDelResumen(comprobantes, tarjeta, mesResumen),
    [comprobantes, tarjeta, mesResumen])
  const mesAnterior = sumarMeses(mesResumen, -1)
  const estadoAnterior = useMemo(() => estadoDelResumen(comprobantes, tarjeta, mesAnterior),
    [comprobantes, tarjeta, mesAnterior])

  // El mínimo lo dice el banco: no se puede calcular, se carga y queda guardado
  const [minimo, setMinimo] = useState(() => {
    const m = pagoMinimoDe(tarjeta, hoyMes())
    return m > 0 ? String(m) : ''
  })
  useEffect(() => {
    const m = pagoMinimoDe(tarjeta, mesResumen)
    setMinimo(m > 0 ? String(m) : '')
  }, [mesResumen, tarjeta])

  const [monto, setMonto] = useState(
    deudaSugerida > 0 ? String(Math.round(deudaSugerida * 100) / 100) : '')
  // Al cambiar de resumen, la sugerencia pasa a ser lo que falta de ese
  useEffect(() => {
    setMonto(estado.falta > 0 ? String(estado.falta) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesResumen])

  const min = Number(minimo) || 0
  const pagando = Number(monto) || 0
  // v2.859.0: 🍊 las compras en Z de este resumen se pueden pasar a 3 cuotas
  // sin interés al pagar (utils/planZ.js). Elegido, lo que falta AHORA es el
  // total menos las cuotas 2 y 3, que se van a los próximos resúmenes.
  const opcionZ = useMemo(() => modo === 'total'
    ? opcionPlanZ({ falta: estado.falta, compras: comprasEnZDelResumen(comprobantes, tarjeta, mesResumen) })
    : null, [modo, estado.falta, comprobantes, tarjeta, mesResumen])
  const [usarPlanZ, setUsarPlanZ] = useState(false)
  const conPlanZ = usarPlanZ && !!opcionZ
  const faltaAhora = conPlanZ ? opcionZ.pagarAhora : estado.falta
  // v2.858.0: 🪙 una diferencia chica de redondeo (o lo que quedó del resumen
  // anterior) se puede dar por saldada — solo si lo elegís.
  const diferencia = modo === 'total' ? diferenciaDelPago({ falta: faltaAhora, pagando,
    faltaAnterior: estadoAnterior.falta, mesAnterior }) : null
  const [usarRedondeo, setUsarRedondeo] = useState(false)
  const redondea = usarRedondeo && !!diferencia && diferencia.tipo !== 'sobra'
  const quedaria = redondea && diferencia.tipo === 'falta'
    ? 0 : Math.round(Math.max(faltaAhora - pagando, 0) * 100) / 100
  const cubreMinimo = min <= 0 || (estado.pagado + pagando) >= min - 1
  const esParcial = pagando > 0 && quedaria > 0
  // v2.542.0: ¿ESTE PAGO ES EL MÍNIMO?
  //
  // "Cuando se impute el pago mínimo tendría que decir arriba PAGO MÍNIMO
  // NACION MASTERCARD, igual para la Visa."
  //
  // En la lista de movimientos los dos pagos del jueves decían "Pago resumen
  // NACION MASTERCARD" y "Pago resumen NACION VISA", iguales a cualquier otro
  // pago: había que abrirlos y comparar el importe contra el mínimo del
  // resumen para saber que se pagó el mínimo, que es la decisión más cara del
  // mes (el resto queda financiado al 82% de TNA).
  //
  // Es el mínimo si es EXACTAMENTE lo que falta para cubrirlo y queda saldo:
  // si el mínimo alcanza para saldar todo el resumen, entonces es un pago
  // total y llamarlo "mínimo" sería mentir sobre lo que pasó.
  const minRestante = Math.max(min - estado.pagado, 0)
  const esPagoMinimo = min > 0 && minRestante > 0 && esParcial
    && Math.abs(pagando - minRestante) < 1
  // FLEX
  const [totalResumen, setTotalResumen] = useState(deudaSugerida > 0 ? String(Math.round(deudaSugerida * 100) / 100) : '')
  const [cuotasFlex,   setCuotasFlex  ] = useState(3)
  const [valorCuota,   setValorCuota  ] = useState('')
  // v2.362.0: CORREGIDO con la pantalla real de Naranja a la vista. La app de
  // Naranja dice, abajo del plan, "A partir de tu próximo resumen": lo que
  // pagás hoy es el pago inicial y NADA MÁS — la cuota 1 cae en el resumen
  // siguiente, como cualquier compra en cuotas. Hasta v2.361.0 esto venía
  // tildado por defecto (v2.265.0 lo había dado por supuesto) y el plan
  // arrancaba un mes tarde: un FLEX en 5 mostraba 4 cuotas por delante.
  // Queda el tilde por si algún otro banco sí cobra la 1ª junto con el pago.
  const [primeraPaga,  setPrimeraPaga ] = useState(false)
  const [saving,   setSaving  ] = useState(false)
  const [error,    setError   ] = useState(null)

  // v2.331.0: plata de un adelanto ya imputado a un mes que todavía no llegó.
  // El pago es uno solo, pero si una parte sale de ahí se guarda partido para
  // que el mes en curso no cargue con un gasto que es del mes siguiente.
  const bolsa = useMemo(() => bolsaUsable(comprobantes), [comprobantes])
  const [usaAdelanto, setUsaAdelanto] = useState('')
  const delAdelanto = Math.max(Number(usaAdelanto) || 0, 0)

  const capitalFinanciado = Math.max((Number(totalResumen) || 0) - (Number(monto) || 0), 0)
  const totalFinanciado   = (Number(valorCuota) || 0) * cuotasFlex
  // v2.363.0: el interés calculado (cuotas × valor − capital) puede diferir por
  // centavos del que muestra Naranja, porque Naranja redondea el valor de la
  // cuota. Si cargás el número exacto de la app del banco, manda ese: es el
  // dato bueno, y es el que después vas a querer comparar contra el resumen.
  const interesCalculado  = totalFinanciado - capitalFinanciado
  const [interesManual, setInteresManual] = useState('')
  const interesTotal      = interesManual.trim() !== '' ? (Number(interesManual) || 0) : interesCalculado
  const difInteres        = Math.round((interesTotal - interesCalculado) * 100) / 100
  const cuotasPagas       = primeraPaga ? 1 : 0
  const cuotasPorDelante  = Math.max(cuotasFlex - cuotasPagas, 0)

  // v2.265.0: el nombre con el que el resumen del mes que viene va a traer este
  // plan. Se le copia el formato a los FLEX anteriores de la tarjeta.
  const nombreDelPlan = useMemo(
    () => nombreFlex(mesResumen, comprobantes, tarjeta.id),
    [mesResumen, comprobantes, tarjeta.id])

  // v2.363.0: el plan entero en PDF. En pantalla entra justo; en papel entra
  // completo, y sirve para tenerlo al lado del resumen cuando dentro de cinco
  // meses haya que verificar que las cuotas cayeron donde debían.
  const { cuentas: cuentasTodas } = useCuentas()
  const nombreCuenta = cuentasTodas?.find(c => c.id === cuentaId)?.nombre || ''
  const [pdfEstado, setPdfEstado] = useState(null)
  const bajarPDF = async () => {
    setPdfEstado('...')
    try {
      const r = await compartirPagoFlexPDF({
        tarjeta:         tarjeta.nombre,
        mesResumen,
        fecha,
        cuenta:          nombreCuenta,
        totalResumen:    Number(totalResumen) || 0,
        minimo:          Number(minimo) || 0,
        pagoInicial:     Number(monto) || 0,
        saldoAFinanciar: capitalFinanciado,
        cuotas:          cuotasFlex,
        valorCuota:      Number(valorCuota) || 0,
        totalFinanciado,
        interesTotal:    Math.max(interesTotal, 0),
        primeraPaga,
        delAdelanto,
        mesAdelanto:     bolsa?.mes || null,
        nombrePlan:      nombreDelPlan,
      })
      setPdfEstado(r === 'compartido' ? 'Compartido' : 'Descargado')
    } catch (e) { console.error(e); setPdfEstado('Falló') }
    setTimeout(() => setPdfEstado(null), 2500)
  }

  const guardar = async () => {
    setError(null)
    if (!cuentaId) { setError('Elegí desde qué cuenta pagás'); return }
    if (!Number(monto)) { setError('Ingresá el monto del pago'); return }
    // v2.331.0: del adelanto no puede salir más de lo que queda ni más de lo que pagás
    if (delAdelanto > 0) {
      if (!bolsa) { setError('No hay adelanto disponible para usar'); return }
      if (delAdelanto > bolsa.disponible + 0.01) { setError(`Del adelanto solo quedan ${formatMonto(bolsa.disponible, tarjeta.moneda)}`); return }
      if (delAdelanto > Number(monto) + 0.01) { setError('Estás usando más adelanto que el monto del pago'); return }
    }
    if (modo === 'flex') {
      if (!Number(totalResumen)) { setError('Ingresá el total del resumen'); return }
      if (capitalFinanciado <= 0) { setError('El pago inicial cubre todo el resumen: usá el modo Pago total'); return }
      if (!Number(valorCuota)) { setError('Ingresá el valor de cada cuota (lo muestra la app de Naranja)'); return }
      if (totalFinanciado < capitalFinanciado) { setError('El total financiado (cuota × cantidad) no puede ser menor al capital que financiás'); return }
    }
    setSaving(true)
    try {
      // v2.239.0: si cargaste el mínimo, queda guardado en la tarjeta para ese
      // resumen — así el próximo mes ya sabe si lo cubriste
      if (min > 0 && min !== pagoMinimoDe(tarjeta, mesResumen)) {
        try { await onGuardarMinimo?.(tarjeta, mesResumen, min) } catch (e) { console.warn(e) }
      }
      // v2.859.0: 🍊 Plan Z elegido → cada compra en Z pasa a N cuotas. La
      // cuota 1 queda en este resumen; las otras caen solas en los que siguen.
      if (conPlanZ) {
        for (const c of opcionZ.compras) await actualizarComprobante(c.id, camposPlanZ(opcionZ.cuotas))
      }
      // 1. Pago inicial desde la cuenta elegida (baja deuda de la tarjeta)
      const pago = {
        tipo:              'transferencia_enviada',
        monto:             Number(monto),
        moneda:            tarjeta.moneda || 'ARS',
        fecha,
        hora:              hora || new Date().toTimeString().slice(0, 5),
        emisor:            '',
        receptor:          `${esPagoMinimo && modo !== 'flex' ? 'Pago MÍNIMO' : 'Pago resumen'} ${tarjeta.nombre}`,
        // v2.602.0: pagar un resumen no es pagar un servicio
        categoria:         categoriaDelPagoDeResumen(tarjeta),
        cuenta_origen_id:  cuentaId,
        cuenta_destino_id: tarjeta.id,
        interna:           true, // no toca el balance neto del hogar
        pago_resumen_tarjeta: true,
        resumen_mes:       mesResumen, // v2.239.0: a qué resumen se imputa
        concepto:          modo === 'flex'
          ? `Pago FLEX inicial de ${tarjeta.nombre}`
          : `Pago ${esPagoMinimo ? 'MÍNIMO' : 'de resumen'} de ${mesLabel(mesResumen)} de ${tarjeta.nombre}`
            + (esParcial ? ` (parcial — quedan ${formatMonto(quedaria, tarjeta.moneda)})` : '')
            + (conPlanZ ? ` · Plan Z en ${opcionZ.cuotas}: ${formatMonto(opcionZ.resto, tarjeta.moneda)} pasan a los próximos resúmenes` : ''),
        // v2.542.0: y queda marcado en el dato, no solo en el texto: el nombre
        // se puede editar a mano y esto no.
        ...(esPagoMinimo && modo !== 'flex' ? { pago_minimo: true } : {}),
      }
      // v2.858.0: si un pedazo era lo que quedaba del resumen anterior, ese
      // pedazo se guarda imputado a ESE resumen (y el adelanto, al resto).
      const [delAnterior, principal] = redondea && diferencia.tipo === 'anterior'
        ? partirPorAnterior(pago, diferencia) : [null, pago]
      if (delAnterior) await guardarComprobante(delAnterior, ctx.hogar.id, ctx.user)
      // v2.331.0: si parte sale del adelanto, se guarda partido en dos —mismo
      // día, misma cuenta, misma tarjeta— y cada parte cuenta en SU mes.
      for (const parte of partirPagoConAdelanto(principal, { usa: delAdelanto, mes: bolsa?.mes, fecha })) {
        await guardarComprobante(parte, ctx.hogar.id, ctx.user)
      }
      // v2.858.0: pagado de menos por redondeo → un crédito del resumen por la
      // diferencia, y el resumen queda saldado en todas las pantallas.
      if (redondea && diferencia.tipo === 'falta') {
        await guardarComprobante(creditoDeRedondeo({ tarjeta, mes: mesResumen, dif: diferencia.dif,
          fecha, hora: pago.hora }), ctx.hogar.id, ctx.user)
      }

      if (modo === 'flex') {
        // 2. El capital que no pagaste se acredita en la tarjeta:
        //    esa parte del resumen deja de deberse "hoy" porque se refinancia
        await guardarComprobante({
          tipo:              'transferencia_recibida',
          monto:             Math.round(capitalFinanciado * 100) / 100,
          moneda:            tarjeta.moneda || 'ARS',
          fecha,
          hora:              hora || new Date().toTimeString().slice(0, 5),
          emisor:            'Pago FLEX',
          receptor:          tarjeta.nombre,
          categoria:         'otro',
          cuenta_destino_id: tarjeta.id,
          interna:           true,
          ajuste_saldo:      true, // no cuenta como ingreso del hogar
          // v2.365.0: este crédito SALDA el resumen — el banco lo da por
          // cerrado, te libera el límite y no te cobra punitorios. Sin esta
          // marca el resumen quedaba "faltan $X" y ese $X se arrastraba al
          // próximo, donde ya estaba la cuota 1 del plan: doble cuenta.
          refinancia_resumen: mesResumen,
          resumen_mes:       mesResumen,
          concepto:          `Capital del resumen refinanciado con Pago FLEX (${cuotasFlex} cuotas)`,
        }, ctx.hogar.id, ctx.user)

        // 3. El plan FLEX entra como gasto en cuotas (capital + interés):
        //    cada resumen futuro muestra su cuota como cualquier compra
        await guardarComprobante({
          tipo:             'pago_tarjeta',
          monto:            Math.round(totalFinanciado * 100) / 100,
          moneda:           tarjeta.moneda || 'ARS',
          fecha,
          hora:             hora || new Date().toTimeString().slice(0, 5),
          emisor:           tarjeta.nombre,
          // v2.265.0: `receptor` es el nombre CRUDO del banco (con el que va a
          // volver en el próximo resumen, y así el importador lo reconoce en
          // vez de duplicarlo). El lindo va en `nombre_real`, que es el que se
          // muestra en pantalla.
          receptor:         nombreDelPlan,
          nombre_real:      '🍊 Pago FLEX',
          categoria:        'otro',
          cuotas:           Number(cuotasFlex),
          // v2.265.0: la cuota 1 se pagó recién, con el pago inicial
          cuotas_pagas:     cuotasPagas,
          cuenta_origen_id: tarjeta.id,
          banco_origen:     tarjeta.banco || '',
          interes_total:    Math.max(Math.round(interesTotal * 100) / 100, 0), // v2.83.0: costo financiero visible
          // v2.262.0: de este plan solo el INTERÉS es gasto nuevo. El capital
          // son compras viejas refinanciadas, ya contadas cuando las hiciste.
          refinanciacion:   true,
          concepto:         `Financiación FLEX: ${cuotasFlex} cuotas de ${formatMonto(Number(valorCuota), tarjeta.moneda)}`
                            + (cuotasPagas ? ` (la 1ª va en este pago, quedan ${cuotasPorDelante})` : '')
                            + ` · interés ${formatMonto(Math.max(interesTotal, 0), tarjeta.moneda)}`,
        }, ctx.hogar.id, ctx.user)
      }

      try {
        if (ctx.dir?.recargar) await ctx.dir.recargar()
        await ctx.aplicarComprobante(); await ctx.recargar()
      } catch (e) { console.warn(e) }
      onClose()
    } catch (e) { console.error(e); setError('Error al guardar el pago') }
    finally { setSaving(false) }
  }

  return (
    <ModalBase titulo={`💰 Pagar resumen de ${tarjeta.nombre}`} onClose={onClose}
               color={modo === 'flex' ? 'from-orange-500 to-orange-700' : 'from-emerald-600 to-emerald-800'}
               sub={modo === 'flex'
                 ? 'Pagás una parte y el resto se financia en cuotas con interés'
                 : 'Sale de la cuenta que elijas y baja la deuda de la tarjeta'}>

      {/* Selector de modo */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        <button onClick={() => setModo('total')}
                className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                  modo === 'total' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>💰 Pago total / parcial</button>
        <button onClick={() => setModo('flex')}
                className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                  modo === 'flex' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500'
                }`}>🍊 Pago FLEX (Naranja)</button>
      </div>

      <SelectorCuenta label={modo === 'flex' ? 'El pago inicial sale de' : 'Pagar desde'}
                      value={cuentaId} onChange={setCuentaId}
                      placeholder="— ¿De qué cuenta sale la plata? —" soloConSaldo={true}
                      filtro={(c) => c.tipo !== 'tarjeta_credito'} />
      {/* v2.240.0: se avisa que vino precargada, para no generar dudas */}
      {tarjeta.cuentaPagoId && cuentaId === tarjeta.cuentaPagoId && (
        <p className="text-aux text-gray-500 -mt-2">
          📌 Es la cuenta que dejaste fija para {tarjeta.nombre}. La podés cambiar acá si esta vez pagás de otra.
        </p>
      )}

      {/* ─── v2.239.0: qué resumen estoy pagando y cómo viene ───
          Pagar tarde es lo normal (si cobrás el 7 y vence el 5), así que el
          resumen se elige a mano en vez de deducirlo de la fecha del pago. */}
      <div>
        <label className="label">📅 ¿Qué resumen estás pagando?</label>
        <select className="input" value={mesResumen} onChange={(e) => setMesResumen(e.target.value)}>
          {opcionesMes.map(m => (
            <option key={m} value={m} className="capitalize">
              {mesLabel(m)}{m === hoyMes() ? ' (el de ahora)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className={`p-3 rounded-xl border text-aux space-y-1 ${
        estado.falta <= 1 && estado.total > 0 ? 'bg-emerald-50 border-emerald-200' : 'bg-gray-50 border-gray-200'
      }`}>
        {/* v2.268.0: si el banco te acreditó reintegros en este resumen, se ve
            de dónde sale el total: no es magia, es consumos menos devolución */}
        {estado.credito > 0 && (
          <>
            <div className="flex justify-between">
              <span className="text-gray-600">Consumos del resumen</span>
              <strong className="text-gray-900">{formatMonto(estado.consumos, tarjeta.moneda)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">🎁 Reintegros acreditados</span>
              <strong className="text-emerald-700">− {formatMonto(estado.credito, tarjeta.moneda)}</strong>
            </div>
          </>
        )}
        <div className="flex justify-between">
          <span className="text-gray-600">Total del resumen</span>
          <strong className="text-gray-900">{formatMonto(estado.total, tarjeta.moneda)}</strong>
        </div>
        {estado.pagado > 0 && (
          <div className="flex justify-between">
            <span className="text-gray-600">Ya pagaste</span>
            <strong className="text-emerald-700">− {formatMonto(estado.pagado, tarjeta.moneda)}</strong>
          </div>
        )}
        {/* v2.365.0: lo refinanciado no lo pagaste, pero tampoco se debe ahora */}
        {estado.refinanciado > 0 && (
          <div className="flex justify-between">
            <span className="text-gray-600">🍊 Refinanciado con FLEX</span>
            <strong className="text-orange-700">− {formatMonto(estado.refinanciado, tarjeta.moneda)}</strong>
          </div>
        )}
        <div className="flex justify-between pt-1 border-t border-gray-200/70">
          <span className="text-gray-700 font-medium">Falta</span>
          <strong className={estado.falta <= 1 ? 'text-emerald-700' : 'text-gray-900'}>
            {estado.falta <= 1 && estado.total > 0 ? '✅ Nada, está saldado' : formatMonto(estado.falta, tarjeta.moneda)}
          </strong>
        </div>
        {(estado.pagado + estado.refinanciado) > 0 && estado.total > 0 && (
          <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden mt-1">
            <div className={`h-full rounded-full ${estado.falta <= 1 ? 'bg-emerald-500' : 'bg-amber-400'}`}
                 style={{ width: `${Math.min(100, Math.round(((estado.pagado + estado.refinanciado) / estado.total) * 100))}%` }} />
          </div>
        )}
      </div>

      {/* El pago mínimo: lo dice el banco, no se puede calcular */}
      <div>
        <label className="label">🏦 Pago mínimo del resumen (opcional)</label>
        <input type="number" step="0.01" className="input" value={minimo} inputMode="decimal"
               onChange={(e) => setMinimo(e.target.value)}
               placeholder="El que figura en el resumen del banco" />
        <p className="text-aux text-gray-500 mt-1">
          Si lo cargás, te aviso cuando un pago no lo cubre — que es cuando el banco cobra punitorios.
          Queda guardado para este resumen.
        </p>
      </div>

      {/* Atajos: lo que falta, el mínimo, la deuda entera */}
      <div className="flex flex-wrap gap-1.5">
        {estado.falta > 0 && (
          <button type="button" onClick={() => { setUsarPlanZ(false); setMonto(String(estado.falta)) }}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    pagando === estado.falta && !conPlanZ
                      ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                  }`}>
            ✅ Todo lo que falta · {formatMonto(estado.falta, tarjeta.moneda)}
          </button>
        )}
        {/* v2.859.0: 🍊 como el resumen de Naranja: "PLAN Z EN 3 CERO INTERÉS" */}
        {opcionZ && (
          <button type="button" onClick={() => { setUsarPlanZ(true); setMonto(String(opcionZ.pagarAhora)) }}
                  data-opcion-plan-z aria-pressed={conPlanZ}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    conPlanZ
                      ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-orange-700 border-orange-200 hover:bg-orange-50'
                  }`}>
            🍊 Plan Z en {opcionZ.cuotas} · {formatMonto(opcionZ.pagarAhora, tarjeta.moneda)}
          </button>
        )}
        {min > 0 && (
          <button type="button" onClick={() => { setUsarPlanZ(false); setMonto(String(Math.max(min - estado.pagado, 0))) }}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    pagando === Math.max(min - estado.pagado, 0)
                      ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'
                  }`}>
            🏦 El mínimo · {formatMonto(Math.max(min - estado.pagado, 0), tarjeta.moneda)}
          </button>
        )}
        {deudaTotal > 0 && Math.round(deudaTotal * 100) !== Math.round(estado.falta * 100) && (
          <button type="button" onClick={() => { setUsarPlanZ(false); setMonto(String(Math.round(deudaTotal * 100) / 100)) }}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    pagando === Math.round(deudaTotal * 100) / 100
                      ? 'bg-slate-700 text-white border-slate-700' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}>
            💳 Deuda total · {formatMonto(deudaTotal, tarjeta.moneda)}
          </button>
        )}
      </div>

      {opcionZ && (
        <div className={`p-3 rounded-xl border text-aux leading-relaxed ${conPlanZ
          ? 'bg-orange-50 border-orange-200 text-orange-900' : 'bg-gray-50 border-gray-200 text-gray-600'}`} data-plan-z>
          <p>
            🍊 Tenés <strong>{formatMonto(opcionZ.totalZ, tarjeta.moneda)}</strong> en compras en Z
            ({opcionZ.compras.length === 1 ? '1 compra' : `${opcionZ.compras.length} compras`}).
            {conPlanZ
              ? <> Con Plan Z en {opcionZ.cuotas} pagás <strong>{formatMonto(opcionZ.pagarAhora, tarjeta.moneda)}</strong> ahora
                  y {opcionZ.cuotas - 1} cuotas de <strong>{formatMonto(opcionZ.cuota, tarjeta.moneda)}</strong> en los
                  próximos resúmenes, sin interés.</>
              : <> Podés pasarlas a {opcionZ.cuotas} cuotas sin interés: pagás {formatMonto(opcionZ.pagarAhora, tarjeta.moneda)} ahora
                  y {opcionZ.cuotas - 1} cuotas de {formatMonto(opcionZ.cuota, tarjeta.moneda)}.</>}
          </p>
          {conPlanZ && (
            <ul className="mt-1 text-nota text-orange-800 list-disc pl-4">
              {opcionZ.compras.map(c => (
                <li key={c.id}>{nombreEfectivo(c)} · {formatMonto(Number(c.monto) || 0, tarjeta.moneda)} → {opcionZ.cuotas} cuotas</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">{modo === 'flex' ? 'Pago inicial' : 'Monto a pagar'}</label>
          <input type="number" step="0.01" className="input font-semibold" value={monto}
                 onChange={(e) => setMonto(e.target.value)} placeholder="0.00" inputMode="decimal" />
          <p className="text-aux text-gray-500 mt-1">
            El resumen del mes son las cuotas que VENCEN ahora; lo que compraste hoy va al próximo.
          </p>
        </div>
        <div>
          <label className="label">Fecha y hora del pago</label>
          <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          {/* v2.858.0: la hora, para el débito automático (sale a la madrugada) */}
          <input type="time" className="input mt-2" value={hora} onChange={(e) => setHora(e.target.value)}
                 aria-label="Hora del pago" data-hora-pago />
          <p className="text-aux text-gray-500 mt-1">
            Cuándo salió la plata (la hora del débito automático, si fue así). Puede ser después del vencimiento.
          </p>
        </div>
      </div>

      {/* v2.858.0: 🪙 la diferencia chica — se ofrece, no se aplica sola */}
      {diferencia && (
        <div className="p-3 rounded-xl border border-blue-200 bg-blue-50 space-y-2" data-diferencia-pago={diferencia.tipo}>
          {diferencia.tipo === 'sobra' ? (
            <p className="text-aux text-blue-900 leading-relaxed">
              🪙 Pagás <strong>{formatMonto(diferencia.dif, tarjeta.moneda)}</strong> de más: si el banco
              redondeó, queda a favor en la tarjeta y lo descuenta del próximo resumen.
            </p>
          ) : (
            <>
              <p className="text-aux text-blue-900 leading-relaxed">
                {diferencia.tipo === 'falta'
                  ? <>🪙 Te faltan <strong>{formatMonto(diferencia.dif, tarjeta.moneda)}</strong> para saldarlo. ¿El banco redondeó?</>
                  : <>🪙 Pagás <strong>{formatMonto(diferencia.dif, tarjeta.moneda)}</strong> de más, justo lo que quedaba
                      del resumen de <span className="capitalize">{mesLabel(diferencia.mes)}</span>. ¿El banco lo sumó a este?</>}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setUsarRedondeo(true)} aria-pressed={redondea}
                        data-redondeo="si"
                        className={`px-3 py-2 rounded-lg text-aux font-semibold border ${redondea
                          ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-blue-200 text-blue-800'}`}>
                  {diferencia.tipo === 'falta' ? '✅ Darlo por saldado' : '✅ Sí, saldar los dos'}
                </button>
                <button type="button" onClick={() => setUsarRedondeo(false)} aria-pressed={!redondea}
                        data-redondeo="no"
                        className={`px-3 py-2 rounded-lg text-aux font-semibold border ${!redondea
                          ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-blue-200 text-blue-800'}`}>
                  {diferencia.tipo === 'falta' ? '⏭️ Queda pendiente' : 'No, es otra cosa'}
                </button>
              </div>
              {redondea && (
                <p className="text-nota text-blue-800 leading-relaxed">
                  {diferencia.tipo === 'falta'
                    ? 'Se guarda la diferencia como un ajuste de redondeo del resumen: no sale plata de ninguna cuenta.'
                    : `El pago se guarda en dos: ${formatMonto(diferencia.dif, tarjeta.moneda)} para ${mesLabel(diferencia.mes)} y el resto para este resumen.`}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* v2.331.0: parte del pago puede salir de un adelanto imputado a otro mes */}
      <UsarAdelanto bolsa={bolsa} valor={usaAdelanto} onCambio={setUsaAdelanto}
                    montoPago={pagando} fmt={(v) => formatMonto(v, tarjeta.moneda)} />

      {/* v2.239.0: cómo queda el resumen con este pago */}
      {modo === 'total' && pagando > 0 && (
        <div className={`p-3 rounded-xl border text-aux ${
          !cubreMinimo ? 'bg-rose-50 border-rose-200'
            : esParcial ? 'bg-amber-50 border-amber-200'
            : 'bg-emerald-50 border-emerald-200'}`}>
          {!cubreMinimo ? (
            <>
              <p className="font-semibold text-rose-900">⚠️ No llegás al pago mínimo</p>
              <p className="text-aux text-rose-700 mt-0.5 leading-relaxed">
                Con este pago juntarías {formatMonto(estado.pagado + pagando, tarjeta.moneda)} y el
                mínimo es {formatMonto(min, tarjeta.moneda)}. Te faltan{' '}
                <strong>{formatMonto(min - estado.pagado - pagando, tarjeta.moneda)}</strong>: por
                debajo del mínimo el banco cobra punitorios además de los intereses.
              </p>
            </>
          ) : esParcial ? (
            <>
              <p className="font-semibold text-amber-900">
                {esPagoMinimo ? '🏦 Pago MÍNIMO' : '🧾 Pago parcial'} — quedan {formatMonto(quedaria, tarjeta.moneda)}
              </p>
              {/* v2.542.0: si es el mínimo se dice acá y queda dicho en el
                  movimiento, que es donde uno lo va a leer el mes que viene. */}
              {esPagoMinimo && (
                <p className="text-aux text-amber-800 mt-0.5">
                  Va a quedar registrado como “Pago MÍNIMO {tarjeta.nombre}”.
                </p>
              )}
              <p className="text-aux text-amber-700 mt-0.5 leading-relaxed">
                {min > 0 && '✅ Cubrís el mínimo, así que no hay punitorios. '}
                El resto queda financiado y el banco te va a cobrar intereses en el próximo resumen.
                Cuando termines de pagarlo, registrá el otro pago con el mismo resumen
                (<span className="capitalize">{mesLabel(mesResumen)}</span>) y se va a ir descontando de acá.
              </p>
            </>
          ) : (
            <p className="font-semibold text-emerald-900">
              ✅ Con esto queda saldado el resumen de <span className="capitalize">{mesLabel(mesResumen)}</span>
            </p>
          )}
        </div>
      )}

      {modo === 'flex' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Total del resumen</label>
              <input type="number" step="0.01" className="input" value={totalResumen}
                     onChange={(e) => setTotalResumen(e.target.value)} placeholder="0.00" inputMode="decimal" />
            </div>
            <div>
              <label className="label">Cuotas</label>
              <div className="grid grid-cols-3 gap-1">
                {/* v2.361.0: Naranja también ofrece 5 y 11 cuotas en el FLEX */}
                {[2, 3, 4, 5, 6, 8, 9, 11, 12].map(n => (
                  <button key={n} type="button" onClick={() => setCuotasFlex(n)}
                          className={`py-2 rounded-lg text-aux font-semibold transition-colors ${
                            cuotasFlex === n ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-600'
                          }`}>{n}×</button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="label">Valor de cada cuota (lo muestra la app de Naranja)</label>
            <input type="number" step="0.01" className="input font-semibold" value={valorCuota}
                   onChange={(e) => setValorCuota(e.target.value)} placeholder="0.00" inputMode="decimal" />
          </div>

          {/* v2.363.0: el interés exacto, copiado de la pantalla del banco */}
          {Number(valorCuota) > 0 && (
            <div>
              <label className="label">Total de intereses (opcional, el de la app de Naranja)</label>
              <input type="number" step="0.01" className="input" value={interesManual}
                     onChange={(e) => setInteresManual(e.target.value)}
                     placeholder={interesCalculado > 0 ? interesCalculado.toFixed(2) : '0.00'}
                     inputMode="decimal" />
              <p className="text-aux text-gray-500 mt-1 leading-relaxed">
                Si lo dejás vacío uso <strong>{formatMonto(Math.max(interesCalculado, 0), tarjeta.moneda)}</strong>,
                que sale de la cuenta ({cuotasFlex}× {formatMonto(Number(valorCuota), tarjeta.moneda)} menos el saldo
                financiado). Puede diferir por centavos del número de Naranja, porque el banco redondea el valor de
                la cuota — copialo de ahí y queda clavado.
              </p>
              {interesManual.trim() !== '' && Math.abs(difInteres) > 0 && (
                <p className={`text-aux mt-1 ${Math.abs(difInteres) <= 1 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {Math.abs(difInteres) <= 1
                    ? `✅ ${formatMonto(Math.abs(difInteres), tarjeta.moneda)} de diferencia con mi cuenta: es el redondeo de la cuota, está todo bien.`
                    : `⚠️ ${formatMonto(Math.abs(difInteres), tarjeta.moneda)} de diferencia con mi cuenta. Revisá el valor de la cuota o el pago inicial, porque eso ya no es redondeo.`}
                </p>
              )}
            </div>
          )}

          {/* v2.265.0: en Naranja el pago inicial es la primera cuota del plan */}
          <label className="flex items-start gap-2.5 p-3 bg-white border border-orange-200 rounded-xl cursor-pointer">
            <input type="checkbox" checked={primeraPaga} onChange={(e) => setPrimeraPaga(e.target.checked)}
                   className="mt-0.5 w-4 h-4 accent-orange-500 flex-shrink-0" />
            <span className="min-w-0">
              <span className="block text-aux font-semibold text-gray-800">
                La primera cuota ya va en este pago
              </span>
              <span className="block text-aux text-gray-500 leading-relaxed mt-0.5">
                Dejalo destildado para Naranja: su pantalla dice <em>"a partir de tu próximo
                resumen"</em>, así que lo que pagás hoy es el pago inicial y las {cuotasFlex} cuotas
                empiezan el mes que viene. Tildalo solo si tu banco te cobra la cuota 1 junto
                con este pago.
              </span>
            </span>
          </label>

          {/* Resumen del plan */}
          {capitalFinanciado > 0 && (
            <div className="p-3 bg-orange-50 border border-orange-100 rounded-xl text-aux space-y-1">
              <div className="flex justify-between"><span className="text-gray-600">Pagás ahora</span><strong>{formatMonto(Number(monto) || 0, tarjeta.moneda)}</strong></div>
              <div className="flex justify-between"><span className="text-gray-600">Saldo a financiar</span><strong>{formatMonto(capitalFinanciado, tarjeta.moneda)}</strong></div>
              {Number(valorCuota) > 0 && (
                <>
                  <div className="flex justify-between"><span className="text-gray-600">Total financiado ({cuotasFlex}× {formatMonto(Number(valorCuota), tarjeta.moneda)})</span><strong>{formatMonto(totalFinanciado, tarjeta.moneda)}</strong></div>
                  <div className="flex justify-between text-orange-700"><span>Total de intereses</span><strong>{formatMonto(Math.max(interesTotal, 0), tarjeta.moneda)}</strong></div>
                </>
              )}
              {Number(valorCuota) > 0 && (
                <div className="flex justify-between pt-1 border-t border-orange-200/70">
                  <span className="text-gray-600">Queda por pagar</span>
                  <strong>{cuotasPorDelante}× {formatMonto(Number(valorCuota), tarjeta.moneda)} = {formatMonto(cuotasPorDelante * Number(valorCuota), tarjeta.moneda)}</strong>
                </div>
              )}
              <p className="text-aux text-orange-600 pt-1">
                {cuotasPagas
                  ? `La cuota 1 la estás pagando ahora. La cuota 2 cae en el resumen del mes que viene, y así hasta la ${cuotasFlex}.`
                  : `Las ${cuotasFlex} cuotas arrancan en el resumen del mes que viene — "a partir de tu próximo resumen", como dice Naranja.`}
              </p>
              {/* v2.265.0: el nombre con el que va a volver en el próximo resumen */}
              <p className="text-aux text-gray-500 leading-relaxed">
                📄 Lo guardo como <strong className="text-gray-700">{nombreDelPlan}</strong>, que es
                como lo va a traer el resumen del mes que viene. Así al importarlo se reconoce
                solo y no entra duplicado. En pantalla lo vas a ver como 🍊 Pago FLEX.
              </p>

              {/* v2.363.0: todo el plan en una hoja, para tenerlo al lado del resumen */}
              {Number(valorCuota) > 0 && (
                <button type="button" onClick={bajarPDF} disabled={pdfEstado === '...'}
                        className="w-full mt-1 py-2 rounded-lg bg-white border border-orange-300 text-orange-700 text-aux font-semibold disabled:opacity-60">
                  {pdfEstado === '...'  ? 'Armando el PDF…'
                   : pdfEstado          ? pdfEstado
                   : '📄 Guardar este plan en PDF'}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {error && <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
        <button onClick={guardar} disabled={saving}
                className={`flex-1 justify-center py-2 px-4 rounded-lg text-cuerpo font-semibold text-white transition-colors ${
                  modo === 'flex' ? 'bg-orange-500 hover:bg-orange-600' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}>
          {saving ? 'Guardando...' : modo === 'flex' ? '🍊 Registrar Pago FLEX' : '💰 Pagar'}
        </button>
      </div>
    </ModalBase>
  )
}

// ═══ Modal: pagos de resumen hechos a una tarjeta (v2.60.0) ═══
export function ModalPagosTarjeta({ tarjeta, comprobantes, fmt, onClose }) {
  const pagos = comprobantes
    .filter(c => c.pago_resumen_tarjeta && c.cuenta_destino_id === tarjeta.id)
    .sort((a, b) => `${b.fecha || ''} ${b.hora || ''}`.localeCompare(`${a.fecha || ''} ${a.hora || ''}`))
  const total = pagos.reduce((s, p) => s + (Number(p.monto) || 0), 0)
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '85dvh' }}>
        <div className="sticky top-0 p-5 text-white bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-start justify-between">
          <div>
            <h3 className="text-titulo font-semibold">🧾 Pagos de {tarjeta.nombre}</h3>
            <p className="text-aux opacity-90 mt-0.5">{pagos.length} {pagos.length === 1 ? 'pago' : 'pagos'} · total {fmt(total, tarjeta.moneda)}</p>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white text-xl leading-none">✕</button>
        </div>
        <div className="p-4 space-y-1.5">
          {pagos.length === 0 ? (
            <p className="text-center text-cuerpo text-gray-500 py-8">Todavía no registraste pagos de resumen de esta tarjeta.</p>
          ) : pagos.map(p => (
            <div key={p.id} className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-100 rounded-lg">
              <div className="min-w-0">
                <p className="text-cuerpo font-medium text-emerald-900 truncate">{p.concepto || 'Pago de resumen'}</p>
                <p className="text-aux text-emerald-700/70">{isoADDMM(p.fecha)}{p.hora ? ` · ${p.hora} hs` : ''}</p>
              </div>
              <p className="text-cuerpo font-bold text-emerald-700 flex-shrink-0 ml-2">-{fmt(p.monto, tarjeta.moneda)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ═══ Modal: pagar todas las tarjetas del banco de una vez (v2.258.0) ═══
// Naranja cobra un pago solo que cubre las dos tarjetas; el Nación pide un
// débito por cada una. Adentro igual se registra un movimiento POR TARJETA
// —cada saldo tiene que bajar lo suyo— pero se carga una sola vez.
export function ModalPagarBanco({ grupo, partes, total, fmt, mesResumen, comprobantes = [], onClose, ctx }) {
  const [cuentaId, setCuentaId] = useState(() => {
    // Si todas comparten la cuenta de pago fija, ya viene puesta
    const ids = [...new Set(partes.map(p => p.tarjeta.cuentaPagoId).filter(Boolean))]
    return ids.length === 1 ? ids[0] : null
  })
  const [monto, setMonto] = useState(String(total))
  const [fecha, setFecha] = useState(hoyISO())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const mo = partes[0]?.tarjeta?.moneda || 'ARS'
  const reparto = repartirPago(Number(monto) || 0, partes)
  const esParcial = (Number(monto) || 0) < total - 0.01

  // v2.331.0: la parte del pago que sale de un adelanto imputado a otro mes.
  // Acá el pago ya se reparte entre las tarjetas: el adelanto se va aplicando
  // de la primera a la última hasta agotarse.
  const bolsa = useMemo(() => bolsaUsable(comprobantes), [comprobantes])
  const [usaAdelanto, setUsaAdelanto] = useState('')
  const delAdelanto = Math.max(Number(usaAdelanto) || 0, 0)

  const guardar = async () => {
    setError(null)
    if (!cuentaId) { setError('Elegí desde qué cuenta pagás'); return }
    if (!(Number(monto) > 0)) { setError('Ingresá el monto del pago'); return }
    if (delAdelanto > 0) {
      if (!bolsa) { setError('No hay adelanto disponible para usar'); return }
      if (delAdelanto > bolsa.disponible + 0.01) { setError(`Del adelanto solo quedan ${fmt(bolsa.disponible, mo)}`); return }
      if (delAdelanto > Number(monto) + 0.01) { setError('Estás usando más adelanto que el monto del pago'); return }
    }
    setSaving(true)
    try {
      // Un comprobante por tarjeta: el saldo de cada una baja lo suyo
      let restaAdelanto = delAdelanto
      for (const r of reparto) {
        if (!(r.monto > 0)) continue
        const t = partes.find(p => p.id === r.id)?.tarjeta
        if (!t) continue
        const pago = {
          tipo:              'transferencia_enviada',
          monto:             r.monto,
          moneda:            t.moneda || 'ARS',
          fecha,
          hora:              new Date().toTimeString().slice(0, 5),
          emisor:            '',
          receptor:          `Pago resumen ${t.nombre}`,
          // v2.602.0: la categoría la decide CADA tarjeta del reparto
          categoria:         categoriaDelPagoDeResumen(t),
          cuenta_origen_id:  cuentaId,
          cuenta_destino_id: t.id,
          interna:           true,
          pago_resumen_tarjeta: true,
          resumen_mes:       mesResumen,
          pago_junto_banco:  grupo.banco, // v2.258.0: vino de un pago del banco entero
          concepto:          `Pago de resumen de ${mesLabel(mesResumen)} de ${t.nombre}`
            + ` — parte de un pago único de ${grupo.banco}`
            + (esParcial ? ' (parcial)' : ''),
        }
        // v2.331.0: el adelanto se reparte de la primera tarjeta a la última
        const usa = Math.min(restaAdelanto, r.monto)
        restaAdelanto = Math.round((restaAdelanto - usa) * 100) / 100
        for (const parte of partirPagoConAdelanto(pago, { usa, mes: bolsa?.mes, fecha })) {
          await guardarComprobante(parte, ctx.hogar.id, ctx.user)
        }
      }
      try {
        if (ctx.dir?.recargar) await ctx.dir.recargar()
        await ctx.aplicarComprobante()
        await ctx.recargar()
      } catch (e) { console.warn('Pagos guardados, falló el refresco:', e) }
      onClose()
    } catch (e) {
      console.error(e)
      setError('No pude guardar el pago. Probá de nuevo.')
      setSaving(false)
    }
  }

  return (
    <ModalBase titulo={`💰 Pagar todo ${grupo.banco}`}
               sub={`${partes.length} tarjetas · un solo pago`}
               color="from-emerald-600 to-emerald-800" onClose={onClose}>
      <p className="text-aux text-gray-500 leading-relaxed -mt-1">
        Cargás el pago una sola vez y la app lo reparte entre las tarjetas. Cada una queda con
        su movimiento, así los saldos bajan bien.
      </p>

      <SelectorCuenta label="¿De qué cuenta sale?" value={cuentaId} onChange={setCuentaId}
                      placeholder="— Elegí la cuenta —" soloConSaldo={true}
                      filtro={(c) => c.tipo !== 'tarjeta_credito'} />

      <div>
        <label className="label">¿Cuánto pagás?</label>
        <input type="number" step="0.01" min="0" inputMode="decimal" className="input font-semibold"
               value={monto} onChange={(e) => setMonto(e.target.value)} />
        <div className="flex gap-2 mt-1.5">
          <button onClick={() => setMonto(String(total))}
                  className="text-aux text-brand-600 hover:underline">
            Pagar todo ({fmt(total, mo)})
          </button>
        </div>
      </div>

      {/* v2.331.0: parte del pago puede salir de un adelanto imputado a otro mes */}
      <UsarAdelanto bolsa={bolsa} valor={usaAdelanto} onCambio={setUsaAdelanto}
                    montoPago={Number(monto) || 0} fmt={(v) => fmt(v, mo)} />

      <div>
        <label className="label">Cómo se reparte</label>
        <div className="space-y-1">
          {reparto.map(r => {
            const t = partes.find(p => p.id === r.id)
            const queda = Math.round((t.debe - r.monto) * 100) / 100
            return (
              <div key={r.id} className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-aux font-medium text-gray-800 truncate">
                    {t.tarjeta.icono || '💳'} {t.tarjeta.nombre}
                  </span>
                  <strong className="text-aux text-gray-900 whitespace-nowrap">{fmt(r.monto, mo)}</strong>
                </div>
                <p className="text-aux text-gray-500 mt-0.5">
                  debe {fmt(t.debe, mo)}
                  {queda > 0.01 && <span className="text-amber-600"> · le quedarían {fmt(queda, mo)}</span>}
                  {queda < -0.01 && <span className="text-emerald-600"> · le quedan {fmt(-queda, mo)} a favor</span>}
                </p>
              </div>
            )
          })}
        </div>
        {esParcial && (
          <p className="text-aux text-amber-600 mt-1.5 leading-relaxed">
            ⏳ Es un pago parcial: se reparte en proporción a lo que debe cada tarjeta.
          </p>
        )}
      </div>

      <div>
        <label className="label">Fecha</label>
        <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>

      {error && (
        <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>
      )}

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center text-aux">
          Cancelar
        </button>
        <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center text-aux">
          {saving ? 'Guardando...' : `💰 Pagar ${fmt(Number(monto) || 0, mo)}`}
        </button>
      </div>
    </ModalBase>
  )
}

// ═══ v2.394.0: EL PAGO MÍNIMO Y LA FINANCIACIÓN DEL RESUMEN ═══
//
// El mínimo vivía adentro del modal de pagar, y encima solo se guardaba si
// completabas el pago: entrar nada más que a anotar el número que te dice el
// banco y cerrar no dejaba nada. Por eso el planificador nunca lo tenía.
//
// Acá se carga solo, para el mes que elijas, y con las tasas al lado. Las tasas
// las saca la IA del PDF (v2.393.0), pero no todo resumen se deja leer y sin
// tasa el mínimo miente por omisión: parece la opción barata. Cargándolas una
// vez, quedan.
export function ModalMinimo({ tarjeta, comprobantes = [], fmt, onGuardar, onClose }) {
  const mo = tarjeta.moneda || 'ARS'
  const [mes, setMes] = useState(hoyMes())
  const [saving, setSaving] = useState(false)

  const guardado = financiacionDe(tarjeta, mes)
  // v2.394.0: los campos arrancan CON lo que ya está guardado. Dejarlos vacíos
  // y llenarlos desde el efecto hacía que al abrir se viera un instante en
  // blanco, como si no hubiera nada cargado.
  const inicial = (mesKey) => {
    const f = financiacionDe(tarjeta, mesKey)
    const m = pagoMinimoDe(tarjeta, mesKey)
    return { minimo: m > 0 ? String(m) : '',
             tna: f?.tna > 0 ? String(f.tna) : '',
             cft: f?.cft > 0 ? String(f.cft) : '' }
  }
  const [minimo, setMinimo] = useState(() => inicial(hoyMes()).minimo)
  const [tna,    setTna   ] = useState(() => inicial(hoyMes()).tna)
  const [cft,    setCft   ] = useState(() => inicial(hoyMes()).cft)

  // Al cambiar de mes se relee lo guardado: cada resumen tiene su mínimo y
  // —con las tasas moviéndose como se mueven— también su tasa.
  useEffect(() => {
    const m = pagoMinimoDe(tarjeta, mes)
    const f = financiacionDe(tarjeta, mes)
    setMinimo(m > 0 ? String(m) : '')
    setTna(f?.tna > 0 ? String(f.tna) : '')
    setCft(f?.cft > 0 ? String(f.cft) : '')
  }, [mes, tarjeta])

  // El total del resumen de ese mes: es contra esto que el mínimo tiene sentido
  const total = useMemo(() => {
    const cuotas = (comprobantes || [])
      .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
      .flatMap(c => cuotasDelGasto(c, tarjeta))
      .filter(q => q.mesVence === mes)
      .reduce((s, q) => s + q.montoCuota, 0)
    const credito = creditosDelResumen(comprobantes, tarjeta.id, mes).total
    return Math.round(Math.max(0, cuotas - credito) * 100) / 100
  }, [comprobantes, tarjeta, mes])

  const min = Number(minimo) || 0
  const fin = { minimo: min, tna: Number(tna) || 0, cft: Number(cft) || 0,
                tem: guardado?.tem || 0, tea: guardado?.tea || 0,
                tnaPunitoria: guardado?.tnaPunitoria || 0,
                saldoFinanciado: guardado?.saldoFinanciado || 0, interes: 0 }
  const costo = costoDelMinimo({ total, minimo: min, fin })
  const pctDelTotal = total > 0 && min > 0 ? Math.round((min / total) * 100) : 0

  const guardar = async () => {
    setSaving(true)
    try {
      await onGuardar?.(tarjeta, mes, { minimo: min, tna: Number(tna) || 0, cft: Number(cft) || 0 })
      onClose()
    } catch (e) { console.error(e) } finally { setSaving(false) }
  }

  return (
    <ModalBase titulo="🏦 Pago mínimo del resumen"
               sub={`${tarjeta.icono || '💳'} ${tarjeta.nombre}`}
               color="from-orange-500 to-rose-600" onClose={onClose}>

      <div>
        <label className="label">¿De qué resumen?</label>
        <select className="input" value={mes} onChange={(e) => setMes(e.target.value)}>
          {[3, 2, 1, 0, -1].map(i => {
            const k = sumarMeses(hoyMes(), -i)
            return (
              <option key={k} value={k}>
                {mesLabel(k)}{k === hoyMes() ? ' · el de ahora' : ''}
                {pagoMinimoDe(tarjeta, k) > 0 ? ' ✓' : ''}
              </option>
            )
          })}
        </select>
        <p className="text-aux text-gray-500 mt-1">
          {total > 0
            ? <>Ese resumen te da <strong>{fmt(total, mo)}</strong> en total.</>
            : 'No hay cuotas venciendo en ese mes todavía.'}
        </p>
      </div>

      <div>
        <label className="label">🏦 Pago mínimo (lo dice el resumen)</label>
        <input type="number" step="0.01" className="input" value={minimo} inputMode="decimal"
               onChange={(e) => setMinimo(e.target.value)}
               placeholder="El importe que figura como pago mínimo" />
        {pctDelTotal > 0 && (
          <p className="text-aux text-gray-500 mt-1">
            Es el <strong>{pctDelTotal}%</strong> del resumen.
          </p>
        )}
      </div>

      {/* Las tasas: son el precio de elegir el mínimo. Opcionales, porque no
          todo resumen las trae legibles, pero sin ellas no hay costo que mostrar. */}
      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
        <div>
          <p className="text-aux font-semibold text-gray-800">📈 Tasas de financiación</p>
          <p className="text-aux text-gray-600 leading-relaxed mt-0.5">
            Están al pie del resumen, en letra chica. En los del Banco Nación figuran como
            <strong> T.N.A.</strong> y <strong>C.F.T.E.A.</strong> Si analizás el PDF con la IA
            las cargo sola; esto es para cuando el resumen no se deja leer.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">TNA %</label>
            <input type="number" step="0.01" className="input" value={tna} inputMode="decimal"
                   onChange={(e) => setTna(e.target.value)} placeholder="94,50" />
          </div>
          <div>
            <label className="label">CFT anual %</label>
            <input type="number" step="0.01" className="input" value={cft} inputMode="decimal"
                   onChange={(e) => setCft(e.target.value)} placeholder="152,30" />
          </div>
        </div>
        <p className="text-nota text-gray-500">
          La TNA es la que se usa para la cuenta. El CFT es informativo: incluye impuestos y
          es el número real con el que comparar contra un préstamo.
        </p>
      </div>

      {/* Para qué sirve todo esto: qué te sale pagar el mínimo */}
      {costo && !costo.sinTasa ? (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
          <p className="text-cuerpo font-semibold text-rose-900">🔻 Pagar el mínimo te sale</p>
          <p className="text-2xl font-bold text-rose-700 mt-0.5">{fmt(costo.costo, mo)}</p>
          <p className="text-aux text-rose-800 leading-relaxed mt-1">
            Dejás <strong>{fmt(costo.financiado, mo)}</strong> financiados y en el próximo resumen
            te aparecen {fmt(costo.interes, mo)} de interés más {fmt(costo.iva, mo)} de IVA — un{' '}
            <strong>{costo.pctMensual.toLocaleString('es-AR')}% en un mes</strong>.
          </p>
          <p className="text-nota text-rose-700 mt-1">
            No incluye punitorios: esos son por pagar tarde, no por financiar.
          </p>
        </div>
      ) : costo ? (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
          <p className="text-aux text-amber-900 leading-relaxed">
            Dejarías <strong>{fmt(costo.financiado, mo)}</strong> financiados. Cargá la TNA de
            arriba y te digo cuánto te va a costar.
          </p>
        </div>
      ) : min > 0 && total > 0 && min >= total ? (
        <p className="text-aux text-emerald-700">
          ✅ El mínimo cubre todo el resumen: no hay nada que financiar.
        </p>
      ) : null}

      <button onClick={guardar} disabled={saving}
              className="btn-primary w-full justify-center disabled:opacity-50">
        {saving ? 'Guardando…' : 'Guardar'}
      </button>
      <p className="text-aux text-gray-500 leading-relaxed">
        Con esto cargado, en 📊 Resumen → 🗓️ Plan del mes podés elegir 🔻 Pago mínimo para esta tarjeta
        y ver el costo al lado, en vez de tener que escribir el importe a mano.
      </p>
    </ModalBase>
  )
}
