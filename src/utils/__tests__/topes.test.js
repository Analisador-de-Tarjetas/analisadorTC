// v2.519.0: el tope de una categoría y el de su bloque.
//
// Ya hubo un intento de esto y se sacó (v2.297.0): "los topes nunca se usaron".
// El número no estaba mal; estaba en el lugar equivocado —una solapa aparte, y
// después de gastar—. Lo que se prueba acá es lo que hace la diferencia: el
// estado CON el gasto que se está por cargar, que es el que se muestra en el
// momento en que todavía se puede no hacerlo.
import { describe, it, expect } from 'vitest'
import { estadoDeTope, topesDelGasto, hayQueAvisar, textoDeTope,
         topeDeCategoria, topeDeBloque, UMBRAL_CERCA, ESTADOS, BANDAS, bandaDe,
         topeDelMes, topeEsDelMes, conTopeDelMes } from '../topes'

const money = (v) => `$${Number(v).toLocaleString('es-AR')}`

describe('sin tope puesto', () => {
  it('NO dice que vas bárbaro: dice que no hay tope', () => {
    // 0% sobre algo que nadie limitó es una respuesta inventada.
    const t = estadoDeTope({ gastado: 500000 })
    expect(t.hay).toBe(false)
    expect(t.pct).toBeNull()
    expect(t.restante).toBeNull()
  })

  it('un tope en cero o negativo es no tener tope', () => {
    expect(estadoDeTope({ tope: 0, gastado: 100 }).hay).toBe(false)
    expect(estadoDeTope({ tope: -5000, gastado: 100 }).hay).toBe(false)
  })

  it('igual devuelve el proyectado, para poder mostrar el total', () => {
    expect(estadoDeTope({ gastado: 100, sumando: 50 }).proyectado).toBe(150)
  })
})

describe('dónde vas', () => {
  const TOPE = { tope: 100000 }

  it('lejos del tope: verde', () => {
    const t = estadoDeTope({ ...TOPE, gastado: 30000 })
    expect(t.pct).toBe(30)
    expect(t.restante).toBe(70000)
    expect(t.estado.id).toBe('ok')
  })

  it('cerca del tope: amarillo', () => {
    expect(estadoDeTope({ ...TOPE, gastado: 85000 }).estado.id).toBe('cerca')
  })

  it('pasado de largo: rojo, y dice cuánto', () => {
    const t = estadoDeTope({ ...TOPE, gastado: 130000 })
    expect(t.estado.id).toBe('pasado')
    expect(t.exceso).toBe(30000)
    expect(t.restante).toBe(-30000)
  })

  it('justo en el tope ya es excedido: no queda nada', () => {
    expect(estadoDeTope({ ...TOPE, gastado: 100000 }).estado.id).toBe('excedido')
  })

  // v2.523.0: LAS CUATRO BANDAS. Pasarse por $500 no puede verse igual que
  // pasarse por $80.000: una se corrige el mes que viene y la otra ya se fue
  // de las manos.
  it('pasarse un poco (100-109%) es naranja, no rojo', () => {
    expect(estadoDeTope({ ...TOPE, gastado: 105000 }).estado.id).toBe('excedido')
    expect(estadoDeTope({ ...TOPE, gastado: 109000 }).estado.id).toBe('excedido')
  })

  it('del 110% para arriba sí es rojo', () => {
    expect(estadoDeTope({ ...TOPE, gastado: 110000 }).estado.id).toBe('pasado')
  })

  it('las cuatro bandas son las mismas en todas las pantallas', () => {
    expect(BANDAS.map(b => b.id)).toEqual(['ok', 'cerca', 'excedido', 'pasado'])
    expect([0, 79.9, 80, 99.9, 100, 109.9, 110, 500].map(p => bandaDe(p).id))
      .toEqual(['ok', 'ok', 'cerca', 'cerca', 'excedido', 'excedido', 'pasado', 'pasado'])
    // Cuatro tonos distintos: si dos bandas comparten color, la escala no
    // distingue nada.
    expect(new Set(BANDAS.map(b => b.tono)).size).toBe(4)
  })
})

