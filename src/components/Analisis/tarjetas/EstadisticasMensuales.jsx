// src/components/Analisis/tarjetas/EstadisticasMensuales.jsx
//
// v2.545.0: LOS RESÚMENES, MES A MES, CON TODO.
//
// "Estadísticas en base a todos los datos, de un mes a otro, bien completas."
//
// El modal contestaba una cosa —qué hay que pagar en el mes que estás mirando—
// y para comparar había que ir mes por mes con la flecha, anotando. Acá están
// los mismos números de siempre, uno abajo del otro, para recorrer la columna
// con el ojo.
//
// ⚠️ Los números salen de `estadisticasMensuales`, que a su vez no calcula
// nada nuevo: reusa `desgloseResumen`, `planesDelResumen`, `creditosDelResumen`
// y `serieDeTarjetas`. Si acá diera distinto que en la card, una de las dos
// miente.
import { useMemo, useState } from 'react'
import { estadisticasMensuales } from '../../../utils/estadisticasTarjetas'
import { serieDeTarjetas, conclusionesDeEvolucion } from '../../../utils/evolucionTarjetas'
import { hoyMes, mesLabel } from '../../../utils/tarjetas'
import { mesCortoKey } from '../../../utils/fechasMes' // v2.831.0

const mesCorto = (m) => mesCortoKey(m, { anio: true })

