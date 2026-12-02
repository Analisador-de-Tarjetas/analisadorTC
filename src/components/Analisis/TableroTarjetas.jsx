// src/components/Analisis/TableroTarjetas.jsx
//
// v2.489.0: 📊 PANORAMA — el tablero de las tarjetas.
//
// Contesta UNA pregunta: ¿cómo estoy? Y tiene que contestarla en treinta
// segundos, así que la regla de esta pantalla es un tope, no una lista de
// deseos:
//
//   · 5 indicadores    · 3 alertas    · 3 botones
//
// Todo lo demás vive en las otras cuatro vistas, y los botones de abajo
// llevan ahí. El Panorama NO intenta reemplazarlas: no trae listas de
// comercios, ni gráficos históricos, ni el detalle de los planes, ni la tabla
// de vencimientos. Cada uno de esos datos ya tiene su pantalla, y repetirlo
// acá no agrega una lectura distinta — agrega ruido.
//
// ⚠️ Ningún número se calcula acá. Todos salen de los mismos helpers que usan
// las otras vistas (`tarjetaFinalidad`, `planTarjetas`, `recomendaciones`):
// dos pantallas que calculan lo mismo de dos formas distintas terminan
// mostrando dos números para la misma plata, y a partir de ahí no se le cree
// a ninguno.
import { useMemo } from 'react'
import { useCuentas }    from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { formatMonto } from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { consumoConTarjeta, compromisoPorCuotas, costoFinanciero, ordenarFinalidades }
  from '../../utils/tarjetaFinalidad'
import { alertasDeTarjetas } from '../../utils/tableroTarjetas'
import { compromisoDelMes, porcentajeComprometido } from '../../utils/compromisoTarjetas' // v2.494.0
import { planDeAccion } from '../../utils/planTarjetas'
import { cuotasDelGasto, esRefiPlan, esCargoFinanciero, hoyMes, mesLabel, sumarMeses } from '../../utils/tarjetas'
import { diagnostico } from '../../utils/recomendaciones'
import { contribucionSobrante } from '../../utils/flujo'
import { finalidadInfo, labelFinalidad } from '../../data/finalidades'
import { useHogar } from '../../context/HogarContext' // v2.658.0

// ⚠️ v2.658.0: el techo sale del HOGAR (`objetivoTarjetas`), no del
// dispositivo. Lo escribe 🧠 Plan y lo lee esta pantalla: en `localStorage`,
// poniéndolo en la compu, el tablero del teléfono mostraba otro número — dos
// pantallas de la misma app contestando distinto sobre la misma decisión.
// La clave vieja se lee solo como respaldo, para no perder lo que ya estaba.
const KEY_OBJETIVO = 'gf_objetivo_tarjetas'
const techoViejoDelDispositivo = () => {
  try { return Number(localStorage.getItem(KEY_OBJETIVO)) || 0 } catch { return 0 }
}

const PUNTO = {
  emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500',
  blue: 'bg-blue-500', purple: 'bg-purple-500', slate: 'bg-slate-500', gray: 'bg-gray-400',
}
const TONO = {
  critica: 'bg-rose-50 border-rose-200 text-rose-900',
  aviso:   'bg-amber-50 border-amber-200 text-amber-900',
  alivio:  'bg-emerald-50 border-emerald-200 text-emerald-900',
}
const EMOJI = { critica: '🔴', aviso: '🟠', alivio: '🟢' }

/** Un indicador del tablero: título, número grande y una línea de contexto. */
function Dato({ titulo, valor, children, color = 'text-gray-900' }) {
  return (
    <div className="card p-3">
      <p className="text-nota text-gray-500 uppercase tracking-wide">{titulo}</p>
      <p className={`text-xl font-bold truncate ${color}`}>{valor}</p>
      {children}
    </div>
  )
}

