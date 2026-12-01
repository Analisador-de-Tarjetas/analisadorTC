// src/components/Analisis/tarjetas/ConciliacionResumen.jsx
//
// ─── v2.719.0: LO PRIMERO QUE SE LEE DEL IMPORTADOR ───
//
// En este orden, que es el de la pregunta: cuánto dice el banco → cuánto está
// conciliado → cuánto falta → qué podría estar repetido → dónde está la
// diferencia → qué hacer. Los números salen de `utils/conciliadorResumen.js`;
// acá no se calcula nada.
import { formatMonto } from '../../../utils/dinero'
import { nombreDelGrupo } from '../../../utils/conciliadorResumen'
import { nombreEfectivo } from '../../../utils/tarjetas'

const ESTADOS = {
  ok:         { chip: 'bg-emerald-600', texto: '🟢 Resumen conciliado', caja: 'bg-emerald-50 border-emerald-200' },
  pendientes: { chip: 'bg-amber-500',   texto: '🟡 Tiene movimientos pendientes', caja: 'bg-amber-50/60 border-amber-200' },
  diferencia: { chip: 'bg-rose-600',    texto: '🔴 Diferencia por revisar', caja: 'bg-rose-50/60 border-rose-200' },
}

/**
 * @param estado       'ok' | 'pendientes' | 'diferencia' | null (sin total del banco)
 * @param resumen      `resumenDeConciliacion`
 * @param difAhora     app − banco, SIN lo tildado (+ = la app tiene de más)
 * @param principal    el grupo con más diferencia (`diferenciaPorGrupo()[0]`)
 * @param sobrantes    `sobrantesDeLaApp` del grupo principal
 * @param lectura      líneas de `lecturaDelImportador`
 * @param onFiltro     (clave, grupo?) → filtra la lista de abajo
 */
