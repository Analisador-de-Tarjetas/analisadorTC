// src/utils/cbu.js
//
// v2.835.0: DE QUÉ BANCO ES UN CBU, por sus primeros dígitos.
//
// Los 3 primeros dígitos de un CBU son el código de la entidad (BCRA). Un CVU
// arranca con 000 y los 4 siguientes son la billetera. Con eso se puede
// CONTROLAR lo que leyó la IA: un CBU de Macro (285…) no puede ser el de tu
// cuenta de Naranja X (453…). Pasó con un "Pago con QR" de Naranja X: el CBU
// del COMERCIO se ofrecía para guardar como el tuyo.
//
// ⚠️ Es un CONTROL, no una fuente: solo dice "coincide" o "no coincide" cuando
// conoce la entidad. Una entidad que no está en la lista no dice nada (null),
// y nunca se elige una cuenta por esto.
import { plano } from './textoPlano'

// código → palabras con que aparece el banco en el nombre de una cuenta o en
// el comprobante (en minúscula, sin acentos)
const ENTIDADES = {
  '007': ['galicia'],
  '011': ['nacion', 'bna'],
  '014': ['provincia', 'bapro', 'cuenta dni'],
  '015': ['icbc'],
  '017': ['bbva', 'frances'],
  '027': ['supervielle'],
  '029': ['ciudad'],
  '034': ['patagonia'],
  '044': ['hipotecario'],
  '060': ['tucuman'],
  '072': ['santander'],
  '143': ['brubank'],
  '150': ['hsbc'],
  '191': ['credicoop'],
  '259': ['itau'],
  '285': ['macro'],
  '299': ['comafi'],
  '384': ['wilobank'],
  '453': ['naranja'],
}
// CVU: 000 + código de la billetera (los 4 dígitos siguientes)
const BILLETERAS = {
  '0031': ['mercado pago', 'mercadopago'],
  '0079': ['uala'],
}

/** Las palabras del banco o billetera de un CBU/CVU, o null si no se conoce. */
export function entidadDeCbu(cbu) {
  const d = String(cbu || '').replace(/\D/g, '')
  if (d.length !== 22) return null
  if (d.startsWith('000')) return BILLETERAS[d.slice(3, 7)] || null
  return ENTIDADES[d.slice(0, 3)] || null
}

/**
 * ¿Este CBU es de ese banco? `texto` = el nombre de la cuenta, su banco o el
 * banco que dice el comprobante.
 * @returns true / false, o null si no se puede saber (entidad desconocida o
 *          un texto que no nombra ningún banco conocido)
 */
export function cbuDelBanco(cbu, ...textos) {
  const palabras = entidadDeCbu(cbu)
  const t = plano(textos.filter(Boolean).join(' '))
  if (!palabras || !t) return null
  if (palabras.some(p => t.includes(p))) return true
  // Solo es un "no" si el texto nombra OTRO banco conocido: "Caja de ahorro"
  // a secas no dice de qué banco es.
  const otros = [...Object.values(ENTIDADES), ...Object.values(BILLETERAS)].flat()
  return otros.some(p => t.includes(p)) ? false : null
}

/** El texto con que se compara una cuenta propia. */
export const textoDeCuenta = (cuenta) => cuenta ? `${cuenta.nombre || ''} ${cuenta.banco || ''}` : ''

/**
 * Los CBU (y CUIT) de origen y destino, en el lado que corresponde.
 *
 * La IA a veces los da vuelta. Se invierten SOLO con una prueba:
 *   - el del otro lado es de una cuenta tuya y el de tu lado no, o
 *   - el banco de tu lado (el que dice el comprobante) es el del otro CBU y
 *     no el del tuyo.
 * Devuelve los campos a cambiar, o null si quedan como están.
 */
export function cbusOrdenados(m, { recibida = false, esMio = () => false } = {}) {
  const o = String(m.cbu_origen || '').replace(/\D/g, '')
  const de = String(m.cbu_destino || '').replace(/\D/g, '')
  if (o.length !== 22 || de.length !== 22 || o === de) return null
  const [mio, otro] = recibida ? [de, o] : [o, de]
  const bancoMio = recibida ? m.banco_destino : m.banco_origen
  const alReves = (esMio(otro) && !esMio(mio))
    || (cbuDelBanco(mio, bancoMio) === false && cbuDelBanco(otro, bancoMio) === true)
  if (!alReves) return null
  return {
    cbu_origen: m.cbu_destino, cbu_destino: m.cbu_origen,
    cuit_cuil_origen: m.cuit_cuil_destino ?? null, cuit_cuil_destino: m.cuit_cuil_origen ?? null,
  }
}
