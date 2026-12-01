// src/components/Analisis/EvolucionCompromiso.jsx
//
// v2.491.0: LA OTRA MITAD DE 📈 EVOLUCIÓN.
//
// "Compras por mes" (que ya estaba) contesta cuánto se COMPRÓ. Falta lo otro:
// cuánto había que PAGAR cada mes, cuánto de eso era deuda reciclada, y
// cuánto costó financiarse. Son tres curvas distintas y responden a la misma
// pregunta de la vista —¿mejoro o empeoro?— desde la punta que duele.
//
// ⚠️ Este gráfico y el de arriba NO se suman. Una compra en 6 cuotas aparece
// entera en el mes que se hizo (arriba) y de a pedacitos en los seis meses
// siguientes (acá). Están en la misma pantalla porque juntas cuentan la
// historia: comprás mucho hoy, pagás mucho después.
//
// Las conclusiones van arriba y son como máximo tres. El piso para que algo
// se considere una conclusión vive en `conclusionesDeEvolucion`: un cambio de
// menos del 15% no dice nada, y dos meses no son una racha.
import { useMemo } from 'react'
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts'
import { formatMonto } from '../../utils/dinero'
import { serieDeTarjetas, conclusionesDeEvolucion } from '../../utils/evolucionTarjetas'
import { etiquetaEje } from '../../utils/panoramaCategorias'
import { mesCortoKey } from '../../utils/fechasMes' // v2.831.0

const TONO = {
  bien:  'bg-emerald-50 border-emerald-200 text-emerald-900',
  mal:   'bg-rose-50 border-rose-200 text-rose-900',
  aviso: 'bg-amber-50 border-amber-200 text-amber-900',
}
const EMOJI = { bien: '🟢', mal: '🔴', aviso: '🟠' }

// v2.831.0: igual en todos los teléfonos (toLocaleDateString decía 'sep' o 'sept')
const mesCorto = (key) => mesCortoKey(key, { anio: true, mayus: true })

export default function EvolucionCompromiso({ tarjetas = [], comprobantes = [], meses = 6, hasta }) {
  const serie = useMemo(
    () => serieDeTarjetas(tarjetas, comprobantes, { meses, hasta })
      .map(m => ({ ...m, label: mesCorto(m.mes) })),
    [tarjetas, comprobantes, meses, hasta])

  const conclusiones = useMemo(() => conclusionesDeEvolucion(serie), [serie])
  const hayCompromiso = serie.some(m => m.compromiso > 0)
  const hayCosto = serie.some(m => m.costo > 0)

  if (!hayCompromiso && !hayCosto) return null

  return (
    <div className="space-y-4">
      {/* Las conclusiones primero: es lo que uno vino a saber. Los gráficos
          están abajo para poder discutirlas. */}
      {conclusiones.map(c => (
        <div key={c.id} className={`card p-3 border ${TONO[c.nivel]}`}>
          <p className="text-aux font-semibold">{EMOJI[c.nivel]} {c.texto}</p>
        </div>
      ))}

      {hayCompromiso && (
        <div className="card p-5">
          <h3 className="text-cuerpo font-semibold text-gray-800 mb-1">💳 Lo que había que pagar</h3>
          <p className="text-aux text-gray-500 mb-3">
            Las cuotas que vencieron cada mes. En violeta, cuánto de eso era refinanciación
            —deuda reciclada, no compras.
          </p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={serie} margin={{ top: 5, right: 4, left: -6, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false}
                     tickFormatter={etiquetaEje} width={54} />
              <Tooltip formatter={(v) => formatMonto(v)}
                       contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" />
              <Bar dataKey="compromiso" name="Total del mes" fill="#3b82f6" radius={[5, 5, 0, 0]} maxBarSize={38} />
              <Bar dataKey="refi" name="Refinanciación" fill="#8b5cf6" radius={[5, 5, 0, 0]} maxBarSize={38} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {hayCosto && (
        <div className="card p-5">
          <h3 className="text-cuerpo font-semibold text-gray-800 mb-1">💸 Lo que costó financiarse</h3>
          <p className="text-aux text-gray-500 mb-3">
            Intereses, IVA, sellos y comisiones. Esta plata no compró ningún bien ni servicio.
          </p>
          <ResponsiveContainer width="100%" height={150}>
            <LineChart data={serie} margin={{ top: 5, right: 4, left: -6, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false}
                     tickFormatter={etiquetaEje} width={54} />
              <Tooltip formatter={(v) => formatMonto(v)}
                       contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', fontSize: 12 }} />
              <Line type="monotone" dataKey="costo" name="Costo financiero" stroke="#e11d48"
                    strokeWidth={2.5} dot={{ fill: '#e11d48', r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
