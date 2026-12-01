// src/services/cuentasService.js
// Cuentas (banco, billetera, efectivo) de los miembros del hogar.

import { collection, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, FieldPath, deleteField, runTransaction } from 'firebase/firestore'
import { db } from '../firebase'
import { registrar, auditarEdicion, auditarBorrado } from './bitacoraService' // v2.334.0
import { hoyISO } from '../utils/fechas' // v2.440.0
import { limpiar, esTransitorio } from './escribir' // v2.441.0 · v2.980.0

const COLLECTION = 'cuentas'

/**
 * Estructura del documento:
 * {
 *   id, hogarId, propietario, nombre, tipo,
 *   banco, cbu, alias, moneda, color, icono,
 *   saldoInicial, saldoActual, fechaSaldoInicial,
 *   activa, notas, creadoEn, actualizadoEn
 * }
 */

export const TIPOS_CUENTA = [
  { value: 'banco',           label: 'Cuenta bancaria',    icono: '🏦' },
  // ⚠️ v2.630.0: la billetera virtual tenía 💳, el MISMO que la tarjeta de
  // crédito. Dos cosas que no se parecen en nada —una es plata tuya, la otra es
  // deuda— con el mismo dibujo.
  //
  // ⚠️ v2.654.0: y el 👛 que la reemplazó era un MONEDERO. Unicode no tiene
  // emoji de billetera —no existe—, así que la elección real no era entre dos
  // billeteras sino entre qué otra cosa significar. 📱 es la más honesta:
  // Mercado Pago, Naranja X y la app de YPF SON una app del teléfono, no un
  // objeto que llevás en el bolsillo. Y no arrastra un significado ajeno, como
  // 💼 (trabajo) ni se confunde con 💰 ahorro / 💵 efectivo, como 🪙.
  { value: 'billetera',       label: 'Billetera virtual',  icono: '📱' },
  { value: 'efectivo',        label: 'Efectivo',           icono: '💵' },
  { value: 'ahorro',          label: 'Ahorro',             icono: '💰' },
  { value: 'tarjeta_credito', label: 'Tarjeta de crédito', icono: '💳' },
]

/**
 * ⚠️ v2.630.0: EL ÍCONO DE UNA CUENTA, EN UN SOLO LADO.
 *
 * "Estaría bueno que en cuentas se pueda poner otro ícono, como una billetera
 * para las billeteras virtuales, que esté bien delimitado."
 *
 * Estaba mal por dos motivos a la vez:
 *
 *   1. El respaldo era `cuenta.icono || '🏦'` — escrito a mano en veinticinco
 *      lugares—, así que TODA cuenta sin ícono propio se dibujaba como un banco.
 *      Mercado Pago, Naranja X y la app de YPF aparecían con un edificio.
 *   2. Y aunque hubiera mirado el tipo, `billetera` y `tarjeta_credito`
 *      compartían 💳.
 *
 * Ahora el respaldo sale del TIPO, y de un solo lugar: si mañana cambia el
 * ícono de las billeteras, cambia en toda la app y no en veinticinco archivos.
 *
 * El ícono que eligió la persona SIEMPRE manda: esto es el respaldo, no una
 * corrección.
 */
export const ICONO_CUENTA_POR_DEFECTO = '🏦'
export function iconoDeCuenta(cuenta) {
  const propio = String(cuenta?.icono || '').trim()
  if (propio) return propio
  const tipo = TIPOS_CUENTA.find(t => t.value === cuenta?.tipo)
  return tipo?.icono || ICONO_CUENTA_POR_DEFECTO
}

export const COLORES_CUENTA = [
  '#7c3aed', '#ef4444', '#f59e0b', '#10b981',
  '#3b82f6', '#ec4899', '#8b5cf6', '#06b6d4',
  '#84cc16', '#f97316', '#64748b', '#0ea5e9',
]

