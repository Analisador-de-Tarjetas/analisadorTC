// src/components/UI/BotonOcultarMontos.jsx
// v2.770.0: el 👁️ de "esconder los números", el mismo en todas las pantallas.
// Es UN estado (useOcultarSaldos): prenderlo en Cuentas lo deja prendido en
// Tarjeta, y por eso tiene que poder apagarse desde cualquiera de las dos.
import { useOcultarSaldos } from '../../hooks/useOcultarSaldos'

export default function BotonOcultarMontos({ className = '' }) {
  const { ocultoGlobal: oculto, toggle } = useOcultarSaldos()
  return (
    <button type="button" onClick={toggle} aria-pressed={oculto} data-ocultar-montos
            title={oculto ? 'Mostrar los montos' : 'Esconder los montos'}
            className={`px-3 py-2 rounded-lg text-aux font-semibold border transition-colors ${
              oculto ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:border-brand-300'} ${className}`}>
      {oculto ? '🙈 Montos escondidos' : '👁️ Esconder montos'}
    </button>
  )
}
