// v2.929.0: 🍽️ ocasión de consumo — sugerencias, estados y estadísticas.
import { describe, it, expect } from 'vitest'
import {
  sugerirOcasion, estadoDeOcasion, revisionDeOcasiones, camposAlConfirmar, camposAlDescartar, usaOcasion,
} from '../ocasionConsumo'
import { analisisCompletoDeCategoria, claveDeOcasion } from '../analisisCompletoCategoria'
import { desglosarGasto } from '../gastoReal'
import { informeCategoria } from '../pdf/informes/categoria'
import { problemasDe } from '../pdf/definicion'

let n = 0
const g = (fecha, monto, extra = {}) => ({
  id: `o${++n}`, tipo: 'pago_qr', monto, categoria: 'gusto', fecha, receptor: 'BAR CENTRAL', cuenta_origen_id: 'bru', ...extra,
})
const CAT = { value: 'gusto', nombre: '😋 Comidas con gusto' }
const delMes = (lista, mes) => lista.filter(c => c.fecha.startsWith(mes))
const OCT10 = new Date(2026, 9, 10, 12)
const NOV5 = new Date(2026, 10, 5, 12)
const analizar = (H, mes, hoy) => analisisCompletoDeCategoria({ movs: delMes(H, mes), historial: H, mes, hoy, cat: CAT })

describe('qué categorías se parten por ocasión', () => {
  it('por el nombre del hogar, con o sin emoji', () => {
    expect(usaOcasion(CAT)).toBe(true)
    expect(usaOcasion({ nombre: 'Comidas con gusto' })).toBe(true)
    expect(usaOcasion({ nombre: 'Supermercado' })).toBe(false)
    expect(analizar([g('2026-10-02', 100)], '2026-10', NOV5).ocasiones).not.toBeNull()
    expect(analisisCompletoDeCategoria({ movs: [], historial: [], mes: '2026-10', hoy: NOV5, cat: { nombre: 'Súper' } }).ocasiones).toBeNull()
  })
})

describe('sugerir la ocasión', () => {
  it('lo que DICE el movimiento manda, con confianza alta', () => {
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'Desayuno con Caro' }))).toMatchObject({ ocasion: 'desayuno', confianza: 'alta', por: 'concepto' })
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'almuerzo de trabajo' }))).toMatchObject({ ocasion: 'almuerzo', confianza: 'alta' })
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'Merienda en lo de la abuela' }))).toMatchObject({ ocasion: 'merienda', confianza: 'alta' })
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'Cena de aniversario', hora: '13:00' }))).toMatchObject({ ocasion: 'cena', confianza: 'alta' })
  })
  it('dos ocasiones dichas = Varias ocasiones', () => {
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'desayuno y almuerzo del finde' }))).toMatchObject({ ocasion: 'varias', confianza: 'media' })
  })
  it('sin información no sugiere nada (ni por la hora ni por el comercio)', () => {
    const s = sugerirOcasion(g('2026-10-01', 1, { hora: '21:30' }))
    expect(s.ocasion).toBeNull()
    expect(s.motivo).toMatch(/no dice/)
  })
  it('la misma heladería con ocasiones distintas: no inventa', () => {
    const conf = [
      g('2026-09-01', 1, { receptor: 'GRIDO', concepto: 'helado', ocasion: 'merienda' }),
      g('2026-09-02', 1, { receptor: 'GRIDO', concepto: 'helado', ocasion: 'merienda' }),
      g('2026-09-03', 1, { receptor: 'GRIDO', concepto: 'helado', ocasion: 'cena' }),
    ]
    expect(sugerirOcasion(g('2026-10-01', 1, { receptor: 'GRIDO', concepto: 'helado', hora: '17:00' }), { confirmados: conf }).ocasion).toBeNull()
  })
  it('la misma hora con ocasiones distintas: la hora sola no decide', () => {
    // A las 21 la hora diría "cena", pero el café solo puede ser desayuno o merienda
    const s = sugerirOcasion(g('2026-10-01', 1, { concepto: 'café con leche', hora: '21:00' }))
    expect(s.ocasion).toBeNull()
    expect(s.candidatos).toEqual(['desayuno', 'merienda'])
    // la hora elige SOLO entre lo que el producto permite
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'café con leche', hora: '08:30' }))).toMatchObject({ ocasion: 'desayuno', confianza: 'baja', por: 'hora' })
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'pizza', hora: '22:00' }))).toMatchObject({ ocasion: 'cena', confianza: 'baja' })
  })
  it('el comercio solo elige entre lo que el producto permite (y nunca solo)', () => {
    const conf = [g('2026-09-01', 1, { receptor: 'CAFE TORTONI', concepto: 'x1', ocasion: 'merienda' }),
                  g('2026-09-02', 1, { receptor: 'CAFE TORTONI', concepto: 'x2', ocasion: 'merienda' })]
    expect(sugerirOcasion(g('2026-10-01', 1, { receptor: 'CAFE TORTONI', concepto: 'cortado y medialunas', hora: '08:00' }), { confirmados: conf }))
      .toMatchObject({ ocasion: 'merienda', confianza: 'baja', por: 'comercio' })
    // sin producto, el comercio no sugiere nada
    expect(sugerirOcasion(g('2026-10-01', 1, { receptor: 'CAFE TORTONI', concepto: '' }), { confirmados: conf }).ocasion).toBeNull()
  })
  it('lo confirmado para el MISMO consumo pesa más que la hora', () => {
    const conf = [g('2026-09-01', 1, { concepto: 'Pizza Kentucky', ocasion: 'almuerzo' }), g('2026-09-08', 1, { concepto: 'Pizza Kentucky', ocasion: 'almuerzo' })]
    expect(sugerirOcasion(g('2026-10-01', 1, { concepto: 'Pizza Kentucky', hora: '22:00' }), { confirmados: conf }))
      .toMatchObject({ ocasion: 'almuerzo', confianza: 'media', por: 'historial' })
  })
})

