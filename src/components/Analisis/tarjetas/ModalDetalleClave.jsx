// src/components/Analisis/tarjetas/ModalDetalleClave.jsx
//
// ─── v2.648.0: LA VENTANITA DE UNA CATEGORÍA ───
//
// "Si aprieto Comidas con gusto, ¿se podría abrir otra ventanita flotante que
// me muestre las estadísticas, en qué se ha gastado, separado por grupo, y
// abajo la comparación con los meses anteriores?"
//
// El renglón de la lente contesta CUÁNTO ($303.013 en 13 cuotas). Esto contesta
// las dos que vienen después: EN QUÉ se fue —el mismo reparto, con las otras
// lentes— y CÓMO VIENE contra los meses anteriores.
//
// ⚠️ ACÁ NO SE CALCULA NADA. El reparto lo hace `repartoDeCuotas` (la misma que
// usa la lente de atrás) y la serie `serieDeClave` + `compararClave`, que
// comparten el núcleo de la comparación con la flecha de los tiles. Si esta
// ventana tuviera su propia cuenta, el número de adentro podría no coincidir
// con el renglón desde el que se abrió.
//
// ⚠️ Y la serie NO se recorta por los filtros de la pantalla de atrás. Abierta
// desde "1 pago", el mes actual muestra lo de 1 pago pero los meses anteriores
// son el resumen entero de esa categoría: comparar una parte de septiembre
// contra todo agosto diría cualquier cosa. Se dice en la pantalla.
import { useMemo } from 'react'
import ModalBase from '../../UI/ModalBase'
import { formatMonto } from '../../../utils/dinero'
import { mesLabelKey } from '../../../utils/fechasMes'
import { repartoDeCuotas, nombreEfectivo } from '../../../utils/tarjetas'
import { serieDeClave, compararClave } from '../../../utils/estadisticasTarjetas'
import { codigoCuota } from './ListaResumen'

const MESES = 6

