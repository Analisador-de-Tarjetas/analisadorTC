// Un resumen de Naranja X INVENTADO, con la forma exacta de los reales (como lo saca pdf.js).
// Nada de acá es de una persona real: nombres, montos y comercios son de prueba.
import { describe, it, expect } from 'vitest'
import { leerResumen } from '../index'
import * as naranja from '../bancos/naranja'

const RESUMEN = `
ANA PRUEBA
Calle Falsa 123
Hoja 1
¡Hola Ana!
Tu total a pagar es $387.115,50
y vence el 10/12/26.
(Incluye compras en Plan Z por $8.000,00)
¿Cuánto querés   TOTAL   PLAN Z EN   LA MENOR ENTREGA
Hoja 2
Del mes
pasado: Tu cuenta está al día.
Detalle de Consumos tarjeta de crédito de Ana
consumos:
$ 300.000,00
ANA PRUEBA, Titular
FECHA   TARJETA   CUPON DETALLE   CUOTA/PLAN   $   U$S
10/03/26 Naranja X   111111 OPCION ELEGIDA MAR/26 -PAGO DIGI   ^ (F01)   09/09   100.000,00
14/08/26 Naranja X   2222 ELECTRO PRUEBA   04/12   25.000,00
02/11/26 Naranja X   3333 KIOSCO DEMO   Zeta   8.000,00
05/11/26 NX Visa   444444 SUPER DEMO   01   60.000,00
12/11/26 NX Visa   555555 DEVOLUCION TIENDA DEMO   01   5.000,00-
20/11/26 NX Visa   666666 STREAMING DEMO   01   4.500,00   10,00
27/11/26   *INTERES POR MORA CONSUMOS EN PESOS   20.000,00
27/11/26   *PLAN TURBO (REEMPLAZA COSTO DE MANTENIMIENTO)   11.240,00
Consumos tarjeta de crédito de Beto
$ 154.000,00
BETO PRUEBA, Adicional
FECHA   TARJETA   CUPON DETALLE   CUOTA/PLAN   $   U$S
01/10/26 Naranja X   7777 ZAPATERIA DEMO   02/03   154.000,00
Otros   IVA Operaciones Identificadas con *
cargos:
(Base Imponible $31.240,00)   6.560,40
Impuesto de Sellos   7.315,10
Total
$ 387.115,50
Hoja 3
Fechas importantes   Cuotas futuras
cuenta:   Tu resumen anterior cerró el 27/10,   Hasta el momento, estos son los consumos
venció el 10/11, por $250.000,00.
El resumen actual cerró el 27/11.   Enero/27 $279.000,00.
El próximo resumen cierra el 27/12,
Febrero/27 $125.000,00.
y vence el 10/01.
Límites
Compra: $2.500.000.
Pago del resumen anterior
control:   FECHA   DETALLE   $   U$S
23/11/26   PAGO EN PESOS   250.000,00
PAGO MINIMO: $95.000,00 Y 5 CUOTAS MENSUALES CONSECUTIVAS DE $50.000,00.
`

describe('lector de Naranja X', () => {
  it('reconoce el resumen y le gana al genérico', () => {
    expect(naranja.reconoce(RESUMEN)).toBe(true)
    expect(naranja.reconoce('VISA BANCO DE PRUEBA TOTAL A PAGAR 1.000,00')).toBe(false)
    expect(leerResumen(RESUMEN).lector.id).toBe('naranja')
  })

  const r = leerResumen(RESUMEN)
  const a = r.analisis

  it('la cabecera: total, vencimiento, cierre, mínimo y cuenta al día (sin arrastre)', () => {
    expect(a.total_resumen).toBe(387115.5)
    expect(a.vencimiento).toBe('2026-12-10')
    expect(a.cierre).toBe('2026-11-27')
    expect(a.pago_minimo).toBe(95000)
    expect(a.saldo_anterior).toBe(0)
    expect(a.pagos_del_periodo).toBe(0)
    expect(a.pagos_leidos).toBe(250000)      // "PAGO EN PESOS": un pago, no un consumo
    expect(a.periodo).toBe('diciembre 2026')
  })

  it('la tarjeta sale del resumen: cierre, vencimiento y límite', () => {
    expect(r.tarjeta).toEqual({ banco: 'Naranja X', nombre: 'Naranja X', diaCierre: 27, diaVencimiento: 10, limite: 2500000 })
  })

  it('cuotas (con el FLEX), 1 pago, Plan Z, devoluciones y cargos', () => {
    expect(a.cuotas_activas.map(c => [c.comercio, c.cuota_actual, c.cuotas_totales, c.monto_cuota])).toEqual([
      ['OPCION ELEGIDA MAR/26 -PAGO DIGI', 9, 9, 100000],
      ['ELECTRO PRUEBA', 4, 12, 25000],
      ['ZAPATERIA DEMO', 2, 3, 154000],
    ])
    expect(a.consumos_un_pago.map(c => [c.comercio, c.monto, c.fecha])).toEqual([['SUPER DEMO', 60000, '2026-11-05']])
    expect(a.planes_agrupados).toHaveLength(1)
    expect(a.planes_agrupados[0]).toMatchObject({ nombre: 'Compras en Z', monto_cuota: 8000, cuotas_totales: 1 })
    expect(a.creditos_devoluciones.map(c => [c.comercio, c.monto])).toEqual([['DEVOLUCION TIENDA DEMO', 5000]])
    expect(a.cargos_financieros.map(c => [c.concepto, c.monto])).toEqual([
      ['INTERES POR MORA CONSUMOS EN PESOS', 20000],
      ['PLAN TURBO (REEMPLAZA COSTO DE MANTENIMIENTO)', 11240],
      ['IVA Operaciones Identificadas con *', 6560.4],        // el nombre viene del renglón de arriba
      ['Impuesto de Sellos', 7315.1],
    ])
  })

  it('el renglón con importe en dólares no se mezcla con los pesos', () => {
    expect(JSON.stringify(a)).not.toContain('STREAMING')
    expect(r.sinLeer).toHaveLength(1)
  })

  it('los renglones dan el total exacto', () => {
    // 100.000 + 25.000 + 154.000 + 60.000 + 8.000 + 20.000 + 11.240 + 6.560,40 + 7.315,10 − 5.000 = 387.115,50
    // (el streaming va en dólares: no entra en el total en pesos)
    expect(r.verificacion.consumos).toBe(387115.5)
    expect(r.verificacion.cierra).toBe(true)
  })
})
