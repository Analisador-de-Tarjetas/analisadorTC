// src/components/Analisis/tarjetas/TilesPorTipoDePlan.jsx
//
// ─── v2.622.0: ¿CUÁNTO SE ME VA EN CUOTAS? ───
//
// "Quiero saber, en base a las cuotas actuales del mes, cuánta plata me están
// costando todos esos planes de cuotas. Mi idea es eliminar las
// refinanciaciones FLEX y las cosas en 1 pago, y que solo queden los planes de
// cuotas — es más, las refinanciaciones como el FLEX podrían ir aparte."
//
// La lista de abajo ya tenía una fila por cada plan (3, 4, 5, 6, 9, 12, 15, 24),
// pero para contestar esa pregunta había que sumar ocho renglones a mano. Acá
// está el subtotal, que es el número que uno mira.
//
// ⚠️ Los cuatro cajones PARTEN el resumen: suman el total de cuotas, no una
// parte. Por eso se puede leer como un reparto y por eso los porcentajes cierran
// en 100 — si fuera una selección de algunos, el porcentaje mentiría.
//
// ─── ⚠️ v2.627.0: "ESTE MES", ESCRITO ───
//
// "Yo quiero un tile que me diga: vos este mes pagás tanto de cuotas. Porque no
// me suena, me parece que estás hablando del total que tengo que pagar en
// cuotas. Quizás podemos hacer un tile que diga el total y el parcial del mes."
//
// El número YA era el del mes —la suma de las cuotas que vencen en este
// resumen: la 1 del supermercado, la 3 de la electrónica, la 3 de la
// ferretería— pero el tile no lo decía en ningún lado. Un importe de siete
// cifras sin fecha se lee como un total, y que la duda haya aparecido es la
// prueba de que el rótulo no alcanzaba.
//
// Ahora el tile dice ESTE MES arriba del número grande, y abajo lo que falta de
// esas mismas compras. Con los dos a la vista no hay cuál es cuál que adivinar.
//
// ⚠️ Y el Pago FLEX va SOLO, como se pidió y porque corresponde: una
// refinanciación no es consumo nuevo, es deuda vieja reacomodada. Sumada a las
// compras en cuotas diría que gastaste una plata que no gastaste.
//
// ─── v2.624.0: Y AHORA FILTRAN ───
//
// "Me podés agregar un filtro en planes de cuotas: que si toco ahí me filtre la
// lista de abajo con las cuotas que me marca."
//
// Cada tile es un interruptor de la lista de abajo. Los cuatro, no solo el de
// planes: un tile que se toca al lado de tres que no se tocan es un tile que
// nadie va a tocar.
//
// ⚠️ El tile y el filtro deciden con la MISMA regla (`CAJONES_DE_PLAN`). Si el
// tile contara una cosa y el filtro mostrara otra, tocarlo daría una lista que
// no suma el número del tile y no habría forma de saber cuál de los dos miente.
//
// Acá NO se calcula nada: entra `resumenPorTipoDePlan`, que arma los cajones con
// la misma función que agrupa las filas de abajo.
import { formatMonto } from '../../../utils/dinero'
import { mesLabelKey } from '../../../utils/fechasMes'

// Un color por cajón, con los roles de siempre: `brand` es lo que se compró
// financiado (la respuesta a la pregunta), `fuchsia` el FLEX —el mismo de
// `ESTILOS_PLAN`, que es una escala categórica— y gris lo demás.
// ─── v2.705.0: QUÉ CUENTA CADA CAJÓN, CON SU PALABRA ───
// Una compra en 1 pago no es una "cuota", y un interés tampoco. Cada cajón dice
// qué es lo que cuenta y, en una línea, qué significa su importe.
const UNIDAD = {
  unPago: ['compra', 'compras'],
  planes: ['cuota que vence', 'cuotas que vencen'],
  flex:   ['cuota que vence', 'cuotas que vencen'],
  cargos: ['cargo', 'cargos'],
}
export const unidadDeCajon = (id, n) => {
  const [uno, varios] = UNIDAD[id] || UNIDAD.planes
  return `${n} ${n === 1 ? uno : varios}`
}
const DESCRIPCION = {
  unPago: 'Compras que se pagan completas en este resumen.',
  planes: 'Cuotas de compras financiadas que vencen en este resumen.',
  flex:   'Importe de cuotas que fueron refinanciadas y se pagan mediante FLEX.',
  cargos: 'Intereses, punitorios, IVA, sellos y otros cargos del banco.',
}

