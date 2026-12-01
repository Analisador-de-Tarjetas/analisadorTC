// src/components/Analisis/tarjetas/LenteDeCuotas.jsx
//
// ─── v2.625.0: EN QUÉ SE VA ESTA PLATA ───
//
// "Yo le agregaría esta misma barra cuando filtramos por planes de cuotas, para
// poder ver bien en qué se está yendo la plata en tema cuotas."
//
// La lente ya existía desde la v2.544.0, pero solo adentro de UN plan: abrías
// "12 cuotas" y veías en qué se fueron esas seis. Con el filtro de la v2.624.0
// la pregunta subió un escalón —"¿en qué se me va en cuotas, en todas juntas?"—
// y para contestarla había que abrir los ocho planes y sumar de memoria.
//
// Es el mismo componente en los dos lugares, no una copia: un plan solo y un
// conjunto de planes son el mismo dato —una lista de cuotas— mirado con la
// misma lente. Copiarlo habría sido dos repartos que tarde o temprano dejan de
// dar lo mismo.
//
// ─── v2.626.0: Y CADA RENGLÓN FILTRA ───
//
// "¿Y cuando filtramos por categoría, por ejemplo, no podría filtrar los planes
// de abajo?"
//
// Sí. Tocás "🛒 Supermercado · $576.816,97" y abajo quedan los planes donde está
// esa plata — y SOLO esa plata: los renglones se recalculan con las cuotas de
// esa categoría, así suman los $576.816,97 de arriba. Mostrando los planes
// enteros habría dos números que no cierran entre sí, que es justo lo que se
// viene arreglando en toda esta pantalla.
//
// ⚠️ Es opcional (`onClave`): adentro de UN plan los renglones no se tocan —
// filtrar la lista de abajo desde adentro de una de sus filas no querría decir
// nada—. Solo el del cajón lo ofrece.
//
// ⚠️ Acá NO se calcula nada: el reparto lo hace `repartoDeCuotas`, que no sabe
// qué es una categoría ni una tarjeta —la clave se la pasa la lente—.
import { repartoDeCuotas, nombreEfectivo } from '../../../utils/tarjetas'
import { codigoCuota } from './ListaResumen'

/**
 * @param cuotas   las cuotas a repartir (un plan, o todos los de un cajón)
 * @param total    el total contra el que se saca el porcentaje
 * @param lentes   [{ id, label, clave }]
 * @param lente    el id de la elegida
 * @param onLente  cambiarla
 * @param claveActiva  el renglón elegido, o null (v2.626.0)
 * @param onClave  tocar un renglón → filtrar la lista de abajo. Sin esto los
 *                 renglones no se tocan.
 * @param onDetalle  abrir la ventanita de la clave elegida (v2.648.0)
 * @param verMovs  si se listan los movimientos uno por uno
 * @param onVerMovs  alternarlo
 * @param moneda / fmt  cómo se escribe la plata
 */
