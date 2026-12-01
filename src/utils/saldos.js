// src/utils/saldos.js
//
// v2.439.0: EL NÚMERO MÁS IMPORTANTE DE LA APP, en una función pura.
//
// El saldo de una cuenta no se guarda: se calcula.
//
//   saldoActual = saldoBase + Σ impactoEnCuenta(movimientos posteriores a fechaCorte)
//
// Esa cuenta vivía adentro de un `useMemo` de `CuentasContext`, y ahí no se
// podía probar: para verificarla había que abrir la app, mirar la pantalla y
// confiar. Acá afuera es una función que recibe datos y devuelve un número, y
// eso SÍ se puede probar — es lo que hace `saldos.test.js`.
//
// El contexto sigue siendo el dueño del estado; lo único que se movió es la
// aritmética. Si algún día el saldo da mal, el test falla antes de que la
// pantalla mienta.
import { impactoEnCuenta } from './tiposComprobante'
import { esBimonetaria, monedaEnCuenta, bolsilloDe } from './bimonetaria' // v2.730.0

/**
 * ¿Este movimiento cuenta para el saldo de la cuenta?
 *
 * Se mira `creadoEn` y no la fecha del movimiento a propósito: el punto de
 * partida (`fechaCorte`) es "el saldo que tenía la cuenta cuando la di de
 * alta", así que lo que cuenta es cuándo se REGISTRÓ el movimiento, no cuándo
 * pasó. Cargar hoy un gasto de hace tres meses tiene que mover el saldo.
 */
export function cuentaParaElSaldo(comp, cuentaId, corteMs = 0) {
  if (!comp || !cuentaId) return false
  if (comp.cuenta_origen_id !== cuentaId && comp.cuenta_destino_id !== cuentaId) return false
  // Recién guardado: el serverTimestamp todavía no resolvió. Es NUEVO por
  // definición, así que cuenta. Tratarlo como ts=0 lo dejaba del lado viejo
  // del corte y el saldo no se movía hasta recargar.
  if (!comp.creadoEn?.seconds) return true
  return comp.creadoEn.seconds * 1000 > corteMs
}

/**
 * El saldo de UNA cuenta. @returns { saldoActual, cantMovimientos, saldosExtra }
 *
 * v2.730.0: una cuenta bimonetaria (ver utils/bimonetaria.js) reparte cada
 * movimiento en el saldo de su moneda. `saldoActual` es el de la principal;
 * `saldosExtra` el de las otras. Una cuenta de una moneda da lo de siempre.
 */
export function saldoDeCuenta(cuenta, comprobantes = []) {
  const base  = Number(cuenta?.saldoBase) || 0
  const corte = cuenta?.fechaCorte ? Date.parse(cuenta.fechaCorte) : 0
  const id = cuenta?.id
  const doble = esBimonetaria(cuenta)
  const principal = cuenta?.moneda || 'ARS'
  const extra = {}
  if (doble) (cuenta.monedasExtra || []).forEach(m => { if (m !== principal) extra[m] = Number(cuenta?.saldoBaseExtra?.[m]) || 0 })
  // v3.20.0: 💵 una TARJETA en pesos con consumos en dólares lleva esos dólares
  // aparte (como el resumen del banco), sin tener que declararla bimonetaria.
  // Sin moneda escrita, el movimiento es de la moneda de la tarjeta.
  const esTarjeta = cuenta?.tipo === 'tarjeta_credito'
  let suma = 0, cant = 0
  for (const comp of (comprobantes || [])) {
    if (!cuentaParaElSaldo(comp, id, corte)) continue
    const imp = impactoEnCuenta(comp, id)
    const bolsillo = doble ? bolsilloDe(cuenta, monedaEnCuenta(comp, id))
      : esTarjeta ? (comp?.moneda || principal) : principal
    if (bolsillo === principal) suma += imp
    else extra[bolsillo] = (extra[bolsillo] || 0) + imp
    cant++
  }
  // Redondeo a centavos: sumar cientos de floats deja colas de 0,000000001 que
  // después se ven como un saldo que no cierra por un centavo.
  const r2 = (n) => Math.round(n * 100) / 100
  Object.keys(extra).forEach(m => { extra[m] = r2(extra[m]) })
  return { saldoActual: r2(base + suma), cantMovimientos: cant, ...(doble || Object.keys(extra).length ? { saldosExtra: extra } : {}) }
}

/** Las cuentas con su `saldoActual` calculado. Mismo orden que entraron. */
export function saldosDeCuentas(cuentas = [], comprobantes = []) {
  return (cuentas || []).map(c => {
    const { saldoActual, cantMovimientos, saldosExtra } = saldoDeCuenta(c, comprobantes)
    return { ...c, saldoActual, _cantMovimientos: cantMovimientos, ...(saldosExtra ? { saldosExtra } : {}) }
  })
}

/**
 * v2.486.0: ¿DE ESTA CUENTA PUEDE SALIR PLATA HOY?
 *
 * Sirve para sacar del selector las cuentas en cero cuando se está cargando un
 * gasto: una lista de doce cuentas donde la mitad están en $0 hace buscar
 * entre opciones que no se pueden elegir.
 *
 * Dos cosas que NO son "cuenta sin plata", y por eso están acá y no en un
 * `saldo > 0` suelto en la pantalla:
 *
 * 1. UNA TARJETA DE CRÉDITO en cero no está vacía. Su saldo es deuda, no
 *    plata —por eso el hogar ya las excluye de `cuentasConPlata` (v2.42.1)— y
 *    lo que la limita es el límite, que la app no conoce. Una tarjeta siempre
 *    puede pagar.
 * 2. EL SALDO ES EL DE HOY. Un gasto del mes pasado puede salir perfectamente
 *    de una cuenta que hoy está en cero. Por eso esto se usa como filtro CON
 *    escape ("ver todas las cuentas") y nunca para prohibir: la app no puede
 *    saber cuánta plata había en esa cuenta el 12 de agosto.
 */
export function puedePagar(cuenta, moneda = null) {
  if (!cuenta) return false
  if (cuenta.tipo === 'tarjeta_credito') return true
  // v2.744.0: UNA CUENTA CON PESOS Y DÓLARES tiene dos saldos. Mirando solo
  // `saldoActual` (el de la moneda principal), COCOS con $0 y US$ 500 quedaba
  // escondida justo al pagar en dólares. Con `moneda` se mira ESE saldo; sin
  // moneda, alcanza con que tenga plata en alguna.
  const principal = cuenta.moneda || 'ARS'
  const saldoEn = (m) => m === principal
    ? (Number(cuenta.saldoActual) || 0)
    : (Number(cuenta.saldosExtra?.[m]) || 0)
  if (moneda) return saldoEn(moneda) > 0
  return saldoEn(principal) > 0 || Object.values(cuenta.saldosExtra || {}).some(v => (Number(v) || 0) > 0)
}