describe('dónde vas CON EL GASTO QUE ESTÁS CARGANDO', () => {
  const TOPE = { tope: 100000 }

  it('EL CASO: venías bien y este te pasa', () => {
    const t = estadoDeTope({ ...TOPE, gastado: 70000, sumando: 40000 })
    expect(t.pct).toBe(70)              // dónde venías
    expect(t.pctConEste).toBe(110)      // dónde quedás
    expect(t.seExcedeConEste).toBe(true)
    expect(t.exceso).toBe(10000)
    expect(t.estado.id).toBe('pasado')
  })

  it('"este te deja justo": todavía no te pasás pero te comés lo que quedaba', () => {
    // Es el aviso más útil: venías cómodo y este gasto te deja al límite.
    // v2.523.0: dejó de ser un color propio (el semáforo tiene cuatro bandas y
    // ninguna es esta) y pasó a ser lo que siempre fue: un matiz del texto.
    const t = estadoDeTope({ ...TOPE, gastado: 60000, sumando: 30000 })
    expect(t.estado.id).toBe('cerca')
    expect(t.dejaJusto).toBe(true)
    expect(textoDeTope(t, money)).toContain('te deja justo')
    expect(t.pctConEste).toBe(90)
    expect(t.seExcedeConEste).toBe(false)
  })

  it('si YA venías cerca, el aviso es "cerca", no "te deja justo"', () => {
    // No fue este gasto el que te puso ahí, y decírselo así sería culparlo.
    const t = estadoDeTope({ ...TOPE, gastado: 85000, sumando: 1000 })
    expect(t.estado.id).toBe('cerca')
    expect(t.dejaJusto).toBe(false)
  })

  it('si ya estabas pasado, este no es "el que te pasó"', () => {
    const t = estadoDeTope({ ...TOPE, gastado: 130000, sumando: 5000 })
    expect(t.estado.id).toBe('pasado')
    expect(t.seExcedeConEste).toBe(false)   // ya estabas del otro lado
  })

  it('un gasto chico dentro del tope no dispara nada', () => {
    expect(estadoDeTope({ ...TOPE, gastado: 10000, sumando: 5000 }).estado.id).toBe('ok')
  })

  it('el umbral es el mismo para los dos lados', () => {
    expect(estadoDeTope({ ...TOPE, gastado: UMBRAL_CERCA * 1000 }).estado.id).toBe('cerca')
    expect(estadoDeTope({ ...TOPE, gastado: (UMBRAL_CERCA - 1) * 1000 }).estado.id).toBe('ok')
  })
})

describe('la categoría y el bloque, por separado', () => {
  const CAT = { value: 'antojos', nombre: 'Antojos', tope: 20000 }
  const BLOQUE = { id: 'ocio', nombre: 'Ocio', tope: 200000 }

  it('el tope del bloque NO es la suma de los de adentro', () => {
    // Podés ponerle tope al bloque sin ponerle a ninguna categoría, y al revés.
    const t = topesDelGasto({
      categoria: CAT, bloque: BLOQUE,
      gastadoCategoria: 17000, gastadoBloque: 100000, monto: 5000,
    })
    expect(t.categoria.estado.id).toBe('pasado')   // se pasa la categoría
    expect(t.bloque.estado.id).toBe('ok')          // el bloque va cómodo
  })

  it('una categoría sin tope adentro de un bloque con tope igual avisa', () => {
    const t = topesDelGasto({
      categoria: { value: 'x' }, bloque: BLOQUE, gastadoBloque: 195000, monto: 10000 })
    expect(t.categoria.hay).toBe(false)
    expect(t.bloque.estado.id).toBe('excedido')
    expect(hayQueAvisar(t)).toBe(true)
  })

  it('sin ningún tope no hay nada que avisar', () => {
    expect(hayQueAvisar(topesDelGasto({ categoria: { value: 'x' }, monto: 999999 }))).toBe(false)
  })

  it('lo que está en verde no interrumpe', () => {
    const t = topesDelGasto({ categoria: CAT, gastadoCategoria: 1000, monto: 1000 })
    expect(hayQueAvisar(t)).toBe(false)
  })

  it('lee el tope de donde está guardado', () => {
    expect(topeDeCategoria(CAT)).toBe(20000)
    expect(topeDeBloque(BLOQUE)).toBe(200000)
    expect(topeDeCategoria(null)).toBe(0)
    expect(topeDeBloque({})).toBe(0)
  })
})