export default function LenteDeCuotas({
  cuotas = [], total = 0, lentes = [], lente, onLente,
  claveActiva = null, onClave = null,
  // v2.648.0: abrir la ventanita de esa clave. Sin esto no se ofrece.
  onDetalle = null,
  verMovs = false, onVerMovs, moneda = 'ARS', fmt,
}) {
  const actual = lentes.find(l => l.id === lente) || lentes[0]
  if (!actual) return null
  const reparto = repartoDeCuotas(cuotas, actual.clave)

  return (
    <>
      {/* Con qué lente se mira lo de adentro. Es la misma idea que las vistas
          del detalle: los mismos gastos, otra forma de partirlos. */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mt-2">
        {lentes.map(l => (
          /* ⚠️ Cambiar de lente suelta el renglón elegido: "🛒 Supermercado" no
             existe entre las tarjetas, y dejarlo puesto vaciaría la lista sin
             que se entienda por qué. */
          <button key={l.id} type="button"
                  onClick={() => { onClave?.(null); onLente?.(l.id) }}
                  className={`flex-1 py-2 rounded-lg text-nota font-semibold transition-all ${
                    lente === l.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}>{l.label}</button>
        ))}
      </div>

      {reparto.map(r => {
        const sel = claveActiva === r.clave
        const Cont = onClave ? 'button' : 'div'
        return (
          <Cont key={r.clave}
                {...(onClave ? {
                  type: 'button',
                  // El mismo gesto pone y saca, como los tiles de arriba.
                  onClick: () => onClave(sel ? null : r.clave),
                  // ⚠️ Distinto del título de los tiles de arriba ("Ver solo X
                  // en la lista"): si dijeran lo mismo, los dos botones serían
                  // indistinguibles para un lector de pantalla y para una prueba.
                  title: sel ? `Quitar el filtro de ${r.clave}` : `Dejar abajo solo ${r.clave}`,
                } : {})}
                aria-pressed={onClave ? sel : undefined}
                className={`w-full flex items-center gap-2 text-left rounded-lg transition-all
                            ${onClave ? 'px-1.5 py-2 hover:bg-white/70' : ''}
                            ${sel ? 'bg-white ring-1 ring-gray-300' : ''}
                            ${claveActiva && !sel ? 'opacity-50' : ''}`}>
            <span className="text-aux text-gray-700 flex-1 min-w-0 truncate">
              {sel ? '✓ ' : ''}{r.clave}<span className="text-gray-500"> · {r.cant}</span>
            </span>
            <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">
              {fmt(r.total, moneda)}
            </span>
            <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
              {total > 0 ? Math.round((r.total / total) * 100) : 0}%
            </span>
          </Cont>
        )
      })}

      {/* Lo que se está mirando y cómo salir. Sin esto, una lista recortada sin
          explicación se lee como una lista incompleta. */}
      {claveActiva && onClave && (
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" onClick={() => onClave(null)}
                  className="flex-1 min-w-0 text-left text-nota text-gray-600 py-2 leading-relaxed">
            Abajo solo <strong>{claveActiva}</strong>, y los importes son los de esa parte.{' '}
            <span className="underline">✕ ver todo</span>
          </button>
          {/* ⚠️ v2.648.0: LA VENTANITA, ACÁ Y NO EN CADA RENGLÓN.
              "Si aprieto Comidas con gusto, que se abra una ventanita con las
              estadísticas y la comparación con los meses anteriores."
              Tocar el renglón ya FILTRA (v2.626.0), así que el detalle no puede
              robarle ese gesto; y un botón extra en cada fila de una lista de
              catorce es ruido. Acá aparece solo cuando hay una clave elegida,
              que es exactamente cuando tiene sentido. */}
          {onDetalle && (
            <button type="button" onClick={() => onDetalle(claveActiva)}
                    title={`Ver las estadísticas de ${claveActiva}`}
                    className="text-aux font-semibold text-brand-600 py-2 whitespace-nowrap">
              📊 Ver detalle
            </button>
          )}
        </div>
      )}

      {/* Y si con el reparto no alcanza, una por una: es el último "¿por qué es
          ese número?".
          ⚠️ v2.627.0: se llaman CUOTAS DE ESTE MES, no "movimientos". Es
          literalmente lo que se viene a buscar —"tengo que pagar la cuota 1 del
          supermercado, la 3 de la electrónica"— y cada renglón trae su C.03/04. */}
      <button type="button" onClick={() => onVerMovs?.(!verMovs)}
              className="text-aux text-brand-600 font-semibold py-2 text-left">
        {verMovs ? '▾' : '▸'} {verMovs ? 'Ocultar' : 'Ver'}{' '}
        {/* "las 1 cuota" no se dice: con una sola va sin número. */}
        {cuotas.length === 1 ? 'la cuota' : `las ${cuotas.length} cuotas`} de este mes
      </button>
      {verMovs && (
        <div className="rounded-lg bg-white border border-gray-200 divide-y divide-gray-100">
          {[...cuotas].sort((a, b) => b.montoCuota - a.montoCuota).map(q => (
            <div key={`${q.comp.id}-${q.k}`} className="flex items-center gap-2 px-2.5 py-2">
              <span className="text-aux text-gray-800 flex-1 min-w-0 truncate">
                {nombreEfectivo(q.comp)}
                {codigoCuota(q.k, q.n) && (
                  <span className="text-nota text-gray-500"> · {codigoCuota(q.k, q.n)}</span>
                )}
                <span className="block text-nota text-gray-500 truncate">
                  {q._t?.icono || '💳'} {q._t?.nombre}
                </span>
              </span>
              <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">
                {fmt(q.montoCuota, q._t?.moneda || moneda)}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
