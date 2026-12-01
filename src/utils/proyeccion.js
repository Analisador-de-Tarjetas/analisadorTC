// src/utils/proyeccion.js
// v2.255.0: proyección de flujo de caja a N meses.
//
// Todo lo que tiene la app mira para atrás ("cómo me fue en agosto") o para
// hoy ("cuánto me sobra este mes"). La pregunta que de verdad sirve para
// decidir es otra: **¿me va a alcanzar en noviembre?**
//
// Y la app ya tiene los datos para contestarla, solo que desparramados:
//   · las cuotas de tarjeta saben en qué resumen vencen (cuotasDelGasto)
//   · los servicios saben cada cuánto vencen y cuánto salen
//   · las deudas tienen su plan de cuotas con fecha y monto
//   · los ingresos tienen un promedio conocido
//
// Este archivo los junta mes a mes y arrastra el saldo. Es pura aritmética:
// las funciones caras (cuotasDelGasto, el estimado de un servicio, el progreso
// de una deuda) se INYECTAN desde afuera. Así esto no depende de ningún
// componente ni de Firebase, y se puede probar entero.

import { pendientesDeServicio } from './pendientes' // v3.29.0
import { sumarMesesKey as sumarMes } from './fechasMes' // v2.957.0: la de siempre, no una copia
export { sumarMesesKey as sumarMes } from './fechasMes'
const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** 'YYYY-MM' del mes actual, en hora local. */
export function mesHoy(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Las N claves de mes a proyectar, arrancando en `desde`. */
export function clavesDeMeses(desde, cantidad) {
  const out = []
  for (let i = 0; i < cantidad; i++) out.push(sumarMes(desde, i))
  return out
}

// ── Los bloques de egreso ──────────────────────────────────────────────────

/**
 * Cuotas de tarjeta que vencen en cada mes.
 *
 * `cuotasDe(comprobante, diaCierre)` se inyecta (es `cuotasDelGasto`, que vive
 * en TarjetasSuite). Cada cuota trae `mesVence` y `montoCuota`.
 *
 * Solo cuenta las tarjetas en la moneda pedida: proyectar pesos y dólares
 * juntos daría un número sin sentido.
 */
export function cuotasTarjetaPorMes(comprobantes, tarjetas, cuotasDe, claves, moneda = 'ARS') {
  const set = new Set(claves)
  const porMes = {}
  const detalle = {}
  const cierrePorTarjeta = {}
  const idsValidos = new Set()

  ;(Array.isArray(tarjetas) ? tarjetas : []).forEach(t => {
    if ((t?.moneda || 'ARS') !== moneda) return
    idsValidos.add(t.id)
    cierrePorTarjeta[t.id] = t.diaCierre
  })

  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    if (c?.tipo !== 'pago_tarjeta') return
    if (!idsValidos.has(c.cuenta_origen_id)) return
    cuotasDe(c, cierrePorTarjeta[c.cuenta_origen_id]).forEach(q => {
      if (!set.has(q.mesVence)) return
      porMes[q.mesVence] = r2((porMes[q.mesVence] || 0) + num(q.montoCuota))
      ;(detalle[q.mesVence] || (detalle[q.mesVence] = [])).push({
        nombre: c.nombre_real || c.receptor || 'Consumo',
        monto: r2(num(q.montoCuota)),
        nota: q.n > 1 ? `cuota ${q.k}/${q.n}` : '1 pago',
      })
    })
  })
  return { porMes, detalle }
}

/**
 * Servicios recurrentes que vencen en cada mes.
 *
 * `montoDe(servicio)` se inyecta (es `montoEstimadoInteligente`). Un servicio
 * bimestral no cae todos los meses: se avanza según su periodicidad desde su
 * próximo vencimiento.
 */
const PASO_MESES = { mensual: 1, bimestral: 2, trimestral: 3, anual: 12 }

export function serviciosPorMes(servicios, montoDe, claves, { moneda = 'ARS', desdeMes = null } = {}) {
  const set = new Set(claves)
  const primero = desdeMes || claves[0]
  const porMes = {}
  const detalle = {}

  ;(Array.isArray(servicios) ? servicios : []).forEach(sv => {
    if (!sv || sv.activo === false) return
    if ((sv.moneda || 'ARS') !== moneda) return
    // Sin día de vencimiento no se puede proyectar: no se sabe en qué mes cae
    if (!sv.diaVencimiento) return
    if (sv.sinVencimiento === true) return // la nafta y compañía: se paga al usarla

    const est = montoDe(sv)
    const monto = r2(num(est?.monto ?? est))
    if (monto <= 0) return

    const paso = PASO_MESES[sv.periodicidad] || 1
    // El primer vencimiento proyectado: el mes de arranque, o el siguiente que
    // caiga en la grilla si la periodicidad no lo hace coincidir.
    for (let i = 0; i < claves.length; i += paso) {
      const mk = sumarMes(primero, i)
      if (!set.has(mk)) continue
      porMes[mk] = r2((porMes[mk] || 0) + monto)
      ;(detalle[mk] || (detalle[mk] = [])).push({
        nombre: `${sv.icono || '📅'} ${sv.nombre}`,
        monto,
        nota: est?.esCalculado ? 'estimado' : 'fijo',
      })
    }
  })
  return { porMes, detalle }
}

