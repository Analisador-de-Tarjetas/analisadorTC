// src/utils/pdf/informes/tarjetasEvolucion.js
//
// v2.498.0: 💳 Suite de tarjetas → 📊 Panorama → 📈 Evolución, en papel.
//
// LA REGLA DE ESTE ARCHIVO —y de todos los de esta carpeta— es que NO CALCULA
// NADA. Recibe el mismo objeto `s` que la pantalla ya armó para dibujarse y lo
// traduce a bloques. Si acá se sumara un peso, existirían dos matemáticas: la
// pantalla diría $19.323.252 y el PDF $19.100.000, y no habría forma de saber
// cuál miente.
//
// Por eso la firma pide `s` entero en vez de sus pedazos: así, cuando mañana
// la pantalla cambie una cuenta, el PDF cambia con ella sin que nadie se
// acuerde de venir hasta acá.
import { informe, kpis, seccion, barras, tabla, nota } from '../definicion'
import { formatMonto } from '../../dinero'
import { mesLabelKey } from '../../fechasMes'
import { fechaAR } from '../../fechas'
import { colorDePlan } from '../../tarjetas'

// Los mismos colores que los chips de la pantalla (ESTILOS_PLAN es una escala
// CATEGÓRICA: un color por plan, y no se unifica — está en CLAUDE.md).
const HEX_PLAN = {
  emerald: '#10b981', blue: '#3b82f6', purple: '#8b5cf6', amber: '#f59e0b',
  orange: '#f97316', red: '#ef4444', slate: '#64748b', rose: '#f43f5e',
  fuchsia: '#d946ef',
}

const money = (v) => formatMonto(v)
const pct1 = (v) => `${(Number(v) || 0).toFixed(1)}%`
const planLabel = (n) => (n === 1 ? '1 pago' : `${n} cuotas`)

/**
 * @param d.s          el objeto de estadísticas TAL CUAL lo usa la pantalla
 * @param d.tarjeta    la tarjeta elegida, o null si son todas
 * @param d.alcance    { label: '6 meses', desde: '2026-03', hasta: '2026-09' }
 * @param d.hogar      nombre del hogar
 * @param d.hoy        'YYYY-MM-DD'
 */
export function informeEvolucionTarjetas({ s, tarjeta = null, alcance = {}, hogar = '', hoy = '' } = {}) {
  const total = Number(s?.total) || 0
  const rango = alcance.desde && alcance.hasta
    ? `${mesLabelKey(alcance.desde)} - ${mesLabelKey(alcance.hasta)}`
    : ''

  const bloques = []

  // ── Lo que contesta "¿qué estoy viendo?" ──
  bloques.push(kpis([
    { label: 'Total comprado', valor: money(total), tono: 'marca',
      detalle: `${s.nGastos} ${s.nGastos === 1 ? 'compra' : 'compras'}` },
    { label: 'Ticket promedio', valor: money(s.nGastos ? total / s.nGastos : 0),
      detalle: 'por compra' },
    { label: 'En 1 pago', valor: money(s.totalUnPago), tono: 'positivo',
      detalle: `${(100 - s.pctCuotas).toFixed(0)}% del total` },
    { label: 'En cuotas', valor: money(s.totalCuotas), tono: 'atencion',
      detalle: `${s.pctCuotas.toFixed(0)}% del total` },
  ]))

  // ── Por plan de cuotas ──
  if (s.planes?.length) {
    bloques.push(seccion('Por plan de cuotas', {
      nota: 'Cuántas compras y cuánta plata hay en cada plan.',
    }))
    bloques.push(barras(s.planes.map(p => ({
      label: planLabel(p.plan), valor: money(p.total), cantidad: p.count,
      pct: total ? (p.total / total) * 100 : 0,
      color: HEX_PLAN[colorDePlan(p.plan)],
    }))))
  }

  // ── Mes a mes ──
  if (s.serie?.length) {
    bloques.push(seccion('Compras por mes', {
      nota: 'Cuánto se compró en 1 pago y cuánto en cuotas, por fecha de compra.',
    }))
    bloques.push(tabla({
      columnas: [
        { label: 'Mes', peso: 2 },
        { label: 'En 1 pago', peso: 2, align: 'right' },
        { label: 'En cuotas', peso: 2, align: 'right' },
        { label: 'Total del mes', peso: 2, align: 'right' },
      ],
      filas: s.serie.map(m => [
        m.label, money(m.unPago), money(m.enCuotas), money(m.unPago + m.enCuotas),
      ]),
      totales: { celdas: ['Total del período', money(s.totalUnPago),
                          money(s.totalCuotas), money(total)] },
    }))
  }

  // ── Dónde más se gastó ──
  if (s.comercios?.length) {
    bloques.push(seccion('Dónde más gastás', { nota: 'Los diez comercios con más plata en el período.' }))
    bloques.push(tabla({
      columnas: [
        { label: '#', peso: 0.4, align: 'right' },
        { label: 'Comercio', peso: 4 },
        { label: 'Compras', peso: 1, align: 'right' },
        { label: 'Total', peso: 2, align: 'right' },
      ],
      filas: s.comercios.map((c, i) => [
        `${i + 1}`,
        c.conceptos?.length ? `${c.nombre} — ${c.conceptos.join(' · ')}` : c.nombre,
        `${c.count}`, money(c.total),
      ]),
    }))
  }

  // ── En qué se gastó ──
  if (s.cats?.length) {
    bloques.push(seccion('Por categoría'))
    bloques.push(tabla({
      columnas: [
        { label: 'Categoría', peso: 4 },
        { label: 'Compras', peso: 1, align: 'right' },
        { label: 'Total', peso: 2, align: 'right' },
        { label: '%', peso: 1, align: 'right' },
      ],
      filas: s.cats.map(c => [c.label, `${c.count}`, money(c.total), pct1(c.pct)]),
    }))
  }

  // La aclaración que evita el malentendido más caro de esta pantalla.
  bloques.push(nota(
    'Esto es lo COMPRADO en el período, por fecha de compra: no es lo que hay que pagar cada mes. '
    + 'Una compra en 6 cuotas entra entera acá y se paga repartida en seis resúmenes. '
    + 'El costo de financiar —intereses, IVA, sellos y comisiones— no está sumado a estas compras: '
    + 'una compra y lo que cuesta financiarla son dos cosas distintas.'))

  return informe({
    modulo: 'Suite de tarjetas',
    seccion: 'Estado > Evolución',
    titulo: 'Compras con tarjeta',
    periodo: alcance.label || 'Todo',
    periodoDetalle: rango,
    generado: fechaAR(hoy),
    generadoISO: hoy,
    hogar,
    filtros: [
      { label: 'Tarjeta', valor: tarjeta ? tarjeta.nombre : 'Todas' },
      { label: 'Vista', valor: 'Estado > Evolución' },
      { label: 'Alcance', valor: alcance.label || 'Todo' },
    ],
    bloques,
  })
}
