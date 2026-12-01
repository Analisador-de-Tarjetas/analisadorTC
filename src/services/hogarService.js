// src/services/hogarService.js
// Gestión de hogares compartidos entre múltiples usuarios.

import {
  collection, doc, addDoc, getDoc, getDocFromCache, getDocs, getDocsFromCache, setDoc, updateDoc,
  query, where, serverTimestamp, arrayUnion, arrayRemove, FieldPath, deleteField,
} from 'firebase/firestore'
import { db, auth } from '../firebase'
import { limpiar } from './escribir' // v2.441.0
import { cambiosDeMapa } from '../utils/cambiosDeMapa'

const HOGARES = 'hogares'

// v2.895.0: más rutas que esto en una escritura ya no es "un cambio": se manda
// el campo entero, como antes.
const MAX_RUTAS = 400

/**
 * v2.895.0: GUARDA UN MAPA DEL HOGAR ESCRIBIENDO SOLO LO QUE CAMBIÓ.
 *
 * Con `previo` (el mapa del que partió la pantalla) se escriben únicamente las
 * rutas que cambiaron (`cambiosDeMapa`), con `FieldPath` para que una clave con
 * punto o barra ("S.A.", "s/a") no arme otra ruta. Así lo que el otro miembro
 * cambió en OTRAS claves del mismo mapa no se pisa. Sin `previo`, el campo se
 * reemplaza entero (lo de siempre).
 * Si no cambió nada, no escribe.
 * @returns el mapa nuevo, limpio
 */
export async function escribirMapa(hogarId, campo, nuevo, previo) {
  const limpio = limpiar({ v: nuevo && typeof nuevo === 'object' ? nuevo : {} }).v || {}
  if (previo === undefined) {
    await updateDoc(doc(db, HOGARES, hogarId), { [campo]: limpio }) // escritura-ok: `limpio` ya pasó por limpiar()
    return limpio
  }
  const antes = limpiar({ v: previo && typeof previo === 'object' ? previo : {} }).v || {}
  const cambios = cambiosDeMapa(antes, limpio)
  if (!cambios.length) return limpio
  if (cambios.length > MAX_RUTAS) {
    await updateDoc(doc(db, HOGARES, hogarId), { [campo]: limpio }) // escritura-ok: `limpio` ya pasó por limpiar()
    return limpio
  }
  const args = cambios.flatMap(c => [new FieldPath(campo, ...c.ruta), c.borrar ? deleteField() : c.valor])
  await updateDoc(doc(db, HOGARES, hogarId), ...args) // escritura-ok: valores de `limpio` (ya limpios)
  return limpio
}

/**
 * Genera un código de invitación de 6 caracteres legibles
 * (evita caracteres confusos: O/0, I/1, etc.)
 */
function generarCodigo() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

/**
 * Crea un hogar nuevo y deja al creador como admin.
 */
export async function crearHogar(nombre, user) {
  const codigo = generarCodigo()
  const ref = await addDoc(collection(db, HOGARES), { // escritura-ok: campos armados acá con datos de Auth
    nombre,
    codigoInvitacion: codigo,
    miembros: [user.uid],
    miembrosInfo: {
      [user.uid]: {
        uid:         user.uid,
        nombre:      user.displayName || user.email,
        email:       user.email,
        photoURL:    user.photoURL || null,
        rol:         'admin',
        unidoEn:     new Date().toISOString(),
      }
    },
    creadoPor: user.uid,
    creadoEn:  serverTimestamp(),
  })
  return { id: ref.id, codigo }
}

/**
 * Busca el hogar al que pertenece un usuario (puede ser miembro de uno solo).
 */