/**
 * Cuotas de préstamos y deudas que vencen en cada mes.
 * `progresoDe(deuda)` se inyecta (es `progresoDeuda`): trae el plan con el
 * estado real de cada cuota, así las ya pagadas no se proyectan de nuevo.
 */
// v2.937.0: `excluir` = cuotas ('deudaId:nro') que ya están en la cola "A
// pagar" de un servicio: se cuentan ahí, no dos veces.
export function deudasPorMes(deudas, progresoDe, claves, { excluir = null } = {}) {
  const set = new Set(claves)
  const porMes = {}
  const detalle = {}

  ;(Array.isArray(deudas) ? deudas : []).forEach(d => {
    if (!d) return
    const prog = progresoDe(d) || {}
    // Préstamos: el plan de cuotas con fecha
    ;(prog.plan || []).forEach(c => {
      if (c.pagada) return
      if (excluir?.has(`${d.id}:${c.nro}`)) return
      const mk = String(c.fecha || '').slice(0, 7)
      if (!set.has(mk)) return
      const monto = r2(num(c.monto))
      if (monto <= 0) return
      porMes[mk] = r2((porMes[mk] || 0) + monto)
      ;(detalle[mk] || (detalle[mk] = [])).push({
        nombre: `${d.icono || '🏦'} ${d.nombre || 'Deuda'}`,
        monto,
        nota: c.esAnticipo ? 'anticipo' : `cuota ${c.nro}`,
      })
    })
    // Boletas vencidas: un importe único con su fecha
    ;(prog.boletas || []).forEach(b => {
      if (b.pagada) return
      const mk = String(b.fechaVenc || '').slice(0, 7)
      if (!set.has(mk)) return
      const monto = r2(num(b.montoReal ?? b.estimado))
      if (monto <= 0) return
      porMes[mk] = r2((porMes[mk] || 0) + monto)
      ;(detalle[mk] || (detalle[mk] = [])).push({
        nombre: `${d.icono || '🧾'} ${b.concepto || d.nombre || 'Boleta'}`,
        monto, nota: 'boleta',
      })
    })
  })
  return { porMes, detalle }
}

// ── La proyección ──────────────────────────────────────────────────────────

/**
 * Arrastra el saldo mes a mes.
 *
 *   saldoInicial  = la plata líquida de la que arrancás
 *   ingresoPorMes = { 'YYYY-MM': n } o un número (el mismo todos los meses)
 *   bloques       = [{ clave, label, icono, porMes, detalle }]
 *
 * Devuelve un renglón por mes con el saldo al final, y un resumen con lo que
 * de verdad se quiere saber: en qué mes te quedás corto.
 */
export function proyectarFlujo({
  claves = [], saldoInicial = 0, ingresoPorMes = 0, bloques = [],
} = {}) {
  const ingresoDe = (mk) =>
    typeof ingresoPorMes === 'object' && ingresoPorMes !== null
      ? num(ingresoPorMes[mk])
      : num(ingresoPorMes)

  let saldo = r2(num(saldoInicial))
  const filas = claves.map(mk => {
    const ingresos = r2(ingresoDe(mk))
    const egresosPorBloque = {}
    let egresos = 0
    bloques.forEach(b => {
      const v = r2(num(b.porMes?.[mk]))
      egresosPorBloque[b.clave] = v
      egresos = r2(egresos + v)
    })
    const neto = r2(ingresos - egresos)
    const saldoInicioMes = saldo
    saldo = r2(saldo + neto)
    return {
      mes: mk,
      ingresos, egresos, neto,
      porBloque: egresosPorBloque,
      saldoInicio: saldoInicioMes,
      saldoFin: saldo,
      // El mes "no cierra" cuando lo que sale supera a lo que entra: se está
      // comiendo el colchón. Es distinto de quedarse en rojo.
      noCierra: neto < 0,
      enRojo: saldo < 0,
    }
  })

  const primeroEnRojo = filas.find(f => f.enRojo) || null
  const conMasEgreso = filas.reduce((peor, f) => !peor || f.egresos > peor.egresos ? f : peor, null)
  const saldoMinimo  = filas.reduce((min, f) => !min || f.saldoFin < min.saldoFin ? f : min, null)

  return {
    filas,
    saldoInicial: r2(num(saldoInicial)),
    totalIngresos: r2(filas.reduce((s, f) => s + f.ingresos, 0)),
    totalEgresos:  r2(filas.reduce((s, f) => s + f.egresos, 0)),
    saldoFinal: filas.length ? filas[filas.length - 1].saldoFin : r2(num(saldoInicial)),
    primeroEnRojo,
    mesMasPesado: conMasEgreso,
    peorSaldo: saldoMinimo,
    // Un tope para dibujar las barras a la misma escala
    maxEgreso: filas.reduce((m, f) => Math.max(m, f.egresos, f.ingresos), 0),
  }
}

