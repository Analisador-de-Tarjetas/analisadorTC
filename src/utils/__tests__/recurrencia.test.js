// v2.546.0: LA TERCERA DIMENSIÓN — ¿este gasto se repite?
//
// "Quiero agregar una característica independiente llamada comportamiento del
// gasto… No quiero que esto reemplace la finalidad. RECURRENCIA ≠ FINALIDAD."
import { describe, it, expect } from 'vitest'
import {
  sugerirRecurrencia, recordarDelComercio, gastosRecurrentes, compromisoMensual,
  pideRecurrencia, claveComercio,
} from '../recurrencia'
import { seRepite, labelRecurrencia, normalizarRecurrencia } from '../../data/recurrencia'
import { sugerirDebitoAutomatico } from '../recurrencia'

const gasto = (extra = {}) => ({
  id: `m${Math.random()}`, tipo: 'pago_debito', monto: 3490, fecha: '2026-09-05',
  receptor: 'MELI+', ...extra,
})

describe('la dimensión', () => {
  it('el comportamiento no dice nada de la finalidad', () => {
    // Netflix y el colegio son los dos recurrentes y no tienen nada que ver.
    expect(seRepite('recurrente')).toBe(true)
    expect(seRepite('periodico')).toBe(true)
    expect(seRepite('unico')).toBe(false)
    expect(labelRecurrencia('recurrente')).toBe('🔄 Recurrente')
  })

  // ─── v2.547.0 ───
  it('"AUTOMÁTICO" YA NO ES UN COMPORTAMIENTO: es cómo se cobra', () => {
    // Estaba como cuarta opción y era un error de modelo. Lo guardado con el
    // valor viejo se lee como recurrente, que es lo que quiso decir.
    expect(normalizarRecurrencia('automatico')).toBe('recurrente')
    expect(labelRecurrencia('automatico')).toBe('🔄 Recurrente')
    expect(seRepite('automatico')).toBe(true)
  })

  it('la pregunta se le hace a los gastos, no a un traspaso ni a un rendimiento', () => {
    expect(pideRecurrencia(gasto())).toBe(true)
    expect(pideRecurrencia(gasto({ interna: true }))).toBe(false)
    expect(pideRecurrencia(gasto({ rendimiento: true }))).toBe(false)
    expect(pideRecurrencia({ tipo: 'transferencia_recibida' })).toBe(false)
  })

  it('el comercio se reconoce aunque el banco lo escriba distinto', () => {
    expect(claveComercio('MERPAGO*NETFLIX')).toBe(claveComercio('Netflix'))
    expect(claveComercio('MERCADOPAGO*KIOSCO  LA ESQUINA')).toBe('kiosco la esquina')
  })
})

