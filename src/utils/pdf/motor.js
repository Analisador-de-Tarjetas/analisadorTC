// src/utils/pdf/motor.js
//
// v2.498.0: EL MOTOR. Toma una definición (`definicion.js`) y la dibuja.
//
// Sabe de márgenes, saltos de página, encabezados repetidos y pie con
// numeración. NO sabe de tarjetas, ni de categorías, ni de plata: recibe textos
// ya formateados. Esa frontera es la que hace que agregar una pantalla nueva
// sea escribir una definición y nada más.
//
// jsPDF entra por import dinámico: son ~100 KB que se bajan cuando tocás
// exportar, no en cada arranque de la app.
//
// Tres reglas de armado que están puestas a propósito y conviene no aflojar:
//
//   1. NINGUNA FILA SE PARTE. Antes de escribir cualquier renglón se pregunta
//      si entra entero; si no, se pasa de página. Una fila cortada al medio es
//      un dato que hay que reconstruir dando vuelta la hoja.
//   2. EL ENCABEZADO DE UNA TABLA SE REPITE en cada página. Una página suelta
//      con números sin columnas no se puede leer.
//   3. DE LA PÁGINA 2 EN ADELANTE va una banda fina con módulo · sección ·
//      período. Una hoja arrancada de un informe tiene que seguir diciendo de
//      qué habla.
import { APP_NOMBRE_PLANO } from '../../data/app'
import { entregarArchivo } from '../entregarArchivo'
import { TONOS, nombreArchivo, problemasDe } from './definicion'

export const FORMATOS = {
  a4:      { W: 210, H: 297, M: 15, k: 1,    label: 'A4',      sufijo: ''         },
  celular: { W: 110, H: 200, M: 8,  k: 0.85, label: 'Celular', sufijo: '-celular' },
}

const BLANCO = [255, 255, 255]
const LINEA  = [229, 231, 235]
const FONDO  = [245, 243, 255]
const CEBRA  = [249, 250, 251]

/**
 * Las fuentes estándar de jsPDF no tienen emojis: salen como cuadraditos o
 * como basura. El texto se limpia acá y no en cada definición, así ninguna se
 * olvida. Los acentos SÍ se conservan: WinAnsi los soporta y un informe en
 * castellano sin acentos se ve amateur.
 */
// v2.515.0: LA FUENTE DEL PDF SOLO SABE LATIN-1.
//
// Medido con jsPDF de verdad, escribiendo y leyendo el stream del PDF:
//
//   'ingresos − gastos'  →  ( i n g r e s o s  "   g a s t o s)
//   'a — b … c'          →  (a  b  c)
//
// El signo menos matemático (U+2212) no rompe su carácter: rompe LA FRASE
// ENTERA, que sale en dos bytes y se lee como letras separadas. Y la raya y los
// puntos suspensivos tipográficos se BORRAN sin avisar, así que "Luz — agosto"
// se imprime "Luz  agosto".
//
// Los dos son caracteres que uno escribe sin pensar —el teclado y el corrector
// los ponen solos— y el daño no se ve hasta abrir el PDF. Por eso se traducen
// acá, en el único lugar por donde pasa todo el texto que se imprime, y hay una
// prueba que recorre las definiciones buscando cualquier carácter que la fuente
// no tenga.
const TRADUCCIONES = [
  [/[\u2212\u2013\u2014\u2015]/g, '-'],   // menos, guiones y rayas tipográficas
  [/\u2026/g, '...'],                      // puntos suspensivos
  [/[\u2018\u2019\u201B]/g, "'"],          // comillas simples curvas
  [/[\u201C\u201D\u201E]/g, '"'],          // comillas dobles curvas
  [/\u2022/g, '\u00B7'],                    // viñeta → punto medio (sí está en Latin-1)
  [/\u2264/g, '<='], [/\u2265/g, '>='],
  [/\u2260/g, '!='], [/\u2248/g, '~'],
  [/\u20A9|\u20AA|\u20AC/g, 'EUR'],        // símbolos de moneda fuera de Latin-1
]

