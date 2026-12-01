// src/utils/memoriaCategoria.js
//
// v2.924.0: 🏷️ MEMORIA DE CATEGORÍA DE LOS SERVICIOS.
//
// "Pago el departamento y me lo pone como un servicio; pago las retenciones de
// Ingresos Brutos y también." Un servicio nace con `categoria: 'servicios'`
// (lo escribe el alta, no una persona) y esa categoría mandaba en TODAS las
// puertas —pagar, la foto, la carga manual—, aunque cada pago se corrigiera a
// mano después. Corregir no enseñaba nada.
//
// Ahora la categoría del pago de un servicio sale de UNA regla, en este orden:
//   📌 definida por vos   `servicio.categoriaFijada`, o una categoría distinta
//                         de la genérica elegida al editar el servicio
//   🧠 aprendida          lo que vos elegiste en los últimos pagos
//   ⛽ combustible        un servicio de nafta, sin otra decisión
//   💡 genérica           'servicios'
//
// ⚠️ La genérica NO vota: es lo que pone la app cuando nadie eligió, así que
// diez pagos guardados como "Servicios" no dicen nada de lo que es.
// ⚠️ Lo aprendido no se guarda: se deduce de los pagos (como la memoria de
// finalidad). Se guarda SOLO lo que fijás vos, en el servicio.
// Funciones puras: no escriben.
import { esServicioNafta } from './nafta'

export const CATEGORIA_GENERICA_SERVICIO = 'servicios'

/** Cuántos pagos recientes se miran y cuántos tienen que coincidir. */
export const UMBRALES_MEMORIA_CATEGORIA = { ultimos: 6, minimo: 2, pct: 0.6 }

const ORIGENES = {
  fijada:      { icono: '📌', texto: 'Definida por vos' },
  aprendida:   { icono: '🧠', texto: 'Aprendida de tus pagos' },
  combustible: { icono: '⛽', texto: 'Es de combustible' },
  generica:    { icono: '💡', texto: 'Genérica: nadie la eligió' },
}
export const origenDeCategoria = (id) => ORIGENES[id] || ORIGENES.generica

const categoriaUtil = (v) => {
  const c = String(v || '').trim()
  return c && c !== 'otro' ? c : null
}
const ordenPago = (c) => `${c.fecha || ''} ${c.hora || ''}`

/** Los pagos del servicio, del más nuevo al más viejo. */
export function pagosDelServicio(servicio, comprobantes = []) {
  if (!servicio?.id) return []
  return (comprobantes || [])
    .filter(c => c && c.servicio_id === servicio.id)
    .sort((a, b) => ordenPago(b).localeCompare(ordenPago(a)))
}

/**
 * Lo que dicen los últimos pagos: la categoría que vos elegiste, si alguna
 * gana. `null` si no hay evidencia suficiente.
 *
 * Se aprende con: los DOS pagos más recientes en la misma categoría propia
 * (acabás de corregirlos), o ≥2 y ≥60% de los últimos 6.
 */
export function categoriaAprendidaDeServicio(servicio, comprobantes = [], { umbrales = UMBRALES_MEMORIA_CATEGORIA } = {}) {
  const ultimos = pagosDelServicio(servicio, comprobantes).slice(0, umbrales.ultimos)
  const cats = ultimos.map(c => categoriaUtil(c.categoria)).filter(Boolean)
  if (!cats.length) return null
  const votos = new Map()
  cats.forEach(c => { if (c !== CATEGORIA_GENERICA_SERVICIO) votos.set(c, (votos.get(c) || 0) + 1) })
  if (!votos.size) return null
  const [categoria, veces] = [...votos.entries()].sort((a, b) => b[1] - a[1])[0]
  const recientes = cats[0] === cats[1] && cats[0] !== CATEGORIA_GENERICA_SERVICIO ? cats[0] : null
  if (recientes) {
    let seguidos = 0
    while (seguidos < cats.length && cats[seguidos] === recientes) seguidos++
    return { categoria: recientes, veces: votos.get(recientes), seguidos, total: cats.length, por: 'recientes' }
  }
  if (veces >= umbrales.minimo && veces / cats.length >= umbrales.pct) {
    return { categoria, veces, total: cats.length, por: 'mayoria' }
  }
  return null
}

