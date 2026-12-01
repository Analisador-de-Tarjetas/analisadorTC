// src/services/comprobantesService.js
import { partesACopiar, copiasParaGuardar } from '../utils/copiarMovimiento' // v2.888.0
import {
  collection, addDoc, setDoc, updateDoc, deleteDoc,
  doc, getDocs, query, where, writeBatch,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase'
import { getDoc } from 'firebase/firestore'
import { fechaReal } from '../utils/flujo'
import { vaACategoriaInterna, categoriaInternaDe } from '../utils/gastoReal' // v2.340.0 · v2.676.0
// v2.334.0: bitácora — cada alta, edición y borrado queda anotado
import { registrar, auditarEdicion, auditarBorrado } from './bitacoraService'
import { limpiar } from './escribir' // v2.441.0
import { entraConRetencion, retencionQueCorresponde, comprobanteDeRetencion } from '../utils/retencionesIIBB' // v2.982.0
import { comprobanteEnMemoria, otrasPartesDe, movimientosEnMemoria, otrasPatasDeCambio, impuestosDelPago } from './ticketsEnMemoria' // v2.869.0 · v2.888.0 · v2.930.0 · v2.994.0
import { cambiosDelTicket } from '../utils/divisionCategorias' // v2.869.0
import { cambiosParaLaOtraPata } from '../utils/edicionCambio' // v2.962.0
import { hoyISO } from '../utils/fechas' // v2.440.0

const COLLECTION = 'comprobantes'

// v2.334.0: cómo se nombra un movimiento en la bitácora, para que el renglón
// se entienda sin abrirlo: "$12.500 · Carrefour · 2026-08-20"
const describirComp = (c) => {
  if (!c) return 'movimiento'
  const monto = Number(c.monto) || 0
  const quien = c.nombre_real || c.receptor || c.emisor || c.concepto || 'movimiento'
  return `${monto ? '$' + monto.toLocaleString('es-AR') + ' · ' : ''}${String(quien).slice(0, 40)}${c.fecha ? ' · ' + c.fecha : ''}`
}

// v2.90.0: duplicar un movimiento como uno NUEVO.
// No copia vínculos internos (recargas enlazadas, retenciones, adjuntos):
// duplicarlos rompería la contabilidad o compartiría el archivo.
/**
 * v2.888.0: copia un movimiento —y si es un ticket o un pago entre dos
 * cuentas, TODAS sus partes, con un id nuevo— en la fecha elegida.
 * Sin fecha, hoy. Devuelve la primera copia (la que se abre en el editor).
 */
export async function duplicarComprobante(comp, hogarId, user, { fecha = hoyISO(), hora = null } = {}) {
  const partes = partesACopiar(comp, movimientosEnMemoria())
  const copias = copiasParaGuardar(partes, {
    fecha, hora: hora ?? (fecha === hoyISO() ? new Date().toTimeString().slice(0, 5) : ''),
  })
  const ids = []
  for (const c of copias) ids.push(await guardarComprobante(c, hogarId, user))
  return { id: ids[0], datos: copias[0], ids, cantidad: copias.length }
}

/**
 * v2.180.0: mueve TODOS los movimientos de una categoría a otra.
 * Es lo que hace posible limpiar la lista de categorías: sin esto, borrar una
 * con 30 movimientos los dejaba huérfanos apuntando a algo que ya no existe
 * (o había que recategorizarlos de a uno).
 * Firestore admite 500 operaciones por lote, así que va de a 400.
 * @returns cantidad de movimientos reasignados
 */
/**
 * v2.263.0: manda a la categoría "Interno / Financiero" los movimientos que no
 * son un gasto pero venían cayendo en cualquier categoría (casi siempre "Otro")
 * e inflaban su total: las dos patas de cada recarga, los planes de Pago FLEX y
 * los ajustes de saldo.
 *
 * `esInterno(comprobante)` se inyecta para no duplicar el criterio.
 */
export async function moverAInterno(hogarId, esInterno, destino = 'interno') {
  if (!hogarId) return 0
  // v2.676.0: el destino puede depender del movimiento (las recargas van a
  // 💳 Recarga con tarjeta, lo demás a Interno)
  const destinoDe = typeof destino === 'function' ? destino : () => destino
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  const docs = snapshot.docs.filter(d => {
    const c = { id: d.id, ...d.data() }
    return (c.categoria || 'otro') !== destinoDe(c) && esInterno(c)
  })
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db)
    docs.slice(i, i + 400).forEach(d => {
      batch.update(d.ref, { categoria: destinoDe({ id: d.id, ...d.data() }), actualizadoEn: serverTimestamp() })
    })
    await batch.commit()
  }
  // v2.334.0: un cambio masivo se anota como UN renglón, no 300
  if (docs.length) registrar({ coleccion: COLLECTION, accion: 'lote', hogarId,
    resumen: `Mandó ${docs.length} movimientos a ${typeof destino === 'function' ? 'su categoría interna' : `la categoría "${destino}"`}` })
  return docs.length
}

