// src/utils/pagoMinimo.js
//
// v2.504.0: EL PAGO MÍNIMO Y CUÁNDO TE LO DEBITAN.
//
// El resumen trae tres fechas y la app usaba una sola:
//
//   · CIERRE       hasta cuándo entran compras en ese resumen
//   · VENCIMIENTO  hasta cuándo podés pagar sin intereses
//   · COBRO/DÉBITO el día en que el banco SACA la plata de tu cuenta
//
// Las dos últimas no siempre coinciden, y la tercera es la que importa cuando
// tenés débito automático: llega ese día, no está toda la plata, el banco
// debita el MÍNIMO, y vos completás el resto en los días siguientes. Para eso
// hay que saber dos cosas de antemano —cuánto es el mínimo y qué día lo van a
// sacar— y ninguna de las dos estaba a mano: el mínimo se leía del resumen pero
// solo se mostraba en el análisis, y la fecha de cobro no se leía.
//
// Acá no se calcula el mínimo: lo dice el resumen, y ese número es del banco.
// Lo que se calcula es SI YA ESTÁ CUBIERTO —porque pagar antes del débito hace
// que no haya nada que avisar— y cuántos días faltan.

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100

/** Los días que faltan hasta una fecha ISO, en hora local. */
function diasHasta(iso, hoy) {
  if (!iso) return null
  const [a, m, d] = String(iso).split('-').map(Number)
  if (!a || !m || !d) return null
  const [ha, hm, hd] = String(hoy).split('-').map(Number)
  const objetivo = new Date(a, m - 1, d)
  const desde = new Date(ha, hm - 1, hd)
  return Math.round((objetivo - desde) / 86400000)
}

/**
 * Qué te va a debitar el banco de este resumen, y cuándo.
 *
 * @param o.datos   lo guardado en la tarjeta para ese mes
 *                  (`financiacionDe(tarjeta, mes)`, que sale de
 *                  `datosDeFinanciacion` — así el aviso y la pantalla del
 *                  análisis leen exactamente el mismo objeto)
 * @param o.total   el total del resumen de ese mes
 * @param o.pagado  cuánto ya pagaste de ESE resumen
 * @param o.hoy     'YYYY-MM-DD'
 * @returns {
 *   hayDato       ¿el resumen dijo un mínimo?
 *   minimo        el número del banco, tal cual
 *   total         el total a pagar del resumen
 *   fecha         cuándo lo debitan (la de cobro; si no está, el vencimiento)
 *   fechaPropia   true si la de cobro venía aparte del vencimiento
 *   dias          cuántos faltan (negativo = ya pasó)
 *   modalidad     'minimo' | 'total' | 'ninguno' | null, según el resumen
 *   pagado        lo que ya pusiste
 *   faltaMinimo   cuánto falta para cubrir el mínimo (0 si ya está)
 *   cubierto      ¿ya pagaste al menos el mínimo?
 *   faltaTotal    cuánto falta para saldarlo entero
 * }
 */
export function debitoDelResumen({ datos = null, total = 0, pagado = 0, hoy = '' } = {}) {
  const minimo = r2(num(datos?.minimo))
  const tot = r2(num(total))
  const ya = r2(num(pagado))
  // La de cobro es la que manda: es el día que sale la plata. El vencimiento
  // queda de respaldo porque muchos resúmenes no imprimen las dos.
  const fecha = datos?.fechaDebito || datos?.vencimiento || ''
  return {
    hayDato: minimo > 0,
    minimo, total: tot,
    fecha,
    fechaPropia: !!datos?.fechaDebito && datos.fechaDebito !== datos?.vencimiento,
    dias: hoy ? diasHasta(fecha, hoy) : null,
    modalidad: datos?.debitoAutomatico || null,
    pagado: ya,
    faltaMinimo: r2(Math.max(0, minimo - ya)),
    cubierto: minimo > 0 && ya >= minimo - 0.01,
    faltaTotal: r2(Math.max(0, tot - ya)),
  }
}

/**
 * ¿Hay que avisar de este débito?
 *
 * No se avisa si ya está cubierto —pagar antes del débito es exactamente lo que
 * uno quiere, avisar igual sería ruido— ni si la fecha ya pasó hace más de tres
 * días: a esa altura el débito ocurrió y lo que queda es el saldo, que ya tiene
 * su propio aviso de resumen.
 */
export function hayQueAvisar(d, { horizonte = 10 } = {}) {
  if (!d?.hayDato || !d.fecha || d.dias == null) return false
  if (d.cubierto) return false
  return d.dias <= horizonte && d.dias >= -3
}

/** Cómo se lee, en castellano. */
export function textoDebito(d) {
  if (!d?.hayDato) return ''
  const cuando = d.dias == null ? ''
    : d.dias < 0 ? `hace ${-d.dias} ${-d.dias === 1 ? 'día' : 'días'}`
    : d.dias === 0 ? 'hoy'
    : d.dias === 1 ? 'mañana'
    : `en ${d.dias} días`
  if (d.cubierto) return `Ya cubriste el mínimo${cuando ? ` · el débito era ${cuando}` : ''}`
  const que = d.modalidad === 'total' ? 'el total' : 'el mínimo'
  return `Te debitan ${que}${cuando ? ` ${cuando}` : ''}`
}
