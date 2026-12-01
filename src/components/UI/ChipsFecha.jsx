// src/components/UI/ChipsFecha.jsx
// Chips rápidos de fecha + datepicker como fallback

import { fechaRelativa } from '../../utils/detectores'

const CHIPS = [
  { label: 'Hoy',      offset: 0  },
  { label: 'Ayer',     offset: -1 },
  { label: 'Anteayer', offset: -2 },
]

// v2.877.0: `max` (opcional) — la fecha más alta que se puede elegir, p. ej. hoy.
export default function ChipsFecha({ value, onChange, required = false, max = undefined }) {
  return (
    <div>
      <label className="label">Fecha {required && '*'}</label>
      <div className="flex flex-wrap items-center gap-1.5">
        {CHIPS.map(chip => {
          const fecha = fechaRelativa(chip.offset)
          const activo = value === fecha
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => onChange(fecha)}
              className={`px-3 py-2 rounded-lg text-aux font-medium transition-colors ${
                activo
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {chip.label}
            </button>
          )
        })}
        <input
          type="date"
          className="input flex-1 min-w-[140px]"
          value={value}
          max={max}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}