export const sinEmoji = (s) => {
  let t = String(s == null ? '' : s)
    // Las flechas se TRADUCEN, no se borran. Borrarlas dejaba "Marzo 2026
    // Septiembre 2026", que parece un error de tipeo: se pierde justo la palabra
    // que decía que era un rango.
    .replace(/[\u{2190}-\u{21FF}\u{2794}-\u{27BF}]/gu, '-')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{2793}\u{FE0F}]/gu, '')
  TRADUCCIONES.forEach(([re, por]) => { t = t.replace(re, por) })
  // La red de abajo: lo que quede fuera de Latin-1 se descompone (una vocal con
  // un acento raro pierde el acento y se salva la letra) y, si sigue afuera, se
  // cae. Un carácter perdido es malo; una frase entera ilegible es peor, y eso
  // es lo que pasa si llega uno solo al PDF.
  if (/[^\u0000-\u00FF]/.test(t)) {
    t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\u0000-\u00FF]/g, '')
  }
  return t.replace(/\s+/g, ' ').trim()
}

const rgb = (tono) => TONOS[tono] || TONOS.neutro

/** El hex de un color de la app (los de gráficos) al RGB que quiere jsPDF. */
export function aRGB(hex, porDefecto = TONOS.marca) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return porDefecto
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * La hoja: el cursor, el papel y las primitivas de dibujo.
 *
 * Se exporta para poder probarla con un doble de jsPDF, sin navegador.
 */
function crearHoja(doc, F, def) {
  const { W, H, M, k } = F
  const ANCHO = W - M * 2
  const DER = W - M
  const v = (n) => n * k                    // escala vertical y de tamaños
  const TOPE_SEGUIDA = M + v(12)            // deja lugar a la banda de contexto
  const PIE = v(14)                         // lo que se reserva abajo

  const hoja = {
    doc, F, W, H, M, ANCHO, DER, v, y: 0,
    paginaUno: true,
    topeSeguida: TOPE_SEGUIDA,

    pluma({ size = 10, style = 'normal', tono = 'neutro', color = null } = {}) {
      doc.setFont('helvetica', style)
      doc.setFontSize(v(size))
      doc.setTextColor(...(color || rgb(tono)))
      return hoja
    },

    /** Recorta con "…" lo que no entra. Devuelve el texto que sí entra. */
    recortar(texto, maxMm) {
      let t = sinEmoji(texto)
      if (!(maxMm > 0) || doc.getTextWidth(t) <= maxMm) return t
      while (t.length > 1 && doc.getTextWidth(t + '...') > maxMm) t = t.slice(0, -1)
      return t.trimEnd() + '...'
    },

    ancho(texto, opts = {}) { hoja.pluma(opts); return doc.getTextWidth(sinEmoji(texto)) },

    texto(t, x, opts = {}) {
      hoja.pluma(opts)
      doc.text(opts.max ? hoja.recortar(t, opts.max) : sinEmoji(t), x, hoja.y,
               { align: opts.align || 'left' })
      return hoja
    },

    /** Texto que se parte en varias líneas. Devuelve cuánto ocupó. */
    parrafo(t, opts = {}) {
      const { size = 9, max = ANCHO } = opts
      hoja.pluma(opts)
      const lineas = doc.splitTextToSize(sinEmoji(t), max)
      lineas.forEach(l => {
        hoja.espacio(v(size * 0.5))
        doc.text(l, opts.x ?? M, hoja.y)
        hoja.y += v(size * 0.45)
      })
      return hoja
    },

    /** Etiqueta a la izquierda, valor a la derecha, sin pisarse nunca. */
    fila(etq, val, opts = {}) {
      const { size = 10, style = 'normal', tono = 'neutro', tonoVal = tono, x = M } = opts
      const anchoVal = hoja.ancho(val, { size, style })
      hoja.texto(etq, x, { size, style, tono, max: DER - x - anchoVal - v(4) })
      hoja.texto(val, DER, { size, style, tono: tonoVal, align: 'right' })
      return hoja
    },

    linea(tono = LINEA) {
      doc.setDrawColor(...tono)
      doc.line(M, hoja.y, DER, hoja.y)
      return hoja
    },

    /** ¿Entra un bloque de `alto`? Si no, página nueva. */
    espacio(alto = 8) {
      if (hoja.y + alto > H - PIE) hoja.nuevaPagina()
      return hoja
    },

    nuevaPagina() {
      doc.addPage()
      hoja.paginaUno = false
      hoja.y = TOPE_SEGUIDA
      return hoja
    },
  }
  return hoja
}

