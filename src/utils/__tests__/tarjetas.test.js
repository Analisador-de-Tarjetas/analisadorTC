// v2.439.0: CUOTAS Y RESÚMENES.
//
// Acá el error no se ve: una cuota que cae un mes corrido no da un número
// "raro", da un número creíble en el resumen equivocado. Por eso se prueba.
import { describe, it, expect } from 'vitest'
import {
  cuotasDelGasto, fechasResumen, sumarMeses, resumenDeLaCompra,
  desgloseResumen, esCargoFinanciero, creditosDelResumen, colorDePlan,
} from '../tarjetas'

const gasto = (extra = {}) => ({ id: 'g1', monto: 120000, fecha: '2026-07-15', cuotas: 1, ...extra })

describe('cuotasDelGasto', () => {
  it('un pago cae en el resumen del mes siguiente a la compra', () => {
    // Compra de julio → primera cuota en el resumen de agosto
    const q = cuotasDelGasto(gasto(), null)
    expect(q).toHaveLength(1)
    expect(q[0].mesVence).toBe('2026-08')
    expect(q[0].montoCuota).toBe(120000)
  })

  it('reparte en N cuotas consecutivas, sin perder ni inventar plata', () => {
    const q = cuotasDelGasto(gasto({ cuotas: 6 }), null)
    expect(q.map(x => x.mesVence)).toEqual(
      ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'])
    expect(q.reduce((s, x) => s + x.montoCuota, 0)).toBeCloseTo(120000, 6)
  })

  it('una compra DESPUÉS del cierre se va al resumen siguiente', () => {
    // Cierre el día 20: una compra del 25 de julio ya no entra en ese resumen
    const antes   = cuotasDelGasto(gasto({ fecha: '2026-07-15' }), 20)
    const despues = cuotasDelGasto(gasto({ fecha: '2026-07-25' }), 20)
    expect(antes[0].mesVence).toBe('2026-08')
    expect(despues[0].mesVence).toBe('2026-09')
  })

  it('el corrimiento manual mueve la compra un resumen adelante', () => {
    const q = cuotasDelGasto(gasto({ pasa_al_siguiente: true }), null)
    expect(q[0].mesVence).toBe('2026-09')
  })

  it('las cuotas ya pagas no vuelven a aparecer', () => {
    const q = cuotasDelGasto(gasto({ cuotas: 6, cuotas_pagas: 2 }), null)
    expect(q).toHaveLength(4)
    expect(q[0].k).toBe(3)          // arranca en la 3 de 6
    expect(q[0].mesVence).toBe('2026-10')
  })

  it('cruza el año sin romperse', () => {
    const q = cuotasDelGasto(gasto({ fecha: '2026-11-05', cuotas: 3 }), null)
    expect(q.map(x => x.mesVence)).toEqual(['2026-12', '2027-01', '2027-02'])
  })

  it('sin fecha no devuelve cuotas fantasma', () => {
    expect(cuotasDelGasto(gasto({ fecha: '' }), null)).toEqual([])
  })

  it('cuotas 0 o negativas cuentan como un pago', () => {
    expect(cuotasDelGasto(gasto({ cuotas: 0 }), null)).toHaveLength(1)
    expect(cuotasDelGasto(gasto({ cuotas: -3 }), null)).toHaveLength(1)
  })
})

describe('sumarMeses', () => {
  it('cruza diciembre', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01')
    expect(sumarMeses('2026-01', -1)).toBe('2025-12')
    expect(sumarMeses('2026-06', 12)).toBe('2027-06')
  })
})

describe('fechasResumen', () => {
  it('el resumen de agosto cierra en julio y vence en agosto', () => {
    const f = fechasResumen('2026-08', 20, 10)
    expect(f.cierre.getMonth()).toBe(6)   // julio (0-indexado)
    expect(f.cierre.getDate()).toBe(20)
    expect(f.vence.getMonth()).toBe(7)    // agosto
    expect(f.vence.getDate()).toBe(10)
  })

  it('el período va del día siguiente al cierre anterior hasta este cierre', () => {
    const f = fechasResumen('2026-08', 20, 10)
    expect(f.desde.getMonth()).toBe(5)    // 21 de junio
    expect(f.desde.getDate()).toBe(21)
    expect(f.hasta.getDate()).toBe(20)
  })

  it('una fecha corregida a mano le gana al día del mes', () => {
    const f = fechasResumen('2026-08', 20, 10, { cierre: '2026-07-22' })
    expect(f.cierre.getDate()).toBe(22)
    expect(f.esOverride).toBe(true)
  })

  it('sin día de cierre ni override no inventa fechas', () => {
    expect(fechasResumen('2026-08', null, null)).toBe(null)
  })
})

describe('desgloseResumen', () => {
  it('separa por plan de cuotas y el total cierra', () => {
    const cuotas = [
      { comp: { id: 'a' }, k: 1, n: 1,  montoCuota: 1000 },
      { comp: { id: 'b' }, k: 2, n: 6,  montoCuota: 500  },
      { comp: { id: 'c' }, k: 1, n: 12, montoCuota: 250  },
    ]
    const d = desgloseResumen(cuotas)
    expect(d.total).toBeCloseTo(1750, 6)
  })

  it('con el resumen vacío da cero y no explota', () => {
    expect(desgloseResumen([]).total).toBe(0)
    expect(desgloseResumen().total).toBe(0)
  })
})

describe('creditosDelResumen', () => {
  it('un reintegro acredita la tarjeta en SU resumen', () => {
    const comps = [
      { id: 'r1', credito_resumen: true, cuenta_destino_id: 't1', resumen_mes: '2026-08', monto: 3500 },
      { id: 'r2', credito_resumen: true, cuenta_destino_id: 't1', resumen_mes: '2026-09', monto: 900  },
      { id: 'x',  cuenta_destino_id: 't1', resumen_mes: '2026-08', monto: 9999 },
    ]
    expect(creditosDelResumen(comps, 't1', '2026-08').total).toBe(3500)
  })
})

describe('colorDePlan', () => {
  it('cada plan tiene su color y no se repiten los principales', () => {
    const c = [1, 3, 6, 9, 12, 18].map(colorDePlan)
    expect(new Set(c).size).toBe(6)
  })
})
