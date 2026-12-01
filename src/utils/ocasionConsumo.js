// src/utils/ocasionConsumo.js
//
// v2.929.0: 🍽️ SUGERIR la ocasión de consumo de un movimiento, y su estado.
//
// ⚠️ SUGERIR, NUNCA GUARDAR. Esto se calcula al mirar; el movimiento solo
// cambia cuando alguien confirma, corrige o descarta (`camposAl…`).
//
// Orden de confianza (la regla madre del clasificador: el contexto antes que
// el lugar):
//   1. 🗣️ lo que DICE el movimiento: "desayuno", "para cenar", "merienda"… (alta)
//   2. 🧠 lo que ya confirmaste para el MISMO consumo (mismo concepto)    (media)
//   3. 🍔 el producto + una pista secundaria (hora, o lo confirmado en
//      ese comercio) que elige ENTRE las ocasiones posibles del producto (baja)
// ⚠️ La hora sola, o el comercio solo, no deciden nunca: "pizza a la noche" no
// es "cena" sin más, y una heladería es merienda, postre o antojo.
// Sin evidencia: sin sugerencia (queda pendiente / sin identificar).
import { plano } from './textoPlano'
import { claveComercio } from './recurrencia'
import { nombreDeContraparte } from './nombreMovimiento'
import { esOcasionValida, ocasionInfo, CATEGORIAS_CON_OCASION } from '../data/ocasiones'

export const UMBRALES_OCASION = { minimoHistorial: 2, pctHistorial: 0.75, minimoComercio: 2 }

/** ¿Esta categoría se analiza por ocasión? (por nombre, ver data/ocasiones.js) */
export function usaOcasion(cat) {
  const n = plano(String(cat?.nombre || '').replace(/[^\p{L}\p{N}\s/]/gu, ' '))
  return !!n && CATEGORIAS_CON_OCASION.some(x => n === x || n.includes(x))
}

// 1. Lo que el texto dice con todas las letras
const EXPLICITAS = [
  ['desayuno', /\bdesayun/],
  ['almuerzo', /\balmuerz|\balmorz/],
  ['merienda', /\bmerienda|\bmerend/],
  ['cena', /\bcenas?\b|\bcenar\b|\bcenamos\b|\bcenaron\b|\bcene\b/],
  ['picada', /\bpicad(a|ita|as)\b|\bantojo|\bpicoteo/],
]
// 3. Productos que dejan pocas ocasiones posibles. El helado NO está: puede ser
// merienda, postre de la cena o un antojo, y nada del producto lo distingue.
const PRODUCTOS = [
  { id: 'cafeteria', palabra: 'café / medialunas', candidatos: ['desayuno', 'merienda'],
    re: /\bcafe\b|\bcafecito|\bcortado|\blagrima|\bmedialuna|\bfacturas?\b|\btostados?\b|\bbudin|\bcroissant/ },
  { id: 'comida', palabra: 'una comida', candidatos: ['almuerzo', 'cena'],
    re: /hamburgues|\bburger|\bpizzas?\b|\bempanadas?\b|\bmilanesa|\bsushi|\blomito|\bpastas?\b|\bsandwich|\bsangu|\bparrill|\basado\b|\bmenu\b|\bplato del dia/ },
  { id: 'snack', palabra: 'papas / snack', candidatos: ['picada'],
    re: /\bpapas?\b|\bbaldes?\b|\bsnacks?\b|\bgolosin|\bnachos|\bpochoclo|\bpalitos/ },
]
// La hora: SOLO elige entre los candidatos de un producto
const VENTANAS = { desayuno: [360, 690], almuerzo: [690, 930], merienda: [930, 1170], cena: [1170, 1440] }
const minutos = (hora) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora || ''))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
const enVentana = (id, min) => {
  if (min == null) return false
  if (id === 'cena' && min < 180) return true          // de 00:00 a 03:00 todavía es la cena
  const v = VENTANAS[id]
  return !!v && min >= v[0] && min < v[1]
}

/** El texto que se mira: concepto, notas y los ítems. Nunca el comercio. */
export const textoDeOcasion = (c) => plano([c?.concepto, c?.notas,
  ...(Array.isArray(c?.items) ? c.items.map(i => i?.descripcion || i?.nombre || '') : [])].filter(Boolean).join(' '))

/** El "mismo consumo" para el historial: el concepto sin números ni signos. */
export const claveDeConsumo = (c) => {
  const t = plano(String(c?.concepto || '')).replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length >= 3 ? t : ''
}

const nombreOc = (id) => ocasionInfo(id)?.label || id

/**
 * @param c           el movimiento
 * @param confirmados los movimientos de la categoría con ocasión ya puesta por
 *                    alguien (para el historial; el propio se excluye)
 * @returns { ocasion, confianza: 'alta'|'media'|'baja', motivo, por }
 *          o { ocasion: null, candidatos: [ids], motivo } sin evidencia suficiente
 */