// v2.855.0: `soloCache` lee la copia del teléfono (gratis, instantánea y sin
// red). La app arranca con esa y después la refresca del servidor: sin señal,
// esperar al servidor dejaba la app en el spinner o —si la lectura fallaba—
// en la pantalla de "crear hogar".
export async function obtenerHogarDelUsuario(uid, { soloCache = false } = {}) {
  // Analisador de Tarjetas: cada usuario es su propio "hogar" de una persona,
  // con id = su uid. Así la capa del Gestor (que filtra todo por hogarId) queda
  // igual y las reglas solo miran hogarId == request.auth.uid.
  const ref = doc(db, HOGARES, uid)
  const snap = soloCache ? await getDocFromCache(ref) : await getDoc(ref)
  if (snap.exists()) return { id: snap.id, ...snap.data() }
  if (soloCache) return null
  const u = auth.currentUser
  if (!u || u.uid !== uid) return null
  const nuevo = {
    nombre: 'Mis tarjetas',
    miembros: [uid],
    miembrosInfo: {
      [uid]: {
        uid,
        nombre:   u.displayName || u.email,
        email:    u.email,
        photoURL: u.photoURL || null,
        rol:      'admin',
        unidoEn:  new Date().toISOString(),
      },
    },
    creadoPor: uid,
    creadoEn:  serverTimestamp(),
  }
  await setDoc(ref, nuevo) // escritura-ok: hogar propio, campos armados acá con datos de Auth
  return { id: uid, ...nuevo }
}

/**
 * Une al usuario a un hogar usando código de invitación.
 */
export async function unirseConCodigo(codigo, user) {
  const codigoNormalizado = codigo.trim().toUpperCase()

  const q = query(
    collection(db, HOGARES),
    where('codigoInvitacion', '==', codigoNormalizado)
  )
  const snapshot = await getDocs(q)

  if (snapshot.empty) {
    // v2.333.0: si el código es correcto pero tu mail no está invitado, la
    // consulta vuelve vacía (las reglas no te dejan ni ver el hogar). Es el
    // caso más probable, así que el mensaje lo dice.
    throw new Error('Código inválido, vencido, o tu mail todavía no está invitado. '
      + 'Pedile a quien te invitó que agregue tu mail en Admin → Hogar.')
  }

  const hogarDoc = snapshot.docs[0]
  const hogar    = hogarDoc.data()

  if (hogar.miembros.includes(user.uid)) {
    return { id: hogarDoc.id, ...hogar }
  }

  // v2.683.0: la invitación se usa una vez. Se saca SU mail tal cual está en
  // la lista: las reglas solo le dejan sacarse a sí mismo, y con otra
  // mayúscula la comparación no coincidiría y no se podría unir.
  const invitacion = (hogar.invitados || []).includes(user.email)
    ? { invitados: arrayRemove(user.email) } : {}
  await updateDoc(doc(db, HOGARES, hogarDoc.id), { // escritura-ok: datos de Auth, con null explícito
    ...invitacion,
    miembros: arrayUnion(user.uid),
    [`miembrosInfo.${user.uid}`]: {
      uid:      user.uid,
      nombre:   user.displayName || user.email,
      email:    user.email,
      photoURL: user.photoURL || null,
      rol:      'miembro',
      unidoEn:  new Date().toISOString(),
    },
  })

  const actualizado = await getDoc(doc(db, HOGARES, hogarDoc.id))
  return { id: actualizado.id, ...actualizado.data() }
}

/**
 * v2.333.0: INVITAR POR MAIL.
 *
 * El código solo ya no alcanza para entrar: las reglas de Firestore piden que
 * el mail del que se suma esté en la lista `invitados` del hogar. Son dos
 * llaves distintas —el mail lo ponés vos desde adentro, el código lo tiene que
 * saber la otra persona— y hacen falta las dos. Antes, con la regla vieja,
 * cualquier cuenta de Google podía sumarse sola sin ninguna de las dos.
 */
