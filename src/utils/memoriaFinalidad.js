// src/utils/memoriaFinalidad.js
//
// v2.827.0: LA MEMORIA DE FINALIDAD, A LA VISTA.
//
// "No quiero una caja negra. Quiero una memoria explicable y administrable."
//
// ⚠️ NO ES UNA COLECCIÓN DE REGLAS. Lo aprendido se DEDUCE, cada vez, de los
// movimientos ya confirmados (los que tienen finalidad): igual que
// `recordarDelComercio`, la memoria son los movimientos. Lo único que se
// guarda es lo que decidiste VOS, en `hogar.memoriaFinalidad`:
//
//   { [clave]: { finalidad, fijada: true, nombre, categoria }   ← 📌 definida por vos
//              | { reiniciadaEn: ms, nombre, categoria } }        ← 🔄 reiniciada
//
// Un PATRÓN es comercio (o contacto) + categoría: "Grido · Postres". El
// comercio solo no alcanza —en la misma fiambrería se compra el fiambre de la
// semana y un chocolate— y la categoría sola tampoco.
//
// ⚠️ Reiniciar NO toca movimientos: cada uno conserva la finalidad con la que
// se confirmó. Solo hace que los confirmados ANTES del reinicio dejen de votar.
//
// ⚠️ Una preferencia manual (📌) nunca se muestra como deducida, y una
// deducida (🧠) nunca como elegida: `origen` lo dice siempre.
import { claveComercio } from './recurrencia'
import { pideFinalidad, labelFinalidad, finalidadInfo } from '../data/finalidades'
import { plano, sinAcentos } from './textoPlano' // v2.832.0
import { nombreDeContraparte } from './nombreMovimiento' // v2.832.0

const lista = (v) => (Array.isArray(v) ? v : [])

// Cuánta evidencia hace falta. Con menos de 3 casos no hay patrón; con un
// ganador por debajo del 60% el patrón está repartido y no se sugiere nada.
export const UMBRALES_MEMORIA = {
  minimoCasos: 3, minimoMedia: 0.6,
  casosAlta: 5, minimoAlta: 0.8,
}

export const CONFIANZAS_MEMORIA = {
  alta:  { emoji: '🟢', label: 'Alta' },
  media: { emoji: '🟡', label: 'Media' },
  baja:  { emoji: '⚪', label: 'Baja' },
}

// v2.832.0: la regla común (a quién se le pagó); la revisión la toma de acá.
export const nombreDe = nombreDeContraparte

/** La clave de un patrón: comercio normalizado + categoría. */
export function clavePatron(comercio, categoria) {
  const k = claveComercio(comercio)
  if (!k) return ''
  return `${k}|${categoria || 'otro'}`
}

export const claveDeMovimiento = (c) => clavePatron(nombreDe(c), c?.categoria)


/**
 * v2.830.0: LOS TEMAS — memoria por lo que dice el CONCEPTO, no por comercio.
 * Un regalo de cumpleaños se compra en una juguetería, una tienda de ropa o
 * una librería: la memoria por comercio + categoría nunca lo junta. El tema sí:
 * "9 de 9 regalos de cumpleaños fueron Variable".
 * ⚠️ El tema reconoce el ASUNTO, no decide la finalidad: lo que se aprende es
 * lo que confirmaste en cada movimiento.
 */
export const TEMAS_MEMORIA = [
  { id: 'regalo_social', nombre: '🎁 Regalos de cumpleaños y sociales', plural: 'regalos de cumpleaños similares',
    uno: 'regalo de cumpleaños', varios: 'regalos de cumpleaños',
    re: /\b(regalo|obsequio)s?\b|^cumple(anos)?\b|\bcumple de\b|cumpleanos infantil/ },
]
export const temasDelConcepto = (concepto) => {
  const t = plano(concepto)
  return t ? TEMAS_MEMORIA.filter(x => x.re.test(t)) : []
}
const claveTema = (id) => `tema:${id}`

// Un Timestamp de Firestore, un número o nada. Una escritura pendiente trae el
// campo en null: es de AHORA, así que cuenta como posterior a cualquier reinicio.
const msDe = (t) => {
  if (t == null) return null
  if (typeof t === 'number') return t
  if (typeof t.toMillis === 'function') return t.toMillis()
  if (typeof t.seconds === 'number') return t.seconds * 1000
  const d = Date.parse(t)
  return Number.isFinite(d) ? d : null
}

