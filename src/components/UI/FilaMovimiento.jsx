// src/components/UI/FilaMovimiento.jsx
//
// v2.411.0: UN SOLO RENGLÓN DE MOVIMIENTO PARA TODA LA APP.
//
// El mismo gasto se dibujaba de cuatro formas distintas —Movimientos, el
// listado de una persona, el 📊 de estadísticas y el detalle de una cuenta— y
// se comportaba distinto en cada una. No eran decisiones: cada pantalla se
// escribió en un momento distinto y nadie las volvió a mirar juntas.
//
// Lo que estaba mal, medido:
//   · En el listado de una persona el renglón era un <div>: lo veías y no
//     podías abrirlo. En las otras tres sí. Para corregirle la categoría a un
//     gasto de tu mujer había que salir a buscarlo a otra pantalla.
//   · El 📊 pintaba TODO en rojo, incluso un ingreso, porque esa pantalla lista
//     gastos. El color venía de dónde estabas parado, no del movimiento.
//   · Solo el detalle de cuenta tenía el cuadrado de color que dice entra o
//     sale antes de que leas el número.
//
// La forma que quedó es la de esa cuarta —la mejor de las cuatro— más una
// RANURA de contexto: cada pantalla mete ahí el dato que ahí falta y ninguna
// repite el que ya sabés por el título. En Movimientos, de quién y de qué
// cuenta salió; en el listado de una persona, cuál de sus cuentas; en
// estadísticas, la categoría; en el detalle de la cuenta, nada — estás adentro.
//
// Lo que NO se unificó a propósito: el contenedor de cada pantalla. Los filtros
// de Movimientos, el PDF del listado de una persona, las barras por categoría
// y el saldo de la cuenta siguen siendo de cada una.

import IconoTipo from './IconoTipo'
import { labelTipoComprobante } from '../../utils/tiposComprobante'
import { conAlfa } from '../../utils/laOtraCuenta' // v2.663.0

const num = (v) => Number(v) || 0

/** El nombre de la otra parte: a quién le pagaste, o quién te pagó. */
export function otraParteDe(comp, esIngreso) {
  if (!comp) return 'Sin detalle'
  return esIngreso
    ? (comp.emisor || comp.receptor || comp.concepto || 'Sin detalle')
    : (comp.receptor || comp.emisor || comp.concepto || 'Sin detalle')
}

/**
 * @param comp      el comprobante
 * @param signo     +1 entra · −1 sale · 0 neutro (interna entre cuentas propias).
 *                  Si no viene, se lee de `comp._signo`.
 * @param monto     el importe a mostrar. Si no viene, sale del impacto ya
 *                  anotado (`_impacto`) o del monto del comprobante.
 * @param contexto  LA RANURA: el dato que falta en ESTA pantalla. Nodo o texto.
 * @param badges    [{ texto, clase, title }] — sellos al lado del nombre.
 * @param pie       contenido extra abajo (categoría, quién lo cargó…).
 * @param onAbrir   si viene, el renglón se toca. Si no, queda inerte —
 *                  pero eso hay que decidirlo, no que pase por olvido.
 */