/** La variación contra el mes anterior, con el color del que sube o baja. */
function Delta({ pct }) {
  if (pct === null || pct === undefined) {
    return <span className="text-nota text-gray-400" title="El mes anterior no tuvo resumen: no hay contra qué comparar">—</span>
  }
  if (pct === 0) return <span className="text-nota text-gray-500">=</span>
  return (
    <span className={`text-nota font-semibold ${pct > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
      {pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%
    </span>
  )
}

export default function EstadisticasMensuales({ tarjetas = [], comprobantes = [], fmt, moneda = 'ARS' }) {
  // 6 meses es lo que se lee de un vistazo; 12 es para mirar el año.
  const [meses, setMeses] = useState(6)
  const { meses: filas, resumen } = useMemo(
    () => estadisticasMensuales(tarjetas, comprobantes, { meses, hasta: hoyMes() }),
    [tarjetas, comprobantes, meses])
  const conclusiones = useMemo(() => conclusionesDeEvolucion(
    serieDeTarjetas(tarjetas, comprobantes, { meses, hasta: hoyMes() })),
    [tarjetas, comprobantes, meses])

  if (resumen.conDato === 0) {
    return (
      <div className="py-6 text-center">
        <div className="text-3xl mb-2">📈</div>
        <p className="text-cuerpo font-semibold text-gray-700">Todavía no hay resúmenes para comparar</p>
        <p className="text-aux text-gray-500 mt-1">Con dos meses cargados esto empieza a tener sentido.</p>
      </div>
    )
  }

  return (
    <>
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        {[6, 12].map(n => (
          <button key={n} type="button" onClick={() => setMeses(n)}
                  className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                    meses === n ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}>últimos {n} meses</button>
        ))}
      </div>

      {/* Los cuatro números que contestan "¿cómo vengo?" */}
      <div className="grid grid-cols-2 gap-2">
        <div className="p-3 rounded-xl bg-gray-900 text-white">
          <p className="text-nota uppercase opacity-70">Promedio por resumen</p>
          <p className="text-titulo font-bold mt-0.5">{fmt(resumen.promedio, moneda)}</p>
          {resumen.contraPromedio !== null && (
            <p className={`text-nota mt-0.5 ${resumen.contraPromedio > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
              {/* v2.842.0: también la diferencia en plata, como en el resto de la app */}
              este mes {resumen.contraPromedio > 0 ? '▲' : '▼'} {Math.abs(resumen.contraPromedio)}%
              {resumen.ultimo && <strong className="font-semibold" data-chip-monto> · {resumen.ultimo.total > resumen.promPrevios ? '+' : '-'}{fmt(Math.round(Math.abs(resumen.ultimo.total - resumen.promPrevios)), moneda).replace(/,00$/, '')}</strong>} vs el promedio
            </p>
          )}
        </div>
        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
          <p className="text-nota uppercase text-gray-500">El más caro</p>
          <p className="text-titulo font-bold text-gray-900 mt-0.5">
            {resumen.pico ? fmt(resumen.pico.total, moneda) : '—'}
          </p>
          <p className="text-nota text-gray-500 mt-0.5 capitalize">
            {resumen.pico ? mesLabel(resumen.pico.mes) : ''}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
          <p className="text-nota uppercase text-emerald-700">Se te liberó / liberará</p>
          <p className="text-titulo font-bold text-emerald-900 mt-0.5">{fmt(resumen.libera, moneda)}</p>
          <p className="text-nota text-emerald-800 mt-0.5">
            por mes, de {resumen.terminadas} {resumen.terminadas === 1 ? 'cuota que termina' : 'cuotas que terminan'}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
          <p className="text-nota uppercase text-rose-700">Costo financiero</p>
          <p className="text-titulo font-bold text-rose-900 mt-0.5">{fmt(resumen.costo, moneda)}</p>
          <p className="text-nota text-rose-800 mt-0.5">
            {resumen.pctCosto}% de todo lo que pagaste — intereses, IVA, sellos y punitorios
          </p>
        </div>
      </div>

      {conclusiones.length > 0 && (
        <div className="space-y-1.5">
          {conclusiones.map(c => (
            <p key={c.id} className={`text-aux leading-relaxed p-2.5 rounded-lg border ${
              c.nivel === 'bien' ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : c.nivel === 'mal' ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
              {c.nivel === 'bien' ? '✅' : c.nivel === 'mal' ? '⚠️' : '💡'} {c.texto}
            </p>
          ))}
        </div>
      )}

      {/* La tabla. Es ancha a propósito —son muchas columnas— y scrollea solo
          adentro de su caja, nunca la página. */}
      <div className="-mx-5 sm:mx-0 overflow-x-auto scroll-lista">
        <table className="w-full text-aux border-collapse min-w-[560px]">
          <thead>
            <tr className="text-gray-500">
              <th className="sticky left-0 bg-white text-left font-semibold px-3 py-2 border-b border-gray-200 z-10">Mes</th>
              <th className="text-right font-semibold px-2 py-2 border-b border-gray-200">A pagar</th>
              <th className="text-right font-semibold px-2 py-2 border-b border-gray-200">vs mes ant.</th>
              <th className="text-right font-semibold px-2 py-2 border-b border-gray-200 whitespace-nowrap">🧾 1 pago</th>
              <th className="text-right font-semibold px-2 py-2 border-b border-gray-200 whitespace-nowrap">💳 En cuotas</th>
              <th className="text-right font-semibold px-2 py-2 border-b border-gray-200 whitespace-nowrap">🏦 Cargos</th>
              <th className="text-right font-semibold px-2 py-2 border-b border-gray-200 whitespace-nowrap">🔚 Terminan</th>
              <th className="text-right font-semibold px-3 py-2 border-b border-gray-200 whitespace-nowrap">🔓 Libera</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(f => (
              <tr key={f.mes} className={`border-b border-gray-100 ${f.esUltimo ? 'bg-brand-50/60' : ''}`}>
                <td className={`sticky left-0 px-3 py-2 font-semibold text-gray-800 whitespace-nowrap z-10 ${
                  f.esUltimo ? 'bg-brand-50' : 'bg-white'}`}>
                  {mesCorto(f.mes)}
                  <span className="block text-nota font-normal text-gray-500">
                    {f.cant} {f.cant === 1 ? 'cuota' : 'cuotas'}
                  </span>
                </td>
                <td className="text-right px-2 py-2 font-bold text-gray-900 whitespace-nowrap">
                  {fmt(f.total, moneda)}
                  {f.credito > 0 && (
                    <span className="block text-nota font-normal text-emerald-700">
                      −{fmt(f.credito, moneda)} de créditos
                    </span>
                  )}
                </td>
                <td className="text-right px-2 py-2 whitespace-nowrap"><Delta pct={f.pct} /></td>
                <td className="text-right px-2 py-2 text-gray-700 whitespace-nowrap">
                  {f.unPago.cant > 0 ? fmt(f.unPago.total, moneda) : '—'}
                  {f.unPago.cant > 0 && <span className="block text-nota text-gray-500">{f.unPago.cant}</span>}
                </td>
                <td className="text-right px-2 py-2 text-gray-700 whitespace-nowrap">
                  {f.enCuotas.cant > 0 ? fmt(f.enCuotas.total, moneda) : '—'}
                  {f.enCuotas.cant > 0 && <span className="block text-nota text-gray-500">{f.enCuotas.cant}</span>}
                </td>
                <td className="text-right px-2 py-2 whitespace-nowrap">
                  {f.costo > 0
                    ? <span className="text-rose-700 font-medium">{fmt(f.costo, moneda)}</span>
                    : <span className="text-gray-400">—</span>}
                </td>
                <td className="text-right px-2 py-2 text-gray-700 whitespace-nowrap">
                  {f.terminan.cantidad > 0 ? f.terminan.cantidad : '—'}
                </td>
                <td className="text-right px-3 py-2 whitespace-nowrap">
                  {f.terminan.libera > 0
                    ? <span className="text-emerald-700 font-semibold">{fmt(f.terminan.libera, moneda)}</span>
                    : <span className="text-gray-400">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-nota text-gray-500 leading-relaxed">
        🔚 <strong>Terminan</strong>: cuotas que se saldan en ese resumen (la última de un plan, o una
        compra de 1 pago). 🔓 <strong>Libera</strong>: de eso, la cuota mensual que dejás de pagar el
        mes siguiente — una compra de 1 pago no libera nada, porque no venía saliendo todos los meses.
      </p>
      <p className="text-nota text-gray-500 leading-relaxed">
        ⚠️ Lo que <strong>comprás</strong> un mes y lo que <strong>pagás</strong> ese mes son dos
        cosas: una compra en 6 cuotas entra entera el día que la hacés y sale de a pedazos los seis
        meses siguientes. Esta tabla mira lo que hay que PAGAR.
      </p>
    </>
  )
}