export async function invitarPorMail(hogarId, email) {
  const limpio = String(email || '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio)) throw new Error('Ese mail no parece válido')
  await updateDoc(doc(db, HOGARES, hogarId), { invitados: arrayUnion(limpio) }) // escritura-ok: un email normalizado
  return limpio
}

/** Saca a alguien de la lista de invitados (todavía no se unió, o ya no querés que pueda). */
export async function quitarInvitado(hogarId, email) {
  await updateDoc(doc(db, HOGARES, hogarId), { invitados: arrayRemove(String(email || '').trim().toLowerCase()) }) // escritura-ok: un email
}

/**
 * Regenera el código de invitación (por seguridad).
 */
export async function regenerarCodigo(hogarId) {
  const nuevo = generarCodigo()
  await updateDoc(doc(db, HOGARES, hogarId), { // escritura-ok: un código generado acá
    codigoInvitacion: nuevo,
  })
  return nuevo
}

/**
 * Saca a un miembro del hogar.
 */
export async function removerMiembro(hogarId, uidAQuitar) {
  const ref = doc(db, HOGARES, hogarId)
  const snap = await getDoc(ref)
  const data = snap.data()

  // Eliminar del array
  const nuevosMiembros = data.miembros.filter(u => u !== uidAQuitar)

  // Eliminar del objeto miembrosInfo
  const nuevoInfo = { ...data.miembrosInfo }
  delete nuevoInfo[uidAQuitar]

  await updateDoc(ref, { // escritura-ok: listas ya filtradas
    miembros: nuevosMiembros,
    miembrosInfo: nuevoInfo,
  })
}

// Actualiza el color asignado a un miembro (para resaltarlo en la UI).
export async function actualizarColorMiembro(hogarId, uid, color) {
  await updateDoc(doc(db, HOGARES, hogarId), { // escritura-ok: un color
    [`miembrosInfo.${uid}.color`]: color,
  })
}


/**
 * v2.294.0: los nombres que tu casa le pone a los bloques de categorías.
 * Viven en el hogar (los ve todo el mundo) y solo se guardan los que de verdad
 * cambiaste: lo que quedó igual al default no ocupa lugar ni tapa una futura
 * mejora del nombre por defecto.
 */
// v2.895.0: con `previo`, solo lo que cambió (ver `escribirMapa`).
export async function guardarBloquesCategoria(hogarId, bloques, previo) {
  await escribirMapa(hogarId, 'bloquesCategoria', bloques || {}, previo)
  return bloques || {}
}

/**
 * v2.521.0: los topes por finalidad. Viven en el hogar por lo mismo que los
 * bloques: la finalidad es una lista fija del código, no una colección.
 */
export async function guardarTopesFinalidad(hogarId, topes, previo) {
  await escribirMapa(hogarId, 'topesFinalidad', topes || {}, previo)
  return topes || {}
}

/**
 * v2.804.0: los comercios que marcaste "NO ES RECURRENTE". Es una señal para no
 * volver a proponerlos como servicio: no toca movimientos ni categorías. Se
 * guarda la lista ENTERA (quien llama compone `[...previos, clave]`).
 */
export async function guardarNoRecurrentes(hogarId, claves) {
  const lista = [...new Set((claves || []).filter(Boolean))].slice(-300)
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ noRecurrentes: lista }))
  return lista
}

/**
 * v2.827.0: LA MEMORIA DE FINALIDAD QUE DECIDISTE VOS (📌 fijadas y 🔄
 * reinicios). Lo aprendido NO se guarda: se deduce de los movimientos.
 *
 * Quien llama compone el mapa entero con `conFinalidadFijada` /
 * `sinPreferencia` / `conMemoriaReiniciada` y pasa el `previo`: se escribe solo
 * lo que cambió (v2.895.0, `escribirMapa`).
 */
export async function guardarMemoriaFinalidad(hogarId, memoria, previo) {
  const mapa = memoria && typeof memoria === 'object' ? memoria : {}
  await escribirMapa(hogarId, 'memoriaFinalidad', mapa, previo)
  return mapa
}

/**
 * v2.585.0: EL TOPE DE GASTO DE CADA PERSONA DEL HOGAR.
 *
 * `{ [uid]: { tope, topes, topeSemana, semanas } }` — la misma forma que los
 * topes de finalidad, y por la misma razón: una persona del hogar no es una
 * colección, es una entrada de `miembrosInfo`.
 *
 * Quien llama compone `{ ...hogar.topesMiembro, [uid]: nuevo }` y pasa el
 * `previo`: se escribe solo la persona que cambió (v2.895.0).
 */
