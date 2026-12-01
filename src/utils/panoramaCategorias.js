// src/utils/panoramaCategorias.js
//
// v2.485.0: EL PANORAMA, NO LA CATEGORÍA.
//
// El resumen de Categorías (v2.478.0) contesta muy bien "¿qué categoría pesa
// más?", pero hay preguntas de un escalón más arriba que no contestaba
// ninguna pantalla de este módulo:
//
//   · ¿cuánto entró y cuánto salió este mes, y cuánto quedó?
//   · ¿venimos gastando más o menos que los meses anteriores?
//   · ¿en qué mes se nos fue de las manos?
//
// Eso es lo que arma este archivo. Y una decisión de fondo: TODO se calcula
// con `montoGastoReal` y `esIngresoReal`, las mismas funciones que usan la
// lista de movimientos y el resumen del mes. Un gráfico que suma distinto que
// la pantalla de al lado no es un gráfico lindo: es dos verdades para el mismo
// mes, y a partir de ahí no se le cree a ninguna.
import { montoGastoReal, esIngresoReal } from './gastoReal'
import { sumarMesesKey, hoyMesKey, mesLabelKey } from './fechasMes'

const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0
const mesDeMov = (c) => String(c?.fecha || '').slice(0, 7)

/**
 * Cuánto entró y cuánto salió, mes a mes, hacia atrás.
 *
 * @param comprobantes  TODOS los del hogar (no los del período): el gráfico
 *                      compara meses, así que necesita los otros meses.
 * @param meses   cuántos mostrar, del más viejo al más nuevo
 * @param hasta   clave 'YYYY-MM' del último mes; por defecto, este
 * @returns [{ mes, label, ingresos, egresos, neto, movimientos }]
 */
export function evolucionMensual(comprobantes = [], { meses = 6, hasta = hoyMesKey() } = {}) {
  const cant = Math.max(1, Math.min(24, Number(meses) || 6))
  const claves = []
  for (let i = cant - 1; i >= 0; i--) claves.push(sumarMesesKey(hasta, -i))

  const acc = {}
  claves.forEach(k => { acc[k] = { mes: k, label: etiquetaCorta(k), ingresos: 0, egresos: 0, movimientos: 0 } })

  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const fila = acc[mesDeMov(c)]
    if (!fila) return
    const gasto = montoGastoReal(c)
    if (gasto > 0) { fila.egresos += gasto; fila.movimientos++ }
    else if (esIngresoReal(c)) { fila.ingresos += num(c.monto); fila.movimientos++ }
  })

  return claves.map(k => {
    const f = acc[k]
    return { ...f, ingresos: r2(f.ingresos), egresos: r2(f.egresos),
             neto: r2(f.ingresos - f.egresos) }
  })
}

/** "sep 26" — en el eje de un gráfico no entra "Septiembre de 2026". */
function etiquetaCorta(mesKey) {
  const largo = mesLabelKey(mesKey)          // "septiembre de 2026"
  const [mes, , anio] = String(largo).split(' ')
  return `${(mes || '').slice(0, 3)} ${String(anio || '').slice(2)}`
}

/**
 * El balance del período que se está mirando.
 *
 * `neto` puede ser negativo y está bien que se vea: un mes en el que se gastó
 * más de lo que entró es exactamente el que hay que mirar.
 */
export function balanceDelPeriodo(comprobantes = []) {
  let ingresos = 0, egresos = 0, movGasto = 0, movIngreso = 0
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const gasto = montoGastoReal(c)
    if (gasto > 0) { egresos += gasto; movGasto++ }
    else if (esIngresoReal(c)) { ingresos += num(c.monto); movIngreso++ }
  })
  const ing = r2(ingresos), egr = r2(egresos)
  return {
    ingresos: ing, egresos: egr, neto: r2(ing - egr),
    movGasto, movIngreso,
    // Qué proporción de lo que entró se gastó. Sin ingresos no se puede decir
    // nada —dividir por cero da un porcentaje inventado—, así que va null.
    usadoDeLoQueEntro: ing > 0 ? Math.round((egr / ing) * 100) : null,
  }
}

/**
 * El promedio de gasto de los meses ANTERIORES al último, para poder decir
 * "este mes vas 20% arriba del promedio".
 *
 * Se saca el último a propósito: si el mes está a la mitad, meterlo adentro
 * del promedio contra el que se compara lo empuja para abajo y el número dice
 * menos de lo que pasa.
 */
export function promedioAnterior(serie = []) {
  const previos = serie.slice(0, -1).filter(m => m.egresos > 0)
  if (!previos.length) return null
  return r2(previos.reduce((s, m) => s + m.egresos, 0) / previos.length)
}

/**
 * Un importe cortado para el eje de un gráfico: "$1,2M", "$300k", "−$70k".
 *
 * ⚠️ El SIGNO va adelante y por eso esto tiene su prueba. La primera versión
 * hacía `Math.abs` para redondear y se lo comía: en el gráfico de "lo que
 * quedó", un mes de −$70.000 se dibujaba abajo del cero pero decía "$70k". Un
 * mes en rojo etiquetado como si hubiera sobrado plata.
 */
export function etiquetaEje(v) {
  const n = Number(v) || 0
  const abs = Math.abs(n)
  const signo = n < 0 ? '−' : ''
  if (abs >= 1000000) return `${signo}$${Math.round(abs / 100000) / 10}M`
  if (abs >= 1000) return `${signo}$${Math.round(abs / 1000)}k`
  return `${signo}$${Math.round(abs)}`
}
