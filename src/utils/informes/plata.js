// src/utils/informes/plata.js
//
// v2.515.0: LAS SEIS PLATAS.
//
// "Tenés $1.082.914" no sirve para decidir nada. La misma plata puede estar
// disponible, prometida a la tarjeta del 10, o ya debida hace tres meses, y
// son situaciones distintas. Este archivo parte el patrimonio en las seis
// preguntas que uno se hace de verdad:
//
//   🟢 tenés        lo que hay HOY en las cuentas (sin tarjetas: eso es deuda)
//   🟡 comprometido lo que ya está prometido este mes: tarjetas + cuotas +
//                   servicios por pagar
//   🔴 debés        toda la deuda, no solo la de este mes
//   🔵 generás      lo que entró en el período
//   🟣 consumís     lo que se gastó de verdad en el período
//   🧠 podés usar   tenés − comprometido
//
// ⚠️ NO CALCULA NADA POR SU CUENTA. Cada número sale de la función que ya usa
// la pantalla correspondiente: `saldosDeCuentas` (Mis cuentas),
// `compromisoDelMes` (Panorama y las cards de tarjeta), `desglosarGasto`
// (Categorías), `progresoDeuda` (Deudas). Si acá se sumara un peso a mano
// existirían dos matemáticas y el informe contradiría a la app — que es
// exactamente lo que un informe no puede hacer.
import { saldosDeCuentas } from '../saldos'
import { saldoDeTarjeta } from '../saldoTarjeta'
import { compromisoDelMes } from '../compromisoTarjetas'
import { deudaPorCuotas } from '../tarjetas'
import { desglosarGasto } from '../gastoReal'
import { compromisosDelMes } from './compromisos'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])

export const esTarjeta = (c) => c?.tipo === 'tarjeta_credito'

/**
 * 🟢 LO QUE TENÉS: el saldo de las cuentas que tienen plata adentro.
 *
 * Las tarjetas quedan afuera a propósito: su saldo es deuda, no plata. Una
 * tarjeta con "saldo" −$400.000 sumada acá bajaría la plata disponible y
 * después la deuda la volvería a restar — el mismo peso contado dos veces.
 */
// ⚠️ Recibe las cuentas CON `saldoActual` ya calculado (`saldosDeCuentas`), no
// las crudas: el saldo se calcula UNA vez, arriba. Recalcularlo acá con otra
// lista de comprobantes fue el primer intento y devolvía el `saldoBase` —el
// saldo del día que se creó la cuenta— sin que nada avisara.
export function loQueTenes(cuentasConSaldo = [], moneda = 'ARS') {
  const conSaldo = lista(cuentasConSaldo)
    .filter(c => !esTarjeta(c) && (c.moneda || 'ARS') === moneda)
  const suma = (f) => r2(conSaldo.filter(f).reduce((s, c) => s + num(c.saldoActual), 0))
  return {
    total:      suma(() => true),
    enBancos:   suma(c => c.tipo === 'banco'),
    enBilleteras: suma(c => c.tipo === 'billetera'),
    enEfectivo: suma(c => c.tipo === 'efectivo'),
    enAhorro:   suma(c => c.tipo === 'ahorro'),
    cuentas:    conSaldo,
  }
}

/**
 * 🔴 LO QUE DEBÉS: toda la deuda, la de este mes y la que viene.
 *
 * Dos fuentes distintas y se muestran separadas porque se pagan distinto: la
 * tarjeta se paga entera cada mes, un préstamo se paga en cuotas hasta la
 * última. Sumarlas en un número solo esconde esa diferencia.
 */
// ⚠️ v2.938.0: con `comprobantes`, la deuda de cada tarjeta es `deudaPorCuotas`
// —lo que todavía no venció más lo que falta del resumen del mes—, la MISMA de
// Tarjeta, Cuentas, Movimientos y el Panorama. Por el saldo de la cuenta
// (`saldoDeTarjeta`), con pagos a medio cargar, daba millones de más. Sin
// comprobantes (las pruebas viejas) se lee el saldo, como antes.
export const deudaDeTarjeta = (t, comprobantes = null, mes = undefined) => (Array.isArray(comprobantes)
  ? deudaPorCuotas(t, comprobantes, mes).total
  : saldoDeTarjeta(t).deuda)

export function loQueDebes(cuentasConSaldo = [], deudas = [], {
  pendienteDe = null, moneda = 'ARS', comprobantes = null, mes = undefined,
} = {}) {
  const tarjetas = lista(cuentasConSaldo).filter(esTarjeta)
  const deTarjetas = r2(tarjetas
    .filter(c => (c.moneda || 'ARS') === moneda)
    .reduce((s, t) => s + deudaDeTarjeta(t, comprobantes, mes), 0))
  const dePrestamos = r2(lista(deudas)
    .reduce((s, d) => s + num(pendienteDe ? pendienteDe(d) : d?.pendiente), 0))
  return {
    total: r2(deTarjetas + dePrestamos),
    enTarjetas: deTarjetas, enPrestamos: dePrestamos,
    // `tarjetas` no se usa para sumar: queda para listar cuáles son.
    detalleTarjetas: tarjetas.filter(c => deudaDeTarjeta(c, comprobantes, mes) > 0),
  }
}

