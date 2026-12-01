// src/utils/apiIA.js
// v2.333.0: ÚNICA puerta a la función de IA (`/api/extract`).
//
// Hasta acá cada pantalla llamaba a `fetch('/api/extract', ...)` por su cuenta y
// la función del servidor no preguntaba nunca quién era: con `Access-Control-
// Allow-Origin: *` y sin autenticación, cualquiera que supiera la dirección
// podía mandarle trabajo y gastar la cuenta de Anthropic. No se llevaba datos
// —se llevaba plata—, pero es un agujero igual.
//
// Ahora cada llamada viaja con el TOKEN de tu sesión de Firebase (un papelito
// firmado por Google que dice "este es el usuario X" y que vence en una hora).
// El servidor lo valida contra Google antes de hacer nada. Si no hay token o
// está vencido, no hay respuesta.
//
// Todo pasa por acá para que no vuelva a haber una llamada que se olvide del
// token: si mañana hace falta cambiar algo (reintentos, otra cabecera), es un
// solo lugar.

import { auth } from '../firebase'

/** El token de la sesión actual, o null si no hay nadie logueado. */
export async function tokenActual() {
  try { return (await auth.currentUser?.getIdToken?.()) || null }
  catch { return null }
}

/**
 * POST a /api/extract con el token puesto. Devuelve la Response tal cual, para
 * que cada pantalla siga manejando el error como venía haciéndolo.
 */
export async function fetchIA(payload) {
  const token = await tokenActual()
  const resp = await fetch('/api/extract', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  })
  anotarModelo(resp)
  return resp
}

// ─── v3.5.0: QUÉ MODELO CONTESTÓ ───
// El servidor prueba una lista y se queda con el primero que contesta, así
// que un modelo que falla no se nota (así se llegó a 19 días de quedarse sin
// IA, v3.4.0). Se anota en el teléfono cuál contestó la última vez y si fue
// el de respaldo; lo muestra Ajustes → Datos. Solo el nombre del modelo.
export const CLAVE_ULTIMA_IA = 'ia.ultima'

function anotarModelo(resp) {
  try {
    if (!resp?.ok || typeof resp.clone !== 'function') return
    resp.clone().json().then(j => {
      if (!j?.modelUsed) return
      localStorage.setItem(CLAVE_ULTIMA_IA, JSON.stringify({
        modelo: String(j.modelUsed).slice(0, 60), respaldo: j.respaldo === true, ms: Date.now(),
      }))
    }).catch(() => {})
  } catch { /* sin almacenamiento: no se anota */ }
}

/** Lo último anotado: { modelo, respaldo, ms } o null. */
export function ultimaIA() {
  try {
    const x = JSON.parse(localStorage.getItem(CLAVE_ULTIMA_IA) || 'null')
    return x && typeof x.modelo === 'string' && Number.isFinite(x.ms) ? x : null
  } catch { return null }
}
