// src/utils/naturaleza.js
//
// v2.577.0: ¿QUÉ CLASE DE MOVIMIENTO ES ESTE? (la pregunta de más arriba)
//
// Del pedido, puntos 13 al 15 y 21: antes de preguntar QUÉ se compró y PARA QUÉ
// fue, hay una pregunta anterior que el motor no se estaba haciendo:
//
//     ¿esto es un consumo, o simplemente plata que se movió de lugar?
//
// Sin esa pregunta, una recarga de AstroPay de $200.000 entra al mes como un
// gasto de $200.000 — y no se gastó nada: la plata sigue siendo tuya, cambió de
// billetera. Después, cuando la usás, se gasta de verdad. Contarla dos veces
// infla el mes y hace que "gasté mucho" no signifique nada.
//
// ⚠️ ESTE ARCHIVO NO INVENTA NINGÚN CRITERIO DE PLATA. Compone predicados que ya
// existen y que ya usan las pantallas:
//
//   esInterna, esAjuste, esRendimiento, esPagoResumen,
//   esIngresoDeFinanciamiento  (utils/flujo.js)
//   esCargoFinanciero, esRefiPlan (utils/tarjetas.js)
//   recarga_id / recarga_rol      (utils/recargaTarjeta.js)
//
// Si hiciera falta un criterio nuevo, va en el archivo que ya es dueño de esa
// pregunta y lo usan los dos. Lo que agrega esto es NOMBRAR la respuesta y
// poder explicarla.
import { esInterna, esAjuste, esRendimiento, esPagoResumen,
         esIngresoDeFinanciamiento } from './flujo'
import { esCargoFinanciero, esRefiPlan } from './tarjetas'
import { sinAcentos as plano } from './textoPlano' // v2.832.0

export const NATURALEZAS = {
  ingreso: {
    id: 'ingreso', emoji: '💰', label: 'Ingreso',
    ayuda: 'Plata que entró al hogar.',
    esGasto: false, esConsumo: false,
  },
  consumo: {
    id: 'consumo', emoji: '🛒', label: 'Consumo',
    ayuda: 'Se compró algo o se pagó un servicio: la plata salió del hogar.',
    esGasto: true, esConsumo: true,
  },
  // ⚠️ La categoría que faltaba, y la que más ensucia los números.
  fondos: {
    id: 'fondos', emoji: '🔄', label: 'Movimiento de fondos',
    ayuda: 'La plata cambió de lugar, no se gastó. Se va a gastar cuando la uses.',
    esGasto: false, esConsumo: false,
  },
  financiero: {
    id: 'financiero', emoji: '⚫', label: 'Financiero',
    ayuda: 'Es deuda, interés o comisión: sale plata, pero no se compró nada.',
    esGasto: true, esConsumo: false,
  },
  prestada: {
    id: 'prestada', emoji: '🏦', label: 'Plata prestada',
    ayuda: 'Entró plata que no es tuya: la vas a devolver.',
    esGasto: false, esConsumo: false,
  },
}


/** El texto que describe al movimiento, todo junto. */
const textoDe = (c) => plano(`${c?.nombre_real || ''} ${c?.receptor || ''} ${c?.concepto || ''}`)

// ⚠️ §15: las billeteras y tarjetas prepagas que se CARGAN. Comprarles saldo no
// es gastar: es mover plata de una cuenta a otra que todavía no existe como
// cuenta en la app. Por eso se detectan por nombre — es lo único que hay cuando
// el movimiento se cargó como un gasto suelto, sin `recarga_id`.
const RE_RECARGA = /(recarga|carga de saldo|cargar saldo|top ?up)|(astropay|astro ?pay|paysafe|pluxee|edenred|sodexo|tarjeta prepaga|prepaid)/

// Intereses, mora, refinanciación. Son las mismas palabras que la regla
// `financiero` del diccionario de finalidad: si cambian, cambian en los dos.
const RE_FINANCIERO = /refinanc|financiaci|\bintere|punitorio|\bmora\b|recargo por|gastos? administrativ|comision|seguro de vida sobre saldo|iva sobre intere|adelanto de efectivo|\bflex\b|opcion elegida/

/**
 * LA NATURALEZA DE UN MOVIMIENTO.
 *
 * @returns {{ id, emoji, label, ayuda, esGasto, esConsumo, motivo, seguro }}
 *   seguro  true cuando sale de un HECHO del movimiento (una marca, un vínculo)
 *           y false cuando sale de leer el texto. Un texto es una pista: se
 *           sugiere, no se afirma.
 */
