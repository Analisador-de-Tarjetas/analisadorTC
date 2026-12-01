// v2.857.0: el punteo de la vista "Como el resumen": tildes y orden del papel,
// por mes, aparte del ✅ controlado de la compra.
import { describe, it, expect } from 'vitest'
import { claveFila, punteoDelMes, conPunteo, ordenarComoResumen, moverFila } from '../punteoResumen'

const q = (id, fecha, monto = 100, k = 1) => ({ comp: { id, fecha }, k, montoCuota: monto })
const claves = (lista) => lista.map(claveFila)

describe('ordenarComoResumen', () => {
  const MES = [q('c', '2026-08-10'), q('a', '2026-07-25'), q('b', '2026-07-25', 50)]

  it('sin orden propio: por fecha y, el mismo día, por monto', () => {
    expect(claves(ordenarComoResumen(MES))).toEqual(['b-1', 'a-1', 'c-1'])
  })

  it('con orden propio manda ese, y lo nuevo entra por su fecha', () => {
    const nuevo = q('d', '2026-08-01')
    expect(claves(ordenarComoResumen([...MES, nuevo], ['a-1', 'b-1', 'c-1'])))
      .toEqual(['a-1', 'b-1', 'd-1', 'c-1'])
  })

  it('dos cuotas de la misma compra en el mes son dos renglones', () => {
    expect(claves(ordenarComoResumen([q('x', '2026-07-01', 10, 2), q('x', '2026-07-01', 10, 3)])))
      .toEqual(['x-2', 'x-3'])
  })
})

describe('moverFila', () => {
  const MES = [q('a', '2026-07-25'), q('b', '2026-07-26'), q('c', '2026-08-10')]
  it('baja y sube un lugar, y devuelve el orden de TODO el mes', () => {
    expect(moverFila(MES, [], 'a-1', 1)).toEqual(['b-1', 'a-1', 'c-1'])
    expect(moverFila(MES, ['b-1', 'a-1', 'c-1'], 'a-1', -1)).toEqual(['a-1', 'b-1', 'c-1'])
  })
  it('en las puntas no se mueve', () => {
    expect(moverFila(MES, [], 'a-1', -1)).toBeNull()
    expect(moverFila(MES, [], 'c-1', 1)).toBeNull()
  })
})

describe('punteoDelMes / conPunteo', () => {
  it('lee el mes con las dos listas aunque falten', () => {
    expect(punteoDelMes({}, '2026-09')).toEqual({ tildados: [], orden: [] })
    expect(punteoDelMes({ punteoResumen: { '2026-09': { tildados: ['a-1'] } } }, '2026-09'))
      .toEqual({ tildados: ['a-1'], orden: [] })
  })
  it('cambia un mes sin tocar los otros, y un mes vacío se borra', () => {
    const mapa = { '2026-08': { tildados: ['z-1'], orden: [] } }
    expect(conPunteo(mapa, '2026-09', { tildados: ['a-1', 'a-1'], orden: [] }))
      .toEqual({ ...mapa, '2026-09': { tildados: ['a-1'], orden: [] } })
    expect(conPunteo(mapa, '2026-08', { tildados: [], orden: [] })).toEqual({})
  })
})
