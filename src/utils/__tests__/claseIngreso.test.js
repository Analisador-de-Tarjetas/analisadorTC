// v2.609.0: QUÉ TIPO DE INGRESO ES, DEDUCIDO DE LO QUE YA CLASIFICASTE.
//
// "Ya pasó varias veces que la AYUDA se clasifica como genuino pero no lo es.
// Quisiera determinarlo en base a los que ya tenemos guardados — creo que ese
// dato lo tenemos."
import { describe, it, expect } from 'vitest'
import {
  aprenderClases, claseSugerida, claseDeIngreso, claseElegida,
  genuinoSinConfirmar, sinClasificar,
} from '../claseIngreso'

const ing = (extra = {}) => ({
  id: 'x', tipo: 'transferencia_recibida', monto: 150000,
  emisor: 'Papa', categoria: 'ayuda', fecha: '2026-09-15', ...extra,
})

describe('el defecto: lo que nadie clasificó se contaba como propio', () => {
  it('⚠️ sin diccionario y sin elección, sigue siendo genuino (como siempre)', () => {
    expect(claseDeIngreso(ing())).toBe('genuino')
  })

  it('pero ahora se puede saber que NADIE lo eligió', () => {
    expect(claseElegida(ing())).toBe(null)
    expect(genuinoSinConfirmar(ing())).toBe(true)
    expect(genuinoSinConfirmar(ing({ clase_ingreso: 'genuino' }))).toBe(false)
  })
})

describe('aprender de lo ya clasificado', () => {
  const HISTORIAL = [
    ing({ id: 'a', emisor: 'Papa', clase_ingreso: 'ayuda' }),
    ing({ id: 'b', emisor: 'Papa', clase_ingreso: 'ayuda' }),
    ing({ id: 'c', emisor: 'MASDE Group', categoria: 'ingresos', clase_ingreso: 'genuino' }),
  ]
  const dicc = aprenderClases(HISTORIAL)

  it('EL PEDIDO: una transferencia nueva de Papa ya se sabe que es ayuda', () => {
    const nueva = ing({ id: 'z', emisor: 'Papa' })
    expect(claseDeIngreso(nueva, dicc)).toBe('ayuda')
  })

  it('y dice POR QUÉ, para poder corregirlo cuando se equivoque', () => {
    const s = claseSugerida(ing({ id: 'z', emisor: 'Papa' }), dicc)
    expect(s.clase).toBe('ayuda')
    expect(s.porque).toMatch(/Papa te mandó plata 2 veces y así la clasificaste/)
  })

  it('no distingue mayúsculas ni espacios de más', () => {
    expect(claseDeIngreso(ing({ emisor: '  PAPA ' }), dicc)).toBe('ayuda')
  })

  it('un emisor que nunca clasificaste no inventa nada', () => {
    expect(claseDeIngreso(ing({ emisor: 'Alguien nuevo', categoria: 'otro' }), dicc))
      .toBe('genuino')
  })

  it('⚠️ LO EXPLÍCITO MANDA: nada deducido pisa lo que alguien eligió', () => {
    const marcado = ing({ emisor: 'Papa', clase_ingreso: 'genuino' })
    expect(claseDeIngreso(marcado, dicc)).toBe('genuino')
    expect(claseSugerida(marcado, dicc)).toBe(null)
  })
})

describe('la categoría también deja huella', () => {
  it('si todo lo de la categoría "ayuda" lo marcaste ayuda, uno nuevo ya se sabe', () => {
    const dicc = aprenderClases([
      ing({ id: 'a', emisor: 'Mama', categoria: 'ayuda', clase_ingreso: 'ayuda' }),
    ])
    // Emisor distinto, misma categoría: la huella de la categoría alcanza.
    const nueva = ing({ id: 'z', emisor: 'Un tío', categoria: 'ayuda' })
    expect(claseDeIngreso(nueva, dicc)).toBe('ayuda')
    expect(claseSugerida(nueva, dicc).porque).toMatch(/esta categoría/)
  })

  it('⚠️ el EMISOR gana sobre la categoría: es más específico', () => {
    const dicc = aprenderClases([
      ing({ id: 'a', emisor: 'MASDE Group', categoria: 'ayuda', clase_ingreso: 'genuino' }),
      ing({ id: 'b', emisor: 'Mama', categoria: 'ayuda', clase_ingreso: 'ayuda' }),
      ing({ id: 'c', emisor: 'Mama', categoria: 'ayuda', clase_ingreso: 'ayuda' }),
    ])
    // La categoría "ayuda" vota 2-1 a ayuda, pero de MASDE sabemos que es genuino.
    expect(claseDeIngreso(ing({ emisor: 'MASDE Group', categoria: 'ayuda' }), dicc))
      .toBe('genuino')
  })
})

