// src/services/escribir.js
//
// v2.441.0: TODAS LAS ESCRITURAS PASAN POR ACÁ.
//
// Hasta la v2.440.0 solo `comprobantesService` limpiaba los datos antes de
// mandarlos a Firestore. Los otros diecinueve escribían el objeto tal cual, y
// eso deja pasar dos cosas que no se ven hasta que es tarde:
//
//   · `undefined` — Firestore lo RECHAZA con una excepción. Un campo opcional
//     que quedó sin definir tira abajo el guardado entero, y el usuario ve un
//     botón que no hace nada.
//   · `NaN` — Firestore lo ACEPTA, que es peor. Un `Number('12,50')` mal
//     parseado se guarda como NaN y a partir de ahí todos los totales que lo
//     toquen dan NaN, para siempre, sin que nada avise.
//
// Y la otra mitad: la bitácora. Solo comprobantes, cuentas y deudas anotaban
// lo que se creaba, editaba y borraba, así que un mantenimiento del auto o un
// alumno borrado por error no se podían recuperar ni saber quién los borró.
//
// Estas tres funciones hacen las dos cosas juntas. Un service que las use
// queda limpio y auditado sin tener que acordarse de ninguna de las dos.
import {
  collection, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, runTransaction,
} from 'firebase/firestore'
import { db } from '../firebase'
import { registrar, auditarEdicion, auditarBorrado } from './bitacoraService'
// v2.451.0: `limpiar` se mudó a su propio archivo para romper el círculo
// escribir → bitacora → escribir. Se re-exporta para no tocar a quien ya la
// importaba de acá.
import { limpiar } from './limpiar'
export { limpiar }

/**
 * ALTA. Limpia, le pone hogar y autor, y lo deja anotado en la bitácora.
 * @param describir (datos) => string — el renglón que se va a leer después
 * @returns el id del documento nuevo
 */
export async function crearDoc(coleccion, datos, { hogarId, user, describir } = {}) {
  const limpios = limpiar(datos)
  const ref = await addDoc(collection(db, coleccion), {
    ...limpios,
    ...(hogarId ? { hogarId } : {}),
    ...(user ? { creadoPor: user.uid || null } : {}),
    creadoEn: serverTimestamp(),
  })
  // La bitácora nunca puede hacer fallar la operación que anota: si algo sale
  // mal acá, el dato ya se guardó y eso es lo que importa.
  try {
    await registrar({
      coleccion, docId: ref.id, accion: 'crear', hogarId: hogarId || null,
      resumen: describir ? describir(limpios) : '',
    })
  } catch { /* anotar es best-effort */ }
  return ref.id
}

/** EDICIÓN. Limpia y anota SOLO los campos que cambiaron de verdad. */
export function editarDoc(coleccion, id, datos, { describir } = {}) {
  const limpios = limpiar(datos)
  return auditarEdicion(coleccion, id, limpios,
    () => updateDoc(doc(db, coleccion, id), { ...limpios, actualizadoEn: serverTimestamp() }),
    (antes) => describir ? describir(antes) : '')
}

/** BORRADO. Guarda el documento entero antes, que es lo que permite deshacerlo. */
export function borrarDoc(coleccion, id, { describir } = {}) {
  return auditarBorrado(coleccion, id,
    () => deleteDoc(doc(db, coleccion, id)),
    (antes) => describir ? describir(antes) : '')
}

/**
 * v2.442.0: CAMBIAR UNA LISTA QUE ESTÁ ADENTRO DE UN DOCUMENTO, sin pisar al otro.
 *
 * Varias cosas de la app viven como una lista dentro de otro documento: las
 * cargas de nafta en el servicio, las lecturas del odómetro en el vehículo, los
 * pendientes de un servicio, las variantes de un comercio.
 *
 * Hasta acá se cambiaban así:
 *
 *     editar(servicio.id, { cargasNafta: [...servicio.cargasNafta, nueva] })
 *
 * y ese `servicio.cargasNafta` es la copia que tenía la pantalla ABIERTA. Si
 * mientras tanto la otra persona agregó una carga desde el teléfono, la copia
 * quedó vieja: se guarda la lista de antes con un elemento nuevo, y la carga
 * del otro DESAPARECE. Nadie se entera — no hay error, no hay conflicto, el
 * dato simplemente no está más.
 *
 * Con los datos en vivo (v2.432.0) pasa menos, porque la copia se refresca
 * sola, pero la ventana sigue existiendo: entre que la pantalla dibuja y que
 * tocás Guardar.
 *
 * Esto lo resuelve leyendo el documento DENTRO de una transacción: Firestore
 * garantiza que lo leído no cambió al momento de escribir, y si cambió,
 * reintenta con el valor nuevo. `cambiar` recibe la lista de verdad, la que
 * está en la base en ese instante.
 *
 * @param cambiar (listaActual) => listaNueva  — tiene que ser PURA: se puede
 *        llamar más de una vez si hubo que reintentar.
 * @returns la lista que quedó guardada
 */
// v2.549.0: LOS FALLOS QUE SE ARREGLAN SOLOS SI SE VUELVE A INTENTAR.
//
// ⚠️ Una transacción NO se puede guardar offline. Una escritura común sí:
// Firestore la encola y la sube cuando vuelve la señal, por eso la app parece
// andar igual sin conexión. Pero `runTransaction` necesita hablar con el
// servidor sí o sí, y si no puede tira `unavailable` en el acto. Eso es lo que
// hace que, con la señal a media asta, todo funcione MENOS lo que usa esto —
// que es justo lo que pasó al armar el mes en Servicios.
//
// `aborted` es el otro: dos escrituras tocando el mismo documento al mismo
// tiempo. Firestore reintenta solo unas cuantas veces y después lo devuelve.
//
// Los dos se arreglan volviendo a intentar, así que se reintenta acá y no en
// cada pantalla.
const TRANSITORIOS = ['unavailable', 'deadline-exceeded', 'aborted', 'internal', 'cancelled']
export const esTransitorio = (e) => TRANSITORIOS.includes(e?.code)
const esperar = (ms) => new Promise(r => setTimeout(r, ms))

export async function cambiarLista(coleccion, id, campo, cambiar, { intentos = 3, extra = {} } = {}) {
  let ultimo = null
  for (let i = 0; i < Math.max(intentos, 1); i++) {
    try {
      return await runTransaction(db, async (tx) => {
        const ref = doc(db, coleccion, id)
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error(`No existe ${coleccion}/${id}`)
        const actual = snap.data()?.[campo]
        const nueva = cambiar(Array.isArray(actual) ? actual : [])
        tx.update(ref, limpiar({ ...extra, [campo]: nueva, actualizadoEn: serverTimestamp() }))
        return nueva
      })
    } catch (e) {
      ultimo = e
      // Un error de permisos o un documento que no existe no mejora esperando.
      if (!esTransitorio(e)) throw e
      if (i < intentos - 1) await esperar(300 * (2 ** i))
    }
  }
  throw ultimo
}