export async function reasignarCategoria(hogarId, desde, hacia) {
  if (!hogarId || !desde || !hacia || desde === hacia) return 0
  // Se consulta solo por hogar y se filtra acá, igual que obtenerComprobantes:
  // así no hace falta un índice compuesto en Firestore.
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  // Un movimiento sin categoría se muestra como "otro", así que al fusionar
  // "otro" también entran los que nunca tuvieron ninguna.
  const docs = snapshot.docs.filter(d => (d.data().categoria || 'otro') === desde)
  for (let i = 0; i < docs.length; i += 400) {
    const batch = writeBatch(db)
    docs.slice(i, i + 400).forEach(d => {
      batch.update(d.ref, { categoria: hacia, actualizadoEn: serverTimestamp() })
    })
    await batch.commit()
  }
  if (docs.length) registrar({ coleccion: COLLECTION, accion: 'lote', hogarId,   // v2.334.0
    resumen: `Cambió ${docs.length} movimientos de la categoría "${desde}" a "${hacia}"` })
  return docs.length
}

/**
 * @param opts.esperarServidor  false = el id se arma antes y la escritura NO se
 *        espera (v2.757.0, para el súper sin señal: queda en el teléfono y sube
 *        sola). Un error que llegue después va a `opts.onError`. Por defecto se
 *        espera, como siempre.
 */
// v3.9.0: el id que le tocó a cada objeto guardado. Las puertas de carga le
// pasan a `onComprobanteGuardado` el MISMO objeto que guardaron (sin id): con
// esto se sabe qué movimiento asociar a un evento sin tocar las cinco puertas.
const idsGuardados = new WeakMap()
const patasPorDivision = new Map()
/** El id con que se guardó este objeto (o el suyo, si ya lo trae). */
export const idGuardado = (obj) => obj?.id || (obj && typeof obj === 'object' ? idsGuardados.get(obj) : null) || null
/** v3.9.0: las patas de un ticket dividido que se guardaron en esta sesión. */
export const patasGuardadasDe = (divisionId) => patasPorDivision.get(divisionId) || []