// ── Los bloques ────────────────────────────────────────────────────────────

function dibujarKpis(h, b) {
  const { v, M, ANCHO } = h
  const items = b.items
  if (!items.length) return
  // De a dos por renglón: tres en A4 entran, pero en formato celular un importe
  // grande se corta, y un importe cortado no sirve para nada.
  const cols = 2
  const anchoCol = ANCHO / cols
  const altoFila = v(15)

  if (b.titulo) { h.espacio(v(10)); h.texto(b.titulo, M, { size: 8, style: 'bold', tono: 'suave' }); h.y += v(5) }

  for (let i = 0; i < items.length; i += cols) {
    const grupo = items.slice(i, i + cols)
    h.espacio(altoFila + v(2))
    h.doc.setFillColor(...FONDO)
    h.doc.roundedRect(M, h.y - v(4), ANCHO, altoFila, 1.5, 1.5, 'F')
    const yBase = h.y
    grupo.forEach((it, j) => {
      const x = M + anchoCol * j + v(3)
      const max = anchoCol - v(6)
      h.y = yBase
      h.texto(it.label, x, { size: 7.5, tono: 'suave', max })
      h.y = yBase + v(6)
      h.texto(it.valor, x, { size: 12.5, style: 'bold', tono: it.tono, max })
      if (it.detalle) {
        h.y = yBase + v(10)
        h.texto(it.detalle, x, { size: 7.5, tono: 'suave', max })
      }
    })
    h.y = yBase + altoFila
  }
  h.y += v(4)
}

function dibujarSeccion(h, b) {
  const { v, M } = h
  h.espacio(v(16))
  h.y += v(4)
  h.texto(String(b.titulo).toUpperCase(), M, { size: 8, style: 'bold', tono: 'suave' })
  h.y += v(2)
  h.linea()
  h.y += v(6)
  if (b.nota) { h.texto(b.nota, M, { size: 8, tono: 'suave', max: h.ANCHO }); h.y += v(5) }
}

function dibujarBarras(h, b) {
  const { v, M, ANCHO, DER } = h
  if (b.titulo) { h.espacio(v(10)); h.texto(b.titulo, M, { size: 9, style: 'bold' }); h.y += v(5) }
  b.filas.forEach(f => {
    h.espacio(v(11))
    // El número SIEMPRE escrito: la barra es una ayuda para comparar de un
    // vistazo, no el dato. Impreso en blanco y negro tiene que decir lo mismo.
    //
    // El porcentaje va en su PROPIA columna a la derecha, no pegado al importe
    // con espacios: el PDF no respeta el espaciado de un `padStart` y salía
    // "$ 7.894.767,54 41%", que se lee como un solo número roto.
    const pct = f.pct ? `${Math.round(f.pct)}%` : ''
    const COL_PCT = v(11)
    const anchoVal = h.ancho(f.valor, { size: 9, style: 'bold' })
    const etq = f.cantidad ? `${f.label}  (${f.cantidad})` : f.label
    h.texto(etq, M, { size: 9, max: ANCHO - anchoVal - COL_PCT - v(4) })
    h.texto(f.valor, DER - COL_PCT, { size: 9, style: 'bold', align: 'right' })
    if (pct) h.texto(pct, DER, { size: 9, tono: 'suave', align: 'right' })
    h.y += v(3)
    const color = f.color ? aRGB(f.color) : rgb(f.tono)
    h.doc.setFillColor(...LINEA)
    h.doc.roundedRect(M, h.y - v(1.6), ANCHO, v(1.8), 0.8, 0.8, 'F')
    h.doc.setFillColor(...color)
    h.doc.roundedRect(M, h.y - v(1.6), Math.max(0.6, (ANCHO * f.pct) / 100), v(1.8), 0.8, 0.8, 'F')
    h.y += v(6)
  })
  h.y += v(2)
}

