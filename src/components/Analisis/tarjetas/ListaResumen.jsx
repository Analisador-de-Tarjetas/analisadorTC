// src/components/Analisis/tarjetas/ListaResumen.jsx
//
// v2.540.0: EL RESUMEN COMO LO MANDA EL BANCO.
//
// "¿Habría posibilidad de que agregues una cuarta vista que sea modo RESUMEN
// tipo lista, como es el resumen que viene de Visa, y que se pueda ordenar por
// fecha?"
//
// Las otras dos vistas AGRUPAN —por plan de cuotas o por tus grupos— y para
// leer están mejor. Pero puntear contra el papel es otra cosa: el resumen del
// banco es una lista sola, corrida, ordenada por fecha, con la fecha a la
// izquierda, el comercio en el medio y el importe a la derecha. Cruzar renglón
// contra renglón con la lista agrupada obliga a saltar entre secciones.
//
// Acá la lista tiene la MISMA forma que el papel, incluido el código de cuota
// del banco ("C.04/15" = cuota 4 de 15), para poder ir con el dedo por las dos
// columnas a la vez.
//
// ⚠️ Es la MISMA lista de cuotas que las otras vistas (`cuotasVisibles`), con
// los mismos filtros: es otra forma de mostrar, no otro cálculo.
//
// v2.857.0: el tilde de acá es el PUNTEO de este resumen (`tildados`), no el ✅
// `controlado` de la compra que usan las vistas por plan: se puede destildar
// todo y volver a puntear sin perder lo controlado allá. Y ↑↓ acomodan el
// renglón como lo lista el banco (`orden`). Ver utils/punteoResumen.js.
import { nombreEfectivo, isoADDMM } from '../../../utils/tarjetas'
import { claveFila, ordenarComoResumen } from '../../../utils/punteoResumen'
import { cuotasComoElBanco } from '../../../utils/divisionCategorias' // v2.869.0

/** El código de cuota como lo escribe el banco: C.04/15. Un pago no lleva. */
export const codigoCuota = (k, n) =>
  n > 1 ? `C.${String(k).padStart(2, '0')}/${String(n).padStart(2, '0')}` : ''

