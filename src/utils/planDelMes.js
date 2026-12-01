// src/utils/planDelMes.js
//
// v2.692.0: LOS RENGLONES DEL PLAN DEL MES, FUERA DE LA PANTALLA.
//
// Vivían adentro de `SobranteView`: cómo se arma cada servicio y cada tarjeta
// del plan, y cuánto "a pagar" tiene cada uno según la fuente elegida, lo
// tildado y lo pasado al mes siguiente. Ahora los necesita también 🧠 Decidir
// (para saber cuánta plata libre hay antes de una compra), y dos copias de la
// misma regla son dos números que tarde o temprano no coinciden.
//
// La pantalla y el cerebro llaman a estas funciones: una sola definición.
// Lo que trae Firebase (el estimador de servicios) entra por parámetro.
import { cuotasDelGasto, creditosDelResumen, pagoMinimoDe } from './tarjetas'
import { costoDelMinimo, financiacionDe } from './financiacionTarjeta'
import { importeVigente } from './pendientes'
import { montoDelRenglon } from './montoPlan'
import { fuentesDelMes } from './ingresosDeMeses'
import { ahorroDelInforme, esAhorro } from './informes/ahorro'
import { realPorSobre } from './sobrante'
import { MARGEN_POR_DEFECTO } from './cajaDelMes'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const delMes = (c, mesKey) => String(c?.fecha || '').slice(0, 7) === mesKey

/**
 * Los servicios del plan, con sus TRES datos posibles: lo pagado y la boleta
 * cargada son datos duros; el promedio es el último recurso.
 * @param estimar (servicio, comprobantes) => { monto } — el estimador de la app
 */
export function serviciosDelPlan({ servicios = [], comprobantes = [], mesKey, estimar = () => ({ monto: 0 }) }) {
  return (servicios || []).map(sv => {
    const pagado = comprobantes
      .filter(c => c.servicio_id === sv.id && delMes(c, mesKey))
      .reduce((s, c) => s + num(c.monto), 0)
    const pendiente = (Array.isArray(sv.pendientes) ? sv.pendientes : [])
      .filter(pd => num(pd?.monto) > 0)
      .reduce((s, pd) => s + num(importeVigente(pd, undefined, sv).monto), 0)
    const estimado = num(estimar(sv, comprobantes)?.monto)
    return {
      id: sv.id, nombre: sv.nombre, icono: sv.icono || '📅',
      subcategoria: sv.subcategoria || null,
      valores: { pagado: r2(pagado), pendiente: r2(pendiente), estimado: r2(estimado) },
    }
  }).filter(s => Object.values(s.valores).some(v => v > 0))
}

/** Las tarjetas del plan: lo que vence este mes, lo ya pagado de ESE resumen y el mínimo. */
export function tarjetasDelPlan({ tarjetas = [], comprobantes = [], mesKey }) {
  return (tarjetas || []).map(t => {
    const consumos = comprobantes
      .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === t.id)
      .flatMap(c => cuotasDelGasto(c, t))
      .filter(q => q.mesVence === mesKey)
      .reduce((s, q) => s + q.montoCuota, 0)
    // los reintegros acreditados en el resumen lo abaratan (el mismo número que la tarjeta)
    const credito = creditosDelResumen(comprobantes, t.id, mesKey).total
    const pagado = comprobantes
      .filter(c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
                && c.cuenta_destino_id === t.id
                && String(c.resumen_mes || String(c.fecha || '').slice(0, 7)) === mesKey)
      .reduce((s, c) => s + num(c.monto), 0)
    const resumen = r2(Math.max(0, consumos - credito))
    const minimo = pagoMinimoDe(t, mesKey)
    return {
      id: t.id, nombre: t.nombre, icono: t.icono || '💳', color: t.color,
      valores: { resumen, pagado: r2(pagado), minimo },
      costoMinimo: costoDelMinimo({ total: resumen, minimo, fin: financiacionDe(t, mesKey) }),
    }
  }).filter(t => Object.values(t.valores).some(v => v > 0))
}

/** Cuánto va en el plan un servicio: 0 si lo destildaste o lo pasaste al mes siguiente. */
export function aPagarDelServicio(data, sv) {
  const aj = data?.ajustes || {}
  if (!sv || aj.serviciosExcluidos?.[sv.id] || aj.diferidos?.[sv.id]) return 0
  const fuente = aj.fuenteServicios || 'auto'
  const manual = aj.servicios?.[sv.id] ?? ''
  // ⚠️ En 'auto', pagar una parte no tapa lo que sigue en "A pagar": la boleta
  // que queda impaga todavía tiene que salir este mes. Sin esto, pagar $12.000
  // de un servicio escondía los $30.000 de la boleta que seguía abierta.
  if (fuente === 'auto' && sinManual(manual) && num(sv.valores?.pagado) > 0 && num(sv.valores?.pendiente) > 0) {
    return r2(num(sv.valores.pagado) + num(sv.valores.pendiente))
  }
  return montoDelRenglon('servicio', sv.valores, fuente, manual)
}
const sinManual = (m) => m === '' || m === null || m === undefined