function dibujarTabla(h, b) {
  const { v, M, ANCHO, DER } = h
  if (!b.columnas.length) return
  const pesoTotal = b.columnas.reduce((s, c) => s + c.peso, 0) || 1
  const anchos = b.columnas.map(c => (ANCHO * c.peso) / pesoTotal)
  const xDe = (i) => M + anchos.slice(0, i).reduce((s, a) => s + a, 0)
  const CUERPO = b.compacta ? 7 : 8
  const ALTO = v(b.compacta ? 5 : 5.6)

  if (b.titulo) { h.espacio(v(10)); h.texto(b.titulo, M, { size: 9, style: 'bold' }); h.y += v(5) }

  // Se guarda para poder repetirlo después de cada salto de página.
  const encabezado = () => {
    h.doc.setFillColor(...FONDO)
    h.doc.rect(M, h.y - v(3.4), ANCHO, v(5), 'F')
    b.columnas.forEach((c, i) => {
      const x = c.align === 'right' ? xDe(i) + anchos[i] - v(1.5) : xDe(i) + v(1.5)
      h.texto(c.label, x, { size: 7.5, style: 'bold', tono: 'suave',
                            align: c.align, max: anchos[i] - v(3) })
    })
    h.y += v(5)
  }

  h.espacio(ALTO * 3)      // un encabezado solo al pie de una hoja no sirve
  encabezado()

  b.filas.forEach((f, n) => {
    const antes = h.doc.getNumberOfPages()
    h.espacio(ALTO + v(1))
    if (h.doc.getNumberOfPages() > antes) encabezado()   // regla 2
    if (n % 2 === 1) {
      h.doc.setFillColor(...CEBRA)
      h.doc.rect(M, h.y - v(3.4), ANCHO, ALTO, 'F')
    }
    f.celdas.forEach((celda, i) => {
      const col = b.columnas[i]
      if (!col) return
      const x = col.align === 'right' ? xDe(i) + anchos[i] - v(1.5) : xDe(i) + v(1.5)
      h.texto(celda, x, {
        size: CUERPO, align: col.align, max: anchos[i] - v(3),
        tono: f.tono || col.tono, style: f.tono ? 'bold' : 'normal',
      })
    })
    h.y += ALTO
  })

  if (b.totales) {
    h.espacio(ALTO + v(3))
    h.y += v(1)
    h.linea()
    h.y += v(4)
    b.totales.celdas.forEach((celda, i) => {
      const col = b.columnas[i]
      if (!col) return
      const x = col.align === 'right' ? xDe(i) + anchos[i] - v(1.5) : xDe(i) + v(1.5)
      h.texto(celda, x, { size: 8.5, style: 'bold', align: col.align, max: anchos[i] - v(3) })
    })
    h.y += ALTO
  }

  if (b.nota) { h.y += v(1); h.texto(b.nota, M, { size: 7.5, tono: 'suave', max: ANCHO }); h.y += v(4) }
  h.y += v(3)
}

function dibujarFilas(h, b) {
  const { v, M } = h
  if (b.titulo) { h.espacio(v(10)); h.texto(b.titulo, M, { size: 9, style: 'bold' }); h.y += v(5) }
  b.items.forEach(i => {
    h.espacio(v(7))
    h.fila(i.label, i.valor, { size: 9, tonoVal: i.tono, x: M + (i.sangria ? v(4) : 0) })
    h.y += v(5.5)
  })
  h.y += v(2)
}

function dibujarNota(h, b) {
  const { v, M } = h
  h.espacio(v(10))
  h.parrafo(b.texto, { size: 8, tono: b.tono, max: h.ANCHO, x: M })
  h.y += v(4)
}

// v2.975.0: el número grande, a lo ancho: lo primero que se lee.
function dibujarDestacado(h, b) {
  const { v, M, ANCHO } = h
  const alto = b.detalle ? v(24) : v(19)
  h.espacio(alto + v(3))
  h.doc.setFillColor(...FONDO)
  h.doc.roundedRect(M, h.y - v(4), ANCHO, alto, 2, 2, 'F')
  const y0 = h.y
  h.texto(b.label, M + v(4), { size: 8.5, tono: 'suave', max: ANCHO - v(8) })
  h.y = y0 + v(10)
  h.texto(b.valor, M + v(4), { size: 22, style: 'bold', tono: b.tono, max: ANCHO - v(8) })
  if (b.detalle) {
    h.y = y0 + v(16)
    h.texto(b.detalle, M + v(4), { size: 8.5, tono: 'suave', max: ANCHO - v(8) })
  }
  h.y = y0 + alto + v(3)
}

