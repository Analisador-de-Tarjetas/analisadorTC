// El costo de pagar tarde lo calcula `costoTarjeta.js` (calcularCostoAtraso,
// con sus pruebas en costoTarjeta.test.js). Acá queda lo que este archivo
// todavía le presta: la cuenta de días.
import { describe, it, expect } from 'vitest'
import { diasEntre } from '../atrasoTarjeta'

describe('atrasoTarjeta', () => {
  it('diasEntre cruza meses en hora local', () => {
    expect(diasEntre('2026-09-28', '2026-10-03')).toBe(5)
    expect(diasEntre('', '2026-10-03')).toBeNull()
  })
})
