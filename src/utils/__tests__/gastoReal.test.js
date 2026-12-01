// v2.464.0: LO QUE ENTRÓ TAMBIÉN ES UN NÚMERO.
//
// El caso real: la categoría "Ventas" tenía un movimiento de $200.000 (venta
// de una memoria RAM) y en la lista figuraba $0,00. No estaba mal el cálculo:
// la columna sumaba GASTO, y en una categoría de ingreso el gasto es cero. El
// número contestaba una pregunta que no era la de esa categoría.
//
// Lo que se prueba acá es la definición de "plata que entró" y, sobre todo,
// que no se confunda con las que NO son plata nueva: los rendimientos, las
// recargas y los ajustes de saldo.
import { describe, it, expect } from 'vitest'
import {
  esIngresoReal, ingresoRealPorCategoria, gastoRealPorCategoria, desglosarGasto,
} from '../gastoReal'

const VENTA = {
  id: 'v1', tipo: 'transferencia_recibida', monto: 200000, categoria: 'ventas',
  fecha: '2026-09-01', concepto: 'Venta memoria RAM',
}
const COMPRA = { id: 'c1', tipo: 'pago_debito', monto: 50000, categoria: 'supermercado' }

describe('esIngresoReal', () => {
  it('una transferencia recibida es plata que entró', () => {
    expect(esIngresoReal(VENTA)).toBe(true)
  })

  it('un gasto no lo es', () => {
    expect(esIngresoReal(COMPRA)).toBe(false)
  })

  it('un rendimiento NO cuenta: lo generó tu plata, no entró nada nuevo', () => {
    expect(esIngresoReal({ ...VENTA, rendimiento: true })).toBe(false)
  })

  it('una interna, una recarga y un ajuste tampoco', () => {
    expect(esIngresoReal({ ...VENTA, interna: true })).toBe(false)
    expect(esIngresoReal({ ...VENTA, ajuste_saldo: true })).toBe(false)
  })

  it('con monto cero no hay nada que contar', () => {
    expect(esIngresoReal({ ...VENTA, monto: 0 })).toBe(false)
    expect(esIngresoReal(null)).toBe(false)
  })
})

describe('ingresoRealPorCategoria', () => {
  it('el caso de "Ventas": un movimiento, $200.000 — no cero', () => {
    const porCat = ingresoRealPorCategoria([VENTA, COMPRA])
    expect(porCat.ventas).toEqual({ total: 200000, cantidad: 1 })
  })

  it('no mezcla lo que entró con lo que se gastó', () => {
    const entro = ingresoRealPorCategoria([VENTA, COMPRA])
    const gasto = gastoRealPorCategoria([VENTA, COMPRA])
    expect(entro.supermercado).toBeUndefined()
    expect(gasto.ventas).toBeUndefined()
    expect(gasto.supermercado.total).toBe(50000)
  })

  it('suma varios movimientos de la misma categoría', () => {
    const porCat = ingresoRealPorCategoria([VENTA, { ...VENTA, id: 'v2', monto: 50000.5 }])
    expect(porCat.ventas).toEqual({ total: 250000.5, cantidad: 2 })
  })

  it('lo que no tiene categoría cae en "otro", como en el resto de la app', () => {
    const porCat = ingresoRealPorCategoria([{ ...VENTA, categoria: undefined }])
    expect(porCat.otro.total).toBe(200000)
  })
})

describe('el desglose y el por-categoría dicen lo mismo', () => {
  // Los dos usan `esIngresoReal`: si alguien cambia uno solo, esto lo caza.
  it('la plata que entró coincide con la que suma el desglose', () => {
    const movs = [VENTA, COMPRA, { ...VENTA, id: 'v3', rendimiento: true, monto: 1234 }]
    const des = desglosarGasto(movs)
    const porCat = ingresoRealPorCategoria(movs)
    const suma = Object.values(porCat).reduce((s, x) => s + x.total, 0)
    expect(suma).toBe(des.ingresos)
    expect(des.ingresos).toBe(200000)          // el rendimiento no está adentro
    expect(des.internos).toBe(1234)            // está acá
  })
})