// v2.975.0: la lista de la cuenta como en pantalla. Ningún renglón se parte
// (regla 1) y una banda nunca queda sola al pie: entra con su primer renglón.
function dibujarDias(h, b) {
  const { v, M, ANCHO, DER } = h
  const BANDA = v(7)
  // v2.979.0: el importe es lo que se busca con la vista: más grande, y el
  // renglón más apretado (sobre todo en la hoja de celular, que es angosta)
  const angosta = h.W < 150
  const T_MONTO = angosta ? 13 : 12
  const T_NOMBRE = angosta ? 10.5 : 10
  const altoRenglon = (r) => v(r.concepto ? 14 : 10.5)
  const banda = (g) => {
    h.doc.setFillColor(229, 231, 235)
    h.doc.roundedRect(M, h.y - v(4.6), ANCHO, BANDA, 1.2, 1.2, 'F')
    let x = DER - v(2.5)
    const montos = [...g.montos].reverse()
    montos.forEach(m => {
      h.texto(m.texto, x, { size: 8.5, style: 'bold', tono: m.tono, align: 'right' })
      x -= h.ancho(m.texto, { size: 8.5, style: 'bold' }) + v(3)
    })
    h.texto(g.titulo.toUpperCase(), M + v(2.5), { size: 8.5, style: 'bold', tono: 'suave', max: x - M - v(4) })
    h.y += BANDA + v(0.5)
  }
  b.grupos.forEach(g => {
    h.espacio(BANDA + (g.renglones[0] ? altoRenglon(g.renglones[0]) : 0) + v(2))
    h.y += v(1.5)
    banda(g)
    g.renglones.forEach(r => {
      const alto = altoRenglon(r)
      const antes = h.doc.getNumberOfPages()
      h.espacio(alto)
      if (h.doc.getNumberOfPages() > antes) banda({ ...g, titulo: `${g.titulo} (sigue)` })
      const y0 = h.y
      h.doc.setFillColor(...CEBRA)
      h.doc.roundedRect(M, y0 - v(4), ANCHO, alto - v(1.5), 1.5, 1.5, 'F')
      h.doc.setFillColor(...rgb(r.marca))
      h.doc.roundedRect(M, y0 - v(4), v(1.2), alto - v(1.5), 0.6, 0.6, 'F')
      const anchoMonto = h.ancho(r.monto, { size: T_MONTO, style: 'bold' })
      h.texto(r.nombre, M + v(4), { size: T_NOMBRE, style: 'bold', max: ANCHO - anchoMonto - v(8) })
      h.texto(r.monto, DER - v(2.5), { size: T_MONTO, style: 'bold', tono: r.tono, align: 'right' })
      h.y = y0 + v(4.4)
      const anchoSaldo = r.saldo ? h.ancho(r.saldo, { size: 7.5 }) : 0
      h.texto(r.linea, M + v(4), { size: 8, tono: 'suave', max: ANCHO - anchoSaldo - v(10) })
      if (r.saldo) h.texto(r.saldo, DER - v(2.5), { size: 7.5, tono: r.saldoTono, align: 'right' })
      if (r.concepto) {
        h.y = y0 + v(8.4)
        h.texto(r.concepto, M + v(4), { size: 8, style: 'italic', tono: 'suave', max: ANCHO - v(8) })
      }
      h.y = y0 + alto
    })
    h.y += v(1.5)
  })
  h.y += v(2)
}

// v3.27.x: salto de página a pedido (el resumen ejecutivo ocupa sus hojas y el
// detalle arranca en una nueva). En una hoja recién empezada no hace nada.
function dibujarSalto(h) {
  if (h.y > h.topeSeguida + 1) h.nuevaPagina()
}

