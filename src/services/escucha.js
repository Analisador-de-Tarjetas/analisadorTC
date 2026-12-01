// src/services/escucha.js
//
// v2.432.0: ESCUCHAR LOS CAMBIOS EN VIVO, en vez de ir a buscarlos.
//
// Cómo venía funcionando y por qué había que recargar la página:
//
//   La app leía con `getDocs`, que es una foto: pide los documentos UNA vez y
//   se queda con eso. Los datos se volvían a pedir solo en dos momentos — al
//   abrir la app, y después de que ESE MISMO dispositivo guardara algo. Un
//   cambio hecho en el teléfono no tenía manera de llegar a la compu: nadie
//   estaba preguntando.
//
// Lo que hace esto:
//
//   `onSnapshot` no es una foto, es una suscripción. Firestore deja una
//   conexión abierta y EMPUJA los cambios apenas pasan, vengan de donde
//   vengan. Es una función de la base que ya estaba paga y sin usar.
//
// Y sale MÁS BARATO, que es lo contrapuesto a lo que uno esperaría:
//
//   Firestore cobra por documento leído. Con `getDocs`, cada vez que guardabas
//   algo se releía la colección ENTERA para refrescar la pantalla: con 3.000
//   comprobantes, un movimiento nuevo costaba 3.000 lecturas. Con `onSnapshot`
//   la lectura completa pasa una sola vez al conectarse, y después solo se
//   cobran los documentos que efectivamente cambiaron: un movimiento nuevo
//   cuesta 1.
//
// Detalles que importan:
//
//   · Todas las escuchas viajan por UNA sola conexión, no una por colección.
//   · Con la caché local (v2.241.0) el primer snapshot sale del disco al
//     instante y después llega el del servidor: la pantalla no parpadea.
//   · Un cambio propio se ve ANTES de que el servidor conteste
//     (`hasPendingWrites`), así que guardar se siente inmediato aunque la
//     conexión esté lenta.
//   · Hay que cortar la escucha al desmontar o queda colgada consumiendo.

import { collection, query, where, onSnapshot, doc } from 'firebase/firestore'
import { db } from '../firebase'
import { registrarCarga, estadoFusible } from '../utils/fusibleLecturas' // v2.728.0
import { anotarCargaDelDispositivo } from './dispositivosService'       // v2.728.0

// ─── v2.728.0: EL FUSIBLE (ver utils/fusibleLecturas.js) ───
// Una CARGA COMPLETA = la primera respuesta del servidor de la colección más
// grande. Se cuenta una por carga de la app, no una por colección.
const COLECCION_TESTIGO = 'comprobantes'
// En las pruebas cada test monta la app entera: contaría cargas que no existen
// y escribiría un registro que ningún test espera. Se prende a mano con
// `globalThis.__contarCargas = true`.
const contarCargas = () => import.meta.env?.MODE !== 'test' || globalThis.__contarCargas === true
let hogarActual = null
const oyentesFusible = new Set()
/** @returns función para desuscribirse. Avisa cuando el fusible salta. */
export function alSaltarElFusible(fn) { oyentesFusible.add(fn); return () => oyentesFusible.delete(fn) }

function anotarCargaCompleta() {
  if (!contarCargas()) return
  const { salto } = registrarCarga()
  anotarCargaDelDispositivo(hogarActual)
  if (salto) oyentesFusible.forEach(fn => { try { fn(estadoFusible()) } catch { /* nunca romper */ } })
}

// ─── v2.551.0: EL CONTADOR DE LECTURAS ───────────────────────────────────────
//
// El plan gratuito de Firestore corta a las 50.000 lecturas por día —y el
// 2026-09-09 se llegó, con la app entera rechazando escrituras—. Antes de
// tocar nada hay que saber QUÉ las consume: cuántos documentos baja cada
// colección al conectarse y cuántos llegan después.
//
// Firestore cobra por DOCUMENTO leído, así que esto cuenta documentos, no
// consultas. Y separa lo que salió de la caché del disco (no se cobra) de lo
// que vino del servidor (sí), que es la diferencia que decide todo.
//
// ⚠️ Es una cuenta de ESTA sesión y del lado del cliente: sirve para comparar
// antes y después de una optimización, no para auditar la factura. El número
// de verdad está en Firebase Console → Firestore → Uso.
const lecturas = {}

const anotar = (coleccion, docs, deCache, esPrimero) => {
  const l = lecturas[coleccion] || (lecturas[coleccion] = {
    inicial: 0, cambios: 0, deCache: 0, delServidor: 0, snapshots: 0,
  })
  l.snapshots += 1
  if (esPrimero) l.inicial += docs
  else l.cambios += docs
  if (deCache) l.deCache += docs
  else l.delServidor += docs
}

