// v2.577.0: ¿qué clase de movimiento es este?
//
// ⚠️ LA PRUEBA QUE SOSTIENE EL ARCHIVO es la de AstroPay: una recarga de
// $200.000 cargada como gasto mete $200.000 en el mes por plata que todavía
// tenés. Se gasta después, cuando la usás — contarla dos veces hace que
// "gasté mucho" no signifique nada.
import { describe, it, expect } from 'vitest'
import { naturalezaDelMovimiento, avisoDeNaturaleza,
         pideFinalidadPorNaturaleza, NATURALEZAS } from '../naturaleza'

const mov = (x) => ({ tipo: 'pago_debito', monto: 10000, ...x })

describe('§14-15 · movimiento de fondos', () => {
  it('EL CASO: "RECARGA ASTROPAY" no es un gasto', () => {
    const n = naturalezaDelMovimiento(mov({ receptor: 'RECARGA ASTROPAY' }))
    expect(n.id).toBe('fondos')
    expect(n.esGasto).toBe(false)
  })

  it('también "PAGO TIC * ASTROPAY", que es como lo escribe el banco', () => {
    expect(naturalezaDelMovimiento(mov({ nombre_real: 'PAGO TIC * ASTROPAY' })).id).toBe('fondos')
  })

  // ⚠️ Es una PISTA leída del texto, no un hecho: puede existir un comercio
  // que se llame así. Por eso se sugiere y no se afirma.
  it('y se marca como no seguro, porque sale de leer el texto', () => {
    expect(naturalezaDelMovimiento(mov({ receptor: 'RECARGA ASTROPAY' })).seguro).toBe(false)
  })

  it('una recarga con sus patas cargadas es un hecho, no una pista', () => {
    const n = naturalezaDelMovimiento(mov({ recarga_id: 'R1', recarga_rol: 'cargo_tarjeta' }))
    expect(n.id).toBe('fondos')
    expect(n.seguro).toBe(true)
  })

  it('una transferencia entre cuentas propias tampoco es un gasto', () => {
    expect(naturalezaDelMovimiento(mov({ interna: true })).id).toBe('fondos')
  })

  it('un ajuste de saldo no es plata que se gastó', () => {
    expect(naturalezaDelMovimiento(mov({ ajuste_saldo: true })).id).toBe('fondos')
  })
})

describe('§13 · financiero', () => {
  it('"INTERESES POR MORA" es financiero, no consumo', () => {
    const n = naturalezaDelMovimiento(mov({ concepto: 'INTERESES POR MORA' }))
    expect(n.id).toBe('financiero')
    expect(n.esConsumo).toBe(false)
    expect(n.esGasto).toBe(true)       // sale plata, pero no se compró nada
  })

  it('"OPCIÓN ELEGIDA SET/25 - PAGO DIGI" es financiero', () => {
    expect(naturalezaDelMovimiento(
      mov({ nombre_real: 'OPCION ELEGIDA SET/25 - PAGO DIGI' })).id).toBe('financiero')
  })

  // El gasto se contó el día de la compra: contarlo otra vez es contarlo dos veces.
  it('el pago de un resumen de tarjeta no es consumo', () => {
    expect(naturalezaDelMovimiento(
      mov({ tipo: 'transferencia_enviada', pago_resumen_tarjeta: true })).id).toBe('financiero')
  })

  it('la cuota de un préstamo es financiera', () => {
    expect(naturalezaDelMovimiento(mov({ deuda_id: 'd1' })).id).toBe('financiero')
  })

  // ⚠️ El DESEMBOLSO lleva el mismo campo y es lo contrario: entra plata.
  it('pero el desembolso del préstamo es plata prestada, no una cuota', () => {
    const n = naturalezaDelMovimiento(
      { tipo: 'transferencia_recibida', monto: 500000, deuda_id: 'd1' })
    expect(n.id).toBe('prestada')
    expect(n.esGasto).toBe(false)
  })
})

describe('lo que sí es consumo', () => {
  const consumos = [
    ['un súper',         mov({ receptor: 'EKO MARKET', concepto: 'compra de la semana' })],
    ['una nafta',        mov({ receptor: 'YPF', concepto: 'nafta' })],
    ['una compra con tarjeta', mov({ tipo: 'pago_tarjeta', receptor: 'FRAVEGA', cuotas: 6 })],
    ['un pago por QR',   mov({ tipo: 'pago_qr', receptor: 'KIOSCO' })],
  ]
  consumos.forEach(([nombre, c]) => {
    it(`${nombre} es consumo`, () => {
      const n = naturalezaDelMovimiento(c)
      expect(n.id).toBe('consumo')
      expect(n.esConsumo).toBe(true)
    })
  })

  it('un sueldo es un ingreso', () => {
    expect(naturalezaDelMovimiento(
      { tipo: 'transferencia_recibida', monto: 900000, receptor: 'SUELDO' }).id).toBe('ingreso')
  })
})

