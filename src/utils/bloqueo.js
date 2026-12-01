// src/utils/bloqueo.js
import { APP_NOMBRE } from '../data/app' // v2.426.0
// v2.333.0: CANDADO DE LA APP — huella / cara, o PIN.
//
// Qué problema resuelve y cuál NO:
//
//   SÍ  → alguien agarra tu celular desbloqueado (se lo prestaste, quedó sobre
//         la mesa, te lo afanaron abierto) y abre la app. Sin el candado, ve
//         todo. Es exactamente el mismo caso para el que Mercado Pago o Brubank
//         te piden la huella aunque el teléfono ya esté desbloqueado.
//
//   NO  → alguien con tiempo, tu celular y ganas de meterse en las tripas del
//         navegador. Los datos igual están en el disco del teléfono (modo
//         offline) y esta verificación corre en el mismo dispositivo. Un candado
//         de app es un candado de app, no una caja fuerte.
//
// Cómo funciona la huella (WebAuthn):
//
//   La app le pide al sistema operativo que cree una CREDENCIAL de plataforma
//   (`navigator.credentials.create`). El celular guarda una clave privada en su
//   chip seguro y solo la usa si vos ponés la huella o la cara. Después, para
//   desbloquear, la app pide una firma (`navigator.credentials.get`): si el
//   teléfono la devuelve, es porque te verificó. La huella NUNCA sale del
//   dispositivo ni la ve la app — nosotros nunca vemos tu huella, solo el
//   "sí, es él" del sistema.
//
// El PIN es el plan B (celu sin lector, o navegador que no lo soporta): se
// guarda solo el hash SHA-256 con una sal al azar, nunca el número.
//
// Si te olvidás el PIN o cambiás de teléfono: cerrás sesión y listo. Al salir se
// borra la configuración del candado y volvés a entrar con Google. No es un
// agujero: quien tenga tu cuenta de Google entra igual con o sin candado.

const KEY = 'gf_bloqueo'
const KEY_FONDO = 'gf_bloqueo_fondo'
const KEY_FALLOS = 'gf_bloqueo_fallos' // v2.683.0

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const deB64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const azar = (n = 32) => crypto.getRandomValues(new Uint8Array(n))

// `minutos`         → al volver del segundo plano (cambiaste de app, apagaste
//                      la pantalla), cuánto tiempo vale el desbloqueo anterior.
// `minutosInactivo` → v2.334.0: con la pestaña ABIERTA y a la vista, cuánto
//                      aguanta sin que toques nada antes de volver a cerrarse.
//                      Es el caso de la compu: dejás Chrome abierto con la app
//                      y te vas. 0 = no se cierra sola por inactividad.
const CONFIG_VACIA = {
  activo: false, metodo: null, credencialId: null, pinHash: null, pinSalt: null,
  minutos: 2, minutosInactivo: 15,
}

export function leerConfig() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...CONFIG_VACIA, ...JSON.parse(raw) } : { ...CONFIG_VACIA }
  } catch { return { ...CONFIG_VACIA } }
}

export function guardarConfig(cfg) {
  try { localStorage.setItem(KEY, JSON.stringify(cfg)) } catch {}
  return cfg
}

export function borrarConfig() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(KEY_FONDO); localStorage.removeItem(KEY_FALLOS) } catch {}
}

/** ¿Este dispositivo puede pedir huella/cara? */
export async function hayBiometria() {
  try {
    if (!window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable) return false
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch { return false }
}

/** Da de alta la huella de ESTE dispositivo. Devuelve la config nueva. */
export async function registrarBiometria(user, minutos = 2) {
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: azar(),
      rp:   { name: APP_NOMBRE, id: location.hostname },
      user: {
        id: new TextEncoder().encode(user?.uid || 'usuario'),
        name: user?.email || 'usuario',
        displayName: user?.displayName || user?.email || 'Usuario',
      },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',   // el lector del propio celular
        userVerification: 'required',          // huella/cara/PIN del sistema, sí o sí
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
    },
  })
  if (!cred) throw new Error('No se pudo registrar la huella')
  return guardarConfig({ ...leerConfig(), activo: true, metodo: 'biometria', credencialId: b64(cred.rawId), minutos })
}