export default function ModalDetalleClave({
  clave, cuotas = [], lente, lentes = [], tarjetas = [], comprobantes = [],
  mes, moneda = 'ARS', fmt = formatMonto, deQue = '', onClose,
}) {
  const total = cuotas.reduce((s, q) => s + (Number(q.montoCuota) || 0), 0)

  // Las OTRAS lentes: si viniste por categoría, lo que falta saber es por qué
  // comercio, con qué tarjeta y de qué grupo — no la categoría otra vez.
  const otras = useMemo(() => [
    ...lentes.filter(l => l.id !== lente),
    { id: 'comercio', label: '🏪 Comercio', clave: (q) => nombreEfectivo(q.comp) || 'Sin nombre' },
  ], [lentes, lente])

  const lenteActual = lentes.find(l => l.id === lente)
  const serie = useMemo(() => lenteActual ? serieDeClave(tarjetas, comprobantes, {
    clave: lenteActual.clave, valor: clave, meses: MESES, hasta: mes,
  }) : [], [tarjetas, comprobantes, lenteActual, clave, mes])
  const cmp = useMemo(() => compararClave(serie), [serie])

  const pico = Math.max(...serie.map(m => m.total), 0)

  return (
    <ModalBase titulo={String(clave)} onClose={onClose}
               color="from-brand-600 to-brand-500"
               sub={`${fmt(total, moneda)} · ${cuotas.length} ${cuotas.length === 1 ? 'cuota' : 'cuotas'}${deQue ? ` ${deQue}` : ''} · ${mesLabelKey(mes)}`}>

      {/* ─── EN QUÉ SE FUE ─── */}
      {otras.map(l => {
        const reparto = repartoDeCuotas(cuotas, l.clave)
        if (reparto.length === 0) return null
        return (
          <div key={l.id} className="space-y-1">
            <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">{l.label}</p>
            {reparto.map(r => (
              <div key={r.clave} className="flex items-center gap-2">
                <span className="text-aux text-gray-700 flex-1 min-w-0 truncate">
                  {r.clave}<span className="text-gray-500"> · {r.cant}</span>
                </span>
                <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">
                  {fmt(r.total, moneda)}
                </span>
                <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
                  {total > 0 ? Math.round((r.total / total) * 100) : 0}%
                </span>
              </div>
            ))}
          </div>
        )
      })}

      {/* ─── MES A MES ─── */}
      {serie.length > 1 && (
        <div className="space-y-1 pt-2 border-t border-gray-100">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
              Mes a mes
            </p>
            {cmp && (
              <p className={`text-aux font-semibold ${
                cmp.rumbo === 'sube' ? 'text-rose-700'
                  : cmp.rumbo === 'baja' ? 'text-emerald-700' : 'text-gray-500'}`}>
                {cmp.rumbo === 'sube' ? '↑' : cmp.rumbo === 'baja' ? '↓' : '→'}{' '}
                {/* ⚠️ Un porcentaje sobre cero no existe: no "subió 100%". */}
                {cmp.pct === null
                  ? (cmp.aparecio ? 'nuevo este mes' : 'sigue en cero')
                  : `${cmp.pct > 0 ? '+' : ''}${cmp.pct}% vs ${mesLabelKey(cmp.mesPrevio)}`}
              </p>
            )}
          </div>

          {serie.map(m => (
            <div key={m.mes} className="flex items-center gap-2">
              <span className={`text-aux w-24 shrink-0 truncate ${
                m.mes === mes ? 'font-semibold text-gray-800' : 'text-gray-600'}`}>
                {mesLabelKey(m.mes)}
              </span>
              {/* La barra es para ver la FORMA de la serie; el número al lado es
                  el dato. Una barra sola no se puede leer contra otro mes. */}
              <span className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
                <span className={`block h-full rounded-full ${
                  m.mes === mes ? 'bg-brand-500' : 'bg-gray-300'}`}
                      style={{ width: `${pico > 0 ? (m.total / pico) * 100 : 0}%` }} />
              </span>
              <span className="text-aux text-gray-700 whitespace-nowrap tabular-nums">
                {fmt(m.total, moneda)}
              </span>
            </div>
          ))}

          {cmp && cmp.promedioPct !== null && (
            <p className="text-nota text-gray-500 leading-relaxed pt-1">
              El promedio de los {MESES - 1} meses anteriores fue {fmt(cmp.promedio, moneda)}
              {' '}({cmp.promedioPct > 0 ? '+' : ''}{cmp.promedioPct}% contra este).
              {' '}Contra el mes pasado solo, un mes raro parece una tendencia.
            </p>
          )}

          {/* ⚠️ Lo que la serie NO es, dicho. Abierta desde un filtro, el mes
              actual es una parte y los anteriores el resumen entero. */}
          {deQue && (
            <p className="text-nota text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
              Los meses anteriores son de <strong>todo el resumen</strong>, no solo {deQue}:
              comparar una parte de este mes contra el mes entero anterior no diría nada.
            </p>
          )}
        </div>
      )}

      {/* ─── LAS CUOTAS, UNA POR UNA ─── */}
      <div className="space-y-1 pt-2 border-t border-gray-100">
        <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
          {cuotas.length === 1 ? 'La cuota' : `Las ${cuotas.length} cuotas`} de {mesLabelKey(mes)}
        </p>
        <div className="rounded-lg border border-gray-200 divide-y divide-gray-100">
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
      </div>
      {/* ⚠️ Sin esto la ventanita solo se cierra tocando afuera, que en el
          teléfono no se descubre — y atrás hay otro modal, así que el gesto de
          "tocar afuera" es todavía más ambiguo. Lo cazó una prueba. */}
      <button onClick={onClose} className="btn-secondary w-full justify-center">
        Volver al resumen
      </button>
    </ModalBase>
  )
}
