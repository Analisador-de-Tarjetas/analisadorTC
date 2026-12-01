// src/components/UI/SelectorRecurrencia.jsx
//
// v2.546.0: "¿este gasto se repite?" — la tercera dimensión.
//
// Mismo contrato que el selector de finalidad, y a propósito: son dos preguntas
// distintas que se contestan igual de rápido. Chips de un toque, las tres que
// resuelven casi todo en pantalla y la periódica detrás de "⚙️ Más"; se
// deselecciona tocando la misma; el foquito propone y explica, nunca aplica.
//
// ⚠️ Y no toca la finalidad. Que MELI+ sea 🔄 recurrente no lo hace Ocio — eso
// lo decidís vos arriba. Un gasto puede ser Recurrente + Necesario (internet),
// Recurrente + Ocio (Netflix) o Recurrente + Variable (nafta).
//
// ⚠️ v2.547.0: acá NO está "automático". Cada cuánto vuelve un gasto y cómo se
// cobra son dos preguntas: internet y MELI+ son los dos recurrentes y solo uno
// se debita solo. Eso se contesta en `<ComoSePaga>`.
import { RECURRENCIAS, recurrenciaInfo, labelRecurrencia, normalizarRecurrencia } from '../../data/recurrencia'

export default function SelectorRecurrencia({ value, onChange, sugerida = null, compacto = false }) {
  const propuesta = typeof sugerida === 'string' ? { id: sugerida, confianza: 'media', motivo: '' } : sugerida
  // v2.547.0: lo guardado con el cuarto comportamiento de la v2.546.0
  // ("automatico") se muestra como Recurrente, que es lo que quiso decir.
  const actual = normalizarRecurrencia(value)
  const elegida = recurrenciaInfo(actual)

  const tocar = (id) => onChange(id === actual ? '' : id)

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {RECURRENCIAS.map(r => (
          <button key={r.id} type="button" onClick={() => tocar(r.id)} title={r.ayuda}
                  className={`px-2.5 py-2 rounded-full text-aux font-semibold border transition-colors ${
                    actual === r.id
                      ? 'bg-gray-800 border-gray-800 text-white'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                  }`}>
            {r.emoji} {r.corto}
          </button>
        ))}
      </div>

      {propuesta?.id && propuesta.id !== actual && (
        <div className="mt-1.5">
          <button type="button" onClick={() => onChange(propuesta.id)}
                  className="text-aux text-brand-600 hover:text-brand-700 font-semibold">
            💡 ¿Es {labelRecurrencia(propuesta.id)}? — usar
            {propuesta.confianza === 'media' && (
              <span className="font-normal text-gray-500"> (no estoy seguro)</span>
            )}
          </button>
          {propuesta.motivo && (
            <p className="text-nota text-gray-500 leading-relaxed mt-0.5">{propuesta.motivo}</p>
          )}
        </div>
      )}

      {propuesta && !propuesta.id && !actual && propuesta.motivo && (
        <p className="mt-1.5 text-nota text-gray-500 leading-relaxed">💡 {propuesta.motivo}</p>
      )}

      {!compacto && (
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          {elegida
            ? elegida.ayuda
            : 'Opcional. Es cada cuánto vuelve el gasto — cómo se cobra es otra pregunta, más abajo.'}
        </p>
      )}
    </div>
  )
}
