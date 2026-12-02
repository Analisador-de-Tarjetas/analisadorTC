import { describe, it, expect } from 'vitest'
import { proyeccion } from '../proyeccionTarjetas'
import { datosDeMes } from '../tarjetas'

// Hoy: 2/12/2026. Visa cierra el 20: lo comprado entre el 21/10 y el 20/11 cae en dic, etc.
const HOY = new Date(2026, 11, 2)
const visa = { id: 'v', tipo: 'tarjeta_credito', diaCierre: 20, diaVencimiento: 5, moneda: 'ARS' }
const C = (id, fecha, monto, receptor, extra = {}) => ({ id, tipo: 'pago_tarjeta', cuenta_origen_id: 'v', fecha, monto, cuotas: 1, receptor, ...extra })
// Tres resúmenes (oct, nov, dic) con: 1 pago 100.000, gimnasio 10.000, sellos 2.000 y una compra
// de 60.000 en 3 cuotas por mes.
const movs = []
for (const [m, mes] of [['09', 'oct'], ['10', 'nov'], ['11', 'dic']]) {
  movs.push(C('super' + mes, `2026-${m}-05`, 100000, 'SUPER ' + mes.toUpperCase()))
  movs.push(C('gym' + mes, `2026-${m}-03`, 10000, 'GIMNASIO BARRIO'))
  movs.push(C('sellos' + mes, `2026-${m}-10`, 2000, 'IMPUESTO DE SELLOS', { es_cargo_financiero: true }))
  movs.push(C('tele' + mes, `2026-${m}-12`, 60000, 'ELECTRO ' + mes.toUpperCase(), { cuotas: 3 }))
}
// ya cargado del ciclo abierto (cae en ene): 30.000 en 1 pago
movs.push(C('yaene', '2026-11-25', 30000, 'KIOSCO'))

describe('proyección: comprometido + estimado', () => {
  const p = proyeccion([visa], movs, {}, { hoy: HOY, historia: 3, horizonte: 6 })
  const mes = (k) => p.meses.find(x => x.mes === k)

  it('la base: promedios de los últimos 3 resúmenes', () => {
    expect(p.historia).toEqual({ pedida: 3, conDatos: 3 })
    expect(p.base).toMatchObject({ unPago: 100000, suscripciones: 10000, cargos: 2000, financiadoPorMes: 60000, cuotasProm: 3 })
  })
  it('el resumen de ahora: todo comprometido, igual que la card', () => {
    expect(mes('2026-12').comprometido).toBe(datosDeMes(visa, movs, '2026-12').totalEsteMes)
    expect(mes('2026-12').estimado).toBe(0)
  })
  it('el próximo: lo estimado descuenta lo ya cargado del ciclo abierto', () => {
    const e = mes('2027-01')
    expect(e.comprometido).toBe(datosDeMes(visa, movs, '2027-01').totalEsteMes)   // 30.000 + cuotas 2 y 3
    expect(e.desglose).toEqual({ unPago: 70000, suscripciones: 10000, cuotasNuevas: 20000, cargos: 2000 })
  })
  it('más adelante: cuotas nuevas que se acumulan (hasta 3 a la vez)', () => {
    expect(mes('2027-02').desglose.cuotasNuevas).toBe(40000)
    expect(mes('2027-03').desglose.cuotasNuevas).toBe(60000)
    expect(mes('2027-05').desglose.cuotasNuevas).toBe(60000)
    expect(mes('2027-03').estimado).toBe(100000 + 10000 + 60000 + 2000)
  })
  it('con inflación, lo estimado sube; lo comprometido no', () => {
    const conIpc = proyeccion([visa], movs, { '2026-09': 2, '2026-10': 2, '2026-11': 2 }, { hoy: HOY })
    const a = conIpc.meses.find(x => x.mes === '2027-03'), b = mes('2027-03')
    expect(a.comprometido).toBe(b.comprometido)
    expect(a.desglose.unPago).toBeCloseTo(100000 * 1.02 ** 3, 0)
  })
  it('sin historia, no estima nada', () => {
    const v = proyeccion([visa], [], {}, { hoy: HOY })
    expect(v.historia.conDatos).toBe(0)
    expect(v.meses.every(x => x.estimado === 0)).toBe(true)
  })
})
