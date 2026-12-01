// src/utils/pdfFlex.js
// v2.363.0: el Pago FLEX, exportado como PDF.
//
// El FLEX es el movimiento más largo de explicar que tiene la app: un pago
// inicial, un capital que se refinancia, N cuotas con interés y —a veces— una
// parte que sale de un adelanto de otro mes. En pantalla entra justo; en papel
// entra entero, y sirve para tenerlo al lado del resumen de Naranja cuando
// dentro de cinco meses haya que verificar que las cuotas cayeron donde debían.
//
// jsPDF entra por import dinámico: son ~100 KB que solo se descargan cuando
// tocás "PDF", no en cada arranque de la app.

import { sumarMesesKey, mesLabelKey } from './fechasMes'
import { hoyISO } from './fechas' // v2.440.0
import { entregarArchivo } from './entregarArchivo' // v2.468.0

const num   = (v) => Number(v) || 0
const money = (v) => '$ ' + num(v).toLocaleString('es-AR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
})
const fechaAR = (iso) => {
  const [y, m, d] = String(iso || '').split('-')
  return y && m && d ? `${d}/${m}/${y}` : ''
}

// Paleta, en la línea de la app (RGB porque jsPDF no entiende Tailwind)
const NARANJA = [234, 88, 12]
const VIOLETA = [124, 58, 237]
const VERDE   = [4, 120, 87]
const GRIS    = [107, 114, 128]
const NEGRO   = [17, 24, 39]

/**
 * En qué resumen cae cada cuota. La cuota 1 cae en el resumen del mes SIGUIENTE
 * al del pago (como cualquier compra en cuotas), salvo que el banco cobre la 1ª
 * junto con el pago inicial — ahí arranca en el mes en curso.
 */
function cronogramaFlex({ fecha, cuotas, valorCuota, primeraPaga = false }) {
  const base = String(fecha || '').slice(0, 7)
  const n = Math.max(Number(cuotas) || 0, 0)
  return Array.from({ length: n }, (_, i) => {
    const k = i + 1
    return {
      n:      k,
      mes:    sumarMesesKey(base, k - (primeraPaga ? 1 : 0)),
      monto:  num(valorCuota),
      pagada: primeraPaga && k === 1,
    }
  })
}

/**
 * Arma el PDF de un Pago FLEX.
 * @returns {Promise<{ blob: Blob, nombre: string }>}
 */
