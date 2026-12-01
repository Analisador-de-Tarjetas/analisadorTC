// v2.712.0: compra ≠ financiación ≠ costo ≠ recarga, y el impacto es la suma exacta.
import { describe, it, expect } from 'vitest'
import { naturalezaDelCargo, composicionDelImpacto, esPagoFlex, partesDelResumen, tipoDelRenglon } from '../composicionTarjeta'

const c = (extra) => ({ tipo: 'pago_tarjeta', ...extra })
const COMPRA = c({ receptor: 'SUPER' })
const FLEX_BANCO = c({ receptor: 'OPCION ELEGIDA 07/26' })
const FLEX_APP = c({ receptor: '🍊 Pago FLEX', refinanciacion: true })
const REFI = c({ receptor: 'NARANJA', refinanciacion: true })
const INTERES = c({ receptor: 'INTERESES FINANCIACION', cargo_financiero: true })
const RECARGA = c({ receptor: 'ASTROPAY', recarga_id: 'r', recarga_rol: 'cargo_tarjeta' })

describe('qué es cada cargo', () => {
  it('una compra en cuotas es compra; un FLEX o una refinanciación, no', () => {
    expect(naturalezaDelCargo(COMPRA)).toBe('compra')
    expect(naturalezaDelCargo(FLEX_BANCO)).toBe('flex')
    expect(naturalezaDelCargo(FLEX_APP)).toBe('flex')
    expect(naturalezaDelCargo(REFI)).toBe('refi')
    expect(naturalezaDelCargo(INTERES)).toBe('costo')
    expect(naturalezaDelCargo(RECARGA)).toBe('recarga')
    expect(esPagoFlex(COMPRA)).toBe(false)
  })
})

describe('la composición', () => {
  it('impacto = compras + financiación + costos, sin recargas, al centavo', () => {
    const x = composicionDelImpacto([
      { comp: COMPRA, montoCuota: 100000.33 }, { comp: COMPRA, montoCuota: 50000 },
      { comp: FLEX_BANCO, montoCuota: 80000 }, { comp: REFI, montoCuota: 20000.1 },
      { comp: INTERES, montoCuota: 9999.99 }, { comp: RECARGA, montoCuota: 300000 },
    ])
    expect(x).toMatchObject({ compras: 150000.33, flex: 80000, refi: 20000.1, financiacion: 100000.1,
                              costos: 9999.99, impacto: 260000.42, recargas: 300000 })
    expect(x.cant).toMatchObject({ compras: 2, financiacion: 2, costos: 1, impacto: 5, recargas: 1 })
  })
})

describe('v2.723.0: partesDelResumen — consumos vs ajustes del banco', () => {
  it('parte en 1 pago / cuotas / FLEX / cargos y las partes suman el total', () => {
    const q = (comp, n, montoCuota) => ({ comp, n, montoCuota })
    const p = partesDelResumen([
      q(COMPRA, 1, 1000), q({ ...COMPRA, cuotas: 6 }, 6, 500.5),
      q(INTERES, 1, 200), q(FLEX_APP, 12, 300), q(RECARGA, 1, 50),
    ])
    expect(p).toMatchObject({ costos: 200, flex: 300, recargas: 50, ajustes: 500, total: 2050.5 })
    expect(p.consumos).toBe(1500.5)
    expect(p.unPago).toBe(1000)
    expect(p.enCuotas).toBe(500.5)
    expect(p.total).toBe(r(p.consumos + p.ajustes + p.recargas))
  })
})
const r = (n) => Math.round(n * 100) / 100

describe('v2.725.0: tipoDelRenglon — los filtros no se pisan', () => {
  it('cuotas es SOLO compra en cuotas; FLEX, cargos y recargas van aparte', () => {
    expect(tipoDelRenglon({ comp: COMPRA, n: 1 })).toBe('unpago')
    expect(tipoDelRenglon({ comp: COMPRA, n: 6 })).toBe('cuotas')
    expect(tipoDelRenglon({ comp: FLEX_BANCO, n: 6 })).toBe('flex')
    expect(tipoDelRenglon({ comp: REFI, n: 12 })).toBe('flex')
    expect(tipoDelRenglon({ comp: INTERES, n: 1 })).toBe('cargo')
    expect(tipoDelRenglon({ comp: RECARGA, n: 1 })).toBe('recarga')
  })
})
