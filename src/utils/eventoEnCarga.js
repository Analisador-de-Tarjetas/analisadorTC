// src/utils/eventoEnCarga.js
// v3.9.0: 🎉 "LO QUE CARGUE AHORA VA A ESTE EVENTO".
//
// Las cinco puertas de carga terminan TODAS en
// `DirectorioContext.onComprobanteGuardado` (la agenda aprende ahí). Por eso la
// asociación con un evento no se arma en cada formulario: el formulario (o el
// botón "+ Cargar gasto" del evento) deja anotado acá a qué evento y rubro va,
// y `onComprobanteGuardado` lo consume con el movimiento YA guardado.
//
// ⚠️ El movimiento se guarda primero y la asociación después. Si la
// asociación falla, el movimiento NO se vuelve a guardar: queda anotado el
// fallo con el id del movimiento y "Reintentar" asocia ESE id (el doc de la
// asociación tiene id fijo, así que reintentar no duplica nada).
//
// ⚠️ Se ve siempre: mientras haya algo anotado, cada formulario de carga lo
// muestra con su ✕. Vence a los 30 minutos para que un "+ Cargar gasto"
// abandonado no se le pegue a la compra de mañana.

const CLAVE = 'gf_evento_en_carga'
const VENCE_MS = 30 * 60 * 1000
const oyentes = new Set()
let memoria = null

function leer() {
  if (memoria) return memoria
  try {
    const raw = localStorage.getItem(CLAVE)
    memoria = raw ? JSON.parse(raw) : null
  } catch { memoria = null }
  return memoria
}

function guardar(v) {
  memoria = v
  try {
    if (v) localStorage.setItem(CLAVE, JSON.stringify(v))
    else localStorage.removeItem(CLAVE)
  } catch { /* sin almacenamiento: queda en memoria */ }
  oyentes.forEach(f => { try { f() } catch { /* nada */ } })
}

/** Lo anotado, o null si no hay o venció. */
export function eventoEnCarga(ahora = Date.now()) {
  const v = leer()
  if (!v) return null
  if (!v.fallo && ahora - (v.desde || 0) > VENCE_MS) { guardar(null); return null }
  return v
}

/** Anotar a qué evento (y rubro) va lo próximo que se cargue. */
export function anotarEventoEnCarga({ eventoId, rubroId = null, nombre = '', rubro = '' }) {
  if (!eventoId) return guardar(null)
  guardar({ eventoId, rubroId: rubroId || null, nombre, rubro, desde: Date.now() })
}

export const soltarEventoEnCarga = () => guardar(null)

/** Lo toma `onComprobanteGuardado`: lo devuelve y lo saca. */
export function tomarEventoEnCarga() {
  const v = eventoEnCarga()
  if (!v || v.fallo) return null
  guardar(null)
  return v
}

/** La asociación falló: queda anotado CON el movimiento ya guardado. */
export function anotarFallo(v, comprobanteId, mensaje = '') {
  guardar({ ...v, fallo: { comprobanteId, mensaje }, desde: Date.now() })
}

export function suscribirEventoEnCarga(f) { oyentes.add(f); return () => oyentes.delete(f) }

/** Para las pruebas. */
export function _reiniciarEventoEnCarga() { memoria = null; try { localStorage.removeItem(CLAVE) } catch { /* nada */ } }
