// src/utils/tarjetasJuntas.js
//
// ─── v2.726.0: TODAS LAS TARJETAS COMO SI FUERAN UNA ───
//
// "Una card con la unión de las 3 tarjetas, el mismo modelo pero todo único."
//
// ⚠️ No hay una regla nueva: cada número es la SUMA de lo que muestra la card
// de cada tarjeta, calculado con las mismas funciones (`datosDeMes`,
// `aPagarDelProximo`, `deudaPorCuotas`, `saldoDeTarjeta`). Así la card unida
// no puede decir otra cosa que la suma de las cards sueltas.
import { datosDeMes, deudaPorCuotas, hoyMes } from './tarjetas'
import { saldoDeTarjeta, aPagarDelProximo, impagoQuePasaAlProximo } from './saldoTarjeta'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

/**
 * @param tarjetas     las de UNA moneda (sumar pesos con dólares no existe)
 * @param mes          el resumen que se mira ('YYYY-MM')
 * @returns {{ proximo, arrastre, aFavor, deuda, aFavorTarjetas, cuotasPorVencer, comprasCiclo }}
 *   · proximo / arrastre / aFavor: el "Próximo" de cada card, sumado
 *   · deuda / cuotasPorVencer: la "Deuda total" de HOY de cada card (no depende del mes)
 *   · aFavorTarjetas: lo pagado de más, que la card muestra en lugar de la deuda
 */
export function unionDeTarjetas(tarjetas = [], comprobantes = [], mes = hoyMes()) {
  const acc = { proximo: 0, arrastre: 0, aFavor: 0, deuda: 0, aFavorTarjetas: 0, cuotasPorVencer: 0, comprasCiclo: 0 }
  ;(tarjetas || []).forEach(t => {
    const d = datosDeMes(t, comprobantes, mes)
    const saldoT = saldoDeTarjeta(t)
    const saldado = d.saldadoEsteMes ?? d.pagadoEsteMes ?? 0
    const prox = aPagarDelProximo(d.totalProxMes, saldoT.aFavor, impagoQuePasaAlProximo(d, saldado))   // Analisador: sin arrastre
    acc.proximo  += prox.aPagar || 0
    acc.arrastre += prox.arrastre || 0
    acc.aFavor   += prox.aFavor || 0
    acc.comprasCiclo += d.comprasCicloTotal || 0
    // La card muestra "💚 A favor" en lugar de la deuda cuando pagaste de más
    if (saldoT.aFavor > 0) acc.aFavorTarjetas += saldoT.aFavor
    else {
      const pend = deudaPorCuotas(t, comprobantes, hoyMes())
      acc.deuda += pend.total || 0
      acc.cuotasPorVencer += pend.cuotas || 0
    }
  })
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, k === 'cuotasPorVencer' ? v : r2(v)]))
}