/**
 * ¿Cuándo se confirmó este movimiento? Lo último que se le tocó (crearlo o
 * editarlo). Sin marcas de tiempo, el final del día de su fecha.
 */
export function momentoDeConfirmacion(c) {
  const ms = [msDe(c?.creadoEn), msDe(c?.actualizadoEn)].filter(v => v != null)
  if (ms.length) return Math.max(...ms)
  if (c && ('creadoEn' in c || 'actualizadoEn' in c)) return Infinity // pendiente
  const f = String(c?.fecha || '')
  return f ? new Date(`${f}T23:59:59`).getTime() : 0
}

/** ¿Este movimiento vota en su patrón, o quedó antes de un reinicio? */
export function votaEnPatron(c, prefs, clave = claveDeMovimiento(c)) {
  const p = prefs?.[clave]
  if (!p?.reiniciadaEn) return true
  return momentoDeConfirmacion(c) > p.reiniciadaEn
}

/**
 * Los movimientos sin los que quedaron antes de un reinicio. El clasificador
 * los usa para que la memoria del comercio tampoco los recuerde.
 */
export function comprobantesVigentes(comprobantes, prefs) {
  const hay = prefs && Object.values(prefs).some(p => p?.reiniciadaEn)
  if (!hay) return comprobantes || []
  return lista(comprobantes).filter(c => votaEnPatron(c, prefs))
}

// La cuenta de UN patrón, sobre sus movimientos ya filtrados.
function evaluar(votos, pref) {
  const total = Object.values(votos).reduce((s, n) => s + n, 0)
  const distribucion = Object.entries(votos)
    .map(([id, veces]) => ({ id, veces, pct: total ? veces / total : 0 }))
    .sort((a, b) => b.veces - a.veces)
  const top = distribucion[0] || null
  const U = UMBRALES_MEMORIA
  let aprendida = null, confianza = 'baja'
  if (top && total >= U.minimoCasos && top.pct >= U.minimoMedia) {
    aprendida = top.id
    confianza = total >= U.casosAlta && top.pct >= U.minimoAlta ? 'alta' : 'media'
  }
  const fijada = pref?.fijada && pref?.finalidad ? pref.finalidad : null
  const origen = fijada ? 'fijada'
    : aprendida ? 'aprendida'
    : total >= U.minimoCasos ? 'repartida'
    : 'insuficiente'
  return {
    total, distribucion,
    aprendida, confianzaAprendida: confianza,
    finalidad: fijada || aprendida,
    // Lo definido por vos es una decisión, no una estadística: no lleva
    // confianza de historial. Se muestra aparte lo que dice el historial.
    confianza: fijada ? null : confianza,
    origen,
    // El historial contradice lo que fijaste (se muestra; no se cambia)
    discrepa: !!(fijada && aprendida && aprendida !== fijada),
    vecesFinalidad: (fijada || aprendida) ? (votos[fijada || aprendida] || 0) : 0,
  }
}

/**
 * TODAS LAS MEMORIAS DEL HOGAR.
 *
 * @param comprobantes  todos los movimientos
 * @param prefs         `hogar.memoriaFinalidad`
 * @param o.infoCategoria (value) => { label, icono, bloque: { nombre, icono } }
 * @returns lista de memorias, con `clave`, `nombre`, `categoria`, `catLabel`,
 *          `bloque`, la cuenta (`evaluar`) y `pref`.
 */