/** ¿La categoría del servicio la decidió una persona? */
export function categoriaFijadaDeServicio(servicio) {
  const c = categoriaUtil(servicio?.categoria)
  if (servicio?.categoriaFijada && c) return c
  return c && c !== CATEGORIA_GENERICA_SERVICIO ? c : null
}

/**
 * LA categoría con la que se guarda el pago de un servicio, y de dónde sale.
 * @param categorias las del hogar (para encontrar la de combustible)
 * @param comprobantes los movimientos (para aprender de los pagos)
 * @returns { categoria, origen, aprendida }
 */
export function categoriaDeServicio(servicio, { categorias = [], comprobantes = [], categoriaDeCombustible = null } = {}) {
  const fijada = categoriaFijadaDeServicio(servicio)
  const aprendida = categoriaAprendidaDeServicio(servicio, comprobantes)
  if (fijada) return { categoria: fijada, origen: 'fijada', aprendida }
  if (aprendida) return { categoria: aprendida.categoria, origen: 'aprendida', aprendida }
  if (esServicioNafta(servicio)) {
    const comb = categoriaDeCombustible ? categoriaDeCombustible(categorias) : null
    return { categoria: comb || 'transporte', origen: 'combustible', aprendida: null }
  }
  return { categoria: CATEGORIA_GENERICA_SERVICIO, origen: 'generica', aprendida: null }
}

/** "Tus últimos 2 pagos" / "4 de tus últimos 6 pagos". */
export function textoDeAprendida(a) {
  if (!a) return ''
  if (a.por === 'recientes') return `tus últimos ${a.seguidos} pagos`
  return `${a.veces} de tus últimos ${a.total} pagos`
}

/**
 * La memoria de TODOS los servicios, para la pantalla.
 * Cada fila: la regla actual, de dónde sale, qué dicen los pagos y si
 * los pagos contradicen lo definido (`discrepa`).
 */
export function memoriaDeServicios(servicios = [], { categorias = [], comprobantes = [], categoriaDeCombustible = null } = {}) {
  return (servicios || []).filter(s => s && s.activo !== false).map(s => {
    const regla = categoriaDeServicio(s, { categorias, comprobantes, categoriaDeCombustible })
    const pagos = pagosDelServicio(s, comprobantes)
    const conteo = new Map()
    pagos.forEach(c => { const k = categoriaUtil(c.categoria); if (k) conteo.set(k, (conteo.get(k) || 0) + 1) })
    const distribucion = [...conteo.entries()].map(([categoria, veces]) => ({ categoria, veces }))
      .sort((a, b) => b.veces - a.veces)
    const distintos = pagos.filter(c => categoriaUtil(c.categoria) !== regla.categoria)
    const discrepa = regla.origen === 'fijada' && regla.aprendida && regla.aprendida.categoria !== regla.categoria
      ? regla.aprendida : null
    return {
      id: s.id, nombre: s.nombre || 'Servicio', icono: s.icono || '🧾', servicio: s,
      ...regla, pagos: pagos.length, distribucion, distintos, discrepa,
    }
  })
}

/** Los números de arriba de la pantalla. */
export function resumenMemoriaServicios(filas = []) {
  const n = (o) => filas.filter(f => f.origen === o).length
  return { total: filas.length, fijadas: n('fijada'), aprendidas: n('aprendida'),
           genericas: n('generica') + n('combustible'), discrepan: filas.filter(f => f.discrepa).length }
}

/** Lo que se escribe en el servicio al fijar (o soltar) su categoría. */
export function cambioDeCategoriaFijada(categoria) {
  return categoria
    ? { categoria, categoriaFijada: true }
    : { categoria: CATEGORIA_GENERICA_SERVICIO, categoriaFijada: false }
}
