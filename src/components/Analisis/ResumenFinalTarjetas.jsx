// src/components/Analisis/ResumenFinalTarjetas.jsx
// v2.53.0: RESUMEN FINAL — todas las compras del mes con tarjeta, juntas,
// separadas por tarjeta y con el desglose por plan de cuotas arriba.
// Navegable mes a mes: la foto completa de cuánto se gastó con tarjeta.
//
// v2.245.0: dos formas de contar "este mes", porque son dos preguntas
// distintas y las dos son legítimas:
//   · 'compra'  → ¿cuánto GASTÉ este mes? Por la fecha de la compra (mes
//                 calendario). Un gasto en cuotas cuenta ENTERO el día que
//                 se hizo, aunque se termine de pagar meses después.
//   · 'resumen' → ¿cuánto me van a COBRAR? Por el PERÍODO de facturación de
//                 cada tarjeta (su día de cierre). Acá un gasto en cuotas
//                 cuenta solo por la CUOTA que vence ese resumen — el mismo
//                 criterio que "A pagar ahora" en cada tarjeta.
// Como cada tarjeta puede cerrar un día distinto, en modo 'resumen' el
// "mes" no es la misma ventana de fechas para todas: se aclara al lado de
// cada una.
import { useState, useMemo } from 'react'
import { useCuentas }    from '../../context/CuentasContext'
import { useHogar }      from '../../context/HogarContext'   // v2.538.0: los colores de plan del hogar
import { useDirectorio } from '../../context/DirectorioContext'
import { useCategorias } from '../../context/CategoriasContext' // v2.490.0
import { formatMonto }   from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import {
  ESTILOS_PLAN, grupoDeCuota, colorDeGrupo, coloresPlanDelHogar, labelDeGrupo, ordenDeGrupo,
  cuotasDelGasto, fechasResumen,
} from '../../utils/tarjetas'
import { consumoConTarjeta } from '../../utils/tarjetaFinalidad' // v2.490.0
import ConsumoAnalisis from './ConsumoAnalisis' // v2.490.0

