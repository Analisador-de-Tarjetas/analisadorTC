// v2.556.0: "ESTA COMPRA NO ES MÍA".
//
// Comprás una cocina de $700.000 para otro, te la pagan antes del vencimiento.
// Dos cosas ciertas al mismo tiempo:
//   · el banco te la cobra a vos y te ocupa el límite → NO se toca la tarjeta
//   · no la consumiste vos y la plata vuelve → NO es gasto tuyo
//
// Estos tests vigilan que la marca haga exactamente eso y nada más.
import { describe, it, expect } from 'vitest'
import { esDeTercero, terceroDe, labelTercero, repartoDeTerceros, partirPorTercero } from '../terceros'
import { esGastoReal, montoGastoReal, esIngresoReal, motivoExcluido, desglosarGasto } from '../gastoReal'
import { deTercerosEnTarjeta } from '../tarjetas'

const compra = (extra = {}) => ({
  id: 'g1', tipo: 'pago_tarjeta', monto: 700000, fecha: '2026-09-05', cuotas: 1,
  cuenta_origen_id: 't1', receptor: 'FRAVEGA', categoria: 'electronica', ...extra,
})
const TARJETA = { id: 't1', nombre: 'NARANJA COMUN', tipo: 'tarjeta_credito',
                  moneda: 'ARS', diaCierre: 23, diaVencimiento: 5 }

describe('la marca', () => {
  it('reconoce la compra de otro y de quién es', () => {
    const c = compra({ de_tercero: true, tercero: 'Beatriz' })
    expect(esDeTercero(c)).toBe(true)
    expect(terceroDe(c)).toBe('Beatriz')
    expect(labelTercero(c)).toBe('De Beatriz')
  })

  it('sin nombre también vale: lo importante es que no es tuya', () => {
    expect(labelTercero(compra({ de_tercero: true }))).toBe('De un tercero')
  })

  it('y una compra normal no se toca', () => {
    expect(esDeTercero(compra())).toBe(false)
  })
})

describe('sale del GASTO', () => {
  it('una compra de otro no es gasto tuyo', () => {
    expect(esGastoReal(compra({ de_tercero: true }))).toBe(false)
    expect(montoGastoReal(compra({ de_tercero: true }))).toBe(0)
  })

  it('la misma compra sin la marca sí lo es', () => {
    expect(montoGastoReal(compra())).toBe(700000)
  })

  it('el desglose la deja afuera y dice por qué', () => {
    const d = desglosarGasto([compra(), compra({ id: 'g2', de_tercero: true, tercero: 'Beatriz' })])
    expect(d.gasto).toBe(700000)
    // en su propio balde: no mezclado con las internas (recargas, ajustes)
    expect(d.terceros).toBe(700000)
    expect(d.internos).toBe(0)
    expect(d.excluidos.map(c => c.id)).toEqual(['g2'])
  })

  it('y el motivo se puede explicar en pantalla', () => {
    expect(motivoExcluido(compra({ de_tercero: true, tercero: 'Beatriz' })).corto).toBe('De Beatriz')
  })

  // ⚠️ Si no, el hogar cierra el mes ganando una cocina.
  it('la devolución tampoco es plata que ganaste', () => {
    const vuelta = { id: 'i1', tipo: 'transferencia_recibida', monto: 700000,
                     fecha: '2026-09-20', de_tercero: true, tercero: 'Beatriz' }
    expect(esIngresoReal(vuelta)).toBe(false)
    expect(esIngresoReal({ ...vuelta, de_tercero: false })).toBe(true)
  })
})

describe('NO sale de la tarjeta', () => {
  // El resumen tiene que seguir coincidiendo con el papel del banco.
  it('las cuotas de una compra de otro siguen contando en la tarjeta', () => {
    const ter = deTercerosEnTarjeta(TARJETA, [compra({ de_tercero: true, cuotas: 1 })], '2026-10')
    expect(ter.total).toBe(700000)
  })

  it('en cuotas, cuenta solo lo que falta pagar', () => {
    // 6 cuotas de una compra de septiembre: la 1ª vence en octubre
    const seis = compra({ de_tercero: true, cuotas: 6, monto: 600000 })
    const desdeElPrincipio = deTercerosEnTarjeta(TARJETA, [seis], '2026-10')
    const aMitadDeCamino   = deTercerosEnTarjeta(TARJETA, [seis], '2027-01')
    expect(Math.round(desdeElPrincipio.total)).toBe(600000)
    expect(Math.round(aMitadDeCamino.total)).toBe(300000)   // quedan 3
  })

  it('las compras tuyas no entran en ese número', () => {
    expect(deTercerosEnTarjeta(TARJETA, [compra()], '2026-10').total).toBe(0)
  })

  it('y las de otra tarjeta tampoco', () => {
    const otra = compra({ de_tercero: true, cuenta_origen_id: 't2' })
    expect(deTercerosEnTarjeta(TARJETA, [otra], '2026-10').total).toBe(0)
  })
})

describe('repartoDeTerceros', () => {
  it('agrupa por persona, de mayor a menor', () => {
    const r = repartoDeTerceros([
      compra({ de_tercero: true, tercero: 'Beatriz', monto: 100000 }),
      compra({ id: 'g2', de_tercero: true, tercero: 'Juan', monto: 700000 }),
      compra({ id: 'g3', de_tercero: true, tercero: 'Beatriz', monto: 50000 }),
      compra({ id: 'g4', monto: 999 }),   // tuya: no entra
    ])
    expect(r.total).toBe(850000)
    expect(r.cantidad).toBe(3)
    expect(r.porPersona.map(p => [p.nombre, p.total])).toEqual([['Juan', 700000], ['Beatriz', 150000]])
  })

  it('sirve igual para cuotas, diciéndole de dónde sacar el importe', () => {
    const cuotas = [{ comp: compra({ de_tercero: true, tercero: 'Juan' }), montoCuota: 58333.33 }]
    expect(repartoDeTerceros(cuotas, (q) => q.montoCuota).total).toBe(58333.33)
  })

  it('los marcados sin nombre se agrupan aparte', () => {
    const r = repartoDeTerceros([compra({ de_tercero: true, monto: 1000 })])
    expect(r.porPersona[0].nombre).toBe('Sin nombre')
  })
})

describe('partirPorTercero', () => {
  it('parte el total del banco en lo tuyo y lo de otros', () => {
    expect(partirPorTercero(2251349.19, 700000))
      .toEqual({ total: 2251349.19, terceros: 700000, tuyo: 1551349.19, hay: true })
  })

  // El total del banco manda: lo de terceros nunca puede pasarlo.
  it('nunca deja lo tuyo en negativo', () => {
    expect(partirPorTercero(500, 900)).toEqual({ total: 500, terceros: 500, tuyo: 0, hay: true })
  })

  it('sin nada de otros, no hay nada que mostrar', () => {
    expect(partirPorTercero(1000, 0).hay).toBe(false)
  })
})
