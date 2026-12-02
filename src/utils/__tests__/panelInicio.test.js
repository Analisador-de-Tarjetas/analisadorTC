import { describe, it, expect } from 'vitest'
import { panelDelMes, vencimientoDelMes, categoriasDelMes } from '../panelInicio'
import { datosDeMes } from '../tarjetas'

// Hoy: 2 de diciembre de 2026. Visa cierra el 20 y vence el 5.
const HOY = new Date(2026, 11, 2)
const visa = { id: 'v', tipo: 'tarjeta_credito', nombre: 'Visa', diaCierre: 20, diaVencimiento: 5, moneda: 'ARS' }
const naranja = { id: 'n', tipo: 'tarjeta_credito', nombre: 'Naranja', diaCierre: 25, diaVencimiento: 10, moneda: 'ARS' }
const banco = { id: 'b', tipo: 'banco', nombre: 'Banco' }
const C = (id, t, fecha, monto, cuotas = 1, categoria = 'otro', extra = {}) =>
  ({ id, tipo: 'pago_tarjeta', cuenta_origen_id: t, fecha, monto, cuotas, categoria, receptor: id, ...extra })
const movs = [
  C('heladera', 'v', '2026-11-10', 120000, 6, 'hogar'),     // dic..may, 20.000/mes → se libera en junio
  C('super', 'v', '2026-11-15', 30000, 1, 'super'),          // dic
  C('zapas', 'n', '2026-11-20', 45000, 3, 'ropa'),           // dic..feb, 15.000 → se libera en marzo
  C('superNov', 'v', '2026-10-15', 20000, 1, 'super'),       // nov (mes anterior)
  C('usd', 'v', '2026-11-12', 50, 1, 'otro', { moneda: 'USD' }), // dólares: no entra
]

describe('panel de inicio', () => {
  const p = panelDelMes([visa, naranja, banco], movs, { hoy: HOY })

  it('este mes: lo mismo que cada card (datosDeMes), sin dólares ni cuentas de banco', () => {
    expect(p.mes).toBe('2026-12')
    expect(p.porTarjeta.map(x => [x.id, x.total])).toEqual([['v', 50000], ['n', 15000]])
    expect(p.porTarjeta[0].total).toBe(datosDeMes(visa, movs, '2026-12').totalEsteMes)
    expect(p.aPagar).toBe(65000)
  })
  it('cuándo vence: días hasta el vencimiento, el más cercano primero', () => {
    expect(p.porTarjeta.find(x => x.id === 'v')).toMatchObject({ vence: '2026-12-05', diasParaVencer: 3 })
    expect(p.proximoVencimiento).toMatchObject({ id: 'v', diasParaVencer: 3 })
  })
  it('la curva de cuotas hacia adelante y la deuda total', () => {
    expect(p.curva.slice(0, 7).map(x => x.total)).toEqual([65000, 35000, 35000, 20000, 20000, 20000, 0])
    expect(p.deudaTotal).toBe(195000)   // 120.000 + 30.000 + 45.000
    expect(p.libreDelTodo).toBe('2027-06')
  })
  it('qué plan termina y cuánto se libera por mes', () => {
    expect(p.liberaciones.map(x => [x.mes, x.monto])).toEqual([['2027-03', 15000], ['2027-06', 20000]])
    expect(p.liberaciones[0].compras[0].nombre).toBe('zapas')
  })
  it('el mejor día para comprar: hoy cae en el resumen de enero; después del cierre, en febrero', () => {
    const v = p.mejorDia.find(x => x.id === 'v')
    expect(v).toMatchObject({ hoyVaAl: '2027-01', pagasEl: '2027-01-05', diasSiCompraHoy: 34,
                              cierra: '2026-12-20', diasParaElCierre: 18, mejorDia: '2026-12-21',
                              pagasElSiEsperas: '2027-02-05', diasSiEsperas: 46, esBuenMomento: false })
  })
  it('en qué se va: categorías del resumen contra el mes anterior', () => {
    expect(p.categorias.map(c => [c.categoria, c.total, c.pct])).toEqual([
      ['super', 30000, 46], ['hogar', 20000, 31], ['ropa', 15000, 23]])
    expect(p.categorias.find(c => c.categoria === 'super')).toMatchObject({ anterior: 20000, variacion: 50 })
    expect(p.categorias.find(c => c.categoria === 'hogar').variacion).toBe(null)   // no había antes
  })
  it('sin tarjetas, sin nada', () => {
    const vacio = panelDelMes([], [], { hoy: HOY })
    expect(vacio).toMatchObject({ hayDatos: false, aPagar: 0, deudaTotal: 0, libreDelTodo: null, proximoVencimiento: null })
  })
})

describe('otros meses (barra de meses del Inicio)', () => {
  it('el vencimiento más cercano de un resumen futuro, entre las tarjetas que tienen algo ahí', () => {
    // enero: heladera (Visa, vence 05/01) y zapatillas (Naranja, vence 10/01)
    expect(vencimientoDelMes([visa, naranja], movs, '2027-01', { hoy: HOY })).toEqual({ id: 'v', nombre: 'Visa', vence: '2027-01-05', dias: 34 })
    // abril: solo la heladera
    expect(vencimientoDelMes([visa, naranja], movs, '2027-04', { hoy: HOY })).toMatchObject({ id: 'v', vence: '2027-04-05' })
    expect(vencimientoDelMes([visa, naranja], movs, '2027-09', { hoy: HOY })).toBe(null)
  })
  it('las categorías del mes que se elija, y del mes de ahora igual que el panel', () => {
    expect(categoriasDelMes([visa, naranja], movs, '2027-01').map(c => [c.categoria, c.total])).toEqual([['hogar', 20000], ['ropa', 15000]])
    expect(categoriasDelMes([visa, naranja], movs, '2026-12')).toEqual(panelDelMes([visa, naranja], movs, { hoy: HOY }).categorias)
  })
})

