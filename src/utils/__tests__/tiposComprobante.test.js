// v2.439.0: EL IMPACTO DE UN MOVIMIENTO SOBRE UNA CUENTA.
// De esta función salen TODOS los saldos de la app.
import { describe, it, expect } from 'vitest'
import {
  impactoEnCuenta, tipoDesdeCanal, canalDeComprobante, instrumentoDeComprobante,
  varianteComprobante, tiposCuentaCompatibles, calcularCuota, enEfectivo,
} from '../tiposComprobante'

describe('impactoEnCuenta', () => {
  const cada = (tipo, monto = 100) => ({ tipo, monto, cuenta_origen_id: 'c1', cuenta_destino_id: 'c2' })

  it('los pagos restan de la cuenta de origen', () => {
    for (const t of ['pago_qr', 'pago_debito', 'pago_tarjeta', 'pago_efectivo', 'transferencia_enviada']) {
      expect(impactoEnCuenta(cada(t), 'c1')).toBe(-100)
    }
  })

  it('un pago no acredita nada en el destino', () => {
    // Comprarle algo a alguien no le suma plata a NUESTRA otra cuenta
    for (const t of ['pago_qr', 'pago_debito', 'pago_tarjeta', 'pago_efectivo']) {
      expect(impactoEnCuenta(cada(t), 'c2')).toBe(0)
    }
  })

  it('una transferencia recibida suma en el destino y no toca el origen', () => {
    expect(impactoEnCuenta(cada('transferencia_recibida'), 'c2')).toBe(+100)
    expect(impactoEnCuenta(cada('transferencia_recibida'), 'c1')).toBe(0)
  })

  it('una transferencia interna resta de una y suma a la otra: la plata no se crea', () => {
    const t = cada('transferencia_enviada')
    expect(impactoEnCuenta(t, 'c1') + impactoEnCuenta(t, 'c2')).toBe(0)
  })

  it('una cuenta ajena al movimiento no se entera', () => {
    expect(impactoEnCuenta(cada('pago_debito'), 'otra')).toBe(0)
  })

  it('sin monto, sin comprobante o sin cuenta devuelve 0 en vez de NaN', () => {
    expect(impactoEnCuenta(cada('pago_debito', 0), 'c1')).toBe(0)
    expect(impactoEnCuenta(null, 'c1')).toBe(0)
    expect(impactoEnCuenta(cada('pago_debito'), null)).toBe(0)
    expect(impactoEnCuenta({ tipo: 'pago_debito', monto: 'nada', cuenta_origen_id: 'c1' }, 'c1')).toBe(0)
  })

  it('un cambio de moneda acredita en el destino lo que llegó, no lo que salió', () => {
    const t = { ...cada('transferencia_enviada', 100000), monto_destino: 80 }
    expect(impactoEnCuenta(t, 'c1')).toBe(-100000)
    expect(impactoEnCuenta(t, 'c2')).toBe(80)
  })

  it('un ajuste de saldo suma o resta según de qué lado esté', () => {
    expect(impactoEnCuenta(cada('otro'), 'c2')).toBe(+100)
    expect(impactoEnCuenta(cada('otro'), 'c1')).toBe(-100)
  })
})

describe('canal e instrumento', () => {
  it('un QR pagado con crédito se guarda como pago_tarjeta pero sigue siendo un QR', () => {
    const g = tipoDesdeCanal('qr', 'credito')
    expect(g).toEqual({ tipo: 'pago_tarjeta', via_qr: true })
    expect(canalDeComprobante(g)).toBe('qr')                 // se puede volver
    expect(instrumentoDeComprobante(g)).toBe('credito')
    expect(varianteComprobante(g).label).toBe('QR con crédito')
  })

  it('ida y vuelta por todos los canales sin perder el significado', () => {
    for (const [canal, inst] of [['qr','debito'], ['tarjeta','debito'], ['tarjeta','credito'],
                                 ['transferencia','debito'], ['efectivo','debito']]) {
      expect(canalDeComprobante(tipoDesdeCanal(canal, inst))).toBe(canal)
    }
  })
})

describe('varianteComprobante', () => {
  it('un cobro en efectivo no se muestra como transferencia', () => {
    const c = { tipo: 'transferencia_recibida', monto: 100, cuenta_destino_id: 'ef', plataforma: 'Efectivo' }
    expect(varianteComprobante(c).label).toBe('Cobro en efectivo')
  })

  it('reconoce el efectivo también por el TIPO de la cuenta destino', () => {
    const c = { tipo: 'transferencia_recibida', monto: 100, cuenta_destino_id: 'ef' }
    expect(varianteComprobante(c, [{ id: 'ef', tipo: 'efectivo' }]).label).toBe('Cobro en efectivo')
    expect(enEfectivo(c, [{ id: 'ef', tipo: 'efectivo' }])).toBe(true)
  })

  it('un pago de resumen y un ajuste tienen nombre propio', () => {
    expect(varianteComprobante({ tipo: 'transferencia_enviada', pago_resumen_tarjeta: true }).label).toBe('Pago de resumen')
    expect(varianteComprobante({ tipo: 'otro', ajuste_saldo: true }).label).toBe('Ajuste de saldo')
  })

  it('el tipo escrito a mano manda sobre todo', () => {
    expect(varianteComprobante({ tipo: 'otro', tipo_personalizado: 'Recibo de sueldo' }).label).toBe('Recibo de sueldo')
  })
})

describe('tiposCuentaCompatibles', () => {
  it('un gasto con tarjeta de crédito solo puede salir de una tarjeta', () => {
    expect(tiposCuentaCompatibles('pago_tarjeta')).toEqual(['tarjeta_credito'])
  })
  it('el efectivo sale de una cuenta de efectivo', () => {
    expect(tiposCuentaCompatibles('pago_efectivo')).toEqual(['efectivo'])
  })
  it('"otro" no restringe nada', () => {
    expect(tiposCuentaCompatibles('otro')).toBe(null)
  })
})

describe('calcularCuota', () => {
  it('reparte el total y no inventa cuotas en un pago', () => {
    expect(calcularCuota(120000, 6).montoPorCuota).toBe(20000)
    expect(calcularCuota(120000, 1)).toBe(null)
  })
})
