// src/utils/cambiosDeMapa.js
//
// v2.895.0: QUÉ CAMBIÓ DE VERDAD en un mapa del hogar, hoja por hoja.
//
// Los ajustes del hogar que son mapas (topes de cada bloque, días sin clase,
// colores de los planes…) se guardaban ENTEROS: la pantalla armaba el mapa
// nuevo con SU copia del hogar y lo escribía encima. Si el otro miembro había
// cambiado otra clave del mismo mapa —el tope de OTRO bloque— esa escritura
// se lo borraba sin que nadie se enterara.
//
// Esto compara el mapa de antes (del que partió la pantalla) con el de después
// y devuelve SOLO las rutas que cambiaron. Escribiendo esas rutas, lo que cambió
// el otro en las demás claves queda como está en el servidor.
//
// ⚠️ La comparación es contra el `previo` que USÓ la pantalla, no contra lo
// último que llegó: si se comparara con lo último, una clave que el otro sumó
// recién y que la pantalla no conocía aparecería "borrada" y se borraría.
// ⚠️ Los arrays y los valores sueltos se escriben enteros: un array no tiene
// claves estables (el orden es dato).
// Función pura: no sabe de Firestore. El service traduce `borrar` a deleteField.

const esMapa = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && v.constructor === Object

const igual = (a, b) => {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((x, i) => igual(x, b[i]))
  }
  if (esMapa(a) && esMapa(b)) {
    const ka = Object.keys(a), kb = Object.keys(b)
    if (ka.length !== kb.length) return false
    return ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && igual(a[k], b[k]))
  }
  // NaN contra NaN no "cambió"
  return typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)
}

/**
 * @param previo  el mapa del que partió la pantalla
 * @param nuevo   el mapa que quiere dejar
 * @returns [{ ruta: [clave, subclave…], valor } | { ruta, borrar: true }]
 *          vacío si no cambió nada (y entonces no hay que escribir)
 */
export function cambiosDeMapa(previo, nuevo) {
  const out = []
  const recorrer = (a, b, ruta) => {
    const claves = new Set([...Object.keys(a || {}), ...Object.keys(b || {})])
    for (const k of claves) {
      const r = [...ruta, k]
      const tenia = a && Object.prototype.hasOwnProperty.call(a, k) && a[k] !== undefined
      const tiene = b && Object.prototype.hasOwnProperty.call(b, k) && b[k] !== undefined
      if (!tiene) { if (tenia) out.push({ ruta: r, borrar: true }); continue }
      if (tenia && igual(a[k], b[k])) continue
      // Un mapa adentro de un mapa que ya existía: se baja un nivel, así dos
      // personas tocando campos distintos de la misma entrada no se pisan.
      if (tenia && esMapa(a[k]) && esMapa(b[k])) recorrer(a[k], b[k], r)
      else out.push({ ruta: r, valor: b[k] })
    }
  }
  recorrer(esMapa(previo) ? previo : {}, esMapa(nuevo) ? nuevo : {}, [])
  return out
}
