// src/components/Analisis/tarjetas/CuerpoTarjeta.jsx
//
// ─── v2.723.0: LA CARD DE LA TARJETA, DEBAJO DEL NÚMERO QUE SE PAGA ───
//
// La card se lee en cuatro zonas, y cada una contesta UNA pregunta:
//
//   A) qué tengo que pagar  → el header oscuro (TarjetasSuite): el único número grande
//   B) qué viene            → próximo resumen y deuda total
//   C) qué puedo seguir usando → disponible del límite y topes
//   D) de qué está compuesto → consumos vs ajustes del banco, y lo que termina
//
// Antes B, C y D vivían TAMBIÉN sobre el fondo oscuro, con el mismo gris
// translúcido que el número a pagar: todo parecía la misma clase de dato, y la
// deuda total, en rosa, competía con lo que vence. Acá van sobre blanco, más
// chicos y con su rótulo: primero se decide, después se entiende.
//
// ⚠️ Acá no se calcula plata. Todo llega calculado de TarjetasSuite (los mismos
// valores de siempre) o sale de `partesDelResumen` (utils/composicionTarjeta).
import { partesDelResumen } from '../../../utils/composicionTarjeta'
import { mesLabel, fmtDia } from '../../../utils/tarjetas'

// "octubre de 2026" → "Octubre de 2026" (`capitalize` daba "Octubre De 2026")
const mesTitulo = (k) => { const m = mesLabel(k) || ''; return m.charAt(0).toUpperCase() + m.slice(1) }

// Los colores son los del desglose de adentro (BLOQUES_RESUMEN / ESTILOS_PLAN):
// 1 pago verde, cuotas azul, FLEX fucsia, cargos rosa. Identifican la parte, no
// dicen si está bien o mal.
const PARTES = {
  consumos: [
    { id: 'unPago',   icono: '🧾', label: '1 pago',          punto: 'bg-emerald-400', filtro: 'unpago' },
    { id: 'enCuotas', icono: '💳', label: 'En cuotas',       punto: 'bg-blue-400',    filtro: 'cuotas' },
  ],
  ajustes: [
    { id: 'flex',     icono: '🍊', label: 'Pago FLEX',          punto: 'bg-fuchsia-400', filtro: 'flex' },
    { id: 'refi',     icono: '🔄', label: 'Refinanciaciones',   punto: 'bg-purple-400',  filtro: 'flex' },
    { id: 'costos',   icono: '🏦', label: 'Intereses y cargos', punto: 'bg-rose-400',    filtro: 'cargo' },
  ],
  // v2.724.0: la recarga es plata que sacaste, no consumo ni ajuste: su grupo
  financieros: [
    { id: 'recargas', icono: '💸', label: 'Recargas con tarjeta', punto: 'bg-slate-400', filtro: null },
  ],
}

const Rotulo = ({ children, sub }) => (
  <div className="flex items-baseline justify-between gap-2 pb-0.5">
    <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">{children}</p>
    {sub && <p className="hidden sm:block text-nota text-gray-500 truncate">{sub}</p>}
  </div>
)

// Un disponible: el número es lo que QUEDA; la barra, cuánto ocupás. El color
// lo pone el uso del límite (como siempre), no el tamaño del número.
function Disponible({ titulo, e, fmt, moneda, tono = 'emerald' }) {
  const color = e.pct >= 90 ? 'rose' : e.pct >= 70 ? 'amber' : tono
  const TXT = { rose: 'text-rose-700', amber: 'text-amber-700', emerald: 'text-emerald-700', blue: 'text-blue-700' }
  const BAR = { rose: 'bg-rose-500', amber: 'bg-amber-400', emerald: 'bg-emerald-500', blue: 'bg-blue-500' }
  return (
    <div>
      <p className="text-nota uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className={`text-cuerpo font-bold tabular-nums ${TXT[color]}`}>{fmt(e.disponible, moneda)}</p>
      <div className="mt-1 h-1 rounded-full bg-gray-100 overflow-hidden" aria-hidden>
        <div className={`h-full rounded-full ${BAR[color]}`} style={{ width: `${e.pct}%` }} />
      </div>
      <p className="text-nota text-gray-500 mt-1">
        Usás {fmt(e.usado, moneda)} de {fmt(e.total, moneda)} · {e.pct}%
        {e.excedido > 0 && <span className="text-rose-700"> · te pasás por {fmt(e.excedido, moneda)}</span>}
      </p>
    </div>
  )
}

