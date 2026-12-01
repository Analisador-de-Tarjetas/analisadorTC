// src/components/Analisis/ModalDeuda.jsx
//
// v2.392.0: todo lo que contesta "¿cuánto debo y por qué?", junto.
//
// Salió de TarjetasSuite.jsx, donde estos tres modales quedaban intercalados
// entre el detalle de la tarjeta y el editor de grupos. Van juntos porque son
// el mismo recorrido: veo un total que no me cierra (📋 Detalle), lo comparo
// con el del banco (🔍 Revisar), y si un renglón está mal leído lo arreglo
// (✏️ Corregir el plan).
//
// El criterio de deuda es el de la v2.385.0 y vive en utils/tarjetas.js
// (`deudaPorCuotas` / `detalleDeuda`): lo que todavía NO venció, no el saldo
// de la cuenta. Acá solo se muestra.

import { useMemo, useState } from 'react'
import ModalBase from '../UI/ModalBase'
import { aNumero } from '../../utils/numeros'
import { formatMonto } from '../../utils/dinero'
import { auditarDeuda, composicionDeuda } from '../../utils/auditoriaTarjeta'
import { impactoEnCuenta } from '../../utils/tiposComprobante'
import { ESTILOS_PLAN, colorDePlan, cuotasDelGasto, detalleDeuda, deudaPorCuotas,
         esCargoFinanciero, esRefiPlan, hoyMes, mesLabel, nombreEfectivo } from '../../utils/tarjetas'

