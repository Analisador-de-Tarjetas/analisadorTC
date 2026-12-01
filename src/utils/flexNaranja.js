// src/utils/flexNaranja.js
// v2.265.0: cómo se llama un Pago FLEX en el resumen de Naranja.
//
// El problema: la app registraba el plan FLEX como "🍊 Pago FLEX", pero el mes
// siguiente el resumen del banco trae ese mismo plan con SU nombre —"OPCION
// ELEGIDA 07/26"— y el importador no los reconocía como lo mismo. Resultado:
// el FLEX entraba de nuevo, duplicado.
//
// La conciliación compara con `claveSimilitud`, que borra los números sueltos:
//   "OPCION ELEGIDA 07/26" → "opcion elegida"
//   "OPCION ELEGIDA 08/26" → "opcion elegida"
// Así que alcanza con guardar el plan con el nombre en el formato del banco
// para que el mes que viene se reconozca solo. El nombre lindo va en
// `nombre_real`, que es lo que se muestra en pantalla.

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
               'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE']

/** Como lo escribe Naranja en el resumen. */
const NOMBRE_FLEX_BASE = 'OPCION ELEGIDA'

/** ¿Este nombre es el del renglón que el banco usa para un plan FLEX? */
const esNombreFlexDelBanco = (nombre) =>
  /opci[oó]n\s*eleg/i.test(String(nombre || ''))

/**
 * El nombre que usaron los FLEX anteriores de esta tarjeta, para copiarle el
 * formato. Se buscan los renglones del BANCO (los que dicen "opción elegida"),
 * no los que escribimos nosotros, así no terminamos copiándonos a nosotros
 * mismos. Devuelve null si es el primer FLEX de la tarjeta.
 */
function nombreFlexPrevio(comprobantes = [], tarjetaId = null) {
  const candidatos = (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => c && (!tarjetaId || c.cuenta_origen_id === tarjetaId))
    .map(c => ({
      fecha: String(c.fecha || ''),
      // el crudo del banco primero: es el que tiene el formato que buscamos
      nombre: [c.receptor, c.nombre_real].find(esNombreFlexDelBanco) || null,
    }))
    .filter(x => x.nombre)
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
  return candidatos[0]?.nombre?.trim() || null
}

/**
 * El nombre del plan FLEX que se toma en `mesKey` (YYYY-MM), copiando el
 * formato del `modelo` si hay uno anterior.
 *
 * Se respetan las tres formas en que puede venir escrito el mes:
 *   "OPCION ELEGIDA 07/26"   → 08/26
 *   "OPCION ELEGIDA 07/2026" → 08/2026
 *   "OPCION ELEGIDA JULIO"   → AGOSTO
 * y si el modelo no trae mes, se le agrega en el formato numérico corto.
 */
function nombreFlexParaMes(mesKey, modelo = null) {
  const [anio, mes] = String(mesKey || '').split('-')
  const nMes = Number(mes)
  if (!anio || !(nMes >= 1 && nMes <= 12)) return (modelo || NOMBRE_FLEX_BASE).trim()

  const mm    = String(nMes).padStart(2, '0')
  const yy    = anio.slice(-2)
  const largo = MESES[nMes - 1]
  const base  = (modelo || NOMBRE_FLEX_BASE).trim()

  // 1) Ya trae el mes en números: se reemplaza respetando si el año va con 2 o 4
  const numerico = base.match(/(\d{1,2})\s*([/-])\s*(\d{2,4})/)
  if (numerico) {
    const anioDestino = numerico[3].length === 4 ? anio : yy
    return base.replace(numerico[0], `${mm}${numerico[2]}${anioDestino}`)
  }

  // 2) Trae el mes escrito con letras (entero o abreviado a 3)
  const conLetras = new RegExp(`\\b(${MESES.map(m => m.slice(0, 3)).join('|')})[A-ZÁÉÍÓÚ]*\\b`, 'i')
  const enLetras = base.match(conLetras)
  if (enLetras) {
    // se mantiene si estaba abreviado y si estaba en mayúsculas
    const abreviado = enLetras[0].length <= 4
    const destino   = abreviado ? largo.slice(0, 3) : largo
    const comoVenia = enLetras[0] === enLetras[0].toUpperCase() ? destino : capitalizar(destino)
    return base.replace(enLetras[0], comoVenia)
  }

  // 3) No traía mes: se lo agregamos, que es lo que hace el banco
  return `${base} ${mm}/${yy}`
}

const capitalizar = (s) => s.charAt(0) + s.slice(1).toLowerCase()

/** Atajo: el nombre del FLEX de `mesKey` para esta tarjeta. */
export function nombreFlex(mesKey, comprobantes = [], tarjetaId = null) {
  return nombreFlexParaMes(mesKey, nombreFlexPrevio(comprobantes, tarjetaId))
}
