// v2.862.0: 📊 Evolución de Un Pago — el cálculo sobre la fuente de tarjetas.
// La fuente es el grupo "1 pago / contado" de Movimientos de tarjeta, por mes
// del RESUMEN; la clasificación es propia del análisis y no toca movimientos.
import { describe, it, expect } from 'vitest'
import { comprasUnPagoDeTarjetas, claseDeMovimientoTarjeta } from '../consumosTarjeta'
import {
  comprasUnPago, esMesParcial, periodosDelAlcance, mesesDelRango, resumenDePeriodo, compararPeriodos, serieMensual,
  enQueSeGasto, ordenarGasto, sugerirClasificacion, estadoClasificacion, CLAVE_PENDIENTE,
  filtrarCompras, controlDeConciliacion, primerMesConDatos, opcionesDeClasificacion, filasCsvUnPago,
} from '../unPago'

// Cierre el 20 (del mes anterior al del resumen): una compra del 10/07 la cobra
// el resumen de AGOSTO; una del 25/07, el de SEPTIEMBRE.
const VISA = { id: 'tv', tipo: 'tarjeta_credito', nombre: 'VISA', diaCierre: 20, diaVencimiento: 10 }
const MASTER = { id: 'tm', tipo: 'tarjeta_credito', nombre: 'MASTER', diaCierre: 20, diaVencimiento: 10 }
const TARJETAS = [VISA, MASTER]
const compra = (id, fecha, monto, extra = {}) => ({
  id, tipo: 'pago_tarjeta', cuenta_origen_id: 'tv', cuotas: 1, monto, fecha, receptor: `COMERCIO ${id}`, categoria: 'supermercado', ...extra })
const ACTUAL = '2026-10', HOY = '2026-10-10'
const esParcial = (m) => esMesParcial(m, { mesActual: ACTUAL, hoy: HOY, tarjetas: TARJETAS })
// para probar la serie con octubre todavía abierto (lo que decide QUÉ mes es parcial se prueba arriba)
const octubreAbierto = (m) => m >= ACTUAL

describe('🧾 la fuente: el grupo 1 pago / contado de Movimientos de tarjeta', () => {
  const COMPS = [
    compra('a', '2026-07-10', 1000),                                       // → resumen de agosto
    compra('b', '2026-07-25', 2000),                                       // después del cierre → septiembre
    compra('sc', '2026-07-11', 500, { cuotas: undefined, categoria: '' }), // sin cuotas ni categoría: 1 pago, cuenta igual
    compra('ter', '2026-07-12', 700, { de_tercero: true, tercero: 'Ana' }), // de otro: el banco la cobra igual
    compra('int', '2026-07-12', 300, { interna: true, categoria: 'interno' }),
    compra('q', '2026-07-12', 6000, { cuotas: 6 }),                        // cuotas: no
    compra('z', '2026-07-13', 900, { cuotas: 3, plan_z_en: 3 }),           // pasada a Plan Z: va con las de 3
    compra('rc', '2026-07-14', 104500, { recarga_id: 'R', recarga_rol: 'cargo_tarjeta', interna: true }),
    compra('cargo', '2026-07-14', 50, { receptor: 'INTERESES FINANCIEROS' }),
    compra('flex', '2026-07-14', 9000, { refinanciacion: true }),
    compra('ya', '2026-07-15', 400, { cuotas_pagas: 1 }),                  // ya paga: sin resumen
    compra('pasa', '2026-07-16', 800, { pasa_al_siguiente: true }),        // ⏭️ → septiembre
    compra('mc', '2026-07-17', 600, { cuenta_origen_id: 'tm' }),
    { id: 'pago', tipo: 'transferencia_enviada', pago_resumen_tarjeta: true, interna: true, monto: 99999,
      fecha: '2026-08-05', cuenta_origen_id: 'c1', cuenta_destino_id: 'tv' },
    { id: 'cr', tipo: 'transferencia_recibida', monto: 100, fecha: '2026-08-06', cuenta_destino_id: 'tv' },
    compra('otra', '2026-07-10', 5000, { cuenta_origen_id: 'debito_x' }),  // no es una tarjeta
  ]
  const items = comprasUnPagoDeTarjetas(COMPS, { tarjetas: TARJETAS })
  const ids = items.map(x => x.id).sort()

  it('entran las compras de clase compra en 1 pago, con o sin categoría, de terceros también', () => {
    expect(ids).toEqual(['a', 'b', 'int', 'mc', 'pasa', 'sc', 'ter'])
  })
  it('no entran cuotas, Plan Z, recargas, cargos, FLEX, pagos, créditos ni lo ya pago', () => {
    ;['q', 'z', 'rc', 'cargo', 'flex', 'pago', 'cr', 'ya', 'otra'].forEach(id => expect(ids).not.toContain(id))
  })
  it('el mes es el del RESUMEN (como el tile), no el de la fecha de compra', () => {
    const mes = Object.fromEntries(items.map(x => [x.id, x.mes]))
    expect(mes).toMatchObject({ a: '2026-08', b: '2026-09', pasa: '2026-09' })
  })
  it('cada compra una sola vez, aunque el mismo documento llegue dos veces', () => {
    expect(comprasUnPagoDeTarjetas([COMPS[0], COMPS[0]], { tarjetas: TARJETAS })).toHaveLength(1)
  })
  it('el filtro de tarjeta', () => {
    expect(comprasUnPagoDeTarjetas(COMPS, { tarjetas: TARJETAS, tarjetaId: 'tm' }).map(x => x.id)).toEqual(['mc'])
  })
  it('la clase es la misma de la pantalla de tarjetas', () => {
    const t = new Set(['tv'])
    expect(claseDeMovimientoTarjeta(COMPS.find(c => c.id === 'pago'), t)).toBe('pago')
    expect(claseDeMovimientoTarjeta(COMPS.find(c => c.id === 'cr'), t)).toBe('credito')
    expect(claseDeMovimientoTarjeta(COMPS.find(c => c.id === 'rc'), t)).toBe('recarga')
    expect(claseDeMovimientoTarjeta(COMPS.find(c => c.id === 'flex'), t)).toBe('refi')
  })
})