// ═══ v2.388.0: CORREGIR EL PLAN DE UN GASTO ═══
//
// El resumen del banco a veces trae un renglón que la IA leyó mal: una cuota de
// un plan que entró como "1 pago", o un consumo cualquiera que se clasificó como
// interés porque el nombre traía la palabra. Se corregía por el ⚙️, entre otros
// diez campos; ahora se toca el chip del plan y se arregla ahí.
export function ModalCorregirPlan({ comp, tarjeta, onGuardar, onClose }) {
  const nActual = Math.max(Math.round(Number(comp.cuotas)) || 1, 1)
  const [n, setN] = useState(nActual)
  const [esCargo, setEsCargo] = useState(esCargoFinanciero(comp))
  const [saving, setSaving] = useState(false)
  const mo = tarjeta.moneda
  const total = Number(comp.monto) || 0

  // Dónde va a caer cada cuota con el plan elegido: es lo que hay que mirar
  // antes de guardar, porque cambiar el plan mueve la plata de resumen.
  const cuotas = useMemo(
    () => cuotasDelGasto({ ...comp, cuotas: n, es_cargo_financiero: esCargo }, tarjeta),
    [comp, n, esCargo, tarjeta])

  const guardar = async () => {
    setSaving(true)
    try {
      await onGuardar({
        cuotas: n,
        // El marcado explícito manda sobre el nombre: si el banco lo llamó
        // "INTERESES" pero era una compra, esto lo saca del grupo de cargos.
        // Con más de una cuota nunca es un cargo, así que el tilde no aplica.
        es_cargo_financiero: n > 1 ? false : esCargo,
      })
    } finally { setSaving(false) }
  }

  return (
    <ModalBase titulo="✏️ Corregir el plan" onClose={onClose}
               color="from-slate-700 to-slate-900"
               sub={nombreEfectivo(comp)}>

      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-aux text-gray-600">Total de la compra</span>
          <strong className="text-cuerpo text-gray-900">{formatMonto(total, mo)}</strong>
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-0.5">
          <span className="text-aux text-gray-600">Fecha</span>
          <span className="text-aux text-gray-700">{comp.fecha}</span>
        </div>
      </div>

      <div>
        <label className="label">¿En cuántas cuotas es?</label>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 24].map(x => (
            <button key={x} type="button" onClick={() => setN(x)}
                    className={`py-2 rounded-lg text-aux font-semibold transition-colors ${
                      n === x ? 'bg-slate-700 text-white' : 'bg-gray-100 text-gray-600'
                    }`}>{x === 1 ? '1 pago' : `${x}×`}</button>
          ))}
        </div>
        {n !== nActual && (
          <p className="text-aux text-amber-700 mt-1.5 leading-relaxed">
            ⚠️ Cambiar el plan mueve la plata de resumen: el total sigue siendo{' '}
            {formatMonto(total, mo)} pero pasa a caer en {n} {n === 1 ? 'cuota' : 'cuotas'} de{' '}
            <strong>{formatMonto(total / n, mo)}</strong>.
          </p>
        )}
      </div>

      {/* Dónde cae cada cuota con lo elegido */}
      {cuotas.length > 0 && (
        <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
          <p className="text-aux font-semibold text-blue-900 mb-1">Va a caer así:</p>
          <div className="space-y-0.5 max-h-40 overflow-y-auto scroll-lista">
            {cuotas.map(q => (
              <div key={q.k} className="flex items-baseline justify-between gap-2 text-aux text-blue-900">
                <span>{q.n === 1 ? '1 pago' : `Cuota ${q.k}/${q.n}`}</span>
                <span className="capitalize">{mesLabel(q.mesVence)} · {formatMonto(q.montoCuota, mo)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* La otra corrección típica: lo que el banco llamó interés y no lo era */}
      <label className="flex items-start gap-2.5 p-3 bg-white border border-gray-200 rounded-xl cursor-pointer">
        <input type="checkbox" checked={esCargo} disabled={n > 1}
               onChange={(e) => setEsCargo(e.target.checked)}
               className="mt-0.5 w-4 h-4 accent-rose-600 flex-shrink-0 disabled:opacity-40" />
        <span className="min-w-0">
          <span className="block text-aux font-semibold text-gray-800">
            🏦 Es un cargo del banco (interés, IVA, sello, punitorio)
          </span>
          <span className="block text-aux text-gray-500 leading-relaxed mt-0.5">
            {n > 1
              ? 'Un cargo del banco nunca viene en cuotas, así que con este plan no aplica.'
              : 'Los cargos van a su propio grupo y no cuentan como consumo tuyo. Destildalo si el banco lo llamó "INTERESES" pero en realidad era una compra.'}
          </span>
        </span>
      </label>

      <div className="flex gap-2 pt-1">
        <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center text-aux">
          Cancelar
        </button>
        <button onClick={guardar} disabled={saving} className="btn-primary flex-1 justify-center text-aux">
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </ModalBase>
  )
}

// ═══ Modal: editar un gasto de tarjeta (v2.48.0) ═══
// Para corregir cuotas importadas con montos/planes mal leídos por la IA.
// ═══ v2.379.0: MIS GRUPOS DE GASTO ═══
//
// El detalle de la tarjeta viene agrupado por plan de cuotas —1 pago, 3×, 🍊
// FLEX, 🏦 cargos—, que es cómo lo cobra el banco. Esto es la otra mirada: qué
// ES cada gasto, con los nombres que le pongas vos. Conviven: en el detalle
// elegís con cuál de los dos criterios querés ver la lista.
// ═══ v2.383.0: REVISAR LA DEUDA ═══
//
// La deuda de la app no coincidía con la del banco por mucho —19,4 contra 7,0—
// y la app no puede arreglarlo sola: dos compras iguales el mismo mes en el
// mismo comercio existen de verdad. Lo que sí puede es juntar la evidencia,
// ponerle número y dejar borrar de a uno.
// ═══ v2.386.0: LA DEUDA RENGLÓN POR RENGLÓN ═══
//
// La lista que uno cruza contra la del banco: de cada compra y de cada plan,
// cuánto falta. Y como el número sale de cuántas cuotas se dan por pagadas, cada
// renglón se corrige acá mismo con − y +: si el banco dice que de ese plan te
// quedan tres y la app cuenta cuatro, lo arreglás sin salir de la lista.
export function ModalDetalleDeuda({ tarjeta, comprobantes, fmt, onCorregir, onRenombrar, onClose }) {
  const mo = tarjeta.moneda
  const [guardando, setGuardando] = useState(null)
  const [editando, setEditando] = useState(null)
  // v2.390.0: filtrar por clase y ordenar. La lista se lee de dos maneras según
  // para qué la abrís: por plata (¿qué me está pesando?) o por vencimiento
  // (¿qué se me viene encima?).
  const [clase, setClase] = useState(null)
  const [orden, setOrden] = useState('monto')   // 'monto' | 'vence'
  const det = useMemo(
    () => detalleDeuda(tarjeta, comprobantes, hoyMes()),
    [tarjeta, comprobantes])

  const visibles = useMemo(() => {
    const base = clase ? det.items.filter(x => x.clase === clase) : det.items
    return [...base].sort((a, b) => orden === 'vence'
      ? String(a.desde).localeCompare(String(b.desde)) || b.falta - a.falta
      : b.falta - a.falta)
  }, [det.items, clase, orden])
  const totalVisible = visibles.reduce((s, x) => s + x.falta, 0)
  const claseActiva = det.clases.find(c => c.id === clase) || null

  const banco = Number(tarjeta.deudaSegunBanco) || 0
  const dif = banco > 0 ? Math.round((det.total - banco) * 100) / 100 : 0

  const renombrar = async (it, valor) => {
    const nuevo = String(valor || '').trim()
    setEditando(null)
    if (!nuevo || nuevo === it.nombre) return
    try { await onRenombrar?.(it.comp, nuevo) } catch (e) { console.error(e) }
  }

  const corregir = async (it, delta) => {
    const n = it.plan
    const actual = Math.max(Number(it.comp.cuotas_pagas) || 0, 0)
    const nuevo = Math.min(Math.max(actual + delta, 0), n)
    if (nuevo === actual) return
    setGuardando(it.id)
    try { await onCorregir(it.comp, nuevo) } finally { setGuardando(null) }
  }

  return (
    <ModalBase titulo="💳 Lo que falta pagar" onClose={onClose}
               ancho="sm:max-w-2xl lg:max-w-4xl" alto="88dvh" grande
               color="from-rose-600 to-rose-800"
               sub={`${tarjeta.icono || '💳'} ${tarjeta.nombre} · compra por compra, como lo muestra el banco`}>

      <div className="p-3 rounded-xl bg-gray-900 text-white">
        <p className="text-nota uppercase opacity-70">Total que falta</p>
        <p className="text-2xl font-bold mt-0.5">{fmt(det.total, mo)}</p>
        <p className="text-aux opacity-75 mt-1">
          {det.cuotas} {det.cuotas === 1 ? 'cuota' : 'cuotas'} por vencer en{' '}
          {det.items.length} {det.items.length === 1 ? 'compra' : 'compras'}
        </p>
        {banco > 0 && (
          <p className={`text-aux mt-1.5 ${Math.abs(dif) <= banco * 0.05 ? 'text-emerald-300' : 'text-amber-300'}`}>
            {Math.abs(dif) <= banco * 0.05 ? '✅' : '⚠️'} El banco dice {fmt(banco, mo)}
            {Math.abs(dif) > 1 && <> · {dif > 0 ? 'la app se pasa por' : 'a la app le falta'} {fmt(Math.abs(dif), mo)}</>}
          </p>
        )}
        {det.mesSaldado && (
          <p className="text-nota opacity-60 mt-1.5 leading-relaxed">
            El resumen de este mes ya está saldado, así que sus cuotas no cuentan acá.
          </p>
        )}

        {/* v2.389.0: no es lo mismo deber en compras que deber en refinanciación */}
        {det.clases.length > 1 && (
          <div className="mt-3 pt-3 border-t border-white/20 space-y-1">
            {det.clases.map(c => (
              <button key={c.id} onClick={() => setClase(x => x === c.id ? null : c.id)}
                      className={`w-full flex items-baseline justify-between gap-2 rounded-lg -mx-1 px-1 py-0.5 transition-colors ${
                        clase === c.id ? 'bg-white/25' : 'hover:bg-white/10'
                      }`}>
                <span className="text-aux opacity-85 min-w-0 truncate text-left">
                  {clase === c.id ? '✓ ' : ''}{c.icono} {c.label}
                  <span className="text-nota opacity-60"> · {c.ayuda}</span>
                </span>
                <span className="text-aux font-bold whitespace-nowrap">
                  {fmt(c.total, mo)}
                  <span className="text-nota font-normal opacity-60 ml-1">
                    {Math.round((c.total / det.total) * 100)}%
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* v2.390.0: cómo ordenar la lista */}
      {det.items.length > 1 && (
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'monto', icono: '💰', label: 'Mayor valor',  ayuda: 'lo que más pesa, arriba' },
            { id: 'vence', icono: '📅', label: 'Vence antes',  ayuda: 'lo que se viene primero' },
          ].map(o => (
            <button key={o.id} type="button" onClick={() => setOrden(o.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      orden === o.id ? 'bg-brand-50 border-brand-300' : 'bg-white border-gray-200'
                    }`}>
              <p className="text-aux font-semibold text-gray-800">{o.icono} {o.label}</p>
              <p className="text-nota text-gray-500 leading-snug">{o.ayuda}</p>
            </button>
          ))}
        </div>
      )}

      {claseActiva && (
        <button onClick={() => setClase(null)}
                className="w-full flex items-center justify-between gap-2 p-2.5 rounded-xl bg-brand-50 border border-brand-200 text-left">
          <span className="text-aux text-brand-900 min-w-0 truncate">
            Filtrado: <strong>{claseActiva.icono} {claseActiva.label}</strong>
            <span className="text-nota"> · {visibles.length} de {det.items.length}</span>
          </span>
          <span className="text-aux font-bold text-brand-800 whitespace-nowrap">
            {fmt(totalVisible, mo)} · ✕
          </span>
        </button>
      )}

      {det.items.length === 0 ? (
        <div className="py-6 text-center">
          <div className="text-3xl mb-2">🎉</div>
          <p className="text-cuerpo font-semibold text-gray-700">No te queda nada por pagar</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-[52vh] overflow-y-auto scroll-lista">
          {visibles.map(it => {
            const est = ESTILOS_PLAN[it.esCargo ? 'rose' : it.esRefi ? 'fuchsia' : colorDePlan(it.plan)]
              || ESTILOS_PLAN.slate
            const pct = it.plan > 0 ? Math.round((it.pagadas / it.plan) * 100) : 0
            return (
              <div key={it.id} className="p-2.5 rounded-xl bg-white border border-gray-200">
                <div className="flex items-baseline justify-between gap-2">
                  {/* v2.389.0: el nombre se edita acá mismo, para poder ponerle a
                      todos el mismo criterio y que la lista se lea de corrido.
                      El emoji solo se antepone si el nombre no lo trae ya. */}
                  {editando === it.id ? (
                    <input autoFocus defaultValue={it.nombre} maxLength={60}
                           onKeyDown={(e) => {
                             if (e.key === 'Enter') renombrar(it, e.target.value)
                             if (e.key === 'Escape') setEditando(null)
                           }}
                           onBlur={(e) => renombrar(it, e.target.value)}
                           className="input !py-1 text-cuerpo font-semibold flex-1 min-w-0" />
                  ) : (
                    <button onClick={() => setEditando(it.id)}
                            title="Tocá para cambiarle el nombre"
                            className="text-cuerpo font-semibold text-gray-800 truncate min-w-0 text-left hover:text-brand-700 transition-colors">
                      {(() => {
                        const ico = it.esRefi ? '🍊' : it.esCargo ? '🏦' : it.esRecarga ? '🔁' : ''
                        return ico && !it.nombre.includes(ico) ? `${ico} ` : ''
                      })()}{it.nombre} <span className="text-nota text-gray-400">✏️</span>
                    </button>
                  )}
                  <strong className="text-cuerpo text-rose-700 whitespace-nowrap">{fmt(it.falta, mo)}</strong>
                </div>

                <div className="flex items-center justify-between gap-2 mt-1">
                  <span className={`text-nota font-semibold px-1.5 py-0.5 rounded-full ${est.chip}`}>
                    {it.plan === 1 ? '1 pago' : `${it.plan} cuotas`}
                  </span>
                  <span className="text-aux text-gray-500 truncate">
                    {it.restantes === it.plan
                      ? 'entera'
                      : `quedan ${it.restantes} de ${it.plan}`}
                    {it.plan > 1 && <> · {fmt(it.montoCuota, mo)}/mes</>}
                    {orden === 'vence'
                      ? <> · próxima {mesLabel(it.desde)}</>
                      : <> · hasta {mesLabel(it.hasta)}</>}
                  </span>
                </div>

                {it.plan > 1 && (
                  <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden mt-1.5">
                    <div className="h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
                  </div>
                )}

                {/* La corrección a mano, en el mismo renglón */}
                {it.plan > 1 && (
                  <div className="flex items-center justify-between gap-2 mt-1.5 pt-1.5 border-t border-gray-100">
                    <span className="text-nota text-gray-500 min-w-0 truncate">
                      ¿El banco dice otra cosa? Corregí cuántas van pagadas:
                    </span>
                    <span className="flex items-center gap-1 flex-shrink-0">
                      <button disabled={guardando === it.id || it.pagadas === 0}
                              onClick={() => corregir(it, -1)}
                              className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-aux font-bold text-gray-700 disabled:opacity-40">−</button>
                      <span className="text-aux font-semibold text-gray-800 w-10 text-center">
                        {guardando === it.id ? '…' : `${it.pagadas}/${it.plan}`}
                      </span>
                      <button disabled={guardando === it.id || it.pagadas >= it.plan}
                              onClick={() => corregir(it, +1)}
                              className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-aux font-bold text-gray-700 disabled:opacity-40">+</button>
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <p className="text-aux text-gray-500 leading-relaxed">
        Cada renglón son las cuotas que <strong>todavía no vencieron</strong>. Se descuentan solas mes
        a mes: cuando una cuota vence y el resumen queda saldado, sale de esta lista sin que toques
        nada. El − y el + están para los planes que vinieron de un resumen importado con la fecha
        corrida, donde la app cuenta una cuota de más o de menos. Y el nombre se toca para cambiarlo:
        sirve para ponerle a todos el mismo criterio y que la lista se lea de corrido.
      </p>

      <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>
    </ModalBase>
  )
}

export function ModalAuditarDeuda({ tarjeta, comprobantes, deuda, fmt, onBorrar, onGuardarBanco, onDeclararRefis, onClose }) {
  const mo = tarjeta.moneda
  const [bancoTxt, setBancoTxt] = useState(
    tarjeta.deudaSegunBanco ? String(tarjeta.deudaSegunBanco) : '')
  const [borrando, setBorrando] = useState(null)

  const gastos = useMemo(
    () => (comprobantes || []).filter(
      c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id),
    [comprobantes, tarjeta.id])

  const segunBanco = aNumero(bancoTxt)
  const aud = useMemo(
    () => auditarDeuda({ gastos, comprobantes, deuda, segunBanco, esRefi: esRefiPlan }),
    [gastos, comprobantes, deuda, segunBanco])

  // v2.384.0: de dónde sale el número. Se toman los MISMOS movimientos que
  // cuenta el saldo —los que tocan la tarjeta y son posteriores a la fecha de
  // corte de la cuenta— para que los renglones den exactamente la deuda.
  const comp = useMemo(() => {
    const corte = tarjeta.fechaCorte ? Date.parse(tarjeta.fechaCorte) : 0
    const movs = (comprobantes || []).filter(c => {
      if (c.cuenta_origen_id !== tarjeta.id && c.cuenta_destino_id !== tarjeta.id) return false
      if (!c.creadoEn?.seconds) return true
      return c.creadoEn.seconds * 1000 > corte
    })
    return composicionDeuda({
      movimientos: movs, tarjeta, impacto: impactoEnCuenta,
      esRefi: esRefiPlan, esCargo: esCargoFinanciero,
    })
  }, [comprobantes, tarjeta])
  const [abierta, setAbierta] = useState(null)
  // v2.385.0: el número bueno — lo que falta pagar según las cuotas
  const pend = useMemo(
    () => deudaPorCuotas(tarjeta, comprobantes, hoyMes()),
    [tarjeta, comprobantes])

  return (
    <ModalBase titulo="🔍 Revisar la deuda" onClose={onClose}
               ancho="sm:max-w-2xl lg:max-w-4xl" alto="88dvh" grande
               color="from-slate-700 to-slate-900"
               sub={`${tarjeta.icono || '💳'} ${tarjeta.nombre} · por qué no coincide con la del banco`}>

      {/* Los dos números, enfrentados */}
      <div className="p-3 rounded-xl bg-gray-900 text-white">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-nota uppercase opacity-70">Saldo de la cuenta</p>
            <p className="text-xl font-bold">{fmt(aud.deuda, mo)}</p>
          </div>
          {aud.segunBanco > 0 && (
            <div className="text-right">
              <p className="text-nota uppercase opacity-70">Dice el banco</p>
              <p className="text-xl font-bold text-emerald-300">{fmt(aud.segunBanco, mo)}</p>
            </div>
          )}
        </div>
        {aud.diferencia > 0 && (
          <p className="text-aux text-amber-300 mt-2">
            Diferencia: <strong>{fmt(aud.diferencia, mo)}</strong>
          </p>
        )}
        <p className="text-aux opacity-75 mt-2 leading-relaxed">
          Ojo: este es el <strong>saldo de la cuenta</strong> (todo lo comprado menos todo lo pagado),
          no lo que la tarjeta muestra como deuda. Los dos números están explicados abajo.
        </p>
      </div>

      <div>
        <label className="label">🏦 ¿Cuánto decís que debés según el banco? (opcional)</label>
        <div className="flex gap-2">
          <input type="text" inputMode="decimal" className="input" value={bancoTxt}
                 onChange={(e) => setBancoTxt(e.target.value)} placeholder="0,00" />
          <button onClick={() => onGuardarBanco(aNumero(bancoTxt))}
                  className="btn-secondary px-3 text-aux whitespace-nowrap">Guardar</button>
        </div>
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          En Naranja está en <strong>Pagar por anticipado → El total de mis consumos</strong>. Es el
          capital que queda: no incluye los intereses futuros que te perdonan si cancelás hoy, así
          que un resto chico a favor de la app es normal.
        </p>
      </div>

      {/* v2.385.0: los dos números y por qué no son el mismo */}
      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-aux font-semibold text-emerald-900">
            ✅ Lo que falta pagar (lo que muestra la tarjeta)
          </span>
          <strong className="text-titulo text-emerald-800 whitespace-nowrap">{fmt(pend.total, mo)}</strong>
        </div>
        <p className="text-aux text-emerald-800 mt-1 leading-relaxed">
          Son las <strong>{pend.cuotas} cuotas que todavía no vencieron</strong> ({fmt(pend.futuro, mo)})
          más lo que falta del resumen de este mes ({fmt(pend.delMes, mo)}). Es la misma cuenta que hace
          el banco, y no depende de que estén cargados todos los pagos: una compra vieja ya terminada
          no tiene cuotas por delante y deja de contar sola.
        </p>
      </div>

      <div>
        <p className="text-cuerpo font-semibold text-gray-800">
          El saldo de la cuenta, y por qué es otro número
        </p>
        <p className="text-aux text-gray-500 mb-2 leading-relaxed">
          El saldo se arma como el de cualquier cuenta: cada compra resta su precio completo el día que
          la hacés y cada pago suma. Da bien solo si están cargados <strong>todos</strong> los pagos —
          y en una tarjeta que se importa por resúmenes entran los consumos de un año y los pagos de
          unos meses. Por eso el saldo queda más alto: le faltan los pagos, no le sobran compras.
        </p>
        <p className="text-aux text-gray-500 mb-2 leading-relaxed">
          Todo lo que tocó esta tarjeta, sumado con el mismo criterio con el que se calcula el saldo.
          Tocá un renglón para ver los movimientos más grandes de cada uno.
        </p>
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          {comp.base !== 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-gray-50 text-aux">
              <span className="text-gray-600">📌 Saldo de arranque de la cuenta</span>
              <strong className="text-gray-800">{fmt(comp.base, mo)}</strong>
            </div>
          )}
          {comp.filas.map(f => (
            <div key={f.id} className="border-t border-gray-100 first:border-t-0">
              <button onClick={() => setAbierta(a => a === f.id ? null : f.id)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-gray-50 transition-colors text-left">
                <span className="text-aux text-gray-700 min-w-0 truncate">
                  {f.icono} {f.label}
                  <span className="text-nota text-gray-500"> · {f.cant}</span>
                </span>
                <span className={`text-aux font-bold whitespace-nowrap ${
                  f.signo < 0 ? 'text-rose-700' : f.signo > 0 ? 'text-emerald-700' : 'text-gray-600'}`}>
                  {f.signo < 0 ? '+' : f.signo > 0 ? '−' : ''} {fmt(f.total, mo)}
                  <span className="text-nota font-normal text-gray-400 ml-1">
                    {abierta === f.id ? '▴' : '▾'}
                  </span>
                </span>
              </button>
              {abierta === f.id && (
                <div className="px-3 pb-2.5 space-y-1 bg-gray-50/70">
                  {f.items.slice(0, 12).map(({ comp: c, monto }) => (
                    <div key={c.id} className="flex items-baseline justify-between gap-2 text-nota">
                      <span className="text-gray-600 truncate">
                        {c.fecha} · {nombreEfectivo(c)}
                        {Number(c.cuotas) > 1 && <span className="text-gray-500"> · {c.cuotas} cuotas</span>}
                      </span>
                      <span className="text-gray-800 flex-shrink-0">{fmt(monto, mo)}</span>
                    </div>
                  ))}
                  {f.items.length > 12 && (
                    <p className="text-nota text-gray-500">…y {f.items.length - 12} más</p>
                  )}
                </div>
              )}
            </div>
          ))}
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-gray-900 text-white">
            <span className="text-aux">Deuda = lo que suma − lo que resta</span>
            <strong className="text-cuerpo">
              {fmt(comp.debe, mo)} − {fmt(comp.resta, mo)} = {fmt(comp.deuda || comp.aFavor, mo)}
            </strong>
          </div>
        </div>
        {/* El renglón que explica el descalce, cuando salta a la vista */}
        {(() => {
          const refis = comp.filas.find(f => f.id === 'refis')
          if (!refis || !(refis.total > comp.debe * 0.4)) return null
          return (
            <p className="text-aux text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 mt-2 leading-relaxed">
              ⚠️ Mirá el renglón 🍊: <strong>{fmt(refis.total, mo)}</strong> de los{' '}
              {fmt(comp.debe, mo)} que suman son refinanciaciones — el{' '}
              {Math.round((refis.total / comp.debe) * 100)}%. Ahí está el descalce: cada opción
              elegida refinancia un resumen que ya contenía las cuotas de las anteriores, así que
              apiladas se cuentan varias veces. Es lo que arregla el punto 2 de abajo.
            </p>
          )
        })()}
      </div>

      {/* Causa 1: compras cargadas más de una vez */}
      <div>
        <p className="text-cuerpo font-semibold text-gray-800">
          1 · Compras que parecen cargadas más de una vez
          {aud.duplicados.length > 0 && (
            <span className="text-rose-700"> — {fmt(aud.sobranteDup, mo)} de más</span>
          )}
        </p>
        <p className="text-aux text-gray-500 mb-2 leading-relaxed">
          El resumen del banco vuelve a traer cada cuota mes a mes. El importador registra la compra
          entera la primera vez y después la reconoce para no repetirla, pero si la IA leyó el
          comercio distinto o el cierre corrió la cuota de mes, entra de nuevo — y suma su total.
          Acá están las que tienen la huella: <strong>mismo comercio, mismo plan, misma cuota al peso
          y planes que se pisan</strong>.
        </p>

        {aud.duplicados.length === 0 ? (
          <p className="text-aux text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-2.5">
            ✅ No encontré compras repetidas en esta tarjeta.
          </p>
        ) : (
          <div className="space-y-2">
            {aud.duplicados.map(d => (
              <div key={d.clave} className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-aux font-semibold text-gray-800 truncate">
                    {d.nombre} · {d.cuotas === 1 ? '1 pago' : `${d.cuotas} cuotas`}
                  </span>
                  <span className="text-aux font-bold text-rose-700 whitespace-nowrap">
                    ×{d.cantidad} · sobran {fmt(d.sobrante, mo)}
                  </span>
                </div>
                <div className="mt-1.5 space-y-1">
                  {d.items.map((c, i) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-aux">
                      <span className="text-gray-600 truncate">
                        {i === 0 ? '✅ ' : '🗑️ '}{c.fecha} · {fmt(Number(c.monto) || 0, mo)}
                        <span className="text-gray-500"> · {c.receptor || c.nombre_real}</span>
                      </span>
                      {i > 0 && (
                        <button disabled={borrando === c.id}
                                onClick={async () => { setBorrando(c.id); await onBorrar(c); setBorrando(null) }}
                                className="flex-shrink-0 px-2 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-700 font-medium disabled:opacity-50">
                          {borrando === c.id ? '…' : 'Borrar'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <p className="text-nota text-gray-500 mt-1.5">
                  Se deja la primera (la más vieja) y se borran las repetidas. Si eran compras
                  distintas de verdad, no toques nada.
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Causa 2: refis sin su crédito */}
      <div>
        <p className="text-cuerpo font-semibold text-gray-800">
          2 · Refinanciaciones sin el crédito del capital
          {aud.refis.cantidad > 0 && (
            <span className="text-amber-700"> — hasta {fmt(aud.refis.tope, mo)}</span>
          )}
        </p>
        {aud.refis.cantidad === 0 ? (
          <p className="text-aux text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl p-2.5 mt-1">
            ✅ Todas tus refinanciaciones tienen su crédito.
          </p>
        ) : (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 mt-1">
            <p className="text-aux text-amber-900 leading-relaxed">
              Refinanciar <strong>mueve</strong> la deuda: el capital deja de deberse como resumen y
              vuelve como plan. Tenés <strong>{aud.refis.cantidad}</strong>{' '}
              {aud.refis.cantidad === 1 ? 'plan que entró' : 'planes que entraron'} por el importador
              sin ese crédito, así que la app está contando las compras viejas <em>y</em> el plan que
              las reemplazó — hasta <strong>{fmt(aud.refis.tope, mo)}</strong> de más.
            </p>
            <div className="mt-1.5 space-y-0.5">
              {aud.refis.items.slice(0, 8).map(c => (
                <p key={c.id} className="text-nota text-amber-800 truncate">
                  · {c.fecha} — {c.nombre_real || c.receptor} — {fmt(Number(c.monto) || 0, mo)}
                </p>
              ))}
              {aud.refis.items.length > 8 && (
                <p className="text-nota text-amber-800">…y {aud.refis.items.length - 8} más</p>
              )}
            </div>
            <button onClick={onDeclararRefis}
                    className="btn-primary w-full justify-center text-aux mt-2">
              🍊 Ir a declararlas
            </button>
          </div>
        )}
      </div>

      {/* El saldo de la revisión */}
      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-aux space-y-1">
        <div className="flex justify-between"><span className="text-gray-600">Deuda de hoy</span>
          <strong>{fmt(aud.deuda, mo)}</strong></div>
        {aud.sobranteDup > 0 && (
          <div className="flex justify-between"><span className="text-gray-600">Compras repetidas</span>
            <strong className="text-rose-700">− {fmt(aud.sobranteDup, mo)}</strong></div>
        )}
        {aud.refis.tope > 0 && (
          <div className="flex justify-between"><span className="text-gray-600">Capital de las refis</span>
            <strong className="text-amber-700">− hasta {fmt(aud.refis.tope, mo)}</strong></div>
        )}
        <div className="flex justify-between pt-1 border-t border-gray-200">
          <span className="text-gray-700 font-medium">Quedaría</span>
          <strong className="text-gray-900">{fmt(aud.quedaria, mo)}</strong>
        </div>
        {aud.segunBanco > 0 && aud.sinExplicar > 1000 && (
          <p className="text-aux text-gray-500 pt-1 leading-relaxed">
            Todavía quedarían <strong>{fmt(aud.sinExplicar, mo)}</strong> sin explicar por estas dos
            causas. Puede ser una compra vieja cargada dos veces con nombres distintos, o un pago del
            resumen que no llegó a registrarse. Mirá 🧾 Movim. ordenado por monto.
          </p>
        )}
      </div>

      <p className="text-aux text-gray-500 leading-relaxed">
        Nada se borra solo: la app propone y vos decidís. {aud.totalGastos} gastos revisados en esta
        tarjeta.
      </p>

      <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>
    </ModalBase>
  )
}
