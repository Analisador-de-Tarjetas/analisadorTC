// src/components/UI/ComparacionDeDias.jsx
//
// v2.590.0: CÓMO VENÍAS ESE MISMO DÍA, EN CADA MES.
//
// Nació adentro del calendario del casillero (v2.588.0). Cuando el mismo
// bloque tuvo que aparecer en el calendario de una CUENTA —que tiene dos
// flujos, lo que entró y lo que salió— copiarlo habría sido tener dos
// comparaciones que se parecen hasta que una se corrige y la otra no.
//
// ⚠️ Acá NO se calcula nada: entra `comp`, ya armado por `compararAlDia`
// (utils/ritmoDelGasto.js). Este archivo decide cómo se ve, no qué dice.
//
// ⚠️ UN FLUJO POR GRUPO, NUNCA SUMADOS. En una cuenta, que haya entrado más
// que el promedio es una buena noticia y que haya salido más no lo es: son dos
// preguntas y se muestran como dos. El neto de los dos no se dibuja — un solo
// número taparía justo la diferencia.
import { fraseDelRitmo } from '../../utils/ritmoDelGasto'
import { mesLabelKey } from '../../utils/fechasMes'

const BARRA = {
  rose:    { actual: 'bg-rose-600',    resto: 'bg-rose-200' },
  emerald: { actual: 'bg-emerald-600', resto: 'bg-emerald-200' },
  brand:   { actual: 'bg-brand-600',   resto: 'bg-gray-300' },
}

/**
 * @param flujos  [{ id, etiqueta, comp, tono, flujo }]
 *                · `comp`   lo que devuelve `compararAlDia`
 *                · `tono`   'rose' | 'emerald' | 'brand'
 *                · `flujo`  'egreso' | 'ingreso' — cómo se redacta la frase
 * @param dia     el día contra el que se compara
 * @param fmt     cómo se escribe la plata
 */
export default function ComparacionDeDias({ flujos = [], dia, fmt = (v) => String(v) }) {
  const visibles = flujos.filter(f => f?.comp)
  if (!visibles.length) return null
  // Con un solo flujo el rótulo sobra: no hay otro del que distinguirlo.
  const rotular = visibles.length > 1

  return (
    <div className="rounded-xl border border-gray-200 p-2.5 space-y-3 animate-slide-up">
      {/* ⚠️ Acumulado contra acumulado, al MISMO día. Comparar lo que va de
          este mes contra el total del mes pasado es la comparación que siempre
          da bien y nunca sirve. */}
      <p className="text-nota text-gray-500 uppercase tracking-wide">
        Cómo venías el día {dia} de cada mes
      </p>

      {visibles.map(f => {
        const { comp, tono = 'brand', flujo = 'egreso' } = f
        const max = Math.max(comp.actual.acumulado,
          ...comp.anteriores.map(a => a.acumulado), 1)
        return (
          <div key={f.id} className="space-y-2">
            {rotular && (
              <p className="text-aux font-semibold text-gray-800">{f.etiqueta}</p>
            )}
            {comp.hayConQueComparar ? (
              <>
                <Fila etiqueta={mesLabelKey(comp.actual.mes)} monto={comp.actual.acumulado}
                      max={max} fmt={fmt} tono={tono} actual />
                {comp.anteriores.map(a => (
                  <Fila key={a.mes} etiqueta={mesLabelKey(a.mes)} monto={a.acumulado}
                        max={max} fmt={fmt} tono={tono}
                        nota={a.mesTerminado
                          ? `mes entero · terminó en ${fmt(a.total)}`
                          : `terminó en ${fmt(a.total)}`}
                        dif={a.dif} pct={a.pct} aparecio={a.aparecio} />
                ))}
              </>
            ) : null}
            {/* ⚠️ Un mes sin movimientos cargados NO es un mes sin gastos: no
                se dibuja en $0, se dice que no hay con qué comparar. */}
            <p className={`text-aux leading-relaxed ${
              comp.hayConQueComparar ? 'text-gray-700 pt-1' : 'text-gray-500'}`}>
              {fraseDelRitmo(comp, fmt, { flujo })}
            </p>
          </div>
        )
      })}
    </div>
  )
}

/** Un mes de la comparación: su barra, su plata y cuánto cambió. */
function Fila({ etiqueta, monto, max, fmt, nota = '', dif = null, pct = null,
                aparecio = false, actual = false, tono = 'brand' }) {
  const ancho = Math.max(2, Math.round((monto / max) * 100))
  const color = BARRA[tono] || BARRA.brand
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className={`text-aux capitalize truncate ${actual ? 'font-bold text-gray-900' : 'text-gray-600'}`}>
          {etiqueta}{actual && <span className="text-nota font-normal text-gray-500"> · este mes</span>}
        </p>
        <p className={`text-aux shrink-0 ${actual ? 'font-bold text-gray-900' : 'text-gray-600'}`}>
          {fmt(monto)}
        </p>
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden my-1">
        <div className={`h-full rounded-full ${actual ? color.actual : color.resto}`}
             style={{ width: `${ancho}%` }} />
      </div>
      {(nota || dif !== null) && (
        <p className="text-nota text-gray-500 leading-relaxed">
          {nota}
          {dif !== null && dif !== 0 && (
            <>
              {nota ? ' · ' : ''}
              {/* ⚠️ Un porcentaje sobre cero no existe: si aquel mes no tenía
                  nada a esta altura, este no "aumentó 100%", apareció. */}
              {aparecio
                ? 'a esta altura no había nada'
                : `${dif > 0 ? '▲' : '▼'} ${fmt(Math.abs(dif))}${pct !== null ? ` (${Math.abs(pct)}%)` : ''}`}
            </>
          )}
        </p>
      )}
    </div>
  )
}
