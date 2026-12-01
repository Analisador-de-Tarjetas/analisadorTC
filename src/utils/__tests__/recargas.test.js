// v2.564.0: 🔁 lo que pediste para llegar.
//
// ⚠️ EL TEST QUE SOSTIENE TODO ESTE ARCHIVO es el primero de
// "plata que pediste no es plata que ganaste": con la recarga contada como
// ingreso, el mes en que más plata pedís es el que mejor se ve. El indicador
// principal del módulo se apagaba justo cuando el problema ocurre.
import { describe, it, expect } from 'vitest'
import { recargasDelMes, serieDeRecargas, acumuladoDeRecargas,
         reconciliar, objetivoCortarRecargas } from '../asistente/recargas'
import { plataExtraDelMes } from '../asistente/plataExtra'
import { contribucionSobrante, contribucionSinFinanciamiento,
         esIngresoDeFinanciamiento } from '../flujo'

/** Una recarga de verdad: te cobran neto+interés en la tarjeta y entra el neto. */
const recarga = (id, fecha, neto, pct = 7) => {
  const interes = Math.round(neto * (pct / 100) * 100) / 100
  return [
    { id: `${id}c`, tipo: 'pago_tarjeta', monto: neto + interes, fecha, cuotas: 1,
      cuenta_origen_id: 't1', interna: true, recarga_id: id,
      recarga_rol: 'cargo_tarjeta', recarga_pct: pct, recarga_via: 'Mercado Pago' },
    { id: `${id}i`, tipo: 'transferencia_recibida', monto: neto, fecha,
      cuenta_destino_id: 'c1', interna: true, recarga_id: id,
      recarga_rol: 'ingreso_cuenta', recarga_pct: pct },
  ]
}
const sueldo = (mes, monto = 1000000) => ({
  id: `s${mes}`, tipo: 'transferencia_recibida', monto, fecha: `${mes}-01`,
  cuenta_destino_id: 'c1', receptor: 'SUELDO',
})
const gasto = (mes, monto) => ({
  id: `g${mes}`, tipo: 'pago_debito', monto, fecha: `${mes}-10`,
  cuenta_origen_id: 'c1', categoria: 'supermercado',
})

describe('plata que pediste no es plata que ganaste', () => {
  const movs = [sueldo('2026-09', 1000000), gasto('2026-09', 1500000),
                ...recarga('R1', '2026-09-15', 700000)]

  // ⚠️ ACÁ ESTABA EL PROBLEMA.
  it('con el criterio de caja, pedir plata HACE DESAPARECER el déficit', () => {
    const r = plataExtraDelMes(movs, '2026-09', { contribucion: contribucionSobrante })
    expect(r.entra).toBe(1700000)     // el sueldo + la recarga
    expect(r.extra).toBe(0)           // "no te faltó nada"
  })

  it('sacando el financiamiento, el déficit aparece como es', () => {
    const r = plataExtraDelMes(movs, '2026-09', { contribucion: contribucionSinFinanciamiento })
    expect(r.entra).toBe(1000000)     // solo el sueldo
    expect(r.sale).toBe(1500000)
    expect(r.extra).toBe(500000)
  })

  it('reconoce las dos formas de plata prestada', () => {
    // movs[2] es el CARGO a la tarjeta y movs[3] la plata que entra: solo la
    // segunda es "ingreso" para el criterio de caja, y es la que hay que sacar.
    expect(esIngresoDeFinanciamiento(movs[3])).toBe(true)
    expect(esIngresoDeFinanciamiento(movs[2])).toBe(false)
    expect(esIngresoDeFinanciamiento({ tipo: 'transferencia_recibida', deuda_id: 'd1' })).toBe(true)
    expect(esIngresoDeFinanciamiento(sueldo('2026-09'))).toBe(false)
  })

  // La CUOTA de un préstamo también lleva deuda_id y es un egreso: no se toca.
  it('pagar la cuota de un préstamo sigue siendo un gasto', () => {
    const cuota = { tipo: 'pago_debito', monto: 50000, deuda_id: 'd1', cuenta_origen_id: 'c1' }
    expect(esIngresoDeFinanciamiento(cuota)).toBe(false)
    expect(contribucionSinFinanciamiento(cuota)).toBe(-50000)
  })

  // 🧮 Sobrante pregunta otra cosa —cuánta plata se movió— y ahí la recarga SÍ
  // es caja que entró. No se rompe.
  it('el criterio de caja queda intacto para quien lo necesita', () => {
    expect(contribucionSobrante(movs[3])).toBe(700000)
  })
})