export default function CuerpoTarjeta({
  t, d, offCard, mesRes, mesProx, fCiclo, prox, saldoT, deuda, pend, lim, limC, topes,
  tercerosLimite = 0, fmt, abierta, tabDetalle, mesDetalle, filtroDetalle,
  onDetalle, onDeuda, onLimite, onTopes, onExplicar,
  // v2.726.0: la card de TODAS juntas (ModalResumenGlobal) no tiene un ciclo
  // único —cada tarjeta cierra otro día— ni su propio "¿de dónde salen?".
  sinCiclo = false, textoDetalle = 'Ver por plan de cuotas ›', sinDetalle = false,
  // v2.948.0: con el detalle del resumen abierto (tocaste "Vence ese mes"),
  // qué viene / qué podés usar / de qué está compuesto se pliegan solos: el
  // detalle ya lo dice y la card no empuja la lista para abajo. Plegar solo
  // ESCONDE; al cerrar el detalle vuelven.
  plegado = false,
}) {
  const mo = t.moneda
  const partes = partesDelResumen(d.cuotasEsteMes || [])
  const ultimas = (d.cuotasEsteMes || []).filter(q => q.n > 1 && q.k === q.n)
  const libera = ultimas.reduce((s, q) => s + q.montoCuota, 0)
  const hayUso = lim.hayLimite || topes.hay
  const aFavor = saldoT.aFavor > 0
  const enProx = abierta && tabDetalle === 'mes' && mesDetalle === offCard + 1

  const Fila = ({ p }) => {
    const monto = partes[p.id]
    if (!(monto > 0)) return null
    const cant = partes.cant[p.id]
    const Cont = p.filtro ? 'button' : 'div'
    return (
      <Cont {...(p.filtro ? { type: 'button', onClick: () => onDetalle(t, 'mes', offCard, p.filtro),
                              title: 'Ver estos movimientos en el detalle' } : {})}
            className={`w-full flex items-center gap-2 px-1.5 py-2 rounded-lg text-left ${
              p.filtro ? 'hover:bg-gray-50 transition-colors' : ''}`}>
        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${p.punto}`} aria-hidden />
        <span className="text-aux text-gray-700 flex-1 min-w-0 truncate">
          {p.icono} {p.label}<span className="text-gray-500"> · {cant}</span>
        </span>
        <span className="text-aux font-semibold text-gray-900 tabular-nums whitespace-nowrap">{fmt(monto, mo)}</span>
      </Cont>
    )
  }

  const Grupo = ({ titulo, total, lista, vacio }) => (
    <div>
      <div className="flex items-baseline justify-between gap-2 px-1.5 pb-0.5 border-b border-gray-100">
        <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">{titulo}</p>
        <p className="text-aux font-semibold text-gray-700 tabular-nums">{fmt(total, mo)}</p>
      </div>
      {lista.map(p => <Fila key={p.id} p={p} />)}
      {!(total > 0) && vacio && <p className="text-aux text-gray-500 px-1.5 py-2">{vacio}</p>}
    </div>
  )

  return (
    <div className={`px-4 ${plegado ? 'pt-1' : 'pt-5 space-y-6'} pb-3 border-b border-gray-100`} data-cuerpo-tarjeta
         data-cuerpo-plegado={plegado || undefined}>
      <div className={`${plegado ? 'hidden' : 'grid'} gap-6 ${hayUso ? 'md:grid-cols-2 md:gap-8' : ''}`}>
        {/* ─── B) QUÉ VIENE ─── */}
        <section className="space-y-2" data-zona="viene">
          <Rotulo>⏭️ Qué viene</Rotulo>
          {/* v2.724.0: sin cajas — dos columnas y una línea fina entre ellas */}
          <div className="grid grid-cols-2 divide-x divide-gray-100">
            <button type="button" onClick={() => onDetalle(t, 'mes', offCard + 1)}
                    title="Lo que vas a pagar el mes que viene"
                    className={`text-left rounded-lg pr-3 py-2 transition-colors ${
                      enProx && filtroDetalle === 'todas' ? 'bg-brand-50 pl-2' : 'hover:bg-gray-50'}`}>
              <p className="text-nota uppercase tracking-wide text-gray-500">Próximo</p>
              <p className="text-cuerpo font-bold text-gray-900 tabular-nums truncate">{fmt(prox.aPagar, mo)}</p>
              {prox.arrastre > 0 ? (
                <p className="text-nota text-amber-700 leading-tight">+{fmt(prox.arrastre, mo)} arrastre</p>
              ) : prox.aFavor > 0 ? (
                <p className="text-nota text-emerald-700 truncate">−{fmt(prox.aFavor, mo)} a favor</p>
              ) : (
                <p className="text-nota text-gray-500 truncate">{mesTitulo(mesProx)}</p>
              )}
            </button>
            <button type="button" onClick={() => onDeuda?.(t)}
                    title="Compra por compra: cuánto falta de cada una"
                    className="text-left rounded-lg pl-3 py-2 hover:bg-gray-50 transition-colors">
              <p className="text-nota uppercase tracking-wide text-gray-500">{aFavor ? '💚 A favor' : 'Deuda total'}</p>
              <p className={`text-cuerpo font-bold tabular-nums truncate ${aFavor ? 'text-emerald-700' : 'text-gray-900'}`}>
                {aFavor ? `+${fmt(saldoT.aFavor, mo)}` : fmt(deuda, mo)}
              </p>
              <p className="text-nota text-gray-500 truncate">
                {aFavor ? 'pagaste de más' : `${pend.cuotas} ${pend.cuotas === 1 ? 'cuota' : 'cuotas'} por vencer`}
              </p>
            </button>
          </div>
          {/* El ciclo abierto es lo que se está juntando para el próximo: es
              de "qué viene", pero es precio completo de compras, no cuotas —
              por eso no va al lado de los otros dos como si se compararan. */}
          {/* Analisador: solo si hay compras cargadas a mano en el ciclo (con resúmenes importados queda en $0) */}
          {!sinCiclo && d.comprasCicloTotal > 0 && (
          <button type="button" onClick={() => onDetalle(t, 'mes', offCard + 1, 'nuevas')}
                  title={`Lo que llevás gastado en el ciclo${fCiclo ? ` (${fmtDia(fCiclo.desde)} al ${fmtDia(fCiclo.hasta)})` : ''}`}
                  className={`w-full flex items-center justify-between gap-2 py-2 rounded-lg text-left transition-colors ${
                    abierta && filtroDetalle === 'nuevas' ? 'bg-amber-50' : 'hover:bg-gray-50'}`}>
            <span className="text-aux text-gray-600 min-w-0 truncate">
              🛒 {offCard === 0 ? 'Ciclo abierto' : 'Compras del ciclo'}
              <span className="text-gray-500">{fCiclo ? ` · ${offCard === 0 ? 'hasta' : 'al'} ${fmtDia(fCiclo.hasta)}` : ' · sin cierre'}</span>
            </span>
            <span className="text-aux font-semibold text-gray-800 tabular-nums whitespace-nowrap">{fmt(d.comprasCicloTotal, mo)} ›</span>
          </button>
          )}
        </section>

        {/* ─── C) QUÉ PUEDO SEGUIR USANDO ─── */}
        {hayUso && (
          <section className="space-y-2" data-zona="disponible">
            <Rotulo>🟢 Qué podés seguir usando</Rotulo>
            {lim.hayLimite && (
              <button type="button" onClick={() => onLimite(t)}
                      title="Tocá para ajustar el límite o el criterio de cálculo"
                      className="w-full text-left rounded-lg py-2 hover:bg-gray-50 transition-colors space-y-3">
                <Disponible titulo={limC.hay ? 'Disponible en 1 pago' : 'Disponible para comprar'} e={lim} fmt={fmt} moneda={mo} />
                {tercerosLimite > 0 && (
                  <p className="text-nota text-indigo-700">👤 {fmt(tercerosLimite, mo)} de lo usado son compras de otros</p>
                )}
                {limC.hay && (
                  <div>
                    <Disponible titulo="Disponible en cuotas" e={limC} fmt={fmt} moneda={mo} tono="blue" />
                  </div>
                )}
              </button>
            )}
            {topes.hay && (
              <button type="button" onClick={() => onTopes(t)}
                      className="w-full text-left rounded-lg py-2 hover:bg-gray-50 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-nota uppercase tracking-wide text-gray-500">🎯 Tus topes</p>
                  <p className={`text-aux font-semibold ${
                       topes.estado === 'pasado' ? 'text-rose-700' : topes.estado === 'cerca' ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {topes.estado === 'pasado'
                      ? `⚠️ ${topes.pasados.length} pasado${topes.pasados.length === 1 ? '' : 's'}`
                      : topes.estado === 'cerca' ? `⏳ ${topes.cerca.length} cerca del tope` : '✅ Todo en orden'}
                  </p>
                </div>
                <div className="mt-1.5 space-y-1">
                  {topes.filas.map(f => (
                    <div key={f.clave}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-nota text-gray-600 truncate">{f.label}</span>
                        <span className="text-nota text-gray-700 whitespace-nowrap">{fmt(f.usado, mo)} / {fmt(f.tope, mo)}</span>
                      </div>
                      <div className="h-1 rounded-full bg-gray-100 overflow-hidden">
                        <div className={`h-full rounded-full ${
                               f.estado === 'pasado' ? 'bg-rose-500' : f.estado === 'cerca' ? 'bg-amber-400' : 'bg-emerald-500'}`}
                             style={{ width: `${f.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </button>
            )}
          </section>
        )}
      </div>

      {/* ─── D) DE QUÉ ESTÁ COMPUESTO ─── */}
      {partes.total > 0 && (
        <section className={`${plegado ? 'hidden' : ''} space-y-2`} data-zona="composicion">
          <Rotulo sub={mesTitulo(mesRes)}>🧩 De qué está compuesto</Rotulo>
          {/* La barra va CON su leyenda debajo: sola no se puede leer */}
          {/* La barra resume; el listado explica. Fina, y sin leyenda propia:
              la leyenda son los renglones de abajo, con el mismo punto. */}
          <div className="flex gap-px h-1 rounded-full overflow-hidden bg-gray-100" aria-hidden>
            {[...PARTES.consumos, ...PARTES.ajustes, ...PARTES.financieros].map(p => partes[p.id] > 0 ? (
              <div key={p.id} className={p.punto}
                   style={{ width: `${(partes[p.id] / partes.total) * 100}%`, minWidth: '3px' }} />
            ) : null)}
          </div>
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            <Grupo titulo="Consumos" total={partes.consumos} lista={PARTES.consumos}
                   vacio="Sin consumos en este resumen" />
            <Grupo titulo="Ajustes del banco" total={partes.ajustes} lista={PARTES.ajustes}
                   vacio="Sin FLEX, intereses ni cargos" />
            {partes.recargas > 0 && (
              <Grupo titulo="Movimientos financieros" total={partes.recargas} lista={PARTES.financieros} />
            )}
          </div>

          {/* Lo que termina todavía está comprometido: es una buena noticia
              para el mes que viene, no un número de este. Aviso chico. */}
          {ultimas.length > 0 && (
            <button type="button" onClick={() => onDetalle(t, 'mes', offCard, 'ultima')}
                    title={`${ultimas.length} ${ultimas.length === 1 ? 'plan termina' : 'planes terminan'} en este resumen — tocá para verlos`}
                    className="inline-flex flex-wrap items-center gap-x-1.5 px-2.5 py-2 rounded-lg text-left bg-emerald-50 text-aux text-emerald-800 hover:bg-emerald-100 transition-colors">
              ✨ {ultimas.length} {ultimas.length === 1 ? 'plan termina' : 'planes terminan'} · se libera desde el próximo <strong className="tabular-nums">+{fmt(libera, mo)}/mes</strong>
            </button>
          )}
        </section>
      )}

      {/* Nivel 3: dónde está el detalle. Chico, al final, juntos. */}
      <div className={`flex flex-wrap items-center justify-between gap-x-4 ${plegado ? '' : 'border-t border-gray-100 pt-1'}`}>
        {/* Analisador: en la vista de una tarjeta el detalle ya está abierto abajo */}
        {!sinDetalle && <button type="button" onClick={() => onDetalle(t, 'mes', offCard)}
                className="text-aux font-semibold text-brand-700 hover:text-brand-800 py-2">
          {textoDetalle}
        </button>}
        {onExplicar && <button type="button" onClick={() => onExplicar(t)}
                className="text-aux text-gray-500 hover:text-gray-700 underline py-2">
          ℹ️ ¿De dónde salen estos números?
        </button>}
      </div>
    </div>
  )
}
