// src/components/Analisis/tarjetas/ModalCierres.jsx
//
// v2.457.0: las fechas de cierre y vencimiento de cada resumen, y qué
// resúmenes ya revisaste. Salió de TarjetasSuite.jsx.
import { useMemo, useState } from 'react'
import ModalBase from '../../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import {
  fechasResumen,
  resumenCerrado,
  mesDelPago,
  cuotasDelGasto,
  hoyMes,
  sumarMeses,
  mesLabel,
  fmtDia,
  dateAIso, // v2.768.0: la usaba sin importarla y el editor de fechas reventaba
} from '../../../utils/tarjetas'

export default function ModalCierres({ tarjeta, comprobantes, fmt, onToggle, onGuardarFechas, onClose }) {
  // v2.292.0: qué mes tiene abierto el editor de fechas. Hay tarjetas —Nación
  // es una— donde el cierre no cae siempre el mismo día: se corre por feriados
  // y fines de semana. El panel de 📅 Fechas solo dejaba tocar el mes que
  // estabas mirando; acá está la lista completa, que es donde uno se da cuenta
  // de que el período de un mes viejo quedó mal.
  const [editando, setEditando] = useState(null)
  const ovDe = (mesKey) => tarjeta.fechasResumenOverride?.[mesKey] || null
  const mo = tarjeta.moneda

  const meses = useMemo(() => {
    const gastos = comprobantes.filter(
      c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
    const pagos = comprobantes.filter(
      c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito) && c.cuenta_destino_id === tarjeta.id)

    // v2.238.0: los DOS meses que vienen, y después del actual para atrás.
    //
    // La app llama "resumen que se paga ahora" al del mes calendario en curso,
    // así que el de septiembre recién aparece el 1° de septiembre. Sin los
    // futuros acá, un resumen que ya cerró (el ciclo corta el 23) no se veía en
    // ningún lado hasta que daba vuelta el mes.
    //
    // Del mes en curso hacia atrás se corta en el resumen más viejo que tenga
    // algo (cuotas o un pago), para no listar meses vacíos hasta el infinito.
    const out = []
    for (let i = -2; i < 24; i++) {
      const mesKey = sumarMeses(hoyMes(), -i)
      const cuotas = gastos.flatMap(c => cuotasDelGasto(c, tarjeta))
        .filter(q => q.mesVence === mesKey)
      const total = cuotas.reduce((s, q) => s + q.montoCuota, 0)
      const pagado = pagos
        .filter(p => mesDelPago(p) === mesKey)
        .reduce((s, p) => s + (Number(p.monto) || 0), 0)
      out.push({
        mesKey,
        total: Math.round(total * 100) / 100,
        cant: cuotas.length,
        pagado: Math.round(pagado * 100) / 100,
        sinControlar: [...new Set(cuotas.map(q => q.comp))].filter(c => !c.controlado).length,
        cerrado: resumenCerrado(tarjeta, mesKey),
        f: fechasResumen(mesKey, tarjeta.diaCierre, tarjeta.diaVencimiento,
                         tarjeta.fechasResumenOverride?.[mesKey]),
      })
    }
    // Se recorta la cola vacía, pero los dos futuros y el mes en curso siempre
    // quedan (son los índices 0, 1 y 2)
    let ultimo = 0
    out.forEach((m, i) => { if (m.cant > 0 || m.pagado > 0 || m.cerrado) ultimo = i })
    return out.slice(0, Math.max(ultimo + 1, 3))
  }, [comprobantes, tarjeta])

  const cerrados = meses.filter(m => m.cerrado).length

  return (
    <ModalBase titulo={`🔒 Cierres de ${tarjeta.nombre}`} onClose={onClose}
               color="from-slate-700 to-slate-900"
               sub={`${cerrados} de ${meses.length} resúmenes marcados como revisados`}>
      <p className="text-aux text-gray-500 leading-relaxed">
        Cerrar un resumen es un recordatorio de que ya lo cruzaste contra el del banco e importaste
        lo que faltaba. No bloquea nada: si después importás ese mismo resumen, te avisa para que
        no dupliques.
      </p>

      <div className="space-y-1.5 max-h-[52vh] overflow-y-auto scroll-lista">
        {meses.map(m => {
          const saldado = m.total > 0 && m.pagado >= m.total - 1
          const esActual = m.mesKey === hoyMes()
          // v2.238.0: ¿este resumen ya cerró, o el ciclo sigue abierto?
          const yaCerro = m.f?.cierre ? m.f.cierre <= new Date() : m.mesKey <= hoyMes()
          const futuro = m.mesKey > hoyMes()
          return (
            <div key={m.mesKey}
                 className={`p-2.5 rounded-xl border ${
                   m.cerrado ? 'bg-emerald-50 border-emerald-200'
                     : esActual ? 'bg-white border-brand-300 ring-1 ring-brand-200'
                     : futuro ? 'bg-white border-dashed border-gray-300'
                     : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-aux font-semibold capitalize ${futuro ? 'text-gray-500' : 'text-gray-800'}`}>
                    {mesLabel(m.mesKey)}
                    {esActual && <span className="ml-1 text-nota font-normal text-brand-600">· el de ahora</span>}
                    {futuro && (
                      <span className="ml-1 text-nota font-normal text-gray-500">
                        · {yaCerro ? 'ya cerró, se paga el mes que viene' : 'ciclo abierto'}
                      </span>
                    )}
                  </p>
                  {/* v2.292.0: el período es un botón — se toca y se corrige */}
                  <button onClick={() => setEditando(e => e === m.mesKey ? null : m.mesKey)}
                          title="Corregir el cierre y el vencimiento de este mes"
                          className="text-aux text-gray-500 text-left hover:text-brand-600 transition-colors">
                    {m.f
                      ? <>Período {fmtDia(m.f.desde)} al {fmtDia(m.f.hasta)}
                          {m.f.vence ? ` · vence ${fmtDia(m.f.vence)}` : ''}</>
                      : 'Sin día de cierre cargado'}
                    <span className="ml-1">{m.f?.esOverride ? '✏️' : '📅'}</span>
                  </button>
                </div>
                <button onClick={() => onToggle(tarjeta, m.mesKey)}
                        title={m.cerrado ? 'Tocá para reabrirlo' : 'Marcar como revisado e importado'}
                        className={`px-2 py-2 rounded-lg text-aux font-bold whitespace-nowrap flex-shrink-0 transition-colors ${
                          m.cerrado ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`}>
                  {m.cerrado ? '🔒 Cerrado' : '🔓 Abierto'}
                </button>
              </div>
              {/* v2.292.0: corregir las fechas de ESTE mes, sin salir de la lista */}
              {editando === m.mesKey && (
                <div className="mt-1.5 pt-1.5 border-t border-gray-200/70 space-y-1.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-nota text-gray-500 uppercase tracking-wide mb-0.5">🔒 Cerró</p>
                      <input type="date"
                             value={m.f?.cierre ? dateAIso(m.f.cierre) : (ovDe(m.mesKey)?.cierre || '')}
                             onChange={(e) => onGuardarFechas?.(tarjeta.id, m.mesKey, 'cierre', e.target.value)}
                             className="w-full text-aux rounded-md border border-gray-300 px-1.5 py-1 font-semibold text-gray-800" />
                    </div>
                    <div>
                      <p className="text-nota text-gray-500 uppercase tracking-wide mb-0.5">💸 Vence</p>
                      <input type="date"
                             value={m.f?.vence ? dateAIso(m.f.vence) : (ovDe(m.mesKey)?.vence || '')}
                             onChange={(e) => onGuardarFechas?.(tarjeta.id, m.mesKey, 'vence', e.target.value)}
                             className="w-full text-aux rounded-md border border-gray-300 px-1.5 py-1 font-semibold text-gray-800" />
                    </div>
                  </div>
                  <p className="text-nota text-gray-500 leading-relaxed">
                    Vale solo para {mesLabel(m.mesKey).split(' de ')[0]}: el resto sigue con el día{' '}
                    {Number(tarjeta.diaCierre) >= 1 ? tarjeta.diaCierre : '—'} de la tarjeta.
                    Mover el cierre cambia qué compras entran en este resumen.
                  </p>
                  {m.f?.esOverride && (
                    <button onClick={() => {
                              onGuardarFechas?.(tarjeta.id, m.mesKey, 'cierre', '')
                              onGuardarFechas?.(tarjeta.id, m.mesKey, 'vence', '')
                            }}
                            className="text-aux text-gray-500 hover:text-rose-600 underline">
                      ↩️︎ Volver al cálculo automático
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 mt-1.5 pt-1.5 border-t border-gray-200/70">
                <span className="text-aux text-gray-500">
                  {m.cant} {m.cant === 1 ? 'cuota' : 'cuotas'}
                  {m.sinControlar > 0 && <span className="text-amber-600"> · {m.sinControlar} sin ✅</span>}
                  {m.cant > 0 && m.sinControlar === 0 && <span className="text-emerald-600"> · todo ✅</span>}
                </span>
                <span className="text-aux text-gray-700">
                  <strong>{fmt(m.total, mo)}</strong>
                  {m.pagado > 0 && (
                    <span className={saldado ? 'text-emerald-600' : 'text-amber-600'}>
                      {' · '}{saldado ? '✅ pagado' : `pagaste ${fmt(m.pagado, mo)}`}
                    </span>
                  )}
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>
    </ModalBase>
  )
}


// ═══ v2.303.0: LAS REFINANCIACIONES DE ESTA TARJETA ═══
//
// El costo del crédito estaba en 💸 Intereses, que junta todas las tarjetas.
// Pero uno se pregunta "¿cuánto me está costando la opción elegida de Naranja?"
// parado en Naranja, así que acá está el mismo detalle acotado a la tarjeta que
// estás mirando: cada plan con sus cuotas, cuánto llevás pagado y cuánto de eso
// fue interés.
// v2.304.0: acepta 51263,37 y 51.263,37 además de 51263.37 (el teclado del
// celu manda coma y un Number("51.263,37") es NaN → se guardaba 0 en silencio).
// v2.313.0: EL RESUMEN DE TODAS LAS TARJETAS JUNTAS.
//
// Cada tarjeta contesta bien "cuánto pago acá", pero la pregunta con la que uno
// se levanta es otra: cuánto hay que poner ESTE MES en total, y cuánto el que
// viene. Estando en cards separadas había que sumarlas de cabeza.
//
// Va con el mismo reparto en cuatro de todo el resto (nuevas / arrastradas /
// FLEX / intereses), una fila por tarjeta y el total abajo, para que se vea de
// dónde sale cada peso sin dejar de ver el número grande.
// v2.377.0: acá vivía 🔓 SE LIBERA, un calendario mes a mes de todas las
// tarjetas. Se fue, y con él la función `calendarioGlobal`.
//
// Lo escribí sin mirar que ⏳ Vencimientos ya contestaba lo mismo desde la
// v2.278.0 y mejor: sabe la fecha REAL de vencimiento de cada resumen, tiene
// horizonte y filtro por tarjeta, se pliega mes a mes, y —lo que este calendario
// hacía mal— distingue una cuota que se termina (libera plata todos los meses)
// de una compra en 1 pago que simplemente deja de estar.
//
// La lección quedó escrita acá: antes de agregar una vista nueva, buscar cuál la
// contesta ya.
