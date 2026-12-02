import { describe, it, expect } from 'vitest'
import { cuotasContraInflacion, inflacionProyectada, factorEntre } from '../cuotasInflacion'

const HOY = new Date(2026, 11, 2)   // diciembre 2026
const visa = { id: 'v', tipo: 'tarjeta_credito', diaCierre: 20, diaVencimiento: 5, moneda: 'ARS' }
// IPC inventado: 3% en sep, 2% en oct, 1% en nov (promedio de los últimos 3 = 2%)
const IPC = { '2026-09': 3, '2026-10': 2, '2026-11': 1 }

describe('inflación proyectada', () => {
  it('promedio de los últimos 3 meses publicados', () => {
    expect(inflacionProyectada(IPC, '2026-12')).toEqual({ mensual: 2, meses: ['2026-09', '2026-10', '2026-11'] })
    expect(inflacionProyectada({}, '2026-12')).toEqual({ mensual: null, meses: [] })
  })
  it('factor compuesto, con proyección donde no hay dato', () => {
    expect(factorEntre(IPC, '2026-10', '2026-11')).toBeCloseTo(1.01, 10)
    expect(factorEntre(IPC, '2026-10', '2027-01', 2)).toBeCloseTo(1.01 * 1.02 * 1.02, 10)
  })
})

describe('cuotas contra la inflación', () => {
  // 60.000 en 3 cuotas de 20.000, compradas en noviembre (vencen dic, ene, feb)
  const compra = { id: 'c', tipo: 'pago_tarjeta', cuenta_origen_id: 'v', fecha: '2026-11-10', monto: 60000, cuotas: 3, receptor: 'Heladera' }
  const unPago = { id: 'u', tipo: 'pago_tarjeta', cuenta_origen_id: 'v', fecha: '2026-11-12', monto: 9999, cuotas: 1 }
  const r = cuotasContraInflacion([visa], [compra, unPago], IPC, { hoy: HOY })

  it('cada plan, en pesos del mes en que compraste', () => {
    // dic: 20.000/1,02 · ene: 20.000/1,02² · feb: 20.000/1,02³ (sin IPC publicado: proyección 2%)
    const real = 20000 / 1.02 + 20000 / 1.02 ** 2 + 20000 / 1.02 ** 3
    expect(r.planes).toHaveLength(1)                       // la compra en 1 pago no cuenta
    expect(r.planes[0]).toMatchObject({ nombre: 'Heladera', cuotas: 3, quedan: 3, monto: 60000 })
    expect(r.planes[0].real).toBeCloseTo(real, 1)
    expect(r.planes[0].ahorroPct).toBe(Math.round((60000 - real) / 60000 * 1000) / 10)
  })
  it('lo que falta pagar, en pesos de hoy', () => {
    const real = 20000 + 20000 / 1.02 + 20000 / 1.02 ** 2    // la de dic ya es "hoy"
    expect(r.pendientes.nominal).toBe(60000)
    expect(r.pendientes.real).toBeCloseTo(real, 1)
    expect(r.mensualProyectada).toBe(2)
  })
  it('sin índice cargado, lo dice (y no inventa ahorro)', () => {
    const s = cuotasContraInflacion([visa], [compra], {}, { hoy: HOY })
    expect(s.sinIndices).toBe(true)
    expect(s.pendientes.ahorro).toBe(0)
  })
})
