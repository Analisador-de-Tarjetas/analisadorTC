// src/components/Analisis/TarjetasStats.jsx
// v2.47.0: estadísticas de las tarjetas de crédito.
// Cruza los gastos de tarjeta por plan (1 pago / cuotas), categoría,
// comercio (con su descripción) y evolución mensual de compras.
import { useState, useMemo, useRef } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { useCuentas }    from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCategorias } from '../../context/CategoriasContext'
import { formatMonto }   from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { ESTILOS_PLAN, colorDePlan, cuotasDelGasto } from '../../utils/tarjetas'
import EvolucionCompromiso from './EvolucionCompromiso' // v2.491.0
import BotonPDF from '../UI/BotonPDF' // v2.498.0
import { informeEvolucionTarjetas } from '../../utils/pdf/informes/tarjetasEvolucion' // v2.498.0
import { hoyISO } from '../../utils/fechas' // v2.498.0
import { mesCortoKey } from '../../utils/fechasMes' // v2.831.0

const HEX_PLAN = { emerald: '#10b981', blue: '#3b82f6', purple: '#8b5cf6', amber: '#f59e0b', orange: '#f97316', red: '#ef4444', slate: '#64748b' }

// v2.831.0: igual en todos los teléfonos (toLocaleDateString decía 'sep' o 'sept')
const mesLabelDe = (key) => mesCortoKey(key, { anio: true, mayus: true })

const ALCANCES = [
  { id: '3m',   label: '3 meses',  meses: 3 },
  { id: '6m',   label: '6 meses',  meses: 6 },
  { id: '12m',  label: '12 meses', meses: 12 },
  { id: 'todo', label: 'Todo',     meses: 0 },
]

