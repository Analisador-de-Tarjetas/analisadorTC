// src/components/Analisis/EscenariosDecision.jsx
//
// v2.691.0: 🔀 ¿QUÉ PASA SI...?
//
// La misma compra, con una sola cosa cambiada: comprar ahora, esperar un mes,
// pagar parte de la deuda primero, o cambiar la cantidad de cuotas. Los
// números llegan hechos de `compararEscenarios` (utils/decidir.js): cada
// escenario es la misma simulación con otro dato de entrada.
//
// ⚠️ No recomienda ninguno. Muestra qué cambia en cada uno; la decisión es tuya.
import { Fuente, NIVELES } from './ResultadoDecision'

function Dato({ label, valor, fuerte = false }) {
  return (
    <div className="min-w-0">
      <p className="text-nota text-gray-500 truncate">{label}</p>
      <p className={`tabular-nums truncate ${fuerte ? 'text-cuerpo font-bold text-gray-900' : 'text-aux font-semibold text-gray-800'}`}>{valor}</p>
    </div>
  )
}

export default function EscenariosDecision({ e, fmt, mesLabel, pagoTxt, onPago, onElegirCuotas }) {
  if (!e?.esperar) return null
  const mes = (m) => (m ? mesLabel(m).split(' de ')[0] : '—')
  const compromiso = (f) => `${fmt(f.pico.total)}${f.pico.pct != null ? ` · ${f.pico.pct}%` : ''}`
  const A = e.filas.find(f => f.id === 'ahora')
  const B = e.filas.find(f => f.id === 'esperar')

  return (
    <section className="card p-3.5 space-y-3">
      <div>
        <h3 className="text-titulo font-semibold text-gray-900">🔀 ¿Qué pasa si...?</h3>
        <p className="text-aux text-gray-500">La misma compra, cambiando una sola cosa. Ninguno es "el correcto": es para ver qué cambia.</p>
      </div>

      {/* ── 🕐 AHORA vs 📅 ESPERAR ── */}
      <div className="grid grid-cols-2 gap-2">
        {[['🕐 Si comprás ahora', A, 'simulado'], ['📅 Si esperás un mes', B, 'estimado']].map(([titulo, f, fuente]) => (
          <div key={f.id} className="rounded-xl border border-gray-200 p-2.5 space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <p className="text-aux font-semibold text-gray-900 truncate">{titulo}</p>
            </div>
            <Fuente tipo={fuente} />
            <Dato label="Primer pago" valor={mes(f.primerPago)} fuerte />
            <Dato label="Mes más cargado" valor={`${mes(f.pico.mes)}: ${compromiso(f)}`} />
            {f.disponible != null && <Dato label="Disponible después" valor={fmt(f.disponible)} />}
            {f.objetivo && <Dato label="🎯 Objetivo" valor={mesLabel(f.objetivo)} />}
          </div>
        ))}
      </div>
      {e.comparacionEspera && (
        <div className="rounded-lg bg-blue-50 px-3 py-2 space-y-1">
          {e.comparacionEspera.lineas.map((l, i) => <p key={i} className="text-aux text-blue-900">{l}</p>)}
        </div>
      )}

      {/* ── 💵 PAGAR DEUDA PRIMERO ── */}
      <div className="rounded-xl border border-gray-200 p-2.5 space-y-2">
        <p className="text-aux font-semibold text-gray-900">💵 ¿Qué pasa si primero pago parte de la deuda?</p>
        <label className="flex items-center gap-2">
          <span className="text-aux text-gray-700 flex-shrink-0">Primero pago</span>
          <input type="text" inputMode="decimal" value={pagoTxt} onChange={(ev) => onPago(ev.target.value)}
                 placeholder="$ 300.000" aria-label="Primero pago"
                 className="input text-cuerpo tabular-nums flex-1 min-w-0" />
        </label>
        {e.pagar && (
          <>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              {[
                ['Hoy', e.pagar.deudaHoy, e.pagar.usoHoy, 'real'],
                [`Pagando ${fmt(e.pagar.aplicado)}`, e.pagar.deudaTrasPago, e.pagar.usoTrasPago, 'estimado'],
                ['+ la compra', e.pagar.deudaTrasCompra, e.pagar.usoTrasCompra, 'simulado'],
              ].map(([t, deuda, uso, f], i) => (
                <div key={t} className={`rounded-lg px-1.5 py-2 min-w-0 ${i === 2 ? 'bg-brand-50' : 'bg-gray-50'}`}>
                  <p className="text-nota text-gray-500 truncate">{i > 0 ? '→ ' : ''}{t}</p>
                  <p className="text-aux font-bold tabular-nums truncate">{fmt(deuda)}</p>
                  <p className="text-nota text-gray-500">deuda{uso != null ? ` · uso ${uso}%` : ''}</p>
                  <div className="mt-1"><Fuente tipo={f} /></div>
                </div>
              ))}
            </div>
            {e.pagar.disponibleTrasCompra != null && (
              <p className="text-aux text-gray-700">Disponible: {fmt(e.pagar.disponibleHoy)} hoy → {fmt(e.pagar.disponibleTrasPago)} con el pago → <strong>{fmt(e.pagar.disponibleTrasCompra)}</strong> después de comprar.</p>
            )}
            {e.pagar.ahoraAlcanza && <p className="text-aux text-emerald-800">Con el pago, la compra entra en el disponible (sin él, no alcanzaba).</p>}
            {e.pagar.sobra > 0 && <p className="text-aux text-amber-800">Pagás {fmt(e.pagar.sobra)} más de lo que debés: eso quedaría a favor.</p>}
            <p className="text-nota text-gray-500">Un pago baja la deuda y libera límite, pero no cancela las cuotas que vienen: el compromiso de los próximos meses es el mismo. Cómo lo imputa el banco depende de qué resumen cancele.</p>
          </>
        )}
      </div>

      {/* ── LA TABLA ── */}
      <div>
        <p className="text-aux font-semibold text-gray-900 mb-1">📊 Todo junto</p>
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-aux tabular-nums">
            <thead>
              <tr className="text-nota text-gray-500 uppercase">
                <th className="text-left font-semibold px-1 py-1">Escenario</th>
                <th className="text-right font-semibold px-1 py-1">Cuota</th>
                <th className="text-right font-semibold px-1 py-1">Costo total</th>
                <th className="text-right font-semibold px-1 py-1">Límite</th>
                <th className="text-right font-semibold px-1 py-1">Disponible</th>
                <th className="text-right font-semibold px-1 py-1" title="El mes más cargado mientras dura la compra">Compromiso</th>
              </tr>
            </thead>
            <tbody>
              {[...e.filas, ...(e.cuotas || []).filter(f => !f.elegida)].map(f => {
                const esCuotas = f.id.startsWith('cuotas-')
                const nv = NIVELES[f.nivel] || NIVELES.bajo
                return (
                  <tr key={f.id} className={`border-t border-gray-100 ${esCuotas ? 'cursor-pointer hover:bg-gray-50' : ''}`}
                      onClick={esCuotas ? () => onElegirCuotas?.(f.cuotas) : undefined}
                      title={esCuotas ? 'Tocá para simularla entera' : undefined}>
                    <td className="px-1 py-1.5 whitespace-nowrap">
                      <span className="mr-0.5">{nv.icono}</span>{f.titulo}
                      {f.usadoAntes && <span className="text-nota text-gray-500" title="Ya compraste en esta cantidad de cuotas con esta tarjeta"> ✓</span>}
                    </td>
                    <td className="px-1 py-1.5 text-right">{fmt(f.cuota)}</td>
                    <td className="px-1 py-1.5 text-right">{f.costoConocido ? fmt(f.total) : <span className="text-gray-500">sin dato</span>}</td>
                    <td className="px-1 py-1.5 text-right">{f.uso != null ? `${f.uso}%` : '—'}</td>
                    <td className="px-1 py-1.5 text-right">{f.disponible != null ? fmt(f.disponible) : '—'}</td>
                    <td className="px-1 py-1.5 text-right font-semibold">{compromiso(f)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-nota text-gray-500 mt-1">
          Compromiso = el mes más cargado de tarjetas mientras dura la compra (y qué parte de lo que entra, si hay ingresos cargados).
          Las cuotas que no elegiste se simulan con el mismo precio: si tienen interés, el total real es mayor. ✓ = ya compraste así con esta tarjeta; la app no sabe qué cuotas te ofrece el comercio. Tocá una fila de cuotas para simularla entera.
        </p>
      </div>
    </section>
  )
}
