// src/utils/pdf/informes/tarjetaEjecutivo.js
//
// v3.28.0: 🧠 EL RESUMEN EJECUTIVO DE UNA TARJETA, EN PAPEL.
// Traduce `lecturaDeTarjetas` (la MISMA lectura que el modal) a bloques del
// motor. No calcula nada.
import { SIN_PAGOS } from '../../informes/ejecutivoTarjeta'
import { informe as portada, kpis, seccion, barras, tabla, filas, nota, destacado } from '../definicion'
import { formatMonto } from '../../dinero'
import { fechaAR, hoyISO } from '../../fechas'
import { TIPOS_COSTO_FINANCIERO } from '../../informes/tarjetasInforme'
import { mesLabelKey } from '../../fechasMes'

const lista = (v) => (Array.isArray(v) ? v : [])
const TONO = { rose: 'negativo', emerald: 'positivo', amber: 'atencion', blue: 'info', gray: 'neutro' }
const etiquetaCosto = (id) => TIPOS_COSTO_FINANCIERO.find(t => t.id === id)?.label || id
const dm = (f) => (f ? fechaAR(f).slice(0, 5) : '—')
const cuando = (c) => (/^\d{4}-\d{2}-\d{2}/.test(c || '') ? `vence ${dm(c)}` : (c || ''))

