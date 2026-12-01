// src/utils/asistente/recargas.js
//
// v2.564.0: 🔁 LO QUE PEDISTE PARA LLEGAR.
//
// "La idea mía es cortar con las recargas de efectivo. Que diga: este mes
// pediste X plata para cubrir tus gastos."
//
// Y tiene toda la razón, por una diferencia que el módulo no estaba haciendo:
//
//   la PLATA EXTRA NECESARIA es un número deducido — lo que salió menos lo que
//   entró. Es una estimación de cuánto te faltó.
//
//   la RECARGA es un HECHO. Un día, a una hora, pediste $700.000 con la
//   tarjeta y te cobraron $49.300 por el favor. No hay nada que estimar.
//
// Un hecho vale más que una deducción, y sobre todo se puede cortar: "dejá de
// recargar" es una decisión concreta; "bajá el déficit" es un deseo.
//
// ⚠️ Y LO QUE CUESTA PEDIR ERA INVISIBLE. Las dos patas de una recarga van
// marcadas `interna` —con razón: la plata no salió del hogar, cambió de lugar—
// así que `montoGastoReal` las descarta enteras. Pero el INTERÉS sí salió y no
// compró nada. Hasta acá no aparecía en ninguna pantalla como gasto.
//
// Este archivo no inventa el dato: `armarRecarga` (utils/recargaTarjeta.js) ya
// reconstruye cada operación desde cualquiera de sus patas, con el interés
// sacado de los montos guardados y no de recalcular el %.
import { armarRecarga } from '../recargaTarjeta'
import { sumarMesesKey as sumarMes } from '../fechasMes' // v2.957.0: la de siempre, no una copia

const r2  = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0
const mesDe = (iso) => String(iso || '').slice(0, 7)

/**
 * LAS RECARGAS DE UN MES, reconstruidas.
 *
 * Se agrupan por `recarga_id` —una recarga son dos o tres movimientos— y se
 * cuenta UNA sola vez, tomando la fecha del cargo a la tarjeta.
 *
 * @returns {{ hay, cantidad, pediste, costo, pctPromedio, items }}
 *   pediste  lo que entró a tu cuenta (el neto): la plata que necesitabas
 *   costo    lo que te cobraron por dártela ahora
 */
export function recargasDelMes(comprobantes = [], mes) {
  const vistas = new Set()
  const items = []

  ;(comprobantes || []).forEach(c => {
    if (!c?.recarga_id || vistas.has(c.recarga_id)) return
    const r = armarRecarga(c, comprobantes)
    if (!r) return
    // La fecha que manda es la del cargo a la tarjeta: es el día en que pediste.
    const fecha = r.cargo?.fecha || r.ingreso?.fecha || c.fecha
    if (mesDe(fecha) !== mes) return
    vistas.add(c.recarga_id)
    items.push({
      id: r.id, fecha,
      pediste: num(r.neto), costo: num(r.interes), total: num(r.total),
      pct: num(r.pct), via: r.via || '',
      // Una recarga a la que le falta una pata no se puede medir: el interés
      // saldría de restar contra cero. Se cuenta igual, pero avisando.
      incompleta: !!r.incompleta,
    })
  })

  const completas = items.filter(x => !x.incompleta)
  const pediste = r2(items.reduce((s, x) => s + x.pediste, 0))
  const costo = r2(completas.reduce((s, x) => s + x.costo, 0))

  return {
    hay: items.length > 0,
    cantidad: items.length,
    pediste, costo,
    total: r2(pediste + costo),
    incompletas: items.length - completas.length,
    pctPromedio: pediste > 0 ? Math.round((costo / pediste) * 1000) / 10 : 0,
    items: items.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))),
  }
}

/** Mes a mes, del más viejo al más nuevo. */
export function serieDeRecargas(comprobantes = [], mesActual, cuantos = 6) {
  return Array.from({ length: cuantos }, (_, i) => {
    const m = sumarMes(mesActual, -(cuantos - 1 - i))
    return { ...recargasDelMes(comprobantes, m), mes: m, enCurso: m === mesActual }
  })
}

