// v2.796.0: el motor del analizador de costo de tarjeta — cuentas a mano.
import { describe, it, expect } from 'vitest'
import {
  ESTADOS, determinarEstadoPago, calcularSaldoFinanciado, calcularDiasAtraso, calcularInteresFinanciero,
  calcularEscenarioPago, calcularCostoAtraso, calcularCostoDelMinimo, compararEscenarios, validarResumen,
  tasasDeTarjeta, evolucionTasas, clasificarCargo, redondearEstimado, decisionDePago, tasaPunitoriaDe,
} from '../costoTarjeta'

const TASAS = { tna: 100, tnaPunitoria: 50, ivaPct: 21 }
const R = { total: 100000, minimo: 10000, tasas: TASAS, diasFinanciacion: 30 }

describe('estados', () => {
  it('en término: total / mínimo / parcial / no cubre el mínimo / sin pago', () => {
    const e = (pago, dias = 0) => determinarEstadoPago({ total: 100000, minimo: 10000, pago, dias }).estado
    expect(e(100000)).toBe(ESTADOS.EN_TERMINO_TOTAL)
    expect(e(10000)).toBe(ESTADOS.EN_TERMINO_MINIMO)
    expect(e(50000)).toBe(ESTADOS.EN_TERMINO_PARCIAL)
    expect(e(5000)).toBe(ESTADOS.MORA)
    expect(e(0)).toBe(ESTADOS.SIN_PAGO)
  })
  it('con atraso es mora, y el detalle dice qué se pagó tarde', () => {
    expect(determinarEstadoPago({ total: 100000, minimo: 10000, pago: 100000, dias: 5 })).toMatchObject({ estado: ESTADOS.MORA, detalle: 'total_atrasado', enTermino: false })
    expect(determinarEstadoPago({ total: 100000, minimo: 10000, pago: 10000, dias: 5 }).detalle).toBe('minimo_atrasado')
    expect(determinarEstadoPago({ total: 100000, minimo: 10000, pago: 30000, dias: 5 }).detalle).toBe('parcial_atrasado')
  })
  it('sin total o sin fecha: datos insuficientes; sin mínimo, un pago parcial no se declara mora', () => {
    expect(determinarEstadoPago({ total: 0, pago: 0, dias: 0 }).estado).toBe(ESTADOS.DATOS_INSUFICIENTES)
    expect(determinarEstadoPago({ total: 100, pago: 50, dias: null }).estado).toBe(ESTADOS.DATOS_INSUFICIENTES)
    expect(determinarEstadoPago({ total: 100000, minimo: 0, pago: 5000, dias: 0 })).toMatchObject({ estado: ESTADOS.EN_TERMINO_PARCIAL, sinMinimo: true })
  })
})

describe('piezas', () => {
  it('saldo financiado, días de atraso, interés simple diario, punitoria por defecto', () => {
    expect(calcularSaldoFinanciado(1344703, 500000)).toBe(844703)
    expect(calcularSaldoFinanciado(100, 300)).toBe(0)
    expect(calcularDiasAtraso('2026-10-10', '2026-10-24')).toBe(14)
    expect(calcularDiasAtraso('2026-10-10', '2026-10-05')).toBe(0)
    expect(calcularInteresFinanciero({ capital: 100000, tna: 100, dias: 30 })).toBe(8219.18)
    expect(tasaPunitoriaDe(80, 0)).toEqual({ valor: 40, estimada: true })
  })
})