const DIBUJANTES = {
  salto: dibujarSalto,
  destacado: dibujarDestacado, dias: dibujarDias,
  kpis: dibujarKpis, seccion: dibujarSeccion, barras: dibujarBarras,
  tabla: dibujarTabla, filas: dibujarFilas, nota: dibujarNota,
}

// ── El documento entero ────────────────────────────────────────────────────

function portada(h, def) {
  const { v, M, W, DER, ANCHO } = h
  h.doc.setFillColor(...rgb('marca'))
  h.doc.rect(0, 0, W, v(36), 'F')
  h.y = v(12)
  const ruta = [def.modulo, def.seccion].filter(Boolean).join('  >  ')
  h.texto(ruta, M, { size: 8.5, color: [221, 214, 254], max: ANCHO })
  h.y = v(22)
  h.texto(def.titulo || def.modulo, M, { size: 17, style: 'bold', color: BLANCO, max: ANCHO })
  h.y = v(31)
  h.texto(def.hogar ? `${def.hogar} · ${APP_NOMBRE_PLANO}` : APP_NOMBRE_PLANO,
          M, { size: 8, color: [221, 214, 254], max: ANCHO * 0.55 })
  h.texto(`Generado: ${def.generado}`, DER, { size: 8, color: [221, 214, 254], align: 'right' })

  // El período y los filtros, que son los que hacen que la hoja se entienda
  // dentro de seis meses sin volver a abrir la app.
  h.y = v(45)
  h.texto('Período analizado', M, { size: 7.5, style: 'bold', tono: 'suave' })
  h.y += v(5)
  h.texto(def.periodo + (def.periodoDetalle ? `   (${def.periodoDetalle})` : ''),
          M, { size: 10, style: 'bold', max: ANCHO })
  h.y += v(7)
  h.texto('Filtros aplicados', M, { size: 7.5, style: 'bold', tono: 'suave' })
  h.y += v(5)
  if (def.filtros.length) {
    def.filtros.forEach(f => {
      h.espacio(v(6))
      // v2.978.0: el VALOR del filtro en negrita, como el período: es lo que se lee
      const rotulo = `· ${f.label}: `
      const anchoRotulo = h.ancho(rotulo, { size: 9 }) + v(1.2)
      h.texto(rotulo, M, { size: 9, max: ANCHO })
      h.texto(f.valor, M + anchoRotulo, { size: 10, style: 'bold', max: ANCHO - anchoRotulo })
      h.y += v(4.5)
    })
  } else {
    h.texto('· ninguno', M, { size: 9, tono: 'suave', max: ANCHO })
    h.y += v(4.5)
  }
  h.y += v(4)
  h.linea()
  h.y += v(8)
}

/** Banda de contexto y pie. Se dibujan al final, cuando ya se sabe cuántas hay. */
function bandasYPie(h, def) {
  const { doc, v, M, DER, H } = h
  const total = doc.getNumberOfPages()
  const contexto = [def.modulo, def.seccion, def.periodo].filter(Boolean).join('  ·  ')
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    if (i > 1) {                          // regla 3: la hoja suelta se entiende
      h.y = M + v(4)
      h.texto(contexto, M, { size: 7.5, tono: 'suave', max: h.ANCHO * 0.75 })
      h.texto(def.generado, DER, { size: 7.5, tono: 'suave', align: 'right' })
      h.y = M + v(6)
      h.linea()
    }
    h.y = H - v(7)
    h.texto(`Generado por ${APP_NOMBRE_PLANO}`, M, { size: 7.5, tono: 'suave' })
    h.texto(`Página ${i} de ${total}`, DER, { size: 7.5, tono: 'suave', align: 'right' })
  }
}