describe('meses parciales y períodos completos', () => {
  // v2.959.0: lo decide el CIERRE, no el calendario. Hoy 10/10, cierre el 20: el
  // resumen de octubre cerró el 20/09 (cerrado aunque octubre siga); el de
  // noviembre cierra el 20/10 (abierto).
  it('un resumen es parcial si alguna tarjeta todavía no lo cerró; el del mes en curso puede estar cerrado', () => {
    expect(esParcial('2026-10')).toBe(false)
    expect(esParcial('2026-11')).toBe(true)
    expect(esParcial('2026-12')).toBe(true)
    expect(esParcial('2026-09')).toBe(false)
    // sin fechas de cierre, el mes en curso y los que vienen se toman como abiertos
    expect(esMesParcial('2026-10', { mesActual: ACTUAL, hoy: HOY, tarjetas: [] })).toBe(true)
    expect(esMesParcial('2026-09', { mesActual: ACTUAL, hoy: HOY, tarjetas: [] })).toBe(false)
    const corrida = { ...VISA, fechasResumenOverride: { '2026-09': { cierre: '2026-10-15' } } }
    expect(esMesParcial('2026-09', { mesActual: ACTUAL, hoy: HOY, tarjetas: [corrida] })).toBe(true)
  })
  it('3 vs 3, 6 vs 6, 12 vs 12 y Todo: meses completos, el mismo largo de cada lado', () => {
    expect(periodosDelAlcance('3m', ACTUAL, null)).toMatchObject({ ref: { desde: '2026-04', hasta: '2026-06' }, act: { desde: '2026-07', hasta: '2026-09' } })
    const p12 = periodosDelAlcance('12m', ACTUAL, null)
    expect(mesesDelRango(p12.act.desde, p12.act.hasta)).toHaveLength(12)
    expect(periodosDelAlcance('todo', ACTUAL, '2026-03')).toMatchObject({ ref: { desde: '2026-04' }, act: { hasta: '2026-09' } })
  })
  it('v2.905.0: mes vs mes — el último completo contra el anterior, o el mes elegido (nunca el parcial)', () => {
    expect(periodosDelAlcance('1m', ACTUAL, null)).toMatchObject({ ref: { desde: '2026-08', hasta: '2026-08' }, act: { desde: '2026-09', hasta: '2026-09' }, meses: 1 })
    expect(periodosDelAlcance('1m', ACTUAL, null, { mes: '2026-07' })).toMatchObject({ ref: { desde: '2026-06' }, act: { desde: '2026-07', hasta: '2026-07' } })
    expect(periodosDelAlcance('1m', ACTUAL, null, { mes: ACTUAL }).act.hasta).toBe('2026-09')
  })
})

