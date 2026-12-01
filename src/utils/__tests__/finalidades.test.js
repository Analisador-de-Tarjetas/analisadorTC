// v2.471.0: ¿PARA QUÉ FUE ESTE GASTO?
//
// Lo que se cuida acá es lo que hace que la función sirva o moleste: que la
// sugerencia acierte en los casos obvios y que CALLE cuando no sabe. Sugerir
// cualquier cosa es peor que no sugerir nada, porque el que carga confía y
// toca sin leer — y entonces las estadísticas quedan llenas de finalidades
// que nadie eligió.
import { describe, it, expect } from 'vitest'
import {
  FINALIDADES, FINALIDADES_RAPIDAS, finalidadInfo, labelFinalidad,
  esEvitable, pideFinalidad,
} from '../../data/finalidades'
import { sugerirFinalidad } from '../finalidad' // v2.481.0

describe('las finalidades', () => {
  it('son siete y ninguna repite id', () => {
    expect(FINALIDADES).toHaveLength(7)
    expect(new Set(FINALIDADES.map(f => f.id)).size).toBe(7)
  })

  it('las rápidas existen y entran en una fila', () => {
    expect(FINALIDADES_RAPIDAS).toHaveLength(5)
    FINALIDADES_RAPIDAS.forEach(id => expect(finalidadInfo(id)).toBeTruthy())
  })

  it('solo Extra / Ocio cuenta como evitable', () => {
    expect(esEvitable('ocio')).toBe(true)
    expect(esEvitable('necesario')).toBe(false)
    expect(esEvitable('trabajo')).toBe(false)
    expect(esEvitable(undefined)).toBe(false)
  })

  it('la etiqueta corta trae emoji y nombre', () => {
    expect(labelFinalidad('ocio')).toBe('🔴 Extra / Ocio')
    expect(labelFinalidad('no_existe')).toBe('')
  })
})

// v2.481.0: el motor se mudó a `utils/finalidad.js` y ahora devuelve una
// PROPUESTA ({id, confianza, motivo}), no un id suelto: una sugerencia sin el
// porqué no se puede discutir. Los casos de acá siguen valiendo tal cual —son
// los que le dieron forma— así que se leen por `.id`.
const idSugerido = (d) => sugerirFinalidad(d).id

describe('sugerirFinalidad', () => {
  it('los ejemplos que dieron origen a todo esto', () => {
    // v2.825.0: "colegio" solo no es Necesario automático
    expect(idSugerido({ concepto: 'Para el colegio de los chicos' })).toBe('variable')
    expect(idSugerido({ concepto: 'Facturas para la merienda' })).toBe('ocio')
    expect(idSugerido({ concepto: 'Pan para la casa' })).toBe('necesario')
    expect(idSugerido({ concepto: 'Compra de material para trabajo' })).toBe('trabajo')
  })

  it('reconoce el ocio como se escribe acá', () => {
    expect(idSugerido({ concepto: 'porque pintó' })).toBe('ocio')
    // v2.825.0: un cumpleaños familiar no es Ocio automático
    expect(idSugerido({ concepto: 'cosas para el cumple de Martín' })).toBe('variable')
    expect(idSugerido({ concepto: 'Pedidos Ya' })).toBe('ocio')
  })

  it('una compra grande es extraordinaria', () => {
    expect(idSugerido({ concepto: 'Heladera nueva' })).toBe('extraordinario')
    expect(idSugerido({ concepto: 'Pasajes a Bariloche' })).toBe('extraordinario')
  })

  it('lo financiero también', () => {
    expect(idSugerido({ concepto: 'Refinanciación del resumen' })).toBe('financiero')
    expect(idSugerido({ concepto: 'Cuota del préstamo' })).toBe('financiero')
  })

  it('CALLA cuando no sabe: sugerir cualquier cosa es peor que no sugerir', () => {
    expect(idSugerido({ concepto: 'asdasd' })).toBeNull()
    expect(idSugerido({})).toBeNull()
    expect(idSugerido({ concepto: '   ' })).toBeNull()
  })

  it('el concepto le gana al comercio: el comercio no sabe para qué compraste', () => {
    // "Candy Norte" es un kiosco (variable), pero lo que dice el concepto manda
    const r = idSugerido({ concepto: 'para el colegio', comercio: 'Candy Norte kiosco' })
    expect(r).toBe('variable')
  })

  it('si el concepto no dice nada, mira el comercio y la categoría', () => {
    // v2.481.0: antes daba 'variable' porque el importe cambia todos los
    // meses. El pedido lo corrigió: la nafta de todos los días es Necesario;
    // que el monto varíe no la vuelve un gasto ajustable.
    expect(idSugerido({ concepto: 'x', comercio: 'Shell', categoria: 'nafta' })).toBe('necesario')
  })
})

describe('pideFinalidad', () => {
  const gasto = (extra = {}) => ({ tipo: 'pago_debito', monto: 1000, ...extra })

  it('un gasto sí', () => {
    expect(pideFinalidad(gasto())).toBe(true)
    expect(pideFinalidad({ tipo: 'pago_tarjeta', monto: 1 })).toBe(true)
  })

  it('un ingreso no: no se hizo "para" nada', () => {
    expect(pideFinalidad({ tipo: 'transferencia_recibida', monto: 1 })).toBe(false)
  })

  it('una interna, una recarga, un ajuste y un rendimiento tampoco', () => {
    expect(pideFinalidad(gasto({ interna: true }))).toBe(false)
    expect(pideFinalidad(gasto({ recarga_id: 'r1' }))).toBe(false)
    expect(pideFinalidad(gasto({ ajuste_saldo: true }))).toBe(false)
    expect(pideFinalidad(gasto({ rendimiento: true }))).toBe(false)
    expect(pideFinalidad(null)).toBe(false)
  })
})
