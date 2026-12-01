// src/utils/patrimonio.js
// v2.254.0: patrimonio neto de verdad y ratio de endeudamiento.
//
// Hasta ahora el número protagonista de Mis cuentas era "plata en tus cuentas"
// y la deuda de tarjeta iba abajo, en gris, como un dato al costado. Pero la
// deuda de tarjeta ES un pasivo: si tenés $1.200.000 y debés $424.000, tu
// patrimonio es $776.000. Que lo pagues en 12 cuotas no lo hace menos deuda,
// lo hace deuda a plazo — ya la firmaste.
//
// Ojo con las tarjetas pagadas de más (v2.252.0): esas tienen saldo POSITIVO y
// son un activo, no un pasivo. Por eso se leen con `saldoDeTarjeta`.

import { saldoDeTarjeta } from './saldoTarjeta'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

const esTarjetaCredito = (c) => c?.tipo === 'tarjeta_credito'

/**
 * Patrimonio neto en UNA moneda.
 *
 *   activos  = lo que tenés en cuentas (+ el saldo a favor de tarjetas pagadas de más)
 *   pasivos  = lo que debés en tarjetas
 *   neto     = activos − pasivos
 *
 * Las monedas no se mezclan nunca: se pide una y se calcula esa.
 */
/**
 * v2.387.0: `deudaDe` se puede inyectar.
 *
 * El pasivo de una tarjeta salía del saldo de la cuenta: todo lo comprado menos
 * todo lo pagado. Eso da bien solo si están cargados TODOS los pagos, y en una
 * tarjeta que se importa por resúmenes entran los consumos de un año y los pagos
 * de unos meses: el pasivo quedaba inflado por lo ya pagado y no registrado, y
 * el patrimonio neto salía millones más abajo de lo real.
 *
 * Quien tenga los movimientos a mano pasa `deudaDe` con `deudaPorCuotas` (lo que
 * todavía no venció, que es como lo mide el banco). Sin eso se sigue usando el
 * saldo, que es lo correcto para una tarjeta con todo cargado.
 */
export function patrimonioNeto(cuentas, moneda = 'ARS', { deudaDe = null } = {}) {
  // Ojo: el default `= []` no cubre un null explícito, y `cuentas` puede venir
  // null mientras el contexto todavía no cargó.
  const lista = Array.isArray(cuentas) ? cuentas : []
  const deLaMoneda = lista.filter(c => (c?.moneda || 'ARS') === moneda)
  let activos = 0, pasivos = 0

  deLaMoneda.forEach(c => {
    if (esTarjetaCredito(c)) {
      const s = saldoDeTarjeta(c)
      pasivos += deudaDe ? num(deudaDe(c)) : s.deuda
      activos += s.aFavor // pagaste de más: esa plata es tuya
    } else {
      activos += num(c.saldoActual)
    }
  })

  activos = r2(activos)
  pasivos = r2(pasivos)
  const neto = r2(activos - pasivos)
  return {
    activos, pasivos, neto,
    // Qué proporción de lo que tenés ya está comprometida con la tarjeta
    pctComprometido: activos > 0 ? Math.round((pasivos / activos) * 100) : (pasivos > 0 ? 100 : 0),
    negativo: neto < 0,
  }
}

/** Saldos por moneda extranjera (para las líneas sueltas del tile). */
export function tenenciasExtranjeras(cuentas) {
  const acc = {}
  ;(Array.isArray(cuentas) ? cuentas : []).forEach(c => {
    if (esTarjetaCredito(c)) return
    // v2.730.0: los dólares de una cuenta bimonetaria también son tenencia
    Object.entries(c?.saldosExtra || {}).forEach(([m, v]) => {
      if (m !== 'ARS') acc[m] = r2((acc[m] || 0) + num(v))
    })
    const mo = c?.moneda || 'ARS'
    if (mo === 'ARS') return
    acc[mo] = r2((acc[mo] || 0) + num(c.saldoActual))
  })
  return acc
}

// ── Ratio de endeudamiento ─────────────────────────────────────────────────
//
// Es el número que mira un banco antes de prestarte: qué parte de lo que entra
// por mes ya está comprometida en cuotas. Arriba del 30-35% no importa cuánto
// te sobre este mes: cualquier golpe te agarra sin aire.

const TRAMOS_ENDEUDAMIENTO = [
  { hasta: 15,       nivel: 'holgado',  label: 'Holgado',      detalle: 'Tenés aire de sobra' },
  { hasta: 30,       nivel: 'sano',     label: 'Sano',         detalle: 'Es el rango que miran los bancos' },
  { hasta: 40,       nivel: 'ajustado', label: 'Ajustado',     detalle: 'Ya es mucha cuota: cuidado con sumar planes largos' },
  { hasta: Infinity, nivel: 'riesgo',   label: 'Comprometido', detalle: 'Un imprevisto te deja sin margen' },
]

/**
 * Cuánto de tu ingreso mensual ya está comprometido en cuotas.
 *
 *   cuotaMensual  = lo que vence el próximo resumen (todas las tarjetas)
 *   ingresoMensual = lo que entra por mes, promedio
 *
 * Devuelve null si no hay ingreso conocido: un porcentaje sobre cero no dice
 * nada y mostrar "∞%" asusta al pedo.
 */
export function ratioEndeudamiento(cuotaMensual, ingresoMensual) {
  const cuota   = r2(num(cuotaMensual))
  const ingreso = r2(num(ingresoMensual))
  if (ingreso <= 0) return null

  const pct = Math.round((cuota / ingreso) * 1000) / 10
  const tramo = TRAMOS_ENDEUDAMIENTO.find(t => pct <= t.hasta)
  return {
    cuota, ingreso, pct,
    ...tramo,
    // Cuánto más de cuota mensual podrías tomar sin pasarte del 30%
    margenAl30: r2(Math.max(0, ingreso * 0.30 - cuota)),
    libre: r2(Math.max(0, ingreso - cuota)),
  }
}

/**
 * Ingreso mensual promedio de los últimos `meses` meses CERRADOS (sin contar
 * el actual, que está a mitad de camino y siempre da bajo).
 *
 * `sumaIngreso` recibe un comprobante y devuelve cuánto suma como ingreso del
 * hogar — se le pasa `contribucionSobrante` desde afuera para no duplicar acá
 * la definición de qué es un ingreso.
 */
export function ingresoMensualPromedio(comprobantes, sumaIngreso, {
  meses = 3, hasta = null, mesDe = (c) => String(c?.fecha || '').slice(0, 7),
} = {}) {
  const hoy = new Date()
  const mesActual = hasta || `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`

  // Los N meses anteriores al actual
  const claves = []
  const [y, m] = mesActual.split('-').map(Number)
  for (let i = 1; i <= meses; i++) {
    const d = new Date(y, m - 1 - i, 1)
    claves.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  const set = new Set(claves)

  const porMes = {}
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const mk = mesDe(c)
    if (!set.has(mk)) return
    const v = num(sumaIngreso(c))
    if (v > 0) porMes[mk] = (porMes[mk] || 0) + v
  })

  const conDatos = Object.values(porMes)
  if (conDatos.length === 0) return { promedio: 0, meses: 0, porMes }
  // Se divide por los meses que TIENEN datos: si arrancaste a usar la app hace
  // dos meses, dividir por tres te daría un ingreso falsamente bajo.
  return {
    promedio: r2(conDatos.reduce((s, v) => s + v, 0) / conDatos.length),
    meses: conDatos.length,
    porMes,
  }
}