export function memoriasDeFinalidad(comprobantes = [], prefs = {}, { infoCategoria = () => null } = {}) {
  const P = prefs || {}
  const grupos = new Map()
  for (const c of lista(comprobantes)) {
    if (!c || !pideFinalidad(c)) continue
    const nombre = nombreDe(c)
    const clave = clavePatron(nombre, c.categoria)
    if (!clave) continue
    if (!grupos.has(clave)) grupos.set(clave, { clave, nombres: {}, categoria: c.categoria || 'otro', votos: {}, movimientos: [] })
    const g = grupos.get(clave)
    g.nombres[nombre] = (g.nombres[nombre] || 0) + 1
    g.movimientos.push(c)
    if (!c.finalidad || c.finalidad === 'otro' || !finalidadInfo(c.finalidad)) continue
    if (!votaEnPatron(c, P)) continue
    g.votos[c.finalidad] = (g.votos[c.finalidad] || 0) + 1
  }
  // Lo que fijaste sigue existiendo aunque el comercio no tenga movimientos
  Object.entries(P).forEach(([clave, pref]) => {
    if (!pref || grupos.has(clave)) return
    const [, categoria = 'otro'] = clave.split('|')
    grupos.set(clave, { clave, nombres: { [pref.nombre || clave.split('|')[0]]: 1 },
                        categoria: pref.categoria || categoria, votos: {}, movimientos: [] })
  })

  // v2.830.0: los temas, cruzando comercios
  TEMAS_MEMORIA.forEach(t => {
    const clave = claveTema(t.id)
    const g = { clave, nombres: { [t.nombre]: 1 }, categoria: '', votos: {}, movimientos: [], tema: t }
    for (const c of lista(comprobantes)) {
      if (!c || !pideFinalidad(c) || !t.re.test(plano(c.concepto))) continue
      g.movimientos.push(c)
      if (!c.finalidad || c.finalidad === 'otro' || !finalidadInfo(c.finalidad)) continue
      if (!votaEnPatron(c, P, clave)) continue
      g.votos[c.finalidad] = (g.votos[c.finalidad] || 0) + 1
    }
    if (g.movimientos.length || P[clave]) grupos.set(clave, g)
  })

  const out = []
  grupos.forEach(g => {
    const pref = P[g.clave] || null
    const tuvoVotos = Object.keys(g.votos).length > 0
    // Un comercio que nunca tuvo una finalidad confirmada no es una memoria:
    // es un movimiento sin clasificar. Salvo que lo hayas tocado vos.
    const algunaFinalidad = g.movimientos.some(c => c.finalidad && c.finalidad !== 'otro')
    if (!tuvoVotos && !pref && !algunaFinalidad) return
    const nombre = Object.entries(g.nombres)
      .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]?.[0] || pref?.nombre || ''
    const info = g.tema ? null : (infoCategoria(g.categoria) || null)
    out.push({
      clave: g.clave, nombre: g.tema ? g.tema.nombre : nombre, categoria: g.categoria,
      catLabel: g.tema ? 'Por lo que dice el concepto, en cualquier comercio' : (info?.label || g.categoria),
      catIcono: info?.icono || '',
      tema: g.tema ? { id: g.tema.id, plural: g.tema.plural } : null,
      bloque: info?.bloque || null,
      movimientos: g.movimientos.length,
      // Los últimos, para que el porqué se pueda VER: cada uno con la
      // finalidad con la que se confirmó (y si quedó antes de un reinicio).
      ultimos: [...g.movimientos]
        .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
        .slice(0, 6)
        .map(c => ({ id: c.id, fecha: c.fecha || '', concepto: c.concepto || '', monto: Number(c.monto) || 0,
                     finalidad: c.finalidad || null, vota: votaEnPatron(c, P, g.clave) })),
      reiniciadaEn: pref?.reiniciadaEn || null,
      pref,
      ...evaluar(g.votos, pref),
    })
  })
  const peso = { fijada: 0, aprendida: 1, repartida: 2, insuficiente: 3 }
  return out.sort((a, b) => peso[a.origen] - peso[b.origen] || b.total - a.total
    || a.nombre.localeCompare(b.nombre, 'es'))
}

/** Los cuatro números de arriba. */
export function resumenDeMemorias(memorias = []) {
  const n = (o) => lista(memorias).filter(m => o.includes(m.origen)).length
  const aprendidas = n(['aprendida']), fijadas = n(['fijada'])
  return { activas: aprendidas + fijadas, aprendidas, fijadas,
           sinHistorial: n(['repartida', 'insuficiente']) }
}


/**
 * El buscador: comercio o contacto, categoría, bloque y finalidad. "variable"
 * trae las memorias cuya finalidad ES Variable, no las que lo mencionan.
 */
export function buscarMemorias(memorias = [], texto = '') {
  const q = sinAcentos(texto).trim()
  if (!q) return lista(memorias)
  return lista(memorias).filter(m => {
    const fin = m.finalidad ? sinAcentos(finalidadInfo(m.finalidad)?.label) : ''
    const campos = [m.nombre, m.catLabel, m.categoria, m.bloque?.nombre, fin].map(sinAcentos)
    return campos.some(c => c && c.includes(q))
  })
}

/**
 * LA MEMORIA DE UN PATRÓN PUNTUAL, para el clasificador: lo que se está
 * cargando contra lo que hay. Devuelve null si no hay nada que decir.
 */
