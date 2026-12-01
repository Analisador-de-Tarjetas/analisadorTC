// v2.719.0: el conciliador del importador — niveles, alias, sobrantes y diferencia.
import { describe, it, expect } from 'vitest'
import { loLlamaAsi, conNombreDelResumen, queSeCompro,
  normalizarComercio, mismoComercio, armarCanon, tipoDeCargo, relacionConElResumen,
  clasificarRenglones, sobrantesDeLaApp, diferenciaPorGrupo, resumenDeConciliacion,
  lecturaDelImportador,
} from '../conciliadorResumen'

const MES = '2026-10'
// Un "cuotasDelGasto" de juguete: cada gasto dice en qué meses vence
const cuotasDe = (c) => (c._meses || []).map((m, i) => ({
  k: (c._k0 || 1) + i, n: Number(c.cuotas) || 1, mesVence: m,
  montoCuota: (Number(c.monto) || 0) / (Number(c.cuotas) || 1), comp: c,
}))
const g = (id, extra) => ({ id, tipo: 'pago_tarjeta', cuotas: 1, _meses: [MES], ...extra })

describe('nombres de comercio', () => {
  it('saca pasarelas, números y acentos, sin tocar el original', () => {
    expect(normalizarComercio('MERPAGO*NATURGYNOA')).toBe('naturgynoa')
    expect(normalizarComercio('Librería San Pablo 0231')).toBe('libreria san pablo')
  })
  it('EL PEDIDO: MERPAGO*NATURGYNOA, NATURGY NOA y Naturgy son el mismo', () => {
    expect(mismoComercio('MERPAGO*NATURGYNOA', 'Naturgy')).toBe('normalizado')
    expect(mismoComercio('NATURGY NOA', 'MERPAGO NATURGY')).toBe('normalizado')
    expect(mismoComercio('PAGO TIC', 'Recarga Brubank')).toBeNull()
  })
  it('un alias aprendido une nombres que no se parecen en nada', () => {
    const canon = armarCanon([{ nombre: 'Recarga Brubank', variantes: ['PAGO TIC'] }])
    expect(mismoComercio('PAGO TIC', 'Recarga Brubank', canon)).toBe('alias')
  })
  it('los ajustes del banco se nombran por lo que son', () => {
    expect(tipoDeCargo('INTERESES FINANCIACION')).toBe('Intereses')
    expect(tipoDeCargo('DB IVA $ 21%')).toBe('Impuestos')
    expect(tipoDeCargo('PERCEPCION AFIP')).toBe('Percepciones')
    expect(tipoDeCargo('COMISION MANTENIMIENTO')).toBe('Comisiones')
  })
})

describe('en qué resumen está un gasto', () => {
  it('este, anterior, futuro o ninguno', () => {
    expect(relacionConElResumen([{ mesVence: MES }], MES)).toBe('este')
    expect(relacionConElResumen([{ mesVence: '2026-08' }], MES)).toBe('anterior')
    expect(relacionConElResumen([{ mesVence: '2026-11' }], MES)).toBe('futuro')
    expect(relacionConElResumen([], MES)).toBe('sinResumen')
  })
})