export function naturalezaDelMovimiento(c) {
  if (!c) return { ...NATURALEZAS.consumo, motivo: '', seguro: false }
  const txt = textoDe(c)
  const r = (nat, motivo, seguro = true) => ({ ...nat, motivo, seguro })

  // ── 1. Los HECHOS primero: marcas del propio movimiento ──
  //
  // Van antes que cualquier lectura de texto porque no se discuten: o está la
  // marca o no está.
  if (c.recarga_id) {
    return r(NATURALEZAS.fondos,
      'Es una de las patas de una recarga: la plata pasó de la tarjeta a tu cuenta.')
  }
  if (esAjuste(c)) {
    return r(NATURALEZAS.fondos,
      'Es un ajuste de saldo: corrige lo que la app tenía anotado, no es plata que se gastó.')
  }
  if (esRendimiento(c)) {
    return r(NATURALEZAS.ingreso, 'Es un rendimiento de la cuenta.')
  }
  if (esIngresoDeFinanciamiento(c)) {
    return r(NATURALEZAS.prestada,
      'Entró plata prestada: la vas a devolver, así que no cuenta como algo que ganaste.')
  }
  if (esInterna(c)) {
    return r(NATURALEZAS.fondos,
      'Va entre dos cuentas tuyas: la plata cambió de lugar, no salió del hogar.')
  }
  if (esPagoResumen(c)) {
    return r(NATURALEZAS.financiero,
      'Es el pago de un resumen de tarjeta. El gasto se contó el día de cada compra: '
      + 'contarlo otra vez acá sería contarlo dos veces.')
  }
  if (c.deuda_id && c.tipo !== 'transferencia_recibida') {
    return r(NATURALEZAS.financiero, 'Es la cuota de un préstamo.')
  }
  if (esCargoFinanciero(c)) {
    return r(NATURALEZAS.financiero, 'Es un cargo del banco, no una compra.')
  }
  if (esRefiPlan(c)) {
    return r(NATURALEZAS.financiero, 'Es una refinanciación: mueve deuda, no compra nada.')
  }

  // ── 2. Recién ahora, lo que dice el texto. Es una PISTA, no un hecho. ──
  if (RE_FINANCIERO.test(txt)) {
    return r(NATURALEZAS.financiero,
      'El concepto habla de intereses, mora o refinanciación: es un costo de la deuda, '
      + 'no algo que hayas comprado.', false)
  }
  // ⚠️ §15: "RECARGA ASTROPAY" cargado como un gasto suelto. Se SUGIERE que es
  // un movimiento de fondos —y se explica por qué— pero no se afirma: puede ser
  // que de verdad hayas comprado algo en un comercio que se llama así.
  if (RE_RECARGA.test(txt)) {
    return r(NATURALEZAS.fondos,
      'Parece una carga de saldo: esa plata sigue siendo tuya, cambió de billetera. '
      + 'El gasto de verdad es cuando la uses.', false)
  }

  // ── 3. Lo que queda ──
  if (c.tipo === 'transferencia_recibida') {
    return r(NATURALEZAS.ingreso, 'Entró plata a una cuenta tuya.')
  }
  return r(NATURALEZAS.consumo, 'Salió plata del hogar para comprar algo o pagar un servicio.')
}

/**
 * ⚠️ ¿ESTE MOVIMIENTO PIDE UNA FINALIDAD?
 *
 * Solo el CONSUMO, y solo cuando la naturaleza es un HECHO. Preguntarle "¿para
 * qué fue?" a una recarga o a un pago de resumen es pedirle al usuario que
 * clasifique algo que no es un gasto — y lo que elija ahí después aparece en
 * los topes y en "en qué se te va la plata", ensuciando las dos cosas.
 */
export const pideFinalidadPorNaturaleza = (c) => {
  const n = naturalezaDelMovimiento(c)
  if (n.esConsumo) return true
  // ⚠️ Una PISTA no esconde la pregunta. Que el texto diga "recarga" no prueba
  // que lo sea —puede haber un comercio que se llame así— y esconder el campo
  // por una corazonada deja al usuario sin poder clasificar una compra real.
  // Para eso está el aviso: se muestra al lado, y él decide.
  return !n.seguro
}

/**
 * Lo que hay que avisarle al usuario cuando la naturaleza NO es consumo y el
 * movimiento igual está cargado como un gasto cualquiera.
 *
 * ⚠️ Devuelve null cuando no hay nada que decir. Un aviso en cada movimiento
 * deja de leerse.
 */
export function avisoDeNaturaleza(c) {
  const n = naturalezaDelMovimiento(c)
  if (n.esConsumo) return null
  // Los hechos ya están resueltos en otro lado (una interna se ve como interna,
  // un pago de resumen se ve como tal): acá solo interesan las PISTAS, que son
  // las que el usuario todavía puede corregir.
  if (n.seguro) return null
  return {
    naturaleza: n,
    titulo: `${n.emoji} Esto parece ${n.label.toLowerCase()}, no un gasto`,
    detalle: n.motivo,
    // Qué cambia si tiene razón: es la parte que permite decidir.
    pierde: n.id === 'fondos'
      ? 'Contado como gasto, infla el mes por una plata que todavía tenés.'
      : 'Contado como consumo, se mezcla con lo que comprás y tapa cuánto te cuesta la deuda.',
  }
}
