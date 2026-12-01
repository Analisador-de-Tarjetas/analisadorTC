// src/components/Analisis/tarjetas/ModalHistorico.jsx
//
// v2.457.0: el histórico de resúmenes de una tarjeta. Salió de TarjetasSuite.jsx.
import { useMemo, Fragment } from 'react'
import ModalBase from '../../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import { mesCortoKey } from '../../../utils/fechasMes' // v2.831.0
import {
  BLOQUES_RESUMEN,
  historicoMensual,
  cuotasDelGasto,
  hoyMes,
  } from '../../../utils/tarjetas'

export default function ModalHistorico({ tarjeta, comprobantes, fmt, onClose }) {
  const mo = tarjeta.moneda || 'ARS'
  const gastos = useMemo(
    () => (comprobantes || []).filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id),
    [comprobantes, tarjeta.id])

  const h = useMemo(() => historicoMensual(gastos, {
    cuotasDe: cuotasDelGasto, cierreDe: () => tarjeta, mesActual: hoyMes(),
  }), [gastos, tarjeta])

  const mesLbl = (m) => mesCortoKey(m, { anio: true })

  return (
    <ModalBase titulo={`📊 Histórico de ${tarjeta.nombre}`}
               color="from-brand-600 to-purple-700"
               ancho="sm:max-w-2xl lg:max-w-4xl" alto="88dvh" grande
               sub="Cada resumen, de qué estuvo hecho — y los que vienen"
               onClose={onClose}>
      {h.meses.length === 0 ? (
        <div className="py-6 text-center">
          <div className="text-3xl mb-2">📊</div>
          <p className="text-cuerpo font-semibold text-gray-700">Todavía no hay resúmenes para comparar</p>
        </div>
      ) : (
        <>
          {/* v2.312.0: TABLA. Las barras mostraban bien la forma pero para
              comparar un mes contra otro hay que poder recorrer la columna con
              el ojo. La barra no se fue del todo: quedó como fondo de la celda
              del total, así se sigue viendo de un saque qué mes fue más grande. */}
          <div className="-mx-5 sm:mx-0 overflow-x-auto scroll-lista">
            <table className="w-full text-aux border-collapse min-w-[520px]">
              <thead>
                <tr className="text-gray-500">
                  <th className="sticky left-0 bg-white text-left font-semibold px-3 py-2 border-b border-gray-200 z-10">Mes</th>
                  {BLOQUES_RESUMEN.map(b => (
                    <th key={b.id} className="text-right font-semibold px-2 py-2 border-b border-gray-200 whitespace-nowrap">
                      <span className={`inline-block w-1.5 h-1.5 rounded-full mr-1 ${b.barra}`} />
                      {b.label}
                    </th>
                  ))}
                  <th className="text-right font-semibold px-3 py-2 border-b border-gray-200">Total</th>
                </tr>
              </thead>
              <tbody>
                {h.meses.map((m, i) => {
                  const primerFuturo = m.futuro && !h.meses[i - 1]?.futuro
                  return (
                    <Fragment key={m.mes}>
                      {primerFuturo && (
                        <tr>
                          <td colSpan={6} className="px-3 py-1 bg-gray-50 border-y border-gray-200
                                     text-nota uppercase tracking-wide text-gray-500">
                            ↓ lo que viene · cuotas ya cargadas que todavía no vencieron
                          </td>
                        </tr>
                      )}
                      <tr className={`border-b border-gray-100 ${
                            m.esActual ? 'bg-brand-50 font-semibold' : m.futuro ? 'text-gray-500' : 'text-gray-700'
                          }`}>
                        <td className={`sticky left-0 px-3 py-1.5 font-mono whitespace-nowrap ${
                              m.esActual ? 'bg-brand-50 text-brand-700' : 'bg-white'
                            }`}>
                          {mesLbl(m.mes)}{m.esActual && <span className="ml-1 text-nota font-sans">hoy</span>}
                        </td>
                        {BLOQUES_RESUMEN.map(b => (
                          <td key={b.id} className="px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                            {m[b.id].cant ? fmt(m[b.id].total, mo) : <span className="text-gray-400">—</span>}
                            {b.id === 'flex' && m.flex.cant > 0 && (
                              <span className="block text-nota text-fuchsia-600 font-normal">
                                {Math.round((m.flex.total / m.total) * 100)}% del mes
                              </span>
                            )}
                          </td>
                        ))}
                        {/* La barra sobrevive acá: el fondo de la celda dice
                            cuánto fue el mes contra el más grande de la tabla */}
                        <td className="relative px-3 py-1.5 text-right tabular-nums font-semibold whitespace-nowrap">
                          <span className="absolute inset-y-0 right-0 bg-brand-500/10 pointer-events-none"
                                style={{ width: `${(m.total / h.max) * 100}%` }} />
                          <span className="relative">{fmt(m.total, mo)}</span>
                        </td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* La lectura: de dónde venís y a dónde vas */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-nota uppercase text-gray-500">Venís de {h.pasados.length} meses</p>
              <p className="text-cuerpo font-bold text-gray-800">{fmt(h.totalPasado, mo)}</p>
              {h.flexPasado > 0 && (
                <p className="text-aux text-fuchsia-700 mt-0.5">
                  {fmt(h.flexPasado, mo)} fue refinanciar ({Math.round((h.flexPasado / h.totalPasado) * 100)}%)
                </p>
              )}
            </div>
            <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-nota uppercase text-gray-500">Te quedan {h.futuros.length} meses</p>
              <p className="text-cuerpo font-bold text-gray-800">{fmt(h.totalFuturo, mo)}</p>
              {h.flexFuturo > 0 && (
                <p className="text-aux text-fuchsia-700 mt-0.5">
                  {fmt(h.flexFuturo, mo)} es refinanciar ({Math.round((h.flexFuturo / h.totalFuturo) * 100)}%)
                </p>
              )}
            </div>
          </div>
          <p className="text-aux text-gray-500 leading-relaxed">
            Los meses que vienen no son una proyección: son las cuotas que ya están cargadas y
            todavía no vencieron. Lo que compres de acá en adelante se va a sumar arriba de eso.
          </p>
        </>
      )}
      <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>
    </ModalBase>
  )
}
