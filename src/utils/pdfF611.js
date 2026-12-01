// src/utils/pdfF611.js
//
// v2.984.0: 🧾 el anexo de recaudaciones (F.611/A Web de Rentas de Tucumán)
// sobre EL FORMULARIO MISMO: el PDF que baja Rentas es una imagen del
// formulario en blanco + el logo + los datos escritos encima en Helvetica 8,5.
// Acá van las dos imágenes tal cual (`public/f611/`) y los datos en las MISMAS
// coordenadas que usa Rentas (sacadas de su PDF, en puntos, A4).
//
// ⚠️ No calcula: todo sale de `reporteRetenciones` (utils/retencionesIIBB.js),
// el mismo reporte de la pantalla, el CSV y el informe.
// ⚠️ Abajo de todo, fuera del formulario, una línea chica dice que lo armó la
// app: no es la presentación (esa la hace el servicio web de Rentas).
//
// jsPDF entra por import dinámico; las imágenes se bajan recién al exportar
// (no se precachean: sin señal avisa).
import { entregarArchivo } from './entregarArchivo'
import { formatoCuit } from './retencionesIIBB'

export const RENGLONES_POR_HOJA = 28   // los renglones del formulario

// "20075" → "20.075,00" (como el formulario: sin "$").
export function importeF611(n) {
  const v = Math.round((Number(n) || 0) * 100)
  const neg = v < 0
  const abs = Math.abs(v)
  const ent = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${neg ? '-' : ''}${ent},${String(abs % 100).padStart(2, '0')}`
}

const fechaF611 = (iso) => {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : ''
}

// Las hojas del formulario: 27 renglones por hoja; cada hoja lleva su
// transporte (lo acumulado hasta ahí) y la siguiente arranca con lo que viene.
export function hojasF611(rep, { porHoja = RENGLONES_POR_HOJA } = {}) {
  const filas = rep?.filas || []
  const hojas = []
  let acumulado = 0
  for (let i = 0; i === 0 || i < filas.length; i += porHoja) {
    const renglones = filas.slice(i, i + porHoja).map(f => ({
      fecha: fechaF611(f.fecha),
      banco: f.agente || '',
      cuit: f.cuitAgente ? formatoCuit(f.cuitAgente) : '',
      cbu: f.cbu || '',
      importe: importeF611(f.importe),
      confirmada: !!f.confirmada,
    }))
    const deEsta = filas.slice(i, i + porHoja).reduce((s, f) => s + Math.round((Number(f.importe) || 0) * 100), 0) / 100
    const anterior = acumulado
    acumulado = Math.round((acumulado + deEsta) * 100) / 100
    hojas.push({ renglones, anterior, transporte: acumulado })
    if (!filas.length) break
  }
  const total = acumulado
  return hojas.map((h, i) => ({ ...h, numero: i + 1, de: hojas.length, ultima: i === hojas.length - 1, total }))
}

// Los datos de la cabecera, como los pide el formulario.
export function cabeceraF611({ mes = '', fiscal = {}, presentacion = {} } = {}) {
  const [anio, m] = String(mes).split('-')
  return {
    denominacion: fiscal.denominacion || '',
    cuit: fiscal.cuit ? formatoCuit(fiscal.cuit) : '',
    anticipo: m ? String(Number(m)) : '',
    anio: anio || '',
    secuencia: presentacion.secuencia || 'Original',
    fecha: fechaF611(presentacion.fecha),
    obligacion: presentacion.obligacion || '',
  }
}

// La geometría del formulario de Rentas, en puntos (A4 = 595,28 × 841,89).
// `y` es la línea de base contada desde ARRIBA (en el PDF de Rentas va desde
// abajo: y = 841,89 − y_rentas).
const ALTO = 841.89
const G = {
  fondo: { x: 0, y: ALTO - 834.565, w: 590, h: 834.565 },
  logo: { x: 17, y: ALTO - 760 - 23.65, w: 110, h: 23.65 },
  denominacion: { x: 138, y: ALTO - 778, size: 8 },
  cuit: { x: 178.177, y: ALTO - 743 },
  hoja: { x: 490, y: ALTO - 743 },
  anticipo: { x: 157, y: ALTO - 696.5, align: 'center' },
  anio: { x: 212, y: ALTO - 696.5, align: 'center' },
  secuencia: { x: 286.5, y: ALTO - 703, align: 'center', max: 95 },
  fecha: { x: 390, y: ALTO - 703, align: 'center', max: 108 },
  obligacion: { x: 511.5, y: ALTO - 703, align: 'center', max: 125 },
  // Renglones: el primero con base en 209,39; uno cada 18,5618 (28 en la hoja).
  renglon: { y0: ALTO - 632.5, paso: (716.42 - 196.69) / 28 },
  columnas: [
    { id: 'fecha', x: 39.1, align: 'center', max: 46 },
    { id: 'banco', x: 67, align: 'left', max: 226 },
    { id: 'cuit', x: 332.6, align: 'center', max: 68 },
    { id: 'cbu', x: 432.7, align: 'center', max: 126 },
    { id: 'importe', x: 572, align: 'right', max: 72 },
  ],
  pie: { x: 572, ys: [ALTO - 112, ALTO - 94, ALTO - 76] },
  nota: { x: 297.6, y: 836 },
}

export const RUTAS_F611 = { fondo: '/f611/formulario.jpg', logo: '/f611/logo.jpg' }

async function bajar(url) {
  const r = await fetch(url)
  const tipo = r.headers?.get?.('content-type') || ''
  if (!r.ok || (tipo && !/image/i.test(tipo))) {
    throw new Error('No pude bajar el formulario de Rentas (¿sin señal?). Probá de nuevo con conexión.')
  }
  return new Uint8Array(await r.arrayBuffer())
}

/** Las dos imágenes del formulario (se bajan solo al exportar). */
export async function imagenesF611() {
  const [fondo, logo] = await Promise.all([bajar(RUTAS_F611.fondo), bajar(RUTAS_F611.logo)])
  return { fondo, logo }
}

/** @returns {Promise<{ blob: Blob, nombre: string, doc: any }>} */
export async function pdfF611({ rep, mes = '', fiscal = {}, presentacion = {}, hoy = '' } = {}, { imagenes } = {}) {
  const [{ jsPDF }, img] = await Promise.all([import('jspdf'), imagenes || imagenesF611()])
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const cab = cabeceraF611({ mes, fiscal, presentacion })
  const hojas = hojasF611(rep)

  const txt = (t, { x, y, size = 8.5, align = 'left', max, color = [0, 0, 0] }) => {
    if (t === '' || t == null) return
    doc.setFont('helvetica', 'normal')
    let s = size
    doc.setFontSize(s)
    // Si no entra en la celda se achica (nunca se corta un CUIT o un CBU).
    if (max) while (s > 5 && doc.getTextWidth(String(t)) > max) { s -= 0.25; doc.setFontSize(s) }
    doc.setTextColor(...color)
    doc.text(String(t), x, y, { align })
  }

  hojas.forEach((h, idx) => {
    if (idx) doc.addPage()
    doc.addImage(img.fondo, 'JPEG', G.fondo.x, G.fondo.y, G.fondo.w, G.fondo.h, 'f611-fondo')
    doc.addImage(img.logo, 'JPEG', G.logo.x, G.logo.y, G.logo.w, G.logo.h, 'f611-logo')

    txt(cab.denominacion, { ...G.denominacion, max: 430 })
    txt(cab.cuit, G.cuit)
    txt(`${h.numero} de ${h.de}`, G.hoja)
    txt(cab.anticipo, G.anticipo)
    txt(cab.anio, G.anio)
    txt(cab.secuencia, G.secuencia)
    txt(cab.fecha, G.fecha)
    txt(cab.obligacion, G.obligacion)

    h.renglones.forEach((f, r) => {
      const y = G.renglon.y0 + r * G.renglon.paso
      G.columnas.forEach(c => txt(f[c.id], { x: c.x, y, align: c.align, max: c.max }))
    })

    // Pie: en la última hoja los tres; en las otras, solo lo que se transporta.
    const pie = h.ultima ? [h.transporte, 0, h.total] : [h.transporte, null, null]
    pie.forEach((v, i) => { if (v != null) txt(importeF611(v), { x: G.pie.x, y: G.pie.ys[i], align: 'right' }) })

    const sinConfirmar = rep?.sinConfirmar || 0
    txt(`Armado con la app${hoy ? ` el ${fechaF611(hoy)}` : ''} para cargar en el servicio web de Rentas; no reemplaza la presentación.`
      + (sinConfirmar ? ` ${sinConfirmar} retención/es sin confirmar con el banco.` : ''),
      { ...G.nota, size: 6, align: 'center', color: [120, 120, 120], max: 560 })
  })

  const blob = doc.output('blob')
  return { blob, nombre: `F611A-retenciones-${mes || 'mes'}.pdf`, doc }
}

export async function exportarF611(datos) {
  const { blob, nombre } = await pdfF611(datos)
  return entregarArchivo(blob, nombre, { titulo: `F.611/A ${datos?.mes || ''}`.trim() })
}
