// src/utils/adelantos.js
// v2.331.0: la BOLSA del adelanto — cuánta plata de un mes que todavía no
// llegó ya está en la cuenta y cuánta de esa plata ya te gastaste.
//
// El caso real (agosto 2026): cobraste un adelanto de sueldo de $400.000 y lo
// imputaste a septiembre. La plata está HOY en la cuenta (el saldo la suma sin
// mirar la fecha), pero contablemente es de septiembre. Después llega el
// vencimiento de Naranja y pagás $2.100.000 de una: $400.000 salen de ese
// adelanto y el resto es plata de agosto.
//
// Si ese pago entra entero en agosto, agosto queda con un egreso que no le
// corresponde y septiembre arranca con un ingreso de $400.000 sin su gasto: los
// dos meses mienten. La solución es PARTIR el pago —una parte imputada al mes
// del adelanto, la otra al mes en curso— y que cada peso caiga donde nació.
//
// Cómo se arma la bolsa:
//   · Ingresos imputados a un mes POSTERIOR al actual  → cobrado
//   · Gastos imputados a ese mismo mes (ya salieron)   → usado
//   · disponible = cobrado − usado
//
// Un gasto imputado a septiembre cuenta como "usado" aunque en el momento no
// hayas pensado en el adelanto: una vez que el gasto es de septiembre, se paga
// con la plata de septiembre, y hasta ahora la única que hay es el adelanto.

import { contribucionSobrante, estaImputado } from './flujo'
import { hoyMesKey, mesLabelKey } from './fechasMes'

const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100
const mesDe = (c) => c?.imputado_a_mes || String(c?.fecha || '').slice(0, 7)

/**
 * Las bolsas de adelanto abiertas, de la más cercana a la más lejana.
 * @param comprobantes  todos los movimientos del hogar
 * @param opciones.desdeMes  mes en curso ('YYYY-MM'): se miran los POSTERIORES
 * @returns [{ mes, label, cobrado, usado, disponible, ingresos, gastos }]
 */
export function bolsasDeAdelanto(comprobantes = [], opciones = {}) {
  const actual = opciones.desdeMes || hoyMesKey()
  const acc = new Map()
  const bolsa = (mes) => {
    if (!acc.has(mes)) acc.set(mes, { mes, label: mesLabelKey(mes), cobrado: 0, usado: 0, disponible: 0, ingresos: [], gastos: [] })
    return acc.get(mes)
  }

  ;(comprobantes || []).forEach(c => {
    if (!c || !estaImputado(c)) return
    const mes = mesDe(c)
    if (!mes || mes <= actual) return          // ya llegó: dejó de ser adelanto
    const contrib = contribucionSobrante(c)
    if (contrib > 0)      { const b = bolsa(mes); b.cobrado += contrib;  b.ingresos.push(c) }
    else if (contrib < 0) { const b = bolsa(mes); b.usado   += -contrib; b.gastos.push(c)   }
  })

  return [...acc.values()]
    .map(b => ({ ...b, cobrado: r2(b.cobrado), usado: r2(b.usado), disponible: r2(Math.max(b.cobrado - b.usado, 0)) }))
    .filter(b => b.cobrado > 0)
    .sort((a, b) => a.mes.localeCompare(b.mes))
}

/** La bolsa que conviene usar primero: la del mes más cercano con plata libre. */
export function bolsaUsable(comprobantes = [], opciones = {}) {
  return bolsasDeAdelanto(comprobantes, opciones).find(b => b.disponible > 0) || null
}