export default function ListaResumen({
  cuotas = [], fmt, moneda, orden = 'asc', onOrden, onVer,
  tildados = [], ordenManual = [], onTildar, onMover, guardando = null,
}) {
  // v2.869.0: 🧾 un ticket dividido es UN renglón del banco, con la suma de sus partes
  const comoPapel = ordenarComoResumen(cuotasComoElBanco(cuotas), ordenManual)
  const filas = orden === 'asc' ? comoPapel : [...comoPapel].reverse()
  const tildado = new Set(tildados)
  const total = filas.reduce((s, q) => s + q.montoCuota, 0)
  const faltan = filas.filter(q => !tildado.has(claveFila(q))).length
  // En la vista dada vuelta, "arriba" en pantalla es "más nuevo" en el papel
  const haciaArriba = orden === 'asc' ? -1 : 1

  if (filas.length === 0) {
    return <p className="text-center text-aux text-gray-500 py-4">Nada que mostrar con este filtro</p>
  }

  return (
    <div className="rounded-lg border border-gray-200 overflow-hidden">
      {/* La tabla es angosta a propósito, pero un comercio largo más un importe
          de siete cifras no entran en 412px: el ancho sobrante scrollea SOLO
          acá adentro, nunca la página. */}
      <div className="overflow-x-auto">
        <table className="w-full text-aux">
          <thead>
            <tr className="bg-gray-100 text-gray-500 uppercase text-nota">
              <th className="text-left font-semibold px-2 py-2 whitespace-nowrap">
                <button type="button" onClick={() => onOrden?.(orden === 'asc' ? 'desc' : 'asc')}
                        title={orden === 'asc'
                          ? 'De la más vieja a la más nueva (como el resumen del banco) — tocá para dar vuelta'
                          : 'De la más nueva a la más vieja — tocá para dar vuelta'}
                        className="uppercase font-semibold hover:text-gray-800 transition-colors">
                  Fecha {orden === 'asc' ? '↑' : '↓'}
                </button>
              </th>
              <th className="text-left font-semibold px-2 py-2">Detalle de transacción</th>
              <th className="text-right font-semibold px-2 py-2 whitespace-nowrap">Pesos</th>
              {onMover && <th className="px-1 py-2"><span className="sr-only">Orden</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filas.map((q, i) => {
              const clave = claveFila(q)
              const ok = tildado.has(clave)
              return (
              <tr key={clave} data-fila-resumen={clave} data-punteada={ok || undefined}
                  className={`transition-colors ${ok ? 'bg-emerald-100/70' : 'hover:bg-gray-50'}`}>
                <td className="px-2 py-2 whitespace-nowrap text-gray-500 align-top">
                  {/* El tilde va acá, pegado a la fecha, que es por donde uno
                      baja con el dedo cuando puntea. */}
                  <button type="button" onClick={() => onTildar?.(clave)} disabled={guardando === clave}
                          aria-pressed={ok} data-puntear={clave}
                          title={ok ? 'Punteado contra el resumen — tocá para destildar' : 'Marcar como punteado contra el resumen'}
                          className="mr-1">{ok ? '✅' : '☐'}</button>
                  {isoADDMM(q.comp.fecha)}
                </td>
                <td className="px-2 py-2 align-top">
                  <button type="button" onClick={() => onVer?.(q.comp)}
                          className="text-left text-gray-800 hover:text-brand-600 transition-colors"
                          title="Ver el movimiento">
                    {nombreEfectivo(q.comp)}
                  </button>
                  {(codigoCuota(q.k, q.n) || q.salteada) && (
                    <span className="ml-1.5 text-nota text-gray-500 whitespace-nowrap">
                      {codigoCuota(q.k, q.n)}{q.reubicada ? ' ↪️' : q.salteada ? ' 🚫' : ''}
                    </span>
                  )}
                  {/* v2.714.0: qué se compró, a la par del nombre del banco —
                      "MOD*VTEX_MKP_VH_NA" no dice que era la heladera */}
                  {q._partes > 1 && (
                    <span className="ml-1.5 text-nota text-blue-700 whitespace-nowrap" data-ticket-banco>🧾 {q._partes} partes</span>
                  )}
                  {(q._partes > 1 ? q._conceptos.length > 0 : (q.comp.concepto || q.comp.notas)) && (
                    <span className="ml-1.5 text-nota text-gray-500" data-descripcion>
                      · {q._partes > 1 ? q._conceptos.join(' + ') : (q.comp.concepto || q.comp.notas)}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 text-right font-semibold text-gray-800 whitespace-nowrap align-top">
                  {fmt(q.montoCuota, moneda)}
                </td>
                {onMover && (
                  <td className="px-1 align-top whitespace-nowrap">
                    <button type="button" onClick={() => onMover(clave, haciaArriba)} disabled={i === 0}
                            data-subir={clave} aria-label="Subir un lugar"
                            className="px-1.5 py-2 text-gray-500 hover:text-brand-600 disabled:text-gray-400 disabled:opacity-40">▲</button>
                    <button type="button" onClick={() => onMover(clave, -haciaArriba)} disabled={i === filas.length - 1}
                            data-bajar={clave} aria-label="Bajar un lugar"
                            className="px-1.5 py-2 text-gray-500 hover:text-brand-600 disabled:text-gray-400 disabled:opacity-40">▼</button>
                  </td>
                )}
              </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="bg-gray-50 border-t border-gray-200">
              <td className="px-2 py-2 text-nota text-gray-500 whitespace-nowrap">
                {filas.length} {filas.length === 1 ? 'renglón' : 'renglones'}
              </td>
              <td className="px-2 py-2 text-nota text-gray-500">
                {faltan === 0 ? '✅ todo punteado' : `${faltan} sin puntear`}
              </td>
              <td className="px-2 py-2 text-right font-bold text-gray-900 whitespace-nowrap">
                {fmt(total, moneda)}
              </td>
              {onMover && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
