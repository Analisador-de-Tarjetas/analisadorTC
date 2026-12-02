// src/services/categoriasService.js
// Categorías compartidas a nivel hogar.
// Las DEFAULT pueden editarse en label/icono pero conservan el "value" interno.
// Los overrides se guardan en la colección categoriasOverrides.

import {
  collection, addDoc, updateDoc, doc, getDocs, query, where, serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase'
// v2.441.0: limpieza + bitácora en cada escritura
import { crearDoc, editarDoc, borrarDoc, limpiar } from './escribir'

const describeCategoria = (c) => [c?.icono, c?.label || c?.value].filter(Boolean).join(' ') || 'una categoría'

const COLLECTION   = 'categorias'
const OVERRIDES    = 'categoriasOverrides'

// v2.99.0: `direccion` marca si la categoría es de gasto o de ingreso.
//   'egreso' (default) · 'ingreso' · 'ambos' (sirve para las dos cosas)
export const CATEGORIAS_DEFAULT = [
  { value: 'supermercado',    nombre: 'Supermercado',       icono: '🛒', direccion: 'egreso',  isDefault: true },
  { value: 'restaurante',     nombre: 'Restaurantes y bares', icono: '🍽️', direccion: 'egreso',  isDefault: true },
  // v2.833.0: Panadería se partió en DOS categorías reales (Hogar / Trabajo).
  // La genérica queda `historica`: sigue para leer lo viejo, no se ofrece al
  // cargar. Las nuevas heredan el bloque que Panadería tenga en el hogar. Quién
  // decide cuál va: utils/categoriasDivididas.js (nunca la finalidad).
  { value: 'panaderia',       nombre: 'Panadería',          icono: '🥖', direccion: 'egreso',  isDefault: true, historica: true },
  { value: 'panaderia_hogar', nombre: 'Panadería / Hogar',  icono: '🥖', direccion: 'egreso',  isDefault: true, historica: true, heredaBloqueDe: 'panaderia' },
  { value: 'panaderia_trabajo', nombre: 'Panadería / Trabajo', icono: '💼', direccion: 'egreso', isDefault: true, historica: true, heredaBloqueDe: 'panaderia' },
  { value: 'servicios',       nombre: 'Servicios (luz, gas, internet, celular)',          icono: '💡', direccion: 'egreso',  isDefault: true },
  { value: 'rendimientos',    nombre: 'Rendimientos',       icono: '💰', direccion: 'ingreso', isDefault: true, historica: true },
  { value: 'reintegros',      nombre: 'Reintegros',         icono: '↩️', direccion: 'ingreso', isDefault: true },
  { value: 'transporte',      nombre: 'Transporte y combustible',         icono: '🚗', direccion: 'egreso',  isDefault: true },
  { value: 'salud',           nombre: 'Salud y farmacia',              icono: '🏥', direccion: 'egreso',  isDefault: true },
  // v2.180.0: el colegio son tres gastos de naturaleza distinta y mezclarlos
  // arruina la comparación entre meses. La cuota es fija y previsible; el día a
  // día es lo único que se puede regular; los eventos son puntuales y grandes.
  { value: 'educacion',       nombre: 'Educación', icono: '🎓', direccion: 'egreso',  isDefault: true },
  { value: 'colegio',         nombre: 'Colegio (día a día)', icono: '🎒', direccion: 'egreso',  isDefault: true, historica: true },
  { value: 'colegio_eventos', nombre: 'Eventos del cole',   icono: '🎉', direccion: 'egreso',  isDefault: true, historica: true },
  // v2.180.0: la retención de IIBB ya escribía esta categoría, pero no existía:
  // esos movimientos quedaban con una categoría fantasma, sin nombre.
  { value: 'impuestos',       nombre: 'Impuestos y tasas',          icono: '🧾', direccion: 'egreso',  isDefault: true },
  { value: 'ropa',            nombre: 'Ropa y calzado',     icono: '👕', direccion: 'egreso',  isDefault: true },
  { value: 'electronica',     nombre: 'Tecnología y electro',        icono: '📱', direccion: 'egreso',  isDefault: true },
  { value: 'transferencia',   nombre: 'Transferencia',      icono: '💸', direccion: 'ambos',   isDefault: true, historica: true },
  // v2.263.0: acá van las recargas, las refinanciaciones (Pago FLEX) y los
  // ajustes. NO son gasto: existen para que no ensucien "Otro", que es donde
  // caían por descarte y hacían que el total de esa categoría no significara nada.
  // v2.676.0: "Interno / Financiero" mezclaba dos cosas. Interno es lo que solo
  // cambió de lugar; el costo de financiarse va en Costo financiero.
  { value: 'interno',         nombre: 'Movimiento interno', icono: '🔁', direccion: 'ambos', isDefault: true, historica: true },
  { value: 'recarga_tarjeta', nombre: 'Recarga con tarjeta', icono: '💳', direccion: 'ambos', isDefault: true, historica: true },
  { value: 'costo_financiero', nombre: 'Costo financiero',  icono: '💸', direccion: 'egreso', isDefault: true },
  { value: 'entretenimiento', nombre: 'Salidas y entretenimiento',    icono: '🎬', direccion: 'egreso',  isDefault: true },
  { value: 'hogar',           nombre: 'Hogar y deco',              icono: '🏠', direccion: 'egreso',  isDefault: true },
  // Analisador: categorías típicas de un resumen de tarjeta (las del Gestor que no aplican quedan
  // `historica`: se siguen leyendo en lo viejo, pero no se ofrecen).
  { value: 'delivery',        nombre: 'Delivery y comida',  icono: '🛵', direccion: 'egreso',  isDefault: true },
  { value: 'suscripciones',   nombre: 'Suscripciones digitales', icono: '📺', direccion: 'egreso', isDefault: true },
  { value: 'viajes',          nombre: 'Viajes y turismo',   icono: '✈️', direccion: 'egreso',  isDefault: true },
  { value: 'deportes',        nombre: 'Deportes y gimnasio', icono: '🏋️', direccion: 'egreso', isDefault: true },
  { value: 'belleza',         nombre: 'Belleza y cuidado personal', icono: '💇', direccion: 'egreso', isDefault: true },
  { value: 'mascotas',        nombre: 'Mascotas',           icono: '🐾', direccion: 'egreso',  isDefault: true },
  { value: 'regalos',         nombre: 'Regalos',            icono: '🎁', direccion: 'egreso',  isDefault: true },
  { value: 'seguros',         nombre: 'Seguros',            icono: '🛡️', direccion: 'egreso',  isDefault: true },
  { value: 'otro',            nombre: 'Otro',               icono: '📌', direccion: 'ambos',   isDefault: true },
]

// ─── Overrides para categorías default ──────────────────────────────────────

export async function obtenerOverrides(hogarId) {
  const q = query(collection(db, OVERRIDES), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  const map = {}
  snapshot.docs.forEach(d => {
    const data = d.data()
    map[data.categoriaValue] = { id: d.id, ...data }
  })
  return map
}

export async function guardarOverride(hogarId, categoriaValue, datos) {
  // Buscar si ya existe override para esta categoría
  const q = query(
    collection(db, OVERRIDES),
    where('hogarId', '==', hogarId),
    where('categoriaValue', '==', categoriaValue)
  )
  const snapshot = await getDocs(q)

  // Solo escribimos los campos presentes (no pisar con undefined)
  const campos = {}
  if (datos.nombre    !== undefined) campos.nombre    = datos.nombre
  if (datos.icono     !== undefined) campos.icono     = datos.icono
  if (datos.direccion !== undefined) campos.direccion = datos.direccion
  if (datos.oculta    !== undefined) campos.oculta    = datos.oculta
  // v2.264.0: faltaba, así que cambiar el bloque de una categoría
  // PREDETERMINADA se guardaba... a ningún lado. La pantalla decía "actualizado"
  // y al recargar volvía al bloque de siempre.
  if (datos.grupo     !== undefined) campos.grupo     = datos.grupo
  // v2.519.0: el tope mensual. Esta lista blanca ya se comió un campo en
  // silencio una vez (`grupo`, v2.264.0): la pantalla decía "actualizado" y el
  // dato no llegaba a ningún lado. Hay una prueba que la vigila.
  if (datos.tope      !== undefined) campos.tope      = Number(datos.tope) || 0
  // v2.520.0: y el mapa de topes por mes. `limpiar` saca los undefined, pero
  // un mes borrado tiene que poder desaparecer: por eso viaja el mapa entero.
  if (datos.topes     !== undefined) campos.topes     = datos.topes || {}
  // v2.552.0: y el tope SEMANAL, con la misma forma: el de siempre y el mapa
  // por semana. Es la cuarta vez que un campo nuevo tiene que acordarse de
  // entrar en esta lista blanca (grupo, tope, topes): la prueba de abajo la
  // vigila para que la quinta no se pierda en silencio.
  if (datos.topeSemana !== undefined) campos.topeSemana = Number(datos.topeSemana) || 0
  if (datos.semanas    !== undefined) campos.semanas    = datos.semanas || {}

  if (snapshot.empty) {
    // Crear
    await addDoc(collection(db, OVERRIDES), limpiar({
      hogarId,
      categoriaValue,
      ...campos,
      creadoEn:  serverTimestamp(),
    }))
  } else {
    // Actualizar el primero
    const docRef = snapshot.docs[0].ref
    await updateDoc(docRef, limpiar(campos))
  }
}

// ─── Categorías custom ──────────────────────────────────────────────────────

export async function obtenerCategoriasCustom(hogarId) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  return snapshot.docs.map(d => ({ id: d.id, ...d.data(), isDefault: false }))
}

export async function crearCategoria(datos, hogarId, user) {
  const value = `custom_${Date.now()}`
  const id = await crearDoc(COLLECTION, { ...datos, value },
    { hogarId, user, describir: describeCategoria })
  return { id, value }
}

export const actualizarCategoria = (id, datos) =>
  editarDoc(COLLECTION, id, datos, { describir: describeCategoria })

export const eliminarCategoria = (id) =>
  borrarDoc(COLLECTION, id, { describir: describeCategoria })

// ─── Combinar default + custom + overrides ──────────────────────────────────

export async function obtenerTodasCategorias(hogarId) {
  const [custom, overrides] = await Promise.all([
    obtenerCategoriasCustom(hogarId),
    obtenerOverrides(hogarId),
  ])
  return armarCategorias(custom, overrides)
}

/**
 * v2.434.0: EL ARMADO, separado de la lectura.
 *
 * La lista de categorías no está en una colección: se arma juntando los
 * defaults del código con los overrides del hogar (los que renombraste o
 * escondiste) y las que creaste vos. Ese armado estaba pegado adentro de la
 * función que iba a buscar los datos, y por eso Categorías era lo único que no
 * se podía pasar a escucha en vivo: no había manera de rehacer la lista cuando
 * llegaba un cambio sin volver a pedir todo.
 *
 * Ahora es una función pura: entran las dos listas, sale la lista final. La
 * usan el `obtenerTodasCategorias` de siempre y la escucha en vivo, así que las
 * dos arman exactamente lo mismo.
 *
 * @param custom     las categorías propias del hogar
 * @param overrides  { [categoriaValue]: { nombre, icono, oculta, ... } }
 */
export function armarCategorias(custom = [], overrides = {}) {
  // Defaults con overrides aplicados
  const defaultsConOverrides = CATEGORIAS_DEFAULT.map(def => {
    const ov = overrides[def.value]
    // v2.833.0: sin bloque propio, va al bloque de la categoría de la que salió
    const heredado = def.heredaBloqueDe && !ov?.grupo ? overrides[def.heredaBloqueDe]?.grupo : null
    const sufijo = def.historica ? ' (histórica)' : ''
    if (ov) {
      if (ov.oculta) return null // "eliminada" por el usuario
      return {
        ...def,
        nombre:     ov.nombre || def.nombre,
        icono:      ov.icono  || def.icono,
        direccion:  ov.direccion || def.direccion || 'egreso',
        // v2.263.0: el bloque en el que se agrupa. Si no lo tocaste, lo resuelve
        // grupoDeCategoria() con el mapa de defaults.
        ...(ov.grupo ? { grupo: ov.grupo } : heredado ? { grupo: heredado } : {}),
        // v2.519.0: el tope mensual, si se lo pusiste
        ...(Number(ov.tope) > 0 ? { tope: Number(ov.tope) } : {}),
        ...(ov.topes ? { topes: ov.topes } : {}),   // v2.520.0
        ...(Number(ov.topeSemana) > 0 ? { topeSemana: Number(ov.topeSemana) } : {}), // v2.552.0
        ...(ov.semanas ? { semanas: ov.semanas } : {}),                              // v2.552.0
        label:      `${ov.icono || def.icono} ${ov.nombre || def.nombre}${sufijo}`,
        overrideId: ov.id,
      }
    }
    return {
      ...def,
      ...(heredado ? { grupo: heredado } : {}),
      direccion: def.direccion || 'egreso',
      label: `${def.icono} ${def.nombre}${sufijo}`,
    }
  }).filter(Boolean)

  const customs = custom.map(c => ({
    value:     c.value,
    label:     `${c.icono || '📌'} ${c.nombre}`,
    id:        c.id,
    nombre:    c.nombre,
    icono:     c.icono,
    direccion: c.direccion || 'egreso',
    // v2.264.0: esta lista de campos es una lista blanca, y `grupo` no estaba.
    // Se guardaba bien en Firestore pero se descartaba al leerlo, así que el
    // bloque elegido nunca sobrevivía a un refresco.
    ...(c.grupo ? { grupo: c.grupo } : {}),
    ...(Number(c.tope) > 0 ? { tope: Number(c.tope) } : {}),   // v2.519.0
    ...(c.topes ? { topes: c.topes } : {}),                    // v2.520.0
    ...(Number(c.topeSemana) > 0 ? { topeSemana: Number(c.topeSemana) } : {}), // v2.552.0
    ...(c.semanas ? { semanas: c.semanas } : {}),                              // v2.552.0
    isDefault: false,
  }))

  return [...defaultsConOverrides, ...customs]
}

/** Los overrides como mapa, que es la forma en la que los quiere `armarCategorias`. */
export function overridesComoMapa(docs = []) {
  const map = {}
  ;(docs || []).forEach(d => { if (d?.categoriaValue) map[d.categoriaValue] = d })
  return map
}

export async function migrarCategoriasAHogar(uid, hogarId) {
  const q = query(collection(db, COLLECTION), where('uid', '==', uid))
  const snapshot = await getDocs(q)

  const updates = snapshot.docs.map(d => {
    const data = d.data()
    if (data.hogarId) return null
    return updateDoc(doc(db, COLLECTION, d.id), { hogarId }) // escritura-ok: un solo id de texto
  }).filter(Boolean)

  await Promise.all(updates)
  return updates.length
}
