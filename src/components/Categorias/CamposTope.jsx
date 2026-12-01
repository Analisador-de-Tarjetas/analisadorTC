// src/components/Categorias/CamposTope.jsx
//
// v2.520.0: EL TOPE DE ESTE MES, Y EL DE TODOS LOS DEMÁS.
//
// El pedido fue "los topes tienen que ser por mes y no generales", y tiene
// razón: diciembre no es marzo. Pero un tope que hay que cargar TODOS los meses
// se deja de cargar en el segundo mes — es exactamente lo que hizo fracasar el
// primer intento (la solapa 🎯 Presupuesto, v2.297.0, "pidiendo que le cargues
// números a mano").
//
// Por eso son dos campos y no uno:
//
//   el de ESTE mes    lo que vale ahora. Se cambia sin tocar los otros meses.
//   el de siempre     el que rige cuando el mes no tiene el suyo.
//
// El de siempre es lo que hace que el tope siga existiendo en octubre sin que
// nadie se acuerde. El del mes es lo que deja subirlo en diciembre y que enero
// vuelva solo a lo de antes.
import { labelMes } from '../../utils/fechas'
import { formatMonto } from '../../utils/dinero'

export default function CamposTope({ tope, setTope, topeMes, setTopeMes, mes, ayuda = '',
                                     id = 'tope' }) {
  const nombreMes = labelMes(mes)
  const hayDelMes = String(topeMes ?? '') !== ''
  const rige = hayDelMes ? Number(topeMes) || 0 : Number(tope) || 0

  return (
    <div className="space-y-2">
      <div>
        <label className="label" htmlFor={`${id}-mes`}>
          🎯 Tope de <span className="capitalize">{nombreMes}</span>
        </label>
        <input id={`${id}-mes`} type="number" inputMode="decimal" min="0" className="input"
               placeholder={Number(tope) > 0 ? `${tope} (el de siempre)` : 'sin tope'}
               value={topeMes} onChange={(e) => setTopeMes(e.target.value)} />
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          {hayDelMes
            ? `Vale solo para ${nombreMes}. Los otros meses siguen con el de abajo.`
            : 'Vacío = usa el de siempre. Ponelo acá si este mes es distinto (diciembre, vacaciones, el colegio arrancando).'}
        </p>
      </div>

      <div>
        <label className="label" htmlFor={`${id}-siempre`}>📌 Tope de todos los meses</label>
        <input id={`${id}-siempre`} type="number" inputMode="decimal" min="0" className="input"
               placeholder="sin tope"
               value={tope} onChange={(e) => setTope(e.target.value)} />
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          Es el que hace que el tope siga existiendo el mes que viene sin que
          tengas que cargarlo de nuevo.
        </p>
      </div>

      <p className={`text-aux leading-relaxed rounded-lg px-2 py-1.5 ${
        rige > 0 ? 'bg-brand-50 text-brand-800' : 'bg-gray-50 text-gray-500'}`}>
        {rige > 0
          ? `En ${nombreMes} rige ${formatMonto(rige)}${hayDelMes ? ' (el de este mes)' : ' (el de siempre)'}. ${ayuda}`
          : 'Sin tope no se avisa nada. Ponelo y la barra aparece sola al cargar un gasto.'}
      </p>
    </div>
  )
}
