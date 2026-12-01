// src/components/Analisis/ModalFlex.jsx
//
// v2.392.0: las refinanciaciones, en su propio archivo.
//
// Vivían adentro de TarjetasSuite.jsx, que había llegado a 7.500 líneas con 22
// modales pegados uno atrás del otro. Este pedazo —el panorama de los planes,
// el plan de ataque y la pantalla que los declara— es el más independiente de
// todos: no toca nada de las cards, se apoya entero en interesesTarjeta.js y
// entra y sale por un solo componente.
//
// Las tres pantallas son las pestañas del mismo modal:
//   📊 Números · la foto de todo lo refinanciado, con lo que ya costó
//   ⚔️ Atacar   · en qué orden conviene sacárselos de encima
//   🍊 Planes   · declarar el interés de cada opción elegida

import { useMemo, useState } from 'react'
import ModalBase from '../UI/ModalBase'
import { aNumero } from '../../utils/numeros'
import { historialPlanes, panoramaRefis, simular, planDeAtaque,
         informeDeRefis } from '../../utils/interesesTarjeta'
import { cuotasDelGasto, esRefiPlan, hoyMes, mesLabel } from '../../utils/tarjetas'
import { guardarComprobante, eliminarComprobante, actualizarComprobante } from '../../services/comprobantesService'
import { mesCortoKey } from '../../utils/fechasMes' // v2.831.0

// v2.304.0: ¿este gasto en cuotas HUELE a refinanciación? Solo para ordenar los
// candidatos: la decisión la toma el usuario, acá nada se marca solo.
const pareceRefi = (c) => /flex|opci[oó]n|refinanc|plan\s*z|financ/i.test(
  `${c?.nombre_real || ''} ${c?.receptor || ''} ${c?.concepto || ''}`) ? 1 : 0


