// src/components/Categorias/CalendarioDelCasillero.jsx
//
// v2.588.0: 📅 EL CALENDARIO DE ESTE CASILLERO.
//
// "Agreguemos una pestaña más que sea calendario, justamente un calendario que
// marque la evolución del gasto, y aparte que tenga una opción adentro para
// comparar ese mismo día cómo iba el gasto con relación a meses pasados que
// tengan datos cargados."
//
// Las otras dos solapas contestan QUÉ hay acá adentro (uno por uno) y EN QUÉ
// se repite (agrupados). Esta contesta CUÁNDO, que es otra pregunta: cinco
// movimientos de "Comidas con gusto" repartidos en el mes no son lo mismo que
// los cinco en tres días.
//
// ⚠️ Es el calendario de ESTE casillero, no el de la app. El de Admin →
// Calendario mira todo el hogar; acá se mira una finalidad y una categoría,
// que es lo que se está revisando en este modal.
//
// ⚠️ La grilla la arma `armarMesCalendario`, la misma de Admin → Calendario:
// no hay un segundo calendario en el proyecto. Lo único propio de acá es el
// ACUMULADO y la comparación contra los meses anteriores, que viven en
// `utils/ritmoDelGasto.js`.
import { useMemo, useState } from 'react'
import { armarMesCalendario, montoCorto, claseCalor } from '../../utils/calendarioMes'
import { compararAlDia, acumuladoPorDia } from '../../utils/ritmoDelGasto'
import { formatMonto } from '../../utils/dinero'
import { mesLabelKey, mesesEntreKeys } from '../../utils/fechasMes'
import { hoyISO } from '../../utils/fechas'
import BarraMeses from '../UI/BarraMeses'
import ComparacionDeDias from '../UI/ComparacionDeDias' // v2.590.0

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

