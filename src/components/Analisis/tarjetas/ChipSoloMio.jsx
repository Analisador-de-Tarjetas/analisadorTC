// src/components/Analisis/tarjetas/ChipSoloMio.jsx
//
// v2.701.0: 👤 SOLO LO MÍO.
//
// "Me dice que tengo 116 mil pesos que son compras de otro: ¿cómo lo reflejo
// en números? Hoy lo resto a mano."
//
// Un interruptor que pasa los totales de "lo que le pagás al banco" a "lo que
// es tuyo". ⚠️ El número del banco NO desaparece: queda debajo, en chico,
// porque es el que hay que pagar el día del vencimiento — lo de otros te lo
// devuelven, pero al banco se lo ponés vos. Es una forma de MIRAR, no un dato:
// por eso vive en este teléfono y no en el hogar.
export default function ChipSoloMio({ activo, onToggle, terceros = 0, fmt, moneda = 'ARS', claro = false }) {
  if (!(terceros > 0)) return null
  return (
    <button type="button" onClick={onToggle} aria-pressed={activo}
            title={activo ? 'Volver a mostrar el total del banco' : 'Mostrar solo lo tuyo, sin las compras de otros'}
            className={`px-3 py-2 rounded-full text-aux font-semibold border transition-colors ${
              activo
                ? 'bg-indigo-600 text-white border-indigo-600'
                : claro ? 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                        : 'bg-white/15 text-white border-white/30 hover:bg-white/25'}`}>
      👤 {activo ? '✓ Solo lo mío' : 'Solo lo mío'}
      <span className="font-normal opacity-80"> · sin {fmt(terceros, moneda)} de otros</span>
    </button>
  )
}