describe('sugerirRecurrencia', () => {
  it('EL APRENDIZAJE: lo que ya marcaste dos veces manda sobre todo lo demás', () => {
    const historial = [
      gasto({ id: 'a', fecha: '2026-07-05', recurrencia: 'recurrente', finalidad: 'ocio' }),
      gasto({ id: 'b', fecha: '2026-08-05', recurrencia: 'recurrente', finalidad: 'ocio' }),
    ]
    const s = sugerirRecurrencia({ comercio: 'MELI+', comprobantes: historial })
    expect(s.id).toBe('recurrente')
    expect(s.confianza).toBe('alta')
    expect(s.aprendido).toBe(true)
    expect(s.motivo).toMatch(/2 veces/)
  })

  it('el débito automático dice que VUELVE, pero no es el comportamiento', () => {
    // Nadie pone en automático algo que pasa una sola vez: la propuesta es
    // "recurrente". Cómo se cobra tiene su propio control.
    const s = sugerirRecurrencia({ comercio: 'OSDE', debitoAutomatico: true })
    // v2.580.0: lo que se debita solo vuelve con un ciclo fijo → periódico
    expect(s.id).toBe('periodico')
    expect(s.confianza).toBe('alta')
  })

  // ⚠️ v2.578.0: se repite porque vuelve SIEMPRE IGUAL, no porque aparezca.
  // El motivo ahora dice cuál es la evidencia, que es lo que permite discutirla.
  // ⚠️ v2.580.0: vuelve con RITMO → es periódico, no solo recurrente.
  it('un comercio que vuelve cada mes, por lo mismo, es PERIÓDICO', () => {
    const historial = ['2026-06-10', '2026-07-10', '2026-08-10']
      .map((f, i) => gasto({ id: `x${i}`, fecha: f, receptor: 'PELUQUERIA ANA' }))
    const s = sugerirRecurrencia({ comercio: 'PELUQUERIA ANA', comprobantes: historial })
    expect(s.id).toBe('periodico')
    expect(s.confianza).toBe('alta')
    expect(s.motivo).toMatch(/vuelve cada 3[01] dias|vuelve cada 3[01] días/)
    expect(s.motivo).toMatch(/importe parecido/)
  })

  // ⚠️ v2.580.0: ESTA PRUEBA SE DIO VUELTA, y el cambio es el punto.
  //
  // La v2.578.0 decía que la fiambrería NO era recurrente —era "única"— porque
  // ni el importe ni el intervalo se repetían. Estaba mal puesta la línea:
  // aparecer seguido SÍ es un gasto habitual aunque cambien el importe, la
  // fecha y cada cuánto. Lo que la evidencia separa es recurrente de
  // PERIÓDICO, no recurrente de único.
  it('un comercio al que vas seguido, con compras distintas, es RECURRENTE (no periódico)', () => {
    const historial = [
      gasto({ id: 'f1', fecha: '2026-06-03', receptor: 'HERRERA FIAMBRERIA', monto: 2500,  concepto: 'CHOCOLATE' }),
      gasto({ id: 'f2', fecha: '2026-06-28', receptor: 'HERRERA FIAMBRERIA', monto: 18000, concepto: 'FIAMBRE PARA LA SEMANA' }),
      gasto({ id: 'f3', fecha: '2026-07-01', receptor: 'HERRERA FIAMBRERIA', monto: 4200,  concepto: 'SANGUCHE' }),
      gasto({ id: 'f4', fecha: '2026-08-19', receptor: 'HERRERA FIAMBRERIA', monto: 31000, concepto: 'PICADA' }),
    ]
    const s = sugerirRecurrencia({ comercio: 'HERRERA FIAMBRERIA', comprobantes: historial })
    expect(s.id).toBe('recurrente')
    expect(s.motivo).toMatch(/ni con un ritmo fijo/)
  })

  it('reconoce una suscripción por el nombre — pero NO le pone finalidad', () => {
    const s = sugerirRecurrencia({ comercio: 'NETFLIX.COM' })
    // v2.580.0: una suscripción se cobra en un ciclo fijo → periódico
    expect(s.id).toBe('periodico')
    expect(s).not.toHaveProperty('finalidad')
    // Y lo dice, porque es justo el error que hay que evitar
    expect(s.motivo).toMatch(/la finalidad la elegís vos/i)
  })

  it('SI NO SABE, LO DICE: no inventa una recurrencia', () => {
    const s = sugerirRecurrencia({ comercio: 'ROTISERIA DON JOSE' })
    expect(s.id).toBeNull()
    expect(s.motivo).toMatch(/No hay historial/)
  })

  it('el pago de un servicio del hogar vuelve en un ciclo previsible', () => {
    const s = sugerirRecurrencia({ comercio: 'EDET', servicio: { nombre: 'Luz' } })
    expect(s.id).toBe('periodico')
    // Y si además es débito automático, el comportamiento sigue siendo el
    // mismo: lo que cambia es cómo se cobra, que tiene su propio control.
    const auto = sugerirRecurrencia({ comercio: 'EDET', servicio: { nombre: 'Luz', debitoAutomatico: true } })
    expect(auto.id).toBe('periodico')
  })

  it('al editar un movimiento no se aprende de sí mismo', () => {
    const yo = gasto({ id: 'yo', recurrencia: 'unico' })
    const s = sugerirRecurrencia({ comercio: 'MELI+', comprobantes: [yo], excluirId: 'yo' })
    expect(s.id).toBe('periodico')   // por el nombre (suscripción), no por sí mismo
  })
})

