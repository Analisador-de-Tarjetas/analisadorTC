// v3.20.0: 💵 los dólares de una tarjeta en pesos (ChatGPT US$ 6 en la Naranja).
import { describe, it, expect } from 'vitest'
import { dolaresDeLaTarjeta, pagoEnDolares, conversionAPesos, cuentasConDolares, fechaEnElResumen } from '../tarjetaDolares'
import { datosDeMes, deudaPorCuotas, cuotasDelGasto } from '../tarjetas'
import { esGastoReal, montoGastoReal } from '../gastoReal'
import { saldoDeCuenta } from '../saldos'

const NARANJA = { id: 'nar', nombre: 'NARANJA COMUN', tipo: 'tarjeta_credito', moneda: 'ARS', diaCierre: 20, diaVencimiento: 5 }
const USD_BRU = { id: 'bruUsd', nombre: 'Brubank dólares', tipo: 'banco', moneda: 'USD', saldoBase: 100, fechaCorte: '2020-01-01T00:00:00.000Z' }
const PESOS = { id: 'bru', nombre: 'Brubank', tipo: 'banco', moneda: 'ARS' }
const chatgpt = { id: 'gpt', tipo: 'pago_tarjeta', cuotas: 1, moneda: 'USD', monto: 6, fecha: '2026-11-22', cuenta_origen_id: 'nar', receptor: 'CHAT GPT', categoria: 'software' }
const pesos = { id: 'sup', tipo: 'pago_tarjeta', cuotas: 1, monto: 50000, fecha: '2026-11-22', cuenta_origen_id: 'nar', receptor: 'SUPER' }

describe('💵 la compra en dólares no se mezcla con el resumen en pesos', () => {
  it('el resumen en pesos es el mismo con o sin la compra en dólares', () => {
    // compras del 22/11 con cierre el 20: resumen de enero
    const sin = datosDeMes(NARANJA, [pesos], '2027-01')
    const con = datosDeMes(NARANJA, [pesos, chatgpt], '2027-01')
    expect(con.totalEsteMes).toBe(sin.totalEsteMes)
    expect(con.totalEsteMes).toBe(50000)
    expect(deudaPorCuotas(NARANJA, [pesos, chatgpt], '2026-11').total).toBe(deudaPorCuotas(NARANJA, [pesos], '2026-11').total)
  })
  it('pero en dólares es una cuota del resumen de enero (compra del 22, cierre el 20)', () => {
    expect(cuotasDelGasto(chatgpt, NARANJA)).toEqual([])
    expect(cuotasDelGasto(chatgpt, NARANJA, { moneda: 'USD' })[0].mesVence).toBe('2027-01')
  })
  it('es un gasto (en dólares): la compra ES el gasto', () => {
    expect(esGastoReal(chatgpt)).toBe(true)
    expect(montoGastoReal(chatgpt)).toBe(6)
  })
})

describe('💵 los dólares de la tarjeta, resumen por resumen', () => {
  it('sin pagar: pendiente; antes del cierre se puede pagar en dólares', () => {
    const d = dolaresDeLaTarjeta(NARANJA, [pesos, chatgpt], '2026-12-10')
    expect(d.hay).toBe(true)
    expect(d.resumenes).toHaveLength(1)
    expect(d.resumenes[0]).toMatchObject({ mes: '2027-01', total: 6, pendiente: 6, cierre: '2026-12-20', vence: '2027-01-05', estado: 'antesDelCierre' })
  })
  it('después del cierre, "a pagar" hasta el vencimiento; después, vencido', () => {
    expect(dolaresDeLaTarjeta(NARANJA, [chatgpt], '2026-12-28').resumenes[0].estado).toBe('aPagar')
    expect(dolaresDeLaTarjeta(NARANJA, [chatgpt], '2027-01-06').resumenes[0].estado).toBe('vencido')
  })
  it('💵 pagado en dólares: saldado, no es gasto, baja los dólares de la cuenta y NO toca el resumen en pesos', () => {
    const pago = { id: 'p', ...pagoEnDolares({ tarjeta: NARANJA, cuenta: USD_BRU, monto: 6, fecha: '2026-12-10', mes: '2027-01' }) }
    const d = dolaresDeLaTarjeta(NARANJA, [chatgpt, pago], '2026-12-11')
    expect(d.resumenes[0]).toMatchObject({ pagado: 6, pendiente: 0, estado: 'saldado' })
    expect(esGastoReal(pago)).toBe(false)
    expect(pago).not.toHaveProperty('pago_resumen_tarjeta')
    expect(saldoDeCuenta(USD_BRU, [pago]).saldoActual).toBe(94)
    expect(datosDeMes(NARANJA, [pesos, chatgpt, pago], '2027-01').pagadoEsteMes).toBe(0)
  })
  it('la tarjeta lleva los dólares aparte de su saldo en pesos', () => {
    const s = saldoDeCuenta({ ...NARANJA, saldoBase: 0, fechaCorte: '2020-01-01T00:00:00.000Z' }, [pesos, chatgpt])
    expect(s.saldoActual).toBe(-50000)
    expect(s.saldosExtra).toEqual({ USD: -6 })
  })
})

