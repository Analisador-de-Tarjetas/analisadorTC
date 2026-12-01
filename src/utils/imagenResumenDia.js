// src/utils/imagenResumenDia.js
import { APP_NOMBRE } from '../data/app' // v2.426.0
import { entregarArchivo } from './entregarArchivo' // v2.468.0
// v2.224.0: el cierre del día, como imagen y como PDF.
//
// Compartir el resumen en texto plano servía para avisar, pero se pierde todo
// lo que hace entendible el informe: los colores, las proporciones, la barra.
// Acá el mismo informe se dibuja en un canvas —no se captura la pantalla— y de
// ahí salen el PNG y el PDF.
//
// ¿Por qué dibujarlo y no fotografiar el modal? Porque una captura depende de
// la pantalla del teléfono: se corta lo que no entra, arrastra el scroll y
// cambia según el dispositivo. Dibujarlo da siempre la misma hoja, completa.

const num = (v) => Number(v) || 0
const money = (v) => '$ ' + num(v).toLocaleString('es-AR', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
})

// La paleta de la app, en hex (canvas no entiende Tailwind)
const COLORES_TORTA = ['#f43f5e', '#f59e0b', '#8b5cf6', '#0ea5e9',
                       '#10b981', '#f97316', '#ec4899', '#14b8a6']
const TINTA   = '#111827'
const GRIS    = '#6b7280'
const GRIS_CL = '#e5e7eb'
const VERDE   = '#047857'
const ROJO    = '#be123c'

const W = 900          // ancho lógico; se escala x2 para que no se vea pixelado
const M = 48           // margen
const ESCALA = 2

// v2.226.0: qué dice el informe según el balde de salidas que se exporta
const PIE_BALDE = {
  caja:    'Salió de tus cuentas',
  credito: 'Cae en el resumen de la tarjeta',
  todo:    'Caja + crédito',
}

/**
 * Dibuja el resumen y devuelve un canvas listo para exportar.
 * @param r        el resumen de `resumenDelDia`
 * @param etiqueta 'martes 4 de agosto'
 * @param foco     'salio' | 'entro' — qué desglose se muestra
 * @param sub      'caja' | 'credito' | 'todo' — qué balde de salidas (v2.226.0)
 */
