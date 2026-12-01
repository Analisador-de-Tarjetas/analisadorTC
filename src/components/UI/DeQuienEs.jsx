// src/components/UI/DeQuienEs.jsx
//
// v2.556.0: ¿ESTE GASTO ES TUYO O LO HICISTE PARA OTRO?
//
// Mismo contrato y misma forma que `<ComoSePaga>`: dos botones, una respuesta,
// y el detalle (de quién) solo si hace falta. Es una dimensión más del
// movimiento y no pisa ninguna de las otras — una compra para un tercero puede
// ser igual 🔴 Ocio o 🔄 Recurrente, eso es de quien la consume.
//
// ⚠️ Lo que la marca NO hace: sacar la compra de la tarjeta. El banco te la
// cobra igual y el resumen tiene que seguir coincidiendo con el papel.
import { terceroDe } from '../../utils/terceros'

export default function DeQuienEs({ value = false, nombre = '', onChange, sugerencias = [] }) {
  const marcar = (esDeOtro) => onChange({ de_tercero: esDeOtro, tercero: esDeOtro ? nombre : '' })

  return (
    <div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => marcar(false)}
                title="Lo consumiste vos o el hogar"
                className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors border ${
                  !value ? 'bg-gray-700 text-white border-gray-700'
                         : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
                }`}>🏠 Es nuestro</button>
        <button type="button" onClick={() => marcar(true)}
                title="Lo pagaste vos pero es de otra persona y te lo devuelve"
                className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors border ${
                  value ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-indigo-400'
                }`}>👤 Es de otro</button>
      </div>

      {value && (
        <div className="mt-1.5 animate-slide-up">
          <input type="text" className="input" value={nombre}
                 list="terceros-conocidos"
                 onChange={(e) => onChange({ de_tercero: true, tercero: e.target.value })}
                 placeholder="¿De quién? (opcional)" />
          <datalist id="terceros-conocidos">
            {sugerencias.map(n => <option key={n} value={n} />)}
          </datalist>
          <p className="text-nota text-gray-500 mt-1 leading-relaxed">
            Sigue en el resumen de la tarjeta y te lo cobran igual —eso no cambia—,
            pero deja de contar como gasto tuyo. Cuando te lo devuelvan, marcá ese
            ingreso igual para que tampoco figure como plata que ganaste.
          </p>
        </div>
      )}
    </div>
  )
}

/** Los nombres ya usados, para ofrecerlos sin tener que escribirlos de nuevo. */
export function tercerosConocidos(comprobantes = []) {
  const vistos = new Set()
  ;(comprobantes || []).forEach(c => {
    const n = terceroDe(c)
    if (n) vistos.add(n)
  })
  return [...vistos].sort((a, b) => a.localeCompare(b))
}