/**
 * v2.101.0: ¿esta cuenta cuenta como AHORRO?
 * - marcada a mano (`esAhorro`), o
 * - es de tipo "ahorro", o
 * - está en moneda extranjera (dólares/euros = ahorro por naturaleza).
 * Las tarjetas de crédito nunca son ahorro.
 */
export function esCuentaAhorro(c) {
  if (!c || c.tipo === 'tarjeta_credito') return false
  return !!c.esAhorro || c.tipo === 'ahorro' || (!!c.moneda && c.moneda !== 'ARS')
}

// v2.432.0: afuera, para que la escucha en vivo ordene igual que la lectura
export const ordenCuentas = (a, b) => {
  if (a.propietario !== b.propietario) {
    return String(a.propietario || '').localeCompare(String(b.propietario || ''))
  }
  return String(a.nombre || '').localeCompare(String(b.nombre || ''))
}

export async function crearCuenta(datos, hogarId, user) {
  const saldoInicial = Number(datos.saldoInicial) || 0
  const esTarjetaCred = datos.tipo === 'tarjeta_credito'
  const ref = await addDoc(collection(db, COLLECTION), limpiar({
    hogarId,
    propietario:       datos.propietario || user.uid, // por defecto el creador, pero se puede asignar a otro
    nombre:            datos.nombre?.trim() || '',
    tipo:              datos.tipo  || 'banco',
    banco:             datos.banco || '',
    cbu:               datos.cbu   || '',
    alias:             datos.alias?.trim() || '',
    moneda:            datos.moneda || 'ARS',
    // v2.730.0: cuenta bimonetaria — las otras monedas y su saldo de arranque.
    // ⚠️ En la LISTA BLANCA: si no, se pierden en silencio al crear la cuenta.
    monedasExtra:      Array.isArray(datos.monedasExtra) ? datos.monedasExtra : [],
    saldoBaseExtra:    datos.saldoBaseExtra || null,
    color:             datos.color  || '#7c3aed',
    // ⚠️ v2.631.0: VACÍO si no eligieron uno, y no un 💳 puesto de prendedor.
    //
    // Esto era lo que hacía inútil el respaldo por tipo de la v2.630.0: como acá
    // SIEMPRE se guardaba un ícono literal, `iconoDeCuenta` no tenía nunca un
    // hueco que rellenar y toda billetera seguía con el dibujo de otra cosa. Un
    // valor por defecto que se PERSISTE deja de ser un valor por defecto: se
    // vuelve una elección que la persona nunca hizo y que después hay que
    // deshacer a mano, cuenta por cuenta.
    icono:             datos.icono || '',
    saldoInicial:      saldoInicial,
    saldoActual:       saldoInicial,
    saldoBase:         saldoInicial,
    fechaCorte:        new Date(0).toISOString(), // cuenta nueva: cuentan TODOS sus movimientos
    fechaSaldoInicial: datos.fechaSaldoInicial || hoyISO(),
    // Campos específicos de tarjeta de crédito
    limite:            esTarjetaCred ? (Number(datos.limite) || 0) : null,
    diaCierre:         esTarjetaCred ? (Number(datos.diaCierre) || null) : null,
    diaVencimiento:    esTarjetaCred ? (Number(datos.diaVencimiento) || null) : null,
    ultimosDigitos:    esTarjetaCred ? (datos.ultimosDigitos || '') : null,
    // v2.240.0: de qué cuenta sale la plata siempre que se paga esta tarjeta
    cuentaPagoId:      esTarjetaCred ? (datos.cuentaPagoId || null) : null,
    // v2.602.0: y con qué categoría se anota ese pago. ⚠️ Va EN LA LISTA
    // BLANCA, como el tope: un campo que no esté acá se pierde en silencio al
    // crear la cuenta y recién aparece al editarla.
    categoriaPago:     esTarjetaCred ? (datos.categoriaPago || null) : null,
    activa:            true,
    generaRendimientos: !!datos.generaRendimientos,
    esAhorro:          !!datos.esAhorro, // v2.101.0
    // ⚠️ v2.582.0: el tope de gasto de la cuenta ("que no salgan más de $X por
    // acá"). Va EN LA LISTA porque esta función es una lista blanca: un campo
    // que no esté acá se pierde en silencio al crear la cuenta y recién
    // aparece al editarla. Ya pasó tres veces en este proyecto (`grupo`,
    // `pos`, `oculto`), y por eso hay una prueba que lo vigila.
    tope:              Number(datos.tope) || 0,
    topes:             datos.topes || null,
    // v2.583.0: y el de la semana, que es la otra ventana de la misma plata
    topeSemana:        Number(datos.topeSemana) || 0,
    semanas:           datos.semanas || null,
    notas:             datos.notas || '',
    creadoEn:          serverTimestamp(),
    actualizadoEn:     serverTimestamp(),
  }))
  registrar({ coleccion: COLLECTION, docId: ref.id, accion: 'crear', hogarId,  // v2.334.0
              resumen: datos?.nombre || 'cuenta nueva' })
  return ref.id
}