/**
 * v2.499.0: EL OTRO PDF — LA PANTALLA TAL CUAL SE VE.
 *
 * El informe estructurado y esto contestan preguntas distintas, y por eso
 * conviven en vez de reemplazarse:
 *
 *   📄 Informe   — para leer, archivar y auditar. Texto de verdad: se puede
 *                  buscar, copiar y no se pixela al imprimir. Pero se parece a
 *                  un documento, no a la app.
 *   🖼️ Pantalla  — para mandar por WhatsApp y que del otro lado vean LO MISMO
 *                  que estás viendo vos, con los colores y las barras. Es una
 *                  imagen: no se puede buscar texto y en papel pierde nitidez.
 *
 * Lo que NO es: un print de pantalla suelto. Va con el mismo encabezado y el
 * mismo pie que el informe —módulo, período, filtros, "Página X de Y"—, así que
 * seis meses después se entiende igual. Una captura sin eso es una imagen que
 * nadie sabe de cuándo es.
 *
 * La imagen se corta en páginas A4. Se corta por altura y no por bloque: es un
 * mapa de puntos, no sabe dónde termina una tarjeta. Por eso las páginas se
 * pisan unos milímetros, para que un renglón partido se lea entero en una de
 * las dos.
 */
export async function generarCapturaPDF(def, nodo, { formato = 'a4', escala = 2 } = {}) {
  const problemas = problemasDe({ ...def, bloques: def.bloques?.length ? def.bloques : [{ tipo: 'nota' }] })
  if (problemas.length) throw new Error(`Informe incompleto: ${problemas.join(', ')}`)
  if (!nodo) throw new Error('No encontré la pantalla para capturar.')

  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'), import('html2canvas'),
  ])
  const F = FORMATOS[formato] || FORMATOS.a4
  const doc = new jsPDF({ unit: 'mm', format: [F.W, F.H] })
  const h = crearHoja(doc, F, def)

  // ⚠️ LAS LISTAS CON SCROLL PROPIO SE ABREN ANTES DE CAPTURAR.
  //
  // Varias pantallas tienen adentro un contenedor que scrollea solo (en
  // Movimientos la lista es `overflow-y: auto` con `maxHeight: 75vh`). Para el
  // navegador ese contenedor mide 75vh, aunque adentro tenga 36 renglones: el
  // `scrollHeight` del nodo NO cuenta lo que está tapado. La captura salía con
  // la mitad de arriba y seis movimientos de treinta y seis, y el PDF parecía
  // sano — dos páginas, peso normal.
  //
  // Se abren de verdad en el DOM (no en el clon: adentro de `onclone` todavía
  // no hay layout, así que no se puede medir), se captura, y se devuelven a
  // como estaban en el `finally` — incluso si html2canvas explota.
  const abiertos = []
  nodo.querySelectorAll('*').forEach(el => {
    const ov = getComputedStyle(el).overflowY
    if ((ov === 'auto' || ov === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
      abiertos.push([el, el.style.maxHeight, el.style.height, el.style.overflowY])
      el.style.maxHeight = 'none'
      el.style.height = 'auto'
      el.style.overflowY = 'visible'
    }
  })
  const restaurar = () => abiertos.forEach(([el, maxH, alt, ov]) => {
    el.style.maxHeight = maxH; el.style.height = alt; el.style.overflowY = ov
  })

  let lienzo
  try {
    lienzo = await html2canvas(nodo, {
      scale: escala, useCORS: true, logging: false,
      backgroundColor: '#ffffff',
      // Lo marcado con `data-sin-captura` no entra: el propio botón de
      // exportar, los botones flotantes, cualquier cosa que sirva para operar
      // y no para leer.
      ignoreElements: (el) => el?.hasAttribute?.('data-sin-captura'),
      // Los cuatro tamaños van juntos y con el scroll en cero. html2canvas
      // clona el documento adentro de un iframe de `windowWidth × windowHeight`
      // y dibuja relativo al scroll: si el clon queda del alto de la ventana,
      // todo lo de abajo no existe.
      width: nodo.scrollWidth, height: nodo.scrollHeight,
      windowWidth: nodo.scrollWidth, windowHeight: nodo.scrollHeight,
      scrollX: 0, scrollY: 0,
    })
  } finally {
    restaurar()
  }

  portada(h, def)

  const { M, ANCHO, H, v } = h
  const anchoImg = ANCHO
  const altoImg = (lienzo.height * anchoImg) / lienzo.width   // mm, la imagen entera
  const PIE = v(16)
  const SOLAPA = v(4)                    // lo que se pisan dos páginas seguidas

  // Cada página lleva SU PEDAZO de la imagen, recortado en un lienzo aparte.
  //
  // El primer intento dibujaba la imagen entera desplazada hacia arriba y tapaba
  // lo que sobraba con rectángulos blancos. Andaba… salvo que el rectángulo de
  // arriba le pasaba por encima a la portada: la página 1 salía con la franja
  // violeta, el período y los filtros borrados, y un hueco blanco en su lugar.
  // Recortando de verdad no hay nada que tapar.
  const pxPorMm = lienzo.width / anchoImg
  let recorrido = 0                      // cuánto de la imagen ya se dibujó (mm)

  while (recorrido < altoImg - 0.5) {
    const hueco = H - PIE - h.y
    const alto = Math.min(hueco, altoImg - recorrido)
    const pedazo = document.createElement('canvas')
    pedazo.width = lienzo.width
    pedazo.height = Math.max(1, Math.round(alto * pxPorMm))
    pedazo.getContext('2d').drawImage(
      lienzo, 0, Math.round(recorrido * pxPorMm), lienzo.width, pedazo.height,
      0, 0, pedazo.width, pedazo.height)
    doc.addImage(pedazo.toDataURL('image/jpeg', 0.92), 'JPEG', M, h.y, anchoImg, alto)

    recorrido += alto
    if (recorrido < altoImg - 0.5) {
      recorrido -= SOLAPA                // las páginas se pisan unos milímetros
      h.nuevaPagina()
    }
  }

  bandasYPie(h, def)
  return {
    blob: doc.output('blob'),
    nombre: def.archivo || nombreArchivo(def, { sufijo: `-pantalla${F.sufijo}` }),
    paginas: doc.getNumberOfPages(),
    // El tamaño del lienzo se devuelve a propósito: es lo ÚNICO que delata una
    // captura recortada. Un PDF al que le falta la mitad del contenido igual
    // sale con sus dos páginas y su peso normal — comparar esto contra el alto
    // real de la pantalla es lo que lo descubre (ver scripts/humo/captura-pdf).
    captura: { ancho: lienzo.width, alto: lienzo.height, escala },
  }
}

