// src/components/History/ModalElegirDia.jsx
//
// v2.892.0: 📅 ELEGIR UN DÍA EN MOVIMIENTOS, CON EL CALENDARIO DE LA APP.
//
// "Un día" abría el selector de fecha del teléfono: una grilla sin un solo
// número. Ahora es `CalendarioDelCasillero`, el calendario que ya usan las
// categorías y las finalidades: cada día dice cuánto se gastó, se ve el
// acumulado y se compara con los meses anteriores; y desde ahí se elige el día
// para filtrar la lista.
//
// ⚠️ Lo que se pinta es el EGRESO del tile (caja o consumo, según el selector
// de arriba), de `egresosPorMovimiento`: el calendario no puede sumar otra cosa
// que el número que tiene encima.
import ModalBase from '../UI/ModalBase'
import CalendarioDelCasillero from '../Categorias/CalendarioDelCasillero'

// `sub` dice qué se pinta (Tarjeta → Movimientos pinta las compras con tarjeta).
export default function ModalElegirDia({ aportes = [], mesInicial, diaActual = null, labelCategoria, modo = 'caja',
                                         sub = null, onElegir, onClose }) {
  const movimientos = aportes.map(({ c, monto }) => ({ ...c, _valor: monto, monto }))
  return (
    <ModalBase titulo="📅 Elegí un día" sub={sub || (modo === 'consumo' ? 'Lo que consumiste cada día' : 'Lo que salió cada día')}
               color="from-brand-600 to-brand-700" onClose={onClose} alto="92dvh">
      <div className="space-y-3" data-modal-elegir-dia>
        {diaActual && (
          <button type="button" onClick={() => onElegir(null)} data-ver-todo-el-mes
                  className="w-full rounded-lg border border-brand-200 bg-brand-50 text-brand-700 text-aux font-semibold py-2">
            ✕ Sacar el día {diaActual.slice(8, 10)}/{diaActual.slice(5, 7)} y ver todo el mes
          </button>
        )}
        <CalendarioDelCasillero movimientos={movimientos} mesInicial={mesInicial}
                                labelCategoria={labelCategoria} onElegirDia={onElegir} />
      </div>
    </ModalBase>
  )
}