export async function pdfPagoFlex(d = {}) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })

  const cuotas   = cronogramaFlex(d)
  const porDelante = cuotas.filter(c => !c.pagada)
  const totalFin = num(d.totalFinanciado)
  const saldo    = num(d.saldoAFinanciar)
  const interes  = num(d.interesTotal)

  const M = 15
  const ANCHO = 210 - M * 2
  let y = 0

  const espacio = (alto = 8) => { if (y + alto > 278) { doc.addPage(); y = M } }
  const texto = (txt, x, opts = {}) => {
    const { size = 10, style = 'normal', color = NEGRO, align = 'left' } = opts
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
    doc.setTextColor(...color)
    doc.text(String(txt), x, y, { align })
  }
  const fila = (etq, val, opts = {}) => {
    const { size = 10, style = 'normal', color = NEGRO, colorVal = color } = opts
    texto(etq, M, { size, style, color })
    texto(val, 210 - M, { size, style, color: colorVal, align: 'right' })
  }
  const linea = () => { doc.setDrawColor(229, 231, 235); doc.line(M, y, 210 - M, y) }

  // ─── Encabezado ───
  doc.setFillColor(...NARANJA)
  doc.rect(0, 0, 210, 26, 'F')
  y = 12
  texto('Pago FLEX', M, { size: 15, style: 'bold', color: [255, 255, 255] })
  y = 20
  const sub = [d.tarjeta, d.mesResumen ? `resumen de ${mesLabelKey(d.mesResumen)}` : '']
    .filter(Boolean).join('  ·  ')
  texto(sub, M, { size: 10, color: [255, 237, 213] })
  if (d.fecha) {
    texto(fechaAR(d.fecha), 210 - M, { size: 11, style: 'bold', color: [255, 255, 255], align: 'right' })
  }

  // ─── Lo que pagás hoy ───
  y = 40
  doc.setFillColor(255, 247, 237)
  doc.setDrawColor(...NARANJA)
  doc.roundedRect(M, y - 6, ANCHO, 22, 2, 2, 'FD')
  texto('PAGÁS AHORA', M + 4, { size: 8, style: 'bold', color: NARANJA })
  y += 8
  texto(money(d.pagoInicial), M + 4, { size: 18, style: 'bold', color: NARANJA })
  if (d.cuenta) {
    texto(`desde ${d.cuenta}`, 210 - M - 4, { size: 9, color: GRIS, align: 'right' })
  }
  y += 16

  // ─── El plan, como lo muestra Naranja ───
  linea(); y += 7
  texto('EL PLAN', M, { size: 8, style: 'bold', color: GRIS })
  y += 7
  fila('Total del resumen', money(d.totalResumen)); y += 6
  if (num(d.minimo) > 0) { fila('Pago mínimo del resumen', money(d.minimo), { size: 9, color: GRIS }); y += 6 }
  fila('Pagás ahora', '- ' + money(d.pagoInicial), { color: VERDE }); y += 6
  fila('Saldo a financiar', money(saldo), { style: 'bold' }); y += 7
  fila(`${cuotas.length} cuotas de`, money(d.valorCuota), { style: 'bold', color: NARANJA }); y += 6
  fila('Total que vas a pagar en cuotas', money(totalFin), { size: 9, color: GRIS }); y += 6
  fila('Total de intereses', money(interes), { style: 'bold', color: NARANJA }); y += 6
  if (saldo > 0) {
    texto(`El interés es el ${((interes / saldo) * 100).toFixed(1).replace('.', ',')}% del saldo financiado.`,
          M, { size: 8, color: GRIS })
    y += 6
  }
  y += 2

  // ─── De dónde sale la plata (si el pago se parte con un adelanto) ───
  if (num(d.delAdelanto) > 0) {
    espacio(30)
    linea(); y += 7
    texto('DE DÓNDE SALE EL PAGO', M, { size: 8, style: 'bold', color: GRIS })
    y += 7
    fila(`Del adelanto${d.mesAdelanto ? ` de ${mesLabelKey(d.mesAdelanto)}` : ''}`,
         money(d.delAdelanto), { color: VIOLETA, style: 'bold' })
    y += 6
    fila('Con plata del mes en curso', money(num(d.pagoInicial) - num(d.delAdelanto)))
    y += 6
    texto('Se guardan como dos movimientos, para que cada mes cargue lo suyo. El pago es uno solo.',
          M, { size: 8, color: GRIS })
    y += 8
  }

  // ─── Cronograma ───
  espacio(24)
  linea(); y += 7
  texto('CUÁNDO CAE CADA CUOTA', M, { size: 8, style: 'bold', color: GRIS })
  texto('IMPORTE', 210 - M, { size: 7, style: 'bold', color: GRIS, align: 'right' })
  y += 7
  cuotas.forEach(c => {
    espacio(7)
    const etq = `Cuota ${c.n} de ${cuotas.length}   ·   resumen de ${mesLabelKey(c.mes)}`
    texto(etq, M, { size: 9, color: c.pagada ? GRIS : NEGRO })
    texto(c.pagada ? 'va en este pago' : money(c.monto), 210 - M,
          { size: 9, style: c.pagada ? 'italic' : 'bold', color: c.pagada ? GRIS : NEGRO, align: 'right' })
    y += 5.5
  })
  y += 2
  espacio(10)
  fila('Queda por pagar', `${porDelante.length}× ${money(d.valorCuota)} = ${money(porDelante.length * num(d.valorCuota))}`,
       { size: 10, style: 'bold' })
  y += 8

  // ─── Cómo lo registra la app ───
  espacio(34)
  linea(); y += 7
  texto('CÓMO QUEDA REGISTRADO', M, { size: 8, style: 'bold', color: GRIS })
  y += 6
  const notas = [
    `1. El pago inicial de ${money(d.pagoInicial)} sale de ${d.cuenta || 'la cuenta elegida'} y baja la deuda de la tarjeta.`,
    `2. El capital que no pagaste (${money(saldo)}) se acredita en la tarjeta: deja de deberse hoy porque se refinancia.`,
    `3. El plan entra como un gasto en ${cuotas.length} cuotas de ${money(d.valorCuota)}. Solo el interés (${money(interes)}) es gasto nuevo: el capital son compras viejas, ya contadas cuando las hiciste.`,
  ]
  if (d.nombrePlan) {
    notas.push(`4. Se guarda con el nombre "${d.nombrePlan}", que es como lo va a traer el resumen del mes que viene, para que al importarlo se reconozca solo y no entre duplicado.`)
  }
  notas.forEach(n => {
    doc.splitTextToSize(n, ANCHO).forEach(l => {
      espacio(6)
      texto(l, M, { size: 8.5, color: GRIS })
      y += 4.5
    })
    y += 1.5
  })

  // ─── Pie ───
  const paginas = doc.internal.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...GRIS)
    doc.text(`${d.tarjeta || 'Pago FLEX'} · generado el ${fechaAR(hoyISO())}`, M, 290)
    if (paginas > 1) doc.text(`${i}/${paginas}`, 210 - M, 290, { align: 'right' })
  }

  const limpio = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '')
  return {
    blob: doc.output('blob'),
    nombre: `PagoFLEX-${limpio(d.tarjeta) || 'tarjeta'}-${d.mesResumen || ''}.pdf`,
  }
}

/**
 * Comparte el PDF (o lo descarga, si el dispositivo no sabe compartir archivos).
 * @returns 'compartido' | 'descargado'
 */
export async function compartirPagoFlexPDF(d = {}) {
  const { blob, nombre } = await pdfPagoFlex(d)
  return entregarArchivo(blob, nombre, { titulo: `Pago FLEX ${d.tarjeta || ''}`.trim() })
}
