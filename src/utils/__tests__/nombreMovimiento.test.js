// v2.832.0: con quién fue un movimiento, y "sin acentos", UNA vez.
import { describe, it, expect } from 'vitest'
import { nombreDeContraparte, nombreParaMostrar } from '../nombreMovimiento'
import { sinAcentos, plano } from '../textoPlano'
import { claveDeMovimiento } from '../memoriaFinalidad'
import { recordarDelComercio } from '../recurrencia'

describe('nombreDeContraparte', () => {
  it('sale plata → a quién se le paga; entra → quién la manda; lo corregido manda', () => {
    expect(nombreDeContraparte({ tipo: 'pago_qr', receptor: 'GRIDO', emisor: 'Alvaro' })).toBe('GRIDO')
    expect(nombreDeContraparte({ tipo: 'transferencia_recibida', receptor: 'Alvaro', emisor: 'SITE SA' })).toBe('SITE SA')
    expect(nombreDeContraparte({ tipo: 'pago_qr', receptor: 'MERPAGO*X', nombre_real: 'Kiosco' })).toBe('Kiosco')
    expect(nombreDeContraparte({ comercio: 'Danone' })).toBe('Danone')   // una lectura sin guardar
  })
  it('⚠️ un gasto sin receptor NO cae bajo el nombre de quien paga', () => {
    expect(nombreDeContraparte({ tipo: 'pago_efectivo', emisor: 'Alvaro' })).toBe('')
    expect(claveDeMovimiento({ tipo: 'pago_efectivo', emisor: 'Alvaro', categoria: 'kiosco' })).toBe('')
  })
  it('la memoria y la recurrencia agrupan con la MISMA clave', () => {
    const c = { id: 'a', tipo: 'pago_qr', receptor: 'Grido', categoria: 'postres', finalidad: 'variable', fecha: '2026-09-01' }
    expect(recordarDelComercio([c], 'GRIDO').veces).toBe(1)
    expect(claveDeMovimiento(c)).toBe('grido|postres')
  })
  it('para mostrar: nombre, si no el concepto, si no el respaldo', () => {
    expect(nombreParaMostrar({ concepto: 'Pan' })).toBe('Pan')
    expect(nombreParaMostrar({}, 'Sin nombre')).toBe('Sin nombre')
  })
})

describe('textoPlano', () => {
  it('sin acentos y en minúscula; plano además junta espacios', () => {
    expect(sinAcentos('PANADERÍA Ñandú')).toBe('panaderia nandu')
    expect(plano('  Pan   y  FACTURAS ')).toBe('pan y facturas')
    expect(sinAcentos(null)).toBe('')
  })
})