describe('lo que se lee arriba de la barra', () => {
  it('avisa que ESTE gasto te pasa, con el número', () => {
    const t = estadoDeTope({ tope: 100000, gastado: 70000, sumando: 40000 })
    expect(textoDeTope(t, money)).toContain('Con este te pasás')
    expect(textoDeTope(t, money)).toContain('$10.000')
  })

  it('si ya estabas pasado, no le echa la culpa al gasto nuevo', () => {
    const t = estadoDeTope({ tope: 100000, gastado: 130000, sumando: 1000 })
    expect(textoDeTope(t, money)).toContain('Ya te pasaste')
  })

  it('adentro del tope dice cuánto queda', () => {
    const t = estadoDeTope({ tope: 100000, gastado: 30000, sumando: 10000 })
    expect(textoDeTope(t, money)).toContain('te quedan')
    expect(textoDeTope(t, money)).toContain('$60.000')
  })

  it('sin cargar nada habla de dónde vas, no de "este"', () => {
    const t = estadoDeTope({ tope: 100000, gastado: 30000 })
    expect(textoDeTope(t, money)).toContain('Vas 30%')
    expect(textoDeTope(t, money)).not.toContain('Con este')
  })

  it('sin tope no dice nada', () => {
    expect(textoDeTope(estadoDeTope({ gastado: 5000 }))).toBe('')
  })

  it('cada estado tiene texto además de color', () => {
    // El color no puede ser el único que sabe el dato.
    Object.values(ESTADOS).forEach(e => expect(e.label).not.toBe(''))
  })
})

// ═══ v2.520.0: EL TOPE ES DE UN MES ═══
//
// "Los topes tienen que ser por mes y no generales." Diciembre no es marzo.
// Pero pedir el número mes a mes es lo que hizo fracasar el primer intento
// (v2.297.0), así que son dos cosas: el de ESE mes y el de todos los demás.
describe('el tope de un mes', () => {
  it('manda el del mes por sobre el de siempre', () => {
    const cat = { tope: 150000, topes: { '2026-12': 300000 } }
    expect(topeDelMes(cat, '2026-12')).toBe(300000)
    expect(topeDelMes(cat, '2026-11')).toBe(150000)
  })

  it('sin tope del mes cae en el de siempre, que es lo que lo mantiene vivo', () => {
    // Sin esto habría que cargar el número todos los meses: exactamente lo que
    // hizo que nadie usara la versión anterior.
    expect(topeDelMes({ tope: 150000 }, '2027-05')).toBe(150000)
  })

  it('un CERO guardado a propósito es "este mes sin tope", no "falta el dato"', () => {
    const cat = { tope: 150000, topes: { '2026-01': 0 } }
    expect(topeDelMes(cat, '2026-01')).toBe(0)
    expect(topeDelMes(cat, '2026-02')).toBe(150000)
  })

  it('sin nada, no hay tope', () => {
    expect(topeDelMes({}, '2026-09')).toBe(0)
    expect(topeDelMes(null, '2026-09')).toBe(0)
  })

  it('sabe decir si el tope de este mes es propio o heredado', () => {
    const cat = { tope: 150000, topes: { '2026-12': 300000 } }
    expect(topeEsDelMes(cat, '2026-12')).toBe(true)
    expect(topeEsDelMes(cat, '2026-11')).toBe(false)
  })

  it('poner el tope de un mes no toca los otros', () => {
    const cat = { topes: { '2026-11': 100000 } }
    const n = conTopeDelMes(cat, '2026-12', 300000)
    expect(n).toEqual({ '2026-11': 100000, '2026-12': 300000 })
  })

  it('vaciarlo saca el de ese mes y vuelve al de siempre', () => {
    const cat = { tope: 150000, topes: { '2026-12': 300000 } }
    const n = conTopeDelMes(cat, '2026-12', '')
    expect(n['2026-12']).toBeUndefined()
    expect(topeDelMes({ ...cat, topes: n }, '2026-12')).toBe(150000)
  })

  it('el estado del gasto usa el tope DE ESE MES', () => {
    const cat = { value: 'antojos', tope: 20000, topes: { '2026-12': 80000 } }
    const enDiciembre = topesDelGasto({ categoria: cat, gastadoCategoria: 30000,
                                        monto: 5000, mes: '2026-12' })
    const enNoviembre = topesDelGasto({ categoria: cat, gastadoCategoria: 30000,
                                        monto: 5000, mes: '2026-11' })
    expect(enDiciembre.categoria.estado.id).toBe('ok')
    expect(enNoviembre.categoria.estado.id).toBe('pasado')
  })
})
