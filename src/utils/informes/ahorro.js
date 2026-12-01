// src/utils/informes/ahorro.js
//
// v2.517.0: ¿CUÁNTO ESTÁS AHORRANDO DE VERDAD?
//
// "Ahorro" en esta app no es una colección aparte: son las cuentas marcadas
// como ahorro, las de tipo ahorro y las que están en otra moneda —los dólares
// abajo del colchón son ahorro aunque nadie los haya declarado como tal—. Esa
// definición ya la tiene `esCuentaAhorro`, y acá se usa esa y no otra.
//
// Lo que sí se agrega es la diferencia entre TENER ahorro y ESTAR ahorrando:
//
//   el stock   cuánto hay hoy en esas cuentas
//   el flujo   cuánto entró y cuánto salió de ellas EN EL PERÍODO
//
// Un hogar con $3.000.000 ahorrados que este mes sacó $400.000 no está
// ahorrando: está gastando lo ahorrado, y el stock solo no lo muestra.
import { esTarjeta } from './plata'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])

/**
 * ¿Esta cuenta es de ahorro?
 *
 * Es la misma regla de `cuentasService.esCuentaAhorro`, escrita acá para no
 * arrastrar Firebase a la capa de cálculo (este archivo lo importan los tests
 * del proyecto `calculo`, que corre en node). Si allá cambia, acá también:
 * está la prueba que compara las dos.
 */
export function esAhorro(cuenta) {
  if (!cuenta || esTarjeta(cuenta)) return false
  return !!cuenta.esAhorro || cuenta.tipo === 'ahorro'
      || (!!cuenta.moneda && cuenta.moneda !== 'ARS')
}

/**
 * El ahorro del hogar: lo que hay y lo que se movió en el período.
 *
 * @param o.cuentasConSaldo  las cuentas con `saldoActual` ya calculado
 * @param o.movimientos      los del período, ya filtrados
 * @param o.ingresos         los ingresos del período (para el porcentaje)
 * @param o.excedente        ingresos − gastos, de `plata.js`
 */
export function ahorroDelInforme({
  cuentasConSaldo = [], movimientos = [], ingresos = 0, excedente = 0, moneda = 'ARS',
} = {}) {
  const deAhorro = lista(cuentasConSaldo).filter(esAhorro)
  const ids = new Set(deAhorro.map(c => c.id))
  // El stock se parte por moneda: los dólares no se suman a los pesos sin
  // cotización, y el informe no inventa una.
  const porMoneda = {}
  deAhorro.forEach(c => {
    const mo = c.moneda || 'ARS'
    porMoneda[mo] = r2((porMoneda[mo] || 0) + num(c.saldoActual))
  })

  let aportes = 0, retiros = 0, rendimientos = 0
  lista(movimientos).forEach(m => {
    if (m?.rendimiento && ids.has(m.cuenta_destino_id)) {
      rendimientos = r2(rendimientos + num(m.monto))
      return
    }
    // Entró a una cuenta de ahorro y no salió de otra de ahorro: es un aporte.
    const entra = ids.has(m.cuenta_destino_id)
    const sale = ids.has(m.cuenta_origen_id)
    if (entra && sale) return                     // moverlo entre dos ahorros no es ahorrar
    if (entra) aportes = r2(aportes + num(m.monto))
    else if (sale) retiros = r2(retiros + num(m.monto))
  })

  const neto = r2(aportes - retiros)
  return {
    cuentas: deAhorro.map(c => ({
      id: c.id, nombre: c.nombre, tipo: c.tipo,
      moneda: c.moneda || 'ARS', saldo: num(c.saldoActual),
    })),
    stock: r2(porMoneda[moneda] || 0),
    porMoneda,
    aportes, retiros, neto, rendimientos,
    // Qué parte de lo que entró terminó ahorrada. Sin ingresos no hay
    // porcentaje: dividir por cero y mostrar 0% haría creer que no se ahorró.
    pctDeIngresos: num(ingresos) > 0 ? Math.round((neto / num(ingresos)) * 1000) / 10 : null,
    // Y cuánto se PODRÍA haber ahorrado: lo que sobró del período.
    capacidad: r2(excedente),
    // La brecha entre lo que sobró y lo que efectivamente se guardó. Es el
    // número que contesta "me sobró plata, ¿dónde está?".
    sinGuardar: r2(Math.max(0, num(excedente) - neto)),
    hayCuentas: deAhorro.length > 0,
  }
}