export async function actualizarCuenta(id, datos) {
  // v2.334.0: queda anotado qué campo de la cuenta cambió (y cuánto valía antes)
  return auditarEdicion(COLLECTION, id, datos,
    () => updateDoc(doc(db, COLLECTION, id), limpiar({ ...datos, actualizadoEn: serverTimestamp() })),
    (antes) => antes?.nombre || 'cuenta')
}

/**
 * v2.960.0: ✅ el chequeo con el banco de UN mes (ver utils/chequeoBanco.js).
 * Se escribe solo la ruta de ese mes: tildar no pisa los otros meses ni lo que
 * cambió la otra persona en la cuenta. Sin bitácora a propósito: es una nota de
 * revisión que se toca de a un renglón, no un cambio de la cuenta.
 */
export async function guardarChequeoBanco(cuentaId, mes, claves) {
  const lista = limpiar({ v: [...new Set((claves || []).map(String))] }).v || []
  await updateDoc(doc(db, COLLECTION, cuentaId), // escritura-ok: `lista` ya pasó por limpiar()
    new FieldPath('chequeoBanco', mes), lista.length ? lista : deleteField())
  return lista
}

/**
 * v2.980.0: ✅ Revisado hasta acá. Guarda el control ACTIVO de la cuenta
 * (`controlRevision`, null = sin control) y suma el renglón al historial
 * (`controlesRevision`, el más nuevo primero, como mucho MAX_HISTORIAL_CONTROL).
 *
 * ⚠️ Con transacción y `previoId`: si otro miembro cambió el control mientras
 * esta pantalla lo miraba, NO se pisa — se rechaza con `control-cambiado` y la
 * pantalla muestra el nuevo. Por eso necesita conexión (una transacción no se
 * encola offline).
 */
// cuántos renglones guarda el historial de controles (el más nuevo primero)
export const MAX_HISTORIAL_CONTROL = 40

export async function guardarControlRevision(cuentaId, { control = null, previoId = null, entrada }) {
  let ultimo = null
  for (let i = 0; i < 3; i++) {
    try {
      return await runTransaction(db, async (tx) => {
        const ref = doc(db, COLLECTION, cuentaId)
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new Error('La cuenta ya no existe.')
        const d = snap.data() || {}
        if ((d.controlRevision?.id || null) !== (previoId || null)) {
          // `actual`: el control que quedó, para mostrarlo y poder confirmar de nuevo sobre ESE
          throw Object.assign(new Error('Otro miembro cambió el control de esta cuenta mientras lo mirabas. Fijate el que quedó y volvé a marcar si hace falta.'),
            { code: 'control-cambiado', actual: d.controlRevision || null })
        }
        const historial = [entrada, ...(Array.isArray(d.controlesRevision) ? d.controlesRevision : [])].slice(0, MAX_HISTORIAL_CONTROL)
        tx.update(ref, limpiar({ controlRevision: control, controlesRevision: historial, actualizadoEn: serverTimestamp() }))
        return control
      })
    } catch (e) {
      ultimo = e
      if (!esTransitorio(e)) throw e
      await new Promise(r => setTimeout(r, 300 * (2 ** i)))
    }
  }
  throw ultimo
}

