// src/utils/erroresFirebase.js
//
// v2.420.0: TRADUCIR LOS ERRORES DE FIRESTORE A ALGO QUE SE PUEDA HACER.
//
// Hasta acá, cuando una escritura fallaba, el error se iba a `console.error` y
// en la pantalla no pasaba nada: apretabas Guardar, decía "Guardando…" y
// quedaba todo igual. Desde afuera eso no se distingue de un botón roto — y
// es exactamente lo que pasó al estrenar el módulo del colegio.
//
// El caso que más importa es `permission-denied`, porque tiene una causa
// concreta y una solución de un minuto: `firestore.rules` se publica A MANO en
// la consola de Firebase, así que cada colección nueva no existe para el
// servidor hasta que alguien va y pega el archivo. Que el mensaje lo diga es la
// diferencia entre "no anda" y "ah, me faltó publicar las reglas".

const CODIGOS = {
  'permission-denied': {
    titulo: '🔒 Firestore no te deja escribir acá',
    detalle: 'Casi siempre es que faltan publicar las reglas: se pegan a mano en '
           + 'Firebase Console → Firestore → Reglas → Publicar. Hasta que eso pase, '
           + 'las colecciones nuevas no existen para el servidor.',
  },
  'unavailable': {
    titulo: '📡 Sin conexión con la base',
    detalle: 'Lo que cargues ahora se guarda igual y sube solo cuando vuelva la señal. '
           + 'Ojo: lo que se guarda de a varios a la vez (armar el mes, una carga de nafta, '
           + 'una lectura del auto) SÍ necesita señal — eso no se puede encolar.',
  },
  // v2.549.0: dos escrituras tocando el mismo documento al mismo tiempo. Se
  // reintenta solo; si llegó hasta acá es que no alcanzó.
  'aborted': {
    titulo: '🔁 Se cruzaron dos cambios',
    detalle: 'Alguien más (o vos, desde otra pantalla) tocó lo mismo al mismo tiempo. '
           + 'Probá de nuevo: ahora tenés el dato actualizado.',
  },
  'failed-precondition': {
    titulo: '⚙️ A Firestore le falta un índice',
    detalle: 'Abrí la consola del navegador: el error trae un link que lo crea de una.',
  },
  'unauthenticated': {
    titulo: '👤 Se cerró la sesión',
    detalle: 'Volvé a entrar con tu cuenta de Google.',
  },
  // ─── v2.550.0: SE ACABÓ LA CUOTA DEL DÍA ───
  //
  // El plan gratuito de Firestore (Spark) tiene un tope DIARIO por proyecto:
  // 50.000 lecturas, 20.000 escrituras y 20.000 borrados. Al llegar al tope,
  // TODO el proyecto empieza a rechazar con `resource-exhausted` y el mensaje
  // crudo que llega es "Quota exceeded." — que no dice ni qué se acabó, ni que
  // se repone solo, ni que los datos están intactos.
  //
  // El contador se reinicia a la medianoche del Pacífico, que en Argentina son
  // las 4 o 5 de la mañana según la época del año.
  'resource-exhausted': {
    titulo: '📊 Se acabó la cuota de hoy',
    detalle: 'El plan gratuito de Firestore tiene un tope por día (50.000 lecturas y '
           + '20.000 escrituras para todo el proyecto) y hoy se llegó. No se perdió nada: '
           + 'el contador se repone solo a la medianoche de California, o sea entre las 4 y '
           + 'las 5 de la mañana de acá. Si pasa seguido, la solución de fondo es pasar el '
           + 'proyecto al plan Blaze en Firebase Console (se paga por uso y para una casa '
           + 'son centavos).',
  },
}

/**
 * @returns { titulo, detalle, codigo } — siempre algo mostrable, nunca null.
 */
export function mensajeDeError(err) {
  const codigo = err?.code || ''
  const conocido = CODIGOS[codigo]
  if (conocido) return { ...conocido, codigo }
  // v2.550.0: el "Quota exceeded." pelado, sin código, también es la cuota
  if (/quota exceeded/i.test(err?.message || '')) {
    return { ...CODIGOS['resource-exhausted'], codigo: codigo || 'resource-exhausted' }
  }
  return {
    titulo: '⚠️ No se pudo guardar',
    detalle: err?.message || 'Probá de nuevo. Si sigue pasando, mirá la consola del navegador.',
    codigo,
  }
}

/** ¿Es el error de "faltan publicar las reglas"? */
export const esPermisoDenegado = (err) => err?.code === 'permission-denied'

/**
 * v2.550.0: ¿es la cuota diaria del plan gratuito?
 *
 * Se mira también el texto porque no todas las capas del SDK traen el `code`:
 * en una transacción, lo que llega a veces es solo "Quota exceeded.".
 */
export const esCuotaAgotada = (err) =>
  err?.code === 'resource-exhausted' || /quota exceeded/i.test(err?.message || '')
