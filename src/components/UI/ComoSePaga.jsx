// src/components/UI/ComoSePaga.jsx
//
// v2.547.0: ¿LO PAGASTE VOS O TE LO DEBITARON?
//
// "Automático NO debe estar dentro de la sección de comportamiento, porque
// automático no describe el comportamiento temporal del gasto: describe la
// modalidad de cobro."
//
// Tiene razón, y son dos preguntas que se cruzan:
//
//   Internet   🟢 Necesario · 🔄 Recurrente · ✋ lo pago yo
//   MELI+      🔴 Ocio      · 🔄 Recurrente · 🔄 débito automático
//
// El desdoble existía desde la v2.214.0 pero vivía suelto adentro del editor
// de un movimiento. Acá queda como componente para que todas las pantallas
// pregunten lo mismo, en vez de armar cada una su versión.
//
// ⚠️ Es la MISMA marca de siempre (`debito_automatico` del comprobante). No se
// inventó un campo nuevo: la regla es no duplicar dimensiones.

/** Los tipos donde la pregunta tiene sentido. En efectivo no hay débito. */
export const ADMITE_DEBITO_AUTOMATICO = ['pago_debito', 'pago_tarjeta', 'transferencia_enviada']

export const admiteDebitoAutomatico = (c) =>
  !!c && ADMITE_DEBITO_AUTOMATICO.includes(c.tipo) && !c.rendimiento && !c.interna

export default function ComoSePaga({ value = false, onChange, sugerido = null }) {
  return (
    <div>
      <div className="flex gap-1.5">
        <button type="button" onClick={() => onChange(false)}
                title="Lo pagaste vos: entraste a la app del banco, o lo pagaste en la caja"
                className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors border ${
                  !value ? 'bg-gray-700 text-white border-gray-700'
                         : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'
                }`}>✋ Lo pagué yo</button>
        <button type="button" onClick={() => onChange(true)}
                title="Sale solo de la cuenta o de la tarjeta, sin que nadie lo apruebe"
                className={`flex-1 px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors border ${
                  value ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-teal-400'
                }`}>🔄 Débito automático</button>
      </div>
      {/* El foquito propone, como en las otras dos dimensiones. Nunca aplica. */}
      {sugerido?.si && !value && (
        <button type="button" onClick={() => onChange(true)}
                className="mt-1.5 text-aux text-brand-600 hover:text-brand-700 font-semibold text-left">
          💡 ¿Es débito automático? — marcar
          {sugerido.motivo && (
            <span className="block text-nota font-normal text-gray-500 leading-relaxed">{sugerido.motivo}</span>
          )}
        </button>
      )}
    </div>
  )
}
