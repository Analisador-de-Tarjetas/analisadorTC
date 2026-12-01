// src/utils/usoLocal.js
//
// v2.897.0: 📈 QUÉ SE USA DE LA APP, EN ESTE DISPOSITIVO.
//
// La revisión del proyecto preguntó "¿qué se podría sacar?" y la respuesta no
// puede salir de la intuición: hacen falta datos. Esto cuenta cuántas veces y
// cuántos días distintos se abrió cada pantalla y cada solapa.
//
// ⚠️ Qué NO guarda, a propósito: ni montos, ni nombres, ni movimientos, ni
// nada que diga algo de la plata del hogar. Solo el id de la pantalla, su
// rótulo (el texto del botón) y fechas. Y vive en el localStorage del
// teléfono: no se manda a Firestore ni a ningún lado.
// ⚠️ Es EVIDENCIA para decidir, no una regla: nada se esconde ni se borra
// solo por tener pocas visitas. Lo decide una persona.
//
// Funciones puras: reciben el estado y devuelven el nuevo. La lectura y la
// escritura del localStorage están en `hooks/useUsoLocal.js`.

import { diasEntre } from './fechas' // v2.957.0: la de siempre, no una copia
export const VERSION_USO = 1
const MESES_GUARDADOS = 6
// Dos anotaciones del mismo lugar más juntas que esto son la misma visita
// (un re-render, ir y volver de un modal): no se cuentan dos veces.
export const MISMA_VISITA_MS = 15 * 1000

const r = (s) => String(s ?? '').trim()
const recortar = (s, n = 60) => r(s).slice(0, n)
export const claveDeUso = (area, id) => `${r(area)}:${r(id)}`

/** Un estado vacío, desde hoy. */
export function usoVacio(hoy) {
  return { v: VERSION_USO, desde: hoy, pausado: false, areas: {}, usos: {}, aMano: {} }
}

/** El estado guardado, o uno vacío si está roto o es de otra versión. */
export function usoValido(x, hoy) {
  if (!x || typeof x !== 'object' || x.v !== VERSION_USO) return usoVacio(hoy)
  return {
    v: VERSION_USO,
    desde: typeof x.desde === 'string' ? x.desde : hoy,
    pausado: !!x.pausado,
    areas: x.areas && typeof x.areas === 'object' ? x.areas : {},
    usos: x.usos && typeof x.usos === 'object' ? x.usos : {},
    aMano: x.aMano && typeof x.aMano === 'object' ? x.aMano : {},
  }
}

/**
 * Anota qué opciones tiene un área (las solapas de Resumen, las secciones de
 * Tarjeta…), para poder decir cuáles NUNCA se abrieron.
 * @param opciones [{ id, label }]
 */
export function conocerArea(estado, area, label, opciones = []) {
  const a = r(area)
  if (!a) return estado
  const nuevas = Object.fromEntries((opciones || [])
    .filter(o => o && r(o.id))
    .map(o => [r(o.id), recortar(o.label || o.id)]))
  const previa = estado.areas[a]
  const igual = previa && previa.label === recortar(label || a)
    && JSON.stringify(previa.opciones) === JSON.stringify(nuevas)
  if (igual) return estado
  return { ...estado, areas: { ...estado.areas, [a]: { label: recortar(label || a), opciones: nuevas } } }
}

/**
 * Suma una visita a `area:id`.
 * @param ahora  { hoy: 'YYYY-MM-DD', ms }
 * @returns el estado nuevo (el mismo objeto si no se anotó nada)
 */
export function anotarUso(estado, area, id, { hoy, ms }) {
  if (estado.pausado || !r(area) || !r(id)) return estado
  const k = claveDeUso(area, id)
  const u = estado.usos[k] || { veces: 0, dias: 0, primera: hoy, ultima: null, ultimaMs: 0, meses: {} }
  if (u.ultimaMs && ms - u.ultimaMs < MISMA_VISITA_MS) return estado
  const mes = hoy.slice(0, 7)
  const meses = { ...(u.meses || {}), [mes]: (u.meses?.[mes] || 0) + 1 }
  const guardar = Object.keys(meses).sort().slice(-MESES_GUARDADOS)
  const nuevo = {
    veces: u.veces + 1,
    dias: u.dias + (u.ultima === hoy ? 0 : 1),
    primera: u.primera || hoy,
    ultima: hoy,
    ultimaMs: ms,
    meses: Object.fromEntries(guardar.map(m => [m, meses[m]])),
  }
  return { ...estado, usos: { ...estado.usos, [k]: nuevo } }
}


