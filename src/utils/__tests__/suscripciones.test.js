import { describe, it, expect } from 'vitest'
import { suscripcionesDe, claveDeComercio } from '../suscripciones'

const HOY = new Date(2026, 11, 2)
const visa = { id: 'v', tipo: 'tarjeta_credito', diaCierre: 20, diaVencimiento: 5, moneda: 'ARS' }
const C = (id, fecha, monto, receptor, extra = {}) => ({ id, tipo: 'pago_tarjeta', cuenta_origen_id: 'v', fecha, monto, cuotas: 1, receptor, ...extra })

describe('suscripciones y aumentos', () => {
  const movs = [
    C('g1', '2026-09-03', 30000, 'GIMNASIO BARRIO'), C('g2', '2026-10-03', 30000, 'GIMNASIO BARRIO'), C('g3', '2026-11-03', 36000, 'GIMNASIO BARRIO'),
    C('n1', '2026-11-08', 9000, 'DLO*NETFLIX'),                   // conocida: alcanza con un cobro
    C('s1', '2026-11-09', 45000, 'SUPERMERCADO UNO'),             // una sola vez: no es suscripción
    C('h1', '2026-11-10', 120000, 'HELADERA', { cuotas: 6 }),      // en cuotas: no
    C('u1', '2026-11-11', 10, 'SPOTIFY', { moneda: 'USD' }),       // en dólares: no
  ]
  const r = suscripcionesDe([visa], movs, { hoy: HOY })

  it('encuentra las que se repiten y las conocidas', () => {
    expect(r.lista.map(x => x.clave)).toEqual(['gimnasio barrio', 'netflix'])
    expect(r.totalMensual).toBe(45000)
  })
  it('el aumento: último cobro contra el anterior', () => {
    expect(r.lista[0]).toMatchObject({ monto: 36000, anterior: 30000, variacionPct: 20, veces: 3 })
    expect(r.conAumento.map(x => x.clave)).toEqual(['gimnasio barrio'])
  })
  it('limpia los prefijos del procesador de pago', () => {
    expect(claveDeComercio('DLO*SPOTIFY P')).toBe('spotify p')
    expect(claveDeComercio('MERPAGO*GIMNASIO 123')).toBe('gimnasio')
  })
})

describe('lo que se repite pero NO es una suscripción', () => {
  it('el súper: todos los meses, pero con montos muy distintos', () => {
    const r = suscripcionesDe([visa], [
      C('a', '2026-09-05', 100000, 'SUPER BARRIO'), C('b', '2026-10-05', 62000, 'SUPER BARRIO'), C('c', '2026-11-05', 140000, 'SUPER BARRIO'),
    ], { hoy: HOY })
    expect(r.lista).toEqual([])
  })
  it('varias compras en el mismo mes en el mismo comercio', () => {
    const r = suscripcionesDe([visa], [
      C('a', '2026-10-05', 20000, 'KIOSCO ESQUINA'), C('b', '2026-10-09', 20000, 'KIOSCO ESQUINA'), C('c', '2026-11-05', 20000, 'KIOSCO ESQUINA'),
    ], { hoy: HOY })
    expect(r.lista).toEqual([])
  })
  it('un servicio conocido entra aunque cambie el monto', () => {
    const r = suscripcionesDe([visa], [C('a', '2026-10-05', 5000, 'SPOTIFY'), C('b', '2026-11-05', 9000, 'SPOTIFY')], { hoy: HOY })
    expect(r.lista.map(x => [x.clave, x.variacionPct])).toEqual([['spotify', 80]])
  })
})

