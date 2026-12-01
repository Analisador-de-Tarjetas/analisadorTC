// src/services/serviciosService.js
// Servicios recurrentes del hogar (luz, agua, gas, Netflix, etc.)

import { monedaDelPago, montoDelPago } from '../utils/monedaServicio' // v2.251.0
// v2.441.0: limpieza + bitácora en cada escritura
import { crearDoc, editarDoc, borrarDoc } from './escribir'

const describeServicio = (s) => [s?.icono, s?.nombre].filter(Boolean).join(' ') || 'un servicio'

const COLLECTION = 'servicios'

/**
 * Estructura:
 * {
 *   id, hogarId, nombre, icono, color, categoria,
 *   periodicidad: 'mensual' | 'bimestral' | 'anual',
 *   diaVencimiento: 1-31,
 *   montoEstimado, moneda,
 *   cuentaPagoSugerida: id,
 *   quienPagaSugerido: uid,
 *   activo, notas
 * }
 */

export const PERIODICIDADES = [
  { value: 'mensual',    label: 'Mensual'    },
  { value: 'bimestral',  label: 'Bimestral'  },
  { value: 'trimestral', label: 'Trimestral' },
  { value: 'anual',      label: 'Anual'      },
]

export const ICONOS_SERVICIO = [
  '💡', '💧', '🔥', '📺', '🎵', '📱', '🌐', '🏥',
  '🏠', '🚗', '🛡️', '🎮', '📚', '⛽', '🛒', '💼',
]

// v2.432.0: mismo orden para la lectura de una vez y para la escucha en vivo
export const ordenServicios = (a, b) => (a.diaVencimiento || 99) - (b.diaVencimiento || 99)

export function crearServicio(datos, hogarId, user) {
  return crearDoc(COLLECTION, {
    nombre:              datos.nombre?.trim() || '',
    icono:               datos.icono  || '💡',
    color:               datos.color  || '#7c3aed',
    categoria:           datos.categoria || 'servicios',
    periodicidad:        datos.periodicidad || 'mensual',
    diaVencimiento:      Number(datos.diaVencimiento) || null,
    montoEstimado:       Number(datos.montoEstimado)  || 0,
    numeroCliente:       datos.numeroCliente?.trim() || '',
    moneda:              datos.moneda || 'ARS',
    cuentaPagoSugerida:  datos.cuentaPagoSugerida || null,
    quienPagaSugerido:   datos.quienPagaSugerido  || null,
    activo:              datos.activo !== false,
    notas:               datos.notas || '',
    // v2.196.0: estos venían del formulario pero se perdían al CREAR (el alta
    // arma el doc campo por campo; al editar se guardaban porque updateDoc pasa
    // el form entero). Se notaba al crear un servicio nuevo ya marcado.
    subcategoria:        datos.subcategoria || '',
    unidadFuncional:     datos.unidadFuncional?.trim() || '',
    esCombustible:       datos.esCombustible === true,
    sinVencimiento:      datos.sinVencimiento === true,
  }, { hogarId, user, describir: describeServicio })
}

export const actualizarServicio = (id, datos) =>
  editarDoc(COLLECTION, id, datos, { describir: describeServicio })

export const eliminarServicio = (id) =>
  borrarDoc(COLLECTION, id, { describir: describeServicio })

/**
 * Calcula la próxima fecha de vencimiento de un servicio basado en su
 * periodicidad y día de vencimiento.
 */
export function proximoVencimiento(servicio, desdeFecha = new Date()) {
  if (!servicio.diaVencimiento) return null

  const hoy = new Date(desdeFecha) // fecha-ok: `desdeFecha` llega como Date, no como string
  hoy.setHours(0, 0, 0, 0)

  let fecha = new Date(hoy.getFullYear(), hoy.getMonth(), servicio.diaVencimiento)

  // Si ya pasó este mes, calcular el siguiente según periodicidad
  if (fecha < hoy) {
    const meses = {
      mensual:    1,
      bimestral:  2,
      trimestral: 3,
      anual:      12,
    }[servicio.periodicidad] || 1
    fecha = new Date(hoy.getFullYear(), hoy.getMonth() + meses, servicio.diaVencimiento)
  }
  return fecha
}
/**
 * Monto estimado "inteligente" de un servicio:
 * promedio de las últimas 3 facturas pagadas (vinculadas por servicio_id).
 * Si no hay pagos registrados, usa el monto estimado cargado a mano.
 * Devuelve { monto, esCalculado, cantPagos }.
 */
export function montoEstimadoInteligente(servicio, comprobantes = []) {
  // v2.251.0: el promedio se saca SOLO de los pagos cobrados en la misma moneda
  // que el servicio. Si no, un Spotify de USD 11,99 pagado una vez en pesos
  // promediaba 11,99 con 16.186 y estimaba $8.099 — cualquier cosa.
  const moneda = servicio.moneda || 'ARS'
  const pagos = comprobantes
    .filter(c => c.servicio_id === servicio.id
              && montoDelPago(c) > 0
              && monedaDelPago(c) === moneda)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))
    .slice(0, 3)

  if (pagos.length > 0) {
    const promedio = pagos.reduce((s, c) => s + montoDelPago(c), 0) / pagos.length
    return { monto: promedio, moneda, esCalculado: true, cantPagos: pagos.length }
  }
  return { monto: Number(servicio.montoEstimado) || 0, moneda, esCalculado: false, cantPagos: 0 }
}