const valorDe = (c) => Number(c?._valor ?? c?.monto) || 0
const sumaMeses = (mes, n) => {
  const [a, m] = String(mes).split('-').map(Number)
  const d = new Date(a, (m - 1) + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const restaMeses = (a, b) => mesesEntreKeys(b, a) ?? 0

/**
 * @param movimientos  los de ESTE casillero, de todos los meses que haya
 * @param mesInicial   con qué mes abre (el que se estaba mirando)
 * @param hoy          ⚠️ se INYECTA. Este componente cambia de respuesta según
 *                     el día (arranca comparando al día de hoy), así que con
 *                     `hoyISO()` adentro sus pruebas dirían una cosa distinta
 *                     cada mañana — y un test que depende del entorno es un
 *                     deploy roto esperando (CLAUDE.md, v2.440.0).
 */
export default function CalendarioDelCasillero({
  movimientos = [], mesInicial = '', hoy = hoyISO(),
  // v2.589.0: cómo se llama una categoría. Con el calendario de una FINALIDAD
  // entera, el día trae gastos de varias categorías y decir solo "$29.154 en 2
  // movimientos" esconde justo el dato que se vino a buscar. Con un casillero
  // (una sola categoría) no se muestra: sería repetir el título del modal.
  labelCategoria = null,
  // v2.892.0: con `onElegirDia(fecha)` el calendario sirve también para ELEGIR
  // un día (Movimientos → 📅 Un día): el día tocado se compara como siempre y
  // un botón lo manda a la pantalla. Es el mismo calendario, no un segundo.
  onElegirDia = null, textoElegir = 'Ver los movimientos de ese día',
}) {
  const mesDeHoy = hoy.slice(0, 7)
  const base = mesInicial || mesDeHoy
  const [mes, setMes] = useState(base)
  // El día contra el que se compara. Arranca en HOY si el mes es el actual —
  // que es la pregunta de verdad: "a esta altura, ¿cómo vengo?".
  const [dia, setDia] = useState(() =>
    (base === mesDeHoy ? Number(hoy.slice(8, 10)) : 0))
  const [comparar, setComparar] = useState(false)

  const { grilla, stats, maxGasto } = useMemo(() => armarMesCalendario(movimientos, mes, {
    // ⚠️ Acá TODO lo que llega es gasto de este casillero: la lista ya viene
    // filtrada por el modal (`movimientosParaClasificar`). Volver a decidir qué
    // es gasto sería una segunda regla, y daría otro número que el título.
    esGasto: () => true,
    hoy: new Date(`${hoy}T12:00:00`),
  }), [movimientos, mes, hoy])

  // Las categorías de ese día, de mayor a menor. Solo tienen algo que decir
  // cuando hay más de una: con una sola es el título del modal otra vez.

  const serie = useMemo(() => acumuladoPorDia(movimientos, mes, { valorDe }),
    [movimientos, mes])

  // Sin día elegido se compara el último día con movimientos: es el que tiene
  // algo para decir. Con el mes vacío, el último del mes.
  const diaEfectivo = dia || (serie.filter(d => d.delDia > 0).pop()?.dia || serie.length)
  const comp = useMemo(
    () => compararAlDia(movimientos, { mes, dia: diaEfectivo, valorDe }),
    [movimientos, mes, diaEfectivo])

  const fmt = (v) => formatMonto(v)
  const delDia = grilla.find(g => g && g.dia === diaEfectivo)
  const acumHoy = serie.find(d => d.dia === diaEfectivo)?.acumulado || 0

  return (
    <div className="space-y-2">
      <BarraMeses offset={restaMeses(mes, mesDeHoy)}
                  onOffset={(o) => { setMes(sumaMeses(mesDeHoy, o)); setDia(0) }}
                  label={mesLabelKey(mes)}
                  subLabel={`${fmt(stats.gastoTotal)} · ${stats.cantMovs} ${stats.cantMovs === 1 ? 'movimiento' : 'movimientos'}`} />

      {/* ─── LA GRILLA ─── */}
      <div className="grid grid-cols-7 gap-0.5">
        {DIAS.map(d => (
          <div key={d} className="text-nota text-gray-400 text-center py-1">{d}</div>
        ))}
        {grilla.map((g, i) => {
          if (!g) return <div key={`h${i}`} />
          const elegido = g.dia === diaEfectivo
          return (
            <button key={g.fecha} type="button"
                    onClick={() => setDia(d => (d === g.dia ? 0 : g.dia))}
                    className={`rounded-lg py-1 min-h-[40px] text-center transition-all ${
                      claseCalor(g.gasto, 0, maxGasto)
                    } ${elegido ? 'ring-2 ring-brand-500' : 'ring-1 ring-gray-100'}`}>
              <p className={`text-nota ${g.fecha === hoy ? 'font-bold text-brand-600' : 'text-gray-500'}`}>
                {g.dia}
              </p>
              {g.gasto > 0 && (
                <p className="text-nota font-semibold text-gray-800 leading-tight">
                  {montoCorto(g.gasto)}
                </p>
              )}
            </button>
          )
        })}
      </div>

      {/* ─── LA EVOLUCIÓN: cuánto llevabas ESE día ─── */}
      <div className="rounded-xl bg-gray-50 p-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-aux font-semibold text-gray-800">
            Al día {diaEfectivo}
            {delDia?.fecha === hoy && <span className="text-gray-500 font-normal"> (hoy)</span>}
          </p>
          <p className="text-aux font-bold text-gray-900">{fmt(acumHoy)}</p>
        </div>
        <p className="text-nota text-gray-500 leading-relaxed mt-0.5">
          {delDia && delDia.gasto > 0
            ? `Ese día: ${fmt(delDia.gasto)} en ${delDia.cantidad} ${delDia.cantidad === 1 ? 'movimiento' : 'movimientos'}.`
            : 'Ese día no hubo movimientos acá.'}
          {' '}Tocá otro día para mover la comparación.
        </p>
        {labelCategoria && delDia && delDia.categorias.length > 1 && (
          <p className="text-nota text-gray-600 leading-relaxed mt-1">
            {delDia.categorias.map(c => `${labelCategoria(c.valor) || c.valor} ${fmt(c.total)}`)
              .join(' · ')}
          </p>
        )}
      </div>

      {onElegirDia && delDia && (
        <button type="button" onClick={() => onElegirDia(delDia.fecha)} data-elegir-dia={delDia.fecha}
                className="btn-primary w-full justify-center">
          🔍 {textoElegir} ({delDia.fecha.slice(8, 10)}/{delDia.fecha.slice(5, 7)})
        </button>
      )}

      {/* ─── LA COMPARACIÓN CONTRA LOS MESES DE ANTES ─── */}
      <button type="button" onClick={() => setComparar(v => !v)}
              className="w-full py-2 text-aux font-semibold text-brand-600 hover:text-brand-700">
        {comparar ? 'Ocultar la comparación' : '📊 Comparar con meses anteriores'}
      </button>

      {comparar && (
        <ComparacionDeDias dia={diaEfectivo} fmt={fmt}
                           flujos={[{ id: 'gasto', comp, tono: 'brand', flujo: 'egreso' }]} />
      )}
    </div>
  )
}