describe('§13 · a qué movimientos tiene sentido preguntarles la finalidad', () => {
  // ⚠️ Preguntarle "¿para qué fue?" a una recarga es pedir que clasifiquen algo
  // que no es un gasto — y lo que elijan ahí después ensucia los topes y el
  // "en qué se te va la plata".
  it('a los HECHOS que no son consumo, no se les pregunta', () => {
    expect(pideFinalidadPorNaturaleza(mov({ receptor: 'EKO MARKET' }))).toBe(true)
    expect(pideFinalidadPorNaturaleza(mov({ interna: true }))).toBe(false)
    expect(pideFinalidadPorNaturaleza(mov({ recarga_id: 'R1' }))).toBe(false)
    expect(pideFinalidadPorNaturaleza(
      mov({ tipo: 'transferencia_enviada', pago_resumen_tarjeta: true }))).toBe(false)
  })

  // ⚠️ Pero una PISTA no esconde el campo: que el texto diga "recarga" no
  // prueba que lo sea, y esconderlo por una corazonada deja al usuario sin
  // poder clasificar una compra real. Para eso está el aviso al lado.
  it('pero una pista del texto NO esconde la pregunta', () => {
    expect(pideFinalidadPorNaturaleza(mov({ receptor: 'RECARGA ASTROPAY' }))).toBe(true)
    expect(pideFinalidadPorNaturaleza(mov({ concepto: 'intereses por mora' }))).toBe(true)
  })
})

describe('el aviso al usuario', () => {
  it('avisa cuando es una PISTA que él puede corregir', () => {
    const a = avisoDeNaturaleza(mov({ receptor: 'RECARGA ASTROPAY' }))
    expect(a.naturaleza.id).toBe('fondos')
    expect(a.titulo).toMatch(/movimiento de fondos/i)
    expect(a.pierde).toMatch(/infla el mes/)
  })

  // ⚠️ Un aviso en cada movimiento deja de leerse. Los hechos ya se ven en otro
  // lado: una interna se muestra como interna, un pago de resumen como tal.
  it('NO avisa cuando ya es un hecho visible en otro lado', () => {
    expect(avisoDeNaturaleza(mov({ interna: true }))).toBe(null)
    expect(avisoDeNaturaleza(mov({ recarga_id: 'R1' }))).toBe(null)
  })

  it('ni avisa sobre un consumo normal', () => {
    expect(avisoDeNaturaleza(mov({ receptor: 'EKO MARKET' }))).toBe(null)
  })
})

describe('las naturalezas, como catálogo', () => {
  it('cada una dice si es gasto y si es consumo, sin ambigüedad', () => {
    Object.values(NATURALEZAS).forEach(n => {
      expect(typeof n.esGasto).toBe('boolean')
      expect(typeof n.esConsumo).toBe('boolean')
      // Nada puede ser consumo sin ser gasto: sería plata que se gastó y no salió.
      if (n.esConsumo) expect(n.esGasto).toBe(true)
    })
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// v2.578.0 · §16: repetirse no es aparecer.
import { patronDeRepeticion } from '../recurrencia'

describe('§16 · la evidencia de que algo se repite', () => {
  const netflix = ['2026-06-05', '2026-07-05', '2026-08-05', '2026-09-05']
    .map((fecha, i) => ({ id: `n${i}`, fecha, monto: 7999, concepto: 'NETFLIX' }))

  const fiambreria = [
    { id: 'a', fecha: '2026-06-03', monto: 2500,  concepto: 'CHOCOLATE' },
    { id: 'b', fecha: '2026-06-28', monto: 18000, concepto: 'FIAMBRE PARA LA SEMANA' },
    { id: 'c', fecha: '2026-07-01', monto: 4200,  concepto: 'SANGUCHE' },
    { id: 'd', fecha: '2026-08-19', monto: 31000, concepto: 'PICADA' },
  ]

  it('Netflix da las tres señales', () => {
    const p = patronDeRepeticion(netflix)
    expect(p.periodico).toBe(true)
    expect(p.montoIgual).toBe(true)
    expect(p.mismoTema).toBe(true)
    expect(p.señales).toBe(3)
    expect(p.intervalo).toBeGreaterThanOrEqual(28)
  })

  // ⚠️ Es el ejemplo textual del pedido: "Netflix → 🔄 Recurrente.
  //     Herrera Fiambrería → 1️⃣ Único, salvo evidencia específica."
  it('la fiambrería no da ninguna, aunque aparezca en tres meses', () => {
    const p = patronDeRepeticion(fiambreria)
    expect(p.meses).toBe(3)          // aparece en tres meses…
    expect(p.periodico).toBe(false)  // …pero no con un ritmo
    expect(p.montoIgual).toBe(false) // …ni por importes parecidos
    expect(p.señales).toBeLessThanOrEqual(1)
  })

  it('con menos de tres apariciones no se afirma un patrón', () => {
    expect(patronDeRepeticion(netflix.slice(0, 2)).señales).toBe(0)
  })

  it('un pago que se atrasó una semana sigue siendo periódico', () => {
    const p = patronDeRepeticion([
      { fecha: '2026-06-05', monto: 7999 },
      { fecha: '2026-07-05', monto: 7999 },
      { fecha: '2026-08-12', monto: 7999 },
    ])
    expect(p.periodico).toBe(true)
  })

  it('sin fechas no inventa un patrón', () => {
    expect(patronDeRepeticion([{ monto: 100 }, { monto: 100 }, { monto: 100 }]).señales).toBe(0)
  })
})
