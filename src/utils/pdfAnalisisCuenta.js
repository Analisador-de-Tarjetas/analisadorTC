// src/utils/pdfAnalisisCuenta.js
import { APP_NOMBRE_PLANO } from '../data/app' // v2.426.0
// v2.248.0: el análisis de una cuenta (o de todas las de una persona) como
// PDF, para mandarlo por WhatsApp.
//
// A diferencia del cierre del día (imagenResumenDia.js), que se DIBUJA en un
// canvas porque es puro número y color, este informe es mayormente TEXTO
// largo: párrafos de análisis, alertas, recomendaciones. Dibujarlo en canvas
// obligaría a resolver el salto de línea a mano y saldría una imagen pesada
// e imposible de buscar. Con jsPDF en modo texto el PDF pesa unos KB, el
// texto se puede seleccionar y copiar, y `splitTextToSize` + el salto de
// página se resuelven solos.

const A4 = { ancho: 210, alto: 297 }
const M = 16                     // margen
const ANCHO = A4.ancho - M * 2

const money = (v, moneda = 'ARS') => {
  const n = Number(v) || 0
  const simbolo = moneda === 'USD' ? 'US$' : '$'
  return `${simbolo} ${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Las fuentes estándar de PDF (Helvetica y compañía) solo tienen Latin-1: los
// acentos y la ñ andan bien, pero un emoji sale como caracteres basura. Como
// media app usa emojis en los nombres ("👤 Ana", "🏦 Brubank"), hay que
// sacarlos antes de escribir o el informe queda ilegible.
const limpio = (txt) => String(txt ?? '')
  .replace(/[^\x20-\xff]/g, '')   // fuera todo lo que no entre en Latin-1 (emojis, etc.)
  .replace(/\s{2,}/g, ' ')
  .trim()

/**
 * @param r  el resultado del análisis (analisisBase + la narrativa de la IA)
 */
export async function pdfAnalisisCuenta(r) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const mo = r.moneda || 'ARS'
  let y = M

  // Salto de página automático: antes de escribir algo, se chequea si entra
  const espacio = (alto) => {
    if (y + alto > A4.alto - M) { doc.addPage(); y = M }
  }
  const texto = (txt, { size = 10, estilo = 'normal', color = [31, 41, 55], salto = 5, x = M } = {}) => {
    doc.setFont('helvetica', estilo)
    doc.setFontSize(size)
    doc.setTextColor(...color)
    const lineas = doc.splitTextToSize(limpio(txt), ANCHO - (x - M))
    lineas.forEach(l => {
      espacio(salto)
      doc.text(l, x, y)
      y += salto
    })
  }
  const titulo2 = (txt) => {
    y += 3
    espacio(9)
    doc.setDrawColor(124, 58, 237)
    doc.setLineWidth(0.6)
    doc.line(M, y - 3.5, M + ANCHO, y - 3.5)
    texto(txt, { size: 11, estilo: 'bold', color: [124, 58, 237], salto: 6 })
    y += 1
  }
  // Una fila "etiqueta .......... monto", que es como se leen las tablas acá
  const fila = (etiqueta, monto, { destacado = false } = {}) => {
    espacio(5)
    doc.setFont('helvetica', destacado ? 'bold' : 'normal')
    doc.setFontSize(9)
    doc.setTextColor(destacado ? 17 : 55, destacado ? 24 : 65, destacado ? 39 : 81)
    const derecha = limpio(monto)
    const anchoDer = doc.getTextWidth(derecha)
    const maxIzq = ANCHO - anchoDer - 4
    const original = limpio(etiqueta)
    let izq = original
    while (doc.getTextWidth(izq) > maxIzq && izq.length > 1) izq = izq.slice(0, -1)
    if (izq !== original) izq = izq.slice(0, -1) + '...'
    doc.text(izq, M, y)
    doc.text(derecha, M + ANCHO, y, { align: 'right' })
    y += 5
  }
  const tabla = (titulo, filas, campo) => {
    if (!filas?.length) return
    titulo2(titulo)
    filas.forEach(f => {
      const nombre = f[campo] || f.nombre || f.categoria || f.medio || '—'
      fila(`${nombre}${f.cantidad > 1 ? `  (${f.cantidad})` : ''}`, money(f.total, mo))
    })
  }

  // ─── Encabezado ───
  doc.setFillColor(124, 58, 237)
  doc.rect(0, 0, A4.ancho, 26, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.setTextColor(255, 255, 255)
  doc.text(limpio(r.entidad) || 'Análisis de cuenta', M, 13)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(limpio(
    `${r.periodo || ''}${r.esPersona ? ` · ${r.cantidad_cuentas} cuentas` : ''} · ${r.cantidad_movimientos || 0} movimientos`),
    M, 20)
  y = 36

  // ─── Los tres números del flujo ───
  const tiles = [
    ['ENTRÓ', money(r.entro, mo), [4, 120, 87]],
    ['SALIÓ', money(r.salio, mo), [190, 18, 60]],
    ['NETO',  `${r.neto > 0 ? '+' : ''}${money(r.neto, mo)}`, r.neto >= 0 ? [31, 41, 55] : [180, 83, 9]],
  ]
  const anchoTile = (ANCHO - 8) / 3
  tiles.forEach(([lab, val, color], i) => {
    const x = M + i * (anchoTile + 4)
    doc.setFillColor(249, 250, 251)
    doc.roundedRect(x, y, anchoTile, 16, 2, 2, 'F')
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(107, 114, 128)
    doc.text(lab, x + anchoTile / 2, y + 6, { align: 'center' })
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...color)
    doc.text(val, x + anchoTile / 2, y + 12, { align: 'center' })
  })
  y += 24

  // ─── El matiz: lo que salió pero no se gastó ───
  if (r.internas?.salieron > 0 || r.pagos_de_resumen_de_tarjeta > 0) {
    titulo2('De lo que salió, gasto real: ' + money(r.salio_de_verdad, mo))
    if (r.internas?.salieron > 0) {
      texto(`- ${money(r.internas.salieron, mo)} se pasaron a otra cuenta propia (no es gasto)`, { size: 9, color: [75, 85, 99] })
    }
    if (r.pagos_de_resumen_de_tarjeta > 0) {
      texto(`- ${money(r.pagos_de_resumen_de_tarjeta, mo)} fueron a pagar el resumen de una tarjeta`, { size: 9, color: [75, 85, 99] })
    }
    if (r.rendimientos > 0) {
      texto(`- ${money(r.rendimientos, mo)} los generó la cuenta sola (rendimientos)`, { size: 9, color: [4, 120, 87] })
    }
  }

  if (r.periodoAnterior) {
    titulo2(`Contra los ${r.periodoAnterior.dias} días anteriores`)
    fila('Entró', money(r.periodoAnterior.entro, mo))
    fila('Salió', money(r.periodoAnterior.salio, mo))
    fila('Neto', `${r.periodoAnterior.neto > 0 ? '+' : ''}${money(r.periodoAnterior.neto, mo)}`, { destacado: true })
  }

  if (r.analisis_ejecutivo) {
    titulo2('Análisis ejecutivo')
    String(r.analisis_ejecutivo).split('\n').filter(Boolean).forEach(p => {
      texto(p, { size: 10, salto: 4.6 })
      y += 2
    })
  }

  if (r.alertas?.length) {
    titulo2('Alertas')
    r.alertas.forEach(a => texto(`• ${a}`, { size: 9.5, color: [146, 64, 14], salto: 4.6 }))
  }

  tabla('En qué se fue', r.gastos_por_categoria, 'categoria')
  tabla('De dónde entró', r.fuentes, 'nombre')
  tabla('A dónde se fue', r.destinos, 'nombre')
  tabla('Con qué se pagó', r.medios, 'medio')

  if (r.gastos_hormiga?.cantidad > 0) {
    titulo2('Gastos hormiga')
    texto(`${money(r.gastos_hormiga.total, mo)} en ${r.gastos_hormiga.cantidad} consumos chicos.`, { size: 9.5 })
    if (r.gastos_hormiga.descripcion) texto(r.gastos_hormiga.descripcion, { size: 9, color: [107, 114, 128], salto: 4.6 })
  }

  if (r.recomendaciones?.length) {
    titulo2('Recomendaciones')
    r.recomendaciones.forEach(x => texto(`• ${x}`, { size: 9.5, color: [6, 95, 70], salto: 4.6 }))
  }

  // ─── Pie en todas las páginas ───
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    doc.setDrawColor(229, 231, 235); doc.setLineWidth(0.3)
    doc.line(M, A4.alto - 12, M + ANCHO, A4.alto - 12)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(156, 163, 175)
    doc.text(`${APP_NOMBRE_PLANO} · análisis generado con IA, verificá los números importantes`, M, A4.alto - 8)
    doc.text(`${p} / ${paginas}`, M + ANCHO, A4.alto - 8, { align: 'right' })
  }

  // El nombre del archivo: sin acentos ni emojis, que WhatsApp los maltrata
  const slug = String(r.entidad || 'cuenta')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  return {
    blob: doc.output('blob'),
    nombre: `analisis-${slug || 'cuenta'}-${r.periodo_desde || ''}.pdf`,
  }
}