describe('recordarDelComercio', () => {
  it('trae lo que más veces elegiste, para finalidad y para recurrencia', () => {
    const h = [
      gasto({ id: 'a', fecha: '2026-06-05', recurrencia: 'recurrente', finalidad: 'ocio' }),
      gasto({ id: 'b', fecha: '2026-07-05', recurrencia: 'recurrente', finalidad: 'ocio' }),
      gasto({ id: 'c', fecha: '2026-08-05', recurrencia: 'unico', finalidad: 'necesario' }),
    ]
    const m = recordarDelComercio(h, 'MELI+')
    expect(m.veces).toBe(3)
    expect(m.meses).toBe(3)
    expect(m.recurrencia).toBe('recurrente')
    expect(m.vecesRecurrencia).toBe(2)
    expect(m.finalidad).toBe('ocio')
  })

  it('sin comercio no recuerda nada (y no revienta)', () => {
    expect(recordarDelComercio([], '').veces).toBe(0)
    expect(recordarDelComercio(null, 'MELI+').veces).toBe(0)
  })
})

describe('el análisis', () => {
  const MES = '2026-09'
  const COMPS = [
    gasto({ id: '1', receptor: 'MELI+',   monto: 3490,  recurrencia: 'recurrente', finalidad: 'ocio',
            debito_automatico: true }),
    gasto({ id: '2', receptor: 'NETFLIX', monto: 7000,  recurrencia: 'recurrente', finalidad: 'ocio',
            debito_automatico: true }),
    gasto({ id: '3', receptor: 'INTERNET', monto: 40000, recurrencia: 'recurrente', finalidad: 'necesario' }),
    gasto({ id: '4', receptor: 'MOSTAZA', monto: 25000, recurrencia: 'unico', finalidad: 'ocio' }),
    gasto({ id: '5', receptor: 'VIEJO',   monto: 9999,  recurrencia: 'recurrente', fecha: '2026-08-01' }),
  ]

  it('EL PEDIDO: cuánto se repite por mes, separado por finalidad', () => {
    const r = gastosRecurrentes(COMPS, MES)
    expect(r.total).toBe(50490)                 // 3.490 + 7.000 + 40.000
    expect(r.cantidad).toBe(3)
    expect(r.porFinalidad.ocio.total).toBe(10490)
    expect(r.porFinalidad.necesario.total).toBe(40000)
    // v2.547.0: los que salen solos se cuentan por CÓMO SE COBRAN, no por su
    // comportamiento: internet es recurrente y lo paga él.
    expect(r.automatico.total).toBe(10490)
  })

  it('NO SUMAR DOS VECES: una compra en cuotas no cuenta como gasto recurrente', () => {
    // Su cuota ya está en el compromiso de tarjetas.
    const conCuotas = [...COMPS, gasto({
      id: '6', tipo: 'pago_tarjeta', cuotas: 12, monto: 1200000, recurrencia: 'recurrente' })]
    expect(gastosRecurrentes(conCuotas, MES).total).toBe(50490)
  })

  it('el compromiso del mes suma recurrentes + cuotas, y el automático NO es un tercer sumando', () => {
    const c = compromisoMensual(COMPS, MES, 650000)
    expect(c.recurrente).toBe(50490)
    expect(c.cuotas).toBe(650000)
    expect(c.total).toBe(700490)                // y NO 710.980
    expect(c.automatico).toBe(10490)
    expect(c.ocioRecurrente).toBe(10490)
    expect(c.pctCuotas).toBe(93)
  })

  it('sin nada cargado da cero, no NaN', () => {
    expect(compromisoMensual([], MES, 0)).toMatchObject({ total: 0, recurrente: 0, cuotas: 0 })
  })
})

