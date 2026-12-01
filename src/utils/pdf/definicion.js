// src/utils/pdf/definicion.js
//
// v2.498.0: UN INFORME ES UN DATO, NO UN DIBUJO.
//
// Hasta acá cada pantalla que quería exportar tenía su propio archivo de PDF
// —seis, unas 1.300 líneas— y cada uno volvía a resolver lo mismo: el formato
// de la plata, el salto de página, el encabezado, el pie, el recorte del texto
// que no entra. Sumar una pantalla nueva era copiar el más parecido y editarlo,
// que es como los seis se fueron pareciendo cada vez menos entre sí.
//
// Acá una exportación se declara: qué módulo, qué período, qué filtros y una
// lista de bloques (KPIs, tabla, barras, nota). El motor (`motor.js`) sabe
// dibujar esos bloques y NADA MÁS; la pantalla no sabe dibujar nada.
//
// La razón de fondo no es el ahorro de líneas: es que **el PDF tiene que decir
// exactamente lo que dice la pantalla**. Como la definición es un objeto plano,
// la pantalla la arma con los MISMOS valores que ya calculó para mostrarse
// —no vuelve a calcular nada— y un test puede comparar los dos sin abrir un
// navegador ni leer un PDF. Si mañana la pantalla dice $19.323.252 y el PDF
// dice $19.100.000, hay un test que se pone rojo antes de que salga.
//
// Regla que no se negocia: acá NO se calcula plata. Ni una suma, ni un
// porcentaje, ni un promedio. Todo llega ya calculado desde la capa de cálculo
// que usa la pantalla (`utils/tarjetas.js`, `utils/planTarjetas.js`, …). Si una
// definición necesita un número que la pantalla no muestra, el número va a la
// capa de cálculo y lo usan las dos.

import { hoyISO } from '../fechas'

/** Los bloques que el motor sabe dibujar. */
export const BLOQUES = ['kpis', 'seccion', 'barras', 'tabla', 'filas', 'nota', 'destacado', 'dias', 'salto']

/**
 * Los roles de color de la app, para el papel.
 *
 * Son los mismos de la pantalla (CLAUDE.md: un rol, un color), pero NUNCA
 * llevan información solos: cada barra y cada fila trae además su número y su
 * porcentaje escrito. Un informe impreso en blanco y negro —o mirado por
 * alguien que no distingue rojo de verde— tiene que decir lo mismo.
 */
export const TONOS = {
  neutro:   [17, 24, 39],     // gris muy oscuro: el texto normal
  suave:    [107, 114, 128],  // gris: metadata, etiquetas
  marca:    [124, 58, 237],   // violeta: la marca y los títulos
  positivo: [5, 150, 105],    // verde: entró plata
  negativo: [190, 18, 60],    // rosa: salió / peligro
  atencion: [180, 83, 9],     // ámbar oscuro (el claro no se lee impreso)
  info:     [29, 78, 216],    // azul: informativo
}

const txt = (v) => (v == null ? '' : String(v))

/**
 * La cabecera del informe.
 *
 * `periodo` y `generado` son DOS COSAS DISTINTAS y las dos van: dentro de seis
 * meses, "este mes" no quiere decir nada. `periodo` es qué se analizó y
 * `generado` cuándo se emitió la hoja.
 */
export function informe({
  modulo, seccion = '', titulo = '', periodo = '', periodoDetalle = '',
  generado = '', generadoISO = '', hogar = '', filtros = [], bloques = [], archivo = '',
} = {}) {
  return {
    modulo: txt(modulo), seccion: txt(seccion), titulo: txt(titulo || modulo),
    periodo: txt(periodo), periodoDetalle: txt(periodoDetalle),
    // `generado` es cómo se LEE en la hoja (05/09/2026, que es como se escribe
    // una fecha acá) y `generadoISO` cómo se ORDENA en una carpeta
    // (2026-09-05). Son dos usos distintos del mismo día.
    generado: txt(generado), generadoISO: txt(generadoISO), hogar: txt(hogar),
    filtros: (filtros || []).filter(Boolean).map(f => ({
      label: txt(f.label), valor: txt(f.valor),
    })),
    bloques: (bloques || []).filter(Boolean),
    archivo: txt(archivo),
  }
}

/**
 * El bloque destacado de arriba: los números que contestan "¿qué estoy
 * viendo?" de un vistazo. Tope de 6 — más que eso ya no es un resumen.
 */
export function kpis(items = [], { titulo = '' } = {}) {
  return {
    tipo: 'kpis', titulo: txt(titulo),
    items: items.filter(Boolean).slice(0, 6).map(i => ({
      label: txt(i.label), valor: txt(i.valor), detalle: txt(i.detalle),
      tono: i.tono || 'neutro',
    })),
  }
}

/** Un título de sección, para separar temas. */
export function seccion(titulo, { nota = '' } = {}) {
  return { tipo: 'seccion', titulo: txt(titulo), nota: txt(nota) }
}

/**
 * Una distribución con barras (por plan de cuotas, por finalidad, por bloque).
 *
 * `pct` ya viene calculado: acá no se divide nada. Y se escribe al lado de la
 * barra, porque la barra sola es color y el color no puede ser el único que
 * sabe el dato.
 */
export function barras(filas = [], { titulo = '', total = '' } = {}) {
  return {
    tipo: 'barras', titulo: txt(titulo), total: txt(total),
    filas: filas.filter(Boolean).map(f => ({
      label: txt(f.label), valor: txt(f.valor),
      pct: Math.max(0, Math.min(100, Number(f.pct) || 0)),
      cantidad: f.cantidad == null ? '' : txt(f.cantidad),
      tono: f.tono || 'marca', color: f.color || null,
    })),
  }
}

