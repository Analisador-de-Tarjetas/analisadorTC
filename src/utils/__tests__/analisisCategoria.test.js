// v2.470.0: la forma del gasto de una categoría.
//
// Lo que se cuida acá: que los movimientos que NO son plata queden afuera del
// promedio (si entran, el promedio miente y con él se mueven todos los
// tramos), que los tramos no se pisen ni pierdan movimientos, y que el
// promedio por semana no se invente cuando no hay ventana que medir.
import { describe, it, expect } from 'vitest'
import {
  analizarCategoria, valorDelMovimiento, TRAMOS, porFinalidad, finalidadesConCategorias,
  pendientesDeFinalidad, movimientosParaClasificar,
} from '../analisisCategoria'

const gasto = (monto, extra = {}) => ({
  tipo: 'pago_debito', monto, fecha: '2026-08-10', concepto: 'Algo', ...extra,
})

describe('valorDelMovimiento', () => {
  it('un gasto vale lo que costó', () => {
    expect(valorDelMovimiento(gasto(1000))).toBe(1000)
  })

  it('un ingreso vale lo que entró', () => {
    expect(valorDelMovimiento({ tipo: 'transferencia_recibida', monto: 5000 })).toBe(5000)
  })

  it('lo que no es plata vale 0: recargas, ajustes, internas', () => {
    expect(valorDelMovimiento(gasto(1000, { interna: true }))).toBe(0)
    expect(valorDelMovimiento(gasto(1000, { ajuste_saldo: true }))).toBe(0)
    expect(valorDelMovimiento({ tipo: 'transferencia_recibida', monto: 1, rendimiento: true })).toBe(0)
  })
})

describe('analizarCategoria', () => {
  it('sin movimientos no inventa nada', () => {
    const a = analizarCategoria([])
    expect(a).toMatchObject({ total: 0, cantidad: 0, promedio: 0, porSemana: null, mayor: null })
    expect(a.tramos).toHaveLength(4)
  })

  it('el total, el promedio y el más grande', () => {
    const a = analizarCategoria([
      gasto(1000, { fecha: '2026-08-01' }),
      gasto(3000, { fecha: '2026-08-10', concepto: 'La pizza' }),
      gasto(2000, { fecha: '2026-08-20' }),
    ])
    expect(a.total).toBe(6000)
    expect(a.cantidad).toBe(3)
    expect(a.promedio).toBe(2000)
    expect(a.mayor).toMatchObject({ valor: 3000, concepto: 'La pizza', fecha: '2026-08-10' })
  })

  it('lo que no es plata queda afuera del promedio y se cuenta aparte', () => {
    const a = analizarCategoria([
      gasto(1000), gasto(3000),
      gasto(999999, { ajuste_saldo: true }),   // no es un gasto
    ])
    expect(a.cantidad).toBe(2)
    expect(a.total).toBe(4000)
    expect(a.promedio).toBe(2000)
    expect(a.excluidos).toBe(1)
  })

  it('los tramos no pierden ni duplican movimientos', () => {
    const movs = [10, 500, 1000, 1500, 2000, 3000, 9000].map(m => gasto(m))
    const a = analizarCategoria(movs)
    const suma = a.tramos.reduce((s, t) => s + t.cantidad, 0)
    const plata = a.tramos.reduce((s, t) => s + t.total, 0)
    expect(suma).toBe(a.cantidad)
    expect(plata).toBeCloseTo(a.total, 2)
  })

  it('el corte es relativo al promedio de la categoría, no un monto fijo', () => {
    // Promedio 1000: 100 es chico, 900 medio, 1500 alto, 3000 grande
    const a = analizarCategoria([gasto(100), gasto(900), gasto(1500), gasto(2500)])
    expect(a.promedio).toBe(1250)
    const porId = Object.fromEntries(a.tramos.map(t => [t.id, t]))
    expect(porId.pequenos.cantidad).toBe(1)   // 100 < 625
    expect(porId.medios.cantidad).toBe(1)     // 900 <= 1250
    expect(porId.altos.cantidad).toBe(2)      // 1500 y 2500 <= 2500
    expect(porId.grandes.cantidad).toBe(0)
  })

  it('la misma categoría en otra escala da los mismos tramos', () => {
    const chico = analizarCategoria([gasto(100), gasto(900), gasto(1500), gasto(2500)])
    const grande = analizarCategoria([gasto(100000), gasto(900000), gasto(1500000), gasto(2500000)])
    expect(grande.tramos.map(t => t.cantidad)).toEqual(chico.tramos.map(t => t.cantidad))
  })

  it('los dos porcentajes cuentan cosas distintas', () => {
    // Muchas chicas y una grande: la mayoría de los movimientos son chicos,
    // pero la mayor parte de la plata está en el grande. Ese es el hallazgo.
    const a = analizarCategoria([...Array(9).fill(0).map(() => gasto(100)), gasto(9100)])
    const chicos = a.tramos.find(t => t.id === 'pequenos')
    expect(chicos.pctCantidad).toBe(90)
    expect(chicos.pctMonto).toBe(9)
  })

  it('el promedio por semana sale de los días que le pases', () => {
    const a = analizarCategoria([gasto(7000)], { dias: 28 })
    expect(a.dias).toBe(28)
    expect(a.porSemana).toBe(1750)
  })

  it('sin días, los toma del primer al último movimiento', () => {
    const a = analizarCategoria([
      gasto(1000, { fecha: '2026-08-01' }),
      gasto(1000, { fecha: '2026-08-14' }),
    ])
    expect(a.dias).toBe(14)
    expect(a.porSemana).toBe(1000)
  })

  it('con menos de una semana NO inventa un promedio semanal', () => {
    const a = analizarCategoria([gasto(1000, { fecha: '2026-08-01' }),
                                gasto(1000, { fecha: '2026-08-03' })])
    expect(a.porSemana).toBeNull()
  })

  it('un solo movimiento no tiene ventana que medir', () => {
    const a = analizarCategoria([gasto(1000)])
    expect(a.dias).toBe(0)
    expect(a.porSemana).toBeNull()
    expect(a.total).toBe(1000)
  })

  it('los tramos vienen siempre en el mismo orden', () => {
    expect(analizarCategoria([gasto(1)]).tramos.map(t => t.id))
      .toEqual(TRAMOS.map(t => t.id))
  })
})