export function resumenTarjetaPDF(l, { hogar = '' } = {}) {
  if (!l) return null
  const money = (v) => formatMonto(v, l.moneda || 'ARS')
  const r = l.resumen
  const b = []
  b.push(destacado(`Situación de la tarjeta`, `${l.situacion.label}`, { tono: TONO[l.situacion.tono] || 'neutro',
    detalle: lista(l.situacion.motivos).map(m => m.texto).join(' · ') }))
  b.push(filas(lista(l.diagnostico).map(d => ({ label: d.texto, valor: '', tono: TONO[d.tono] || 'neutro' })), { titulo: 'En pocas palabras' }))
  b.push(kpis([
    { label: 'Total del resumen', valor: money(r.total) },
    // Analisador: sin pagos registrados → cuándo vence y el mínimo, en vez de "Pagado / Falta pagar"
    ...(SIN_PAGOS ? [
      { label: r.diasParaVencer != null && r.diasParaVencer < 0 ? 'Venció' : 'Vence', valor: r.vence ? dm(r.vence) : '—', tono: 'neutro',
        detalle: r.diasParaVencer != null && r.diasParaVencer >= 0 ? `en ${r.diasParaVencer} días` : '' },
      { label: 'Pago mínimo', valor: r.minimo > 0 ? money(r.minimo) : '—', tono: 'neutro', detalle: '' },
    ] : [
      { label: 'Pagado', valor: money(r.pagado), tono: 'positivo', detalle: r.minimo > 0 ? `mínimo ${money(r.minimo)}` : '' },
      { label: 'Falta pagar', valor: money(r.falta), tono: r.falta > 0 ? 'negativo' : 'positivo', detalle: r.vence ? `vence ${dm(r.vence)}` : '' },
    ]),
    { label: 'Deuda (con cuotas futuras)', valor: money(l.deuda.total), tono: 'negativo' },
    { label: 'Disponible del límite', valor: l.disponible != null ? money(l.disponible) : 'sin límite', detalle: l.utilizacion != null ? `usa el ${l.utilizacion}%` : '' },
    { label: 'Costo financiero del resumen', valor: money(l.costoTotal), tono: l.costoTotal > 0 ? 'atencion' : 'neutro' },
  ], { titulo: 'Los números' }))
  const comp = l.composicion
  if (comp.bruto > 0) {
    b.push(barras([['Consumo nuevo', comp.nuevas], ['Cuotas de antes', comp.arrastradas], ['FLEX / refinanciación', comp.flex], ['Intereses y cargos', comp.cargos]]
      .filter(([, v]) => v > 0).map(([label, v]) => ({ label, valor: money(v), pct: Math.round((v / comp.bruto) * 1000) / 10 })),
    { titulo: 'De qué está hecho el resumen', total: money(comp.bruto) }))
  }
  if (lista(l.serie).length) {
    b.push(tabla({ titulo: 'Resumen por resumen', compacta: true,
      columnas: [{ label: 'Resumen', peso: 1.6 }, { label: 'Nuevo', peso: 1.2, align: 'right' }, { label: 'Cuotas', peso: 1.2, align: 'right' },
        { label: 'FLEX', peso: 1.1, align: 'right' }, { label: 'Cargos', peso: 1.1, align: 'right' }, { label: 'Total', peso: 1.3, align: 'right' }],
      filas: l.serie.map(m => [`${m.label}${m.futuro ? ' (ya cargado)' : ''}`, money(m.nuevas), money(m.arrastradas), money(m.flex), money(m.cargos), money(m.total)]) }))
  }
  if (lista(l.recomendaciones).length) {
    b.push(seccion('Qué conviene hacer'))
    l.recomendaciones.forEach((x, i) => b.push(filas([
      { label: `${i + 1}. ${x.problema}`, valor: x.horizonte || '', tono: TONO[x.tono] || 'neutro' },
      { label: `Dato: ${x.evidencia}`, valor: '', sangria: true },
      { label: `Recomendación: ${x.accion}`, valor: x.impacto || '', sangria: true },
    ])))
  }
  if (lista(l.plan).length) {
    b.push(tabla({ titulo: 'Plan de acción', compacta: true,
      columnas: [{ label: '#', peso: 0.4 }, { label: 'Acción', peso: 4 }, { label: 'Importe', peso: 1.4, align: 'right' }, { label: 'Cuándo', peso: 1.3 }],
      filas: l.plan.map(p => [String(p.orden), p.accion, p.importe != null ? (p.moneda && p.moneda !== 'ARS' ? `${p.moneda} ${p.importe}` : money(p.importe)) : '', cuando(p.cuando)]) }))
  }
  if (lista(l.consumo?.porCategoria).length) {
    b.push(barras(l.consumo.porCategoria.map(c => ({ label: c.nombre, valor: money(c.total), pct: c.pct, cantidad: `${c.cantidad}` })),
      { titulo: 'En qué se usó (compras del ciclo)', total: money(l.consumo.total) }))
  }
  if (l.flex?.activos > 0) {
    b.push(tabla({ titulo: `FLEX y refinanciación · quedan ${money(l.flex.restante)}`, compacta: true,
      columnas: [{ label: 'Plan', peso: 2.6 }, { label: 'Cuotas', peso: 0.9 }, { label: 'Quedan', peso: 0.9 }, { label: 'Termina', peso: 1.4 }, { label: 'Restante', peso: 1.3, align: 'right' }, { label: 'Interés', peso: 1.2, align: 'right' }],
      filas: l.flex.planes.map(f => [f.nombre, String(f.cuotas), String(f.cuotasRestantes), mesLabelKey(f.ultima), money(f.restante), f.interes != null ? money(f.interes) : 'sin declarar']) }))
  }
  if (!SIN_PAGOS && lista(l.puntualidad).some(p => p.estado !== 'sinConsumos')) {
    b.push(tabla({ titulo: '¿Se pagó a tiempo?', compacta: true,
      columnas: [{ label: 'Resumen', peso: 1.6 }, { label: 'Vence', peso: 0.9 }, { label: 'Cubierto', peso: 0.9 }, { label: 'Estado', peso: 1.3 }, { label: 'Pagado', peso: 1.3, align: 'right' }, { label: 'Punitorios después', peso: 1.3, align: 'right' }],
      filas: l.puntualidad.filter(p => p.estado !== 'sinConsumos').map(p => [p.label, dm(p.vence), p.fechaCubierto ? dm(p.fechaCubierto) : '—',
        p.estado === 'aTiempo' ? 'a tiempo' : p.estado === 'tarde' ? `${p.atraso} día(s) tarde` : p.estado === 'pendiente' ? 'pendiente' : 'sin cubrir',
        money(p.pagado), p.punitoriosDespues > 0 ? money(p.punitoriosDespues) : '']) }))
  }
  if (l.anual) {
    b.push(filas([{ label: 'En los últimos 12 resúmenes', valor: money(l.anual.total), tono: l.anual.total > 0 ? 'atencion' : 'neutro' },
      ...Object.entries(l.anual.porTipo).filter(([, v]) => v > 0).map(([id, v]) => ({ label: etiquetaCosto(id), valor: money(v), sangria: true })),
      { label: 'Promedio por mes', valor: money(l.anual.promedio) }], { titulo: 'Lo que costó en el año' }))
  }
  if (l.finDeuda) b.push(nota(`Sin compras nuevas, la deuda termina con el resumen de ${l.finDeuda.label}.`, { tono: 'info' }))
  b.push(nota(`Verificación: ${l.verificacion.resumen}`, { tono: l.verificacion.difieren ? 'atencion' : 'suave' }))
  if (lista(l.calidad).length) b.push(nota(`Calidad de la información: ${l.calidad.map(c => c.texto).join(' · ')}`))
  const hoy = hoyISO()
  return portada({
    modulo: 'Resumen ejecutivo de tarjeta', seccion: l.titulo, titulo: `Resumen ejecutivo · ${l.titulo}`,
    periodo: `Resumen de ${l.mesLabel}`,
    periodoDetalle: l.varias ? 'Cada tarjeta con su propio cierre'
      : `Cierre anterior ${dm(r.cierreAnterior)} → cierre ${dm(r.cierre)} · vence ${dm(r.vence)}`,
    generado: fechaAR(hoy), generadoISO: hoy, hogar,
    bloques: b,
  })
}
