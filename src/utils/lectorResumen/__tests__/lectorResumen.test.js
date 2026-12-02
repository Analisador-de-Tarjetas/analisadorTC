import { describe, it, expect } from 'vitest'
import { leerMonto, fechaAlPrincipio, cuotaDelRenglon } from '../numeros'
import { leerGenerico, detectarEntidad } from '../generico'
import { leerResumen } from '../index'
import { armarRenglones } from '../pdfTexto'

describe('números argentinos', () => {
  it('punto de miles y coma decimal', () => {
    expect(leerMonto('1.234,56').monto).toBe(1234.56)
    expect(leerMonto('12.500,00').monto).toBe(12500)
    expect(leerMonto('$ 120.000,00').monto).toBe(120000)
  })
  it('el signo menos, adelante, atrás o entre paréntesis, es un crédito', () => {
    expect(leerMonto('16.230,63-')).toEqual({ monto: 16230.63, negativo: true })
    expect(leerMonto('-500,00').negativo).toBe(true)
    expect(leerMonto('(500,00)').negativo).toBe(true)
  })
  it('lo que no es un importe no se lee', () => {
    expect(leerMonto('12.5')).toBe(null)
    expect(leerMonto('abc')).toBe(null)
  })
})

describe('fechas y cuotas', () => {
  it('fechas con y sin año, con mes en letras', () => {
    expect(fechaAlPrincipio('05/11/26 FRAVEGA', 2026).iso).toBe('2026-11-05')
    expect(fechaAlPrincipio('05-Nov-26 FRAVEGA').iso).toBe('2026-11-05')
    expect(fechaAlPrincipio('05/11 FRAVEGA', 2026).iso).toBe('2026-11-05')
    expect(fechaAlPrincipio('FRAVEGA 05/11', 2026)).toBe(null)
  })
  it('cuotas como las anotan los bancos', () => {
    expect(cuotaDelRenglon('FRAVEGA C.02/06')).toMatchObject({ actual: 2, total: 6 })
    expect(cuotaDelRenglon('FRAVEGA CUOTA 02/06')).toMatchObject({ actual: 2, total: 6 })
    expect(cuotaDelRenglon('FRAVEGA Cuota 2 de 6')).toMatchObject({ actual: 2, total: 6 })
    expect(cuotaDelRenglon('FRAVEGA 02/06')).toMatchObject({ actual: 2, total: 6 })
    expect(cuotaDelRenglon('FRAVEGA 07/06')).toBe(null)   // cuota 7 de 6 no existe
  })
})

// Un resumen inventado, con la forma de los reales (sin datos de nadie).
const RESUMEN = `
VISA BANCO DE PRUEBA
CIERRE ACTUAL 20/11/26        VENCIMIENTO ACTUAL 05/12/26
SALDO ANTERIOR                                  50.000,00
TOTAL A PAGAR                                  136.442,00
PAGO MINIMO                                     20.000,00
DETALLE DEL CONSUMO
28/10/26 SU PAGO EN PESOS                       50.000,00-
02/11/26 SUPERMERCADO EJEMPLO 000123456         45.300,00
05/11/26 FRAVEGA ONLINE C.02/06                 20.000,00
10/11/26 FARMACIA CENTRAL                       12.000,00
12/11/26 ZAPATERIA X CUOTA 01/03                 9.000,00
14/11/26 DEVOLUCION TIENDA                       3.000,00-
15/11/26 NETFLIX.COM USD 10,00                  10,00
IMPUESTO DE SELLOS                                 1.142,00
DB IVA $ 21%                       10.000,00       2.000,00
`
describe('lector genérico', () => {
  const r = leerGenerico(RESUMEN)
  const a = r.analisis
  it('lee la cabecera', () => {
    expect(a.total_resumen).toBe(136442)
    expect(a.pago_minimo).toBe(20000)
    expect(a.saldo_anterior).toBe(50000)
    expect(a.vencimiento).toBe('2026-12-05')
    expect(a.periodo).toBe('diciembre 2026')
    expect(a.entidad).toBe('Visa')
  })
  it('separa un pago, cuotas, créditos y cargos', () => {
    expect(a.consumos_un_pago.map(c => [c.comercio, c.monto, c.fecha])).toEqual([
      ['SUPERMERCADO EJEMPLO', 45300, '2026-11-02'],
      ['FARMACIA CENTRAL', 12000, '2026-11-10'],
    ])
    expect(a.cuotas_activas.map(c => [c.comercio, c.cuota_actual, c.cuotas_totales, c.monto_cuota])).toEqual([
      ['FRAVEGA ONLINE', 2, 6, 20000],
      ['ZAPATERIA X', 1, 3, 9000],
    ])
    expect(a.creditos_devoluciones).toEqual([
      { comercio: 'DEVOLUCION TIENDA', monto: 3000, fecha: '2026-11-14', cuota_actual: null, cuotas_totales: null },
    ])
    expect(a.cargos_financieros.map(c => c.monto)).toEqual([1142, 2000])  // IVA: el de la derecha, no la base
    expect(a.pagos_del_periodo).toBe(50000)
  })
  it('los dólares no se mezclan con los pesos', () => {
    expect(JSON.stringify(a)).not.toContain('NETFLIX')
    expect(r.avisos.join(' ')).toMatch(/dólares/)
  })
  it('verifica que los renglones den el total (total − saldo anterior + pagos)', () => {
    // 45.300 + 12.000 + 20.000 + 9.000 + 1.142 + 2.000 − 3.000 = 86.442 = 136.442 − 50.000 + 0? no:
    // pagos 50.000 → esperado = 136.442 − 50.000 + 50.000 = 136.442 … el resumen inventado
    // está armado para que NO cierre y se vea el aviso.
    expect(r.verificacion.consumos).toBe(86442)
    expect(r.verificacion.cierra).toBe(false)
    expect(r.avisos.join(' ')).toMatch(/no dan el total/)
  })
  it('cuando cierra, no avisa', () => {
    const ok = leerGenerico(RESUMEN.replace('136.442,00', '86.442,00'))
    expect(ok.verificacion.cierra).toBe(true)
    expect(ok.avisos.join(' ')).not.toMatch(/no dan el total/)
  })
})