describe('estados y lo que se escribe', () => {
  it('confirmado / sin identificar / descartada / pendiente', () => {
    expect(estadoDeOcasion({ ocasion: 'cena' })).toBe('confirmado')
    expect(estadoDeOcasion({ ocasion: 'sin_identificar' })).toBe('sinIdentificar')
    expect(estadoDeOcasion({}, { ocasion: 'cena' })).toBe('pendiente')
    expect(estadoDeOcasion({ ocasion_descartada: 'cena' }, { ocasion: 'cena' })).toBe('descartada')
    expect(estadoDeOcasion({ ocasion: 'cualquiera' })).toBe('pendiente')
  })
  it('confirmar / corregir / descartar escriben SOLO la ocasión', () => {
    expect(camposAlConfirmar('cena')).toEqual({ ocasion: 'cena', ocasion_descartada: null })
    expect(camposAlConfirmar('sin_identificar')).toEqual({ ocasion: 'sin_identificar', ocasion_descartada: null })
    expect(camposAlDescartar('cena')).toEqual({ ocasion_descartada: 'cena' })
  })
  it('la revisión: solo lo sin ocasión, lo sugerido primero, lo descartado sin sugerencia', () => {
    const movs = [
      g('2026-10-01', 1, { id: 'x1' }),
      g('2026-10-02', 1, { id: 'x2', concepto: 'cena' }),
      g('2026-10-03', 1, { id: 'x3', concepto: 'cena', ocasion_descartada: 'cena' }),
      g('2026-10-04', 1, { id: 'x4', ocasion: 'almuerzo' }),
    ]
    const r = revisionDeOcasiones(movs)
    expect(r.map(x => x.c.id)).toEqual(['x2', 'x3', 'x1'])
    expect(r[1]).toMatchObject({ estado: 'descartada', sugerencia: { ocasion: null, descartada: 'cena' } })
  })
})