// ─── v2.546.0: el aprendizaje, del lado de la finalidad ───
import { sugerirFinalidadConHistorial } from '../finalidad'

describe('la finalidad aprendida del historial', () => {
  const dosVeces = [
    gasto({ id: 'a', fecha: '2026-07-05', finalidad: 'ocio' }),
    gasto({ id: 'b', fecha: '2026-08-05', finalidad: 'ocio' }),
  ]

  // ⚠️ v2.576.0: ESTA PRUEBA SE DIO VUELTA, y el cambio es el punto.
  //
  // Decía "lo que marcaste dos veces GANA sobre el diccionario", y el código
  // salía por el historial antes de leer el concepto. Con eso, un movimiento
  // con el concepto escrito recibía la finalidad del promedio del local.
  // La regla nueva: el contexto actual manda, el historial ayuda.
  it('sin concepto, el historial decide — pero nunca con confianza alta', () => {
    const s = sugerirFinalidadConHistorial({ comercio: 'MELI+', comprobantes: dosVeces })
    expect(s.id).toBe('ocio')
    expect(s.confianza).toBe('media')      // antes era 'alta'
    expect(s.motivo).toMatch(/usos distintos/)
  })

  it('con concepto claro, el historial NO lo pisa aunque haya votado dos veces', () => {
    const s = sugerirFinalidadConHistorial({
      comercio: 'MELI+', concepto: 'remedios para la nena', comprobantes: dosVeces })
    expect(s.id).toBe('necesario')
    expect(s.confianza).toBe('alta')
  })

  it('y cuando el historial dice otra cosa, lo dice en vez de callarlo', () => {
    const s = sugerirFinalidadConHistorial({
      comercio: 'MELI+', concepto: 'remedios para la nena', comprobantes: dosVeces })
    expect(s.discrepa).toBe('ocio')
    expect(s.motivo).toMatch(/venías marcando/)
  })

  it('una sola vez no pisa al diccionario, pero desempata cuando no sabe nada', () => {
    const unaVez = [gasto({ id: 'a', receptor: 'KIOSCO PEPE', finalidad: 'ocio' })]
    const s = sugerirFinalidadConHistorial({ comercio: 'KIOSCO PEPE', comprobantes: unaVez })
    expect(s.id).toBe(null)               // una sola vez ya no alcanza sin concepto
    // Pero con un concepto claro, manda el concepto
    const conConcepto = sugerirFinalidadConHistorial({
      comercio: 'KIOSCO PEPE', concepto: 'remedios de la nena', comprobantes: unaVez })
    expect(conConcepto.id).toBe('necesario')
  })

  it('sin historial se comporta igual que antes', () => {
    const s = sugerirFinalidadConHistorial({ concepto: 'Regalo cumpleaños', comprobantes: [] })
    expect(s.id).toBe('variable')   // v2.825.0: regalo de cumpleaños → Variable
  })
})

// ─── v2.547.0: la modalidad de pago, que es OTRA pregunta ───
describe('sugerirDebitoAutomatico', () => {
  it('EL PEDIDO: recurrencia y débito son independientes', () => {
    // Internet y MELI+ son los dos recurrentes; solo uno se debita.
    // v2.580.0: los dos son PERIÓDICOS (vuelven en un ciclo fijo) y solo uno
    // se debita solo. Es el ejemplo de §15: las dimensiones no son excluyentes.
    const internet = { comercio: 'INTERNET FIBERTEL' }
    expect(sugerirRecurrencia(internet).id).toBe('periodico')
    expect(sugerirDebitoAutomatico(internet).si).toBe(false)

    const meli = { comercio: 'MELI+' }
    expect(sugerirRecurrencia(meli).id).toBe('periodico')
    expect(sugerirDebitoAutomatico(meli).si).toBe(true)
  })

  it('se acuerda de cómo salió antes en ese comercio', () => {
    const h = [gasto({ id: 'a', receptor: 'OSDE', debito_automatico: true })]
    expect(sugerirDebitoAutomatico({ comercio: 'OSDE', comprobantes: h }).si).toBe(true)
    expect(sugerirDebitoAutomatico({ comercio: 'VERDULERIA', comprobantes: h }).si).toBe(false)
  })

  it('y del servicio del hogar, si está marcado como automático', () => {
    const s = sugerirDebitoAutomatico({ comercio: 'EDET', servicio: { debitoAutomatico: true } })
    expect(s.si).toBe(true)
    expect(s.motivo).toMatch(/servicio del hogar/)
  })
})