describe('entidad y lector elegido', () => {
  it('reconoce marca y banco', () => {
    expect(detectarEntidad('MASTERCARD BANCO DE LA NACION ARGENTINA')).toBe('Mastercard Banco Nación')
    expect(detectarEntidad('NARANJA X')).toBe('Naranja X')
  })
  it('sin lector del banco, usa el genérico', () => {
    expect(leerResumen(RESUMEN).lector.id).toBe('generico')
  })
})

describe('texto del PDF', () => {
  it('junta lo que está a la misma altura, de izquierda a derecha', () => {
    const it = (s, x, y, w = s.length * 5) => ({ str: s, transform: [1, 0, 0, 1, x, y], width: w })
    const txt = armarRenglones([
      it('20.000,00', 400, 700), it('05/11/26', 20, 700.8), it('FRAVEGA', 80, 700), it('C.02/06', 200, 700),
      it('TOTAL A PAGAR', 20, 750), it('136.442,00', 400, 750),
    ])
    expect(txt.split('\n')).toEqual(['TOTAL A PAGAR   136.442,00', '05/11/26   FRAVEGA   C.02/06   20.000,00'])
  })
})

describe('el saldo anterior y los pagos van juntos', () => {
  const SIN_SALDO = `
MASTERCARD NARANJA X
CIERRE 20/11/26   VENCIMIENTO 05/12/26
TOTAL A PAGAR   75.000,00
28/10/26 SU PAGO   2.088.144,00-
02/11/26 SUPERMERCADO   45.000,00
03/11/26 FARMACIA   30.000,00
`
  it('sin "saldo anterior", el pago no inventa un saldo a favor', () => {
    const r = leerGenerico(SIN_SALDO)
    expect(r.analisis.saldo_anterior).toBe(null)
    expect(r.analisis.pagos_del_periodo).toBe(null)       // arrastreDelResumen → null ("sin datos")
    expect(r.analisis.pagos_leidos).toBe(2088144)
    expect(r.verificacion.esperado).toBe(75000)            // se compara contra el total a secas
    expect(r.verificacion.cierra).toBe(true)
    expect(r.avisos.join(' ')).toMatch(/saldo anterior/)
  })
  it('con saldo anterior, los dos se usan', () => {
    const r = leerGenerico(SIN_SALDO.replace('TOTAL A PAGAR', 'SALDO DEL RESUMEN ANTERIOR   2.088.144,00\nTOTAL A PAGAR'))
    expect(r.analisis.saldo_anterior).toBe(2088144)
    expect(r.analisis.pagos_del_periodo).toBe(2088144)
    expect(r.verificacion.cierra).toBe(true)
  })
  it('otros nombres del saldo anterior', () => {
    for (const rot of ['SALDO ANTERIOR', 'Saldo del período anterior', 'SALDO PENDIENTE', 'Resumen anterior']) {
      expect(leerGenerico(`${rot}   1.000,00\nTOTAL A PAGAR   1.000,00`).analisis.saldo_anterior).toBe(1000)
    }
  })
})

describe('la tarjeta que describe el resumen', () => {
  it('con el genérico: banco y días de cierre y vencimiento', () => {
    expect(leerResumen(RESUMEN).tarjeta).toEqual({ banco: 'Visa', nombre: 'Visa', diaCierre: 20, diaVencimiento: 5, limite: null })
  })
})

describe('saldo anterior mal leído, pero los renglones dan el total', () => {
  it('se toma como cuenta al día: sin arrastre y sin aviso falso', () => {
    const TXT = `VISA BANCO DE PRUEBA
CIERRE ACTUAL 19/11/26   VENCIMIENTO ACTUAL 02/12/26
SALDO ANTERIOR   0,00
TOTAL A PAGAR   75.000,00
28/10/26 SU PAGO EN PESOS   500.000,00-
02/11/26 SUPERMERCADO   45.000,00
03/11/26 FARMACIA   30.000,00`
    const r = leerGenerico(TXT)
    expect(r.verificacion.cierra).toBe(true)
    expect(r.verificacion.esperado).toBe(75000)
    expect(r.avisos.join(' ')).not.toMatch(/no dan el total/)
    // saldo anterior = pagos → el importador calcula arrastre 0
    expect(r.analisis.saldo_anterior).toBe(500000)
    expect(r.analisis.pagos_del_periodo).toBe(500000)
  })
})

