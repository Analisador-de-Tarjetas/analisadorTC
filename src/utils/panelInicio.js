// src/utils/panelInicio.js
// Analisador: TODOS los números del panel de inicio ("Tu tarjeta en 10 segundos").
// La pantalla no calcula: pide acá. Y acá no se inventa nada: se arma con las mismas funciones
// del Gestor que usan las cards (datosDeMes, cuotasDelGasto, fechasResumen, resumenDeLaCompra),
// así el panel nunca dice un número distinto al de la tarjeta.
//
// Contesta cinco preguntas:
//   1. ¿Cuánto pago este mes y cuándo vence?           → aPagar, porTarjeta, proximoVencimiento
//   2. ¿Cuándo me libero?                                → curva, liberaciones, libreDelTodo
//   3. ¿Cuánto debo en total?                            → deudaTotal
//   4. ¿Cuál es el mejor día para comprar?               → mejorDia
//   5. ¿En qué se me va?                                 → categorias
// Solo pesos: los dólares son su propio resumen (cuotasDelGasto ya los deja afuera).

import { datosDeMes, cuotasDelGasto, fechasResumen, resumenDeLaCompra, sumarMeses, dateAIso } from './tarjetas'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const DIA = 86400000
const cero = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const diasEntre = (desde, hasta) => Math.round((cero(hasta) - cero(desde)) / DIA)
const esTarjeta = (t) => t && t.tipo === 'tarjeta_credito'
const comprasDe = (t, comprobantes) => (comprobantes || []).filter(c => c?.tipo === 'pago_tarjeta' && c.cuenta_origen_id === t.id)

/**
 * @param tarjetas      cuentas tipo tarjeta_credito
 * @param comprobantes  todos los movimientos
 * @param opciones.hoy  Date (para probar); por defecto, ahora
 * @param opciones.meses cuántos meses de curva hacia adelante (12)
 */
export function panelDelMes(tarjetas = [], comprobantes = [], { hoy = new Date(), meses = 12 } = {}) {
  const ts = (tarjetas || []).filter(esTarjeta)
  const mes = dateAIso(cero(hoy)).slice(0, 7)   // el resumen "de ahora", como las cards (hoyMes)
  const mesAnterior = sumarMeses(mes, -1)

  // 1. Este mes: lo mismo que la card (datosDeMes del resumen de hoy)
  const porTarjeta = ts.map(t => {
    const d = datosDeMes(t, comprobantes, mes)
    const f = fechasResumen(mes, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mes])
    const vence = f?.vence ? dateAIso(f.vence) : null
    return {
      id: t.id, nombre: t.nombre, color: t.color || null, icono: t.icono || null,
      total: r2(d.totalEsteMes), vence, diasParaVencer: f?.vence ? diasEntre(hoy, f.vence) : null,
    }
  })
  const aPagar = r2(porTarjeta.reduce((s, x) => s + x.total, 0))
  const proximoVencimiento = porTarjeta
    .filter(x => x.total > 0 && x.diasParaVencer != null && x.diasParaVencer >= 0)
    .sort((a, b) => a.diasParaVencer - b.diasParaVencer)[0] || null

  // 2 y 3. La curva de cuotas hacia adelante, qué plan termina cuándo y la deuda total
  const curvaMap = {}
  for (let i = 0; i < meses; i++) curvaMap[sumarMeses(mes, i)] = 0
  const libera = {}            // mes en que se libera → { monto, compras: [] }
  let deudaTotal = 0, ultimoMes = null
  ts.forEach(t => {
    comprasDe(t, comprobantes).forEach(c => {
      const qs = cuotasDelGasto(c, t)
      if (!qs.length) return
      qs.forEach(q => {
        if (q.mesVence < mes) return
        deudaTotal += q.montoCuota
        if (q.mesVence in curvaMap) curvaMap[q.mesVence] += q.montoCuota
        if (!ultimoMes || q.mesVence > ultimoMes) ultimoMes = q.mesVence
      })
      const ultima = qs[qs.length - 1]
      if (qs.length > 1 && ultima.mesVence >= mes) {
        const mesLibre = sumarMeses(ultima.mesVence, 1)
        const x = libera[mesLibre] || (libera[mesLibre] = { mes: mesLibre, monto: 0, compras: [] })
        x.monto += ultima.montoCuota
        x.compras.push({ id: c.id, nombre: c.nombre_real || c.receptor || c.concepto || 'Compra',
                         montoCuota: r2(ultima.montoCuota), tarjetaId: t.id })
      }
    })
  })
  const curva = Object.entries(curvaMap).map(([m, total]) => ({ mes: m, total: r2(total) }))
  const liberaciones = Object.values(libera)
    .filter(x => x.mes <= sumarMeses(mes, meses))
    .sort((a, b) => a.mes.localeCompare(b.mes))
    .map(x => ({ ...x, monto: r2(x.monto), compras: x.compras.sort((a, b) => b.montoCuota - a.montoCuota) }))

  // 4. El mejor día para comprar: hoy cae en un resumen; el día después del próximo cierre, en el
  //    siguiente. La diferencia son los días de "financiación gratis".
  const hoyIso = dateAIso(cero(hoy))
  const mejorDia = ts.map(t => {
    const mesHoy = resumenDeLaCompra(hoyIso, t)
    const fHoy = fechasResumen(mesHoy, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesHoy])
    if (!fHoy?.cierre || !fHoy?.vence) return { id: t.id, nombre: t.nombre, sinFechas: true }
    const despues = new Date(fHoy.cierre); despues.setDate(despues.getDate() + 1)
    const mesDespues = sumarMeses(mesHoy, 1)
    const fDesp = fechasResumen(mesDespues, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesDespues])
    const diasHoy = diasEntre(hoy, fHoy.vence)
    return {
      id: t.id, nombre: t.nombre, color: t.color || null,
      hoyVaAl: mesHoy, pagasEl: dateAIso(fHoy.vence), diasSiCompraHoy: diasHoy,
      cierra: dateAIso(fHoy.cierre), diasParaElCierre: diasEntre(hoy, fHoy.cierre),
      mejorDia: dateAIso(despues),
      pagasElSiEsperas: fDesp?.vence ? dateAIso(fDesp.vence) : null,
      diasSiEsperas: fDesp?.vence ? diasEntre(despues, fDesp.vence) : null,
      // comprar hoy ya da 40 días o más hasta pagar: es buen momento (recién cerró)
      esBuenMomento: diasHoy >= 40,
    }
  })

  // 5. En qué se va: categorías del resumen de este mes contra el anterior (cuotas que vencen)
  const porCat = (m) => {
    const acc = {}
    ts.forEach(t => {
      (datosDeMes(t, comprobantes, m).cuotasEsteMes || []).forEach(q => {
        const k = q.comp?.categoria || 'otro'
        acc[k] = (acc[k] || 0) + q.montoCuota
      })
    })
    return acc
  }
  const ahora = porCat(mes), antes = porCat(mesAnterior)
  const totalCat = Object.values(ahora).reduce((s, v) => s + v, 0)
  const categorias = Object.entries(ahora)
    .map(([categoria, total]) => {
      const anterior = r2(antes[categoria] || 0)
      return {
        categoria, total: r2(total), anterior,
        pct: totalCat > 0 ? Math.round(total / totalCat * 100) : 0,
        variacion: anterior > 0 ? Math.round((total - anterior) / anterior * 100) : null,
      }
    })
    .sort((a, b) => b.total - a.total)

  return {
    mes, aPagar, porTarjeta, proximoVencimiento,
    curva, liberaciones, libreDelTodo: ultimoMes ? sumarMeses(ultimoMes, 1) : null,
    deudaTotal: r2(deudaTotal),
    mejorDia, categorias,
    hayDatos: ts.length > 0,
    hayMovimientos: ts.some(t => comprasDe(t, comprobantes).length > 0),
  }
}

