// v2.671.0: por dónde salió la plata — la misma cuenta en Movimientos y en cada cuenta.
import { describe, it, expect } from 'vitest'
import { medioDeEgreso, egresosPorMedio, tilesPorMedio } from '../porMedio'

describe('medioDeEgreso', () => {
  it('los medios directos', () => {
    for (const t of ['transferencia_enviada', 'pago_qr', 'pago_debito', 'pago_efectivo'])
      expect(medioDeEgreso({ tipo: t })).toBe(t)
  })
  // ⚠️ El pago del resumen es interno y SÍ cuenta: es plata que sale de tus cuentas.
  it('el pago del resumen cuenta aunque sea interno', () => {
    expect(medioDeEgreso({ tipo: 'transferencia_enviada', interna: true, pago_resumen_tarjeta: true })).toBe('pago_resumen')
  })
  it('una interna a otra cuenta tuya no cuenta', () => {
    expect(medioDeEgreso({ tipo: 'transferencia_enviada', interna: true })).toBeNull()
  })
  it('los personalizados cuentan como Otros, salvo rendimientos, ingresos y correcciones', () => {
    expect(medioDeEgreso({ tipo: 'otro' })).toBe('otro')
    expect(medioDeEgreso({ tipo: 'otro', rendimiento: true })).toBeNull()
    expect(medioDeEgreso({ tipo: 'otro', es_ingreso: true })).toBeNull()
    expect(medioDeEgreso({ tipo: 'otro', ajuste_saldo: true })).toBeNull()
  })
  it('lo que entra no es un egreso', () => {
    expect(medioDeEgreso({ tipo: 'transferencia_recibida' })).toBeNull()
    expect(medioDeEgreso({ tipo: 'pago_tarjeta' })).toBeNull()
  })
})

describe('tilesPorMedio', () => {
  it('suma por medio y ordena de mayor a menor, sin "Otros"', () => {
    const t = tilesPorMedio(egresosPorMedio([
      { tipo: 'pago_qr', monto: 100 }, { tipo: 'pago_qr', monto: 50 },
      { tipo: 'pago_debito', monto: 400 }, { tipo: 'otro', monto: 999 },
    ]))
    expect(t.map(x => [x.tipo, x.monto])).toEqual([['pago_debito', 400], ['pago_qr', 150]])
  })
})