function dibujarResumenDia(r, etiqueta, foco = 'salio', subtitulo = '', sub = 'caja') {
  const esEntrada = foco === 'entro'
  const balde = (r.salidas && r.salidas[sub]) || r.salidas?.caja || r
  const hayCredito = (r.salidas?.credito?.total || 0) > 0 && !r.cuentaId
  const items = esEntrada ? (r.fuentes || []) : (balde.categorias || [])
  const lugares = esEntrada ? [] : (balde.lugares || [])
  const medios = esEntrada ? [] : (balde.medios || [])
  // En el balde de crédito el apartado "no salió de la caja" sobra: todo el
  // informe ya es la tarjeta
  const mostrarTarjeta = !esEntrada && r.totalTarjeta > 0 && sub === 'caja'
  const mostrarInternas = !esEntrada && r.totalInternas > 0

  // Primero se mide el alto: cada bloque suma lo suyo
  let alto = 300                                   // encabezado + tiles
  if (!esEntrada && hayCredito) alto += 92         // la tabla caja / crédito / todo
  if (items.length) alto += 70 + items.length * 34
  if (medios.length) alto += 60 + Math.ceil(medios.length / 2) * 34
  if (lugares.length) alto += 60 + Math.min(lugares.length, 8) * 34
  if (mostrarTarjeta || mostrarInternas) {
    alto += 60 + (mostrarTarjeta ? 30 : 0) + (mostrarInternas ? 30 : 0)
  }
  alto += 90                                       // pie

  const canvas = document.createElement('canvas')
  canvas.width = W * ESCALA
  canvas.height = alto * ESCALA
  const ctx = canvas.getContext('2d')
  ctx.scale(ESCALA, ESCALA)
  ctx.textBaseline = 'alphabetic'

  const fuente = (size, peso = '400') =>
    `${peso} ${size}px -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
  const texto = (txt, x, y, { size = 15, peso = '400', color = TINTA, align = 'left' } = {}) => {
    ctx.font = fuente(size, peso)
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(String(txt), x, y)
    ctx.textAlign = 'left'
  }
  const redondeado = (x, y, w, h, radio, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radio)
    ctx.fill()
  }
  // Corta un texto que no entra y le pone puntos suspensivos
  const recortar = (txt, size, peso, maxAncho) => {
    ctx.font = fuente(size, peso)
    let t = String(txt)
    if (ctx.measureText(t).width <= maxAncho) return t
    while (t.length > 1 && ctx.measureText(t + '…').width > maxAncho) t = t.slice(0, -1)
    return t + '…'
  }

  // Fondo
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, alto)

  // ─── Encabezado oscuro ───
  const g = ctx.createLinearGradient(0, 0, W, 200)
  g.addColorStop(0, '#334155')
  g.addColorStop(1, '#0f172a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, 200)

  texto(subtitulo ? subtitulo.toUpperCase() : 'CIERRE DEL DÍA', M, 58,
        { size: 14, peso: '600', color: '#94a3b8' })
  texto(etiqueta.charAt(0).toUpperCase() + etiqueta.slice(1), M, 92, { size: 26, peso: '700', color: '#ffffff' })
  const principal = esEntrada ? money(r.entra) : '−' + money(balde.total)
  texto(principal, M, 148, { size: 44, peso: '700', color: '#ffffff' })
  const cant = esEntrada ? r.cantidad : balde.cantidad
  texto(`${cant} ${cant === 1 ? 'movimiento' : 'movimientos'}`
        + (esEntrada ? (r.sale > 0 ? ` · salió ${money(r.sale)}` : '')
                     : (hayCredito ? ` · ${PIE_BALDE[sub].toLowerCase()}` : '')
                       + (r.entra > 0 ? ` · entró ${money(r.entra)}` : '')),
        M, 176, { size: 15, color: '#cbd5e1' })

  let y = 240

  // ─── Los tres números ───
  const anchoTile = (W - M * 2 - 24) / 3
  const tiles = [
    { label: 'ENTRÓ', valor: money(r.entra), color: VERDE, fondo: '#ecfdf5' },
    { label: 'SALIÓ', valor: money(r.sale),  color: ROJO,  fondo: '#fff1f2' },
    { label: 'NETO',  valor: (r.neto > 0 ? '+' : '') + money(r.neto),
      color: r.neto >= 0 ? TINTA : '#b45309', fondo: '#f9fafb' },
  ]
  tiles.forEach((t, i) => {
    const x = M + i * (anchoTile + 12)
    redondeado(x, y - 34, anchoTile, 74, 14, t.fondo)
    texto(t.label, x + anchoTile / 2, y - 10, { size: 12, peso: '600', color: GRIS, align: 'center' })
    texto(t.valor, x + anchoTile / 2, y + 20, { size: 19, peso: '700', color: t.color, align: 'center' })
  })
  y += 76

  // ─── v2.226.0: caja vs crédito ───
  if (!esEntrada && hayCredito) {
    const celdas = [
      { id: 'caja',    label: 'DE LA CAJA', d: r.salidas.caja,    color: ROJO,      fondo: '#fff1f2' },
      { id: 'credito', label: 'CRÉDITO',    d: r.salidas.credito, color: '#6d28d9', fondo: '#f5f3ff' },
      { id: 'todo',    label: 'TODO',       d: r.salidas.todo,    color: TINTA,     fondo: '#f9fafb' },
    ]
    celdas.forEach((cel, i) => {
      const x = M + i * (anchoTile + 12)
      const activo = cel.id === sub
      redondeado(x, y - 12, anchoTile, 70, 12, activo ? cel.fondo : '#ffffff')
      if (!activo) {
        ctx.strokeStyle = GRIS_CL
        ctx.lineWidth = 1
        ctx.beginPath(); ctx.roundRect(x, y - 12, anchoTile, 70, 12); ctx.stroke()
      }
      texto((activo ? '✓ ' : '') + cel.label, x + anchoTile / 2, y + 8,
            { size: 11, peso: '600', color: activo ? cel.color : GRIS, align: 'center' })
      texto(money(cel.d.total), x + anchoTile / 2, y + 30,
            { size: 15, peso: '700', color: activo ? cel.color : GRIS, align: 'center' })
      texto(`${cel.d.cantidad} ${cel.d.cantidad === 1 ? 'mov' : 'movs'}`,
            x + anchoTile / 2, y + 48, { size: 11, color: GRIS, align: 'center' })
    })
    y += 92
  }

  // ─── El desglose ───
  if (items.length) {
    texto(esEntrada ? 'DE DÓNDE VINO' : 'EN QUÉ SE FUE', M, y, { size: 13, peso: '700', color: GRIS })
    y += 22
    // La barra proporcional
    let x = M
    const anchoBarra = W - M * 2
    items.forEach((c, i) => {
      const w = (num(c.pct) / 100) * anchoBarra
      ctx.fillStyle = COLORES_TORTA[i % COLORES_TORTA.length]
      ctx.beginPath()
      ctx.roundRect(x, y, Math.max(w, 2), 14, 4)
      ctx.fill()
      x += w
    })
    y += 44
    items.forEach((c, i) => {
      ctx.fillStyle = COLORES_TORTA[i % COLORES_TORTA.length]
      ctx.beginPath(); ctx.arc(M + 7, y - 5, 7, 0, Math.PI * 2); ctx.fill()
      texto(recortar(c.label, 16, '400', W / 2), M + 26, y, { size: 16 })
      texto(money(c.total), W - M - 78, y, { size: 16, peso: '700', align: 'right' })
      texto(`${c.pct}%`, W - M, y, { size: 15, color: GRIS, align: 'right' })
      y += 34
    })
    y += 14
  }

  // ─── Con qué se pagó ───
  if (medios.length) {
    texto('CON QUÉ PAGASTE', M, y, { size: 13, peso: '700', color: GRIS })
    y += 26
    medios.forEach((m, i) => {
      const col = i % 2
      const x = M + col * ((W - M * 2) / 2)
      if (col === 0 && i > 0) y += 34
      redondeado(x, y - 18, (W - M * 2) / 2 - 12, 28, 8, '#f3f4f6')
      texto(recortar(`${m.label}: ${money(m.total)} (${m.cantidad})`, 14, '500', (W - M * 2) / 2 - 32),
            x + 12, y, { size: 14, peso: '500' })
    })
    y += 60
  }

  // ─── Dónde ───
  if (lugares.length) {
    texto('DÓNDE', M, y, { size: 13, peso: '700', color: GRIS })
    y += 26
    lugares.slice(0, 8).forEach(l => {
      redondeado(M, y - 20, W - M * 2, 30, 8, '#f9fafb')
      texto(recortar(l.nombre, 15, '400', W / 2), M + 14, y, { size: 15 })
      texto(money(l.total), W - M - 14, y, { size: 15, peso: '600', align: 'right' })
      y += 34
    })
    y += 12
  }

  // ─── Lo que no salió de la caja ───
  if (mostrarTarjeta || mostrarInternas) {
    texto('NO SALIÓ DE LA CAJA HOY', M, y, { size: 13, peso: '700', color: GRIS })
    y += 26
    if (mostrarTarjeta) {
      texto(`${money(r.totalTarjeta)} con tarjeta de crédito — se paga con el resumen`,
            M, y, { size: 14, color: '#374151' })
      y += 30
    }
    if (mostrarInternas) {
      texto(`${money(r.totalInternas)} movidos entre tus cuentas — no es gasto`,
            M, y, { size: 14, color: '#374151' })
      y += 30
    }
    y += 10
  }

  // ─── Pie ───
  ctx.strokeStyle = GRIS_CL
  ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke()
  texto(APP_NOMBRE, M, y + 30, { size: 14, peso: '600', color: GRIS })
  texto(r.fecha, W - M, y + 30, { size: 14, color: GRIS, align: 'right' })

  return canvas
}

const aBlob = (canvas, tipo = 'image/png') =>
  new Promise(res => canvas.toBlob(res, tipo, 0.95))

/** El resumen como PNG. */
export async function imagenResumenDia(r, etiqueta, foco, subtitulo, sub) {
  const canvas = dibujarResumenDia(r, etiqueta, foco, subtitulo, sub)
  const blob = await aBlob(canvas)
  return { blob, nombre: `dia-${r.fecha}.png` }
}

/** El mismo dibujo, dentro de una hoja A4. */
export async function pdfResumenDia(r, etiqueta, foco, subtitulo, sub) {
  const { jsPDF } = await import('jspdf')
  const canvas = dibujarResumenDia(r, etiqueta, foco, subtitulo, sub)
  const img = canvas.toDataURL('image/jpeg', 0.92)

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const ANCHO_HOJA = 210, ALTO_HOJA = 297, MARGEN = 12
  const anchoUtil = ANCHO_HOJA - MARGEN * 2
  const alto = (canvas.height / canvas.width) * anchoUtil
  // Si el informe es largo, se achica para que entre en una sola hoja
  const escala = alto > ALTO_HOJA - MARGEN * 2 ? (ALTO_HOJA - MARGEN * 2) / alto : 1
  const w = anchoUtil * escala
  const h = alto * escala
  doc.addImage(img, 'JPEG', (ANCHO_HOJA - w) / 2, MARGEN, w, h)

  return { blob: doc.output('blob'), nombre: `dia-${r.fecha}.pdf` }
}

/**
 * Compartir un archivo. Si el teléfono no sabe compartir archivos (o es una
 * PC), lo descarga: en los dos casos el usuario termina con el archivo.
 */
export async function compartirArchivo(blob, nombre, titulo) {
  return entregarArchivo(blob, nombre, { titulo })
}
