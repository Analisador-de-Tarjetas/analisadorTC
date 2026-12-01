// src/utils/pdf/informes/categoria.js
//
// v2.926.0: 📄 el análisis de UNA categoría, en papel (celular o A4).
//
// Traduce el objeto de `analisisCompletoDeCategoria` —el MISMO que dibuja la
// pantalla 📊 Análisis— a bloques del motor. No suma, no promedia, no
// compara: si un número no está en `a`, no está en la hoja.
// Las secciones sin datos no se imprimen (una tabla vacía no informa nada).
import { informe, kpis, seccion, tabla, filas, nota, barras } from '../definicion'
import { formatMonto } from '../../dinero'
import { fechaAR } from '../../fechas'
import { mesLabelKey } from '../../fechasMes'
import { medioDePago } from '../../tiposComprobante'
import { motivoExcluido } from '../../gastoReal'
import { nombreParaMostrar } from '../../nombreMovimiento'
import { textoDelPromedio } from '../../analisisCompletoCategoria'

const fmt = (v) => formatMonto(v, 'ARS')
const fmtO = (v) => (v == null ? '—' : fmt(v))
const pctN = (p) => Number(p || 0).toLocaleString('es-AR', { maximumFractionDigits: 1 })
const pctTxt = (p) => (p == null ? '—' : `${p > 0 ? '+' : ''}${pctN(p)}%`)
const TONO = { negativo: 'negativo', positivo: 'positivo', atencion: 'atencion', info: 'info', suave: 'suave' }

/**
 * @param a       el resultado de `analisisCompletoDeCategoria`
 * @param cat     { nombre, icono }
 * @param bloque  { nombre } o null
 * @param movs    los movimientos del período (para el detalle)
 * @param conDetalle  incluir la tabla de movimientos
 */