export default function TableroTarjetas({ onIr }) {
  const { cuentas } = useCuentas()
  const { comprobantes } = useDirectorio()
  const { oculto } = useOcultarSaldos()
  // ⚠️ `|| {}`: `useHogar` devuelve `useContext(...)`, que es `null` sin
  // proveedor, y ahí el destructuring tira abajo la pantalla entera. Acá el
  // hogar es una lectura OPCIONAL —el objetivo tiene respaldo— así que no
  // puede ser el motivo de que no se dibuje nada.
  const { hogar } = useHogar() || {}
  const mesActual = hoyMes()
  const mesSiguiente = sumarMeses(mesActual, 1)
  const techo = Number(hogar?.objetivoTarjetas) || techoViejoDelDispositivo()

  const tarjetas = useMemo(
    () => (cuentas || []).filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const ids = useMemo(() => tarjetas.map(t => t.id), [tarjetas])
  // `enmascarar` toma UN argumento y siempre tapa: el flag va afuera. Pasarlo
  // como segundo parámetro lo ignora y deja la pantalla en puntitos.
  const fmt = (v) => oculto ? enmascarar(formatMonto(v)) : formatMonto(v)
  // En las dos tarjetas que van de a pares no entra el importe con centavos:
  // "$ 1.230.000,00" se corta a "$ 1.230.000,…" (medido a 412px). Los centavos
  // de un total no le cambian la decisión a nadie.
  const corto = (v) => oculto ? enmascarar('$ 0')
    : '$ ' + Math.round(Number(v) || 0).toLocaleString('es-AR')

  const consumo = useMemo(
    () => consumoConTarjeta(comprobantes, { mesKey: mesActual, tarjetaIds: ids }),
    [comprobantes, mesActual, ids])
  // v2.494.0: y lo mismo por CICLO. Con una tarjeta que cierra el 24, lo
  // comprado del 25 en adelante no va al resumen que estás por recibir sino al
  // siguiente, y el mes calendario los mezcla. Son dos preguntas distintas y
  // las dos importan, así que van las dos.
  const consumoCiclo = useMemo(
    () => consumoConTarjeta(comprobantes, {
      mesKey: mesActual, tarjetaIds: ids, tarjetas, porCiclo: true,
    }),
    [comprobantes, mesActual, ids, tarjetas])
  const compromiso = useMemo(
    () => compromisoPorCuotas(tarjetas, comprobantes, mesActual),
    [tarjetas, comprobantes, mesActual])
  const costo = useMemo(
    () => costoFinanciero(comprobantes, { mesKey: mesActual, tarjetaIds: ids }),
    [comprobantes, mesActual, ids])

  // v2.494.0: el compromiso del mes sale de `compromisoDelMes`, la MISMA
  // definición que usa la card de cada tarjeta. Antes salía de `planDeAccion`,
  // que suma las cuotas crudas: pagabas el resumen y este número seguía
  // mostrando la deuda entera. La serie de `planDeAccion` se sigue usando para
  // las alertas, que miran meses futuros —ahí todavía no hay nada saldado.
  const compromisoMes = useMemo(
    () => compromisoDelMes(tarjetas, comprobantes, mesActual),
    [tarjetas, comprobantes, mesActual])
  const compromisoProx = useMemo(
    () => compromisoDelMes(tarjetas, comprobantes, mesSiguiente),
    [tarjetas, comprobantes, mesSiguiente])

  // La serie mes a mes sale del MISMO `planDeAccion` que usa 🧠 Plan.
  const plan = useMemo(() => planDeAccion({
    tarjetas, comprobantes, cuotasDe: cuotasDelGasto,
    esRefi: esRefiPlan, esCargo: esCargoFinanciero,
    mesActual, ingresoMensual: 0, objetivo: techo, mesLabel,
  }), [tarjetas, comprobantes, mesActual, techo])

  const ingreso = useMemo(
    () => diagnostico(comprobantes, { contribucion: contribucionSobrante, mesActual }).entra,
    [comprobantes, mesActual])

  const esteMes = compromisoMes.falta
  const proxMes = compromisoProx.total
  // v2.494.0: el % se mide sobre el mes que VIENE, igual que la barra de
  // 💳 Tarjetas. Es la cuota que todavía podés mover con lo que comprás hoy;
  // la del mes en curso ya está cerrada. Antes cada pantalla usaba su base y
  // la app mostraba dos porcentajes distintos de lo mismo.
  const endeudamiento = useMemo(
    () => porcentajeComprometido(tarjetas, comprobantes, { ingresoMensual: ingreso, mesActual }),
    [tarjetas, comprobantes, ingreso, mesActual])

  const alertas = useMemo(() => alertasDeTarjetas({
    compromiso, serie: plan.meses || [], techo, mesLabel,
  }), [compromiso, plan.meses, techo])

  if (!tarjetas.length) {
    return (
      <div className="card p-8 text-center">
        <div className="text-4xl mb-3">💳</div>
        <p className="text-cuerpo text-gray-500">Todavía no tenés tarjetas de crédito.</p>
      </div>
    )
  }

  const sobreTecho = techo > 0 && esteMes > techo
  const finalidades = ordenarFinalidades(compromiso.porFinalidad.filas || []).slice(0, 5)

  return (
    <div className="space-y-3">
      {/* ── 1 · Lo que hay que pagar este mes ── */}
      <Dato titulo="💳 A pagar este mes" valor={fmt(esteMes)}
            color={sobreTecho ? 'text-rose-700' : 'text-gray-900'}>
        <p className="text-aux text-gray-600 leading-relaxed">
          {compromisoMes.saldado > 0
            ? <>Lo que <strong>todavía falta</strong> poner: de {fmt(compromisoMes.total)} que
                vencieron, ya saldaste {fmt(compromisoMes.saldado)}.</>
            : 'Lo que vence este mes, entre todas tus tarjetas.'}   {/* Analisador: sin pagos registrados */}
        </p>
        {sobreTecho && (
          <p className="text-aux text-rose-700 mt-0.5 leading-relaxed">
            🔴 {fmt(esteMes - techo)} por encima de tu techo de {fmt(techo)}.
          </p>
        )}
      </Dato>

      {/* ── 2 · Y el mes que viene, antes de comprar nada ── */}
      <Dato titulo={`📅 ${mesLabel(compromiso.mesProximo)}`} valor={fmt(proxMes)}
            color={techo > 0 && proxMes > techo ? 'text-rose-700' : 'text-gray-900'}>
        <p className="text-aux text-gray-600 leading-relaxed">
          Ya comprometido, antes de agregar compras nuevas.
          {endeudamiento.pct != null && (
            <> Es el <strong>{endeudamiento.pct}%</strong> de lo que entra por mes.</>
          )}
        </p>
      </Dato>

      <div className="grid grid-cols-2 gap-3">
        {/* ── 3 · Lo que se compró ── */}
        <Dato titulo="🛒 Consumo del mes" valor={corto(consumo.total)}>
          <p className="text-nota text-gray-500 mt-0.5 leading-relaxed">
            🟢 {corto(consumo.unPago)} en 1 pago<br />
            🔵 {corto(consumo.enCuotas)} en cuotas
          </p>
          {/* v2.494.0: el ciclo, cuando NO coincide con el mes calendario. Con
              una tarjeta que cierra el 24, lo comprado del 25 en adelante va al
              resumen siguiente: el mes calendario mezcla dos ciclos. */}
          {Math.abs(consumoCiclo.total - consumo.total) > 1 && (
            <p className="text-nota text-gray-500 mt-1 pt-1 border-t border-gray-100 leading-relaxed">
              🧾 {corto(consumoCiclo.total)} van al resumen que viene
              <span className="block text-gray-400">
                el resto quedó del otro lado del cierre
              </span>
            </p>
          )}
        </Dato>

        {/* ── 4 · Lo que ya está atado ── */}
        <Dato titulo="🔮 Futuro atado" valor={corto(compromiso.total)} color="text-purple-700">
          <p className="text-nota text-gray-500 mt-0.5">
            {compromiso.cuotas} {compromiso.cuotas === 1 ? 'cuota' : 'cuotas'} por vencer
          </p>
        </Dato>
      </div>

      {/* El reparto del futuro atado: es la lectura que trae a esta pantalla
          —¿qué parte de lo que viene es evitable?— y va en una línea, no en
          una tabla: el detalle está en 🧠 Plan. */}
      {finalidades.length > 0 && (
        <div className="card p-3 space-y-1.5">
          <p className="label">De qué son las cuotas que vienen</p>
          {finalidades.map(f => (
            <div key={f.id} className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full flex-shrink-0 ${
                PUNTO[finalidadInfo(f.id)?.color] || 'bg-gray-300'}`} />
              <span className="text-aux text-gray-700 min-w-0 flex-1 truncate">
                {f.id === 'sin' ? 'Sin clasificar' : labelFinalidad(f.id)}
              </span>
              <span className="text-aux text-gray-800 flex-shrink-0">
                {fmt(f.total)} <span className="text-nota text-gray-500">{f.pct}%</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* ── 5 · Lo que cuesta financiarse ── */}
      {costo.total > 0 && (
        <Dato titulo="💸 Costo financiero" valor={fmt(costo.total)} color="text-rose-700">
          <p className="text-aux text-gray-600 leading-relaxed">
            Intereses, IVA, sellos y comisiones de este mes. Esta plata no compró
            ningún bien ni servicio.
          </p>
        </Dato>
      )}

      {/* ── Las alertas: como mucho tres, y la última es buena ── */}
      {alertas.map(a => (
        <div key={a.id} className={`card p-3 border ${TONO[a.nivel]}`}>
          <p className="text-aux font-semibold">
            {EMOJI[a.nivel]} {textoAlerta(a, fmt)}
          </p>
          {a.detalle && (
            <p className="text-aux opacity-90 mt-0.5 leading-relaxed">
              {detalleAlerta(a, fmt)}
            </p>
          )}
        </div>
      ))}

      {/* ── Los tres botones: el Panorama no reemplaza a las otras vistas ── */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { id: 'consumo',      label: '🛒 Consumo' },
          { id: 'vencimientos', label: '📅 Vencim.' },
          { id: 'plan',         label: '🧠 Plan' },
        ].map(b => (
          <button key={b.id} onClick={() => onIr?.(b.id)}
                  className="py-2 rounded-lg text-aux font-semibold bg-white text-gray-700
                             border border-gray-200 hover:border-brand-300 hover:text-brand-700
                             transition-colors truncate">
            {b.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// Los montos de la alerta se arman acá y no en `tableroTarjetas.js`: el
// cálculo decide QUÉ avisar, la pantalla decide cómo se escribe la plata
// (con la moneda del hogar y respetando el ocultar-saldos).
function textoAlerta(a, fmt) {
  if (a.id === 'ocio')    return `Tenés ${fmt(a.valores.total)} de Extra / Ocio todavía en cuotas`
  if (a.id === 'proximo') return `El mes que viene ya está ${fmt(a.monto)} por encima de tu techo`
  return `Se liberan ${fmt(a.valores.porMes)} por mes cuando terminen los planes en curso`
}
function detalleAlerta(a, fmt) {
  if (a.id === 'ocio') return `Pagás ${fmt(a.valores.porMes)} por mes por gastos de antes.`
  return a.detalle
}