// ─── v2.713.0: LO QUE PUEDE HABERSE COBRADO HOY, EN ESTE DISPOSITIVO ───────
//
// El contador de arriba mide documentos que LLEGAN, y se queda corto: cuando una
// escucha se reabre (al abrir la app, o al volver después de más de 30 minutos
// con la app en segundo plano) Firestore puede cobrar la consulta ENTERA aunque
// al teléfono solo le lleguen los cambios. Eso no se ve desde acá.
//
// Así que se lleva la cuenta del PEOR CASO, por día y guardada en el teléfono:
//   · cada vez que una escucha recibe su primera respuesta del servidor, se
//     suma el tamaño entero de esa colección;
//   · cada vuelta a la app después de +30 minutos, lo mismo para todas.
// Es un techo, no la factura. Sirve para ver qué patrón se come la cuota.
const KEY_DIA = 'gf_lecturas_dia'
const MEDIA_HORA = 30 * 60 * 1000
const tamanos = {}
const hoyLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function leerDia() {
  try {
    const x = JSON.parse(localStorage.getItem(KEY_DIA) || 'null')
    if (x?.fecha === hoyLocal()) return x
  } catch { /* sin storage */ }
  return { fecha: hoyLocal(), estimado: 0, conexiones: 0, vueltas: 0 }
}
function sumarDia(docs, campo) {
  const d = leerDia()
  d.estimado += docs
  d[campo] += 1
  try { localStorage.setItem(KEY_DIA, JSON.stringify(d)) } catch { /* sin storage */ }
}
/** El peor caso de hoy en este dispositivo: { fecha, estimado, conexiones, vueltas } */
export const lecturasDelDia = () => leerDia()

if (typeof document !== 'undefined') {
  let oculto = null
  document.addEventListener('visibilitychange', () => {
    // ⚠️ Solo CUENTA: jamás releer desde acá (ver check-lecturas.mjs)
    if (document.visibilityState === 'hidden') { oculto = Date.now(); return }
    if (oculto && Date.now() - oculto > MEDIA_HORA) {
      const total = Object.values(tamanos).reduce((a, n) => a + n, 0)
      if (total > 0) sumarDia(total, 'vueltas')
      // v2.728.0: volver después de +30 min Firestore lo cobra como carga entera
      if (total > 0 && !estadoFusible().activo) anotarCargaCompleta()
    }
    oculto = null
  })
}

/** Lo leído en esta sesión, por colección y en total. */
export function lecturasDeLaSesion() {
  const filas = Object.entries(lecturas)
    .map(([coleccion, l]) => ({ coleccion, ...l, total: l.inicial + l.cambios }))
    .sort((a, b) => b.total - a.total)
  return {
    filas,
    total: filas.reduce((s, f) => s + f.total, 0),
    delServidor: filas.reduce((s, f) => s + f.delServidor, 0),
    deCache: filas.reduce((s, f) => s + f.deCache, 0),
  }
}

// ── v2.436.0: avisar que ENTRÓ un cambio ──────────────────────────────────
//
// Con los datos actualizándose solos aparece un problema nuevo: los números
// cambian delante tuyo sin que hayas tocado nada, y eso desconcierta más de lo
// que ayuda si no se explica. Un cartelito de un segundo alcanza para que se
// entienda que llegó algo de afuera y no que la app hizo cualquier cosa.
//
// Es un bus mínimo a propósito: un contexto de React obligaría a envolver la
// app en otro provider y a que cada escucha lo consuma, cuando lo único que
// hace falta es "pasó algo, avisá".
const oyentes = new Set()

