// src/components/Analisis/FinalidadDelMes.jsx
//
// v2.492.0: DE QUÉ ES LO QUE SE PAGA ESE MES.
//
// 📅 Vencimientos ya decía CUÁNTO se paga cada mes y con qué tarjeta. Esto
// agrega la otra dimensión: para qué fueron esas compras. Es la regla 19 del
// rediseño —la finalidad atraviesa toda la Suite— y acá la lectura es muy
// concreta: "de los $780.000 de octubre, $150.000 son salidas de hace meses".
//
// Va como una barra sola y no como una tabla: en Vencimientos la pregunta
// principal sigue siendo cuánto y cuándo. Esto es el color de ese número, no
// un análisis aparte — para eso está 🧠 Plan.
//
// ⚠️ Solo cuenta las CUOTAS de compras financiadas, que es lo que hay en un
// mes futuro. Una compra en 1 pago no llega hasta acá: se termina en su
// resumen y no ata nada.
import { ordenarFinalidades } from '../../utils/tarjetaFinalidad'
import { finalidadInfo, labelFinalidad } from '../../data/finalidades'

const COLOR = {
  emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500',
  blue: 'bg-blue-500', purple: 'bg-purple-500', slate: 'bg-slate-500', gray: 'bg-gray-400',
}

export default function FinalidadDelMes({ datos, fmt }) {
  const filas = ordenarFinalidades(datos?.porFinalidad?.filas || [])
  if (!filas.length || !datos?.total) return null

  return (
    <div className="px-0.5 mb-2">
      {/* Una sola barra partida: se lee de un vistazo cuánto de ese mes es
          cada cosa, sin agregar cinco renglones más a una pantalla que ya
          tiene un renglón por tarjeta y otro por compra. */}
      <div className="flex h-2 rounded-full overflow-hidden bg-gray-100">
        {filas.map(f => (
          <span key={f.id} title={`${labelFinalidad(f.id)} · ${fmt(f.total)}`}
                className={COLOR[finalidadInfo(f.id)?.color] || 'bg-gray-300'}
                style={{ width: `${(f.total / datos.total) * 100}%` }} />
        ))}
      </div>
      <p className="text-nota text-gray-500 mt-1 leading-relaxed">
        {filas.map(f => (
          <span key={f.id} className="mr-2 whitespace-nowrap">
            {f.id === 'sin' ? '⚪ sin clasificar' : labelFinalidad(f.id)} {fmt(f.total)}
          </span>
        ))}
      </p>
    </div>
  )
}