// v2.471.0: la misma categoría repartida por PARA QUÉ fue. El caso real:
// seis compras de golosinas que terminan en tres destinos distintos sin haber
// creado tres categorías de golosinas.
describe('por finalidad', () => {
  const GOLOSINAS = [
    gasto(5813,  { finalidad: 'ocio' }),
    gasto(27044, { finalidad: 'necesario' }),
    gasto(30064, { finalidad: 'ocio' }),
    gasto(7992,  { finalidad: 'ocio' }),
    gasto(16620, { finalidad: 'necesario' }),
    gasto(13290, { finalidad: 'necesario' }),
  ]

  it('reparte la categoría en sus destinos', () => {
    const r = porFinalidad(GOLOSINAS)
    const porId = Object.fromEntries(r.filas.map(f => [f.id, f]))
    expect(porId.necesario.total).toBe(56954)
    expect(porId.ocio.total).toBe(43869)
    expect(porId.necesario.cantidad).toBe(3)
    expect(r.total).toBe(100823)
  })

  it('los que faltan clasificar se cuentan aparte, no se esconden', () => {
    const r = porFinalidad([...GOLOSINAS, gasto(1000)])
    expect(r.sinClasificar.cantidad).toBe(1)
    expect(r.sinClasificar.total).toBe(1000)
    expect(r.total).toBe(101823)
  })

  it('viene ordenado por plata, de mayor a menor', () => {
    const r = porFinalidad(GOLOSINAS)
    expect(r.filas[0].id).toBe('necesario')
  })

  it('lo que no es plata no entra', () => {
    const r = porFinalidad([gasto(1000, { finalidad: 'ocio' }),
                            gasto(99999, { finalidad: 'ocio', interna: true })])
    expect(r.total).toBe(1000)
  })
})

describe('finalidadesConCategorias', () => {
  const MOVS = [
    gasto(30000, { finalidad: 'ocio', categoria: 'restaurante' }),
    gasto(10000, { finalidad: 'ocio', categoria: 'golosinas' }),
    gasto(50000, { finalidad: 'necesario', categoria: 'golosinas' }),
    gasto(5000),
  ]

  it('abre cada finalidad en sus categorías', () => {
    const r = finalidadesConCategorias(MOVS, (v) => `L:${v}`)
    const ocio = r.filas.find(f => f.id === 'ocio')
    expect(ocio.total).toBe(40000)
    expect(ocio.categorias.map(c => c.value)).toEqual(['restaurante', 'golosinas'])
    expect(ocio.categorias[0].label).toBe('L:restaurante')
  })

  it('la misma categoría puede estar en dos finalidades: ese es el punto', () => {
    const r = finalidadesConCategorias(MOVS)
    const enOcio = r.filas.find(f => f.id === 'ocio').categorias.find(c => c.value === 'golosinas')
    const enNec  = r.filas.find(f => f.id === 'necesario').categorias.find(c => c.value === 'golosinas')
    expect(enOcio.total).toBe(10000)
    expect(enNec.total).toBe(50000)
  })

  it('calcula cuánta plata se fue en cosas evitables', () => {
    const r = finalidadesConCategorias(MOVS)
    expect(r.evitable).toBe(40000)   // solo Extra / Ocio
  })

  it('los sin clasificar quedan aparte y no se pierden del total', () => {
    const r = finalidadesConCategorias(MOVS)
    expect(r.sinClasificar.total).toBe(5000)
    expect(r.total).toBe(95000)
  })
})

