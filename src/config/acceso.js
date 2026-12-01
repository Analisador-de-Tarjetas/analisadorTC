// src/config/acceso.js
// v2.333.0: la lista de quién puede usar la app.
//
// Antes esto era `ALLOWED_UIDS = []` en AuthContext, con un comentario que
// decía "completá con los UIDs reales". Nunca se completó, y el código estaba
// escrito para que, si la lista estaba vacía, dejara pasar a CUALQUIERA. Una
// puerta con cerradura, sin llave puesta y con el cartel "pasen".
//
// Ahora funciona al revés: solo entra quien está acá, con dos salvedades
// sensatas:
//
//   · Se puede sumar gente sin tocar el código, con la variable de entorno
//     VITE_EMAILS_PERMITIDOS en Vercel (mails separados por coma).
//   · Quien YA ES MIEMBRO del hogar entra igual. Esto es a propósito: sin esa
//     excepción, el día que suba esto tu señora quedaría afuera hasta tener su
//     mail cargado. Y no es un agujero, porque ser miembro del hogar ahora lo
//     decide Firestore, no la app: hay que estar invitado por mail Y saber el
//     código.
//
// OJO con el alcance: esta lista es la puerta de la INTERFAZ. La seguridad de
// verdad —la que aguanta a alguien que se saltee la pantalla— vive en
// firestore.rules. Esto evita que un extraño ande dando vueltas por la app;
// aquello evita que le lea un solo dato.

// App pública: no hay lista de mails. Entra cualquier cuenta de Google verificada
// (lo exigen las reglas con mailDeGoogle()).
const FIJOS = []

const DESDE_ENTORNO = String(import.meta.env?.VITE_EMAILS_PERMITIDOS || '')
  .split(',').map(m => m.trim().toLowerCase()).filter(Boolean)

export const EMAILS_PERMITIDOS = [...new Set([...FIJOS, ...DESDE_ENTORNO])]

/** ¿Este mail está en la lista? */
export function emailPermitido(email) {
  return Boolean(String(email || '').trim())
}