describe('recargasDelMes', () => {
  const movs = [...recarga('R1', '2026-09-05', 300000), ...recarga('R2', '2026-09-20', 400000),
                ...recarga('R0', '2026-08-10', 100000), sueldo('2026-09')]

  it('cuenta cada recarga UNA vez, no sus dos patas', () => {
    const r = recargasDelMes(movs, '2026-09')
    expect(r.cantidad).toBe(2)
    expect(r.pediste).toBe(700000)
  })

  // ⚠️ El costo era invisible: las dos patas van `interna`, así que el interés
  // no aparecía como gasto en ninguna pantalla.
  it('dice cuánto te costó pedir, que es lo que no se veía en ningún lado', () => {
    const r = recargasDelMes(movs, '2026-09')
    expect(r.costo).toBe(49000)        // 7% de 700.000
    expect(r.pctPromedio).toBe(7)
    expect(r.total).toBe(749000)
  })

  it('la fecha que manda es la del cargo a la tarjeta', () => {
    expect(recargasDelMes(movs, '2026-08').pediste).toBe(100000)
  })

  it('un mes sin recargas no inventa un problema', () => {
    expect(recargasDelMes([sueldo('2026-09')], '2026-09').hay).toBe(false)
  })

  // Con una pata sola el interés saldría de restar contra cero.
  it('una recarga incompleta se cuenta pero se avisa', () => {
    const sola = [recarga('R9', '2026-09-01', 200000)[1]]   // solo el ingreso
    const r = recargasDelMes(sola, '2026-09')
    expect(r.cantidad).toBe(1)
    expect(r.incompletas).toBe(1)
    expect(r.costo).toBe(0)
  })
})

describe('serie y acumulado', () => {
  const movs = [
    ...recarga('R1', '2026-07-10', 500000),
    ...recarga('R2', '2026-08-10', 300000),
    ...recarga('R3', '2026-09-10', 700000),
  ]

  it('arma la serie mes a mes, del más viejo al más nuevo', () => {
    const s = serieDeRecargas(movs, '2026-09', 4)
    expect(s.map(m => m.pediste)).toEqual([0, 500000, 300000, 700000])
    expect(s[3].enCurso).toBe(true)
  })

  it('acumula lo pedido y lo que costó', () => {
    const a = acumuladoDeRecargas(serieDeRecargas(movs, '2026-09', 4))
    expect(a.pediste).toBe(1500000)
    expect(a.costo).toBe(105000)
    expect(a.meses).toBe(3)
  })

  // ⚠️ El promedio se divide por los meses MIRADOS: un mes sin pedir es un mes
  // bueno y tiene que bajar el número.
  it('un mes sin pedir baja el promedio', () => {
    const a = acumuladoDeRecargas(serieDeRecargas(movs, '2026-09', 4))
    expect(a.promedioPorMes).toBe(375000)   // 1.500.000 / 4, no / 3
  })

  it('el costo anual es lo que ya pagaste, por doce', () => {
    const a = acumuladoDeRecargas(serieDeRecargas(movs, '2026-09', 4))
    expect(a.costoAnual).toBe(315000)       // (105.000 / 4) × 12
  })

  it('cuenta la racha de meses seguidos sin pedir', () => {
    const viejas = [...recarga('R1', '2026-06-10', 500000)]
    expect(acumuladoDeRecargas(serieDeRecargas(viejas, '2026-09', 4)).rachaSinPedir).toBe(3)
  })
})

describe('reconciliar: lo que faltó vs lo que pediste', () => {
  it('si coinciden, la cuenta cierra', () => {
    expect(reconciliar(500000, 520000).estado).toBe('coincide')
  })

  it('si pediste más de lo que faltaba, lo dice', () => {
    const r = reconciliar(300000, 700000)
    expect(r.estado).toBe('pediste_de_mas')
    expect(r.diferencia).toBe(400000)
  })

  it('y si pediste menos, también: el resto salió de otro lado', () => {
    expect(reconciliar(700000, 300000).estado).toBe('pediste_de_menos')
  })

  it('sin recargas pero con déficit, es "no pediste"', () => {
    expect(reconciliar(500000, 0).estado).toBe('sin_pedir')
  })

  it('sin déficit y sin recargas, el mes cerró solo', () => {
    expect(reconciliar(0, 0).estado).toBe('cerrado')
  })
})

describe('objetivoCortarRecargas', () => {
  const movs = [...recarga('R1', '2026-08-10', 300000), ...recarga('R2', '2026-09-10', 700000)]

  it('dice cuánto habría que mejorar por mes para no pedir', () => {
    const o = objetivoCortarRecargas('2026-09', serieDeRecargas(movs, '2026-09', 4))
    expect(o.pedisteEsteMes).toBe(700000)
    expect(o.bajarPorMes).toBe(250000)     // 1.000.000 / 4 meses
    expect(o.cortaste).toBe(false)
  })

  it('y cuando cortaste, lo festeja con la racha', () => {
    const viejas = [...recarga('R1', '2026-06-10', 300000)]
    const o = objetivoCortarRecargas('2026-09', serieDeRecargas(viejas, '2026-09', 4))
    expect(o.cortaste).toBe(true)
    expect(o.rachaSinPedir).toBe(3)
  })
})
