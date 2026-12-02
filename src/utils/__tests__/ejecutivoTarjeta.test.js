// v3.25.0: 🧠 el resumen ejecutivo de una tarjeta — por SU cierre, con los números de la pantalla de Tarjeta.
import { describe, it, expect } from 'vitest'
import { lecturaDeTarjetas, REGLAS_TARJETA } from '../informes/ejecutivoTarjeta'
import { datosDeMes, deudaPorCuotas } from '../tarjetas'

const fmt = (v) => `$${Math.round(v * 100) / 100}`
// cierra el 20, vence el 5: el resumen de diciembre va del 21/10… no: del 21/11 anterior? → cierre 20/11, vence 05/12
const VISA = { id: 'v', nombre: 'VISA', tipo: 'tarjeta_credito', moneda: 'ARS', diaCierre: 20, diaVencimiento: 5, limite: { total: 1000000 },
  pagoMinimoPorMes: { '2026-12': 50000 }, condicionesTasa: { tasaFinanciacion: 80 } }
const MASTER = { id: 'm', nombre: 'MASTER', tipo: 'tarjeta_credito', moneda: 'ARS', diaCierre: 28, diaVencimiento: 10, limite: { total: 500000 } }
const g = (id, monto, fecha, extra = {}) => ({ id, tipo: 'pago_tarjeta', monto, fecha, hora: '10:00', cuenta_origen_id: 'v', cuotas: 1, ...extra })
const COMPS = [
  // ciclo del resumen de NOVIEMBRE (21/09 – 20/10)
  g('a', 100000, '2026-10-05', { categoria: 'supermercado' }),
  g('tv', 600000, '2026-10-10', { cuotas: 6, categoria: 'electronica' }),
  // ciclo del resumen de DICIEMBRE (21/10 – 20/11)
  g('b', 150000, '2026-11-05', { categoria: 'supermercado' }),
  g('c', 80000, '2026-11-08', { categoria: 'restaurante' }),
  g('d', 80000, '2026-11-15', { categoria: 'restaurante' }),
  g('int', 12000, '2026-11-18', { receptor: 'INTERESES FINANCIACION' }),
  g('com', 3000, '2026-11-19', { receptor: 'COMISION MANTENIMIENTO' }),
  // después del cierre del 20/11: va al resumen de ENERO
  g('e', 40000, '2026-11-25', { categoria: 'supermercado' }),
  // pago del resumen de noviembre, a medias
  { id: 'p', tipo: 'transferencia_enviada', monto: 150000, fecha: '2026-11-04', cuenta_destino_id: 'v', interna: true, pago_resumen_tarjeta: true, resumen_mes: '2026-11' },
]
const leer = (extra = {}) => lecturaDeTarjetas({ tarjetas: [VISA], comprobantes: COMPS, mes: '2026-12', hoy: '2026-11-28', fmt, ...extra })

