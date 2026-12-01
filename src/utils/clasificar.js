// src/utils/clasificar.js
//
// v2.579.0: LA CADENA, EN UN SOLO LUGAR.
//
// Del pedido, §21 y §22: "Quiero que exista un único motor centralizado de
// clasificación, reutilizable desde carga manual, carga por foto, movimientos,
// tarjetas, débitos automáticos, clasificación masiva e importaciones."
//
//     MOVIMIENTO
//       ↓  ¿qué clase de movimiento es?      naturaleza.js
//       ↓  ¿qué se compró / para qué fue?    finalidad.js
//       ↓  ¿cómo se comporta en el tiempo?   recurrencia.js
//       ↓  ¿cómo queda contra los topes?     impacto.js
//       ↓  EXPLICACIÓN
//
// ⚠️ ESTO NO ES UN MOTOR NUEVO. No tiene una sola regla propia: llama a los que
// ya deciden cada dimensión y arma la respuesta. Si acá hubiera una regla de
// clasificación, sería la segunda opinión sobre algo que otro archivo ya
// contesta — que es exactamente lo que el pedido prohíbe.
//
// Lo que SÍ agrega, y por eso existe:
//
//   1. EL ORDEN. La naturaleza va primero, y puede apagar las preguntas de
//      abajo: a una recarga no se le pregunta "¿para qué fue?".
//   2. LA CONFIANZA COMBINADA, con una regla dura — con confianza baja no se
//      autoselecciona nada.
//   3. UNA SOLA EXPLICACIÓN, en vez de tres foquitos que se contradicen.
import { naturalezaDelMovimiento, avisoDeNaturaleza,
         pideFinalidadPorNaturaleza } from './naturaleza'
import { sugerirFinalidadConHistorial } from './finalidad'
import { sugerirRecurrencia, sugerirDebitoAutomatico } from './recurrencia'

const ORDEN_CONFIANZA = { alta: 3, media: 2, baja: 1 }

/**
 * ⚠️ LA REGLA DURA DEL PEDIDO (§7):
 *
 *     "Cuando la confianza sea baja: NO autoseleccionar.
 *      Mostrar sugerencia y permitir que el usuario decida."
 *
 * Vive acá, en un solo lugar, para que ninguna pantalla pueda decidir por su
 * cuenta que "esta vez sí". Una sugerencia que se aplica sola con confianza
 * baja es una clasificación inventada con la firma del usuario.
 */
export const sePuedeAplicarSolo = (s) => !!s?.id && s.confianza === 'alta'

/**
 * CLASIFICAR UN MOVIMIENTO, entero.
 *
 * @param mov            lo que se está cargando o editando
 * @param ctx.comprobantes  el historial (para la memoria del comercio)
 * @param ctx.excluirId  el id del propio movimiento, al editar
 * @param ctx.servicio   el servicio del hogar, si está vinculado
 *
 * @returns {{ naturaleza, finalidad, recurrencia, debito, aviso,
 *             pidefinalidad, confianza, explicacion }}
 */
