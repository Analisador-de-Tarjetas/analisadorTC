// src/components/Cuentas/BloqueGastoReal.jsx
//
// v2.956.0: 🛒 el bloque del gasto real, compartido entre el detalle de una
// cuenta y los movimientos de una persona (antes cada pantalla tenía el suyo y
// se habían separado). El gasto real es el número grande; lo que salió y NO es
// gasto (las internas) y lo que cuesta la cuenta van plegados, con el total en
// la línea aunque esté cerrado. Los números salen de estadisticasDeMovimientos:
// acá no se calcula nada.
// v2.958.0: el bloque entero se pliega, como las otras secciones de la cuenta
// (`abiertoGasto` / `onAlternarGasto`, preferencia `gasto`). Plegado queda el
// encabezado con el número; la comparación, el filtro y lo que no es gasto se
// ESCONDEN (siguen montados). El renglón de cuántos movimientos queda afuera:
// un filtro puesto tiene que verse siempre.
import LineaVsTile from '../UI/LineaVsTile'

export default function BloqueGastoReal({ stats, fmt, filtro = null, onGasto, onInternas,
                                          comp = null, cantidad = null, etiquetaFiltro = null,
                                          onQuitarFiltro = null, costo = null, onVerCosto = null,
                                          abierto = false, onAlternar, abiertoGasto = false, onAlternarGasto,
                                          ayuda = 'tocá para ver en qué se fue',
                                          tituloInternas = 'Plata que solo pasó a otra cuenta tuya: no es gasto' }) {
  if (!(stats.egresos > 0 || stats.internosCount > 0)) return null
  const hayCosto = !!costo?.hay
  const pct = stats.pctGasto !== null && stats.pctGasto !== undefined ? Math.round(stats.pctGasto) : null
  const resumen = [
    stats.internas > 0.005 ? `sin ${fmt(stats.internas)} que no son gasto` : null,
    pct !== null ? `${pct}% de lo que entró` : null,
  ].filter(Boolean).join(' · ')
  return (
    <div className="rounded-xl border border-orange-200 bg-orange-50/70 overflow-hidden" data-seccion-tarjeta="gasto"
         data-abierta={abiertoGasto ? 'si' : 'no'}>
      <button type="button" onClick={() => onAlternarGasto?.(!abiertoGasto)} aria-expanded={abiertoGasto}
              data-alternar-seccion="gasto"
              className="w-full px-4 py-2.5 text-left transition-colors hover:bg-orange-100/70">
        {/* arriba el título y el número; abajo qué no entra y "Ver ▾" (los
            tres en una fila no entraban a 360px con un monto de siete cifras) */}
        <span className="flex items-start justify-between gap-3">
          <span className="text-aux font-semibold text-orange-900 min-w-0 break-words pt-0.5">
            🛒 Gasto real
            {filtro === 'gasto' && <span className="font-normal text-orange-700"> · filtrando ✓</span>}
          </span>
          {stats.egresos > 0 && (
            <span className="text-titulo font-bold text-orange-600 tabular-nums whitespace-nowrap flex-shrink-0" data-gasto-real>-{fmt(stats.gastoReal)}</span>
          )}
        </span>
        <span className="flex items-baseline justify-between gap-2 mt-0.5">
          <span className="text-nota text-orange-800 min-w-0 break-words">{resumen}</span>
          <span className="flex items-center gap-1 flex-shrink-0 text-orange-800">
            <span className="text-nota">{abiertoGasto ? 'Ocultar' : 'Ver'}</span>
            <span aria-hidden className={`text-aux inline-block transition-transform ${abiertoGasto ? 'rotate-180' : ''}`}>▾</span>
          </span>
        </span>
      </button>

      <div className={abiertoGasto ? 'px-4 pb-3' : 'hidden'} data-detalle-gasto>
      {stats.egresos > 0 && (
        <button type="button" onClick={() => onGasto?.()} aria-pressed={filtro === 'gasto'} data-filtrar-gasto
                className={`w-full text-left rounded-lg -mx-1 px-1 py-2 transition-colors ${
                  filtro === 'gasto' ? 'bg-orange-100' : 'hover:bg-orange-100/60'}`}>
          <span className="block text-nota font-semibold text-orange-800">
            {filtro === 'gasto' ? '✓ Mostrando solo el gasto real · ver todo' : `🔎 ${ayuda.charAt(0).toUpperCase()}${ayuda.slice(1)}`}
          </span>
          {/* el gasto real contra el mes anterior (al mismo día si es el mes en
              curso), con las barritas de los meses */}
          {comp?.gasto && (
            <span className="block" data-vs-gasto-real>
              <LineaVsTile v={comp.gasto} anterior={comp.anterior} alDia={comp.alDia}
                           entero={comp.entero?.gasto} fila={comp.filas?.gasto} titulo="Gasto real" fondoBlanco />
            </span>
          )}
        </button>
      )}

      {(stats.internosCount > 0 || hayCosto) && (
        <div className="mt-2 rounded-lg border border-orange-200/70 bg-white/60" data-exclusiones-gasto>
          <button type="button" onClick={() => onAlternar?.()} aria-expanded={abierto}
                  data-alternar-seccion="exclusiones"
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left text-nota text-orange-900 hover:bg-orange-100/50 rounded-lg">
            <span className="min-w-0 break-words">
              {stats.internosCount > 0 && <>🔄 {stats.internosCount} {stats.internosCount === 1 ? 'interna' : 'internas'}</>}
              {stats.internas > 0.005 && <> · {fmt(stats.internas)} que no son gasto</>}
              {hayCosto && <>{stats.internosCount > 0 ? ' · ' : ''}🏦 cuesta {fmt(costo.total)}</>}
            </span>
            <span className="flex-shrink-0 flex items-center gap-1">
              {abierto ? 'Ocultar' : 'Ver detalle'}
              <span aria-hidden className={`inline-block transition-transform ${abierto ? 'rotate-180' : ''}`}>▾</span>
            </span>
          </button>
          <div className={abierto ? 'flex flex-wrap items-center gap-1.5 px-2.5 pb-2.5' : 'hidden'} data-detalle-exclusiones>
            {stats.internosCount > 0 && (
              <button type="button" onClick={() => onInternas?.()} title={tituloInternas} data-filtrar-internas
                      className={`text-nota px-2 py-2 rounded-lg border transition-colors ${
                        filtro === 'internas'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-blue-300'}`}>
                🔄 {stats.internosCount} internas
                {stats.internosOut > 0 && (
                  <span className={filtro === 'internas' ? 'text-white/80' : 'text-gray-500'}> −{fmt(stats.internosOut)}</span>
                )}
                <span className={filtro === 'internas' ? 'text-white/80' : 'text-gray-500'}> · {filtro === 'internas' ? 'filtrando ✓' : 'ver en la lista'}</span>
              </button>
            )}
            {/* el costo de la cuenta: aparece solo si hay algo */}
            {hayCosto && onVerCosto && (
              <button type="button" onClick={onVerCosto}
                      title="Retenciones, interés de recargas, impuestos y comisiones"
                      className="text-nota px-2 py-2 rounded-lg border bg-white text-gray-600 border-gray-200 hover:border-slate-400 transition-colors">
                🏦 cuesta <span className="font-semibold text-gray-700">{fmt(costo.total)}</span> · ver de qué
              </button>
            )}
          </div>
        </div>
      )}
      </div>

      {/* Cuántos movimientos y qué filtro está puesto: siempre a la vista */}
      {(cantidad !== null || filtro) && (
        <div className="flex flex-wrap items-center gap-1.5 px-4 pb-2">
          {cantidad !== null && (
            <span className="text-nota text-gray-500 uppercase tracking-wide">
              {cantidad} {cantidad === 1 ? 'movimiento' : 'movimientos'}
              {filtro && etiquetaFiltro && <span className="text-brand-600 font-semibold"> · solo {etiquetaFiltro}</span>}
            </span>
          )}
          {filtro && onQuitarFiltro && (
            <button type="button" onClick={onQuitarFiltro}
                    className="ml-auto text-nota px-2 py-2 rounded-lg text-brand-600 hover:bg-white transition-colors">
              ✕ quitar filtro
            </button>
          )}
        </div>
      )}
    </div>
  )
}