/**
 * Una tabla. `columnas[].peso` reparte el ancho disponible.
 *
 * El motor repite el encabezado en cada página y nunca parte una fila por la
 * mitad (regla 14 del pedido): una fila cortada entre dos hojas es un dato que
 * hay que reconstruir dando vuelta la página.
 */
export function tabla({ columnas = [], filas = [], titulo = '', nota = '',
                        totales = null, compacta = false } = {}) {
  return {
    tipo: 'tabla', titulo: txt(titulo), nota: txt(nota),
    // `compacta` baja un punto la letra del cuerpo. Es para las tablas de
    // muchas columnas —el detalle de movimientos tiene siete— donde con el
    // tamaño normal la mitad de las celdas sale cortada con puntos suspensivos,
    // que es peor que una letra un poco más chica: un dato cortado no es dato.
    compacta: !!compacta,
    columnas: columnas.filter(Boolean).map(c => ({
      label: txt(c.label), peso: Number(c.peso) || 1,
      align: c.align === 'right' ? 'right' : 'left',
      tono: c.tono || 'neutro',
    })),
    filas: filas.filter(Boolean).map(f => (Array.isArray(f)
      ? { celdas: f.map(txt) }
      : { celdas: (f.celdas || []).map(txt), tono: f.tono, grupo: txt(f.grupo) })),
    totales: totales ? { celdas: (totales.celdas || totales).map(txt) } : null,
  }
}

/** Pares etiqueta/valor, para lo que no llega a ser tabla. */
export function filas(items = [], { titulo = '' } = {}) {
  return {
    tipo: 'filas', titulo: txt(titulo),
    items: items.filter(Boolean).map(i => ({
      label: txt(i.label), valor: txt(i.valor), tono: i.tono || 'neutro',
      sangria: !!i.sangria,
    })),
  }
}

/** v2.975.0: UN número grande a lo ancho (el total de lo filtrado). */
export function destacado(label, valor, { tono = 'neutro', detalle = '' } = {}) {
  return { tipo: 'destacado', label: txt(label), valor: txt(valor), tono, detalle: txt(detalle) }
}

/**
 * v2.975.0: la lista de una cuenta como se ve en pantalla: una banda gris por
 * día (con lo que entró / salió ese día) y debajo cada renglón: nombre e
 * importe, hora · tipo y el saldo, y el concepto. Todo llega ya formateado.
 */
export function dias(grupos = []) {
  return {
    tipo: 'dias',
    grupos: grupos.filter(Boolean).map(g => ({
      titulo: txt(g.titulo),
      montos: (g.montos || []).filter(m => m && m.texto).map(m => ({ texto: txt(m.texto), tono: m.tono || 'neutro' })),
      renglones: (g.renglones || []).map(r => ({
        nombre: txt(r.nombre), linea: txt(r.linea), concepto: txt(r.concepto),
        monto: txt(r.monto), tono: r.tono || 'neutro', saldo: txt(r.saldo),
        saldoTono: r.saldoTono || 'suave', marca: r.marca || r.tono || 'neutro',
      })),
    })),
  }
}

/** v3.28.0: empezar en hoja nueva (lo que sigue no se mezcla con lo de arriba). */
export const salto = () => ({ tipo: 'salto' })

/** Una aclaración en prosa. Lo que un número no puede decir solo. */
export function nota(texto, { tono = 'suave' } = {}) {
  return { tipo: 'nota', texto: txt(texto), tono }
}

// ── El nombre del archivo ──────────────────────────────────────────────────

const slug = (s) => String(s || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')       // sin acentos
  .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')  // sin emojis
  .replace(/[^A-Za-z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '')

/**
 * `Suite_Tarjetas_Evolucion_6_meses_2026-09-05.pdf`
 *
 * Nunca "documento.pdf": el nombre tiene que decir qué es y de cuándo, porque
 * es lo único que se ve cuando el archivo está en una carpeta con otros veinte.
 */
export function nombreArchivo(def, { sufijo = '' } = {}) {
  const partes = [def.modulo, def.seccion, def.periodo].map(slug).filter(Boolean)
  const candidata = def.generadoISO || def.generado
  // `hoyISO()` y no `new Date().toISOString()`: ese da el día en UTC, así que
  // desde las 21:00 hora argentina el archivo salía fechado al día siguiente.
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(candidata) ? candidata : hoyISO()
  return `${[...partes, fecha].join('_')}${sufijo}.pdf` || `informe_${fecha}.pdf`
}

/**
 * Qué le falta a una definición para poder imprimirse.
 *
 * Se usa en los tests y en el motor, que se planta antes de generar una hoja
 * incompleta: un PDF sin período ni filtros no se puede leer dentro de seis
 * meses, que es justamente para lo que se exporta.
 */
export function problemasDe(def) {
  const p = []
  if (!def?.modulo) p.push('falta el módulo')
  if (!def?.periodo) p.push('falta el período analizado')
  if (!def?.generado) p.push('falta la fecha de emisión')
  if (!def?.bloques?.length) p.push('no hay ningún bloque que mostrar')
  ;(def?.bloques || []).forEach((b, i) => {
    if (!BLOQUES.includes(b?.tipo)) p.push(`bloque ${i + 1}: tipo desconocido (${b?.tipo})`)
  })
  return p
}
