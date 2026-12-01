
import { describe, it, expect } from 'vitest'
import { limiteDe, estadoLimiteCuotas, lecturaComparable } from '../limiteTarjeta'

// ─── v2.708.0: una lectura mayor que el límite es otra medida, no un disponible ───
describe('lectura del banco que no se puede comparar', () => {
  it('no corrige: el disponible en cuotas vuelve a salir de los movimientos', () => {
    const t = { limite: { total: 3450000, cuotas: 3450000, ajusteCuotas: 29183523.78,
                          leidoCuotas: { fecha: '2026-09-25', disponible: 31273603.78 } } }
    expect(lecturaComparable(3450000, 31273603.78)).toBe(false)
    expect(lecturaComparable(3450000, 2163516.7)).toBe(true)
    expect(limiteDe(t).ajusteCuotas).toBe(0)
    expect(estadoLimiteCuotas(t, 1000000).disponible).toBe(2450000)
    // la lectura sigue guardada, para mostrarla
    expect(limiteDe(t).leidoCuotas.disponible).toBe(31273603.78)
  })
})