/**
 * Arma el PDF de una definición.
 * @returns { blob, nombre, paginas }
 */
export async function generarPDF(def, { formato = 'a4' } = {}) {
  const problemas = problemasDe(def)
  // Plantarse acá y no dibujar a medias: un informe sin período ni fecha no se
  // puede leer después, que es exactamente para lo que se exporta.
  if (problemas.length) throw new Error(`Informe incompleto: ${problemas.join(', ')}`)

  const { jsPDF } = await import('jspdf')
  const F = FORMATOS[formato] || FORMATOS.a4
  const doc = new jsPDF({ unit: 'mm', format: [F.W, F.H] })
  const h = crearHoja(doc, F, def)

  portada(h, def)
  def.bloques.forEach(b => DIBUJANTES[b.tipo]?.(h, b))
  bandasYPie(h, def)

  return {
    blob: doc.output('blob'),
    nombre: def.archivo || nombreArchivo(def, { sufijo: F.sufijo }),
    paginas: doc.getNumberOfPages(),
  }
}

/** El PDF que corresponda: el informe, o la pantalla tal cual se ve. */
const armar = (def, { nodo = null, ...opciones } = {}) =>
  nodo ? generarCapturaPDF(def, nodo, opciones) : generarPDF(def, opciones)

/** En el teléfono se comparte; en la compu se descarga eligiendo carpeta. */
export async function exportarPDF(def, opciones = {}) {
  const { blob, nombre } = await armar(def, opciones)
  return entregarArchivo(blob, nombre, {
    titulo: [def.modulo, def.seccion, def.periodo].filter(Boolean).join(' · '),
  })
}

/**
 * El mismo PDF, pero para mirarlo antes de bajarlo.
 * Quien lo abre tiene que llamar a `revocar()` al cerrar, o queda el blob vivo.
 */
export async function vistaPreviaPDF(def, opciones = {}) {
  const { blob, nombre, paginas } = await armar(def, opciones)
  const url = URL.createObjectURL(blob)
  return { url, nombre, paginas, blob, revocar: () => URL.revokeObjectURL(url) }
}
