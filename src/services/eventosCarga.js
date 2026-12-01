// src/services/eventosCarga.js
// v3.9.0: 🎉 asociar a un evento lo que se acaba de cargar.
//
// Lo llama `DirectorioContext.onComprobanteGuardado`, que es por donde pasan
// las cinco puertas de carga. El movimiento YA está guardado: si la asociación
// falla, queda anotado el fallo con el id del movimiento y se reintenta sobre
// ESE id (ver utils/eventoEnCarga.js). Nunca se vuelve a guardar el gasto.
import { idGuardado, patasGuardadasDe } from './comprobantesService'
import { asignarAEvento } from './eventosService'
import { montoAsignable } from '../utils/eventos'
import { tomarEventoEnCarga, anotarFallo, soltarEventoEnCarga } from '../utils/eventoEnCarga'

/** Las patas a asociar: el ticket dividido entero, o el movimiento solo. */
function patasDe(comprobante) {
  if (comprobante?.division_id) {
    const patas = patasGuardadasDe(comprobante.division_id)
    if (patas.length) return patas
  }
  const id = idGuardado(comprobante)
  return id ? [{ ...comprobante, id }] : []
}

/**
 * @returns { asociados, fallo } — fallo = mensaje si no se pudo
 */
export async function asociarLoCargado(comprobante, { hogarId, user, pendiente = null } = {}) {
  const ev = pendiente || tomarEventoEnCarga()
  if (!ev) return { asociados: 0, fallo: null }
  const patas = patasDe(comprobante).filter(p => montoAsignable(p) > 0)
  if (!patas.length) {
    // Un ingreso que no es aporte, una interna: no se asocia, y se avisa.
    const id = idGuardado(comprobante)
    const msg = 'Lo que guardaste no es un gasto del evento (una transferencia entre tus cuentas, un pago de tarjeta…): no se asoció.'
    anotarFallo(ev, id, msg)
    return { asociados: 0, fallo: msg }
  }
  let asociados = 0
  for (const p of patas) {
    try {
      await asignarAEvento({ comprobante: p, eventoId: ev.eventoId,
        partes: [{ rubroId: ev.rubroId, monto: montoAsignable(p) }], hogarId, user })
      asociados++
    } catch (e) {
      const msg = e?.message || 'No se pudo asociar'
      anotarFallo(ev, p.id, msg)
      return { asociados, fallo: msg }
    }
  }
  return { asociados, fallo: null }
}

/** "Reintentar" desde el aviso: asocia el movimiento que ya quedó guardado. */
export async function reintentarAsociacion(pendiente, comprobante, { hogarId, user }) {
  if (!comprobante?.id) throw new Error('No encuentro el movimiento: asociálo desde el evento')
  await asignarAEvento({ comprobante, eventoId: pendiente.eventoId,
    partes: [{ rubroId: pendiente.rubroId, monto: montoAsignable(comprobante) }], hogarId, user })
  soltarEventoEnCarga()
}