export function memoriaDelPatron(comprobantes = [], prefs = {}, { comercio = '', categoria = '', excluirId = null } = {}) {
  const clave = clavePatron(comercio, categoria)
  if (!clave) return null
  const pref = prefs?.[clave] || null
  const votos = {}
  let nombre = ''
  for (const c of lista(comprobantes)) {
    if (!c || c.id === excluirId || !pideFinalidad(c)) continue
    if (claveDeMovimiento(c) !== clave) continue
    nombre = nombre || nombreDe(c)
    if (!c.finalidad || c.finalidad === 'otro' || !finalidadInfo(c.finalidad)) continue
    if (!votaEnPatron(c, prefs)) continue
    votos[c.finalidad] = (votos[c.finalidad] || 0) + 1
  }
  const r = evaluar(votos, pref)
  if (!r.finalidad) return null
  return { clave, nombre: nombre || pref?.nombre || String(comercio), ...r }
}

/** v2.830.0: la memoria del TEMA del concepto, para el clasificador. */
export function memoriaDelTema(comprobantes = [], prefs = {}, { concepto = '', excluirId = null } = {}) {
  for (const t of temasDelConcepto(concepto)) {
    const clave = claveTema(t.id)
    const votos = {}
    for (const c of lista(comprobantes)) {
      if (!c || c.id === excluirId || !pideFinalidad(c) || !t.re.test(plano(c.concepto))) continue
      if (!c.finalidad || c.finalidad === 'otro' || !finalidadInfo(c.finalidad)) continue
      if (!votaEnPatron(c, prefs, clave)) continue
      votos[c.finalidad] = (votos[c.finalidad] || 0) + 1
    }
    const r = evaluar(votos, prefs?.[clave] || null)
    if (r.finalidad) return { clave, nombre: t.nombre, tema: { id: t.id, plural: t.plural }, ...r }
  }
  return null
}

/** v2.830.0: el porqué de lo aprendido, en una línea. */
export function textoDelHistorial(m) {
  if (!m?.finalidad) return ''
  return m.tema
    ? `🧠 Por tu historial: ${m.vecesFinalidad} de ${m.total} ${m.tema.plural} fueron ${labelFinalidad(m.finalidad)}.`
    : `🧠 Por tu historial: en ${m.nombre} marcaste ${labelFinalidad(m.finalidad)} ${m.vecesFinalidad} de ${m.total} veces.`
}

// ─── Lo que se guarda: cada función DEVUELVE el mapa nuevo, no escribe ───

const datosDe = (m) => ({ nombre: m?.nombre || '', categoria: m?.categoria || '' })

/** 📌 Fijar (o cambiar) la finalidad de un patrón: queda "Definida por vos". */
export function conFinalidadFijada(prefs = {}, memoria, finalidad) {
  if (!memoria?.clave || !finalidadInfo(finalidad)) return prefs || {}
  const previa = (prefs || {})[memoria.clave] || {}
  return { ...(prefs || {}),
           [memoria.clave]: { ...previa, ...datosDe(memoria), finalidad, fijada: true } }
}

/** Sacar la preferencia: el patrón vuelve a ser lo que diga el historial. */
export function sinPreferencia(prefs = {}, clave) {
  const p = (prefs || {})[clave]
  if (!p) return prefs || {}
  const { finalidad, fijada, ...resto } = p
  const out = { ...(prefs || {}) }
  if (resto.reiniciadaEn) out[clave] = resto
  else delete out[clave]
  return out
}

/**
 * 🔄 Reiniciar: se olvida lo aprendido Y la preferencia. Los movimientos no se
 * tocan; los confirmados antes de `ahora` dejan de votar.
 */
export function conMemoriaReiniciada(prefs = {}, memoria, ahora = Date.now()) {
  if (!memoria?.clave) return prefs || {}
  return { ...(prefs || {}),
           [memoria.clave]: { ...datosDe(memoria), reiniciadaEn: ahora } }
}

/** El texto de origen, para que nunca se confunda lo elegido con lo deducido. */
export function textoDeOrigen(m) {
  if (!m) return ''
  if (m.origen === 'fijada') return '📌 Definida por vos'
  if (m.origen === 'aprendida') {
    return `🧠 Aprendida por historial · ${m.vecesFinalidad} de ${m.total} ${m.tema ? m.tema.plural : 'movimientos'}`
  }
  if (m.origen === 'repartida') return `🔀 Historial repartido · ${m.total} movimientos sin una finalidad que gane`
  return m.reiniciadaEn ? '🔄 Reiniciada · sin historial suficiente' : '⏳ Sin historial suficiente'
}