// v2.306.0: EL INFORME. Lo mismo que analizamos a mano con los resúmenes, pero
// sacado de lo que ya está cargado — así se actualiza solo con cada FLEX nuevo.
// A nivel módulo para que no se remonte (y no pierda el scroll) en cada tecla.
function PanoramaRefis({ pan, h, fmt, mo, sinDeclarar, irAPlanes }) {
  // v2.398.0: se llamaba `mesLabel` y tapaba al importado, que da el formato
  // largo ("agosto de 2026"). Este es el corto de los ejes del gráfico.
  const mesCorto = (m) => mesCortoKey(m, { anio: true })
  const maxPct = Math.max(...pan.pasados.map(m => m.pct), 1)
  const hoy = pan.mesActualDetalle

  if (!pan.pasados.length) {
    return (
      <div className="py-6 text-center">
        <div className="text-3xl mb-2">📊</div>
        <p className="text-cuerpo font-semibold text-gray-700">Todavía no hay movimientos para analizar</p>
        <p className="text-aux text-gray-500 mt-1">Cuando la tarjeta tenga cuotas cargadas, el informe se arma solo.</p>
      </div>
    )
  }

  return (
    <>
      {/* Lo que cuesta refinanciar, en dos números */}
      <div className="grid grid-cols-2 gap-2">
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
          <p className="text-nota uppercase text-rose-700">Interés ya pagado</p>
          <p className="text-titulo font-bold text-rose-700">{fmt(h.interesPagado, mo)}</p>
        </div>
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
          <p className="text-nota uppercase text-amber-700">Interés que falta</p>
          <p className="text-titulo font-bold text-amber-700">{fmt(h.interesQueFalta, mo)}</p>
        </div>
      </div>

      {h.capitalTotal > 0 && (
        <div className="p-2.5 rounded-xl bg-gray-900 text-white">
          <div className="flex items-center justify-between">
            <span className="text-aux opacity-80">Refinanciaste</span>
            <span className="text-cuerpo font-bold">{fmt(h.capitalTotal, mo)}</span>
          </div>
          <div className="flex items-center justify-between mt-0.5">
            <span className="text-aux opacity-80">Vas a devolver</span>
            <span className="text-cuerpo font-bold text-amber-300">{fmt(h.capitalTotal + h.interesTotal, mo)}</span>
          </div>
          <p className="text-aux opacity-75 mt-1.5 leading-relaxed">
            Por cada <strong>$100</strong> que dejaste sin pagar, devolvés{' '}
            <strong className="text-amber-300">
              ${(((h.capitalTotal + h.interesTotal) / h.capitalTotal) * 100).toFixed(2).replace('.', ',')}
            </strong>.
          </p>
        </div>
      )}

      {sinDeclarar > 0 && (
        <button onClick={irAPlanes}
                className="w-full text-left p-2.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors">
          <p className="text-aux font-semibold text-amber-900">
            ⚠️ {sinDeclarar} {sinDeclarar === 1 ? 'refinanciación sin' : 'refinanciaciones sin'} interés cargado
          </p>
          <p className="text-aux text-amber-800 leading-relaxed mt-0.5">
            Los números de arriba se quedan cortos hasta que las declares. Tocá acá para cargarlas ›
          </p>
        </button>
      )}

      {/* ── LA CURVA: cuánto de cada resumen es refinanciación ── */}
      <div>
        <p className="text-aux font-semibold text-gray-700">Cuánto de cada resumen es refinanciar</p>
        <p className="text-aux text-gray-500 leading-relaxed mb-2">
          Si la barra sube, cada vez pagás más por lo que compraste antes y menos por lo de hoy.
        </p>
        <div className="flex items-end gap-1 h-24">
          {pan.pasados.map(m => (
            <div key={m.mes} className="flex-1 flex flex-col justify-end h-full min-w-0"
                 title={`${mesCorto(m.mes)} · ${fmt(m.refi, mo)} de ${fmt(m.total, mo)} (${m.pct}%)`}>
              <span className="text-nota text-center text-gray-500 font-semibold">{m.pct}%</span>
              <div className={`w-full rounded-t transition-all ${
                     m.pct >= 60 ? 'bg-rose-500' : m.pct >= 35 ? 'bg-fuchsia-400' : 'bg-fuchsia-300'
                   }`}
                   style={{ height: `${Math.max((m.pct / maxPct) * 100, 2)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex gap-1 border-t border-gray-200 pt-1 mt-0.5">
          {pan.pasados.map(m => (
            <span key={m.mes} className="flex-1 text-nota text-gray-500 text-center truncate">
              {mesCorto(m.mes)}
            </span>
          ))}
        </div>
        {hoy && (
          <p className="text-aux text-gray-500 leading-relaxed mt-2">
            Este mes: <strong className="text-gray-800">{fmt(hoy.refi, mo)}</strong> de{' '}
            {fmt(hoy.total, mo)} son cuotas de refinanciación — el{' '}
            <strong className={hoy.pct >= 50 ? 'text-rose-700' : 'text-gray-800'}>{hoy.pct}%</strong>.
            {pan.peor && pan.peor.pct > hoy.pct && (
              <> El peor fue {mesCorto(pan.peor.mes)}, con {pan.peor.pct}%.</>
            )}
          </p>
        )}
      </div>

      {/* ── CUÁNDO SE LIBERA LA PLATA ── */}
      {pan.futuros.length > 0 && (
        <div>
          <p className="text-aux font-semibold text-gray-700">Cuándo se te libera la plata</p>
          <p className="text-aux text-gray-500 leading-relaxed mb-2">
            Si no tomás ninguna opción nueva, esto se descarga solo mes a mes.
          </p>
          <div className="space-y-1 max-h-[30vh] overflow-y-auto scroll-lista">
            {pan.futuros.slice(0, 14).map(m => (
              <div key={m.mes} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 border border-gray-200">
                <span className="text-aux font-mono font-semibold text-gray-600 w-11 flex-shrink-0">
                  {mesCorto(m.mes)}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-aux font-semibold text-gray-800">{fmt(m.refi, mo)}</span>
                  {m.terminan.length > 0 && (
                    <span className="block text-nota text-emerald-700 truncate">
                      ✅ termina {m.terminan.map(t => t.nombre).join(', ')}
                    </span>
                  )}
                </span>
                {m.libera > 0 && (
                  <span className="text-aux font-semibold text-emerald-700 flex-shrink-0">
                    +{fmt(m.libera, mo)}
                  </span>
                )}
              </div>
            ))}
          </div>
          {pan.libreEn && (
            <p className="text-aux text-gray-500 leading-relaxed mt-2">
              En <strong className="text-emerald-700">{mesCorto(pan.libreEn)}</strong> pagás la última
              cuota de refinanciación. Cada opción elegida nueva reinicia la cuenta y suma su interés
              arriba de todo esto.
            </p>
          )}
        </div>
      )}
    </>
  )
}

// v2.364.0: ⚔️ ATACAR — la tabla que dice con cuál terminar primero.
//
// ─── v2.613.0: EL INFORME. LA PREGUNTA QUE NADIE CONTESTABA ───
//
// "Quiero un informe más detallado con deuda por saldar, plan de acción y todo.
// No se entiende bien hoy cómo está conformado ese campo."
//
// Las tres pestañas contestaban tres preguntas sueltas —cuánto de tu cuota es
// refinanciar, con cuál convenía empezar, y cómo declarar el interés— y ninguna
// contestaba la que uno trae al abrir: **¿cuánto debo de esto, cuánto me va a
// costar, y qué hago?**
//
// ⚠️ Acá NO se calcula: entra lo que devuelve `informeDeRefis`, que compone las
// mismas funciones que alimentan las otras pestañas. Un informe que hace su
// propia cuenta es una segunda opinión sobre la misma deuda.
function Fila({ label, valor, ayuda, tono = 'gray' }) {
  const T = { rose: 'text-rose-700', emerald: 'text-emerald-700', gray: 'text-gray-900' }[tono]
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="text-aux text-gray-700">{label}</p>
        {ayuda && <p className="text-nota text-gray-500 leading-relaxed">{ayuda}</p>}
      </div>
      <p className={`text-cuerpo font-bold flex-shrink-0 ${T}`}>{valor}</p>
    </div>
  )
}

function InformeRefis({ inf, fmt, mo, irAPlanes, sinDeclarar }) {
  if (!inf.hay) {
    return (
      <div className="py-6 text-center">
        <div className="text-3xl mb-2">✅</div>
        <p className="text-cuerpo font-semibold text-gray-800">No hay refinanciaciones declaradas</p>
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          Lo que pagás de esta tarjeta son compras tuyas, no intereses de un plan.
          {sinDeclarar > 0 && ' Si tenés opciones elegidas viejas sin marcar, declaralas en 🍊 Planes.'}
        </p>
        {sinDeclarar > 0 && (
          <button onClick={irAPlanes} className="btn-secondary text-aux mt-3">🍊 Ir a Planes</button>
        )}
      </div>
    )
  }
  const d = inf.deuda, c = inf.costo
  return (
    <div className="space-y-3">
      {/* 1 · QUÉ DEBÉS, abierto en sus dos mitades */}
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
        <p className="text-nota font-bold tracking-wide text-rose-700 uppercase">💳 Deuda por saldar</p>
        <p className="text-2xl font-bold text-rose-800 leading-none mt-1">{fmt(d.porSaldar, mo)}</p>
        <p className="text-aux text-rose-800/80 mt-1 leading-relaxed">
          Es lo que falta pagar de {d.planes} {d.planes === 1 ? 'plan' : 'planes'}
          {d.mesesDeCuota ? ` — ${d.mesesDeCuota} meses de cuota a este ritmo` : ''}.
        </p>
        {/* ⚠️ Las dos mitades NO son la misma plata y por eso van separadas */}
        <div className="mt-2 pt-2 border-t border-rose-200">
          <Fila label="De eso, capital" valor={fmt(d.capital, mo)}
                ayuda="Compras que YA contaste como gasto cuando las hiciste. Pagarlas no es un gasto nuevo: es sacarte una deuda." />
          <Fila label="De eso, interés" valor={fmt(d.interes, mo)} tono="rose"
                ayuda={`Plata que se va y no compró nada${d.pctInteres !== null ? ` — el ${d.pctInteres}% de lo que falta` : ''}. Es lo único que todavía podés evitar.`} />
        </div>
      </div>

      {/* 2 · QUÉ TE ESTÁ COSTANDO */}
      <div className="rounded-xl border border-gray-200 p-3">
        <p className="text-nota font-bold tracking-wide text-gray-600 uppercase">📉 Qué te cuesta</p>
        <Fila label="Interés que ya pagaste" valor={fmt(c.yaPagado, mo)}
              ayuda="No se recupera. Está acá para saber el tamaño real de lo que viene pasando." />
        <Fila label="Cuota fija por refinanciar" valor={fmt(c.cuotaPorMes, mo)}
              ayuda={`De eso, ${fmt(c.porMes, mo)} por mes es interés puro.`} />
        {c.pctDeLaCuota !== null && (
          <Fila label="Parte de tu resumen que es refinanciar" valor={`${c.pctDeLaCuota}%`}
                tono={c.pctDeLaCuota >= 50 ? 'rose' : 'gray'}
                ayuda={c.peor && c.peor.pct > c.pctDeLaCuota
                  ? `Tu peor mes fue ${c.peor.pct}%.` : 'Es tu peor momento hasta ahora.'} />
        )}
      </div>

      {/* 3 · QUÉ HACER */}
      <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3">
        <p className="text-nota font-bold tracking-wide text-brand-700 uppercase">🧭 Plan de acción</p>
        <p className="text-nota text-gray-500 mt-0.5 leading-relaxed">
          ⚠️ El orden no es por tamaño: es por cuánto interés te devuelve cada peso que pongas hoy.
          Un plan chico y caro rinde más que uno grande y barato.
        </p>
        <ol className="mt-2 space-y-2">
          {inf.pasos.map((p, i) => (
            <li key={p.id} className="flex gap-2">
              <span className="text-aux font-bold text-brand-700 flex-shrink-0">{i + 1}.</span>
              <div className="min-w-0">
                <p className="text-aux font-semibold text-gray-800">{p.emoji} {p.titulo}</p>
                <p className="text-nota text-gray-600 leading-relaxed">
                  {typeof p.monto === 'number'
                    ? p.detalle.replace(String(p.monto), fmt(p.monto, mo))
                        .replace(String(p.ahorro), fmt(p.ahorro, mo))
                    : p.detalle}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* 4 · CUÁNDO SE TERMINA */}
      {inf.horizonte.proximaLiberacion && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-nota font-bold tracking-wide text-emerald-700 uppercase">🏁 Lo que se libera</p>
          <p className="text-aux text-emerald-900 mt-1 leading-relaxed">
            En <span className="capitalize">{mesLabel(inf.horizonte.proximaLiberacion.mes)}</span> te
            baja la cuota fija <strong>{fmt(inf.horizonte.proximaLiberacion.libera, mo)}</strong> por mes
            {inf.horizonte.proximaLiberacion.terminan.length > 0 && (
              <>: termina {inf.horizonte.proximaLiberacion.terminan.map(t => t.nombre).join(', ')}</>
            )}.
          </p>
          <p className="text-nota text-emerald-800/80 mt-1 leading-relaxed">
            ⚠️ Esa plata que se libera no es plata nueva: es la que ya venías poniendo. Si en ese mes
            comprás algo en cuotas por el mismo importe, la baja no existió.
          </p>
        </div>
      )}
    </div>
  )
}

// El Panorama muestra la foto y los Planes el detalle de cada uno, pero ninguno
// contesta la pregunta que uno se hace de verdad: "tengo plata para matar uno,
// ¿cuál?". La respuesta no es el más grande ni el más viejo: es el que más
// interés te devuelve por cada peso que ponés hoy.
function AtaqueRefis({ atq, fmt, mo, sinDeclarar, irAPlanes }) {
  const [orden, setOrden] = useState('caro')
  const lista = orden === 'caro' ? atq.porCaro : atq.porCorto
  const primero = lista[0] || null
  const retornoTodo = atq.ponesHoyTodo > 0
    ? Math.round((atq.ahorroTotal / atq.ponesHoyTodo) * 1000) / 10 : 0

  if (!atq.cantidad) {
    return (
      <div className="py-6 text-center">
        <div className="text-3xl mb-2">🎉</div>
        <p className="text-cuerpo font-semibold text-gray-700">No tenés refinanciaciones activas</p>
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          {sinDeclarar > 0
            ? 'Hay planes sin el interés cargado: declaralos en la pestaña Planes y aparecen acá.'
            : 'Todo lo que refinanciaste ya está pago. Es el mejor lugar donde estar.'}
        </p>
      </div>
    )
  }

  return (
    <>
      {sinDeclarar > 0 && (
        <button onClick={irAPlanes}
                className="w-full p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-left">
          <p className="text-aux font-semibold text-amber-900">
            ⚠️ {sinDeclarar} {sinDeclarar === 1 ? 'refinanciación' : 'refinanciaciones'} sin interés cargado
          </p>
          <p className="text-aux text-amber-800 leading-relaxed">
            Esta tabla se queda corta hasta que las declares — y, sobre todo, tu <strong>deuda total
            está inflada</strong>: refinanciar mueve la deuda, no la agranda, pero mientras el capital
            no esté declarado la app cuenta las compras viejas <em>y</em> el plan que las reemplazó.
            Tocá acá para cargarlas ›
          </p>
        </button>
      )}

      {/* Matarlas todas hoy: los dos números que ordenan la cabeza */}
      <div className="p-3 rounded-xl bg-gray-900 text-white">
        <p className="text-nota uppercase opacity-70">Si las cancelaras todas hoy</p>
        <div className="flex items-end justify-between mt-1 gap-3">
          <div>
            <p className="text-nota opacity-70">Ponés</p>
            <p className="text-xl font-bold">{fmt(atq.ponesHoyTodo, mo)}</p>
          </div>
          <div className="text-right">
            <p className="text-nota opacity-70">Te ahorrás</p>
            <p className="text-xl font-bold text-emerald-300">{fmt(atq.ahorroTotal, mo)}</p>
          </div>
        </div>
        <p className="text-aux opacity-75 mt-2 leading-relaxed">
          Cada peso que pongas hoy te saca <strong className="text-emerald-300">{retornoTodo}%</strong> de
          interés de encima. Ninguna inversión te paga eso sin riesgo: pagar estos planes ES la mejor
          inversión que tenés a mano.
        </p>
        <p className="text-aux opacity-75 mt-1.5 leading-relaxed">
          Hoy se te van <strong>{fmt(atq.cuotaMensual, mo)}</strong> por mes en estas cuotas
          {atq.libreEn && <> y la última cae en <strong>{mesLabel(atq.libreEn)}</strong></>}.
        </p>
      </div>

      {/* Con cuál empezar: los dos criterios que valen, y dan distinto */}
      <div>
        <p className="text-aux font-semibold text-gray-700 mb-1.5">¿Con cuál empiezo?</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setOrden('caro')}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    orden === 'caro' ? 'bg-rose-50 border-rose-300' : 'bg-white border-gray-200'
                  }`}>
            <p className="text-aux font-semibold text-gray-800">💸 El que más rinde</p>
            <p className="text-nota text-gray-500 leading-snug">Ahorrás la mayor cantidad de intereses</p>
          </button>
          <button type="button" onClick={() => setOrden('corto')}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    orden === 'corto' ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-gray-200'
                  }`}>
            <p className="text-aux font-semibold text-gray-800">⚡ El más barato de matar</p>
            <p className="text-nota text-gray-500 leading-snug">Te libera cuota mensual con menos plata</p>
          </button>
        </div>
      </div>

      {primero && (
        <div className={`p-3 rounded-xl border ${
          orden === 'caro' ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'
        }`}>
          <p className="text-aux font-semibold text-gray-800">🎯 Empezá por {primero.nombre}</p>
          <p className="text-cuerpo text-gray-700 mt-1 leading-relaxed">
            Ponés <strong>{fmt(primero.ponesHoy, mo)}</strong> y te ahorrás{' '}
            <strong className="text-emerald-700">{fmt(primero.teAhorras, mo)}</strong> de interés
            {primero.retorno > 0 && <> — un <strong>{primero.retorno}%</strong> sobre lo que ponés</>}.
            Además te libera <strong>{fmt(primero.liberaPorMes, mo)}</strong> por mes
            {primero.ultimoMes && <>, {primero.restantes} {primero.restantes === 1 ? 'mes' : 'meses'} antes
            de {mesLabel(primero.ultimoMes)}</>}.
          </p>
          {primero.rindeMes > 0 && (
            <p className="text-aux text-gray-600 mt-1.5 leading-relaxed">
              Esa plata te rinde <strong className="text-rose-700">{primero.rindeMes}% por mes</strong>
              {primero.rindeAnual > 0 && <> — <strong>{primero.rindeAnual}% anual</strong></>}, garantizado
              y sin riesgo. Ningún plazo fijo se le acerca: por eso conviene antes que ahorrar.
            </p>
          )}
        </div>
      )}

      {/* La tabla: todo lo que hace falta para comparar, en una fila por plan */}
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[600px] text-aux">
          <thead>
            <tr className="text-gray-500 border-b border-gray-200">
              <th className="text-left font-semibold py-1.5 pr-2">Plan</th>
              <th className="text-right font-semibold py-1.5 px-1.5">Termina</th>
              <th className="text-right font-semibold py-1.5 px-1.5">Cuotas</th>
              <th className="text-right font-semibold py-1.5 px-1.5">Te falta</th>
              <th className="text-right font-semibold py-1.5 px-1.5">Ponés hoy</th>
              <th className="text-right font-semibold py-1.5 px-1.5">Te ahorrás</th>
              <th className="text-right font-semibold py-1.5 pl-1.5">Rinde/mes</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((p, i) => (
              <tr key={p.id} className={`border-b border-gray-100 ${i === 0 ? 'bg-amber-50/60' : ''}`}>
                <td className="py-2 pr-2">
                  <span className="block font-semibold text-gray-800 truncate max-w-[150px]">
                    {i === 0 ? '🎯 ' : `${i + 1}. `}{p.nombre}
                  </span>
                  <span className="block text-nota text-gray-500">
                    {fmt(p.cuota, mo)}/mes · TEM {p.tem}%
                  </span>
                </td>
                <td className="py-2 px-1.5 text-right text-gray-700 whitespace-nowrap">
                  {p.ultimoMes ? mesLabel(p.ultimoMes) : '—'}
                </td>
                <td className="py-2 px-1.5 text-right text-gray-700 whitespace-nowrap">
                  {p.restantes} de {p.cuotas}
                </td>
                <td className="py-2 px-1.5 text-right font-semibold text-gray-800 whitespace-nowrap">
                  {fmt(p.falta, mo)}
                </td>
                <td className="py-2 px-1.5 text-right text-gray-700 whitespace-nowrap">
                  {fmt(p.ponesHoy, mo)}
                </td>
                <td className="py-2 px-1.5 text-right font-semibold text-emerald-700 whitespace-nowrap">
                  {fmt(p.teAhorras, mo)}
                </td>
                <td className="py-2 pl-1.5 text-right font-bold text-rose-700 whitespace-nowrap">
                  {p.rindeMes === null ? '—' : `${p.rindeMes}%`}
                  <span className="block text-nota font-normal text-gray-500">+{p.retorno}% total</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold text-gray-800">
              <td className="py-2 pr-2">Todas ({atq.cantidad})</td>
              <td className="py-2 px-1.5 text-right whitespace-nowrap">
                {atq.libreEn ? mesLabel(atq.libreEn) : '—'}
              </td>
              <td className="py-2 px-1.5"></td>
              <td className="py-2 px-1.5 text-right whitespace-nowrap">{fmt(atq.faltaTotal, mo)}</td>
              <td className="py-2 px-1.5 text-right whitespace-nowrap">{fmt(atq.ponesHoyTodo, mo)}</td>
              <td className="py-2 px-1.5 text-right text-emerald-700 whitespace-nowrap">{fmt(atq.ahorroTotal, mo)}</td>
              <td className="py-2 pl-1.5 text-right text-rose-700 whitespace-nowrap">+{retornoTodo}%</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="text-aux text-gray-500 leading-relaxed">
        <strong className="text-gray-700">Te falta</strong> es lo que vas a pagar si seguís cuota por
        cuota. De eso, <strong className="text-gray-700">ponés hoy</strong> es el capital —lo que
        realmente debías— y <strong className="text-emerald-700">te ahorrás</strong> es el interés que
        te sacás de encima si lo cancelás ahora. <strong className="text-rose-700">Rinde/mes</strong> es
        la tasa de la operación: ponés esa plata hoy y dejás de pagar esa cuota todos los meses que
        faltan. Es lo que ordena la tabla, porque 30% en 3 meses es mejor negocio que 40% en 12 — y es
        el único número que se puede poner al lado de un plazo fijo.
      </p>
      <p className="text-aux text-gray-500 leading-relaxed">
        Dato: esta tasa da lo mismo que el <strong className="text-gray-700">CFT</strong> que te muestra
        Naranja en la pantalla del FLEX (el que incluye el IVA sobre los intereses), no el TEA "limpio"
        que aparece más grande. Es el costo de verdad.
      </p>

      {/* Los vencimientos, mes a mes */}
      <div>
        <p className="text-aux font-semibold text-gray-700">📅 Los vencimientos, mes a mes</p>
        <p className="text-aux text-gray-500 mb-1.5 leading-relaxed">
          Lo que te van a cobrar de refinanciaciones cada mes si no hacés nada, y qué plan muere ahí.
        </p>
        <div className="space-y-1.5 max-h-[38vh] overflow-y-auto scroll-lista">
          {atq.calendario.map(m => (
            <div key={m.mes} className={`p-2.5 rounded-xl border ${
              m.terminan.length ? 'bg-emerald-50/60 border-emerald-200' : 'bg-gray-50 border-gray-200'
            }`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-aux font-semibold text-gray-800">{mesLabel(m.mes)}</span>
                <span className="text-cuerpo font-bold text-gray-800">{fmt(m.total, mo)}</span>
              </div>
              <div className="mt-1 space-y-0.5">
                {m.items.map((it, k) => (
                  <div key={`${it.id}-${k}`} className="flex items-baseline justify-between gap-2 text-aux text-gray-500">
                    <span className="truncate">{it.nombre} · cuota {it.cuota}</span>
                    <span className="flex-shrink-0">{fmt(it.monto, mo)}</span>
                  </div>
                ))}
              </div>
              {m.terminan.length > 0 && (
                <p className="text-aux text-emerald-700 mt-1.5 leading-relaxed">
                  ✅ Termina{m.terminan.length > 1 ? 'n' : ''} {m.terminan.map(t => t.nombre).join(', ')} —
                  desde el mes siguiente te liberás <strong>{fmt(m.libera, mo)}</strong> por mes.
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
        <p className="text-aux text-blue-900 leading-relaxed">
          ℹ️ Cancelar un plan antes de tiempo es pagar el capital que falta y que te perdonen el
          interés que falta. Es lo que TE CONVIENE pedir, pero cuánto te lo deja lo decide el banco:
          llamá y preguntá "¿cuánto es la cancelación anticipada de este plan?". Si el número que te
          dan es parecido al de <strong>ponés hoy</strong>, es el negocio que dice esta tabla. Si te
          quieren cobrar casi todo lo de <strong>te falta</strong>, no cancels: no te están perdonando
          nada.
        </p>
      </div>
    </>
  )
}

export default function ModalFlex({ tarjeta, comprobantes, fmt, onClose, onRefrescar, ctx }) {
  const mo = tarjeta.moneda || 'ARS'
  // v2.304.0: lo declarado en ESTA sesión del modal. Se guarda en Firestore al
  // toque, pero además se mezcla acá para que los números se actualicen sin
  // recargar toda la app (que cerraría el modal justo cuando querés ver el
  // resultado). El refresco global va una sola vez, al cerrar.
  const [locales, setLocales] = useState({})
  const [tocado, setTocado]   = useState(false)
  const [declarando, setDeclarando] = useState(null)   // el comprobante en edición
  const [capitalTxt, setCapitalTxt] = useState('')
  const [tipoDecl, setTipoDecl]     = useState('refi')
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState(null)
  // v2.305.0: la calculadora del capital. Nadie recuerda "el capital que
  // refinancié"; lo que sí sabés es que el resumen venía $3.000.000 y pusiste
  // $1.600.000. Lo que no pagaste ES el capital que se fue a cuotas.
  const [verCalc, setVerCalc]     = useState(false)
  const [calcTotal, setCalcTotal] = useState('')
  const [calcPago, setCalcPago]   = useState('')
  // v2.306.0: la 1ª cuota del plan de Naranja es la ENTREGA que pagaste ese día
  const [entregaEsCuota1, setEntregaEsCuota1] = useState(true)
  // v2.613.0: abre en el informe — es la pregunta con la que uno entra
  const [tab, setTab] = useState('informe')   // informe | panorama | ataque | planes

  const gastos = useMemo(
    () => (comprobantes || [])
      .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
      .map(c => locales[c.id] ? { ...c, ...locales[c.id] } : c),
    [comprobantes, tarjeta.id, locales])

  const h = useMemo(() => historialPlanes(gastos, {
    cuotasDe: cuotasDelGasto,
    cierreDe: () => tarjeta,
    mesActual: hoyMes(),
  }), [gastos, tarjeta])

  // v2.306.0: el panorama usa el criterio AMPLIO — también las "OPCION ELEGIDA"
  // que todavía no declaraste, para que la curva no mienta por lo que falta cargar
  const pan = useMemo(() => panoramaRefis(gastos, {
    cuotasDe: cuotasDelGasto,
    cierreDe: () => tarjeta,
    esRefi: esRefiPlan,
    mesActual: hoyMes(),
  }), [gastos, tarjeta])

  // v2.364.0: con cuál conviene terminar primero. Usa el criterio ESTRICTO (las
  // declaradas): sin el interés cargado no se puede decir cuánto te ahorrás.
  const atq = useMemo(() => planDeAtaque(gastos, {
    cuotasDe: cuotasDelGasto,
    cierreDe: () => tarjeta,
    mesActual: hoyMes(),
  }), [gastos, tarjeta])

  // v2.613.0: el informe. ⚠️ Compone las MISMAS piezas que las otras pestañas
  // (`historialPlanes`, `panoramaRefis`, `planDeAtaque`): si calculara aparte,
  // diría otro número que el panorama sobre la misma deuda.
  const inf = useMemo(() => informeDeRefis(gastos, {
    cuotasDe: cuotasDelGasto,
    cierreDe: () => tarjeta,
    mesActual: hoyMes(),
  }), [gastos, tarjeta])

  // Cuántas refis reconocidas por nombre siguen sin el interés cargado
  const sinDeclarar = useMemo(
    () => gastos.filter(c => esRefiPlan(c) && !(Number(c.capital_refinanciado) > 0)
                          && !(Number(c.interes_total) > 0)).length,
    [gastos])

  // Los planes en cuotas que todavía no tienen interés declarado: los que el
  // importador trajo del resumen como cuotas comunes. Son los candidatos.
  const candidatos = useMemo(() => gastos
    .filter(c => (Math.round(Number(c.cuotas)) || 1) > 1
              && !(Number(c.capital_refinanciado) > 0)
              && !(Number(c.interes_total) > 0) && c.refinanciacion !== true)
    .sort((a, b) => (pareceRefi(b) - pareceRefi(a))
                 || String(b.fecha).localeCompare(String(a.fecha))),
    [gastos])

  const abrirDeclarar = (c, capitalPrevio = '') => {
    setDeclarando(c); setError(null)
    setCapitalTxt(capitalPrevio === '' ? '' : String(capitalPrevio))
    setTipoDecl(c.refinanciacion === false ? 'compra' : 'refi')
    setEntregaEsCuota1(Number(c.capital_refinanciado) > 0 ? Number(c.cuotas_pagas) > 0 : true)
    setVerCalc(false); setCalcTotal(''); setCalcPago('')
  }

  // La vista previa del plan que estás declarando, en vivo
  const previa = useMemo(() => {
    if (!declarando) return null
    const capital = aNumero(capitalTxt)
    const nPlan = Math.max(Math.round(Number(declarando.cuotas)) || 1, 1)
    const cuota = (Number(declarando.monto) || 0) / nPlan
    // v2.306.0: si la 1ª cuota fue la entrega, las cuotas de verdad son N−1
    const n = entregaEsCuota1 ? Math.max(nPlan - 1, 1) : nPlan
    if (!(capital > 0) || capital >= cuota * n) return null
    return simular(capital, cuota, n)
  }, [declarando, capitalTxt, entregaEsCuota1])

  const guardarDeclaracion = async () => {
    const capital = aNumero(capitalTxt)
    const nPlan = Math.max(Math.round(Number(declarando?.cuotas)) || 1, 1)
    const cuota = (Number(declarando?.monto) || 0) / nPlan
    const n = entregaEsCuota1 ? Math.max(nPlan - 1, 1) : nPlan
    const total = cuota * n
    if (!(capital > 0)) { setError('Poné cuánto debías antes de refinanciar'); return }
    if (capital >= total) {
      setError(`Tiene que ser MENOR que ${fmt(total, mo)} (las ${n} cuotas que pagás). Si es igual, el plan no tuvo interés`)
      return
    }
    setSaving(true); setError(null)
    const cambios = {
      // v2.306.0: el capital queda GUARDADO, no deducido. Es el dato que
      // vos sabés y la app no puede calcular, y desde él sale todo lo demás.
      capital_refinanciado: Math.round(capital * 100) / 100,
      // La cuota 1 del plan de Naranja es la entrega que pagaste ese día desde
      // tu cuenta: ya está registrada como pago del resumen, así que marcarla
      // como paga evita contarla dos veces.
      cuotas_pagas: entregaEsCuota1 ? 1 : 0,
      interes_total: Math.round((total - capital) * 100) / 100,
      // Solo una refinanciación descuenta el capital del gasto real: esa plata
      // ya la gastaste en las compras viejas que estás refinanciando. Una compra
      // nueva en cuotas con interés es gasto de verdad, completo.
      refinanciacion: tipoDecl === 'refi',
    }
    try {
      await actualizarComprobante(declarando.id, cambios)
      setLocales(p => ({ ...p, [declarando.id]: cambios }))
      // v2.382.0: EL CRÉDITO QUE FALTABA.
      //
      // Refinanciar no agranda la deuda: la MUEVE. El capital que pasás a
      // cuotas deja de deberse como resumen y vuelve como plan. En el Pago FLEX
      // hecho desde la app eso se registra solo (el ajuste_saldo de v2.365.0),
      // pero las opciones elegidas que trajo el importador entran como un gasto
      // nuevo y nadie acredita el capital: la deuda queda contando las compras
      // viejas Y el plan que las reemplazó. Con siete refis encadenadas —una por
      // mes— eso multiplica la deuda total varias veces.
      //
      // Al declarar el capital ya sabemos cuánto acreditar, así que el crédito
      // se crea acá. `credito_de_plan` lo hace idempotente: si volvés a declarar
      // el mismo plan, se corrige el que ya está en vez de duplicarlo.
      if (tipoDecl === 'refi' && capital > 0 && ctx?.hogar?.id) {
        const mesRefi = String(declarando.fecha || '').slice(0, 7)
        const yaHecho = (comprobantes || []).find(c => c?.credito_de_plan === declarando.id)
        const datosCredito = {
          monto: Math.round(capital * 100) / 100,
          concepto: `Capital refinanciado por ${declarando.nombre_real || declarando.receptor || 'el plan'}`,
        }
        if (yaHecho) {
          await actualizarComprobante(yaHecho.id, datosCredito)
        } else {
          await guardarComprobante({
            tipo:               'transferencia_recibida',
            moneda:             tarjeta.moneda || 'ARS',
            fecha:              declarando.fecha,
            hora:               '00:01',
            emisor:             'Refinanciación',
            receptor:           tarjeta.nombre,
            categoria:          'otro',
            cuenta_destino_id:  tarjeta.id,
            interna:            true,
            ajuste_saldo:       true,
            refinancia_resumen: mesRefi,
            resumen_mes:        mesRefi,
            credito_de_plan:    declarando.id,
            ...datosCredito,
          }, ctx.hogar.id, ctx.user)
        }
      }
      setTocado(true); setDeclarando(null); setCapitalTxt('')
    } catch (e) { console.error(e); setError('No pude guardar el cambio') }
    finally { setSaving(false) }
  }

  const quitarDeclaracion = async () => {
    setSaving(true); setError(null)
    const cambios = { interes_total: 0, capital_refinanciado: 0, cuotas_pagas: 0, refinanciacion: false }
    try {
      await actualizarComprobante(declarando.id, cambios)
      // v2.382.0: si deja de ser refinanciación, el crédito del capital tiene
      // que irse con ella — si no, queda restando una deuda que ya no existe.
      const credito = (comprobantes || []).find(c => c?.credito_de_plan === declarando.id)
      if (credito) { try { await eliminarComprobante(credito.id) } catch (e) { console.warn(e) } }
      setLocales(p => ({ ...p, [declarando.id]: cambios }))
      setTocado(true); setDeclarando(null); setCapitalTxt('')
    } catch (e) { console.error(e); setError('No pude guardar el cambio') }
    finally { setSaving(false) }
  }

  const cerrar = async () => {
    if (tocado && onRefrescar) { try { await onRefrescar() } catch (e) { console.warn(e) } }
    onClose()
  }

  // ── Declarar un plan: el formulario ──
  if (declarando) {
    const n = Math.max(Math.round(Number(declarando.cuotas)) || 1, 1)
    const total = Number(declarando.monto) || 0
    const cuotaVal = total / n
    // v2.306.0: las cuotas que realmente vas a pagar (sin la entrega)
    const nReal = entregaEsCuota1 ? Math.max(n - 1, 1) : n
    const totalReal = cuotaVal * nReal
    const yaTiene = Number(declarando.interes_total) > 0
                 || Number(declarando.capital_refinanciado) > 0
                 || declarando.refinanciacion === true
    return (
      <ModalBase titulo="🍊 Declarar el interés del plan"
                 color="from-orange-500 to-orange-700"
                 sub={declarando.nombre_real || declarando.receptor || 'Plan en cuotas'}
                 onClose={() => setDeclarando(null)}>
        <div className="p-2.5 rounded-xl bg-gray-900 text-white">
          <div className="flex items-center justify-between">
            <span className="text-aux opacity-80">{nReal} cuotas de</span>
            <span className="text-cuerpo font-bold">{fmt(cuotaVal, mo)}</span>
          </div>
          <div className="flex items-center justify-between mt-0.5">
            <span className="text-aux opacity-80">Total que pagás en cuotas</span>
            <span className="text-cuerpo font-bold">{fmt(totalReal, mo)}</span>
          </div>
        </div>

        <div>
          <label className="block text-aux font-semibold text-gray-700 mb-1">
            ¿Cuánto debías ANTES de refinanciar?
          </label>
          <input type="text" inputMode="decimal" value={capitalTxt} autoFocus
                 onChange={(e) => setCapitalTxt(e.target.value)}
                 placeholder="El capital, sin el interés"
                 className="input w-full" />
          <p className="text-aux text-gray-500 mt-1 leading-relaxed">
            Es la parte del resumen que NO pagaste y quedó financiada. La diferencia con el
            total de arriba es el interés — eso es lo que la app no puede adivinar sola.
          </p>
          {/* v2.305.0: si no lo tenés a mano, sale de la resta del resumen */}
          <button type="button" onClick={() => setVerCalc(v => !v)}
                  className="mt-1.5 text-aux font-medium text-brand-600 hover:text-brand-800">
            {verCalc ? '▴ Ocultar la calculadora' : '▾ No lo tengo — calcularlo del resumen'}
          </button>
          {verCalc && (
            <div className="mt-1.5 p-2.5 rounded-xl bg-gray-50 border border-gray-200">
              <p className="text-aux text-gray-600 mb-1.5 leading-relaxed">
                Lo que <strong>no</strong> pagaste del resumen es lo que se financió.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-aux text-gray-500 mb-0.5">Venía el resumen</label>
                  <input type="text" inputMode="decimal" value={calcTotal}
                         onChange={(e) => {
                           setCalcTotal(e.target.value)
                           const t = aNumero(e.target.value), pg = aNumero(calcPago)
                           if (t > 0 && pg > 0 && t > pg) setCapitalTxt(String(Math.round((t - pg) * 100) / 100))
                         }}
                         placeholder="3.000.000" className="input w-full text-cuerpo" />
                </div>
                <div>
                  <label className="block text-aux text-gray-500 mb-0.5">Pagaste</label>
                  <input type="text" inputMode="decimal" value={calcPago}
                         onChange={(e) => {
                           setCalcPago(e.target.value)
                           const t = aNumero(calcTotal), pg = aNumero(e.target.value)
                           if (t > 0 && pg > 0 && t > pg) setCapitalTxt(String(Math.round((t - pg) * 100) / 100))
                         }}
                         placeholder="1.600.000" className="input w-full text-cuerpo" />
                </div>
              </div>
              {aNumero(calcTotal) > 0 && aNumero(calcPago) > 0 && (
                <p className={`text-aux mt-1.5 ${
                  aNumero(calcTotal) > aNumero(calcPago) ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {aNumero(calcTotal) > aNumero(calcPago)
                    ? `→ Se financiaron ${fmt(aNumero(calcTotal) - aNumero(calcPago), mo)}`
                    : 'Lo que pagaste tiene que ser menor que el total del resumen'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* v2.306.0: la cuota 1 del plan de Naranja es la entrega */}
        <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
          <input type="checkbox" checked={entregaEsCuota1}
                 onChange={(e) => setEntregaEsCuota1(e.target.checked)}
                 className="mt-0.5 accent-orange-600 w-4 h-4 flex-shrink-0" />
          <span className="min-w-0">
            <span className="block text-aux font-semibold text-gray-800">
              La 1ª cuota del plan fue la entrega
            </span>
            <span className="block text-aux text-gray-500 leading-relaxed mt-0.5">
              Naranja numera el plan 1/{n} … {n}/{n}, pero la cuota 1 es lo que pagaste ese día
              — y ya está cargado como pago del resumen. Con esto marcado, el plan queda en{' '}
              <strong>{Math.max(n - 1, 1)} cuotas de {fmt(total / n, mo)}</strong> y no se cuenta
              una cuota de más.
            </span>
          </span>
        </label>

        <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
          {[
            { id: 'refi',   label: '🍊 Refinanciación' },
            { id: 'compra', label: '🛒 Compra en cuotas' },
          ].map(t => (
            <button key={t.id} type="button" onClick={() => setTipoDecl(t.id)}
                    className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                      tipoDecl === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                    }`}>{t.label}</button>
          ))}
        </div>
        <p className="text-aux text-gray-500 leading-relaxed -mt-1">
          {tipoDecl === 'refi'
            ? 'Refinanciación (la opción elegida / FLEX): el capital son compras viejas que ya contaste como gasto, así que del plan solo el interés cuenta como gasto nuevo.'
            : 'Compra en cuotas con interés: es plata gastada de verdad, cuenta completa como gasto. Solo se declara el interés para verlo acá.'}
        </p>

        {previa && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
            <p className="text-aux font-semibold text-amber-900 mb-1.5">💡 Quedaría así</p>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="p-1.5 rounded-lg bg-white">
                <p className="text-nota text-gray-500 uppercase">Interés</p>
                <p className="text-aux font-semibold text-rose-700">{fmt(previa.interes, mo)}</p>
              </div>
              <div className="p-1.5 rounded-lg bg-white">
                <p className="text-nota text-gray-500 uppercase">Pagás de más</p>
                <p className="text-aux font-semibold text-rose-700">+{previa.pctSobreCapital}%</p>
              </div>
              <div className="p-1.5 rounded-lg bg-white">
                <p className="text-nota text-gray-500 uppercase">TEM · TNA</p>
                <p className="text-aux font-semibold text-gray-800">{previa.tem}% · {previa.tna}%</p>
              </div>
            </div>
            <p className="text-aux text-amber-800 mt-1.5 leading-relaxed">
              De cada cuota de {fmt(cuotaVal, mo)}, <strong>{fmt(previa.capital / nReal, mo)}</strong> es
              lo que debías y <strong>{fmt(previa.interes / nReal, mo)}</strong> es interés puro.
            </p>
          </div>
        )}

        {error && <p className="text-aux text-rose-600 font-medium">{error}</p>}

        <button onClick={guardarDeclaracion} disabled={saving}
                className="btn-primary w-full justify-center disabled:opacity-50">
          {saving ? 'Guardando…' : 'Guardar el interés'}
        </button>
        {yaTiene && (
          <button onClick={quitarDeclaracion} disabled={saving}
                  className="w-full py-2 rounded-xl text-aux font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50">
            Quitar el interés declarado
          </button>
        )}
        <button onClick={() => setDeclarando(null)} className="btn-secondary w-full justify-center">
          Volver
        </button>
      </ModalBase>
    )
  }

  return (
    <ModalBase titulo={`🍊 Refinanciaciones de ${tarjeta.nombre}`}
               color="from-orange-500 to-orange-700"
               ancho="sm:max-w-2xl lg:max-w-4xl" alto="88dvh" grande
               sub={h.cantidad > 0
                 ? `${h.cantidad} ${h.cantidad === 1 ? 'plan' : 'planes'} · ${h.activos.length} sin terminar`
                 : 'Marcá cuáles de tus planes son refinanciación'}
               onClose={cerrar}>

      {/* v2.306.0: el informe vive acá adentro y se recalcula solo */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        {[
          { id: 'informe',  label: '📋 Informe' },
          { id: 'panorama', label: '📊 Números' }, // v2.896.0: "Panorama" es el del hogar
          { id: 'ataque',   label: `⚔️ Atacar${atq.cantidad ? ` · ${atq.cantidad}` : ''}` },
          { id: 'planes',   label: `🍊 Planes${h.cantidad ? ` · ${h.cantidad}` : ''}` },
        ].map(t => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)}
                  className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                    tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}>{t.label}</button>
        ))}
      </div>

      {tab === 'informe' ? (
        <InformeRefis inf={inf} fmt={fmt} mo={mo} sinDeclarar={sinDeclarar}
                      irAPlanes={() => setTab('planes')} />
      ) : tab === 'panorama' ? (
        <PanoramaRefis pan={pan} h={h} fmt={fmt} mo={mo} sinDeclarar={sinDeclarar}
                       irAPlanes={() => setTab('planes')} />
      ) : tab === 'ataque' ? (
        <AtaqueRefis atq={atq} fmt={fmt} mo={mo} sinDeclarar={sinDeclarar}
                     irAPlanes={() => setTab('planes')} />
      ) : h.cantidad === 0 ? (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
          <p className="text-cuerpo font-semibold text-amber-900">🍊 Todavía no hay ninguna declarada</p>
          <p className="text-aux text-amber-800 mt-1 leading-relaxed">
            Tus opciones elegidas viejas entraron por el importador como cuotas comunes, y el
            resumen del banco nunca dice cuánto de eso es interés: solo te muestra la cuota.
            La app no lo inventa. Marcalas vos acá abajo una sola vez — con el capital que
            refinanciaste alcanza — y a partir de ahí todo se calcula solo.
          </p>
        </div>
      ) : (
        <>
          {/* Lo que cuesta refinanciar así, en dos números */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-100">
              <p className="text-nota uppercase text-rose-700">Interés ya pagado</p>
              <p className="text-titulo font-bold text-rose-700">{fmt(h.interesPagado, mo)}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
              <p className="text-nota uppercase text-amber-700">Interés que falta</p>
              <p className="text-titulo font-bold text-amber-700">{fmt(h.interesQueFalta, mo)}</p>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-gray-900 text-white">
            <div className="flex items-center justify-between">
              <span className="text-aux opacity-80">Refinanciaste</span>
              <span className="text-cuerpo font-bold">{fmt(h.capitalTotal, mo)}</span>
            </div>
            <div className="flex items-center justify-between mt-0.5">
              <span className="text-aux opacity-80">Vas a devolver</span>
              <span className="text-cuerpo font-bold text-amber-300">
                {fmt(h.capitalTotal + h.interesTotal, mo)}
              </span>
            </div>
            {h.cuotaMensualActiva > 0 && (
              <p className="text-aux opacity-75 mt-1.5 leading-relaxed">
                Hoy pagás <strong>{fmt(h.cuotaMensualActiva, mo)}</strong> por mes solo de
                refinanciaciones, y de eso <strong>{fmt(h.interesMensualActivo, mo)}</strong> es
                interés puro — plata que no compró nada.
              </p>
            )}
          </div>

          <div className="space-y-2 max-h-[46vh] overflow-y-auto scroll-lista">
            {h.planes.map(p => (
              <div key={p.id} className={`p-2.5 rounded-xl border ${
                p.terminado ? 'bg-emerald-50/60 border-emerald-200' : 'bg-gray-50 border-gray-200'
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-aux font-semibold text-gray-800 truncate">
                      {p.terminado && '✅ '}{p.nombre}
                    </p>
                    <p className="text-aux text-gray-500">
                      {p.fecha} · {p.cuotas} cuotas de {fmt(p.cuota, mo)}
                      {p.ultimoMes && ` · hasta ${p.ultimoMes}`}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-cuerpo font-bold text-rose-700">+{fmt(p.interes, mo)}</p>
                    <p className="text-aux text-gray-500">de interés</p>
                  </div>
                </div>

                <div className="mt-2">
                  <div className="flex items-center justify-between text-aux text-gray-500 mb-0.5">
                    <span>{p.pagadas} de {p.cuotas} cuotas · {fmt(p.pagado, mo)}</span>
                    <span>{p.terminado ? 'terminado' : `faltan ${fmt(p.falta, mo)}`}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden">
                    <div className={`h-full rounded-full ${p.terminado ? 'bg-emerald-500' : 'bg-rose-400'}`}
                         style={{ width: `${p.avance}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5 mt-2 text-center">
                  <div className="p-1.5 rounded-lg bg-white">
                    <p className="text-nota text-gray-500 uppercase">Capital</p>
                    <p className="text-aux font-semibold text-gray-800">{fmt(p.capital, mo)}</p>
                  </div>
                  <div className="p-1.5 rounded-lg bg-white">
                    <p className="text-nota text-gray-500 uppercase">Pagás de más</p>
                    <p className="text-aux font-semibold text-rose-700">+{p.pctSobreCapital}%</p>
                  </div>
                  <div className="p-1.5 rounded-lg bg-white">
                    <p className="text-nota text-gray-500 uppercase">TEM · TNA</p>
                    <p className="text-aux font-semibold text-gray-800">{p.tem}% · {p.tna}%</p>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-1.5">
                  <p className="text-aux text-gray-500 flex-1 pr-2">
                    De cada cuota de {fmt(p.cuota, mo)}: <strong>{fmt(p.capitalPorCuota, mo)}</strong> es
                    lo que debías y <strong className="text-rose-700">{fmt(p.interesPorCuota, mo)}</strong> es
                    interés.
                  </p>
                  {/* v2.304.0: corregir el capital si te equivocaste al declararlo */}
                  <button onClick={() => abrirDeclarar(
                            gastos.find(g => g.id === p.id) || {}, p.capital)}
                          className="flex-shrink-0 text-aux font-medium text-gray-500 hover:text-gray-800 px-1.5 py-2 rounded-lg hover:bg-gray-200">
                    ✏️ Corregir
                  </button>
                </div>
              </div>
            ))}
          </div>

          <p className="text-aux text-gray-500 leading-relaxed">
            La TEM es la tasa mensual que sale de tu propio plan: con qué interés esas cuotas
            equivalen al capital que refinanciaste. El interés se reparte en partes iguales entre
            las cuotas.
          </p>
        </>
      )}

      {/* v2.304.0: los planes en cuotas que todavía no tienen interés declarado.
          Es la única forma de meter las opciones elegidas viejas: el importador
          las trae como cuotas comunes porque el resumen no informa el interés. */}
      {tab === 'planes' && candidatos.length > 0 && (
        <div className="pt-1">
          <p className="text-aux font-semibold text-gray-700">
            Planes en cuotas sin interés declarado ({candidatos.length})
          </p>
          <p className="text-aux text-gray-500 mb-1.5 leading-relaxed">
            Si alguno de estos es una opción elegida, tocalo y poné cuánto debías. Los que son
            compras en cuotas sin interés dejalos como están.
          </p>
          <div className="space-y-1.5 max-h-[32vh] overflow-y-auto scroll-lista">
            {candidatos.map(c => {
              const n = Math.max(Math.round(Number(c.cuotas)) || 1, 1)
              return (
                <button key={c.id} onClick={() => abrirDeclarar(c)}
                        className="w-full flex items-center justify-between gap-2 p-2 rounded-xl bg-gray-50 hover:bg-orange-50 border border-gray-200 hover:border-orange-300 text-left transition-colors">
                  <span className="min-w-0">
                    <span className="block text-aux font-semibold text-gray-800 truncate">
                      {pareceRefi(c) ? '🍊 ' : ''}{c.nombre_real || c.receptor || 'Consumo'}
                    </span>
                    <span className="block text-aux text-gray-500">
                      {c.fecha} · {n} cuotas de {fmt((Number(c.monto) || 0) / n, mo)}
                    </span>
                  </span>
                  <span className="text-right flex-shrink-0">
                    <span className="block text-aux font-semibold text-gray-700">
                      {fmt(Number(c.monto) || 0, mo)}
                    </span>
                    <span className="block text-aux text-orange-600">declarar ›</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <button onClick={cerrar} className="btn-secondary w-full justify-center">Cerrar</button>
    </ModalBase>
  )
}