describe('🔁 el resumen trajo los dólares convertidos a pesos', () => {
  const conv = conversionAPesos({ tarjeta: NARANJA, mes: '2027-01', dolares: 6, pesos: 9720, impuestos: ['iva_rg4240', 'perc_rg5617'], id: 'cv1' })
  const docs = conv.docs.map((d, i) => ({ id: `cv${i}`, ...d }))
  it('arma el crédito en dólares, el cargo en pesos (al cambio que salió) y los impuestos', () => {
    expect(conv.cambio).toBe(1620)
    expect(docs.map(d => [d.moneda, d.monto])).toEqual([['USD', 6], ['ARS', 9720], ['ARS', 2041.2], ['ARS', 2916]])
    expect(conv.totalPesos).toBe(14677.2)
    expect(docs.every(d => d.conversion_id === 'cv1')).toBe(true)
  })
  it('los dólares quedan saldados por la conversión', () => {
    expect(dolaresDeLaTarjeta(NARANJA, [chatgpt, ...docs], '2026-12-28').resumenes[0]).toMatchObject({ convertido: 6, pendiente: 0, estado: 'saldado' })
  })
  it('en el resumen en pesos de enero entran los pesos y los impuestos', () => {
    expect(fechaEnElResumen(NARANJA, '2027-01')).toBe('2026-12-20')
    // los $50.000 del súper + los dólares convertidos con sus impuestos
    expect(datosDeMes(NARANJA, [pesos, chatgpt, ...docs], '2027-01').totalEsteMes).toBe(64677.2)
  })
  it('⚠️ sin contar el gasto dos veces: la conversión no es gasto; los impuestos sí', () => {
    expect(esGastoReal(docs[0])).toBe(false)
    expect(esGastoReal(docs[1])).toBe(false)
    expect(docs.slice(2).map(montoGastoReal)).toEqual([2041.2, 2916])
  })
  it('con los importes que dice el resumen (si no coinciden con el %)', () => {
    const c = conversionAPesos({ tarjeta: NARANJA, mes: '2027-01', dolares: 6, pesos: 9800, impuestos: [{ id: 'iva_rg4240', monto: 2050 }] })
    expect(c.docs.slice(2).map(d => d.monto)).toEqual([2050])
  })
})

describe('💵 desde dónde se pagan dólares', () => {
  it('cuentas en USD o con bolsillo en USD (nunca una tarjeta)', () => {
    const bimo = { id: 'cocos', tipo: 'banco', moneda: 'ARS', monedasExtra: ['USD'] }
    expect(cuentasConDolares([USD_BRU, PESOS, bimo, NARANJA]).map(c => c.id)).toEqual(['bruUsd', 'cocos'])
  })
})

// v3.22.0: Google One (US$ 2,49) pagado en pesos desde Brubank
import { calcularImpuestos, costoEnPesosDeDolares, movimientosDeImpuestos } from '../servicios/impuestosAlPago'
describe('🧾 los impuestos con el importe que debitó el banco', () => {
  const ids = ['iva_rg4240', 'perc_rg5617']
  const banco = { iva_rg4240: 839.25, perc_rg5617: 1198.93 }
  it('el importe del banco manda sobre el % y se ve la base que usó', () => {
    const c = calcularImpuestos(4183.20, ids, banco)
    expect(c.lineas.map(l => l.monto)).toEqual([839.25, 1198.93])
    expect(c.total).toBe(6221.38)
    expect(c.lineas.map(l => Math.round(l.baseDelBanco))).toEqual([3996, 3996])
    // sin el importe del banco: el % sobre lo cobrado
    expect(calcularImpuestos(4183.20, ids).total).toBe(6316.63)
  })
  it('los movimientos guardan lo del banco', () => {
    const m = movimientosDeImpuestos({ tipo: 'pago_debito', monto: 4183.20, fecha: '2026-11-28', cuenta_origen_id: 'bru' }, 'p', { id: 'g', nombre: 'Google One' }, ids, banco)
    expect(m.map(x => x.monto)).toEqual([839.25, 1198.93])
    expect(m[0].concepto).toMatch(/lo que debitó el banco/)
  })
  it('cuánto salió cada dólar', () => {
    expect(costoEnPesosDeDolares(2.49, 4183.20, 2038.18)).toEqual({ dolares: 2.49, servicio: 4183.2, impuestos: 2038.18,
      total: 6221.38, cambioCobrado: 1680, cambioReal: 2498.55, recargoPct: 48.7 })
  })
})
