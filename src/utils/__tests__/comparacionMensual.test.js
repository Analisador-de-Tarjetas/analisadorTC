// v2.732.0: 📈 Mes a mes — el cálculo, fuera de la pantalla y con las reglas del resto de la app.
import { describe, it, expect } from 'vitest'
import {
  indexarPorMes, totalesDelMes, movimientosDeClave, filasComparadas, loQueMasCambio,
  variacion, versusDelMes, mesesHasta,
} from '../comparacionMensual'
import { gastoRealPorCategoria } from '../gastoReal'

const c = (extra) => ({ monto: 1000, fecha: '2026-09-10', ...extra })
const COMPS = [
  c({ id: 'sueldo', tipo: 'transferencia_recibida', emisor: 'MASDE', monto: 1400000 }),
  c({ id: 'sueldoAgo', tipo: 'transferencia_recibida', emisor: 'MASDE', monto: 850000, fecha: '2026-08-10' }),
  c({ id: 'recarga', tipo: 'transferencia_recibida', emisor: 'ASTROPAY', monto: 100000, recarga_id: 'r', recarga_rol: 'ingreso_cuenta' }),
  c({ id: 'usd', tipo: 'transferencia_recibida', emisor: 'UPWORK', monto: 300, moneda: 'USD' }),
  c({ id: 'super', tipo: 'pago_debito', categoria: 'supermercado', monto: 50000 }),
  c({ id: 'tarjeta', tipo: 'pago_tarjeta', categoria: 'supermercado', monto: 30000 }),
  c({ id: 'resumen', tipo: 'transferencia_enviada', interna: true, pago_resumen_tarjeta: true, monto: 200000 }),
]
const idx = indexarPorMes(COMPS)

describe('ingresos', () => {
  it('por fuente, sin recargas, y los dólares aparte', () => {
    const t = totalesDelMes(idx, '2026-09', 'ingreso')
    expect(t.porClave).toEqual({ MASDE: 1400000 })
    expect(t.usd).toBe(300)
  })
})

describe('egresos: LA MISMA cuenta que Categorías', () => {
  it('la compra con tarjeta cuenta al comprar y el pago del resumen no (no se cuenta dos veces)', () => {
    const t = totalesDelMes(idx, '2026-09', 'egreso')
    expect(t.porClave).toEqual({ supermercado: 80000 })
    const cat = gastoRealPorCategoria(COMPS.filter(x => x.fecha.startsWith('2026-09') && x.moneda !== 'USD'))
    expect(t.porClave.supermercado).toBe(cat.supermercado.total)
  })
  it('el detalle de un renglón son exactamente los movimientos que lo suman', () => {
    expect(movimientosDeClave(idx, '2026-09', 'supermercado', 'egreso').map(x => x.id)).toEqual(['super', 'tarjeta'])
  })
})

describe('versus: la cuenta del Sobrante (caja)', () => {
  it('entró contra lo que salió de las cuentas: el pago del resumen sí, la compra con tarjeta no', () => {
    expect(versusDelMes(idx, '2026-09')).toMatchObject({ ingresos: 1400000, egresos: 250000, balance: 1150000 })
  })
})

describe('lo que más cambió', () => {
  it('ordena por plata, marca lo nuevo y lo que no apareció, y nunca +100% sobre cero', () => {
    const filas = filasComparadas({ A: 1000, B: 50000, C: 0 }, { A: 900, C: 140000 })
    const top = loQueMasCambio(filas)
    expect(top.map(f => f.clave)).toEqual(['C', 'B', 'A'])
    // v2.807.0: sin saber el historial, "no estuvo el mes anterior" (no "nuevo")
    expect(filas.find(f => f.clave === 'B')).toMatchObject({ estado: 'noEstuvo', pct: null })
    expect(filas.find(f => f.clave === 'C')).toMatchObject({ estado: 'desaparecio', pct: -100 })
    expect(variacion(500, 0)).toBeNull()
  })
  it('como mucho tres', () => {
    expect(loQueMasCambio(filasComparadas({ a: 1, b: 2, c: 3, d: 4 }, {}))).toHaveLength(3)
  })
})

describe('meses', () => {
  it('los últimos N terminando en el elegido', () => {
    expect(mesesHasta('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  })
})