describe('📈 los números del mes y del período (los casos de las capturas)', () => {
  // julio $1.521.646,69 (42) · agosto $1.400.950,68 (36) · septiembre $866.511,02 (46) · octubre parcial
  const reparto = (mes, total, n, pref) => Array.from({ length: n }, (_, i) => ({
    id: `${pref}${i}`, mes, fecha: `${mes}-01`, monto: i === n - 1 ? Math.round((total - (n - 1) * Math.floor(total / n)) * 100) / 100 : Math.floor(total / n),
    c: { receptor: `C${i}` }, clase: null }))
  const items = [...reparto('2026-07', 1521646.69, 42, 'j'), ...reparto('2026-08', 1400950.68, 36, 'a'),
                 ...reparto('2026-09', 866511.02, 46, 's'), ...reparto('2026-10', 541034.36, 16, 'o')]
  const meses = mesesDelRango('2026-07', '2026-10')
  const serie = serieMensual(items, meses, { esParcial: octubreAbierto, hoy: HOY })

  it('cada mes es la suma exacta de sus compras', () => {
    expect(serie.map(f => [f.mes, f.total, f.cantidad])).toEqual([
      ['2026-07', 1521646.69, 42], ['2026-08', 1400950.68, 36], ['2026-09', 866511.02, 46], ['2026-10', 541034.36, 16]])
    expect(controlDeConciliacion(items, serie).ok).toBe(true)
  })
  it('julio–septiembre suman $3.789.108,39', () => {
    const act = resumenDePeriodo(items, { desde: '2026-07', hasta: '2026-09' }, { esParcial })
    expect(act.total).toBe(3789108.39)
    expect(act.cantidad).toBe(124)
    expect(act.promedio).toBe(1263036.13)
  })
  it('octubre es parcial y no entra en el promedio', () => {
    expect(serie[3].parcial).toBe(true)
    const p = resumenDePeriodo(items, { desde: '2026-08', hasta: '2026-10' }, { esParcial: octubreAbierto })
    expect(p.mesesCompletos).toEqual(['2026-08', '2026-09'])
    expect(p.parciales).toEqual(['2026-10'])
  })
  it('el 31 de un mes se compara contra el último día del mes anterior', () => {
    const it2 = [{ id: 'f', mes: '2026-02', fecha: '2026-02-28', monto: 7 }, { id: 'm', mes: '2026-03', fecha: '2026-03-02', monto: 1 }]
    const s2 = serieMensual(it2, ['2026-02', '2026-03'], { esParcial: () => true, hoy: '2026-03-31' })
    expect(s2[1].alDia).toBe('2026-02-28')
    expect(s2[1].variacion.previo).toBe(7)
  })
})

describe('el mes parcial, al mismo punto', () => {
  it('se compara contra las compras del mes anterior hechas hasta un mes antes de hoy', () => {
    const items = [
      { id: 's1', mes: '2026-09', fecha: '2026-09-05', monto: 1000 }, { id: 's2', mes: '2026-09', fecha: '2026-09-25', monto: 9000 },
      { id: 'o1', mes: '2026-10', fecha: '2026-10-02', monto: 1500 },
    ]
    const serie = serieMensual(items, ['2026-09', '2026-10'], { esParcial: octubreAbierto, hoy: HOY })
    expect(serie[1]).toMatchObject({ parcial: true, alDia: '2026-09-10' })
    expect(serie[1].variacion.previo).toBe(1000)
  })
  it('un mes antes de empezar a cargar no es un mes en cero', () => {
    const items = [{ id: 'x', mes: '2026-09', fecha: '2026-09-01', monto: 10 }]
    expect(primerMesConDatos(items)).toBe('2026-09')
    const p = resumenDePeriodo(items, { desde: '2026-07', hasta: '2026-09' }, { esParcial, primerMes: '2026-09' })
    expect(p.mesesCompletos).toEqual(['2026-09'])
    expect(p.promedio).toBe(10)
    const comp = compararPeriodos(resumenDePeriodo(items, { desde: '2026-04', hasta: '2026-06' }, { esParcial, primerMes: '2026-09' }), p)
    expect(comp.comparable).toBe(false)
  })
})