const hoyMes = () => {
  const h = new Date()
  return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`
}
const sumarMeses = (mesKey, n) => {
  const [y, m] = mesKey.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const mesLabel = (key) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
}
const fmtDia = (d) => d ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}` : '—'
// v2.243.0: el nombre del grupo, sin la cantidad (para el chip "Filtrando X")
const nombreGrupo = (g) => g === 'cargo' ? '🏦 Intereses y cargos' : g === 1 ? '🧾 1 pago' : `💳 ${g} cuotas`

export default function ResumenFinalTarjetas() {
  // v2.538.0: el mismo plan, del mismo color en toda la app
  const coloresPlan = coloresPlanDelHogar(useHogar()?.hogar)
  const { cuentas } = useCuentas()
  const { categorias } = useCategorias()   // v2.490.0: para nombrar la categoría
  const dir = useDirectorio()
  const { oculto } = useOcultarSaldos()
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)

  const tarjetas = cuentas.filter(c => c.tipo === 'tarjeta_credito')
  const comprobantes = dir?.comprobantes || []

  const [mesOffset, setMesOffset] = useState(0)
  const [filtroPlan, setFiltroPlan] = useState(null) // v2.54.0: tocás un tile de plan y filtra
  const [modo, setModo] = useState('compra') // v2.245.0: 'compra' | 'resumen'
  const mesKey = sumarMeses(hoyMes(), mesOffset)

  const s = useMemo(() => {
    const gastosTarjeta = comprobantes.filter(c =>
      c.tipo === 'pago_tarjeta' && tarjetas.some(t => t.id === c.cuenta_origen_id))

    // v2.245.0: ITEMS a contar, según el modo. Cada item sabe cuánto
    // ATRIBUIRLE a este mes: en 'compra' es el monto entero de la compra; en
    // 'resumen' es solo la CUOTA que vence este período (una compra en 3
    // cuotas aparece en 3 "resúmenes" distintos, una vez en cada uno, con
    // 1/3 del monto cada vez — el mismo criterio que "A pagar ahora").
    let items
    if (modo === 'resumen') {
      // v2.332.0: la tarjeta entera — cuotasDelGasto usa sus cierres y sus resúmenes cerrados
      const cierrePorTarjeta = Object.fromEntries(tarjetas.map(t => [t.id, t]))
      items = gastosTarjeta.flatMap(c =>
        cuotasDelGasto(c, cierrePorTarjeta[c.cuenta_origen_id])
          .filter(q => q.mesVence === mesKey)
          .map(q => ({ comp: c, monto: q.montoCuota, n: q.n, k: q.k })))
    } else {
      items = gastosTarjeta
        .filter(c => String(c.fecha || '').slice(0, 7) === mesKey)
        .map(c => ({ comp: c, monto: Number(c.monto) || 0, n: Math.max(Number(c.cuotas) || 1, 1), k: null }))
    }
    items.sort((a, b) => `${b.comp.fecha || ''} ${b.comp.hora || ''}`.localeCompare(`${a.comp.fecha || ''} ${a.comp.hora || ''}`))

    let total = 0
    const porPlan = {}
    const porTarjeta = {}
    // v2.243.0: la matriz cruzada plan × tarjeta — la tablita que junta todos
    // los gastos, separados por plan de cuotas Y por qué tarjeta los pagó.
    const matriz = {} // { grupo: { porTarjeta: {tid: monto}, total, cant } }
    items.forEach(it => {
      const { comp: c, monto, n } = it
      // nº de cuotas, 'cargo' si es interés/impuesto, 'flex' si es refinanciación
      const g = grupoDeCuota(c, n)
      total += monto
      if (!porPlan[g]) porPlan[g] = { plan: g, total: 0, count: 0 }
      porPlan[g].total += monto
      porPlan[g].count += 1
      const tid = c.cuenta_origen_id
      if (!porTarjeta[tid]) porTarjeta[tid] = { items: [], total: 0 }
      porTarjeta[tid].items.push(it)
      porTarjeta[tid].total += monto

      if (!matriz[g]) matriz[g] = { grupo: g, porTarjeta: {}, total: 0, cant: 0 }
      matriz[g].porTarjeta[tid] = (matriz[g].porTarjeta[tid] || 0) + monto
      matriz[g].total += monto
      matriz[g].cant += 1
    })
    const filas = Object.values(matriz)
      .sort((a, b) => ordenDeGrupo(a.grupo, b.grupo))
    return {
      items, total,
      planes: Object.values(porPlan).sort((a, b) => ordenDeGrupo(a.plan, b.plan)),
      porTarjeta,
      filas,
    }
  }, [comprobantes, tarjetas, mesKey, modo])

  // v2.490.0: el análisis de CONSUMO. Solo tiene sentido en modo 'compra': por
  // resumen lo que se ve son cuotas, y una cuota no tiene categoría propia —
  // la tiene la compra que la generó, que puede ser de hace ocho meses.
  const analisis = useMemo(
    () => consumoConTarjeta(comprobantes, {
      mesKey, tarjetaIds: tarjetas.map(t => t.id),
    }),
    [comprobantes, tarjetas, mesKey])
  const nombreCat = (v) =>
    categorias?.find(c => c.value === v)?.label || v
  const nombreTar = (id) => tarjetas.find(t => t.id === id)?.nombre || 'Tarjeta'

  if (tarjetas.length === 0) {
    return (
      <div className="card p-8 text-center">
        <div className="text-4xl mb-3">🧮</div>
        <p className="text-cuerpo text-gray-500">Creá una tarjeta y registrá gastos para ver el resumen final</p>
      </div>
    )
  }

  const esResumen = modo === 'resumen'

  return (
    <div className="space-y-4">
      {/* v2.245.0: dos preguntas distintas, mismo panel — cuánto GASTÉ vs
          cuánto me van a COBRAR */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        <button onClick={() => setModo('compra')}
                className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                  modo === 'compra' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>📅 Por fecha de compra</button>
        <button onClick={() => setModo('resumen')}
                className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                  modo === 'resumen' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>🧾 Por resumen</button>
      </div>
      <p className="text-aux text-gray-500 -mt-2 px-1">
        {esResumen
          ? 'Lo que va a salir en el resumen de cada tarjeta este período — una compra en cuotas cuenta solo por la CUOTA que vence, no por el total.'
          : 'Lo que se gastó este mes calendario, por la fecha de la compra — una compra en cuotas cuenta ENTERA el día que se hizo.'}
      </p>

      {/* Navegador de meses */}
      <div className="flex items-center justify-between bg-gray-50 rounded-xl p-2.5">
        <button onClick={() => setMesOffset(o => o - 1)}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-600 hover:bg-gray-100">‹</button>
        <div className="text-center">
          <p className="text-cuerpo font-bold text-gray-800 capitalize">🧮 {mesLabel(mesKey)}</p>
          <p className="text-aux text-gray-500">
            {mesOffset === 0 ? 'mes en curso' : mesOffset > 0 ? 'mes futuro' : 'mes pasado'}
            {' · '}{s.items.length} {esResumen
              ? (s.items.length === 1 ? 'vencimiento' : 'vencimientos')
              : (s.items.length === 1 ? 'compra' : 'compras')}
            {esResumen ? ' en este resumen' : ' con tarjeta'}
          </p>
        </div>
        <button onClick={() => setMesOffset(o => o + 1)}
                className="w-8 h-8 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-600 hover:bg-gray-100">›</button>
      </div>

      {/* TILE informativo: total del mes + desglose por plan elegido */}
      <div className="card p-5 bg-gradient-to-br from-brand-600 to-purple-700 text-white border-none">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-aux uppercase tracking-wide opacity-80">
              {esResumen ? '🧾 Sale en el resumen de' : '🛒 Gastado con tarjeta en'} {mesLabel(mesKey).split(' de ')[0]}
            </p>
            <p className="text-3xl font-bold mt-1">{fmt(s.total)}</p>
          </div>
          <span className="text-aux opacity-70">{tarjetas.length} tarjeta{tarjetas.length !== 1 ? 's' : ''}</span>
        </div>
        {s.planes.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/20 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {s.planes.map(p => {
              const pct = s.total ? (p.total / s.total) * 100 : 0
              const activo = filtroPlan === p.plan
              return (
                <button key={p.plan} onClick={() => setFiltroPlan(f => f === p.plan ? null : p.plan)}
                        className={`text-left rounded-xl p-2 border transition-colors ${
                          activo ? 'bg-white/30 border-white/70' : 'bg-white/10 border-white/20 hover:bg-white/20'
                        }`}
                        title="Tocá para filtrar las compras de este plan">
                  <p className="text-aux opacity-80">{labelDeGrupo(p.plan, p.count)}{activo ? ' ✓' : ''}</p>
                  <p className="text-cuerpo font-bold mt-0.5">{fmt(p.total)}</p>
                  <div className="h-1 bg-white/20 rounded-full overflow-hidden mt-1">
                    <div className="h-full bg-white/80 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-aux opacity-60 mt-0.5">{pct.toFixed(0)}% del total</p>
                </button>
              )
            })}
          </div>
        )}
        {filtroPlan && (
          <button onClick={() => setFiltroPlan(null)}
                  className="mt-2 text-aux font-medium bg-white/20 hover:bg-white/30 px-3 py-2 rounded-full transition-colors">
            Filtrando {nombreGrupo(filtroPlan)} · ✕ quitar filtro
          </button>
        )}
      </div>

      {/* v2.490.0: ¿en qué estoy usando las tarjetas? Por finalidad, por
          categoría y por tarjeta. Va después del total y antes del detalle:
          primero cuánto, después en qué, y al final compra por compra.
          Solo en modo compra — por resumen se listan cuotas, y la categoría
          es de la compra que las generó, que puede ser de hace ocho meses. */}
      {!esResumen && s.total > 0 && (
        <ConsumoAnalisis datos={analisis} fmt={fmt}
                         nombreCat={nombreCat} nombreTar={nombreTar} />
      )}


      {/* ─── v2.243.0: LA TABLITA — plan de cuotas × tarjeta ───
          Es el cruce que el tile de arriba no muestra: cuánto de cada plan
          salió de CADA tarjeta. Fila = plan (o "Intereses y cargos"),
          columna = tarjeta, con el total de cada una al pie. Tocar una fila
          filtra el detalle de abajo, igual que los tiles. */}
      {s.filas.length > 0 && (() => {
        const cols = tarjetas
          .filter(t => s.porTarjeta[t.id])
          .sort((a, b) => (s.porTarjeta[b.id]?.total || 0) - (s.porTarjeta[a.id]?.total || 0))
        return (
          <div className="card p-0 overflow-hidden">
            <div className="px-4 pt-3 pb-1">
              <p className="text-aux font-bold text-gray-800">📋 Por plan y por tarjeta</p>
              <p className="text-aux text-gray-500">Tocá una fila para filtrar el detalle de abajo</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-aux border-collapse">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="sticky left-0 bg-white text-left font-semibold text-gray-500 px-4 py-2 whitespace-nowrap">
                      Plan
                    </th>
                    {cols.map(t => {
                      // v2.245.0: en modo resumen, cada tarjeta puede cerrar
                      // un día distinto — se aclara el período de ESTA
                      const f = esResumen
                        ? fechasResumen(mesKey, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesKey])
                        : null
                      return (
                        <th key={t.id} className="text-right font-semibold text-gray-500 px-3 py-2 whitespace-nowrap">
                          {t.icono || '💳'} {t.nombre}
                          {f && (
                            <span className="block text-nota font-normal text-gray-500">
                              {fmtDia(f.desde)}-{fmtDia(f.hasta)}
                            </span>
                          )}
                        </th>
                      )
                    })}
                    <th className="text-right font-bold text-gray-700 px-4 py-2 whitespace-nowrap bg-gray-50">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {s.filas.map(f => {
                    const est = ESTILOS_PLAN[colorDeGrupo(f.grupo, coloresPlan)]
                    const activo = filtroPlan === f.grupo
                    return (
                      <tr key={f.grupo}
                          onClick={() => setFiltroPlan(p => p === f.grupo ? null : f.grupo)}
                          className={`border-b border-gray-50 cursor-pointer transition-colors ${
                            activo ? 'bg-brand-50' : 'hover:bg-gray-50'
                          }`}>
                        <td className={`sticky left-0 px-4 py-2 whitespace-nowrap ${activo ? 'bg-brand-50' : 'bg-white'}`}>
                          <span className={`text-aux font-semibold px-1.5 py-0.5 rounded-full ${est.chip}`}>
                            {labelDeGrupo(f.grupo, f.cant)}
                          </span>
                        </td>
                        {cols.map(t => {
                          const v = f.porTarjeta[t.id]
                          return (
                            <td key={t.id} className="text-right px-3 py-2 whitespace-nowrap">
                              {v ? <span className="font-medium text-gray-800">{fmt(v, t.moneda)}</span>
                                 : <span className="text-gray-400">—</span>}
                            </td>
                          )
                        })}
                        <td className="text-right px-4 py-2 whitespace-nowrap font-bold text-gray-900 bg-gray-50/60">
                          {fmt(f.total)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200">
                    <td className="sticky left-0 bg-white px-4 py-2 font-bold text-gray-700 whitespace-nowrap">
                      Total
                    </td>
                    {cols.map(t => (
                      <td key={t.id} className="text-right px-3 py-2 font-bold text-gray-700 whitespace-nowrap">
                        {fmt(s.porTarjeta[t.id]?.total || 0, t.moneda)}
                      </td>
                    ))}
                    <td className="text-right px-4 py-2 font-bold text-brand-700 whitespace-nowrap bg-gray-50">
                      {fmt(s.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )
      })()}

      {/* Por tarjeta: subtotal + detalle del mes */}
      {s.items.length === 0 ? (
        <div className="card p-8 text-center text-cuerpo text-gray-500">
          {esResumen ? `Nada vence en el resumen de ${mesLabel(mesKey)} 🎉` : `Sin compras con tarjeta en ${mesLabel(mesKey)} 🎉`}
        </div>
      ) : (
        tarjetas
          .filter(t => s.porTarjeta[t.id])
          .map(t => {
            // v2.54.0: si hay filtro de plan activo, mostrar solo esos items
            // v2.243.0: el filtro compara por GRUPO (un cargo financiero no es
            // "1 pago" aunque tenga 1 sola cuota)
            const todos = s.porTarjeta[t.id].items
            const items = filtroPlan
              ? todos.filter(it => grupoDeCuota(it.comp, it.n) === filtroPlan)
              : todos
            const total = items.reduce((s2, it) => s2 + it.monto, 0)
            const f = esResumen
              ? fechasResumen(mesKey, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesKey])
              : null
            return { t, items, total, f }
          })
          .filter(({ items }) => items.length > 0)
          .sort((a, b) => b.total - a.total)
          .map(({ t, items, total, f }) => {
            const pct = s.total ? (total / s.total) * 100 : 0
            return (
              <div key={t.id} className="card overflow-hidden">
                <div className="p-3 text-white flex items-center justify-between"
                     style={{ background: `linear-gradient(135deg, ${t.color || '#334155'} 0%, #0f172a 130%)` }}>
                  <div className="min-w-0">
                    <p className="text-cuerpo font-bold truncate">{t.icono || '💳'} {t.nombre}</p>
                    <p className="text-aux opacity-70">
                      {items.length} {esResumen ? (items.length === 1 ? 'vencimiento' : 'vencimientos') : (items.length === 1 ? 'compra' : 'compras')}
                      {' · '}{pct.toFixed(0)}% del total
                      {/* v2.245.0: el período REAL de esta tarjeta, no el mes calendario */}
                      {f && <> · período {fmtDia(f.desde)} al {fmtDia(f.hasta)}</>}
                    </p>
                  </div>
                  <p className="text-titulo font-bold flex-shrink-0 ml-2">{fmt(total, t.moneda)}</p>
                </div>
                <div className="p-3 space-y-1.5">
                  {items.map(it => {
                    const { comp: c, monto, n, k } = it
                    // v2.243.0: el chip de cada gasto también distingue un
                    // cargo financiero de un consumo real de 1 pago
                    const g = grupoDeCuota(c, n)
                    const est = ESTILOS_PLAN[colorDeGrupo(g, coloresPlan)]
                    return (
                      <div key={`${c.id}-${k ?? 'x'}`} className={`p-2.5 rounded-lg ${est.fondo}`}>
                        <div className="flex items-center gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="text-aux font-medium text-gray-800 truncate">{c.receptor || 'Consumo'}</p>
                              <span className={`text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ${est.chip}`}>
                                {g === 'cargo' ? '🏦 cargo' : n === 1 ? '1 pago' : k ? `${k}/${n}` : `${n}×`}
                              </span>
                            </div>
                            <p className="text-aux text-gray-500">
                              {c.fecha}{c.hora && c.hora !== '00:00' ? ` · ${c.hora} hs` : ''}
                              {c.concepto ? ` · 💬 ${c.concepto}` : ''}
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-aux font-bold text-gray-800">{fmt(monto, t.moneda)}</p>
                            {/* v2.245.0: en modo resumen ya se muestra la cuota; el
                                total de la compra queda como referencia chica */}
                            {n > 1 && (
                              <p className="text-aux text-gray-500">
                                {esResumen ? `total compra ${fmt(Number(c.monto) || 0, t.moneda)}` : `${fmt(monto / n, t.moneda)}/cuota`}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })
      )}

      <p className="text-aux text-gray-500 text-center">
        {esResumen
          ? 'Cada tarjeta cierra el día que tenga configurado — el período de arriba es el de ESA tarjeta, no el mes calendario.'
          : 'Se cuentan las compras por su FECHA (mes calendario). Las de este mes caen en el resumen del mes que viene.'}
      </p>
    </div>
  )
}