describe('el gasto por ocasión', () => {
  const H = [
    g('2026-09-03', 4000, { ocasion: 'cena' }), g('2026-09-05', 1000, { ocasion: 'merienda' }),
    g('2026-09-20', 6000, { ocasion: 'cena' }),                                      // después del día 10
    g('2026-10-02', 5000, { ocasion: 'cena' }), g('2026-10-04', 2000, { ocasion: 'desayuno' }),
    g('2026-10-06', 1500), g('2026-10-07', 700, { ocasion: 'sin_identificar' }),
    g('2026-10-08', 9999, { interna: true, tipo: 'transferencia_enviada', ocasion: 'cena' }),  // no es gasto
  ]
  it('concilia: renglones + pendiente = gasto real de la categoría, sin contar dos veces', () => {
    const a = analizar(H, '2026-10', NOV5)
    const o = a.ocasiones
    expect(a.resumen.total).toBe(desglosarGasto(delMes(H, '2026-10')).gasto)
    expect(o.cuadra).toBe(true)
    expect(o.filas.reduce((s, f) => s + f.total, 0) + o.pendiente.total).toBe(a.resumen.total)
    expect(o.pendiente).toMatchObject({ total: 1500, cantidad: 1 })
    expect(o.sinIdentificar).toMatchObject({ total: 700, cantidad: 1 })
    expect(o.identificado).toMatchObject({ total: 7000, cantidad: 2 })
    const cena = o.filas.find(f => f.id === 'cena')
    expect(cena).toMatchObject({ total: 5000, cantidad: 1, ticket: 5000 })
    expect(cena.pct).toBe(54.3)                                 // 5000 / 9200
    expect(claveDeOcasion({ ocasion: 'cosa' })).toBe('pendiente')
  })
  it('mes completo contra el mes anterior completo', () => {
    const cena = analizar(H, '2026-10', NOV5).ocasiones.filas.find(f => f.id === 'cena')
    expect(cena.vsAnterior).toMatchObject({ actual: { total: 5000 }, previo: { total: 10000 }, delta: -5000, pct: -50 })
  })
  it('mes en curso: al mismo día (1–10) en los dos meses', () => {
    const a = analizar(H, '2026-10', OCT10)
    const cena = a.ocasiones.filas.find(f => f.id === 'cena')
    expect(cena.vsAnterior).toMatchObject({ actual: { total: 5000 }, previo: { total: 4000 }, delta: 1000, pct: 25 })
    expect(cena.vsAnterior.label).toMatch(/1–10/)
  })
  it('una ocasión que no estuvo antes: sin base comparable (no "+100%")', () => {
    const des = analizar(H, '2026-10', NOV5).ocasiones.filas.find(f => f.id === 'desayuno')
    const ant = des.comparaciones.find(x => x.id === 'anterior')
    expect(ant.sinBase).toBe(true)
    expect(ant.pct).toBeNull()
    expect(des.vsAnterior).toBeNull()
  })
  it('una ocasión que el mes pasado tuvo y este no, se sigue mostrando', () => {
    const mer = analizar(H, '2026-10', NOV5).ocasiones.filas.find(f => f.id === 'merienda')
    expect(mer).toMatchObject({ total: 0, cantidad: 0 })
    expect(mer.vsAnterior).toMatchObject({ delta: -1000, pct: -100 })
  })
  it('la base con gasto sin revisar se dice (la ocasión puede estar escondida ahí)', () => {
    const H2 = [...H, g('2026-09-25', 2000)]
    const cena = analizar(H2, '2026-10', NOV5).ocasiones.filas.find(f => f.id === 'cena')
    expect(cena.vsAnterior.pendienteEnBase).toBe(15.4)          // 2000 / 13000
  })
  it('promedio mensual con sus meses y la serie de cada ocasión', () => {
    const cena = analizar(H, '2026-10', NOV5).ocasiones.filas.find(f => f.id === 'cena')
    expect(cena.promedio).toMatchObject({ valor: 10000, meses: ['2026-09'] })
    expect(cena.serie.find(s => s.mes === '2026-09')).toMatchObject({ total: 10000, cantidad: 2 })
  })
  it('un pendiente grande se avisa en las conclusiones', () => {
    const a = analizar([g('2026-10-01', 5000), g('2026-10-02', 1000, { ocasion: 'cena' })], '2026-10', NOV5)
    expect(a.conclusiones.some(c => c.id === 'ocasionPendiente')).toBe(true)
  })
  it('el PDF trae la tabla por ocasión y lo pendiente / sin identificar', () => {
    const a = analizar(H, '2026-10', NOV5)
    const def = informeCategoria({ a, cat: CAT, movs: delMes(H, '2026-10'), hoy: '2026-11-05' })
    expect(problemasDe(def)).toEqual([])
    const texto = JSON.stringify(def)
    expect(texto).toMatch(/Por ocasión de consumo/)
    expect(texto).toMatch(/Pendiente de revisar/)
    expect(texto).toMatch(/Sin identificar/)
    expect(texto).toMatch(/Sin base/)
  })
})
