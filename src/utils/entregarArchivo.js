// src/utils/entregarArchivo.js
//
// v2.468.0: CÓMO LLEGA EL ARCHIVO A MANOS DEL QUE LO PIDIÓ.
//
// Los cinco generadores de PDF y el de la imagen del día terminaban todos con
// el mismo bloque copiado: probar `navigator.share` y, si no, descargar. Ese
// bloque tenía un problema en la computadora.
//
// Chrome de escritorio TAMBIÉN sabe compartir archivos. Así que en la PC,
// pedir un PDF abría la ventana de "compartir con…" del sistema, llena de
// aplicaciones que uno no tiene instaladas —WhatsApp de escritorio, por
// ejemplo— y el archivo no se guardaba en ningún lado. En el teléfono esa
// ventana es exactamente lo que uno quiere; en la compu, lo que uno quiere es
// el archivo en una carpeta.
//
// La regla, entonces, no es "¿el navegador sabe compartir?" sino "¿esto es un
// teléfono?":
//   · teléfono  → la ventana de compartir de siempre (WhatsApp, mail, notas)
//   · compu     → se descarga, y si el navegador lo permite se abre el
//                 "Guardar como" para elegir la carpeta
//
// Y en los dos casos, si algo falla, siempre queda la descarga común: un
// archivo generado que no se entrega es peor que uno feo.

/**
 * ¿Estamos en un teléfono o una tablet?
 *
 * Se mira el PUNTERO, no el ancho de la pantalla: una ventana angosta en la
 * compu sigue siendo una compu, y ahí compartir no sirve. `pointer: coarse`
 * es el dedo. El user agent queda de respaldo para los navegadores viejos que
 * no soportan esa consulta.
 */
export function esTactil(win = typeof window === 'undefined' ? null : window) {
  if (!win) return false
  try {
    if (win.matchMedia?.('(pointer: coarse)')?.matches) return true
  } catch { /* matchMedia puede no estar */ }
  const ua = String(win.navigator?.userAgent || '')
  return /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(ua)
}

/**
 * Descarga con el diálogo "Guardar como" cuando el navegador lo tiene
 * (Chrome y Edge de escritorio). Devuelve:
 *   'guardado'  eligió la carpeta y se guardó
 *   'cancelado' cerró el diálogo — no hay que descargar nada por atrás
 *   null        el navegador no sabe hacerlo: que siga la descarga común
 */
async function guardarComo(blob, nombre, win) {
  const picker = win?.showSaveFilePicker
  if (typeof picker !== 'function') return null
  try {
    // El tipo va SIN sus parámetros: el de un CSV es
    // "text/csv;charset=utf-8;" y con eso el diálogo se planta (y caeríamos en
    // la descarga común sin necesidad).
    const tipo = String(blob.type || 'application/octet-stream').split(';')[0].trim()
    const ext = `.${nombre.split('.').pop()}`
    const handle = await picker.call(win, {
      suggestedName: nombre,
      types: [{ description: ext.slice(1).toUpperCase(), accept: { [tipo]: [ext] } }],
    })
    const escritor = await handle.createWritable()
    await escritor.write(blob)
    await escritor.close()
    return 'guardado'
  } catch (e) {
    // El usuario cerró el diálogo: no se descarga por atrás, sería tratarlo de
    // "no entendiste". Cualquier otro error sí cae en la descarga común
    // (típico: el permiso pide un gesto y el PDF tardó en armarse).
    if (e?.name === 'AbortError') return 'cancelado'
    return null
  }
}

/** La descarga de toda la vida: va a la carpeta de Descargas. */
function descargarSuelto(blob, nombre, doc, win) {
  const url = win.URL.createObjectURL(blob)
  const a = doc.createElement('a')
  a.href = url
  a.download = nombre
  doc.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => win.URL.revokeObjectURL(url), 5000)
  return 'descargado'
}

/**
 * Entrega un archivo ya generado.
 *
 * @param blob        el archivo
 * @param nombre      cómo se va a llamar
 * @param opciones.titulo  el título de la ventana de compartir
 * @param opciones.modo    'auto' (según el aparato) | 'compartir' | 'descargar'
 * @returns 'compartido' | 'guardado' | 'descargado' | 'cancelado'
 */
export async function entregarArchivo(blob, nombre, opciones = {}) {
  const {
    titulo = nombre,
    modo = 'auto',
    win = window,
    doc = document,
  } = opciones
  const nav = win.navigator

  const compartir = modo === 'compartir' || (modo === 'auto' && esTactil(win))

  if (compartir && typeof nav?.share === 'function') {
    try {
      const file = new win.File([blob], nombre, { type: blob.type || 'application/octet-stream' })
      if (nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: titulo })
        return 'compartido'
      }
    } catch (e) {
      // Cerrar la ventana de compartir es una decisión, no un error: no se
      // descarga nada por atrás.
      if (e?.name === 'AbortError') return 'cancelado'
      // Cualquier otra cosa (el navegador dijo que sabía y no supo) cae abajo
    }
  }

  const guardado = await guardarComo(blob, nombre, win)
  if (guardado) return guardado
  return descargarSuelto(blob, nombre, doc, win)
}
