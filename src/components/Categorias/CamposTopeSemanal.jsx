// src/components/Categorias/CamposTopeSemanal.jsx
//
// v2.552.0: EL TOPE DE LA SEMANA.
//
// "Me gustaría configurar un tope semanal: yo dispongo de $500.000 para cuatro
// semanas, eso se divide, y cuando cargue el gasto me tiene que ir diciendo qué
// me queda de esta semana."
//
// Dos formas de cargarlo, porque son dos maneras de pensarlo:
//
//   📅 REPARTIR   "tengo $500.000 para 4 semanas" → la app divide y deja las
//                 cuatro semanas cargadas, desde la que elijas en el calendario.
//   📌 POR SEMANA "$125.000 todas las semanas" → el de siempre, el que hace que
//                 el tope exista el lunes que viene sin que nadie lo cargue.
//
// El de siempre es el que evita el fracaso del primer intento de presupuestos
// (v2.297.0): un número que hay que cargar cada semana se deja de cargar a la
// segunda.
import { useState } from 'react'
import { formatMonto } from '../../utils/dinero'
import { rangoDeSemana, repartirEnSemanas, semanaDe, topeDeSemana, conTopeDeSemana } from '../../utils/topes'

const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MES = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "lun 7 de sep" */
export function fechaCorta(iso) {
  const [a, m, d] = String(iso || '').split('-').map(Number)
  if (!a || !m || !d) return iso || ''
  const f = new Date(a, m - 1, d)
  return `${DIA[f.getDay()]} ${d} de ${MES[m]}`
}

/** "7 → 13 de septiembre", para nombrar una semana entera. */
export function rotuloDeSemana(fechaISO) {
  const r = rangoDeSemana(fechaISO)
  return r ? `${fechaCorta(r.desde)} → ${fechaCorta(r.hasta)}` : ''
}

export default function CamposTopeSemanal({
  entidad, semanas, setSemanas, topeSemana, setTopeSemana, hoy,
}) {
  const [desde, setDesde] = useState(hoy)
  const [cuantas, setCuantas] = useState(4)
  const [total, setTotal] = useState('')

  const cargadas = Object.entries(semanas || {})
    .filter(([, v]) => Number(v) > 0)
    .sort(([a], [b]) => a.localeCompare(b))
  const rigeAhora = topeDeSemana({ semanas, topeSemana: Number(topeSemana) || 0 }, semanaDe(hoy))
  const porSemana = Number(cuantas) > 0 ? (Number(total) || 0) / Number(cuantas) : 0

  const repartir = () => {
    const nuevas = repartirEnSemanas(Number(total) || 0, Number(cuantas) || 0, desde)
    if (Object.keys(nuevas).length === 0) return
    setSemanas({ ...(semanas || {}), ...nuevas })
    setTotal('')
  }

  return (
    <div className="space-y-3">
      <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
        <p className="text-aux font-semibold text-gray-700">📅 Repartir un monto en varias semanas</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="tope-sem-total">Tengo</label>
            <input id="tope-sem-total" type="number" inputMode="decimal" min="0" className="input"
                   placeholder="500000" value={total} onChange={(e) => setTotal(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="tope-sem-cuantas">para (semanas)</label>
            <input id="tope-sem-cuantas" type="number" inputMode="numeric" min="1" max="26"
                   className="input" value={cuantas}
                   onChange={(e) => setCuantas(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="tope-sem-desde">Arrancando la semana del</label>
          <input id="tope-sem-desde" type="date" className="input" value={desde}
                 onChange={(e) => setDesde(e.target.value)} />
          <p className="text-nota text-gray-500 mt-1">
            {desde ? `Esa es la semana ${rotuloDeSemana(desde)}.` : 'Elegí un día de la semana en la que empieza.'}
          </p>
        </div>
        <button type="button" onClick={repartir}
                disabled={!(Number(total) > 0) || !(Number(cuantas) > 0) || !desde}
                className="btn-primary w-full justify-center text-aux disabled:opacity-50">
          {porSemana > 0
            ? `Repartir · ${formatMonto(porSemana)} por semana`
            : 'Repartir'}
        </button>
      </div>

      <div>
        <label className="label" htmlFor="tope-sem-siempre">📌 Tope de todas las semanas</label>
        <input id="tope-sem-siempre" type="number" inputMode="decimal" min="0" className="input"
               placeholder="sin tope semanal" value={topeSemana}
               onChange={(e) => setTopeSemana(e.target.value)} />
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          El que rige cuando la semana no tiene el suyo. Es lo que hace que el tope siga existiendo
          el lunes que viene sin que tengas que cargarlo de nuevo.
        </p>
      </div>

      {cargadas.length > 0 && (
        <div className="space-y-1">
          <p className="text-aux font-semibold text-gray-700">Semanas cargadas</p>
          {cargadas.map(([clave, valor]) => (
            <div key={clave} className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-white border border-gray-200">
              <span className="text-aux text-gray-700 flex-1 min-w-0 truncate">{clave}</span>
              <span className="text-aux font-semibold text-gray-900">{formatMonto(valor)}</span>
              <button type="button"
                      onClick={() => setSemanas(conTopeDeSemana({ semanas }, clave, ''))}
                      title="Sacar el tope de esa semana"
                      className="px-2 py-2 rounded-lg text-aux text-gray-500 hover:text-rose-600 hover:bg-rose-50">
                🗑️
              </button>
            </div>
          ))}
        </div>
      )}

      <p className={`text-aux leading-relaxed rounded-lg px-2 py-1.5 ${
        rigeAhora > 0 ? 'bg-brand-50 text-brand-800' : 'bg-gray-50 text-gray-500'}`}>
        {rigeAhora > 0
          ? `Esta semana (${rotuloDeSemana(hoy)}) rige ${formatMonto(rigeAhora)}. Al cargar un gasto vas a ver cuánto te queda de la semana, además de cuánto te queda del mes.`
          : 'Sin tope semanal no se avisa nada de la semana. El del mes sigue funcionando igual.'}
      </p>
    </div>
  )
}
