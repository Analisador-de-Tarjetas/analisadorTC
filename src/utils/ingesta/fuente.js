// src/utils/ingesta/fuente.js
// v2.799.0: DE DÓNDE VINO UN MOVIMIENTO — solo para trazabilidad.
//
// ⚠️ Nada de esto se usa para clasificar: que algo venga "de Brubank" según el
// texto compartido no lo hace de Brubank (otra app puede escribir cualquier
// cosa). La cuenta la sigue decidiendo el resolvedor con lo que dice el
// comprobante. Esto queda guardado en `fuente` para saber cómo entró.
// Armados desde una lista y con claves calculadas: check-constantes toma una
// clave EN_MAYUSCULA de un objeto literal por una constante sin declarar.
import { sinAcentos } from '../textoPlano' // v2.832.0
export const SOURCE_TYPES = Object.freeze(Object.fromEntries(
  ['SHARE_TEXT', 'SHARE_IMAGE', 'SHARE_PDF', 'MANUAL', 'IMPORT'].map(t => [t, t])))

export const ROTULO_FUENTE = {
  [SOURCE_TYPES.SHARE_TEXT]: '📤 Compartido desde otra aplicación (texto)',
  [SOURCE_TYPES.SHARE_IMAGE]: '📤 Compartido desde otra aplicación (imagen)',
  [SOURCE_TYPES.SHARE_PDF]: '📤 Compartido desde otra aplicación (PDF)',
  [SOURCE_TYPES.MANUAL]: '✍️ Cargado en la app',
  [SOURCE_TYPES.IMPORT]: '📥 Importado',
}

// Para ADIVINAR de qué app vino (el sistema no lo dice). Es una pista, no un dato.
const APPS = ['Brubank', 'Naranja X', 'Mercado Pago', 'MODO', 'AstroPay', 'Ualá', 'Personal Pay', 'Lemon',
  'Belo', 'Prex', 'Cuenta DNI', 'Galicia', 'Santander', 'BBVA', 'Macro', 'Banco Nación', 'Banco Provincia', 'ICBC', 'Supervielle']

/** La app que NOMBRA el texto, si nombra una conocida. Probable, nunca seguro. */
export function appProbable(...textos) {
  const t = sinAcentos(textos.filter(Boolean).join(' '))
  return APPS.find(a => new RegExp(`\\b${sinAcentos(a).replace(/ /g, '\\s*')}\\b`).test(t)) || null
}

// v2.800.0: cómo se sacaron los datos: 'texto' (lectura del texto compartido,
// en el teléfono) o 'ia' (la imagen o el PDF leídos por la IA de siempre)
export const METODOS_EXTRACCION = ['texto', 'ia']

export function crearFuente({ sourceType, sourceApp = null, receivedAt = new Date().toISOString(), archivoHash = null, extractionMethod = null } = {}) {
  if (!SOURCE_TYPES[sourceType]) throw new Error(`Fuente desconocida: ${sourceType}`)
  return { sourceType, sourceApp: sourceApp ? String(sourceApp).slice(0, 60) : null, receivedAt, archivoHash,
           extractionMethod: METODOS_EXTRACCION.includes(extractionMethod) ? extractionMethod : null }
}

/** Lo que se guarda en el movimiento al confirmarlo (auditoría). */
export function fuenteParaGuardar(fuente, { confirmedBy = null, confianza = null, ahora = new Date() } = {}) {
  if (!fuente?.sourceType) return null
  return {
    sourceType: fuente.sourceType,
    sourceApp: fuente.sourceApp || null,
    receivedAt: fuente.receivedAt || null,
    confirmedAt: ahora.toISOString(),
    confirmedBy: confirmedBy || null,
    classificationConfidence: confianza || null,
    extractionMethod: fuente.extractionMethod || null,
    ...(fuente.archivoHash ? { archivoHash: fuente.archivoHash } : {}),
  }
}