export async function guardarComprobante(datos, hogarId, user, { esperarServidor = true, onError } = {}) {
  const original = datos // v3.9.0: la clave de `idsGuardados`
  // v2.340.0: las recargas, los ajustes de saldo y los planes de refinanciación
  // NACEN en "Interno / Financiero".
  //
  // La categoría existe desde la v2.263.0 y hasta ahora había que mandarlos ahí
  // a mano, con el botón de limpieza de Categorías: cada recarga nueva volvía a
  // nacer en "Otro" (estaba escrito así, tal cual, en el modal de recarga) y
  // ensuciaba el total de esa categoría otra vez.
  //
  // Se resuelve en el ÚNICO lugar por donde pasan todos los movimientos, y no
  // en cada pantalla que los crea: así el que se agregue mañana también entra
  // bien sin que nadie se acuerde de esto.
  // v2.676.0: las recargas nacen en 💳 Recarga con tarjeta, no en "Interno":
  // "Interno / Financiero" mezclaba lo que no es gasto con lo que cuesta.
  if (vaACategoriaInterna(datos) && (!datos.categoria || datos.categoria === 'otro')) {
    datos = { ...datos, categoria: categoriaInternaDe(datos) }
  }

  // v2.397.0: campo de control, no de datos. Dice a qué mes tiene que ir la
  // RETENCIÓN que este movimiento va a generar, sin imputar el movimiento en sí.
  // Se saca antes de guardar: en la transferencia no significa nada.
  const { imputar_retencion_a: retencionAlMes, ...aGuardar } = datos

  const creadoPorInfo = {
    nombre:   user.displayName || user.email,
    email:    user.email,
    photoURL: user.photoURL || null,
  }
  const fila = {
    ...aGuardar,
    hogarId,
    creadoPor:     user.uid,
    creadoPorInfo,
    creadoEn:      serverTimestamp(),
    actualizadoEn: serverTimestamp(),
  }
  let docRef
  if (esperarServidor) {
    docRef = await addDoc(collection(db, COLLECTION), fila) // escritura-ok: `aGuardar` ya pasó por limpiarParaFirestore
  } else {
    // v2.757.0: sin señal el id no llega hasta que vuelve la conexión; se arma acá
    docRef = doc(collection(db, COLLECTION))
    setDoc(docRef, fila).catch(e => { console.error('[comprobante] no se pudo subir:', e); onError?.(e) }) // escritura-ok: `aGuardar` ya pasó por limpiarParaFirestore
  }

  // Retención automática de Ingresos Brutos:
  // si la cuenta destino tiene el check activado y esto es una transferencia
  // RECIBIDA (no interna, no rendimiento), generamos un egreso por el %.
  try {
    // Retención: el banco cobra IIBB por CADA transferencia entrante a la cuenta
    // marcada, sea de afuera o de otra cuenta propia (ARCA no distingue).
    // Excluye: rendimientos, ajustes, la propia retención.
    // Para transferencias INTERNAS: el ModalTransferir crea DOS comprobantes
    // (uno enviado, uno recibido). Solo el recibido dispara la retención.
    // v2.982.0: la regla vive en utils/retencionesIIBB.js — la misma que usa el
    // reporte del F.611/A para encontrar los ingresos que quedaron sin la suya.
    // Primero lo que no necesita la cuenta: así no se lee la cuenta de balde.
    if (entraConRetencion(datos)) {
      const cuentaSnap = await getDoc(doc(db, 'cuentas', datos.cuenta_destino_id))
      const cuenta = cuentaSnap.exists() ? cuentaSnap.data() : null
      // ⚠️ v2.733.0: sobre lo que ENTRA, en pesos (`monto_destino` con cambio)
      const r = retencionQueCorresponde(datos, cuenta)
      if (r) {
        // v2.397.0: la retención va al mes de la transferencia imputada, o al
        // que pide la pantalla (`imputar_retencion_a`) al mover un adelanto
        await addDoc(collection(db, COLLECTION), limpiar({
          ...comprobanteDeRetencion(datos, cuenta, r, {
            cuentaId: datos.cuenta_destino_id, retencionAlMes,
            horaAhora: new Date().toTimeString().slice(0, 5),
          }),
          comprobante_origen_id: docRef.id,
          hogarId,
          creadoPor:        user.uid,
          creadoPorInfo,
          creadoEn:         serverTimestamp(),
          actualizadoEn:    serverTimestamp(),
        }))
      }
    }
  } catch (err) {
    // Si falla la retención NO cancelamos el ingreso: solo logueamos
    console.warn('[IIBB] no se pudo generar la retención automática:', err)
  }

  // v2.334.0: queda anotado en la bitácora (si falla, el alta ya está hecha)
  registrar({ coleccion: COLLECTION, docId: docRef.id, accion: 'crear', hogarId,
              resumen: describirComp(datos) })

  try {
    idsGuardados.set(original, docRef.id)
    if (datos.division_id) {
      const lista = patasPorDivision.get(datos.division_id) || []
      patasPorDivision.set(datos.division_id, [...lista, { ...datos, id: docRef.id }])
    }
  } catch { /* solo memoria */ }
  return docRef.id
}