/**
 * v2.655.0: LOS TIPOS DE INGRESO DEL HOGAR.
 *
 * `[{ key, nombre, icono, desc }]`. Hasta la v2.654.0 vivían en el
 * `localStorage` de un teléfono, así que no existían en la compu y no se
 * podían editar desde ningún lado.
 *
 * ⚠️ Se guarda la lista ENTERA, no una entrada: `updateDoc` reemplaza el campo,
 * así que mandar una sola borraría las demás. Quien llama compone la lista.
 *
 * ⚠️ Las de fábrica NO van acá salvo que las hayas vestido (cambiado nombre o
 * ícono): la lista es lo que el hogar DECIDIÓ, no una copia del catálogo. Si
 * mañana cambia el ícono de una fija, cambia para todos menos para quien la
 * vistió — que es lo que se quiere.
 */
/**
 * v2.681.0: los destinos de las recargas del hogar ("¿en qué se va esta
 * plata?"): orden, nombre, ícono, ocultos y los propios. Se guarda la lista
 * entera — el orden ES dato.
 */
export async function guardarDestinosRecarga(hogarId, destinos) {
  const vistos = new Set()
  const lista = (Array.isArray(destinos) ? destinos : [])
    .filter(d => d && String(d.id || '').trim() && String(d.label || '').trim())
    .filter(d => { const id = String(d.id).trim(); if (vistos.has(id)) return false; vistos.add(id); return true })
    .map(d => ({
      id:    String(d.id).trim(),
      label: String(d.label).trim(),
      icono: String(d.icono || '📦').trim(),
      ...(d.oculto ? { oculto: true } : {}),
    }))
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ destinosRecarga: lista }))
  return lista
}

export async function guardarClasesIngreso(hogarId, clases) {
  const lista = (Array.isArray(clases) ? clases : [])
    .filter(c => c && String(c.key || '').trim())
    .map(c => ({
      key:    String(c.key).trim(),
      nombre: String(c.nombre || '').trim(),
      icono:  String(c.icono || '').trim(),
      ...(String(c.desc || '').trim() ? { desc: String(c.desc).trim() } : {}),
    }))
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ clasesIngreso: lista }))
  return lista
}

/**
 * ─── v2.658.0: DOS DATOS DEL HOGAR QUE VIVÍAN EN UN SOLO TELÉFONO ───
 *
 * `gf_conciliacion` y `gf_objetivo_tarjetas` estaban en `localStorage`. Son la
 * misma familia de defecto que las clases de ingreso (v2.655.0): no son una
 * preferencia de pantalla —qué panel está plegado, si mirás patrimonio neto o
 * disponible— sino HECHOS y DECISIONES del hogar.
 */

/**
 * El último mes en que alguien confirmó que los saldos coinciden con el banco.
 *
 * ⚠️ Es un HECHO del hogar, no de un dispositivo: lo confirmabas en el teléfono
 * y la compu te lo seguía pidiendo, y el otro miembro nunca se enteraba de que
 * ya estaba revisado. Conciliar es justamente la tarea que NO hay que hacer dos
 * veces.
 */
export async function guardarConciliacion(hogarId, mes) {
  const v = String(mes || '')
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ conciliacion: v }))
  return v
}

/**
 * Cuánto se decidió pagar por mes de tarjetas (el techo del plan).
 *
 * ⚠️ Es una DECISIÓN, y encima la leen DOS pantallas: 🧠 Plan la escribe y el
 * Tablero la lee. En localStorage eso significaba que poniéndola en la compu,
 * el tablero del teléfono mostraba otro número — dos pantallas de la misma app
 * contestando distinto sobre la misma decisión.
 */
/**
 * v2.665.0: cuándo se bajó la última copia del hogar a un archivo.
 *
 * ⚠️ Va en el hogar y no en el dispositivo: la pregunta es "¿hay una copia
 * afuera de Google?", y la respuesta es la misma la bajes de donde la bajes.
 */
export async function guardarDescargaRespaldo(hogarId, iso) {
  const v = String(iso || new Date().toISOString())
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ ultimaDescargaRespaldo: v }))
  return v
}