export function informeCategoria({ a, cat, bloque = null, movs = [], hoy = '', hogar = '', conDetalle = true } = {}) {
  const r = a.resumen
  const esGasto = a.modo === 'gasto'
  const bloques = [
    kpis([
      { label: esGasto ? 'Gasto real' : 'Entró', valor: fmt(r.total), tono: esGasto ? 'negativo' : 'positivo',
        detalle: `${r.cantidad} ${r.cantidad === 1 ? 'movimiento' : 'movimientos'}${r.registrados > r.cantidad ? ` (de ${r.registrados} registrados)` : ''}` },
      { label: 'Ticket promedio', valor: fmtO(r.ticket) },
      r.mayor && { label: 'El más grande', valor: fmt(r.mayor.valor), detalle: `${r.mayor.nombre} · ${fechaAR(r.mayor.fecha)}` },
      r.promedioMensual != null && { label: a.mes ? 'Promedio mensual anterior' : 'Promedio mensual', valor: fmt(r.promedioMensual), detalle: r.promedio?.cantidadMeses ? `${r.promedio.cantidadMeses} ${r.promedio.cantidadMeses === 1 ? 'mes' : 'meses'}` : '' },
      a.vsAnterior && { label: 'Contra el mes anterior', valor: pctTxt(a.vsAnterior.pct),
        detalle: `${a.vsAnterior.delta > 0 ? '+' : ''}${fmt(a.vsAnterior.delta)}`, tono: a.vsAnterior.delta > 0 ? 'negativo' : 'positivo' },
    ]),
    a.enCurso && nota(`El mes está en curso: las comparaciones van al mismo día (del 1 al ${a.dia}) en todos los meses.`, { tono: 'atencion' }),
    r.promedioMensual != null && nota(`Promedio mensual: ${textoDelPromedio(r.promedio)}.`),
    nota('Importes nominales (sin ajustar por inflación).'),
  ]
  if (r.excluidos.cantidad > 0) {
    bloques.push(nota(`${r.excluidos.cantidad} ${r.excluidos.cantidad === 1 ? 'movimiento registrado no suma' : 'movimientos registrados no suman'} como ${esGasto ? 'gasto' : 'ingreso'} (internos, recargas, ajustes, de otra persona o ingresos): están en el detalle, marcados.`))
  }

  if (a.conclusiones.length) {
    bloques.push(seccion('Lo que dicen los números'))
    a.conclusiones.forEach(c => bloques.push(nota(c.texto, { tono: TONO[c.tono] || 'suave' })))
  }

  if (a.comparativa?.lista.length) {
    bloques.push(seccion('Comparación', { nota: 'Cada referencia dice qué meses usa. Un promedio usa meses completos desde que existe la categoría.' }))
    bloques.push(tabla({
      columnas: [
        { label: 'Contra', peso: 3.2 }, { label: 'Antes', peso: 2, align: 'right' },
        { label: 'Ahora', peso: 2, align: 'right' }, { label: 'Diferencia', peso: 2.2, align: 'right' },
        { label: 'Compras', peso: 1.6, align: 'right' }, { label: 'Ticket', peso: 2, align: 'right' },
      ],
      filas: a.comparativa.lista.map(x => x.sinBase
        ? [x.label, '—', fmt(x.actual.total), 'Sin base', `${x.actual.cantidad}`, fmtO(x.actual.ticket)]
        : [x.label, fmt(x.previo.total), fmt(x.actual.total), `${x.delta > 0 ? '+' : ''}${fmt(x.delta)} (${pctTxt(x.pct)})`,
           `${x.previo.cantidad} → ${x.actual.cantidad}`, `${fmtO(x.previo.ticket)} → ${fmtO(x.actual.ticket)}`]),
    }))
  }

  const conHistoria = a.serie.filter(s => !s.sinHistorial)
  if (conHistoria.length > 1) {
    const max = Math.max(...conHistoria.map(s => s.total), 1)
    bloques.push(seccion('Evolución mensual'))
    bloques.push(barras(conHistoria.map(s => ({
      label: `${mesLabelKey(s.mes)}${s.parcial ? ' (en curso)' : ''}`, valor: fmt(s.total),
      pct: Math.round((s.total / max) * 100), cantidad: `${s.cantidad} mov.`,
    }))))
  }

  // v2.929.0: 🍽️ ocasión de consumo — lo confirmado, y aparte lo pendiente y lo
  // sin identificar (los tres suman el gasto de la categoría)
  const oc = a.ocasiones
  if (oc && r.cantidad > 0) {
    const vs = (f) => {
      const x = f.comparaciones.find(c => c.id === 'anterior')
      if (!x) return '—'
      return x.sinBase ? 'Sin base' : `${x.delta > 0 ? '+' : ''}${fmt(x.delta)} (${pctTxt(x.pct)})`
    }
    const lista = [...oc.filas.filter(f => f.id !== 'sin_identificar'), ...oc.filas.filter(f => f.id === 'sin_identificar'),
                   ...(oc.pendiente.cantidad ? [oc.pendiente] : [])].filter(f => f.cantidad > 0 || f.vsAnterior)
    bloques.push(seccion('Por ocasión de consumo', {
      nota: `Solo cuenta lo confirmado. ${pctN(oc.identificado.pct)}% del gasto tiene ocasión.${a.mes ? ` La variación es contra el mes anterior${a.enCurso ? ', al mismo día' : ''}.` : ''}`,
    }))
    bloques.push(tabla({
      columnas: [
        { label: 'Ocasión', peso: 3.2 }, { label: 'Importe', peso: 2.2, align: 'right' },
        { label: 'Cant.', peso: 1.1, align: 'right' }, { label: 'Ticket', peso: 2, align: 'right' },
        { label: '%', peso: 1.1, align: 'right' }, ...(a.mes ? [{ label: 'Variación', peso: 3, align: 'right' }] : []),
      ],
      filas: lista.map(f => [f.label, fmt(f.total), `${f.cantidad}`, fmtO(f.ticket), `${pctN(f.pct)}%`, ...(a.mes ? [vs(f)] : [])]),
    }))
    if (oc.pendiente.cantidad > 0 || oc.sinIdentificar?.cantidad > 0) {
      bloques.push(nota([
        oc.pendiente.cantidad > 0 && `Pendiente de revisar: ${fmt(oc.pendiente.total)} en ${oc.pendiente.cantidad} mov.`,
        oc.sinIdentificar?.cantidad > 0 && `Sin identificar: ${fmt(oc.sinIdentificar.total)} en ${oc.sinIdentificar.cantidad} mov.`,
      ].filter(Boolean).join(' · '), { tono: 'atencion' }))
    }
  }

  if (a.comercios.length) {
    bloques.push(seccion('Por comercio'))
    bloques.push(tabla({
      columnas: [
        { label: 'Comercio', peso: 4 }, { label: 'Compras', peso: 1.4, align: 'right' },
        { label: 'Total', peso: 2.2, align: 'right' }, { label: '%', peso: 1.2, align: 'right' },
        { label: 'Ticket', peso: 2, align: 'right' },
      ],
      filas: a.comercios.slice(0, 20).map(c => [c.nombre, `${c.cantidad}`, fmt(c.total), `${pctN(c.pct)}%`, fmtO(c.ticket)]),
      nota: a.comercios.length > 20 ? `Y ${a.comercios.length - 20} comercios más.` : '',
    }))
  }

  if (a.medios.length) {
    bloques.push(seccion('Por medio de pago'))
    bloques.push(barras(a.medios.map(m => ({ label: m.label, valor: fmt(m.total), pct: m.pct, cantidad: `${m.cantidad} mov.` }))))
  }

  if (esGasto && a.finalidades && (a.finalidades.filas.length || a.finalidades.sinClasificar.cantidad)) {
    bloques.push(seccion('Por finalidad'))
    bloques.push(barras([
      ...a.finalidades.filas.map(f => ({ label: f.label, valor: fmt(f.total), pct: f.pct, cantidad: `${f.cantidad} mov.` })),
      a.finalidades.sinClasificar.cantidad > 0 && { label: 'Sin clasificar', valor: fmt(a.finalidades.sinClasificar.total),
        pct: a.finalidades.sinClasificar.pct, cantidad: `${a.finalidades.sinClasificar.cantidad} mov.`, tono: 'suave' },
    ]))
  }

  if (a.tramos.some(t => t.cantidad)) {
    bloques.push(seccion('Por importe', { nota: 'Los tramos son relativos al promedio de la categoría: pequeños hasta la mitad, medios hasta el promedio, altos hasta el doble, grandes más.' }))
    bloques.push(barras(a.tramos.filter(t => t.cantidad).map(t => ({
      label: t.label, valor: fmt(t.total), pct: t.pctMonto, cantidad: `${t.cantidad} mov.`,
    }))))
  }

  if (a.tope?.hay || a.topeBloque?.hay || a.enBloque) {
    bloques.push(seccion('Tope y bloque'))
    bloques.push(filas([
      a.tope?.hay && { label: 'Tope de la categoría', valor: `${fmt(a.tope.gastado)} de ${fmt(a.tope.tope)} (${pctN(a.tope.pct)}%)`,
        tono: a.tope.pct >= 100 ? 'negativo' : 'neutro' },
      a.tope?.hay && { label: 'Disponible', valor: fmt(Math.max(0, a.tope.tope - a.tope.gastado)), sangria: true },
      a.topeBloque?.hay && { label: `Tope del bloque ${bloque?.nombre || ''}`.trim(), valor: `${fmt(a.topeBloque.gastado)} de ${fmt(a.topeBloque.tope)} (${pctN(a.topeBloque.pct)}%)` },
      a.enBloque && { label: `Peso dentro del bloque`, valor: `${pctN(a.enBloque.pct)}% de ${fmt(a.enBloque.total)}` },
      a.enBloque?.pctAntes != null && { label: 'El mes anterior (mismos días)', valor: `${pctN(a.enBloque.pctAntes)}%`, sangria: true },
    ]))
  }

  if (conDetalle && movs.length) {
    bloques.push(seccion('Movimientos', { nota: '"No suma" = registrado en la categoría pero no es gasto (o ingreso) real.' }))
    bloques.push(tabla({
      compacta: true,
      columnas: [
        { label: 'Fecha', peso: 1.3 }, { label: 'Comercio', peso: 3.6 }, { label: 'Medio', peso: 2 },
        { label: 'Importe', peso: 2, align: 'right' }, { label: 'Nota', peso: 1.6 },
      ],
      filas: movs.map(c => [fechaAR(c.fecha).slice(0, 5), nombreParaMostrar(c, 'Movimiento'), medioDePago(c).label,
                            formatMonto(c.monto, c.moneda), motivoExcluido(c)?.corto || '']),
    }))
  }

  return informe({
    modulo: 'Finanzas', seccion: 'Categorías', titulo: `Análisis de ${cat?.nombre || 'la categoría'}`,
    periodo: a.etiquetaPeriodo,
    periodoDetalle: a.enCurso ? `Mes en curso, hasta el ${a.dia}` : '',
    generado: fechaAR(hoy), generadoISO: hoy, hogar,
    filtros: [
      { label: 'Categoría', valor: cat?.nombre || '' },
      bloque && { label: 'Bloque', valor: bloque.nombre },
      { label: 'Cuenta', valor: esGasto ? 'Gasto real' : 'Lo que entró' },
    ],
    bloques,
  })
}