/**
 * v2.205.0: Firestore RECHAZA `undefined` y `NaN` — tira "Unsupported field
 * value" y la edición falla entera con un "Error al guardar" que no dice nada.
 * Pasa fácil: el editor arrastra el comprobante tal como venía de la pantalla
 * anterior, y las listas le cuelgan campos calculados (`_signo`, `_impacto`)
 * que además no tienen por qué terminar guardados en la base.
 */
function limpiarParaFirestore(datos) {
  // Recursivo: un `undefined` anidado (dentro de creadoPorInfo, por ejemplo)
  // rompe igual que uno de primer nivel.
  const limpiarValor = (v) => {
    if (Array.isArray(v)) return v.map(limpiarValor).filter(x => x !== undefined)
    // Los Timestamp/Date de Firestore son objetos: NO hay que desarmarlos
    if (v && typeof v === 'object' && v.constructor === Object) return limpiarParaFirestore(v)
    return v
  }
  const out = {}
  Object.entries(datos || {}).forEach(([k, v]) => {
    if (k.startsWith('_')) return                       // calculados de la UI
    if (v === undefined) return                         // Firestore los rechaza
    if (typeof v === 'number' && !Number.isFinite(v)) return  // NaN / Infinity
    out[k] = limpiarValor(v)
  })
  return out
}

export async function actualizarComprobante(id, datos, { soloEste = false } = {}) {
  const antes = soloEste ? null : comprobanteEnMemoria(id)
  const limpios = limpiarParaFirestore(datos)
  // v2.334.0: lee cómo estaba, aplica el cambio y anota SOLO lo que cambió
  const r = await auditarEdicion(COLLECTION, id, limpios,
    () => updateDoc(doc(db, COLLECTION, id), { ...limpios, actualizadoEn: serverTimestamp() }),
    (antes) => describirComp(antes))
  if (antes?.division_id) await llevarAlTicket(antes, datos)
  // v2.930.0: 💱 las dos patas de un cambio en la cuenta van el mismo día y hora
  if (antes?.cambio_id) {
    const mover = Object.fromEntries(['fecha', 'hora'].filter(k => k in datos && datos[k] !== antes[k]).map(k => [k, datos[k]]))
    // v2.962.0: y los montos / el precio corregidos (la otra pata dice lo mismo)
    Object.assign(mover, cambiosParaLaOtraPata(antes, datos))
    if (Object.keys(mover).length) for (const o of otrasPatasDeCambio(antes)) await actualizarComprobante(o.id, mover, { soloEste: true })
  }
  return r
}

/**
 * v2.869.0: 🧾 si lo editado es una parte de un ticket, lo que es del PAGO
 * (fecha, cuenta, medio, comercio, cuotas, resumen, controlado…:
 * `CAMPOS_DEL_TICKET`) va a las otras partes, y un importe nuevo recalcula el
 * total. Lo de cada parte (importe, categoría, finalidad, concepto) no se toca.
 * Cambiar el reparto o juntar escriben cada parte con `soloEste`: eso lo arma
 * `planDeReparto` / `planDeJuntar` parte por parte.
 */
