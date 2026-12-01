// Analisador: acá no se registran pagos. Cada resumen se da por pagado: lo del resumen en curso
// NO se suma al próximo como "arrastre" (en el Gestor sí, porque ahí se cargan los pagos).
import { describe, it, expect } from 'vitest'
import { impagoQuePasaAlProximo, aPagarDelProximo } from '../saldoTarjeta'
import { unionDeTarjetas } from '../tarjetasJuntas'
import { datosDeMes } from '../tarjetas'

const tarjeta = { id: 't1', tipo: 'tarjeta_credito', diaCierre: 20, diaVencimiento: 5, moneda: 'ARS' }
// 90.000 en 3 cuotas, comprada antes del cierre de noviembre: vence dic, ene y feb.
const compra = { id: 'c1', tipo: 'pago_tarjeta', cuenta_origen_id: 't1', fecha: '2026-11-10', monto: 90000, cuotas: 3 }

describe('sin pagos, sin arrastre', () => {
  it('lo impago del resumen en curso no pasa al próximo', () => {
    const d = datosDeMes(tarjeta, [compra], '2026-12')
    expect(d.totalEsteMes).toBe(30000)
    expect(d.pagadoEsteMes).toBe(0)                       // nadie registró un pago
    expect(impagoQuePasaAlProximo(d, 0)).toBe(0)
    const prox = aPagarDelProximo(d.totalProxMes, 0, impagoQuePasaAlProximo(d, 0))
    expect(prox.aPagar).toBe(30000)                        // solo la cuota de enero
    expect(prox.arrastre || 0).toBe(0)
  })
  it('📊 Estado (todas las tarjetas juntas) dice lo mismo', () => {
    const u = unionDeTarjetas([tarjeta], [compra], '2026-12')
    expect(u.proximo).toBe(30000)
    expect(u.arrastre).toBe(0)
  })
})