// v2.474.0: un ingreso NO puede vivir en "sin clasificar".
//
// El bug se veía así: "faltan clasificar 6 movimientos por $1.711.492" — y esos
// seis eran sueldos. Un ingreso no lleva finalidad, así que el contador nunca
// iba a llegar a cero; peor: el porcentaje de lo evitable se calculaba sobre
// plata que ni siquiera se gastó, y daba 3% cuando en realidad era 20%.
describe('los ingresos no cuentan para la finalidad', () => {
  const SUELDO = { tipo: 'transferencia_recibida', monto: 1000000, fecha: '2026-09-01' }
  const GASTO_OCIO = gasto(30000, { finalidad: 'ocio' })
  const GASTO_SIN  = gasto(20000)

  it('el total es solo lo GASTADO, no lo que entró', () => {
    const r = finalidadesConCategorias([SUELDO, GASTO_OCIO, GASTO_SIN])
    expect(r.total).toBe(50000)
  })

  it('el porcentaje evitable se calcula contra el gasto', () => {
    const r = finalidadesConCategorias([SUELDO, GASTO_OCIO, GASTO_SIN])
    expect(Math.round((r.evitable / r.total) * 100)).toBe(60)
  })

  it('el sueldo no queda esperando en "sin clasificar"', () => {
    const r = finalidadesConCategorias([SUELDO, GASTO_OCIO])
    expect(r.sinClasificar).toBeNull()
  })

  it('lo mismo adentro de una categoría', () => {
    const r = porFinalidad([SUELDO, GASTO_OCIO])
    expect(r.total).toBe(30000)
    expect(r.sinClasificar.cantidad).toBe(0)
  })
})

describe('pendientesDeFinalidad', () => {
  it('devuelve los gastos sin marcar, de mayor a menor', () => {
    const lista = pendientesDeFinalidad([
      gasto(1000), gasto(50000), gasto(9000, { finalidad: 'ocio' }), gasto(20000),
    ])
    expect(lista.map(m => m.monto)).toEqual([50000, 20000, 1000])
  })

  it('lleva el valor ya calculado, para no recalcularlo en la pantalla', () => {
    const [uno] = pendientesDeFinalidad([gasto(1000)])
    expect(uno._valor).toBe(1000)
  })

  it('no mete ingresos, internas ni ajustes: esos nunca se van a marcar', () => {
    const lista = pendientesDeFinalidad([
      { tipo: 'transferencia_recibida', monto: 999999 },
      gasto(1000, { interna: true }),
      gasto(1000, { ajuste_saldo: true }),
      gasto(1000, { recarga_id: 'r1' }),
      gasto(4321),
    ])
    expect(lista).toHaveLength(1)
    expect(lista[0].monto).toBe(4321)
  })

  it('sin nada pendiente devuelve una lista vacía', () => {
    expect(pendientesDeFinalidad([gasto(1000, { finalidad: 'necesario' })])).toEqual([])
    expect(pendientesDeFinalidad()).toEqual([])
  })
})

// v2.475.0: el mismo camino sirve para MARCAR lo que falta y para CORREGIR lo
// que ya está. Si un error solo se pudiera arreglar buscando el movimiento a
// mano en Movimientos, no se arreglaría nunca.
describe('movimientosParaClasificar', () => {
  const MOVS = [
    gasto(90000, { finalidad: 'necesario', categoria: 'supermercado' }),
    gasto(30000, { finalidad: 'ocio',      categoria: 'restaurante' }),
    gasto(10000, { finalidad: 'ocio',      categoria: 'supermercado' }),
    gasto(5000,  { categoria: 'supermercado' }),
    { tipo: 'transferencia_recibida', monto: 999999, categoria: 'supermercado' },
  ]

  it('los de una finalidad, para poder corregirlos', () => {
    const r = movimientosParaClasificar(MOVS, { finalidad: 'ocio' })
    expect(r.map(m => m.monto)).toEqual([30000, 10000])
  })

  it('acotado a una categoría', () => {
    const r = movimientosParaClasificar(MOVS, { finalidad: 'ocio', categoria: 'supermercado' })
    expect(r.map(m => m.monto)).toEqual([10000])
  })

  it('"sin" son los que faltan', () => {
    const r = movimientosParaClasificar(MOVS, { finalidad: 'sin' })
    expect(r.map(m => m.monto)).toEqual([5000])
  })

  it('sin filtro, todos los gastos — pero nunca un ingreso', () => {
    const r = movimientosParaClasificar(MOVS, {})
    expect(r.map(m => m.monto)).toEqual([90000, 30000, 10000, 5000])
  })

  it('pendientesDeFinalidad sigue dando lo mismo que antes', () => {
    expect(pendientesDeFinalidad(MOVS).map(m => m.monto))
      .toEqual(movimientosParaClasificar(MOVS, { finalidad: 'sin' }).map(m => m.monto))
  })
})
