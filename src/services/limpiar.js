// src/services/limpiar.js
//
// v2.451.0: SOLA, PARA NO CERRAR UN CÍRCULO.
//
// Esta función vivía en `escribir.js`. Y `escribir.js` importa los ayudantes
// de la bitácora, mientras que la bitácora importaba `limpiar` de vuelta:
//
//     escribir.js  →  bitacoraService.js  →  escribir.js
//
// Eso es un import circular, y en el paquete final se traduce en que uno de
// los dos archivos se evalúa viendo al otro a medio construir. El síntoma es
// el error "Cannot access 'v' before initialization" y una pantalla que se
// cae entera al abrirse — que es exactamente lo que pasó en la v2.441.0, y
// se manifestó recién al entrar a Admin.
//
// Acá abajo no hay ningún import: por eso el círculo no se puede volver a
// cerrar por este lado. La regla general está en `scripts/check-ciclos.mjs`.

/**
 * Saca lo que Firestore no puede guardar, o no debería.
 *
 *   · las claves que arrancan con `_` son cálculos de la pantalla, no datos
 *   · `undefined` hace fallar la escritura entera
 *   · NaN e Infinity se guardan y envenenan todas las sumas que los toquen
 *
 * Baja por los objetos y arrays anidados, pero NO desarma los Timestamp ni los
 * Date de Firestore: esos son objetos con clase propia y hay que dejarlos
 * pasar enteros.
 */
export function limpiar(datos) {
  const valor = (v) => {
    if (Array.isArray(v)) return v.map(valor).filter(x => x !== undefined)
    if (v && typeof v === 'object' && v.constructor === Object) return limpiar(v)
    return v
  }
  const out = {}
  Object.entries(datos || {}).forEach(([k, v]) => {
    if (k.startsWith('_')) return
    if (v === undefined) return
    if (typeof v === 'number' && !Number.isFinite(v)) return
    out[k] = valor(v)
  })
  return out
}