describe('niveles de coincidencia', () => {
  const clasificar = (items, existentes, extra = {}) =>
    clasificarRenglones({ items, existentes, mesResumen: MES, cuotasDe, ...extra })

  it('🟢 fuerte: mismo comercio normalizado + plan + importe + este resumen → conciliado', () => {
    const [r] = clasificar([{ comercio: 'MERPAGO*NATURGYNOA', monto: 24827.42, cuotas: 1 }],
                           [g('n', { receptor: 'Naturgy', monto: 24827.42 })])
    expect(r).toMatchObject({ nivel: 'fuerte', estado: 'conciliado', porNombre: 'normalizado', relacion: 'este' })
  })

  it('🟢 una cuota que sigue: la MISMA obligación, no una compra nueva', () => {
    const [r] = clasificar([{ comercio: 'EASY TUCUMAN', monto: 64922.52, cuotas: 4, k: 3 }],
      [g('e', { receptor: 'EASY TUCUMAN', monto: 64922.52, cuotas: 4, _k0: 3, _meses: [MES, '2026-11'] })])
    expect(r.estado).toBe('conciliado')
  })

  it('🟡 probable: mismo importe y plan, otro nombre → revisión, no se importa', () => {
    const [r] = clasificar([{ comercio: 'PAGO TIC', monto: 57475, cuotas: 1 }],
                           [g('r', { receptor: 'Recarga Brubank', monto: 57475 })])
    expect(r).toMatchObject({ nivel: 'probable', estado: 'revision' })
    expect(r.motivo).toMatch(/Importe \+ plan/)
    expect(r.duda).toMatch(/otro nombre/)
  })

  it('🟡 probable por fecha, aunque la app lo tenga en otro resumen, y lo dice', () => {
    const [r] = clasificar([{ comercio: 'PAGO TIC', monto: 57475, cuotas: 1, fechaBanco: '2026-08-24' }],
      [g('r', { receptor: 'Recarga', monto: 57475, fecha: '2026-08-24', _meses: ['2026-09'] })])
    expect(r.estado).toBe('revision')
    expect(r.relacion).toBe('anterior')
    expect(r.duda).toMatch(/otro resumen/)
  })

  it('🔴 débil: solo el importe (otro plan) → NO es duplicado, queda pendiente', () => {
    const [r] = clasificar([{ comercio: 'X', monto: 60000, cuotas: 1 }],
      [g('y', { receptor: 'Y', monto: 60000, cuotas: 3, _meses: [MES] })])
    expect(r).toMatchObject({ nivel: 'debil', estado: 'pendiente' })
    expect(r.debiles.map(c => c.id)).toEqual(['y'])
  })

  it('⚠️ cada gasto de la app concilia UNA vez: dos kioscos iguales, uno queda pendiente', () => {
    const rs = clasificar([{ comercio: 'KIOSCO', monto: 5000, cuotas: 1 }, { comercio: 'KIOSCO', monto: 5000, cuotas: 1 }],
                          [g('k', { receptor: 'KIOSCO', monto: 5000 })])
    expect(rs.map(r => r.estado)).toEqual(['conciliado', 'pendiente'])
  })

  it('la decisión del usuario manda: "mismo" concilia, "distinto" deja pendiente, "ignorar" aparta', () => {
    const items = [{ comercio: 'PAGO TIC', monto: 57475, cuotas: 1 }, { comercio: 'A', monto: 1, cuotas: 1 }, { comercio: 'B', monto: 2, cuotas: 1 }]
    const ex = [g('r', { receptor: 'Recarga', monto: 57475 })]
    const rs = clasificar(items, ex, { decisiones: { 0: 'mismo', '0_comp': 'r', 1: 'distinto', 2: 'ignorar' } })
    expect(rs.map(r => r.estado)).toEqual(['conciliado', 'pendiente', 'ignorado'])
    expect(rs[0]).toMatchObject({ confirmado: true, motivo: 'Lo confirmaste vos' })
  })
})

describe('la diferencia, explicada', () => {
  const items = [
    { comercio: 'SUPER', monto: 10000, cuotas: 1 },
    { comercio: 'HELADERA', monto: 60000, cuotas: 6, k: 2 },
    { comercio: 'INTERESES', monto: 500, cuotas: 1, esCargo: true },
  ]
  const ex = [
    g('s', { receptor: 'SUPER', monto: 10000 }),
    g('h', { receptor: 'HELADERA', monto: 60000, cuotas: 6, _k0: 2, _meses: [MES] }),
    g('extra', { receptor: 'CARGADO DOS VECES', monto: 31454 }),   // la app de más
  ]
  const clas = clasificarRenglones({ items, existentes: ex, mesResumen: MES, cuotasDe })

  it('lo que la app tiene en este resumen y el banco no reclama', () => {
    const sob = sobrantesDeLaApp({ existentes: ex, clasificados: clas, mesResumen: MES, cuotasDe })
    expect(sob.map(s => s.comp.id)).toEqual(['extra'])
    expect(sob[0].montoCuota).toBe(31454)
  })

  it('por plan: la diferencia está en 1 pago, no en las cuotas', () => {
    const d = diferenciaPorGrupo({ items, seleccion: [false, false, true], existentes: ex, mesResumen: MES, cuotasDe })
    expect(d[0]).toMatchObject({ grupo: 1, dif: 31454 })
    expect(d.find(x => x.grupo === 6).dif).toBe(0)
    expect(d.find(x => x.grupo === 'cargo')).toMatchObject({ banco: 500, sel: 500, dif: 0 })
  })

  it('los números del bloque y la lectura, con los datos reales', () => {
    const res = resumenDeConciliacion({ clasificados: clas, items, seleccion: [false, false, true] })
    expect(res).toMatchObject({ total: 3, conciliados: { cant: 2, monto: 20000 }, pendientes: { cant: 1, monto: 500 } })
    const lectura = lecturaDelImportador({ resumen: res, diferencia: 31454,
      principal: { grupo: 1, dif: 31454 }, fmt: (n) => `$${n}` }).join(' ')
    expect(lectura).toMatch(/Analicé 3 movimientos/)
    expect(lectura).toMatch(/2 ya están conciliados/)
    expect(lectura).toMatch(/1 no tiene coincidencia/)
    expect(lectura).toMatch(/diferencia de \$31454, concentrada sobre todo en compras de 1 pago/)
  })
})

import { correccionDeImporte } from '../conciliadorResumen'

