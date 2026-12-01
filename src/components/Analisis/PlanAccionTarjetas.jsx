// src/components/Analisis/PlanAccionTarjetas.jsx
// v2.373.0: 🎯 PLAN DE ACCIÓN — la pestaña que contesta "¿y entonces qué hago?".
//
// El resto del Panorama describe: cuánto pagás, cómo viene la curva, cuánto es
// refinanciación. Describir está bien para entender, pero no mueve la aguja.
// Acá se cruzan las tres cosas —lo que ya está comprometido mes a mes, lo que se
// libera y lo que estás pagando de más por refinanciar— y sale una lista de
// cosas para hacer, con nombre, mes y monto.
//
// Todo se calcula de lo que ya está cargado: no hay proyección de gastos
// futuros. Si un dato falta (el ingreso del hogar, el interés de un plan), la
// recomendación que lo necesitaba no aparece y se dice qué hay que cargar.

import { useMemo, useState } from 'react'
import { useCuentas }    from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { formatMonto } from '../../utils/dinero'
import { contribucionSobrante } from '../../utils/flujo'
// v2.376.0: el ingreso sale del MISMO cálculo que usa 🧭 Qué hacer. Antes acá
// se usaba `ingresoMensualPromedio` y allá `diagnostico()`: dos promedios
// parecidos pero no idénticos, con lo cual las dos pantallas podían mostrar
// porcentajes distintos de la misma plata.
import { diagnostico } from '../../utils/recomendaciones'
import { planDeAccion } from '../../utils/planTarjetas'
import BloqueFinanciacion from './BloqueFinanciacion' // v2.489.0
import { cuotasDelGasto, esRefiPlan, esCargoFinanciero } from '../../utils/tarjetas'
import { useHogar } from '../../context/HogarContext' // v2.658.0
import { guardarObjetivoTarjetas } from '../../services/hogarService' // v2.658.0
import { hoyMesKey, mesCortoKey } from '../../utils/fechasMes' // v2.667.0: era una copia local

// v2.658.0: el objetivo se mudó a `hogar.objetivoTarjetas`. Esta clave queda
// SOLO para leer lo que haya quedado en un dispositivo y no perderlo.
const KEY_OBJETIVO = 'gf_objetivo_tarjetas'
const leerObjetivoViejo = () => {
  try { return localStorage.getItem(KEY_OBJETIVO) || null } catch { return null }
}
const ALTO_BARRA = 96   // px de la barra más alta del gráfico
const MESES = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
               'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const mesLargo = (k) => {
  const [a, m] = String(k).split('-')
  return `${MESES[Number(m)] || m} de ${a}`
}
const mesCorto = (k) => mesCortoKey(k, { anio: true })
// Los colores de cada tipo de consejo. Un rol, un color: rose es lo urgente,
// amber lo que hay que cuidar, emerald lo que ya viene bien.
const ESTILO_TIPO = {
  atacar:      { caja: 'bg-rose-50 border-rose-200',       texto: 'text-rose-800' },
  compras:     { caja: 'bg-amber-50 border-amber-200',     texto: 'text-amber-900' },
  objetivo:    { caja: 'bg-brand-50 border-brand-200',     texto: 'text-brand-800' },
  esperar:     { caja: 'bg-emerald-50 border-emerald-200', texto: 'text-emerald-800' },
  diagnostico: { caja: 'bg-gray-50 border-gray-200',       texto: 'text-gray-700' },
  falta:       { caja: 'bg-blue-50 border-blue-100',       texto: 'text-blue-900' },
}