/** @returns función para desuscribirse */
export function alLlegarUnCambio(fn) {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

function avisar(coleccion, propios) {
  oyentes.forEach(fn => { try { fn({ coleccion, propios }) } catch { /* nunca romper la escucha */ } })
}

/**
 * Escucha una colección del hogar.
 *
 * @param coleccion  nombre de la colección
 * @param hogarId
 * @param onDatos    (docs, meta) => void — meta: { deCache, propios }
 * @param opts.ordenar  comparador; se aplica acá para que el orden sea el mismo
 *                      que traía el `obtenerX` de siempre
 * @param opts.onError
 * @returns función para cortar la escucha
 */
export function escucharDelHogar(coleccion, hogarId, onDatos, opts = {}) {
  if (!hogarId) return () => {}
  hogarActual = hogarId
  const q = query(collection(db, coleccion), where('hogarId', '==', hogarId))
  // ⚠️ v2.728.0: con el fusible saltado, escucha SOLO el disco — no se cobra.
  // Los datos son los de la última sincronización; lo que se guarde igual sube.
  const pausado = contarCargas() && estadoFusible().activo
  // El primer snapshot es la carga inicial, no un cambio: avisar de eso sería
  // mostrar el cartel cada vez que entrás a una pantalla.
  let primero = true
  let primeroDelServidor = true
  return onSnapshot(q, pausado ? { source: 'cache' } : {},
    (snap) => {
      tamanos[coleccion] = snap.size
      if (primeroDelServidor && !snap.metadata.fromCache) {
        primeroDelServidor = false
        sumarDia(snap.size, 'conexiones')
        if (coleccion === COLECCION_TESTIGO) anotarCargaCompleta()
      }
      let docs = snap.docs.map(d => ({ id: d.id, ...d.data() }))
      if (opts.ordenar) docs = docs.sort(opts.ordenar)
      const cambios = snap.docChanges().length
      // v2.551.0: el primer snapshot trae la colección entera; los siguientes,
      // solo lo que cambió. Eso es exactamente lo que cobra Firestore.
      anotar(coleccion, primero ? snap.docs.length : cambios,
             snap.metadata.fromCache, primero)
      if (!primero && cambios > 0) {
        avisar(coleccion, snap.metadata.hasPendingWrites)
      }
      primero = false
      onDatos(docs, {
        deCache: snap.metadata.fromCache,
        // Un cambio nuestro que todavía no confirmó el servidor. Firestore ya
        // lo muestra igual, por eso guardar se siente instantáneo.
        propios: snap.metadata.hasPendingWrites,
      })
    },
    (err) => {
      console.error(`Error escuchando ${coleccion}:`, err)
      opts.onError?.(err)
    })
}

/**
 * v2.895.0: escucha UN documento (el del hogar). Misma contabilidad y mismo
 * fusible que las colecciones: con el fusible saltado escucha solo el disco.
 *
 * @param onDatos  (datos | null, meta) => void — null = el documento NO existe
 *                 según el SERVIDOR. Un "no existe" que sale de la caché no se
 *                 entrega: el primer arranque en un teléfono sin copia diría
 *                 que no tenés hogar.
 *                 meta: { deCache, propios }
 * @param opts.onError
 * @returns función para cortar la escucha
 */
export function escucharDocumento(coleccion, id, onDatos, opts = {}) {
  if (!id) return () => {}
  const pausado = contarCargas() && estadoFusible().activo
  let primero = true
  let primeroDelServidor = true
  return onSnapshot(doc(db, coleccion, id), pausado ? { source: 'cache' } : {},
    (snap) => {
      const deCache = !!snap.metadata?.fromCache
      const propios = !!snap.metadata?.hasPendingWrites
      const existe = snap.exists()
      tamanos[coleccion] = existe ? 1 : 0
      if (primeroDelServidor && !deCache) { primeroDelServidor = false; sumarDia(1, 'conexiones') }
      anotar(coleccion, existe ? 1 : 0, deCache, primero)
      if (!existe && deCache) return
      if (!primero) avisar(coleccion, propios)
      primero = false
      onDatos(existe ? { id: snap.id, ...snap.data() } : null, { deCache, propios })
    },
    (err) => {
      console.error(`Error escuchando ${coleccion}/${id}:`, err)
      opts.onError?.(err)
    })
}

/**
 * Varias colecciones de una, con UNA función para cortarlas todas.
 *
 * `listo` avisa cuando llegó el primer snapshot de cada una: es lo que apaga el
 * spinner de la primera carga sin tener que adivinar cuánto tarda.
 *
 * @param specs [{ coleccion, onDatos, ordenar }]
 * @returns () => void
 */
export function escucharVarias(hogarId, specs = [], { onError, onListo } = {}) {
  if (!hogarId) { onListo?.(); return () => {} }

  const faltan = new Set(specs.map(s => s.coleccion))
  const avisarSiLlegaron = (coleccion) => {
    if (!faltan.delete(coleccion)) return
    if (faltan.size === 0) onListo?.()
  }

  const cortar = specs.map(s => escucharDelHogar(s.coleccion, hogarId, (docs, meta) => {
    s.onDatos(docs, meta)
    avisarSiLlegaron(s.coleccion)
  }, {
    ordenar: s.ordenar,
    onError: (err) => { avisarSiLlegaron(s.coleccion); onError?.(err) },
  }))

  return () => cortar.forEach(f => f())
}