/** Pide la huella. `true` si el sistema te verificó. */
export async function verificarBiometria(cfg = leerConfig()) {
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: azar(),
      allowCredentials: cfg.credencialId
        ? [{ id: deB64(cfg.credencialId), type: 'public-key' }]
        : [],
      userVerification: 'required',
      timeout: 60000,
    },
  })
  return !!assertion
}

async function hashPin(pin, saltB64) {
  const datos = new TextEncoder().encode(`${saltB64}:${pin}`)
  return b64(await crypto.subtle.digest('SHA-256', datos))
}

export async function registrarPin(pin, minutos = 2) {
  if (!/^\d{4,8}$/.test(String(pin || ''))) throw new Error('El PIN tiene que ser de 4 a 8 números')
  const salt = b64(azar(16))
  return guardarConfig({ ...leerConfig(), activo: true, metodo: 'pin', pinSalt: salt, pinHash: await hashPin(pin, salt), minutos })
}

export async function verificarPin(pin, cfg = leerConfig()) {
  if (!cfg.pinHash || !cfg.pinSalt) return false
  return (await hashPin(String(pin || ''), cfg.pinSalt)) === cfg.pinHash
}

/**
 * v2.334.0: ¿pasó el tiempo de inactividad? `ultimaActividad` es un timestamp.
 * Con 0 minutos configurados, nunca.
 */
export function venciPorInactividad(ultimaActividad, cfg = leerConfig()) {
  const min = Number(cfg.minutosInactivo)
  if (!min || min <= 0) return false
  return (Date.now() - (ultimaActividad || Date.now())) >= min * 60_000
}

/** Marca el momento en que la app se fue a segundo plano. */
export function marcarFondo() {
  try { localStorage.setItem(KEY_FONDO, String(Date.now())) } catch {}
}

/**
 * ¿Hay que volver a pedir la huella al volver del fondo?
 * Sí cuando pasaron más minutos de los configurados (0 = siempre).
 */
export function venceElPermiso(cfg = leerConfig()) {
  try {
    const desde = Number(localStorage.getItem(KEY_FONDO) || 0)
    if (!desde) return false
    return (Date.now() - desde) >= Math.max(Number(cfg.minutos) || 0, 0) * 60_000
  } catch { return true }
}

// ─── v2.683.0: LÍMITE DE INTENTOS DEL PIN ───
// Un PIN de 4 dígitos son 10.000 combinaciones: sin freno, alguien con tu
// teléfono en la mano lo saca probando. Desde el 5° error hay que esperar (30 s,
// y se duplica), y al 10° se cierra la sesión — que además borra la copia de
// los datos del teléfono. Tu cuenta de Google no se toca: volvés a entrar con ella.
export const FALLOS_PARA_ESPERAR = 5
export const FALLOS_PARA_SALIR = 10

/** Cuántos segundos hay que esperar después de `fallos` errores seguidos. */
export function esperaTrasFallos(fallos) {
  if (fallos < FALLOS_PARA_ESPERAR) return 0
  return Math.min(30 * 2 ** (fallos - FALLOS_PARA_ESPERAR), 15 * 60)
}

export function leerFallos() {
  try { return JSON.parse(localStorage.getItem(KEY_FALLOS) || '{}') } catch { return {} }
}

/** Anota un error. Devuelve `{ fallos, hasta }`: hasta cuándo no se puede probar. */
export function registrarFallo(ahora = Date.now()) {
  const fallos = (Number(leerFallos().fallos) || 0) + 1
  const estado = { fallos, hasta: ahora + esperaTrasFallos(fallos) * 1000 }
  try { localStorage.setItem(KEY_FALLOS, JSON.stringify(estado)) } catch {}
  return estado
}

export function limpiarFallos() {
  try { localStorage.removeItem(KEY_FALLOS) } catch {}
}

/** Segundos que faltan para poder probar de nuevo (0 = ya se puede). */
export function segundosDeEspera(ahora = Date.now()) {
  return Math.max(0, Math.ceil(((Number(leerFallos().hasta) || 0) - ahora) / 1000))
}