async function llevarAlTicket(antes, datos = {}) {
  if ('division_id' in datos && datos.division_id !== antes.division_id) return
  const otras = otrasPartesDe(antes)
  if (!otras.length) return
  const despues = { ...antes, ...datos }
  const cambios = cambiosDelTicket(antes, despues)
  if ('monto' in datos && (Number(antes.monto) || 0) !== (Number(datos.monto) || 0)) {
    const total = Math.round((otras.reduce((s, c) => s + (Number(c.monto) || 0), 0) + (Number(datos.monto) || 0)) * 100) / 100
    cambios.division_total = total
    await actualizarComprobante(antes.id, { division_total: total }, { soloEste: true })
  }
  if (!Object.keys(cambios).length) return
  for (const o of otras) await actualizarComprobante(o.id, cambios, { soloEste: true })
}

export async function eliminarComprobante(id) {
  // v2.930.0: 💱 un cambio en la cuenta son dos patas: sin la otra, quedarían
  // pesos que salieron sin dólares que entraron (o al revés). Se borran juntas.
  // v2.994.0: 🧾 y el IVA / la percepción que se guardaron con un pago se van con él
  const enMemoria = comprobanteEnMemoria(id)
  const otras = [...otrasPatasDeCambio(enMemoria), ...impuestosDelPago(enMemoria)]
  // v2.334.0: se guarda el movimiento ENTERO antes de borrarlo. Eso es lo que
  // después deja deshacer el borrado desde Admin → Datos → Bitácora.
  const r = await auditarBorrado(COLLECTION, id,
    () => deleteDoc(doc(db, COLLECTION, id)),
    (antes) => describirComp(antes))
  for (const o of otras) {
    await auditarBorrado(COLLECTION, o.id, () => deleteDoc(doc(db, COLLECTION, o.id)), (antes) => describirComp(antes))
  }
  return r
}

/**
 * v2.334.0: vuelve a crear un movimiento borrado, con los mismos datos que
 * tenía. Le toca un id nuevo (el viejo ya no existe), y por eso queda anotado
 * como un alta más en la bitácora.
 */
export async function restaurarComprobante(snapshot, hogarId, user) {
  const { id, _signo, _impacto, _cuentaParaSaldo, ...datos } = snapshot || {}
  const ref = await addDoc(collection(db, COLLECTION), {
    ...limpiarParaFirestore(datos),
    hogarId: datos.hogarId || hogarId,
    restaurado_de: id || null,
    restauradoEn:  serverTimestamp(),
    actualizadoEn: serverTimestamp(),
  })
  registrar({ coleccion: COLLECTION, docId: ref.id, accion: 'crear',
              hogarId: datos.hogarId || hogarId,
              resumen: `restaurado: ${describirComp(datos)}` })
  return ref.id
}

/**
 * v2.432.0: el orden sale afuera para que la escucha en vivo lo use igual.
 * Por día y hora del MOVIMIENTO (no por cuándo se cargó o modificó).
 * v2.149.0: si está imputado a otro mes, ordena por la fecha REAL en que pasó —
 * el mes al que pertenece lo sigue definiendo `fecha`.
 */
export const ordenComprobantes = (a, b) => {
  const fa = `${fechaReal(a)} ${a.hora || '00:00'}`
  const fb = `${fechaReal(b)} ${b.hora || '00:00'}`
  const cmp = fb.localeCompare(fa)
  if (cmp !== 0) return cmp
  // Desempate: los cargados más recientemente primero
  return (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0)
}

/**
 * v2.554.0: los filtros de Movimientos, como FUNCIÓN PURA.
 *
 * ⚠️ Vivían adentro de `obtenerComprobantes`, o sea pegados a un viaje al
 * servidor — y no filtran nada allá: la consulta se trae la colección entera y
 * el filtro se aplica acá, en memoria. Ese viaje no aportaba ni un documento
 * que la escucha en vivo no tuviera ya, y costaba 938 lecturas cada vez.
 *
 * Separados, los usa la pantalla sobre los datos que ya tiene el Directorio.
 */