export async function guardarObjetivoTarjetas(hogarId, objetivo) {
  const n = Number(objetivo) || 0
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ objetivoTarjetas: n }))
  return n
}

/**
 * v2.692.0: 🛡️ el margen de seguridad de la caja del mes (Sobrante):
 * `{ modo: 'pct' | 'monto', valor }`. Es del hogar, como el objetivo de
 * tarjetas: los dos miran la misma plata.
 */
export async function guardarMargenSeguridad(hogarId, margen) {
  const m = { modo: margen?.modo === 'monto' ? 'monto' : 'pct', valor: Math.max(0, Number(margen?.valor) || 0) }
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ margenSeguridad: m }))
  return m
}

export async function guardarTopesMiembro(hogarId, topes, previo) {
  await escribirMapa(hogarId, 'topesMiembro', topes || {}, previo)
  return topes || {}
}

/**
 * v2.982.0: 🧾 los datos fiscales de cada miembro, para el anexo de
 * retenciones de IIBB (F.611/A): `{ uid: { denominacion, cuit } }`. Con
 * `previo`: se escribe solo lo de ese miembro, no se pisa al otro.
 */
export async function guardarDatosFiscales(hogarId, datos, previo) {
  await escribirMapa(hogarId, 'datosFiscales', datos || {}, previo)
  return datos || {}
}

/**
 * v2.982.0: lo que Rentas devuelve al presentar el anexo de un mes (secuencia,
 * fecha de presentación, número de obligación): `{ 'uid_YYYY-MM': {…} }`. Es
 * para tenerlo a mano al rectificar; la app no lo puede saber sola.
 */
export async function guardarPresentacionesIIBB(hogarId, datos, previo) {
  await escribirMapa(hogarId, 'presentacionesIIBB', datos || {}, previo)
  return datos || {}
}

/**
 * v2.593.0: LOS DÍAS QUE NO HUBO CLASE.
 *
 * `{ 'YYYY-MM-DD': 'Día del maestro' }`. Viven en el hogar y no en una
 * colección nueva porque son un puñado por año y los mira toda la casa — la
 * misma forma que los topes de finalidad.
 *
 * Quien llama compone el mapa entero y pasa el `previo`: se escribe solo el
 * día que cambió (v2.895.0, `escribirMapa`).
 */
export async function guardarDiasSinClase(hogarId, dias, previo) {
  await escribirMapa(hogarId, 'diasSinClase', dias || {}, previo)
  return dias || {}
}

/**
 * v2.379.0: los grupos con los que separás los gastos de tarjeta. Viven en el
 * hogar (los ve toda la casa) y en cada gasto queda solo el id.
 */
export async function guardarGruposTarjeta(hogarId, grupos) {
  const lista = Array.isArray(grupos) ? grupos : []
  await updateDoc(doc(db, HOGARES, hogarId), limpiar({ gruposTarjeta: lista }))
  return lista
}

/**
 * v2.538.0: el color que elegiste para cada plan de cuotas, como
 * { '1': 'amber', 'cargo': 'red' }. Va en el hogar porque el resumen lo miran
 * los dos: que a uno le quede violeta y al otro naranja sería peor que no
 * poder cambiarlo.
 *
 * ⚠️ `limpiar` saca los undefined, así que para BORRAR un color hay que sacar
 * la clave del mapa antes de mandarlo (es lo que hace "volver a los de
 * siempre"), no mandarla en undefined.
 */
export async function guardarColoresPlan(hogarId, colores, previo) {
  const mapa = (colores && typeof colores === 'object') ? colores : {}
  await escribirMapa(hogarId, 'coloresPlan', mapa, previo)
  return mapa
}

/**
 * v2.847.0 / v2.848.0: QUÉ INGRESOS YA ENTRARON ENTEROS, por mes:
 * `{ 'YYYY-MM': ['genuino|MINISTERIO PUBLICO FISCAL', …] }` (las claves de
 * `claveFuenteIngreso`). Lo marca el usuario: la app no puede saber que no va
 * a entrar más plata. `true` es la marca vieja de mes entero y se respeta.
 * Lo compone `conTerminadas`. Desmarcar el último de un mes BORRA la clave del
 * mes (deleteField en `escribirMapa`): un merge no la sacaría.
 */