/**
 * Los meses en los que se libera plata: cuando el egreso baja fuerte respecto
 * del mes anterior es porque terminó alguna cuota. Es la información más útil
 * de toda la proyección — "aguantá hasta noviembre y te destrabás".
 */
function mesesQueSeLibera(filas = [], umbral = 0.10) {
  const out = []
  for (let i = 1; i < filas.length; i++) {
    const antes = filas[i - 1].egresos
    const ahora = filas[i].egresos
    if (antes <= 0) continue
    const baja = antes - ahora
    if (baja > 0 && baja / antes >= umbral) {
      out.push({ mes: filas[i].mes, libera: r2(baja), pct: Math.round((baja / antes) * 100) })
    }
  }
  return out
}

/**
 * v2.562.0: LA PROYECCIÓN DEL HOGAR, EN UNA SOLA FUNCIÓN.
 *
 * ⚠️ POR QUÉ EXISTE. 🔮 Proyección y 🧭 Qué hacer armaban la misma proyección
 * cada una por su lado. Las piezas eran las mismas —`cuotasTarjetaPorMes`,
 * `serviciosPorMes`, `deudasPorMes`, `proyectarFlujo`— pero las DOS ENTRADAS no:
 *
 *   colchón inicial   una usaba `patrimonioNeto().activos` y la otra la suma de
 *                     las cuentas en pesos
 *   ingreso por mes   una usaba `ingresoMensualPromedio` (divide por los meses
 *                     que TIENEN ingreso cargado) y la otra el promedio del
 *                     diagnóstico (divide por los meses con CUALQUIER
 *                     movimiento, así que un mes con gastos y sin el sueldo
 *                     cargado lo tiraba para abajo)
 *
 * Con dos entradas distintas, las dos pantallas decían dos futuros distintos
 * sobre los mismos datos. Ahora las dos entran por acá.
 *
 * Las dos decisiones, escritas:
 *
 *   · el colchón es `loQueTenes` (informes/plata.js): el saldo de las cuentas
 *     que tienen plata. El saldo a favor de una tarjeta NO cuenta como colchón
 *     —no paga el supermercado— aunque `patrimonioNeto` lo sume como activo,
 *     que para medir patrimonio está bien y para proyectar caja, no.
 *   · el ingreso es `ingresoMensualPromedio`: el promedio de los meses que
 *     tienen ingreso cargado. Es lo que ya usaba Proyección.
 *
 * Todo lo demás se INYECTA, igual que antes: este archivo no sabe de Firebase.
 *
 * @param o.saldoInicial  el colchón (lo calcula quien llama, con `loQueTenes`)
 * @param o.ingresoPorMes lo que se asume que entra (o un objeto por mes)
 * @returns lo de `proyectarFlujo` + { claves, bloques, libera }
 */
export function proyeccionDelHogar({
  comprobantes = [], tarjetas = [], servicios = [], deudas = [],
  cuotasDe = () => [], montoServicio = () => 0, progresoDe = () => ({}),
  desdeMes = mesHoy(), meses = 6, saldoInicial = 0, ingresoPorMes = 0,
  moneda = 'ARS',
} = {}) {
  const claves = clavesDeMeses(desdeMes, meses)
  // v3.29.0 (E24): una cuota de préstamo que ya está en "A pagar" de un
  // servicio se cuenta en servicios: no se suma otra vez en deudas.
  const excluir = new Set()
  ;(servicios || []).forEach(s => pendientesDeServicio(s).forEach(p => {
    if (p?.deuda_id && p?.cuota_nro) excluir.add(`${p.deuda_id}:${Number(p.cuota_nro)}`)
  }))
  const bloques = [
    { clave: 'tarjetas',  ...cuotasTarjetaPorMes(comprobantes, tarjetas, cuotasDe, claves, moneda) },
    { clave: 'servicios', ...serviciosPorMes(servicios, montoServicio, claves, { moneda }) },
    { clave: 'deudas',    ...deudasPorMes(deudas, progresoDe, claves, { excluir }) },
  ]
  const r = proyectarFlujo({ claves, saldoInicial, ingresoPorMes, bloques })
  return { ...r, claves, bloques, libera: mesesQueSeLibera(r.filas) }
}
