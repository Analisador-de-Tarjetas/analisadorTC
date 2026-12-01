// src/utils/copiarMovimiento.js
//
// v2.888.0: 📋 COPIAR UN MOVIMIENTO — y si es un ticket, el ticket ENTERO.
//
// "Al copiar un gasto, ¿se copia desdoblado en dos? Y que me pregunte a qué
// día lo imputo."
//
// ⚠️ Un ticket dividido (`division_id`) o un pago entre dos cuentas
// (`pago_dividido_id`) son N movimientos que forman UNA compra. Copiar una
// parte sola dejaba la copia con el `division_id` del ORIGINAL: se sumaba al
// ticket viejo como una tercera parte y descuadraba su total. Copiar desde la
// fila del ticket (la que muestra el total) copiaba el total como si fuera una
// parte. Acá se copian todas las partes y cada copia lleva un id NUEVO.
//
// ⚠️ La copia es OTRO pago: no lleva lo que identifica al original (número de
// operación, COELSA, huella del archivo, el archivo) ni lo que se decidió
// sobre él (✅ controlado, ⏭️/⏮️, cuotas pagas o salteadas, imputación). Si
// los llevara, el detector de duplicados la marcaría como el mismo pago.
import { nuevaDivisionId } from './divisionCategorias'
import { nuevoPagoDivididoId } from './pagoDividido'
import { nuevoCambioId } from './cambioEnCuenta' // v2.930.0

const NO_SE_COPIA = new Set([
  'id', 'creadoEn', 'creadoPor', 'creadoPorInfo', 'actualizadoEn', 'actualizadoPor', 'hogarId',
  // de las recargas, el FLEX, los ajustes y lo importado: tienen su propio flujo
  'recarga_id', 'recarga_rol', 'recarga_pct', 'retencion_iibb', 'comprobante_origen_id',
  'ajuste_saldo', 'importado_resumen', 'resumen_origen',
  // el papel es del original
  'archivoURL', 'storagePath', 'nombreArchivo', 'archivoHash', 'fuente',
  // lo que identifica a ESE pago en el banco
  'coelsa_id', 'numero_transaccion', 'numero_operacion', 'codigo_autorizacion',
  'nombres_resumen', // v2.947.0: cómo trae el banco ESA compra
  // lo que se decidió sobre el original
  'controlado', 'pasa_al_siguiente', 'vuelve_al_anterior', 'cuotas_pagas',
  'cuotas_salteadas', 'cuotas_reubicadas',
  // la imputación es de la fecha del original
  'imputado_a_mes', 'fecha_real', 'fecha_cobro',
])

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
// "· Gastado el 2026-10-10, imputado a Noviembre de 2026" (lo agrega aplicarImputacion)
const RE_IMPUTACION = /\s*·?\s*(Gastado|Adelanto cobrado|Movido) el \d{4}-\d{2}-\d{2}, imputado a .+$/

/**
 * Lo que se va a copiar: el movimiento o TODAS las partes de su ticket / pago.
 * @param enMemoria los movimientos que ya tiene la app (para encontrar las hermanas)
 */
export function partesACopiar(comp, enMemoria = []) {
  if (!comp) return []
  if (Array.isArray(comp._ticket?.partes) && comp._ticket.partes.length) {
    return [...comp._ticket.partes].sort((a, b) => num(a.division_parte) - num(b.division_parte))
  }
  const hermanas = (campo, orden) => {
    const id = comp[campo]
    const todas = [comp, ...(enMemoria || []).filter(c => c?.[campo] === id && c.id !== comp.id)]
    return todas.sort((a, b) => num(a[orden]) - num(b[orden]))
  }
  if (comp.division_id) return hermanas('division_id', 'division_parte')
  if (comp.pago_dividido_id) return hermanas('pago_dividido_id', 'pago_parte')
  if (comp.cambio_id) return hermanas('cambio_id', 'cambio_parte')   // v2.930.0: 💱 las dos monedas
  return [comp]
}

/** Las copias listas para guardar, todas con la fecha y la hora elegidas. */
export function copiasParaGuardar(partes = [], { fecha, hora = '' } = {}) {
  const divId = partes.some(p => p?.division_id) ? nuevaDivisionId() : null
  const pdId = partes.some(p => p?.pago_dividido_id) ? nuevoPagoDivididoId() : null
  const cbId = partes.some(p => p?.cambio_id) ? nuevoCambioId() : null   // v2.930.0
  return partes.map(p => {
    const out = {}
    for (const [k, v] of Object.entries(p || {})) {
      if (v === undefined || k.startsWith('_') || NO_SE_COPIA.has(k)) continue
      out[k] = v
    }
    out.fecha = fecha
    out.hora = hora || ''
    if (divId) out.division_id = divId
    if (pdId) out.pago_dividido_id = pdId
    if (cbId) out.cambio_id = cbId
    if (typeof out.concepto === 'string') {
      const c = out.concepto.replace(RE_IMPUTACION, '').trim()
      if (c) out.concepto = c
      else delete out.concepto
    }
    return out
  })
}

/** Lo que dice el modal antes de copiar. */
export function resumenDeCopia(partes = []) {
  const total = r2(partes.reduce((s, p) => s + num(p?.monto), 0))
  const tipo = partes.length < 2 ? 'uno'
    : partes.some(p => p?.cambio_id) ? 'cambio'   // v2.930.0: dos monedas, no se suman
    : partes.some(p => p?.division_id) ? 'ticket' : 'pago'
  return { cantidad: partes.length, total, tipo, fechaOriginal: partes[0]?.fecha_real || partes[0]?.fecha || null }
}
