// v2.689.0: las claves de los desgloses, y su comparación con otros meses.
import { describe, it, expect } from 'vitest'
import {
  claveMedioEgreso, claveClaseIngreso, claveCategoriaIngreso, claveEmisorIngreso,
  sumarPor, compararPor,
} from '../desglose'

const claseDe = (c) => c.clase_ingreso || 'genuino'

describe('las claves', () => {
  it('con qué pagué: el medio, y los tipos propios por su nombre', () => {
    expect(claveMedioEgreso({ tipo: 'pago_qr', monto: 1 })).toBe('pago_qr')
    expect(claveMedioEgreso({ tipo: 'otro', tipo_personalizado: 'Retención IIBB', monto: 1 })).toBe('otro:Retención IIBB')
    expect(claveMedioEgreso({ tipo: 'pago_qr', monto: 1, moneda: 'USD' })).toBeNull()
  })

  it('⚠️ qué tipo de ingreso: la recarga NO es ingreso', () => {
    expect(claveClaseIngreso({ tipo: 'transferencia_recibida', monto: 1 }, { claseDe })).toBe('genuino')
    expect(claveClaseIngreso({ tipo: 'transferencia_recibida', monto: 1, recarga_id: 'r', recarga_rol: 'ingreso_cuenta', interna: true }, { claseDe })).toBeNull()
    expect(claveClaseIngreso({ tipo: 'pago_qr', monto: 1 }, { claseDe })).toBeNull()
  })

  it('de qué / de quién: con rendimientos, con nombre por defecto', () => {
    const lab = (v) => ({ sueldo: '💼 Sueldo' }[v] || '')
    expect(claveCategoriaIngreso({ tipo: 'transferencia_recibida', monto: 5, categoria: 'sueldo' }, { labelCategoria: lab })).toBe('💼 Sueldo')
    expect(claveCategoriaIngreso({ tipo: 'otro', rendimiento: true, monto: 5 }, { labelCategoria: lab })).toBe('🏷️ Sin categoría')
    expect(claveEmisorIngreso({ tipo: 'transferencia_recibida', monto: 5, emisor: ' Mama ' })).toBe('Mama')
    expect(claveEmisorIngreso({ tipo: 'transferencia_recibida', monto: 5 })).toBe('Sin nombre')
  })

  it('sumarPor deja afuera lo que no tiene clave', () => {
    expect(sumarPor([{ tipo: 'pago_qr', monto: 3 }, { tipo: 'pago_qr', monto: 2 }, { tipo: 'transferencia_recibida', monto: 9 }],
      claveMedioEgreso)).toEqual({ pago_qr: 5 })
  })
})

describe('compararPor', () => {
  const movs = [
    { tipo: 'transferencia_recibida', monto: 100, emisor: 'Mama', fecha: '2026-08-05' },
    { tipo: 'transferencia_recibida', monto: 150, emisor: 'Mama', fecha: '2026-09-05' },
    { tipo: 'transferencia_recibida', monto: 40,  emisor: 'Papa', fecha: '2026-09-06' },
    { tipo: 'transferencia_recibida', monto: 999, emisor: 'Mama', fecha: '2026-08-28' },  // después del día 24
  ]
  it('compara cada clave contra el mes anterior, cortando al mismo día', () => {
    const d = compararPor({ movimientos: movs, clave: (c) => claveEmisorIngreso(c), hasta: '2026-09', cortarAlDia: 24 })
    const mama = d.filas.find(f => f.id === 'Mama')
    expect(d.anterior).toBe('2026-08')
    expect(mama.comparacion.delta).toBe(50)          // 150 contra 100: el 999 del 28 no entra
    const papa = d.filas.find(f => f.id === 'Papa')
    expect(papa.comparacion.hayBase).toBe(false)     // no estaba: "nuevo", no +100%
  })
})