export function filtrarComprobantes(docs = [], filtros = {}) {
  let out = docs
  if (filtros.fechaDesde) out = out.filter(d => d.fecha >= filtros.fechaDesde)
  if (filtros.fechaHasta) out = out.filter(d => d.fecha <= filtros.fechaHasta)
  if (filtros.emisor) {
    const term = filtros.emisor.toLowerCase()
    out = out.filter(d =>
      d.emisor?.toLowerCase().includes(term) ||
      d.receptor?.toLowerCase().includes(term)
    )
  }
  if (filtros.tipo)       out = out.filter(d => d.tipo === filtros.tipo)
  if (filtros.plataforma) out = out.filter(d => d.plataforma === filtros.plataforma)
  if (filtros.categoria)  out = out.filter(d => d.categoria === filtros.categoria)
  if (filtros.creadoPor)  out = out.filter(d => d.creadoPor === filtros.creadoPor)
  return out
}

/**
 * ⚠️ LEE LA COLECCIÓN ENTERA DEL SERVIDOR (938 documentos hoy) y las cobra
 * TODAS: `getDocs` no usa la caché del disco, solo `onSnapshot` la usa.
 *
 * Desde la v2.554.0 NINGUNA pantalla llama a esto: los comprobantes salen del
 * `DirectorioContext`, que los escucha en vivo. Queda para el alta del hogar,
 * que corre una vez y necesita el dato antes de que exista el proveedor.
 */
export async function obtenerComprobantes(hogarId, filtros = {}) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)
  const docs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }))
  docs.sort(ordenComprobantes)
  return filtrarComprobantes(docs, filtros)
}

/**
 * v2.136.0: migración puntual — las retenciones de IIBB se guardaban con
 * `interna: true`, así que bajaban el saldo pero no contaban como egreso. Ahora
 * son un gasto real (impuesto), y esto da vuelta el flag en las ya cargadas para
 * que los meses viejos queden con el mismo criterio que los nuevos.
 *
 * Es idempotente: si ya están todas migradas devuelve 0 y no escribe nada.
 */
export async function migrarRetencionesIIBB(hogarId) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)

  const pendientes = snapshot.docs
    .filter(d => { const x = d.data(); return x.retencion_iibb === true && x.interna === true })
    .map(d => d.id)

  for (let i = 0; i < pendientes.length; i += 400) {
    const batch = writeBatch(db)
    pendientes.slice(i, i + 400).forEach(id => {
      batch.update(doc(db, COLLECTION, id), { interna: false, actualizadoEn: serverTimestamp() })
    })
    await batch.commit()
  }
  return pendientes.length
}

/**
 * ¿Este comprobante es un pago a un comercio? Mismo criterio con el que
 * Comercios agrupa sus movimientos (ver DirectorioContext).
 */
function esMovimientoDeComercio(data) {
  const esPagoDirecto = ['pago_qr', 'pago_debito', 'pago_tarjeta', 'pago_efectivo'].includes(data.tipo)
  // v2.117.0: a muchos comercios se les paga por transferencia al CBU del dueño
  const esTransferencia = data.tipo === 'transferencia_enviada'
    && !data.interna && !data.pago_resumen_tarjeta && !data.pago_tarjeta_credito
  if (!esPagoDirecto && !esTransferencia) return false
  // v2.114.0: los pagos de servicios viven en Servicios, no en Comercios
  if (data.servicio_id) return false
  return true
}

/**
 * v2.127.0: renombra un comercio en TODOS sus comprobantes. Sirve para corregir
 * un nombre mal escrito: sin esto el comercio queda bien pero los movimientos
 * siguen mostrando el nombre viejo.
 *
 * Antes solo miraba pago_qr y pago_tarjeta (débitos, efectivos y transferencias
 * quedaban sin corregir) y no tocaba `nombre_real`, el nombre que se muestra en
 * la suite de tarjetas.
 *
 * Devuelve cuántos comprobantes se actualizaron.
 */