/**
 * v3.5.0: ✋ "ESTA LA USO". El contador solo ve la SOLAPA abierta en ESTE
 * teléfono: lo que se hace desde otra pantalla (cargar nafta desde Servicios,
 * el tope que aparece al cargar) o desde otro dispositivo le queda en "nunca".
 * La persona lo puede decir, y esa marca vale más que el contador.
 */
export function marcarAMano(estado, area, id, si = true) {
  const k = claveDeUso(area, id)
  const previo = estado.aMano || {}
  if (!!previo[k] === !!si) return estado
  const aMano = { ...previo }
  if (si) aMano[k] = true; else delete aMano[k]
  return { ...estado, aMano }
}

/**
 * Cómo se lee una fila. Las palabras son descriptivas, nunca "sacar":
 * 'nunca' (no se abrió desde que se cuenta) · 'hace' (no se abre hace 30+
 * días) · 'poco' (1 o 2 días distintos) · 'seguido' (lo demás).
 */
export const ESTADOS_USO = {
  nunca:   { icono: '⚪', texto: 'No se abrió desde que se cuenta' },
  hace:    { icono: '💤', texto: 'No se abre hace más de un mes' },
  poco:    { icono: '🔹', texto: 'Se abrió pocos días' },
  seguido: { icono: '🟢', texto: 'Se usa seguido' },
  aMano:   { icono: '✋', texto: 'La usás (lo dijiste vos)' },
}

/**
 * El resumen para mostrar, por área: cada opción conocida (aunque nunca se
 * haya abierto) y cada lugar contado (aunque ya no esté en el catálogo).
 * @returns { desde, diasContando, pausado, areas: [{ area, label, filas }] }
 */
export function resumenDeUso(estado, hoy) {
  const porArea = {}
  const fila = (area, id, label) => {
    const u = estado.usos[claveDeUso(area, id)]
    const hace = u ? diasEntre(u.ultima, hoy) : null
    const contado = !u ? 'nunca' : hace > 30 ? 'hace' : u.dias <= 2 ? 'poco' : 'seguido'
    const aMano = !!estado.aMano?.[claveDeUso(area, id)]
    // La marca solo cambia lo que el contador da por poco o nada usado.
    const est = aMano && contado !== 'seguido' ? 'aMano' : contado
    return { id, label: label || id, veces: u?.veces || 0, dias: u?.dias || 0,
             ultima: u?.ultima || null, haceDias: hace, estado: est, aMano, contado }
  }
  Object.entries(estado.areas).forEach(([area, a]) => {
    porArea[area] = { area, label: a.label, filas: Object.entries(a.opciones || {}).map(([id, l]) => fila(area, id, l)) }
  })
  Object.keys(estado.usos).forEach(k => {
    const i = k.indexOf(':')
    const area = k.slice(0, i), id = k.slice(i + 1)
    const g = porArea[area] || (porArea[area] = { area, label: area, filas: [] })
    if (!g.filas.some(f => f.id === id)) g.filas.push(fila(area, id, id))
  })
  const orden = { seguido: 0, aMano: 1, poco: 2, hace: 3, nunca: 4 }
  const areas = Object.values(porArea).map(g => ({
    ...g,
    filas: g.filas.sort((a, b) => (orden[a.estado] - orden[b.estado]) || (b.dias - a.dias) || (b.veces - a.veces)),
  })).sort((a, b) => a.label.localeCompare(b.label, 'es'))
  return { desde: estado.desde, diasContando: (diasEntre(estado.desde, hoy) ?? 0) + 1, pausado: estado.pausado, areas }
}

/** El resumen en texto, para copiarlo y pasarlo a mano. Sin plata, sin nombres. */
export function textoDeUso(resumen) {
  const lineas = [`Uso de la app en este dispositivo, desde ${resumen.desde} (${resumen.diasContando} días)`]
  resumen.areas.forEach(g => {
    lineas.push('', `${g.label}:`)
    g.filas.forEach(f => lineas.push(
      `  ${ESTADOS_USO[f.estado].icono} ${f.label}: ${f.veces} ${f.veces === 1 ? 'vez' : 'veces'}, ${f.dias} ${f.dias === 1 ? 'día' : 'días'}${f.ultima ? `, última ${f.ultima}` : ''}${f.estado === 'aMano' ? ' (la uso: marcada a mano)' : ''}`))
  })
  return lineas.join('\n')
}