export default function PlanAccionTarjetas() {
  const { cuentas } = useCuentas()
  const dir = useDirectorio()
  const { oculto } = useOcultarSaldos()
  const comprobantes = dir?.comprobantes || []
  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const fmt = (m) => oculto ? enmascarar(formatMonto(m)) : formatMonto(m)

  // ⚠️ v2.658.0: EL OBJETIVO VIVE EN EL HOGAR.
  //
  // Estaba en `localStorage.gf_objetivo_tarjetas`, y lo leen DOS pantallas —
  // esta lo escribe y el Tablero lo lee—. En un dispositivo eso significaba que
  // poniéndolo en la compu, el tablero del teléfono mostraba otro número: dos
  // pantallas de la misma app contestando distinto sobre la misma decisión.
  // Y un objetivo de pago no es una preferencia de pantalla, es una decisión
  // del hogar.
  // ⚠️ `|| {}`: `useHogar` devuelve `useContext(...)`, que es `null` sin
  // proveedor, y ahí el destructuring tira abajo la pantalla entera. Acá el
  // hogar es una lectura OPCIONAL —el objetivo tiene respaldo— así que no
  // puede ser el motivo de que no se dibuje nada.
  const { hogar, setHogar } = useHogar() || {}
  const [objetivoTxt, setObjetivoTxt] = useState(
    // El valor viejo del dispositivo se toma como respaldo para no perder el
    // número que ya estaba puesto. La primera edición lo manda al hogar.
    () => String(hogar?.objetivoTarjetas ?? leerObjetivoViejo() ?? ''))
  const objetivo = Math.max(Number(String(objetivoTxt).replace(/[^\d.]/g, '')) || 0, 0)
  const guardarObjetivo = async (v) => {
    setObjetivoTxt(v)
    if (!hogar?.id) return
    const n = Math.max(Number(String(v).replace(/[^\d.]/g, '')) || 0, 0)
    const previo = hogar.objetivoTarjetas
    setHogar(h => ({ ...(h || {}), objetivoTarjetas: n }))
    try { await guardarObjetivoTarjetas(hogar.id, n) }
    catch (e) {
      setHogar(h => ({ ...(h || {}), objetivoTarjetas: previo }))
      console.error('No pude guardar el objetivo:', e)
    }
  }

  const ingreso = useMemo(
    () => diagnostico(comprobantes, { contribucion: contribucionSobrante, mesActual: hoyMesKey() }),
    [comprobantes])

  const plan = useMemo(() => planDeAccion({
    tarjetas, comprobantes,
    cuotasDe: (c, t) => cuotasDelGasto(c, t),
    esRefi: esRefiPlan,
    esCargo: esCargoFinanciero,
    mesActual: hoyMesKey(),
    ingresoMensual: ingreso.entra,
    objetivo,
    fmt, mesLabel: mesLargo,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [tarjetas, comprobantes, ingreso.entra, objetivo, oculto])

  if (!tarjetas.length || !plan.meses.length) {
    return (
      <div className="card p-8 text-center">
        <div className="text-4xl mb-2">🎯</div>
        <p className="text-cuerpo font-semibold text-gray-700">Todavía no hay nada que planificar</p>
        <p className="text-aux text-gray-500 mt-1 leading-relaxed max-w-sm mx-auto">
          Cuando las tarjetas tengan cuotas cargadas, acá vas a ver qué hacer para que pesen menos:
          en qué mes no comprar, qué plan conviene cancelar primero y cuánto se libera solo.
        </p>
      </div>
    )
  }

  const maxMes = Math.max(...plan.proximos.map(m => m.total), objetivo, 1)

  return (
    <div className="space-y-4">
      {/* El diagnóstico, en tres números */}
      <div className="card p-4 bg-gradient-to-br from-slate-700 to-slate-900 text-white border-none">
        <p className="text-aux uppercase tracking-wide opacity-70">Pagás por mes en tarjetas</p>
        <p className="text-3xl font-bold mt-0.5">{fmt(plan.esteMes?.total || 0)}</p>
        {plan.pctIngresoEsteMes !== null && (
          <p className={`text-aux mt-1 ${
            plan.pctIngresoEsteMes >= 40 ? 'text-rose-300'
              : plan.pctIngresoEsteMes >= 25 ? 'text-amber-200' : 'text-emerald-300'}`}>
            El {plan.pctIngresoEsteMes}% de lo que entra por mes
            {plan.pctIngresoEsteMes >= 40 && ' — es mucho'}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-white/15">
          <div>
            <p className="text-nota opacity-65">Comprometido en total</p>
            <p className="text-cuerpo font-bold">{fmt(plan.comprometidoTotal)}</p>
          </div>
          <div>
            <p className="text-nota opacity-65">Última cuota</p>
            <p className="text-cuerpo font-bold capitalize">{plan.libreEn ? mesLargo(plan.libreEn) : '—'}</p>
          </div>
        </div>
      </div>

      {/* El objetivo: es lo que convierte la lista en un plan */}
      <div className="card p-4">
        <label className="label">🏁 Mi techo: no quiero pagar más de… por mes</label>
        <div className="flex gap-2">
          <input type="number" inputMode="decimal" className="input" value={objetivoTxt}
                 onChange={(e) => guardarObjetivo(e.target.value)} placeholder="0" />
          {objetivo > 0 && (
            <button onClick={() => guardarObjetivo('')}
                    className="btn-secondary px-3 text-aux whitespace-nowrap">Quitar</button>
          )}
        </div>
        <p className="text-aux text-gray-500 mt-1.5 leading-relaxed">
          Poné un número y el plan se arma alrededor de él: cuánto te falta bajar, en qué mes llegás
          solo y cuánto podés gastar este ciclo sin romperlo. Queda guardado en este dispositivo.
        </p>
        {ingreso.entra > 0 && objetivo === 0 && (
          <p className="text-aux text-gray-500 mt-1.5 leading-relaxed">
            💡 Una referencia sana: no más del 25% de lo que entra. Con tu promedio de los últimos
            {' '}{ingreso.meses} meses serían <strong className="text-gray-700">{fmt(ingreso.entra * 0.25)}</strong>.
          </p>
        )}
      </div>

      {/* Los meses que vienen, con la línea del objetivo */}
      <div className="card p-4">
        <p className="text-cuerpo font-semibold text-gray-800">Lo que ya está comprometido</p>
        <p className="text-aux text-gray-500 mb-3 leading-relaxed">
          Cuotas ya cargadas de todas las tarjetas. Nada de esto depende de lo que compres de acá en
          adelante: lo que compres se suma <em>arriba</em> de estas barras.
        </p>
        {/* v2.374.0: la altura va en PÍXELES, no en %. Un alto porcentual necesita
            que el padre tenga altura definida, y acá el padre es un flex item de
            altura automática: las barras salían de 0px y el gráfico se veía
            vacío, con los números flotando sobre la nada. */}
        <div className="flex items-end gap-1" style={{ minHeight: `${ALTO_BARRA}px` }}>
          {plan.proximos.map(m => {
            const alto = m.total > 0
              ? Math.max(4, Math.round((m.total / maxMes) * ALTO_BARRA))
              : 2
            const pasa = objetivo > 0 && m.total > objetivo
            const esPico = plan.pico && m.mes === plan.pico.mes
            return (
              <div key={m.mes} className="flex-1 min-w-0 flex flex-col justify-end items-center gap-1">
                <span className="text-nota text-gray-500 truncate w-full text-center">
                  {m.total > 0 ? Math.round(m.total / 1000) + 'k' : ''}
                </span>
                <div className={`w-full rounded-t ${
                       m.total === 0 ? 'bg-gray-200'
                         : pasa ? 'bg-rose-400' : esPico ? 'bg-amber-400' : 'bg-brand-400'}`}
                     style={{ height: `${alto}px` }}
                     title={`${mesLargo(m.mes)}: ${fmt(m.total)}`} />
              </div>
            )
          })}
        </div>
        {/* La línea del techo, para leer de un vistazo cuáles se pasan */}
        {objetivo > 0 && maxMes > 0 && (
          <div className="relative" style={{ height: 0 }}>
            <div className="absolute left-0 right-0 border-t-2 border-dashed border-rose-400/70"
                 style={{ bottom: `${Math.round((objetivo / maxMes) * ALTO_BARRA)}px` }}>
              <span className="absolute right-0 -top-4 text-nota text-rose-600 bg-white/90 px-1 rounded">
                techo {fmt(objetivo)}
              </span>
            </div>
          </div>
        )}
        <div className="flex gap-1 mt-1">
          {plan.proximos.map(m => (
            <span key={m.mes} className="flex-1 min-w-0 text-nota text-gray-500 text-center truncate">
              {mesCorto(m.mes)}
            </span>
          ))}
        </div>
        {objetivo > 0 && (
          <p className="text-aux text-gray-500 mt-2 leading-relaxed">
            En <span className="text-rose-700 font-semibold">rojo</span>, los meses que se pasan de
            tu techo de {fmt(objetivo)}. En <span className="text-amber-700 font-semibold">ámbar</span>,
            el más pesado.
          </p>
        )}
      </div>

      {/* El plan propiamente dicho */}
      <div className="space-y-2">
        <p className="text-cuerpo font-semibold text-gray-800">
          🎯 Qué hacer ({plan.recomendaciones.length})
        </p>
        {plan.recomendaciones.map((r, i) => {
          const est = ESTILO_TIPO[r.tipo] || ESTILO_TIPO.diagnostico
          return (
            <div key={r.id} className={`p-3 rounded-xl border ${est.caja}`}>
              <div className="flex items-start gap-2.5">
                <span className="text-titulo leading-none flex-shrink-0 mt-0.5">{r.icono}</span>
                <div className="min-w-0">
                  <p className={`text-cuerpo font-semibold ${est.texto}`}>
                    <span className="opacity-60">{i + 1}.</span> {r.titulo}
                  </p>
                  <p className="text-aux text-gray-600 leading-relaxed mt-1">{r.detalle}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {plan.planes.length > 0 && (
        <div className="card p-4">
          <p className="text-cuerpo font-semibold text-gray-800">💸 Si cancelaras todas las refinanciaciones</p>
          <div className="flex items-end justify-between gap-3 mt-2">
            <div>
              <p className="text-nota uppercase text-gray-500">Ponés</p>
              <p className="text-titulo font-bold text-gray-900">{fmt(plan.ponerParaAhorrar)}</p>
            </div>
            <div className="text-right">
              <p className="text-nota uppercase text-gray-500">Te ahorrás</p>
              <p className="text-titulo font-bold text-emerald-700">{fmt(plan.ahorroPosible)}</p>
            </div>
          </div>
          <p className="text-aux text-gray-500 mt-2 leading-relaxed">
            Son {plan.planes.length} {plan.planes.length === 1 ? 'plan activo' : 'planes activos'} entre
            todas las tarjetas. El orden para atacarlos, uno por uno, está en cada tarjeta:
            ⋯ Más → 🍊 Refinanciaciones → ⚔️ Atacar.
          </p>
        </div>
      )}

      {/* v2.489.0: lo que era la solapa 🎯 Financio. Acá abajo, porque contesta
          la misma pregunta que esta pantalla —qué conviene hacer— desde la
          otra punta: de qué están hechas las cuotas que vienen y cuánto de eso
          era evitable. */}
      <BloqueFinanciacion />

      <p className="text-aux text-gray-500 leading-relaxed">
        Todo sale de las cuotas ya cargadas y de los intereses que declaraste. No hay ninguna
        proyección de gastos futuros: si el mes que viene comprás algo en cuotas, todo esto empeora
        exactamente en lo que compres. Esa es, justamente, la idea.
      </p>
    </div>
  )
}