const limpiarIngresosCompletos = (mapa) => {
  const limpio = {}
  Object.entries(mapa || {}).forEach(([k, v]) => {
    if (!/^\d{4}-\d{2}$/.test(k)) return
    if (v === true) limpio[k] = true
    else if (Array.isArray(v)) {
      const lista = [...new Set(v.filter(x => typeof x === 'string' && x))].slice(0, 200)
      if (lista.length) limpio[k] = lista
    }
  })
  return limpio
}
// v2.895.0: con `previo`, solo los MESES que cambiaron (la lista de un mes va entera).
export async function guardarIngresosCompletos(hogarId, mapa, previo) {
  const limpio = limpiarIngresosCompletos(mapa)
  await escribirMapa(hogarId, 'ingresosCompletos', limpio,
                     previo === undefined ? undefined : limpiarIngresosCompletos(previo))
  return limpio
}

/**
 * v2.862.0: 🏷️ LA CLASIFICACIÓN PROPIA DE 📊 EVOLUCIÓN DE UN PAGO.
 * `hogar.clasificacionUnPago = { [comprobanteId]: categoria }`. Vive en el
 * hogar, APARTE del movimiento: clasificar acá no escribe ningún comprobante
 * (ni categoría, ni finalidad, ni `actualizadoEn`).
 * Cada cambio va por su ruta (`clasificacionUnPago.<id>`), así dos personas
 * clasificando a la vez no se pisan el mapa. `null` = pendiente.
 * @param cambios { [comprobanteId]: categoria | null }
 * @returns los cambios aplicados (para el estado local)
 */
/**
 * v2.872.0: 💳 la previsión de cómo se paga cada servicio en un mes
 * (`hogar.previsionPagos[mes][servicioId] = cuentaId`; null = sin decidir).
 * Una ruta por servicio: dos personas planeando a la vez no se pisan.
 * @returns el mismo mapa de cambios aplicado
 */
export async function guardarPrevisionPagos(hogarId, mes, cambios = {}) {
  if (!/^\d{4}-\d{2}$/.test(String(mes || ''))) return {}
  const datos = {}
  Object.entries(cambios || {}).forEach(([id, cuentaId]) => {
    if (!id || /[./[\]*`~]/.test(id)) return   // un id raro no puede armar otra ruta
    datos[`previsionPagos.${mes}.${id}`] = typeof cuentaId === 'string' && cuentaId ? cuentaId : null
  })
  if (!Object.keys(datos).length) return {}
  await updateDoc(doc(db, HOGARES, hogarId), limpiar(datos))
  const pref = `previsionPagos.${mes}.`
  return Object.fromEntries(Object.entries(datos).map(([k, v]) => [k.slice(pref.length), v]))
}

/**
 * v2.933.0: 🎯 los topes de compras en 1 pago (`{ total: n, categoria: n }`).
 * Con `previo` escribe solo lo que cambió: dos personas poniendo topes a dos
 * categorías no se pisan.
 */
export async function guardarTopesUnPago(hogarId, topes, previo) {
  return escribirMapa(hogarId, 'topesUnPago', topes || {}, previo)
}

export async function guardarClasificacionUnPago(hogarId, cambios = {}) {
  const datos = {}
  Object.entries(cambios || {}).forEach(([id, cat]) => {
    if (!id || /[./[\]*`~]/.test(id)) return   // un id raro no puede armar otra ruta
    datos[`clasificacionUnPago.${id}`] = typeof cat === 'string' && cat ? cat : null
  })
  if (!Object.keys(datos).length) return {}
  await updateDoc(doc(db, HOGARES, hogarId), limpiar(datos))
  return Object.fromEntries(Object.entries(datos).map(([k, v]) => [k.slice('clasificacionUnPago.'.length), v]))
}