const TONO = {
  unPago: 'border-gray-200 bg-white text-gray-800',
  planes: 'border-brand-200 bg-brand-50 text-brand-800',
  flex:   'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800',
  cargos: 'border-gray-200 bg-gray-50 text-gray-700',
}

/**
 * @param datos   lo que devuelve `resumenPorTipoDePlan`
 * @param moneda  la del resumen
 * @param fmt     cómo se escribe la plata
 * @param activo  el id del cajón elegido, o null (v2.624.0)
 * @param onFiltro  tocar un tile → filtrar la lista de abajo. Sin esto los
 *                  tiles no se tocan: un botón que no hace nada es peor que
 *                  un cartel.
 */
export default function TilesPorTipoDePlan({ datos, moneda = 'ARS', fmt = formatMonto,
                                             activo = null, onFiltro = null,
                                             // v2.647.0: cómo viene contra los meses
                                             // anteriores. Es una FUNCIÓN (id → comparación)
                                             // y no un objeto armado, para que el tile no
                                             // tenga que saber qué cajones existen.
                                             comparar = null,
                                             // v2.628.0: qué conjunto están partiendo
                                             deQue = 'del resumen' }) {
  if (!datos || !datos.cajones?.length) return null

  const elegido = datos.cajones.find(c => c.id === activo)

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        {datos.cajones.map(c => {
          const sel = activo === c.id
          // Tocar el que ya está elegido lo suelta: es el mismo gesto para
          // poner y sacar el filtro, sin tener que buscar una ✕.
          const Cont = onFiltro ? 'button' : 'div'
          return (
            <Cont key={c.id}
                  {...(onFiltro ? { type: 'button', onClick: () => onFiltro(sel ? null : c.id) } : {})}
                  aria-pressed={onFiltro ? sel : undefined}
                  /* ⚠️ El tile y el renglón de la lista dicen el MISMO nombre
                     ("🧾 1 pago"), así que sin esto los dos botones quedan
                     indistinguibles — para una prueba y para un lector de
                     pantalla, que leería dos veces lo mismo sin saber cuál hace
                     qué. El título dice qué hace ÉSTE. */
                  title={onFiltro
                    ? (sel ? 'Ver todos los planes en la lista' : `Ver solo ${c.nombre} en la lista`)
                    : undefined}
                  className={`rounded-lg border px-2.5 py-2 min-w-0 text-left transition-all
                              ${TONO[c.id] || TONO.cargos}
                              ${sel ? 'ring-2 ring-offset-1 ring-gray-800' : ''}
                              ${activo && !sel ? 'opacity-50' : ''}`}>
              <p className="text-nota uppercase tracking-wide opacity-80 break-words">
                {sel ? '✓ ' : ''}{c.nombre}
              </p>
              <p className="text-nota opacity-80 mt-0.5 leading-tight">{DESCRIPCION[c.id]}</p>
              <p className="text-nota opacity-90 mt-1">
                {unidadDeCajon(c.id, c.cuotas)} · {c.pct}%
              </p>
              {/* ⚠️ El rótulo que faltaba. El número grande es lo que SALE este
                  mes, no lo que valen las compras. */}
              <p className="text-nota opacity-70 mt-1">Este mes:</p>
              {/* El importe baja de renglón y se puede partir: siete cifras en
                  media pantalla de 412px no entran al lado de nada. */}
              <p className="text-cuerpo font-bold break-words">{fmt(c.monto, moneda)}</p>
              {/* Y el otro número, el que se confundía con éste. Solo si hay algo
                  más que pagar: en 1 pago y en los cargos, lo del mes ES el total
                  y repetirlo sería un renglón que no agrega nada. */}
              {c.restante > c.monto && (
                <p className="text-nota opacity-70 mt-1 leading-tight break-words">
                  Falta en total, con este mes: {fmt(c.restante, moneda)}
                  {c.cuotasRestantes > c.cuotas && <> en {c.cuotasRestantes} cuotas</>}
                </p>
              )}
              {/* ─── ⚠️ v2.647.0: CÓMO VIENE CONTRA LOS MESES ANTERIORES ───
                  "Que pueda hacer una comparación con la cuota de meses
                  pasados, para ver si ha bajado o ha subido."
                  Es lo que PAGÁS, no lo que compraste: sube aunque no compres
                  nada, porque se van acumulando planes viejos. */}
              {(() => {
                const cmp = comparar?.(c.id)
                if (!cmp) return null
                const flecha = cmp.rumbo === 'sube' ? '↑' : cmp.rumbo === 'baja' ? '↓' : '→'
                // ⚠️ Un porcentaje sobre cero no existe: si el mes pasado esto
                // estaba en cero, no "subió 100%" — apareció.
                const texto = cmp.pct === null
                  ? (cmp.aparecio ? 'nuevo este mes' : 'sigue en cero')
                  : `${cmp.pct > 0 ? '+' : ''}${cmp.pct}% vs ${mesLabelKey(cmp.mesPrevio)}`
                return (
                  <p className="text-nota mt-1 leading-tight break-words opacity-90"
                     /* El promedio de los previos va en el título: contra el mes
                        anterior solo, un mes raro parece una tendencia. */
                     title={cmp.promedioPct === null
                       ? `El mes pasado: ${fmt(cmp.previo, moneda)}`
                       : `El mes pasado: ${fmt(cmp.previo, moneda)} · promedio de los anteriores: ${fmt(cmp.promedio, moneda)} (${cmp.promedioPct > 0 ? '+' : ''}${cmp.promedioPct}%)`}>
                    {flecha} {texto}
                  </p>
                )
              })()}
            </Cont>
          )
        })}
      </div>
      {/* ⚠️ Con un filtro puesto, la frase de abajo dejaría de ser cierta para
          lo que se está viendo: se dice lo que se está mirando y cómo salir. */}
      {elegido ? (
        <button type="button" onClick={() => onFiltro?.(null)}
                className="w-full text-left text-nota text-gray-600 py-2 leading-relaxed">
          Abajo solo <strong>{elegido.nombre}</strong>: {unidadDeCajon(elegido.id, elegido.cuotas)},{' '}
          {fmt(elegido.monto, moneda)}.{' '}
          <span className="underline">✕ ver todo</span>
        </button>
      ) : (
        /* ⚠️ Que los cajones SUMAN el resumen se dice, no se deduce: sin esto un
           reparto de cuatro números parece cuatro recortes sueltos. */
        <p className="text-nota text-gray-500">
          {/* ⚠️ v2.628.0: "del resumen" solo es cierto sin filtro arriba. Con uno
              puesto, estos cajones parten ESO, y decir otra cosa sería mentir.
              Y va sin contar los cajones: con uno solo quedaba "Los 1 juntos son
              las 1 cuotas", que no se dice. */}
          {/* v2.705.0: "movimientos", no "cuotas": adentro hay compras en 1 pago y cargos */}
          Todo junto {deQue}: {fmt(datos.total, moneda)}{' '}
          ({datos.cuotas} {datos.cuotas === 1 ? 'movimiento' : 'movimientos'})
          {onFiltro && <span className="text-gray-400"> · tocá uno para filtrar la lista</span>}
        </p>
      )}
    </div>
  )
}
