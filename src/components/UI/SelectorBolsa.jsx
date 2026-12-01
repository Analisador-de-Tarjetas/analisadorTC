// src/components/UI/SelectorBolsa.jsx
//
// ─── v2.645.0: "¿SALE DE UNA PLATA QUE TE DIERON?" ───
//
// ⚠️ ESTO ESTABA SOLO EN EL DETALLE DE UN MOVIMIENTO YA CARGADO.
//
// La v2.644.0 lo puso ahí y describió el flujo al revés: "cargás la tarjeta de
// la comunión y desde ahí decís con qué plata la pagaste". Eso es el
// FORMULARIO DE CARGA, y ahí no estaba — había que guardar el gasto, ir a
// Movimientos, abrirlo y recién entonces marcarlo. El usuario lo fue a buscar
// donde correspondía y no había nada.
//
// Vive en un componente compartido y no copiado en cada pantalla, por la misma
// razón de siempre: dos listas de lo mismo se separan (v2.641.0, cuatro
// catálogos de medios de pago con íconos distintos).
//
// ⚠️ Se maneja por VALOR, no escribiendo: el formulario todavía no tiene un id
// que guardar. Quien lo usa decide si eso va a `dataComp` (al cargar) o a un
// `actualizarComprobante` (al editar).
import { formatMonto } from '../../utils/dinero'
import { bolsasAbiertas } from '../../utils/encargo'

export default function SelectorBolsa({
  value, onChange, comprobantes = [], moneda = 'ARS', className = '',
  titulo = '💰 ¿Sale de una plata que te dieron?',
}) {
  const fmt = (v) => formatMonto(v, moneda)
  // La que ya está elegida se ofrece aunque no le quede saldo: si no, editar
  // el movimiento le sacaría el vínculo sin que nadie lo pida.
  const abiertas = bolsasAbiertas(comprobantes, { incluir: value })

  // Sin ninguna bolsa cargada no se pregunta nada: una sección vacía en un
  // formulario que ya es largo es ruido.
  if (!abiertas.length) return null

  return (
    <div className={`p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl space-y-1.5 ${className}`}>
      <p className="text-aux text-emerald-700 font-medium">{titulo}</p>
      <div className="flex flex-wrap gap-1.5">
        {abiertas.map(b => {
          const activo = value === b.ingreso.id
          // ⚠️ Con dos bolsas del mismo emisor, el nombre solo no alcanza para
          // distinguirlas: va también la fecha.
          const nombre = b.ingreso.emisor || 'Sin nombre'
          return (
            <button key={b.ingreso.id} type="button"
                    onClick={() => onChange(activo ? null : b.ingreso.id)}
                    title={activo ? 'Sacarlo de esta plata' : `Marcarlo como salido de ${nombre}`}
                    className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                      activo ? 'bg-emerald-600 text-white'
                             : 'bg-white text-gray-600 border border-gray-200 hover:border-emerald-400'}`}>
              {activo ? '✓ ' : ''}{nombre}
              <span className={activo ? 'opacity-80' : 'text-gray-500'}>
                {' '}· {b.ingreso.fecha} · quedan {fmt(b.queda)}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-nota text-gray-500 leading-relaxed">
        Marcándolo, esa plata descuenta de su bolsa y sabés cuánto te queda para lo próximo.
      </p>
    </div>
  )
}