describe('escenarios', () => {
  it('FINANCIACIÓN: el mínimo en fecha no tiene punitorio; el saldo paga compensatorio hasta el cierre', () => {
    const e = calcularEscenarioPago({ ...R, pago: 10000 })
    expect(e).toMatchObject({ estado: ESTADOS.EN_TERMINO_MINIMO, financiado: 90000, punitorio: 0, enMora: false })
    expect(e.compensatorio).toBe(7397.26)          // 90.000 × 100%/365 × 30
    expect(e.iva).toBe(1553.42)
    expect(e.costoFinanciero).toBe(8950.68)
    expect(e.totalEstimado).toBe(108950.68)
  })
  it('MORA: no cubrir el mínimo suma punitorio sobre el mínimo impago, sin capitalizar', () => {
    const e = calcularEscenarioPago({ ...R, pago: 0 })
    expect(e.estado).toBe(ESTADOS.SIN_PAGO)
    expect(e.compensatorio).toBe(8219.18)          // 100.000 × 30 días
    expect(e.punitorio).toBe(410.96)               // 10.000 × 50% × 30 días
  })
  it('pagar el total 10 días tarde: compensatorio y punitorio de esos días', () => {
    const e = calcularEscenarioPago({ ...R, pago: 100000, diasAtraso: 10 })
    expect(e).toMatchObject({ estado: ESTADOS.MORA, financiado: 0, compensatorio: 2739.73, punitorio: 136.99 })
  })
  it('sin TNA y con algo que financiar, el costo es null (no $0)', () => {
    const e = calcularEscenarioPago({ ...R, tasas: { tna: 0 }, pago: 10000 })
    expect(e).toMatchObject({ sinTasa: true, costoFinanciero: null })
    expect(calcularEscenarioPago({ ...R, tasas: { tna: 0 }, pago: 100000 }).costoFinanciero).toBe(0)
  })
  it('costo del atraso = el mismo pago tarde menos en fecha', () => {
    const a = calcularCostoAtraso({ ...R, pago: 100000, dias: 10 })
    expect(a).toMatchObject({ deudaOriginal: 100000, costoFinanciacion: 0 })
    expect(a.costoAtraso).toBe(a.tarde.costoFinanciero)
    expect(a.totalEstimado).toBe(r(100000 + a.tarde.costoFinanciero))
  })
  it('el costo del mínimo', () => {
    expect(calcularCostoDelMinimo({ ...R })).toMatchObject({ financiado: 90000, interes: 7397.26, costo: 8950.68 })
    expect(calcularCostoDelMinimo({ ...R, minimo: 0 })).toBeNull()
  })
  it('compara cinco escenarios y marca el más barato', () => {
    const fs = compararEscenarios({ ...R, pagoParcial: 50000, diasTarde: 7 })
    expect(fs.map(f => f.id)).toEqual(['total', 'minimo', 'parcial', 'tarde', 'mora'])
    expect(fs.find(f => f.masBarato).id).toBe('total')
    const costo = (id) => fs.find(f => f.id === id).costoFinanciero
    expect(costo('mora')).toBeGreaterThan(costo('minimo'))
    expect(costo('minimo')).toBeGreaterThan(costo('parcial'))
  })
})
const r = (n) => Math.round(n * 100) / 100

describe('validaciones: avisan, no corrigen', () => {
  it('detecta lo que no cierra', () => {
    const v = validarResumen({ total: 1000, minimo: 2000, pago: 5000, tna: -1, tnaPunitoria: -2, vence: 'x', fechaPago: '2026-09-01', cierre: '2026-09-25', moneda: 'USD' })
    expect(v.map(x => x.campo).sort()).toEqual(['fechaPago', 'minimo', 'moneda', 'pago', 'tna', 'tnaPunitoria', 'vence'])
    expect(validarResumen({ total: 1000, minimo: 0, pago: 0, tna: 0, vence: '2026-10-10' }).map(x => x.campo)).toEqual(['minimo', 'tna'])
  })
})

describe('tasas', () => {
  const t = { financiacionPorMes: { '2026-08': { tna: 68, cft: 120 }, '2026-09': { tna: 75, tnaPunitoria: 37 } },
              condicionesTasa: { tasaPunitoria: 40, cft: 130 } }
  it('resumen > tarjeta > histórico, cada una con su origen', () => {
    const x = tasasDeTarjeta(t, '2026-10')
    expect(x).toMatchObject({ tna: 75, tnaPunitoria: 40, cft: 130 })
    expect(x.origen).toMatchObject({ tna: 'historico', tnaPunitoria: 'tarjeta', cft: 'tarjeta' })
    expect(tasasDeTarjeta(t, '2026-09').origen.tna).toBe('resumen')
  })
  it('evolución en puntos porcentuales, solo con dos datos', () => {
    const ev = evolucionTasas(t, '2026-10')
    expect(ev.tna).toMatchObject({ actual: 75, anterior: 68, variacionPP: 7 })
    expect(ev.tnaPunitoria.variacionPP).toBeUndefined()
  })
})

describe('cargos, redondeo y decisión', () => {
  it('clasifica los renglones del banco', () => {
    expect(clasificarCargo('INTERES POR MORA EN CONSUMO EN PESOS')).toBe('punitorios')
    expect(clasificarCargo('Cargo: INTERESES FINANCIACION')).toBe('compensatorios')
    expect(clasificarCargo('IVA 21%')).toBe('iva')
    expect(clasificarCargo('IMPUESTO DE SELLOS')).toBe('sellos')
    expect(clasificarCargo('PLAN TURBO / MANTENIMIENTO')).toBe('comisiones')
    expect(clasificarCargo('OPERACIONES INDENTIFICADAS CON *')).toBe('otros')
  })
  it('sin falsas precisiones', () => {
    expect(redondearEstimado(7397.26)).toBe(7400)
    expect(redondearEstimado(444703)).toBe(444700)
    expect(redondearEstimado(512.4)).toBe(512)
  })
  it('la decisión es numérica y no inventa plata disponible', () => {
    const esc = compararEscenarios({ ...R, pagoParcial: 50000 })
    const L = decisionDePago({ escenario: calcularEscenarioPago({ ...R, pago: 50000 }), escenarios: esc, fmt: (n) => `$${n}` })
    expect(L[0]).toMatch(/cubrís el mínimo y financiás ≈ \$50000/)
    expect(L.join(' ')).not.toMatch(/pod[eé]s pagar|tu sueldo|te alcanza/i)
  })
})