describe('🧠 el resumen de la tarjeta, por su cierre', () => {
  const r = leer()
  it('total, pagado y falta = los de la pantalla de Tarjeta (datosDeMes)', () => {
    const d = datosDeMes(VISA, COMPS, '2026-12')
    expect(r.resumen.total).toBe(Math.round(d.totalEsteMes * 100) / 100)
    expect(r.resumen).toMatchObject({ cierre: '2026-11-20', vence: '2026-12-05', estado: 'aPagar', diasParaVencer: 7, minimo: 50000 })
  })
  it('la compra del 25/11 (después del cierre) NO está en este resumen', () => {
    expect(r.consumo.porCategoria.find(c => c.categoria === 'supermercado').total).toBe(150000)
  })
  it('de qué está hecho: consumo nuevo, cuotas de antes y cargos', () => {
    expect(r.composicion).toMatchObject({ nuevas: 310000, arrastradas: 100000, cargos: 15000 })
  })
  it('el costo financiero por clase: intereses ≠ comisión', () => {
    expect(r.costos).toEqual(expect.arrayContaining([{ id: 'interes_financiacion', monto: 12000 }, { id: 'comision', monto: 3000 }]))
  })
  // Analisador: sin pagos registrados, las reglas que salen de "lo pagado" no se evalúan (SIN_PAGOS)
  it('🚦 reglas: intereses → amarillo; las de pagos no se evalúan', () => {
    const DE_PAGOS = ['impago', 'parcial', 'anteriorParcial', 'atraso', 'dolares']
    expect(r.situacion.reglas.map(x => x.id)).toEqual(REGLAS_TARJETA.map(x => x.id).filter(id => !DE_PAGOS.includes(id)))
    expect(r.situacion.color).toBe('amarillo')
    expect(r.situacion.motivos.map(m => m.id)).toEqual(expect.arrayContaining(['financiacion']))
    expect(r.situacion.motivos.map(m => m.id)).not.toContain('anteriorParcial')
  })
  it('sin "pagado", "faltan" ni "sin pagar" en el diagnóstico', () => {
    const textos = [...r.diagnostico.map(d => d.texto), ...r.situacion.motivos.map(m => m.texto)].join(' ')
    expect(textos).not.toMatch(/pagado|faltan|sin pagar|se pagaron/i)
  })
  it('cuánto cuesta pagar solo el mínimo (Costo de tarjeta), con la tasa cargada', () => {
    expect(r.costoMinimo.costo).toBeGreaterThan(0)
    expect(r.recomendaciones.find(x => x.id === 'minimo').evidencia).toMatch(/mínimo/)
  })
  it('deuda = deudaPorCuotas; cuándo se libera el plan del TV', () => {
    expect(r.deuda.total).toBe(Math.round(deudaPorCuotas(VISA, COMPS, '2026-11').total * 100) / 100)
    expect(r.libera[0]).toMatchObject({ mes: '2027-05', monto: 100000, planes: 1 })
  })
  it('plan de acción: tenés que pagar el resumen con su vencimiento, separar el próximo', () => {
    expect(r.plan[0]).toMatchObject({ tipo: 'pagar', cuando: '2026-12-05', importe: r.resumen.total })
    expect(r.plan[0].accion).toMatch(/^Tenés que pagar/)
    expect(r.plan.some(p => p.tipo === 'separar')).toBe(true)
  })
  it('✅ todos los controles cierran contra la pantalla', () => {
    expect(r.verificacion.controles.filter(c => c.estado === 'difiere')).toEqual([])
    expect(r.verificacion.controles.find(c => c.id === 'ciclo').estado).toBe('ok')
    expect(r.verificacion.controles.find(c => c.id === 'proximo').estado).toBe('ok')
  })
})

describe('🧠 todas las tarjetas: cada una con SU cierre', () => {
  const M = [{ id: 'm1', tipo: 'pago_tarjeta', monto: 70000, fecha: '2026-11-27', cuenta_origen_id: 'm', cuotas: 1, categoria: 'ropa' }]
  const r = lecturaDeTarjetas({ tarjetas: [VISA, MASTER], comprobantes: [...COMPS, ...M], mes: '2026-12', hoy: '2026-11-28', fmt })
  it('la compra del 27/11 en la MASTER (cierra el 28) entra en SU resumen de diciembre', () => {
    const solo = lecturaDeTarjetas({ tarjetas: [MASTER], comprobantes: M, mes: '2026-12', hoy: '2026-11-28', fmt })
    expect(solo.resumen).toMatchObject({ total: 70000, cierre: '2026-11-28', estado: 'abierto' })
    expect(r.resumen.total).toBe(leer().resumen.total + 70000)
  })
  it('el semáforo es el peor de las tarjetas y dice de cuál es cada motivo', () => {
    expect(r.situacion.color).toBe('amarillo')
    expect(r.situacion.motivos[0].texto).toMatch(/^VISA: /)
  })
})