describe('cuándo NO se deduce', () => {
  it('⚠️ con la historia repartida no hay regla: no se inventa una', () => {
    // Una de Papa marcada ayuda y otra genuino: 50/50, nadie gana.
    const dicc = aprenderClases([
      ing({ id: 'a', emisor: 'Papa', categoria: 'otro', clase_ingreso: 'ayuda' }),
      ing({ id: 'b', emisor: 'Papa', categoria: 'otro', clase_ingreso: 'genuino' }),
    ])
    expect(dicc.porEmisor.papa).toBeUndefined()
    expect(claseDeIngreso(ing({ emisor: 'Papa', categoria: 'otro' }), dicc)).toBe('genuino')
  })

  it('con 2 contra 1 sí gana: una excepción no borra la regla', () => {
    const dicc = aprenderClases([
      ing({ id: 'a', emisor: 'Papa', categoria: 'otro', clase_ingreso: 'ayuda' }),
      ing({ id: 'b', emisor: 'Papa', categoria: 'otro', clase_ingreso: 'ayuda' }),
      ing({ id: 'c', emisor: 'Papa', categoria: 'otro', clase_ingreso: 'genuino' }),
    ])
    expect(claseDeIngreso(ing({ emisor: 'Papa', categoria: 'otro' }), dicc)).toBe('ayuda')
  })

  it('⚠️ los NO clasificados no votan: si votaran, el genuino por defecto se votaría solo', () => {
    const dicc = aprenderClases([
      ing({ id: 'a', emisor: 'Papa' }),   // sin clase: no vota
      ing({ id: 'b', emisor: 'Papa' }),   // sin clase: no vota
      ing({ id: 'c', emisor: 'Papa', clase_ingreso: 'ayuda' }),
    ])
    expect(claseDeIngreso(ing({ emisor: 'Papa' }), dicc)).toBe('ayuda')
  })

  it('un egreso no entra al diccionario aunque tenga emisor', () => {
    const dicc = aprenderClases([
      { tipo: 'pago_debito', emisor: 'Papa', clase_ingreso: 'ayuda' },
    ])
    expect(dicc.porEmisor.papa).toBeUndefined()
  })

  it('una transferencia interna tampoco: es plata que se mueve entre cuentas propias', () => {
    const dicc = aprenderClases([
      ing({ emisor: 'Papa', interna: true, clase_ingreso: 'ayuda' }),
    ])
    expect(dicc.porEmisor.papa).toBeUndefined()
  })

  it('una recarga se reconoce por su dato, no por el diccionario', () => {
    const dicc = aprenderClases([ing({ emisor: 'Papa', clase_ingreso: 'ayuda' })])
    expect(claseDeIngreso(ing({ emisor: 'Papa', recarga_id: 'r1' }), dicc)).toBe('recarga')
  })
})

describe('cuántos quedan sin clasificar', () => {
  it('cuenta los que nadie tocó y el diccionario tampoco resuelve', () => {
    const dicc = aprenderClases([ing({ id: 'a', emisor: 'Papa', clase_ingreso: 'ayuda' })])
    const r = sinClasificar([
      ing({ id: 'a', emisor: 'Papa', clase_ingreso: 'ayuda' }),  // elegido
      ing({ id: 'b', emisor: 'Papa' }),                          // lo resuelve el diccionario
      ing({ id: 'c', emisor: 'Nadie', categoria: 'otro', monto: 5000 }), // este sí queda
    ], dicc)
    expect(r.cantidad).toBe(1)
    expect(r.total).toBe(5000)
    expect(r.items[0].id).toBe('c')
  })

  it('EL CASO: el ingreso fijo que SIEMPRE marcaste Genuino ya no cuenta como sin clasificar', () => {
    const viejos = ['07', '08', '09'].map(m => ing({ id: m, emisor: 'Sos San Bernardo', clase_ingreso: 'genuino', fecha: `2026-${m}-01` }))
    const dicc = aprenderClases(viejos)
    const nuevo = ing({ id: 'oct', emisor: 'Sos San Bernardo', monto: 509000 })
    expect(genuinoSinConfirmar(nuevo, dicc)).toBe(false)
    expect(claseDeIngreso(nuevo, dicc)).toBe('genuino')
    expect(sinClasificar([...viejos, nuevo], dicc).cantidad).toBe(0)
    // uno de alguien que nunca clasificaste sigue avisándose
    expect(sinClasificar([ing({ id: 'z', emisor: 'Desconocido', categoria: 'otro' })], dicc).cantidad).toBe(1)
  })

  it('sin nada cargado no se rompe', () => {
    expect(sinClasificar([]).cantidad).toBe(0)
    expect(aprenderClases()).toEqual({ porEmisor: {}, porCategoria: {} })
  })
})