/** Cuánto va en el plan una tarjeta: su fuente propia, o la del sobre. */
export function aPagarDeLaTarjeta(data, t) {
  const aj = data?.ajustes || {}
  if (!t || aj.diferidos?.[t.id]) return 0
  const fuente = aj.fuentesTarjeta?.[t.id] || aj.fuenteTarjetas || 'auto'
  const manual = aj.tarjetas?.[t.id] ?? ''
  // ⚠️ Lo mismo con la tarjeta: un pago parcial del resumen no es el resumen
  // entero. En 'auto' manda el mayor: si pagaste de más, lo pagado; si pagaste
  // una parte, el resto sigue pendiente.
  if (fuente === 'auto' && sinManual(manual) && num(t.valores?.pagado) > 0) {
    return r2(Math.max(num(t.valores.pagado), num(t.valores.resumen)))
  }
  return montoDelRenglon('tarjeta', t.valores, fuente, manual)
}

/**
 * Todo lo que la caja necesita, sacado del plan guardado y de los datos reales.
 *
 * @param data      el plan del mes (presupuesto)
 * @param real      `realPorSobre` del mes
 * @param deudaDe   (tarjeta) => deuda total (informativa)
 * @param margen    el margen de seguridad del hogar
 */
export function entradasDeCaja({
  data = {}, serviciosFijos = [], cuotasTarjetas = [], real = {}, comprobantes = [],
  cuentas = [], mesKey, deudaDe = () => 0, tarjetas = [], margen = MARGEN_POR_DEFECTO,
}) {
  const arrastres = Array.isArray(data.arrastres) ? data.arrastres : []
  const arrastre = (tipo) => arrastres.filter(a => a.tipo === tipo)
  // Los servicios del plan (si el sobre está apagado, no cuentan como compromiso)
  const servicios = data.incluirServicios === false ? [] : [
    ...serviciosFijos.map(sv => ({
      id: sv.id, nombre: sv.nombre, aPagar: aPagarDelServicio(data, sv),
      // lo pagado de un renglón destildado no es "de este plan", pero salió igual:
      // está en `real.servicios`, así que acá solo cuenta contra su propio plan
      pagado: Math.min(sv.valores.pagado, aPagarDelServicio(data, sv)),
    })),
    ...arrastre('servicio').map(a => ({ id: `arr-${a.id}`, nombre: a.nombre || 'Del mes anterior', aPagar: num(a.monto), pagado: 0 })),
  ]
  const deudaPorId = Object.fromEntries((tarjetas || []).map(t => [t.id, num(deudaDe(t))]))
  const tjs = data.incluirTarjetas === false ? [] : [
    ...cuotasTarjetas.map(t => ({
      id: t.id, nombre: t.nombre, aPagar: aPagarDeLaTarjeta(data, t),
      pagado: Math.min(t.valores.pagado, aPagarDeLaTarjeta(data, t)),
      deuda: deudaPorId[t.id] || 0,
    })),
    ...arrastre('tarjeta').map(a => ({ id: `arr-${a.id}`, nombre: a.nombre || 'Del mes anterior', aPagar: num(a.monto), pagado: 0, deuda: 0 })),
  ]
  // las tarjetas sin nada este mes igual tienen deuda: va a la línea informativa
  ;(tarjetas || []).forEach(t => {
    if (!tjs.some(x => x.id === t.id) && deudaPorId[t.id] > 0) {
      tjs.push({ id: t.id, nombre: t.nombre, aPagar: 0, pagado: 0, deuda: deudaPorId[t.id] })
    }
  })
  const movsDelMes = comprobantes.filter(c => delMes(c, mesKey))
  const ah = ahorroDelInforme({ cuentasConSaldo: cuentas, movimientos: movsDelMes })
  // ⚠️ Un aporte al ahorro que NO se marcó como interno ya está en "ya salió"
  // (como gasto del día a día). Se saca de ahí: si no, restaría dos veces —
  // una como gasto y otra como ahorro apartado—.
  const idsAhorro = new Set((cuentas || []).filter(esAhorro).map(c => c.id))
  const aportesComoGasto = realPorSobre(
    movsDelMes.filter(c => idsAhorro.has(c.cuenta_destino_id) && !idsAhorro.has(c.cuenta_origen_id)),
    mesKey).variables
  return {
    ingresos: {
      plan: (data.ingresos || []).map(x => ({ nombre: x.nombre, monto: num(x.monto) })),
      porFuente: fuentesDelMes(comprobantes, mesKey),
      total: num(real.ingresos),
    },
    recargas: data.incluirRecargas ? num(real.recargas) : 0,
    salio: { servicios: num(real.servicios), tarjetas: num(real.tarjetas),
             variables: r2(Math.max(0, num(real.variables) - aportesComoGasto)) },
    servicios,
    tarjetas: tjs,
    diaADia: { plan: (data.variables || []).reduce((s, x) => s + num(x.monto), 0) },
    ahorro: { objetivo: num(data.ahorroObjetivo), ahorrado: Math.max(0, num(ah.neto)) },
    margen,
  }
}