export default function ConciliacionResumen({
  moneda = 'ARS', mesNombre = '', totalBanco = 0, base = 0, arrastre = null,
  estado, resumen, difAhora = 0, principal = null, sobrantes = [], lectura = [],
  filtro = 'todos', onFiltro,
}) {
  const fmt = (n) => formatMonto(n, moneda)
  const est = estado ? ESTADOS[estado] : null
  const hayDif = Math.abs(difAhora) >= 1
  const sobraEnPrincipal = principal ? sobrantes.filter(s => s.grupo === principal.grupo) : []

  // v2.720.0: una métrica = un casillero; en pantalla ancha van en fila, de
  // izquierda a derecha en el orden de la pregunta.
  // v2.721.0: `accion` es el atajo a la lista ("Ver pendientes →"), dicho con
  // palabras: un casillero que se toca sin decirlo no se descubre.
  const Metrica = ({ icono, label, cant = null, monto, tono = 'text-gray-900', clave = null, destacada = false,
                     accion = null, resaltar = null }) => {
    const Cont = clave ? 'button' : 'div'
    return (
      <Cont {...(clave ? { type: 'button', onClick: () => onFiltro?.(clave), title: `Ver ${label.toLowerCase()} en la lista` } : {})}
            className={`min-w-0 text-left rounded-lg px-3 py-2 border ${
                          resaltar || (destacada ? 'bg-white border-gray-300' : 'bg-white/70 border-gray-200')}
                        ${clave ? 'hover:border-brand-300 transition-colors' : ''}`}>
        <p className="text-nota uppercase tracking-wide text-gray-500 leading-tight">{icono} {label}</p>
        <p className={`text-cuerpo font-bold tabular-nums break-words ${tono}`}>{monto}</p>
        {cant != null && <p className="text-nota text-gray-500">{cant} {cant === 1 ? 'movimiento' : 'movimientos'}</p>}
        {accion && cant > 0 && <p className="text-nota font-semibold text-brand-700 mt-0.5">{accion} →</p>}
      </Cont>
    )
  }

  const bloqueDif = totalBanco > 0 && hayDif && (
    <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/60 space-y-1" data-diferencia>
      <p className="text-aux font-semibold text-rose-900">⚠️ Diferencia detectada</p>
      <p className="text-nota uppercase tracking-wide text-rose-700">Qué está pasando</p>
      <p className="text-aux text-rose-900 leading-snug">
        {difAhora > 0
          ? <>Tu app tiene <strong>{fmt(difAhora)}</strong> más asociados a este resumen que lo que informa el banco.</>
          : <>El banco informa <strong>{fmt(-difAhora)}</strong> más de lo que tenés asociado a este resumen.</>}
      </p>
      {principal && Math.abs(principal.dif) >= 1 && (
        <p className="text-aux text-rose-900">
          Principal origen: <strong>{nombreDelGrupo(principal.grupo)}</strong>
          {' · '}{principal.dif > 0 ? 'sobran' : 'faltan'} {fmt(Math.abs(principal.dif))}
        </p>
      )}
      {difAhora > 0 && sobraEnPrincipal.length > 0 && (
        <p className="text-nota text-rose-800 leading-snug">
          En la app pero no en el resumen: {sobraEnPrincipal.slice(0, 3).map(x => `${nombreEfectivo(x.comp)} ${fmt(x.montoCuota)}`).join(' · ')}
          {sobraEnPrincipal.length > 3 && ` y ${sobraEnPrincipal.length - 3} más`}
        </p>
      )}
      {difAhora < 0 && resumen.pendientes.cant > 0 && (
        <p className="text-nota text-rose-800">Buena parte debería ser lo pendiente de importar.</p>
      )}
      <button type="button" onClick={() => onFiltro?.('diferencia', principal?.grupo ?? null)}
              className="text-aux font-semibold text-rose-800 underline py-2">
        Ver movimientos que generan la diferencia
      </button>
    </div>
  )

  const bloqueAnalisis = lectura.length > 0 && (
    <div className="p-3 rounded-xl border border-brand-100 bg-brand-50/60 space-y-1.5" data-analisis-importador>
      <p className="text-aux font-semibold uppercase tracking-wide text-brand-800">🤖 Análisis del importador</p>
      <p className="text-nota uppercase tracking-wide text-brand-700">Qué detectó el sistema y qué podés revisar</p>
      <p className="text-aux text-gray-800 leading-relaxed">{lectura.join(' ')}</p>
      <div className="flex flex-wrap gap-1.5">
        {[
          ['pendientes', 'Ver pendientes'],
          ['posibles', 'Ver posibles duplicados'],
          ['diferencia', 'Ver diferencias'],
          ['todos', 'Ver todo'],
        ].map(([k, l]) => (
          <button key={k} type="button" aria-pressed={filtro === k}
                  onClick={() => onFiltro?.(k, k === 'diferencia' ? (principal?.grupo ?? null) : null)}
                  className={`px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                    filtro === k ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-brand-800 border-brand-200'}`}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )

  return (
    <div className="space-y-3" data-conciliacion>
      <div className={`p-3 rounded-xl border space-y-2 ${est?.caja || 'bg-gray-50 border-gray-200'}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-aux font-semibold uppercase tracking-wide text-gray-500">
            Conciliación del resumen{mesNombre && <> · <span className="capitalize">{mesNombre}</span></>}
          </p>
          {est && (
            <span className={`shrink-0 px-2 py-1 rounded-full text-nota font-semibold text-white ${est.chip}`}>
              {est.texto}
            </span>
          )}
        </div>

        {/* Banco → conciliado → posible → pendiente → diferencia */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {totalBanco > 0 && <Metrica icono="🏦" label="Total según banco" monto={fmt(totalBanco)} destacada />}
          <Metrica icono="🟢" label="Conciliados" cant={resumen.conciliados.cant} monto={fmt(resumen.conciliados.monto)}
                   tono="text-emerald-700" clave="conciliados" />
          <Metrica icono="🟡" label="Posibles coincidencias" cant={resumen.revision.cant} monto={fmt(resumen.revision.monto)}
                   tono="text-amber-700" clave="posibles" accion="Revisar"
                   resaltar={resumen.revision.cant > 0 ? 'bg-amber-50 border-amber-300' : null} />
          <Metrica icono="🔵" label="Pendientes de importar" cant={resumen.pendientes.cant} monto={fmt(resumen.pendientes.monto)}
                   tono="text-blue-700" clave="pendientes" accion="Ver pendientes"
                   resaltar={resumen.pendientes.cant > 0 ? 'bg-blue-50 border-blue-300' : null} />
          {totalBanco > 0 && (
            <Metrica icono={hayDif ? '🔴' : '✓'} label="Diferencia de conciliación (hoy)"
                     monto={hayDif ? fmt(Math.abs(difAhora)) : '$ 0'}
                     tono={hayDif ? 'text-rose-700' : 'text-emerald-700'} destacada />
          )}
        </div>

        {totalBanco > 0 && arrastre != null && Math.abs(arrastre) >= 1 && (
          <p className="text-nota text-gray-500 leading-snug">
            Consumos del período {fmt(base)}: el banco {arrastre < 0 ? 'descontó' : 'sumó'} {fmt(Math.abs(arrastre))}
            {' '}del resumen anterior. Contra eso se concilia.
          </p>
        )}

        {/* "15 de 35 movimientos conciliados", y qué hizo con el resto */}
        <p className="text-nota text-gray-600">
          <strong className="text-gray-800">{resumen.conciliados.cant} de {resumen.total}</strong> movimientos conciliados
          {' · '}🟢 {resumen.conciliados.cant} · 🟡 {resumen.revision.cant} · 🔵 {resumen.pendientes.cant}
          {resumen.ignorados.cant > 0 && <> · ⚪ {resumen.ignorados.cant} ignorados</>}
        </p>
      </div>

      {/* ─── DIFERENCIA + ANÁLISIS: lado a lado en pantalla ancha ─── */}
      {(bloqueDif || bloqueAnalisis) && (
        <div className={`grid gap-3 ${bloqueDif && bloqueAnalisis ? 'lg:grid-cols-2' : ''}`}>
          {bloqueDif}
          {bloqueAnalisis}
        </div>
      )}
    </div>
  )
}