describe('v2.942.0: corregir el importe de tu gasto al del banco', () => {
  it('cuota del banco × cuotas del gasto; nada si ya coincide, si cambia el plan o si es un ticket', () => {
    const it_ = { comercio: 'MERPAGO*ELECTRONICAFL', cuotas: 12, monto: 116666.62 * 12 }
    const comp = { id: 'ml', monto: 116666.58 * 12, cuotas: 12 }
    expect(correccionDeImporte(it_, comp)).toEqual({ monto: 1399999.44, antes: 1399998.96, cuotaBanco: 116666.62,
      cuotaApp: 116666.58, dif: 0.04, cuotas: 12 })
    expect(correccionDeImporte(it_, { ...comp, monto: 1399999.44 })).toBeNull()
    expect(correccionDeImporte(it_, { ...comp, cuotas: 6 })).toBeNull()
    expect(correccionDeImporte(it_, { ...comp, _partesIds: ['a', 'b'] })).toBeNull()
    // 1 pago: el monto del renglón es el de la compra
    expect(correccionDeImporte({ comercio: 'X', monto: 1500 }, { id: 'x', monto: 1450, cuotas: 1 }))
      .toMatchObject({ monto: 1500, dif: 50 })
  })
})

import { anulacionesDelResumen, marcaDeAnulada } from '../conciliadorResumen'

describe('v2.944.0: 🚫 cuotas anuladas', () => {
  const EASY = { comercio: 'EASY TUCUMAN', cuotas: 4, k: 4, monto: 16230.63 * 4 }
  const OTRA = { comercio: 'GRISINO', cuotas: 6, k: 3, monto: 5776.35 * 6 }
  it('la devolución en "−" del mismo importe anula UNA cuota del mismo comercio (o de la misma cuota k/n)', () => {
    const a = anulacionesDelResumen([EASY, OTRA], { creditos: [{ comercio: 'EASY TUCUMAN', monto: 16230.63 }] })
    expect([...a.keys()]).toEqual([0])
    expect(a.get(0).motivo).toBe('credito')
    // otro nombre pero misma cuota 4/4
    expect(anulacionesDelResumen([EASY], { creditos: [{ comercio: 'DEVOLUCION', monto: 16230.63, cuota_actual: 4, cuotas_totales: 4 }] }).size).toBe(1)
    // mismo importe, otro comercio y sin cuota: no se adivina
    expect(anulacionesDelResumen([EASY], { creditos: [{ comercio: 'CARREFOUR', monto: 16230.63 }] }).size).toBe(0)
    // una devolución no anula dos cuotas
    expect(anulacionesDelResumen([EASY, { ...EASY }], { creditos: [{ comercio: 'EASY TUC', monto: 16230.63 }] }).size).toBe(1)
  })
  it('la marcada a mano se recuerda en la tarjeta y se reconoce el mes que viene', () => {
    const m = marcaDeAnulada(EASY)
    expect(m).toEqual({ comercio: 'EASY TUCUMAN', cuotas: 4, montoCuota: 16230.63 })
    const a = anulacionesDelResumen([EASY, OTRA], { recordadas: [m] })
    expect([...a.entries()]).toEqual([[0, { motivo: 'recordada', credito: null }]])
  })
})

// v2.947.0: "Es el mismo gasto" guardado en el gasto
describe('nombres_resumen', () => {
  const comp = { id: 'ml', monto: 82749, cuotas: 6, receptor: 'MERCADO LIBRE', nombres_resumen: ['MERPAGO*PIDEWEB'] }
  it('reconoce el nombre del banco aunque cambie la sucursal o el espaciado', () => {
    expect(loLlamaAsi(comp, 'MERPAGO*PIDEWEB')).toBe(true)
    expect(loLlamaAsi(comp, 'merpago * pideweb 01')).toBe(true)
    expect(loLlamaAsi(comp, 'MERPAGO*OTRA')).toBe(false)
  })
  it('suma el nombre una sola vez', () => {
    expect(conNombreDelResumen(comp, 'MERPAGO*PIDEWEB')).toBe(null)
    expect(conNombreDelResumen({}, 'X SA')).toEqual(['X SA'])
  })
  it('con el nombre confirmado, el renglón concilia solo (aunque el comercio sea otro)', () => {
    const [r] = clasificarRenglones({
      items: [{ comercio: 'MERPAGO*PIDEWEB', monto: 82749, cuotas: 6, k: 2 }],
      existentes: [comp], mesResumen: '2026-11', cuotasDe: () => [{ mesVence: '2026-11', k: 2 }],
    })
    expect(r.estado).toBe('conciliado')
    expect(r.porNombre).toBe('confirmado')
  })
  it('qué se compró: el concepto, o los ítems', () => {
    expect(queSeCompro({ concepto: ' Auriculares ' })).toBe('Auriculares')
    expect(queSeCompro({ items: [{ descripcion: 'Pan' }, { descripcion: 'Leche' }] })).toBe('Pan, Leche')
    expect(queSeCompro({})).toBe('')
  })
})