export function sugerirOcasion(c, { confirmados = [] } = {}) {
  const U = UMBRALES_OCASION
  const texto = textoDeOcasion(c)
  // 1. Dicho
  const dichas = [...new Set(EXPLICITAS.filter(([, re]) => re.test(texto)).map(([id]) => id))]
  if (dichas.length === 1) return { ocasion: dichas[0], confianza: 'alta', por: 'concepto', motivo: `El concepto dice «${nombreOc(dichas[0]).toLowerCase()}»` }
  if (dichas.length > 1) return { ocasion: 'varias', confianza: 'media', por: 'concepto',
    motivo: `El concepto nombra ${dichas.map(d => nombreOc(d).toLowerCase()).join(' y ')}` }

  const otros = (confirmados || []).filter(x => x && x.id !== c?.id && esOcasionValida(x.ocasion) && x.ocasion !== 'sin_identificar')
  // 2. El mismo consumo, ya confirmado
  const clave = claveDeConsumo(c)
  if (clave) {
    const iguales = otros.filter(x => claveDeConsumo(x) === clave)
    const gana = masVotada(iguales)
    if (gana && gana.veces >= U.minimoHistorial && gana.veces / iguales.length >= U.pctHistorial) {
      return { ocasion: gana.id, confianza: 'media', por: 'historial',
               motivo: `${gana.veces} de ${iguales.length} con «${c.concepto}» los confirmaste como ${nombreOc(gana.id).toLowerCase()}` }
    }
  }
  // 3. El producto, y una pista que elija entre sus ocasiones posibles
  const producto = PRODUCTOS.find(p => p.re.test(texto))
  if (!producto) return { ocasion: null, candidatos: [], motivo: 'El movimiento no dice qué se consumió ni cuándo' }
  if (producto.candidatos.length === 1) {
    return { ocasion: producto.candidatos[0], confianza: 'baja', por: 'producto',
             motivo: `Dice ${producto.palabra}: suele ser ${nombreOc(producto.candidatos[0]).toLowerCase()}` }
  }
  const comercio = claveComercio(nombreDeContraparte(c) || '')
  if (comercio) {
    const enComercio = otros.filter(x => claveComercio(nombreDeContraparte(x) || '') === comercio && producto.candidatos.includes(x.ocasion))
    const gana = masVotada(enComercio)
    if (gana && gana.veces >= U.minimoComercio && gana.veces === enComercio.length) {
      return { ocasion: gana.id, confianza: 'baja', por: 'comercio',
               motivo: `Dice ${producto.palabra}, y en este comercio lo confirmaste como ${nombreOc(gana.id).toLowerCase()} (${gana.veces} de ${gana.veces})` }
    }
  }
  const min = minutos(c?.hora)
  const porHora = producto.candidatos.filter(id => enVentana(id, min))
  if (porHora.length === 1) {
    return { ocasion: porHora[0], confianza: 'baja', por: 'hora',
             motivo: `Dice ${producto.palabra} y es de las ${c.hora}: podría ser ${nombreOc(porHora[0]).toLowerCase()}` }
  }
  return { ocasion: null, candidatos: producto.candidatos,
           motivo: `Dice ${producto.palabra}: puede ser ${producto.candidatos.map(x => nombreOc(x).toLowerCase()).join(' o ')}` }
}

function masVotada(lista) {
  const v = {}
  lista.forEach(x => { v[x.ocasion] = (v[x.ocasion] || 0) + 1 })
  const [id, veces] = Object.entries(v).sort((a, b) => b[1] - a[1])[0] || []
  return id ? { id, veces } : null
}

/**
 * confirmado · sinIdentificar (lo marcó una persona) · descartada (la
 * sugerencia de hoy es la que ya descartaste) · pendiente.
 */
export function estadoDeOcasion(c, sugerencia = null) {
  if (esOcasionValida(c?.ocasion)) return c.ocasion === 'sin_identificar' ? 'sinIdentificar' : 'confirmado'
  if (sugerencia?.ocasion && c?.ocasion_descartada === sugerencia.ocasion) return 'descartada'
  return 'pendiente'
}

/** La sugerencia que se muestra: la que ya descartaste no se vuelve a ofrecer. */
export function sugerenciaParaRevisar(c, confirmados = []) {
  const sug = sugerirOcasion(c, { confirmados })
  return estadoDeOcasion(c, sug) === 'descartada' ? { ...sug, ocasion: null, confianza: null, descartada: sug.ocasion } : sug
}

/**
 * Lo que falta revisar: lo que no tiene ocasión puesta por nadie. Primero lo
 * que tiene sugerencia (de más a menos confianza), después el resto; dentro,
 * lo más nuevo primero.
 */
export function revisionDeOcasiones(movs = [], { historial = [] } = {}) {
  const confirmados = (historial.length ? historial : movs).filter(x => esOcasionValida(x?.ocasion))
  const peso = { alta: 3, media: 2, baja: 1 }
  return (movs || [])
    .filter(c => !esOcasionValida(c?.ocasion))
    .map(c => {
      const sugerencia = sugerenciaParaRevisar(c, confirmados)
      return { c, sugerencia, estado: sugerencia.descartada ? 'descartada' : estadoDeOcasion(c, sugerencia) }
    })
    .sort((a, b) => (peso[b.sugerencia.confianza] || 0) - (peso[a.sugerencia.confianza] || 0)
      || `${b.c.fecha} ${b.c.hora || ''}`.localeCompare(`${a.c.fecha} ${a.c.hora || ''}`))
}

/** Lo que se escribe: SOLO estos campos, nunca otro. */
export const camposAlConfirmar = (id) => ({ ocasion: id, ocasion_descartada: null })
export const camposAlDescartar = (sugerida) => ({ ocasion_descartada: sugerida })


/**
 * v2.930.0: ¿se guarda la ocasión de este movimiento? Solo si la categoría la
 * lleva, no es un movimiento entre tus cuentas y la ocasión es una del
 * catálogo. Las puertas de carga lo usan para no dejar una ocasión vieja
 * cuando cambiaste la categoría después de elegirla.
 */
export function llevaOcasion(comp, categorias = []) {
  if (!comp || comp.interna || !esOcasionValida(comp.ocasion)) return false
  return usaOcasion((categorias || []).find(c => c?.value === comp.categoria))
}