/**
 * EL ACUMULADO: cuánto pediste y cuánto te costó en los últimos meses.
 *
 * ⚠️ El costo anual NO es una proyección optimista ni pesimista: es el promedio
 * de lo que YA pagaste, multiplicado por doce, y se dice así. Sirve para
 * dimensionar —"esto son unas vacaciones por año"— no para prometer nada.
 */
export function acumuladoDeRecargas(serie = []) {
  const conDatos = serie.filter(m => m.hay)
  const pediste = r2(serie.reduce((s, m) => s + m.pediste, 0))
  const costo = r2(serie.reduce((s, m) => s + m.costo, 0))
  const meses = conDatos.length
  return {
    hay: meses > 0,
    meses, mesesMirados: serie.length,
    pediste, costo,
    // El promedio se divide por los meses MIRADOS, no por los que tuvieron
    // recarga: un mes sin pedir es un mes bueno y tiene que bajar el promedio.
    promedioPorMes: serie.length ? r2(pediste / serie.length) : 0,
    costoPorMes: serie.length ? r2(costo / serie.length) : 0,
    costoAnual: serie.length ? r2((costo / serie.length) * 12) : 0,
    // El mes más caro, para poder mirarlo
    peor: conDatos.reduce((a, b) => (!a || b.pediste > a.pediste ? b : a), null),
    // Meses seguidos sin pedir, contando desde el final
    rachaSinPedir: (() => {
      let n = 0
      for (let i = serie.length - 1; i >= 0; i--) {
        if (serie[i].hay) break
        n += 1
      }
      return n
    })(),
  }
}

/**
 * ⚠️ LA RECONCILIACIÓN: lo que te faltó vs lo que pediste.
 *
 * Son dos números distintos y la diferencia entre ellos dice algo:
 *
 *   pediste ≈ faltó    la cuenta cierra: pediste lo que necesitabas
 *   pediste > faltó    pediste de más — parte de eso quedó en la cuenta, o
 *                      tapó un gasto que todavía no está cargado
 *   pediste < faltó    lo que falta salió de otro lado: del colchón, o de algo
 *                      que quedó impago
 *
 * ⚠️ El déficit se calcula SIN contar la recarga como ingreso
 * (`contribucionSinFinanciamiento`). Si se contara, pedir plata haría
 * desaparecer el déficit y los dos números serían siempre el mismo — no habría
 * nada que reconciliar, y el mes en que más pediste sería el que mejor se ve.
 */
export function reconciliar(faltó, pediste) {
  const f = num(faltó), p = num(pediste)
  if (p <= 0) {
    return { hay: false, faltó: f, pediste: 0,
             estado: f > 0 ? 'sin_pedir' : 'cerrado' }
  }
  const dif = r2(p - f)
  // Menos del 10% de diferencia es la misma cuenta con otro redondeo.
  const cerca = f > 0 && Math.abs(dif) <= f * 0.1
  return {
    hay: true, faltó: f, pediste: p, diferencia: Math.abs(dif),
    estado: cerca ? 'coincide' : dif > 0 ? 'pediste_de_mas' : 'pediste_de_menos',
  }
}

/**
 * EL OBJETIVO, cuando hay recargas: cortar.
 *
 * No reemplaza la meta de $0 de plata extra: es la MISMA meta dicha con el
 * hecho en vez de con la deducción. Dejar de pedir es la forma de comprobar
 * que el mes cierra solo.
 */
export function objetivoCortarRecargas(mesActual, serie = []) {
  const acc = acumuladoDeRecargas(serie)
  const hoy = serie.find(m => m.mes === mesActual) || { pediste: 0, hay: false }
  return {
    // Cuánto habría que bajar el gasto (o subir el ingreso) para no pedir
    bajarPorMes: r2(acc.promedioPorMes),
    pedisteEsteMes: r2(hoy.pediste),
    cortaste: !hoy.hay && acc.hay,
    rachaSinPedir: acc.rachaSinPedir,
    // Lo que te ahorrarías por año solo en intereses
    ahorroAnual: acc.costoAnual,
  }
}