export async function renombrarComercio(hogarId, nombreViejo, nombreNuevo) {
  const norm = (s) => (s || '').toString().trim().toUpperCase()
  const oldNorm = norm(nombreViejo)
  const nuevo = (nombreNuevo || '').trim()
  if (!oldNorm || !nuevo) return 0

  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)

  const pendientes = []
  snapshot.docs.forEach(d => {
    const data = d.data()
    if (!esMovimientoDeComercio(data)) return
    const cambios = {}
    if (norm(data.receptor) === oldNorm) cambios.receptor = nuevo
    // v2.61.0: nombre_real es el nombre "lindo" que se muestra en tarjetas
    if (norm(data.nombre_real) === oldNorm) cambios.nombre_real = nuevo
    if (Object.keys(cambios).length) pendientes.push({ id: d.id, cambios })
  })

  // Firestore permite hasta 500 operaciones por batch
  for (let i = 0; i < pendientes.length; i += 400) {
    const batch = writeBatch(db)
    pendientes.slice(i, i + 400).forEach(({ id, cambios }) => {
      batch.update(doc(db, COLLECTION, id), { ...cambios, actualizadoEn: serverTimestamp() })
    })
    await batch.commit()
  }
  return pendientes.length
}

/**
 * v2.146.0: marca todos los pagos de un receptor como "no es un comercio".
 * Sirve para los cargos propios de la tarjeta (pago de resumen, FLEX, punitorios,
 * impuestos, sellos): no son un lugar donde comprás, así que no tienen que
 * ensuciar la lista de comercios sin asignar.
 */
export async function marcarReceptorNoEsComercio(hogarId, nombreReceptor) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)

  const batch = writeBatch(db)
  let count = 0
  const norm = String(nombreReceptor || '').trim().toUpperCase()
  if (!norm) return 0

  snapshot.docs.forEach(d => {
    const data = d.data()
    if (data.receptor?.trim().toUpperCase() !== norm) return
    batch.update(doc(db, COLLECTION, d.id), {
      no_es_comercio: true,
      actualizadoEn: serverTimestamp(),
    })
    count++
  })

  if (count > 0) await batch.commit()
  return count
}

/**
 * v2.145.0: vincula a un SERVICIO todos los pagos hechos a un mismo receptor.
 * Sirve para los "huérfanos" que en realidad son servicios (luz, internet...):
 * al quedar vinculados salen de la lista de comercios sin asignar y empiezan a
 * figurar en el historial del servicio.
 */
export async function vincularReceptorAServicio(hogarId, nombreReceptor, servicioId, categoria) {
  const q = query(collection(db, COLLECTION), where('hogarId', '==', hogarId))
  const snapshot = await getDocs(q)

  const batch = writeBatch(db)
  let count = 0
  const norm = String(nombreReceptor || '').trim().toUpperCase()
  if (!norm || !servicioId) return 0

  snapshot.docs.forEach(d => {
    const data = d.data()
    if (data.servicio_id) return // ya vinculado
    if (data.receptor?.trim().toUpperCase() !== norm) return
    const cambios = { servicio_id: servicioId, actualizadoEn: serverTimestamp() }
    if (categoria) cambios.categoria = categoria
    batch.update(doc(db, COLLECTION, d.id), cambios)
    count++
  })

  if (count > 0) await batch.commit()
  return count
}

export async function migrarComprobantesAHogar(uid, hogarId, user) {
  const q = query(collection(db, COLLECTION), where('uid', '==', uid))
  const snapshot = await getDocs(q)

  const updates = snapshot.docs.map(d => {
    const data = d.data()
    if (data.hogarId) return null
    return updateDoc(doc(db, COLLECTION, d.id), { // escritura-ok: ids y datos de Auth
      hogarId,
      creadoPor: uid,
      creadoPorInfo: {
        nombre:   user.displayName || user.email,
        email:    user.email,
        photoURL: user.photoURL || null,
      },
    })
  }).filter(Boolean)

  await Promise.all(updates)
  return updates.length
}