// ── v3.26.0: FLEX, puntualidad, costo del año, fin de la deuda ──
describe('🍊 FLEX, ⏰ puntualidad, 💸 el año y 📉 el fin de la deuda', () => {
  const N = { id: 'n', nombre: 'NARANJA', tipo: 'tarjeta_credito', moneda: 'ARS', diaCierre: 20, diaVencimiento: 10,
    pagoMinimoPorMes: { '2026-10': 100000 } }
  const h = (id, monto, fecha, extra = {}) => ({ id, tipo: 'pago_tarjeta', monto, fecha, cuenta_origen_id: 'n', cuotas: 1, ...extra })
  const C = [
    h('compra', 300000, '2026-09-05', { categoria: 'supermercado' }),                       // resumen de octubre
    // dos FLEX: el segundo se toma con el primero activo
    h('f1', 360000, '2026-09-25', { cuotas: 6, refinanciacion: true, interes_total: 60000, receptor: 'OPCION ELEGIDA 09/26' }),
    h('f2', 240000, '2026-10-25', { cuotas: 3, receptor: 'OPCION ELEGIDA 10/26' }),             // importado, sin interés declarado
    h('pun', 8000, '2026-10-15', { receptor: 'INTERESES PUNITORIOS' }),                         // cae en el resumen de noviembre
    // el resumen de octubre (vence 10/10) se cubrió el 12/10: 2 días tarde
    { id: 'p', tipo: 'transferencia_enviada', monto: 300000, fecha: '2026-10-12', cuenta_destino_id: 'n', interna: true, pago_resumen_tarjeta: true, resumen_mes: '2026-10' },
  ]
  const r = lecturaDeTarjetas({ tarjetas: [N], comprobantes: C, mes: '2026-12', hoy: '2026-11-28', fmt })
  it('FLEX: lo que queda, cuándo termina, el interés declarado y el encadenado', () => {
    expect(r.flex.activos).toBe(2)
    expect(r.flex.encadenados).toBe(1)
    expect(r.flex.sinDeclarar).toBe(1)
    expect(r.flex.termina).toBe('2027-04')
    const f1 = r.flex.planes.find(f => f.id === 'f1')
    expect(f1).toMatchObject({ interes: 60000, cuotasRestantes: 4 })
    expect(f1.interesRestante).toBe(40000)
    expect(r.situacion.reglas.find(x => x.id === 'flexEncadenado').cumple).toBe(true)
    expect(r.plan.some(p => /Declarar el capital de 1 FLEX/.test(p.accion))).toBe(true)
  })
  it('⏰ el resumen de octubre se cubrió 2 días tarde y el siguiente trajo punitorios', () => {
    const oct = r.puntualidad.find(p => p.mes === '2026-10')
    expect(oct).toMatchObject({ estado: 'tarde', atraso: 2, fechaCubierto: '2026-10-12', punitoriosDespues: 8000 })
    // Analisador: sin pagos registrados no se recomienda nada por atrasos (SIN_PAGOS)
    expect(r.recomendaciones.find(x => x.id === 'atraso')).toBeUndefined()
  })
  it('💸 el costo de los últimos 12 resúmenes, por clase', () => {
    expect(r.anual.meses).toHaveLength(12)
    expect(r.anual.porTipo.interes_mora).toBe(8000)
    expect(r.anual.porTipo.interes_financiacion).toBe(20000)   // 2 cuotas del f1 (oct–nov) a 10.000 de interés cada una
    expect(r.anual.total).toBe(28000)
  })
  it('📉 sin compras nuevas, la deuda termina con el último resumen con cuotas', () => {
    expect(r.finDeuda).toMatchObject({ ultimoResumen: '2027-04', meses: 4 })
  })
  it('las compras más grandes del ciclo (sin FLEX ni cargos)', () => {
    const oct = lecturaDeTarjetas({ tarjetas: [N], comprobantes: C, mes: '2026-10', hoy: '2026-11-28', fmt })
    expect(oct.topCompras.map(c => c.id)).toEqual(['compra'])
  })
  it('sin límite cargado: el plan lo propone', () => {
    expect(r.plan.some(p => p.limite)).toBe(true)
  })
})

// v3.28.0: el resumen de la tarjeta en PDF — mismos números, PDF válido
import { resumenTarjetaPDF } from '../pdf/informes/tarjetaEjecutivo'
import { problemasDe } from '../pdf/definicion'
import { generarPDF } from '../pdf/motor'
describe('🖨️ el resumen de la tarjeta en PDF', () => {
  const r = lecturaDeTarjetas({ tarjetas: [VISA], comprobantes: COMPS, mes: '2026-12', hoy: '2026-11-28', fmt })
  it('es válido y dice lo mismo que la pantalla', async () => {
    const def = resumenTarjetaPDF(r)
    expect(problemasDe(def)).toEqual([])
    const t = JSON.stringify(def.bloques)
    for (const x of r.recomendaciones) expect(t).toContain(x.problema)
    for (const p of r.plan) expect(t).toContain(p.accion)
    expect(def.periodoDetalle).toMatch(/cierre 20\/11 · vence 05\/12/)
    expect((await generarPDF(def)).paginas).toBeGreaterThanOrEqual(1)
  })
})