export function clasificarMovimiento(mov = {}, ctx = {}) {
  // v2.827.0: `memoriaFinalidad` = `hogar.memoriaFinalidad` (lo que fijaste o
  // reiniciaste en Categorías → 🧠 Memoria).
  const { comprobantes = [], excluirId = null, servicio = null, memoriaFinalidad = null } = ctx

  // ── 1. ¿QUÉ CLASE DE MOVIMIENTO ES? ──
  const naturaleza = naturalezaDelMovimiento(mov)
  const aviso = avisoDeNaturaleza(mov)

  const comercio = mov.nombre_real || mov.receptor || ''
  const concepto = mov.concepto || ''

  // ⚠️ Si no es consumo, las preguntas de abajo no aplican. Preguntarle "¿para
  // qué fue?" a una recarga o a un pago de resumen es pedir que clasifiquen
  // algo que no es un gasto — y lo que se elija ahí termina en los topes y en
  // "en qué se te va la plata", ensuciando las dos cosas.
  //
  // ⚠️ v2.580.0: LO DECIDE `pideFinalidadPorNaturaleza`, NO ESTE ARCHIVO.
  //
  // Acá decía `if (!naturaleza.esConsumo)`, que es casi lo mismo pero no
  // igual: esa versión escondía el campo también cuando la naturaleza salía de
  // una PISTA del texto ("RECARGA ASTROPAY" puede ser un comercio de verdad).
  // Eran dos lugares contestando la misma pregunta con criterios distintos —
  // exactamente lo que este archivo existe para no tener.
  if (!pideFinalidadPorNaturaleza(mov)) {
    return {
      naturaleza, aviso,
      pideFinalidad: false,
      finalidad: null, recurrencia: null, debito: null,
      confianza: naturaleza.seguro ? 'alta' : 'media',
      explicacion: [{
        dimension: 'naturaleza',
        texto: `${naturaleza.emoji} ${naturaleza.label}. ${naturaleza.motivo}`,
      }],
    }
  }

  // ── 2. ¿PARA QUÉ FUE? (el contexto actual manda — v2.576.0) ──
  // ⚠️ v2.649.0: LAS BANDERAS DEL MOVIMIENTO TAMBIÉN VIAJAN.
  //
  // Acá se pasaban solo comercio, concepto, categoría y monto: cuatro textos
  // para adivinar con palabras. Pero un movimiento marcado `retencion_iibb` no
  // hay que adivinarlo — la app YA SABE lo que es, y esas dos retenciones de
  // $62,50 quedaban sin clasificar todos los meses esperando que alguien las
  // marcara a mano.
  const finalidad = sugerirFinalidadConHistorial({
    comercio, concepto, categoria: mov.categoria, monto: mov.monto,
    retencion_iibb: mov.retencion_iibb === true,
    comprobantes, excluirId, memoriaFinalidad,
  })

  // ── 3. ¿CÓMO SE COMPORTA EN EL TIEMPO? (con evidencia — v2.578.0) ──
  const recurrencia = sugerirRecurrencia({
    comercio, concepto, comprobantes, excluirId, servicio,
    debitoAutomatico: mov.debito_automatico === true,
  })
  const debito = sugerirDebitoAutomatico({ comercio, concepto, comprobantes, excluirId })

  // ── 4. LA CONFIANZA DEL CONJUNTO ──
  //
  // Manda la de la finalidad: es la dimensión que el usuario va a aceptar o
  // corregir, y la que alimenta los topes. La recurrencia acompaña.
  const confianza = finalidad.confianza || 'baja'

  // ── 5. UNA SOLA EXPLICACIÓN ──
  const explicacion = [
    { dimension: 'naturaleza',  texto: `${naturaleza.emoji} ${naturaleza.label}. ${naturaleza.motivo}` },
    finalidad.motivo   && { dimension: 'finalidad',   texto: finalidad.motivo },
    recurrencia.motivo && { dimension: 'recurrencia', texto: recurrencia.motivo },
  ].filter(Boolean)

  return {
    naturaleza, aviso,
    pideFinalidad: true,
    finalidad, recurrencia, debito,
    confianza,
    // ⚠️ Qué se puede tocar solo y qué hay que preguntar. Lo decide el motor,
    // no cada formulario.
    aplicarSolo: {
      finalidad: sePuedeAplicarSolo(finalidad),
      recurrencia: sePuedeAplicarSolo(recurrencia),
    },
    explicacion,
  }
}

/**
 * La confianza más baja de un conjunto de sugerencias.
 *
 * ⚠️ La más baja, no el promedio: un conjunto donde una dimensión es una
 * corazonada no es "medio confiable", es tan confiable como su parte más débil.
 */
export function confianzaDelConjunto(...sugerencias) {
  const vals = sugerencias.filter(s => s?.confianza).map(s => ORDEN_CONFIANZA[s.confianza] || 1)
  if (!vals.length) return 'baja'
  const min = Math.min(...vals)
  return Object.keys(ORDEN_CONFIANZA).find(k => ORDEN_CONFIANZA[k] === min) || 'baja'
}