/**
 * 🟡 LO COMPROMETIDO: lo que ya está prometido y todavía no salió.
 *
 * No es la deuda entera: es lo que hay que poner ESTE MES. La deuda de 18
 * cuotas de un lavarropas no te impide comprar la comida de mañana; la cuota
 * de este mes sí.
 *
 * @param o.compromisoTarjetas  lo que devuelve `compromisoDelMes` (falta pagar)
 * @param o.cuotasDeuda         cuotas de préstamos que vencen en el mes
 * @param o.serviciosPendientes lo que queda por pagar de servicios
 */
export function loComprometido({ tarjetas = 0, cuotasDeuda = 0, servicios = 0 } = {}) {
  return {
    total: r2(num(tarjetas) + num(cuotasDeuda) + num(servicios)),
    tarjetas: r2(tarjetas), cuotasDeuda: r2(cuotasDeuda), servicios: r2(servicios),
  }
}

/**
 * EL MODELO ENTERO, que es lo que consume el informe.
 *
 * @param o.cuentas       todas las cuentas del hogar (con tarjetas adentro)
 * @param o.comprobantes  todos, sin filtrar — el saldo es de siempre, no del período
 * @param o.movimientos   los del PERÍODO, ya filtrados
 * @param o.mesKey        el mes cuyo compromiso se mide
 * @param o.deudas        las del módulo de deudas
 * @param o.pendienteDe   (deuda) → cuánto falta pagarla. Lo pasa la pantalla,
 *                        que es la que tiene `progresoDeuda` con sus pagos.
 * @param o.cuotasDeudaDelMes / o.serviciosDelMes  ya calculados por quien llama
 * @param o.serviciosMes / o.deudasMes  v2.937.0: lo de `compromisos.js`
 *        (`serviciosDelInforme` / `cuotasDeDeudasDelMes`). Si vienen, mandan
 *        sobre los dos números sueltos de arriba.
 *
 * ⚠️ v2.937.0: tenés, comprometido, debés y podés usar son una FOTO de hoy
 * (`mesKey` = el mes de HOY, lo pasa el informe). Generás y consumís son el
 * período. Con el compromiso del mes del informe, un informe de agosto mirado
 * en octubre restaba de la plata de HOY lo que faltaba pagar en AGOSTO.
 */
export function plataDelHogar({
  cuentas = [], comprobantes = [], movimientos = [], mesKey = '',
  deudas = [], pendienteDe = null, cuotasDeudaDelMes = 0, serviciosDelMes = 0,
  serviciosMes = null, deudasMes = null,
  moneda = 'ARS',
} = {}) {
  // El saldo se calcula UNA vez y de ahí leen todos: `saldoDeTarjeta` necesita
  // `saldoActual` puesto, igual que la pantalla de Mis cuentas.
  const conSaldo = saldosDeCuentas(lista(cuentas), comprobantes)
  const tenes = loQueTenes(conSaldo, moneda)
  const debes = loQueDebes(conSaldo, deudas, { pendienteDe, moneda, comprobantes, mes: mesKey || undefined })
  const comp = compromisoDelMes(conSaldo.filter(esTarjeta), comprobantes, mesKey)
  const comprometido = (serviciosMes || deudasMes)
    ? compromisosDelMes({ tarjetas: comp.falta, servicios: serviciosMes, deudas: deudasMes })
    : loComprometido({ tarjetas: comp.falta, cuotasDeuda: cuotasDeudaDelMes, servicios: serviciosDelMes })
  const flujo = desglosarGasto(lista(movimientos))

  return {
    moneda,
    // El mes de la foto (tenés / comprometido / podés usar): el de hoy
    mesCompromiso: mesKey,
    tenes,
    debes,
    comprometido,
    // 🔵 y 🟣: lo que pasó en el período
    generas: r2(flujo.ingresos),
    consumis: r2(flujo.gasto),
    // 🧠 lo que de verdad se puede usar. Puede dar NEGATIVO, y ese es el dato
    // más importante que puede dar un informe: hay más prometido que plata.
    podesUsar: r2(tenes.total - comprometido.total),
    excedente: r2(flujo.ingresos - flujo.gasto),
    // El desglose queda a mano para poder explicar de dónde salió cada peso.
    flujo,
    compromisoTarjetas: comp,
  }
}
