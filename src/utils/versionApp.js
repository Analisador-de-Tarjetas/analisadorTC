// src/utils/versionApp.js
//
// v2.595.0: LA LÓGICA DE "¿ESTOY EN LA VERSIÓN BUENA?", EN UN SOLO LADO.
//
// Hasta acá la decisión vivía adentro de `AvisoVersion.jsx` y la prueba tenía
// su PROPIA COPIA de esa decisión, escrita a mano ("la misma decisión que toma
// AvisoVersion"). Una prueba que copia lo que prueba no puede fallar: si
// alguien rompe el componente, la copia sigue verde y el control nunca avisa.
// Es el mismo problema que este archivo arregla para la app —una sola fuente—
// aplicado a su propio control.
//
// ⚠️ Y dos pantallas leen esto: el cartel de "hay una versión nueva" y el panel
// de Ajustes → Datos. Si decidieran distinto, el cartel podría estar diciendo
// "actualizá" mientras el panel dice "estás al día".

/** Qué hacer al detectar la versión publicada. */
export function queHacerConLaVersion({ corriendo, publicada, esArranque, yaIntente } = {}) {
  if (!publicada || publicada === corriendo) return 'nada'
  // Arrancar en una versión vieja es peor que enterarse tarde: lo que estás
  // mirando YA es la equivocada. Se recarga sola, una vez (el freno evita el
  // bucle si la recarga no alcanzara).
  if (esArranque && yaIntente !== publicada) return 'recargar'
  // Ya estabas usando la app: recargar de sorpresa te borraría el gasto a
  // medio cargar. Se avisa y decidís vos.
  return 'avisar'
}

/**
 * ⚠️ v2.623.0: ¿ACABO DE ACTUALIZARME SOLO?
 *
 * "Antes me aparecía en la pantalla donde pongo la contraseña, cuando había una
 * actualización, para dar en Actualizar. Ahora no, desde hace varias versiones."
 *
 * No se rompió: lo reemplazamos en la v2.446.0. Antes, arrancar con una versión
 * vieja mostraba un cartel con un botón; ahora la app se recarga sola, porque
 * arrancar viejo es peor que enterarse tarde —lo que estás mirando YA es la
 * versión equivocada— y en el arranque no hay nada a medio cargar que perder.
 *
 * Pero el reemplazo se comió la mitad visible: antes veías que algo pasaba y
 * decidías; ahora no ves nada. Y "no veo nada" es indistinguible de "no se
 * actualiza", que es justo la queja. La mejora se quedó sin su aviso.
 *
 * `yaIntente` guarda la versión que se fue a buscar al recargar. Si al volver
 * estamos CORRIENDO esa versión, la recarga funcionó: se puede decir.
 *
 * ⚠️ Si son distintas, la recarga NO alcanzó — y ahí no hay que felicitar a
 * nadie: `queHacerConLaVersion` devuelve 'avisar' y sale el cartel de siempre.
 */
export const seAcabaDeActualizar = (corriendo, yaIntente) =>
  !!corriendo && !!yaIntente && corriendo === yaIntente

/**
 * "recién" · "hace 3 min" · "hace 2 días".
 *
 * ⚠️ v2.595.0: lo usa el panel para DOS cosas distintas —cuándo se publicó la
 * versión del servidor y cuándo fue la última vez que preguntamos— y esa
 * segunda es la que faltaba. Ver `PanelActualizacion`.
 */
export function hace(iso) {
  const ms = Date.now() - (typeof iso === 'number' ? iso : Date.parse(iso || ''))
  if (!Number.isFinite(ms) || ms < 0) return ''
  const min = Math.floor(ms / 60000)
  if (min < 1)   return 'recién'
  if (min < 60)  return `hace ${min} min`
  const hs = Math.floor(min / 60)
  if (hs < 24)   return `hace ${hs} h`
  const dias = Math.floor(hs / 24)
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`
}

/**
 * Cada cuánto vuelve a preguntar el panel MIENTRAS ESTÁ ABIERTO.
 *
 * ⚠️ Esto es el arreglo del problema que se repitió tres veces: el panel
 * preguntaba UNA sola vez, al abrirse. Quedarse mirándolo esperando que salga
 * la versión nueva —que es exactamente lo que uno hace— no servía de nada: el
 * número no se movía nunca, aunque el deploy hubiera terminado hace rato. La
 * app parecía estar mintiendo cuando en realidad no había vuelto a mirar.
 *
 * 15 segundos es barato: `version.json` son 60 bytes de un CDN, no una lectura
 * de Firestore. Y solo mientras el panel está abierto y a la vista.
 */
export const CADA_CUANTO_MIRA_EL_PANEL = 15000

/** Un deploy de Vercel tarda esto, más o menos. Para poder decirlo. */
export const TARDA_UN_DEPLOY_MIN = 5

/**
 * ⚠️ v2.620.0: CUÁNTO TARDÓ EN SALIR.
 *
 * "Se sigue demorando el deploy" — tres veces la misma frase y ninguna con un
 * número. El panel decía "se publicó hace 8 minutos", pero contra nada: eso
 * puede ser "tardó ocho minutos en compilar" o "salió en dos y hace seis que
 * está listo y vos no recargaste". Son problemas opuestos y se leían igual.
 *
 * Desde esta versión el `version.json` trae también la hora del commit, así que
 * la resta se puede hacer y la demora deja de ser una sensación.
 *
 * ⚠️ Mide del COMMIT al BUILD. Después Vercel todavía sube los archivos y los
 * propaga por el CDN, así que el número es un PISO, no el total — y se dice,
 * porque un piso presentado como total es un número mentiroso.
 *
 * @returns { minutos, texto } o null si falta alguna de las dos puntas
 */
export function demoraDelDeploy(commitEn, publicadoEn) {
  const a = Date.parse(commitEn || '')
  const b = Date.parse(publicadoEn || '')
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  const ms = b - a
  if (ms < 0) return null            // relojes cruzados: mejor no decir nada
  const min = Math.round(ms / 60000)
  return { minutos: min, texto: min < 1 ? 'menos de 1 min' : `${min} min` }
}