describe('🏷️ la clasificación del análisis', () => {
  const COMPS = [
    compra('a', '2026-07-10', 1000, { categoria: 'interno' }), compra('b', '2026-07-11', 3000, { categoria: 'supermercado' }),
    compra('c', '2026-08-10', 2000, { receptor: 'KIOSCO' }), compra('d', '2026-08-11', 500, { receptor: 'KIOSCO' }),
    compra('e', '2026-08-12', 700, { receptor: 'KIOSCO', categoria: 'otro' }),
  ]
  const clasificacion = { a: 'hogar', c: 'golosinas', d: 'golosinas' }
  const items = comprasUnPago(COMPS, { tarjetas: TARJETAS, clasificacion })

  it('la clasificación del análisis manda, no la categoría de Finanzas; lo pendiente es null', () => {
    const cl = Object.fromEntries(items.map(x => [x.id, x.clase]))
    expect(cl).toEqual({ a: 'hogar', b: null, c: 'golosinas', d: 'golosinas', e: null })
    expect(items.find(x => x.id === 'a').c.categoria).toBe('interno')   // el movimiento no cambia
  })
  it('v2.932.0: lo pendiente es una fila más; las filas suman el total y las partes 100', () => {
    // compras de julio → resumen de agosto; de agosto → septiembre
    const r = enQueSeGasto(items, { desde: '2026-09', hasta: '2026-09' }, { desde: '2026-08', hasta: '2026-08' })
    expect(r.act.total).toBe(3200)
    const pend = r.filas.find(f => f.clave === CLAVE_PENDIENTE)
    expect(pend.act).toMatchObject({ total: 700, cantidad: 1 })
    expect(r.pendiente).toMatchObject({ total: 700, cantidad: 1 })
    expect(r.filas.reduce((s, f) => s + f.act.total, 0)).toBe(r.act.total)
    expect(Math.round(r.filas.reduce((s, f) => s + f.participacion, 0))).toBe(100)
    const g = r.filas.find(f => f.clave === 'golosinas')
    expect(g.act).toMatchObject({ total: 2500, cantidad: 2, ticket: 1250 })
    expect(g.variacion.hayBase).toBe(false)    // antes no hubo: sin porcentaje
    expect(r.filas[0].clave).toBe('golosinas')   // de más a menos
    expect(ordenarGasto(r.filas, 'baja')[0].clave).toBe(CLAVE_PENDIENTE)   // b (3.000) pasó a e (700)
  })
  it('cada categoría trae su evolución en los meses comparados (como mucho 12)', () => {
    const r = enQueSeGasto(items, { desde: '2026-09', hasta: '2026-09' }, { desde: '2026-08', hasta: '2026-08' })
    const g = r.filas.find(f => f.clave === 'golosinas')
    expect(g.serie.porMes.map(m => m.mes)).toEqual(['2026-08', '2026-09'])
    expect(g.serie.porMes.at(-1).gastado).toBe(g.act.total)
    const largo = enQueSeGasto(items, { desde: '2026-01', hasta: '2026-12' }, { desde: '2025-01', hasta: '2025-12' })
    expect(largo.filas[0].serie.porMes).toHaveLength(12)
  })
  it('estado: clasificadas y pendientes con importe', () => {
    expect(estadoClasificacion(items)).toEqual({ clasificados: { cantidad: 3, total: 3500 }, pendientes: { cantidad: 2, total: 3700 } })
  })
  it('sugerencia: lo que ya clasificaste para el comercio, o la categoría de Finanzas; nunca una interna', () => {
    const e = items.find(x => x.id === 'e')
    expect(sugerirClasificacion(e, items)).toMatchObject({ categoria: 'golosinas', fuente: 'analisis' })
    expect(sugerirClasificacion(items.find(x => x.id === 'b'), items)).toMatchObject({ categoria: 'supermercado', fuente: 'externa' })
    const interna = { ...items[0], clase: null }
    expect(sugerirClasificacion(interna, [])).toBeNull()
  })
  it('las opciones son las de gasto, sin las internas ni las históricas', () => {
    const o = opcionesDeClasificacion([{ value: 'supermercado' }, { value: 'interno' }, { value: 'sueldo', direccion: 'ingreso' },
                                       { value: 'panaderia', historica: true }, { value: 'otro' }])
    expect(o.map(x => x.value)).toEqual(['supermercado'])
  })
  it('filtros: mes, estado, texto e importe', () => {
    expect(filtrarCompras(items, { estado: 'pendientes' }).map(x => x.id).sort()).toEqual(['b', 'e'])
    expect(filtrarCompras(items, { meses: new Set(['2026-09']), texto: 'kiosco', min: 600 }).map(x => x.id).sort()).toEqual(['c', 'e'])
  })
})

it('el control avisa lo repetido y lo que está en otra moneda; la planilla dice la fuente', () => {
  const items = [{ id: 'a', mes: '2026-09', fecha: '2026-09-01', monto: 10, c: {} }, { id: 'a', mes: '2026-09', fecha: '2026-09-01', monto: 10, c: {} },
                 { id: 'u', mes: '2026-09', fecha: '2026-09-02', monto: 5, c: { moneda: 'USD' } }]
  const c = controlDeConciliacion(items, [{ mes: '2026-09', total: 25 }])
  expect(c.ok).toBe(false)
  expect(c.problemas.map(p => p.tipo).sort()).toEqual(['moneda', 'repetido'])
  const filas = filasCsvUnPago({ serie: [], items: [] })
  expect(filas[1][1]).toMatch(/1 pago \/ contado/)
})
