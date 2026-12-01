// src/components/UI/PasosDelMovimiento.jsx
//
// v2.574.0: LAS DOS PREGUNTAS, CON LA MISMA CARA EN TODOS LADOS.
//
// "Empecemos a homogeneizar los formatos."
//
// La carga manual ya preguntaba así —dirección primero, medio después— y el
// editor tenía su propia fila de seis botones que mezclaba las dos cosas. Estos
// dos componentes son los de la carga manual, sacados a un archivo para que el
// editor use LOS MISMOS y no una copia parecida.
//
// ⚠️ Dos pantallas que se ven igual porque alguien las copió se separan a la
// primera corrección que se hace en una sola. Por eso esto es un componente y
// no una convención de estilo escrita en un comentario.
import { DIRECCIONES } from '../../data/formaDePago'

/** PASO 1: ¿salió o entró plata? Los dos tiles grandes, con su color. */
export function SelectorDireccion({ value, onChange, className = '' }) {
  return (
    <div className={className}>
      <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-2">
        ¿Es un ingreso o un egreso?
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        {DIRECCIONES.map(d => {
          const activo = value === d.id
          const estilo = d.id === 'ingreso'
            ? (activo ? 'bg-emerald-600 text-white border-emerald-600 shadow-md' : 'bg-white border-gray-200 hover:border-emerald-300')
            : (activo ? 'bg-rose-600 text-white border-rose-600 shadow-md'       : 'bg-white border-gray-200 hover:border-rose-300')
          return (
            <button key={d.id} type="button" onClick={() => onChange(d.id)}
                    className={`rounded-2xl p-3 text-center transition-all border ${estilo}`}>
              <div className="text-2xl mb-0.5">{d.icon}</div>
              <p className={`text-aux font-semibold leading-tight ${activo ? 'text-white' : 'text-gray-800'}`}>
                {d.label}
              </p>
              <p className={`text-aux leading-tight mt-0.5 ${activo ? 'text-white/80' : 'text-gray-500'}`}>
                {d.desc}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// v2.903.0: los tiles del medio, más bajos y de a TRES en el teléfono. Eran
// de a dos con p-4 y un ícono de 24px: seis medios ocupaban media pantalla
// antes de llegar al monto. Los usan la carga (FormManual) y la edición
// (ModalEditarComprobante): un solo tamaño para las dos.
export const GRILLA_MEDIO = 'grid grid-cols-3 sm:grid-cols-6 gap-2'
export const claseTileMedio = (activo) => `rounded-xl px-1.5 py-2.5 text-center transition-all border ${
  activo
    ? 'bg-brand-600 text-white border-brand-600 shadow-md'
    : 'bg-white text-gray-700 border-gray-200 hover:border-brand-300 hover:shadow-sm'
}`

/** PASO 2: ¿por dónde? Los tiles del medio, ya filtrados por la dirección. */
export function SelectorMedio({ direccion, medios = [], value, onChange, className = '' }) {
  if (!medios.length) return null
  return (
    <div className={className}>
      <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-2">
        {direccion === 'ingreso' ? '¿Por dónde entró la plata?' : '¿Por dónde salió la plata?'}
      </p>
      <div className={GRILLA_MEDIO}>
        {medios.map(m => {
          const activo = value === m.value
          return (
            <button key={m.value} type="button" onClick={() => onChange(m.value)}
                    className={claseTileMedio(activo)}>
              <div className="text-xl mb-0.5">{m.icono}</div>
              <p className={`text-aux font-semibold leading-tight ${activo ? 'text-white' : 'text-gray-800'}`}>
                {m.label}
              </p>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * La tarjeta con encabezado de color de la carga manual (💵 CUÁNTO Y CUÁNDO,
 * 👤 CON QUIÉN Y QUÉ, 🏦 DE DÓNDE SALE). Es puro envoltorio: agrupa y rotula.
 */
const BORDE = {
  emerald: 'border-emerald-200 bg-emerald-50/30',
  brand:   'border-brand-200 bg-brand-50/30',
  blue:    'border-blue-200 bg-blue-50/30',
  gray:    'border-gray-200 bg-white',
}
const TITULO = {
  emerald: 'text-emerald-700', brand: 'text-brand-700',
  blue: 'text-blue-700',       gray: 'text-gray-500',
}

export function SeccionForm({ titulo, tono = 'gray', children, className = '' }) {
  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${BORDE[tono] || BORDE.gray} ${className}`}>
      <p className={`text-aux font-semibold uppercase tracking-wide ${TITULO[tono] || TITULO.gray}`}>
        {titulo}
      </p>
      {children}
    </div>
  )
}

/**
 * v2.668.0: EL TILE DE COLOR DE CADA PASO, en un solo lugar.
 *
 * "Quiero que la ventana de edición de un movimiento tenga el mismo formato que
 * cuando se carga uno nuevo, con tiles de colores separados por cada paso."
 *
 * La carga manual tenía las clases escritas a mano en cada tarjeta, y el editor
 * separaba los pasos con una línea gris: dos pantallas que cargan lo mismo con
 * dos caras. Ahora las dos piden la clase acá — el color es el del PASO, igual
 * en las dos: 💵 cuánto/cuándo verde, 🏦 cuenta azul, 👤 con quién violeta.
 *
 * Son clases y no un componente para no tener que reescribir el cierre de cada
 * tarjeta de `FormManual`, que es un archivo de 1.300 líneas.
 */
const TILE = {
  emerald: 'card p-4 space-y-3 border-l-4 border-emerald-400 bg-gradient-to-br from-emerald-50/60 to-white',
  blue:    'card p-4 space-y-3 border-l-4 border-blue-400 bg-gradient-to-br from-blue-50/60 to-white',
  brand:   'card p-4 space-y-3 border-l-4 border-brand-400 bg-gradient-to-br from-brand-50/60 to-white',
  gray:    'card p-4 space-y-3 border-l-4 border-gray-300 bg-white',
}
const TITULO_TILE = {
  emerald: 'text-aux font-semibold text-emerald-600 uppercase tracking-wide',
  blue:    'text-aux font-semibold text-blue-600 uppercase tracking-wide',
  brand:   'text-aux font-semibold text-brand-600 uppercase tracking-wide',
  gray:    'text-aux font-semibold text-gray-500 uppercase tracking-wide',
}
export const claseTile       = (tono) => TILE[tono] || TILE.gray
export const claseTituloTile = (tono) => TITULO_TILE[tono] || TITULO_TILE.gray