export default function FilaMovimiento({
  comp, fmt, cuentas = null,
  signo = null, monto = null,
  titulo = null, subtitulo = null, contexto = null,
  badges = [], pie = null,
  onAbrir = null, activo = false, className = '',
  // ⚠️ v2.662.0: el FONDO se reemplaza, no se suma. Pasarlo por `className`
  // dejaba dos `bg-*` en el mismo elemento, y en Tailwind gana el que viene
  // después en el CSS generado — no el que viene después en el atributo. Así
  // la fila interna de la v2.660.0 quedaba gris aunque dijera azul.
  fondo = null,
  // Un color para la franja de la izquierda (hex). Va por `style` porque es
  // un dato del usuario —el color de SU cuenta— y no una clase que exista.
  acento = null,
  // v2.663.0: el color de TODA la fila (hex). "Que esté determinado por el
  // color del banco al que va — podría usar el punto que ya está ahí." Pinta
  // el fondo con ese color muy suave, el borde y la franja: la fila entera
  // dice a qué cuenta fue. Gana sobre `fondo` y `acento`.
  tinte = null,
  // v2.949.0: 🧮 el saldo que quedó después del movimiento, chico, debajo del monto
  saldo = null,
}) {
  if (!comp) return null
  const sg = signo !== null ? signo : Math.sign(num(comp._signo))
  const importe = monto !== null ? monto : Math.abs(num(comp._impacto) || num(comp.monto))
  const esIngreso = sg > 0
  const neutro = sg === 0

  const nombre = titulo ?? otraParteDe(comp, esIngreso)
  const Cont = onAbrir ? 'button' : 'div'

  return (
    <Cont
      {...(onAbrir ? { type: 'button', onClick: () => onAbrir(comp), title: 'Ver o editar este movimiento' } : {})}
      style={tinte && !activo ? estiloDeTinte(tinte)
        : acento ? { borderLeft: `4px solid ${acento}` } : undefined}
      className={`w-full text-left rounded-lg p-3 flex items-start gap-3 transition-colors ${
        activo ? 'bg-brand-50 ring-1 ring-brand-200'
          : tinte ? 'hover:brightness-95'
          : fondo ? fondo
          : onAbrir ? 'bg-gray-50 hover:bg-gray-100' : 'bg-gray-50'
      } ${className}`}>

      {/* El cuadrado de color: dice entra o sale ANTES de que leas el número.
          El neutro (plata que pasó de una cuenta tuya a otra tuya) tiene el
          suyo, en vez de disfrazarse de gasto. */}
      <span className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 text-titulo ${
        neutro ? 'bg-blue-100 text-blue-600'
          : esIngreso ? 'bg-emerald-100 text-emerald-600'
          : 'bg-rose-100 text-rose-600'
      }`}>
        <IconoTipo comprobante={comp} cuentas={cuentas} perspectiva={sg ? { signo: sg } : undefined} className="w-4 h-4"
                   fallback={neutro ? '🔄' : esIngreso ? '↓' : '↑'} />
      </span>

      <span className="flex-1 min-w-0">
        {/* ─── v2.476.0: EL MONTO ARRIBA, CON EL TÍTULO ───
            Estaba al costado, centrado y ocupando su ancho fijo, así que los
            datos de abajo se repartían lo que sobraba: en un teléfono de
            412px quedaban 73px para "07:00 · Transferencia enviada" y 100px
            para "🏦 Naranja X (ANA) · Ana Pérez". Se leía el 38% de
            cada dato y el resto era "…". Medido con el navegador, no a ojo.

            Con el monto acá arriba, los renglones de abajo usan los 314px
            enteros y entran completos. */}
        <span className="flex items-baseline gap-1.5 min-w-0">
          <span className="text-cuerpo font-medium text-gray-800 truncate">{nombre}</span>
          {badges.map((b, i) => (
            <span key={i} title={b.title}
                  className={`badge text-nota flex-shrink-0 ${b.clase || 'bg-gray-100 text-gray-600'}`}>
              {b.texto}
            </span>
          ))}
          <span className={`text-cuerpo font-bold whitespace-nowrap flex-shrink-0 ml-auto ${
            neutro ? 'text-blue-600' : esIngreso ? 'text-emerald-600' : 'text-rose-600'
          }`}>
            {neutro ? '' : esIngreso ? '+' : '−'}{fmt(importe, comp.moneda)}
          </span>
        </span>
        {/* En el teléfono cada dato va en su renglón; desde `sm` entran los
            dos en la misma línea, como estaban. Dos `truncate` peleando por
            el mismo renglón cortan LOS DOS. */}
        <span className="flex items-start gap-2 mt-0.5 min-w-0">
        <span className="flex-1 flex flex-col sm:flex-row sm:items-center sm:gap-1.5 text-aux text-gray-500 min-w-0">
          <span className="truncate">
            {subtitulo ?? labelTipoComprobante(comp, cuentas, sg ? { signo: sg } : undefined)}
          </span>
          {contexto && <>
            <span className="hidden sm:inline flex-shrink-0">·</span>
            <span className="truncate">{contexto}</span>
          </>}
        </span>
        {saldo && <span className="text-nota text-gray-500 whitespace-nowrap tabular-nums flex-shrink-0">{saldo}</span>}
        </span>
        {pie}
      </span>
    </Cont>
  )
}

// v2.663.0: el fondo va con el color al 10%, no entero: el importe y el texto
// tienen que seguir leyéndose igual sobre una cuenta amarilla que sobre una
// azul. El color pleno queda para la franja, que es donde se reconoce.
function estiloDeTinte(hex) {
  return {
    borderLeft: `4px solid ${hex}`,
    background: conAlfa(hex, 0.1),
    boxShadow: `inset 0 0 0 1px ${conAlfa(hex, 0.3)}`,
  }
}