describe('lo guardado con el modelo viejo', () => {
  it('un movimiento marcado "automatico" sigue contando como recurrente', () => {
    // La v2.546.0 duró unas horas, pero lo que se haya clasificado con ella no
    // se puede perder ni contar mal.
    const viejo = [gasto({ id: 'v', recurrencia: 'automatico', finalidad: 'ocio', monto: 3490 })]
    const r = gastosRecurrentes(viejo, '2026-09')
    expect(r.total).toBe(3490)
    expect(r.cantidad).toBe(1)
    // Y no cuenta como débito automático, porque eso ahora es del pago
    expect(r.automatico.total).toBe(0)
  })
})

// ─── v2.548.0: los mismos gastos, juntos ───
import { agruparPorComercio } from '../recurrencia'

describe('agruparPorComercio', () => {
  const M = [
    { id: '1', receptor: 'Mostaza', monto: 51290 },
    { id: '2', receptor: 'MOSTAZA', monto: 23800 },
    { id: '3', receptor: 'MERPAGO*MOSTAZA', monto: 10000 },
    { id: '4', receptor: 'LENO', monto: 31249 },
  ]

  it('EL PEDIDO: junta los que son el mismo comercio aunque estén escritos distinto', () => {
    const g = agruparPorComercio(M)
    expect(g).toHaveLength(2)
    expect(g[0].cant).toBe(3)
    expect(g[0].total).toBe(85090)
    expect(g[0].promedio).toBeCloseTo(28363.33, 2)
  })

  it('y avisa cuántas formas distintas del nombre encontró, para poder unificarlas', () => {
    const [mostaza] = agruparPorComercio(M)
    expect(mostaza.nombres.map(n => n.texto).sort())
      .toEqual(['MERPAGO*MOSTAZA', 'MOSTAZA', 'Mostaza'])
    // El que se muestra es el más usado; a igual cantidad, el más largo
    expect(mostaza.nombre).toBe('MERPAGO*MOSTAZA')
  })

  it('van de mayor a menor plata: primero lo que explica el número', () => {
    expect(agruparPorComercio(M).map(g => g.nombre.toUpperCase())[0]).toContain('MOSTAZA')
  })

  it('respeta el nombre que vos le pusiste (`nombre_real`)', () => {
    const g = agruparPorComercio([
      { id: 'a', receptor: 'MERPAGO*KIOSCO 24', nombre_real: 'Kiosco de la esquina', monto: 100 },
      { id: 'b', receptor: 'OTRA COSA', nombre_real: 'Kiosco de la esquina', monto: 200 },
    ])
    expect(g).toHaveLength(1)
    expect(g[0].nombre).toBe('Kiosco de la esquina')
  })

  it('usa `_valor` cuando viene (los montos ya ajustados de una vista)', () => {
    expect(agruparPorComercio([{ id: 'x', receptor: 'A', monto: 100, _valor: 999 }])[0].total).toBe(999)
  })

  it('sin movimientos no inventa grupos', () => {
    expect(agruparPorComercio([])).toEqual([])
    expect(agruparPorComercio(null)).toEqual([])
  })
})