export default function TarjetasStats() {
  const { cuentas } = useCuentas()
  const dir = useDirectorio()
  const { categorias } = useCategorias()
  const { oculto } = useOcultarSaldos()
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)

  const tarjetas = cuentas.filter(c => c.tipo === 'tarjeta_credito')
  const comprobantes = dir?.comprobantes || []

  // v2.499.0: lo que se captura en el modo 🖼️ Pantalla. Envuelve SOLO el
  // contenido —no los filtros ni el botón—: una captura con el propio botón de
  // exportar adentro queda rara, y los filtros ya van escritos en el encabezado.
  const contenido = useRef(null)

  const [tarjetaId, setTarjetaId] = useState('todas')
  const [alcance,   setAlcance  ] = useState('6m')

  const s = useMemo(() => {
    const hoy = new Date()
    const nMeses = ALCANCES.find(a => a.id === alcance)?.meses || 0
    const desde = nMeses > 0
      ? new Date(hoy.getFullYear(), hoy.getMonth() - nMeses + 1, 1)
      : new Date(2000, 0, 1)
    // v2.498.0: la ventana que se usó de verdad, para que el PDF no la vuelva
    // a calcular por su cuenta y termine diciendo otro período que la pantalla.
    const mk = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

    const gastos = comprobantes.filter(c => {
      if (c.tipo !== 'pago_tarjeta') return false
      if (tarjetaId !== 'todas' && c.cuenta_origen_id !== tarjetaId) return false
      if (!tarjetas.some(t => t.id === c.cuenta_origen_id)) return false
      const [y, m, d] = String(c.fecha || '').split('-').map(Number)
      if (!y) return false
      return new Date(y, m - 1, d) >= desde
    })

    let total = 0, totalUnPago = 0, totalCuotas = 0
    const porPlan = {}
    const porCategoria = {}
    const porComercio = {}
    const porMes = {}

    gastos.forEach(c => {
      const monto = Number(c.monto) || 0
      const n = Math.max(Number(c.cuotas) || 1, 1)
      total += monto
      if (n === 1) totalUnPago += monto
      else totalCuotas += monto

      if (!porPlan[n]) porPlan[n] = { plan: n, total: 0, count: 0 }
      porPlan[n].total += monto
      porPlan[n].count += 1

      const cat = c.categoria || 'otro'
      if (!porCategoria[cat]) porCategoria[cat] = { total: 0, count: 0 }
      porCategoria[cat].total += monto
      porCategoria[cat].count += 1

      const nom = (c.receptor || 'Sin comercio').trim()
      if (!porComercio[nom]) porComercio[nom] = { nombre: nom, total: 0, count: 0, conceptos: new Set() }
      porComercio[nom].total += monto
      porComercio[nom].count += 1
      if (c.concepto) porComercio[nom].conceptos.add(c.concepto)

      const mk = String(c.fecha || '').slice(0, 7)
      if (mk.length === 7) {
        if (!porMes[mk]) porMes[mk] = { mes: mk, label: mesLabelDe(mk), unPago: 0, enCuotas: 0 }
        if (n === 1) porMes[mk].unPago += monto
        else porMes[mk].enCuotas += monto
      }
    })

    return {
      desdeKey: nMeses > 0 ? mk(desde) : (Object.keys(porMes).sort()[0] || mk(hoy)),
      hastaKey: mk(hoy),
      nGastos: gastos.length,
      total, totalUnPago, totalCuotas,
      pctCuotas: total ? (totalCuotas / total) * 100 : 0,
      planes: Object.values(porPlan).sort((a, b) => a.plan - b.plan),
      cats: Object.entries(porCategoria)
        .map(([value, v]) => {
          const info = categorias.find(x => x.value === value)
          return { value, ...v, label: info?.label || value, pct: total ? (v.total / total) * 100 : 0 }
        })
        .sort((a, b) => b.total - a.total),
      comercios: Object.values(porComercio)
        .map(c => ({ ...c, conceptos: [...c.conceptos] }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
      serie: Object.values(porMes).sort((a, b) => a.mes.localeCompare(b.mes)),
    }
  }, [comprobantes, tarjetas, tarjetaId, alcance, categorias])

  // v2.51.0: tabla comparativa por mes y por tarjeta — qué vence y qué se compró
  const tablaComparativa = useMemo(() => {
    const hoy = new Date()
    const hoyKey = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
    const nMeses = ALCANCES.find(a => a.id === alcance)?.meses || 24
    const desdeKey = (() => {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - (nMeses - 1), 1)
      return nMeses ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '2000-01'
    })()
    const limiteFuturo = (() => {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() + 12, 1)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    })()

    // Por tarjeta y por mes: vence (cuotas) y comprado (fecha de compra)
    const data = {} // mes -> tarjetaId -> { vence, comprado }
    const asegurar = (mes, tid) => {
      if (!data[mes]) data[mes] = {}
      if (!data[mes][tid]) data[mes][tid] = { vence: 0, comprado: 0 }
      return data[mes][tid]
    }
    // v2.332.0: la tarjeta entera — cuotasDelGasto usa sus cierres y sus resúmenes cerrados
    const cierrePorTarjeta = Object.fromEntries(tarjetas.map(t => [t.id, t]))
    comprobantes.forEach(c => {
      if (c.tipo !== 'pago_tarjeta') return
      if (!tarjetas.some(t => t.id === c.cuenta_origen_id)) return
      const mkCompra = String(c.fecha || '').slice(0, 7)
      if (mkCompra.length === 7 && mkCompra >= desdeKey && mkCompra <= limiteFuturo) {
        asegurar(mkCompra, c.cuenta_origen_id).comprado += Number(c.monto) || 0
      }
      cuotasDelGasto(c, cierrePorTarjeta[c.cuenta_origen_id]).forEach(q => {
        if (q.mesVence >= desdeKey && q.mesVence <= limiteFuturo) {
          asegurar(q.mesVence, c.cuenta_origen_id).vence += q.montoCuota
        }
      })
    })
    const meses = Object.keys(data).sort()
    return { meses, data, hoyKey }
  }, [comprobantes, tarjetas, alcance])

  if (tarjetas.length === 0) {
    return (
      <div className="card p-8 text-center">
        <div className="text-4xl mb-3">📊</div>
        <p className="text-cuerpo text-gray-500">Creá una tarjeta y registrá gastos para ver estadísticas</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setTarjetaId('todas')}
                className={`px-3 py-2 rounded-full text-aux font-medium transition-colors ${
                  tarjetaId === 'todas' ? 'bg-slate-800 text-white' : 'bg-white text-gray-600 border border-gray-200'
                }`}>💳 Todas</button>
        {tarjetas.map(t => (
          <button key={t.id} onClick={() => setTarjetaId(t.id)}
                  className={`px-3 py-2 rounded-full text-aux font-medium transition-colors ${
                    tarjetaId === t.id ? 'text-white' : 'bg-white text-gray-600 border border-gray-200'
                  }`}
                  style={tarjetaId === t.id ? { background: t.color || '#334155' } : {}}>
            {t.icono || '💳'} {t.nombre}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        {ALCANCES.map(a => (
          <button key={a.id} onClick={() => setAlcance(a.id)}
                  className={`px-3 py-2 rounded-full text-aux font-medium transition-colors ${
                    alcance === a.id ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                  }`}>{a.label}</button>
        ))}
      </div>

      {/* v2.498.0: exportar va SIEMPRE debajo de los filtros de la pantalla —
          así el orden se lee solo: elegís qué mirar, y después te lo llevás.
          `armar` es una función: la definición se construye en el click, con
          los filtros puestos en ese momento. */}
      <BotonPDF armar={() => informeEvolucionTarjetas({
        s,
        tarjeta: tarjetaId === 'todas' ? null : tarjetas.find(t => t.id === tarjetaId) || null,
        alcance: {
          label: ALCANCES.find(a => a.id === alcance)?.label || 'Todo',
          desde: s.desdeKey, hasta: s.hastaKey,
        },
        hoy: hoyISO(),
      })} refPantalla={contenido} />

      <div ref={contenido} className="space-y-4">
      {s.nGastos === 0 ? (
        <div className="card p-8 text-center text-cuerpo text-gray-500">Sin gastos de tarjeta en este período</div>
      ) : (
        <>
          {/* KPIs */}
          <div className="card p-4 bg-gradient-to-br from-gray-800 to-gray-900 text-white border-none">
            <p className="text-aux uppercase tracking-widest opacity-70 mb-3">📊 Compras con tarjeta · {ALCANCES.find(a => a.id === alcance)?.label}</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <p className="text-aux opacity-70">Total comprado</p>
                <p className="text-titulo font-bold">{fmt(s.total)}</p>
                <p className="text-aux opacity-60">{s.nGastos} gastos</p>
              </div>
              <div>
                <p className="text-aux opacity-70">🧾 En 1 pago</p>
                <p className="text-titulo font-bold text-emerald-400">{fmt(s.totalUnPago)}</p>
                <p className="text-aux opacity-60">{(100 - s.pctCuotas).toFixed(0)}% del total</p>
              </div>
              <div>
                <p className="text-aux opacity-70">💳 En cuotas</p>
                <p className="text-titulo font-bold text-orange-400">{fmt(s.totalCuotas)}</p>
                <p className="text-aux opacity-60">{s.pctCuotas.toFixed(0)}% del total</p>
              </div>
              <div>
                <p className="text-aux opacity-70">Ticket promedio</p>
                <p className="text-titulo font-bold">{fmt(s.nGastos ? s.total / s.nGastos : 0)}</p>
                <p className="text-aux opacity-60">por compra</p>
              </div>
            </div>
          </div>

          {/* Distribución por plan de cuotas (los colores de siempre) */}
          <div className="card p-5">
            <h3 className="text-cuerpo font-semibold text-gray-800 mb-3">🎨 Por plan de cuotas</h3>
            <div className="space-y-2">
              {s.planes.map(p => {
                const color = colorDePlan(p.plan)
                const est = ESTILOS_PLAN[color]
                const pct = s.total ? (p.total / s.total) * 100 : 0
                return (
                  <div key={p.plan}>
                    <div className="flex items-center justify-between mb-0.5">
                      <span className={`text-aux font-semibold px-2 py-0.5 rounded-full ${est.chip}`}>
                        {p.plan === 1 ? '🧾 1 pago' : `💳 ${p.plan} cuotas`} · {p.count}
                      </span>
                      <p className="text-aux font-semibold text-gray-800">
                        {fmt(p.total)} <span className="text-gray-500 font-normal">· {pct.toFixed(1)}%</span>
                      </p>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: HEX_PLAN[color] }} />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Evolución mensual: 1 pago vs cuotas apiladas */}
          {s.serie.length > 1 && (
            <div className="card p-5">
              <h3 className="text-cuerpo font-semibold text-gray-800 mb-1">📈 Compras por mes</h3>
              <p className="text-aux text-gray-500 mb-3">Cuánto comprás en 1 pago vs en cuotas</p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={s.serie} margin={{ top: 5, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false}
                         tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v) => formatMonto(v)}
                           contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 12 }} />
                  <Bar dataKey="unPago"   stackId="a" name="1 pago"    fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="enCuotas" stackId="a" name="En cuotas" fill="#f97316" radius={[5, 5, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex gap-4 justify-center mt-1 text-aux text-gray-500">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> 1 pago</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> En cuotas</span>
              </div>
            </div>
          )}

          {/* v2.491.0: la otra mitad de Evolución — cuánto había que PAGAR cada
              mes, cuánto era refinanciación y cuánto costó financiarse, más las
              conclusiones. "Compras por mes" dice cuánto se compró; esto dice
              cuánto pesó. */}
          <EvolucionCompromiso tarjetas={tarjetas} comprobantes={comprobantes}
                               meses={ALCANCES.find(a => a.id === alcance)?.meses || 12} />

          {/* v2.491.0: acá vivía "🏷️ Por categoría". Se fue a 🛒 Consumo, que
              es donde se pregunta EN QUÉ se gastó. Acá repetía la misma lectura
              con otra ventana de meses, y el trabajo de Evolución es otro:
              ¿mejoro o empeoro? Regla 27 del rediseño — si la segunda aparición
              no aporta una lectura distinta, no va. */}

          {/* Top comercios con sus descripciones */}
          {s.comercios.length > 0 && (
            <div className="card p-5">
              <h3 className="text-cuerpo font-semibold text-gray-800 mb-1">🏪 Dónde más gastás</h3>
              <p className="text-aux text-gray-500 mb-3">Top comercios, con tus descripciones</p>
              <div className="space-y-2">
                {s.comercios.map((c, i) => {
                  const pct = (c.total / (s.comercios[0].total || 1)) * 100
                  return (
                    <div key={c.nombre}>
                      <div className="flex items-center justify-between mb-0.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-aux font-medium text-gray-700 truncate">{i + 1}. {c.nombre}</p>
                          {c.conceptos.length > 0 && (
                            <p className="text-aux text-gray-500 truncate">💬 {c.conceptos.join(' · ')}</p>
                          )}
                        </div>
                        <p className="text-aux font-semibold text-gray-800 ml-2 flex-shrink-0">
                          {fmt(c.total)} <span className="text-gray-500 font-normal">· {c.count}x</span>
                        </p>
                      </div>
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
      </div>
    </div>
  )
}