/**
 * Analisador: el vencimiento MÁS CERCANO de un resumen `mes` entre las tarjetas que tienen algo en ese
 * resumen (para la barra de meses del Inicio). @returns { id, nombre, vence, dias } | null
 */
export function vencimientoDelMes(tarjetas = [], comprobantes = [], mes, { hoy = new Date() } = {}) {
  const ts = (tarjetas || []).filter(esTarjeta)
  return ts.map(t => {
    if (!(datosDeMes(t, comprobantes, mes).totalEsteMes > 0)) return null
    const f = fechasResumen(mes, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mes])
    return f?.vence ? { id: t.id, nombre: t.nombre, vence: dateAIso(f.vence), dias: diasEntre(hoy, f.vence) } : null
  }).filter(Boolean).sort((a, b) => a.vence.localeCompare(b.vence))[0] || null
}

/** Analisador: las categorías de lo que cae en el resumen `mes`, contra el resumen anterior. */
export function categoriasDelMes(tarjetas = [], comprobantes = [], mes) {
  const ts = (tarjetas || []).filter(esTarjeta)
  const porCat = (m) => {
    const acc = {}
    ts.forEach(t => {
      (datosDeMes(t, comprobantes, m).cuotasEsteMes || []).forEach(q => {
        const k = q.comp?.categoria || 'otro'
        acc[k] = (acc[k] || 0) + q.montoCuota
      })
    })
    return acc
  }
  const ahora = porCat(mes), antes = porCat(sumarMeses(mes, -1))
  const total = Object.values(ahora).reduce((a, v) => a + v, 0)
  return Object.entries(ahora).map(([categoria, v]) => {
    const anterior = r2(antes[categoria] || 0)
    return { categoria, total: r2(v), anterior, pct: total > 0 ? Math.round(v / total * 100) : 0,
             variacion: anterior > 0 ? Math.round((v - anterior) / anterior * 100) : null }
  }).sort((a, b) => b.total - a.total)
}