/**
 * Borra la cuenta. Los comprobantes vinculados quedan con
 * `cuenta_origen_id` / `cuenta_destino_id` apuntando a un id inexistente
 * y se muestran como "cuenta eliminada" en la UI.
 * Opcionalmente podríamos hacer un cleanup batch, pero por ahora dejamos así.
 */
export async function eliminarCuenta(id) {
  // v2.334.0: con el snapshot entero, por si hay que reconstruirla
  return auditarBorrado(COLLECTION, id,
    () => deleteDoc(doc(db, COLLECTION, id)),
    (antes) => antes?.nombre || 'cuenta')
}

/**
 * ═══════════════════════════════════════════════════════════════════
 *  v2.4.0 — SALDOS CALCULADOS
 *  El saldo ya NO se mantiene incrementalmente. Se calcula:
 *    saldo = saldoBase + Σ impacto de movimientos posteriores a fechaCorte
 *  El cálculo vive en CuentasContext (usa los comprobantes en memoria).
 * ═══════════════════════════════════════════════════════════════════
 */

/**
 * Migra una cuenta vieja al esquema de saldo calculado:
 * el saldoActual que tenía pasa a ser su "punto de partida" (saldoBase)
 * y desde fechaCorte en adelante todo se calcula con los movimientos.
 * Es idempotente: si ya tiene saldoBase, no hace nada.
 */
export async function migrarCuentaASaldoBase(cuenta) {
  if (cuenta.saldoBase !== undefined && cuenta.saldoBase !== null) return false
  const base = Number(cuenta.saldoActual ?? cuenta.saldoInicial) || 0
  await updateDoc(doc(db, COLLECTION, cuenta.id), { // escritura-ok: dos números y una fecha
    saldoBase:  base,
    fechaCorte: new Date().toISOString(),
    actualizadoEn: serverTimestamp(),
  })
  return true
}

/**
 * Recalcula la cuenta desde el inicio: el punto de partida vuelve a ser el
 * saldo inicial original y TODOS los movimientos del historial cuentan.
 * Ideal cuando el historial completo de la cuenta está cargado en la app.
 */
export async function recalcularDesdeInicio(cuenta) {
  await updateDoc(doc(db, COLLECTION, cuenta.id), { // escritura-ok: un número y una fecha
    saldoBase:  Number(cuenta.saldoInicial) || 0,
    fechaCorte: new Date(0).toISOString(),
    actualizadoEn: serverTimestamp(),
  })
}

/**
 * DEPRECADAS en v2.4.0 — se mantienen como no-op para compatibilidad.
 * Los saldos ahora se calculan desde los movimientos; crear/editar/borrar
 * un comprobante ya no necesita tocar las cuentas.
 */
export async function aplicarComprobante() { /* no-op: saldo calculado */ }
export async function revertirComprobante() { /* no-op: saldo calculado */ }

/**
 * Detecta si un comprobante es "interno" (origen y destino son cuentas del hogar).
 * Se le pasa la lista de cuentas del hogar para no hacer fetches extra.
 */
export function esInterno(comprobante, cuentasDelHogar) {
  if (!comprobante.cuenta_origen_id || !comprobante.cuenta_destino_id) return false
  const ids = new Set(cuentasDelHogar.map(c => c.id))
  return ids.has(comprobante.cuenta_origen_id) && ids.has(comprobante.cuenta_destino_id)
}
