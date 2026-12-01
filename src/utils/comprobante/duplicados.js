// src/utils/comprobante/duplicados.js
//
// v2.737.0: ¿ESTE COMPROBANTE YA ESTÁ CARGADO?
//
// Sacarle dos veces foto al mismo pago es fácil: lo subiste desde el teléfono
// y después el otro lo subió desde el suyo. El movimiento duplicado resta dos
// veces del saldo y nadie lo ve hasta conciliar.
//
// ⚠️ AVISA, NO BLOQUEA. Dos cafés iguales el mismo día en el mismo lugar son
// dos cafés. Los identificadores del banco (COELSA, número de operación) son
// casi una prueba; mismo día + monto + comercio es solo una sospecha, y se dice
// con esas palabras.
import { normalizarComercio } from '../conciliadorResumen'
import { ticketsComoUnaCompra } from '../divisionCategorias' // v2.869.0

// 'HH:MM' → minutos del día (null si no es una hora)
const minutos = (h) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(h || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
const limpio = (v) => String(v ?? '').replace(/\s+/g, '').toLowerCase()
const mismoMonto = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.01
const comercioDe = (c) => normalizarComercio(
  c?.tipo === 'transferencia_recibida' ? c?.emisor : (c?.comercio || c?.receptor))

// En orden: el primero que coincide es el motivo que se muestra.
const IDENTIFICADORES = [
  ['coelsa_id', 'el mismo ID COELSA'],
  ['numero_transaccion', 'el mismo número de transacción'],
  ['numero_operacion', 'el mismo número de operación'],
  ['referencia', 'la misma referencia'],
  ['numero_comprobante', 'el mismo número de comprobante'],
]

/**
 * @param mov           el movimiento que se está por guardar
 * @param comprobantes  los que ya están cargados
 * @returns {{ comprobante, motivo, fuerza: 'fuerte'|'probable' } | null}
 */
export function buscarDuplicado(mov = {}, comprobantes = []) {
  if (!mov) return null
  // v2.869.0: 🧾 un ticket dividido es UN pago: sus partes no son duplicados
  // entre sí (comparten archivo, operación y día), y lo que llega de nuevo se
  // compara contra el TOTAL del ticket, que es lo que dice el comprobante.
  const lista = ticketsComoUnaCompra((comprobantes || []).filter(c => c && c.id !== mov.id
    && !(mov.division_id && c.division_id === mov.division_id)))

  // v2.799.0: el MISMO archivo (su huella SHA-256) ya entró una vez: compartir
  // dos veces el mismo comprobante es lo más fácil de hacer sin querer.
  const huella = String(mov._archivoHash || '')
  if (huella.length >= 32) {
    const hit = lista.find(c => c.fuente?.archivoHash === huella)
    // `mismoArchivo`: no puede ser "otro" movimiento — es el mismo papel
    if (hit) return { comprobante: hit, motivo: 'Es el mismo archivo que ya cargaste', fuerza: 'fuerte', mismoArchivo: true }
  }

  for (const [campo, texto] of IDENTIFICADORES) {
    const v = limpio(mov[campo])
    // Un identificador de 3 caracteres no identifica nada
    if (v.length < 4) continue
    const hit = lista.find(c => limpio(c[campo]) === v)
    if (hit) return { comprobante: hit, motivo: `Tiene ${texto}`, fuerza: 'fuerte' }
  }

  // El código de autorización es corto y se repite entre comercios: solo vale
  // con el mismo monto.
  const auto = limpio(mov.codigo_autorizacion)
  if (auto.length >= 4) {
    const hit = lista.find(c => limpio(c.codigo_autorizacion) === auto && mismoMonto(c.monto, mov.monto))
    if (hit) return { comprobante: hit, motivo: 'Tiene el mismo código de autorización y el mismo monto', fuerza: 'fuerte' }
  }

  if (!mov.fecha || !(Number(mov.monto) > 0)) return null
  // Uno imputado a otro mes guarda el día 1 de ese mes: el día del pago está en fecha_real
  const mismoDia = lista.filter(c => (c.fecha_real || c.fecha) === mov.fecha && mismoMonto(c.monto, mov.monto))
  if (!mismoDia.length) return null

  const com = comercioDe(mov)
  if (com) {
    const hit = mismoDia.find(c => comercioDe(c) === com)
    if (hit) return { comprobante: hit, motivo: 'Mismo día, mismo monto y mismo comercio', fuerza: 'probable' }
  }
  const concepto = limpio(mov.concepto)
  if (concepto.length >= 3) {
    const hit = mismoDia.find(c => limpio(c.concepto) === concepto)
    if (hit) return { comprobante: hit, motivo: 'Mismo día, mismo monto y mismo concepto', fuerza: 'probable' }
  }
  // v2.800.0: la hora y la cuenta, para lo que llega sin comercio claro (un
  // comprobante compartido que dice "Pago con QR" y poco más). Siguen siendo
  // SOSPECHAS: dos pagos iguales en el día pueden ser dos pagos.
  const hm = minutos(mov.hora)
  if (hm !== null) {
    const hit = mismoDia.find(c => { const x = minutos(c.hora); return x !== null && Math.abs(x - hm) <= 10 })
    if (hit) return { comprobante: hit, motivo: 'Mismo día, mismo monto y casi la misma hora', fuerza: 'probable' }
  }
  const cta = mov.cuenta_origen_id || mov.cuenta_destino_id
  if (cta) {
    const hit = mismoDia.find(c => (c.cuenta_origen_id || c.cuenta_destino_id) === cta)
    if (hit) return { comprobante: hit, motivo: 'Mismo día, mismo monto y la misma cuenta', fuerza: 'probable' }
  }
  return null
}
