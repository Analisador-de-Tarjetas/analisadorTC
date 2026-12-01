// v2.637.0: mostrar plata.
//
// ⚠️ `formatMonto` es el símbolo MÁS USADO de la app —113 archivos, las 8
// pestañas y los 3 módulos— y hasta acá no tenía una sola prueba propia. Y no
// es una función inocente: en la v2.182.0 tiró abajo una pantalla ENTERA.
//
// `Intl.NumberFormat` lanza RangeError si la moneda no es un código ISO de tres
// letras, y `null` o `''` NO activan el valor por defecto de un parámetro (solo
// `undefined` lo hace). Un comprobante viejo con la moneda vacía llegaba acá,
// explotaba en pleno render y React desmonta el árbol entero ante un error de
// render: pantalla en blanco.
//
// La regla que sostiene este archivo: FORMATEAR PLATA NO PUEDE ROMPER LA APP.
// Ante cualquier cosa rara devuelve algo, nunca tira.
import { describe, it, expect } from 'vitest'
import { formatMonto } from '../dinero'

describe('formatMonto', () => {
  it('formatea pesos a la argentina: punto de miles, coma decimal', () => {
    const r = formatMonto(1234567.89)
    expect(r).toContain('1.234.567,89')
  })

  it('siempre muestra los dos decimales', () => {
    expect(formatMonto(1000)).toContain('1.000,00')
  })

  it('respeta otra moneda', () => {
    expect(formatMonto(50, 'USD')).toContain('50,00')
  })

  it('acepta la moneda en minúscula', () => {
    expect(formatMonto(50, 'usd')).toBe(formatMonto(50, 'USD'))
  })

  // ⚠️ EL CASO DE LA v2.182.0, uno por uno. Ninguno puede tirar.
  describe('no explota con una moneda inválida', () => {
    for (const [nombre, moneda] of [
      ['vacía', ''], ['null', null], ['undefined', undefined],
      ['de dos letras', 'AR'], ['de cuatro', 'ARSS'],
      ['con números', 'A1S'], ['un número', 123], ['un objeto', {}],
    ]) {
      it(`moneda ${nombre} → cae en pesos en vez de romper`, () => {
        expect(() => formatMonto(1000, moneda)).not.toThrow()
        expect(formatMonto(1000, moneda)).toContain('1.000,00')
      })
    }
  })

  // Un monto que no es un número tampoco puede tirar la pantalla: un campo
  // vacío en Firestore llega como '' o como undefined y se muestra igual.
  describe('no explota con un monto raro', () => {
    for (const [nombre, monto] of [
      ['vacío', ''], ['null', null], ['undefined', undefined],
      ['texto', 'hola'], ['NaN', NaN], ['Infinity', Infinity],
    ]) {
      it(`monto ${nombre} → muestra cero`, () => {
        expect(() => formatMonto(monto)).not.toThrow()
        expect(formatMonto(monto)).toContain('0,00')
      })
    }
  })

  it('un monto en texto con número adentro se lee', () => {
    expect(formatMonto('1500')).toContain('1.500,00')
  })

  it('los negativos se muestran negativos', () => {
    expect(formatMonto(-2500)).toMatch(/-.*2\.500,00/)
  })
})
