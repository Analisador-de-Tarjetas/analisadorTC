// v2.926.0: 📊 el análisis completo de una categoría (los casos del pedido).
import { describe, it, expect } from 'vitest'
import { analisisCompletoDeCategoria, descomponerCambio, modoDeCategoria, textoDelPromedio } from '../analisisCompletoCategoria'
import { desglosarGasto } from '../gastoReal'
import { informeCategoria } from '../pdf/informes/categoria'
import { problemasDe } from '../pdf/definicion'
import { formatMonto } from '../dinero'

let n = 0
const g = (fecha, monto, extra = {}) => ({
  id: `m${++n}`, tipo: 'pago_qr', monto, categoria: 'antojos', fecha, receptor: 'KIOSCO SOL',
  cuenta_origen_id: 'bru', ...extra,
})
const delMes = (lista, mes) => lista.filter(c => c.fecha.startsWith(mes))
const OCT10 = new Date(2026, 9, 10, 12)       // mes en curso: octubre, día 10
const NOV5 = new Date(2026, 10, 5, 12)        // octubre ya cerrado
const CAT = { value: 'antojos', nombre: 'Antojos / dulces' }
const analizar = (historial, mes, hoy, extra = {}) =>
  analisisCompletoDeCategoria({ movs: delMes(historial, mes), historial, mes, hoy, cat: CAT, ...extra })

describe('resumen: el mismo número del encabezado', () => {
  const H = [
    g('2026-10-02', 1000), g('2026-10-03', 3000, { receptor: 'Panadería Lulú' }), g('2026-10-05', 2000),
    g('2026-10-06', 5000, { interna: true, tipo: 'transferencia_enviada' }),                // interna: no suma
    g('2026-10-07', 800, { tipo: 'transferencia_recibida', cuenta_destino_id: 'bru', cuenta_origen_id: null }), // ingreso
    g('2026-10-08', -500),                                                                  // negativo: no suma
  ]
  const a = analizar(H, '2026-10', NOV5)
  it('el total es el gasto real (desglosarGasto) y lo excluido se cuenta aparte', () => {
    expect(a.resumen.total).toBe(desglosarGasto(delMes(H, '2026-10')).gasto)
    expect(a.resumen.total).toBe(6000)
    expect(a.resumen.cantidad).toBe(3)
    expect(a.resumen.registrados).toBe(6)
    expect(a.resumen.excluidos.cantidad).toBe(3)
    expect(a.resumen.ticket).toBe(2000)
    expect(a.resumen.mayor).toMatchObject({ valor: 3000, nombre: 'Panadería Lulú' })
  })
  it('comercios y medios suman exacto el total (nada se cuenta dos veces)', () => {
    expect(a.comercios.reduce((s, c) => s + c.total, 0)).toBe(a.resumen.total)
    expect(a.medios.reduce((s, m) => s + m.total, 0)).toBe(a.resumen.total)
    expect(a.comercios[0]).toMatchObject({ nombre: 'KIOSCO SOL', cantidad: 2, total: 3000, ticket: 1500, pct: 50 })
  })
})

describe('comparativa', () => {
  it('mes en curso: se compara al MISMO día contra el anterior y los promedios', () => {
    const H = [
      g('2026-08-03', 1000), g('2026-08-25', 9000),
      g('2026-09-04', 2000), g('2026-09-20', 50000),        // el 20 no entra (hoy es 10)
      g('2026-10-02', 3000), g('2026-10-09', 1000),
    ]
    const a = analizar(H, '2026-10', OCT10)
    expect(a.enCurso).toBe(true)
    const ant = a.comparativa.lista.find(x => x.id === 'anterior')
    expect(ant.previo).toMatchObject({ total: 2000, cantidad: 1 })
    expect(ant.actual).toMatchObject({ total: 4000, cantidad: 2 })
    expect(ant).toMatchObject({ delta: 2000, pct: 100 })
    expect(ant.label).toMatch(/1–10/)
    const p3 = a.comparativa.lista.find(x => x.id === 'prom3')
    expect(p3.meses).toEqual(['2026-09', '2026-08'])       // antes de agosto no hay historia: no son ceros
    expect(p3.previo.total).toBe(1500)                      // (2000 + 1000) / 2
    expect(a.comparativa.lista.find(x => x.id === 'prom6')).toBeUndefined()   // mismos meses que el de 3
  })

  it('mes cerrado: meses enteros', () => {
    const H = [g('2026-09-04', 2000), g('2026-09-28', 6000), g('2026-10-02', 4000)]
    const a = analizar(H, '2026-10', NOV5)
    expect(a.enCurso).toBe(false)
    expect(a.vsAnterior.previo.total).toBe(8000)
    expect(a.vsAnterior.pct).toBe(-50)
  })

  it('sin base anterior: no hay porcentaje ni "aumentó"', () => {
    const a = analizar([g('2026-10-02', 4000), g('2026-10-03', 1000)], '2026-10', NOV5)
    expect(a.vsAnterior).toBeNull()
    expect(a.comparativa.lista[0]).toMatchObject({ id: 'anterior', sinBase: true })
    expect(a.comparativa.lista[0].pct).toBeUndefined()
    const ids = a.conclusiones.map(c => c.id)
    expect(ids).toContain('sinBase')
    expect(ids).not.toContain('aumento')
    expect(a.conclusiones.filter(c => ['estable', 'aumento', 'baja', 'ticketSube', 'ticketBaja'].includes(c.id))).toEqual([])
  })

  it('la descomposición separa "más compras" de "cada compra más cara" y suma exacto', () => {
    const d = descomponerCambio({ total: 9000, cantidad: 3 }, { total: 4000, cantidad: 2 })
    expect(d.porCantidad + d.porTicket).toBeCloseTo(d.delta, 2)
    expect(d.porCantidad).toBe(2000)   // 1 compra más × ticket anterior 2000
    expect(descomponerCambio({ total: 9000, cantidad: 3 }, { total: 0, cantidad: 0 })).toBeNull()
  })
})

describe('conclusiones que se sostienen en los datos', () => {
  it('aumentó por compras más caras con menos compras', () => {
    const H = [g('2026-09-02', 1000), g('2026-09-03', 1000), g('2026-09-04', 1000), g('2026-09-05', 1000),
               g('2026-10-02', 6000), g('2026-10-03', 6000)]
    const ids = analizar(H, '2026-10', NOV5).conclusiones.map(c => c.id)
    expect(ids).toContain('aumento')
    expect(ids).toContain('masCaroMenosVeces')
  })
  it('bajó porque hubo menos compras', () => {
    const H = [...Array(6)].map((_, i) => g(`2026-09-0${i + 1}`, 1000)).concat([g('2026-10-02', 1000), g('2026-10-03', 1000)])
    const c = analizar(H, '2026-10', NOV5).conclusiones.find(x => x.id === 'baja')
    expect(c.texto).toMatch(/menos compras/)
  })
  it('se mantuvo: cambio chico no es noticia', () => {
    const H = [g('2026-09-02', 10000), g('2026-10-02', 10500)]
    expect(analizar(H, '2026-10', NOV5).conclusiones.map(c => c.id)).toContain('estable')
  })
  it('sin movimientos en el período: lo dice y no inventa nada', () => {
    const a = analizar([g('2026-09-02', 10000)], '2026-10', NOV5)
    expect(a.resumen).toMatchObject({ total: 0, cantidad: 0, ticket: null, mayor: null })
    expect(a.conclusiones.map(c => c.id)).toEqual(['sinMovimientos'])
  })
})

describe('el resto de las dimensiones', () => {
  it('movimientos sin comercio van a "Sin comercio identificado"', () => {
    const a = analizar([g('2026-10-02', 1000, { receptor: '' }), g('2026-10-03', 2000)], '2026-10', NOV5)
    expect(a.comercios.find(c => c.sinComercio)).toMatchObject({ nombre: 'Sin comercio identificado', total: 1000 })
  })
  it('finalidad sin clasificar y comportamiento, por separado y sin asignar nada', () => {
    const movs = [g('2026-10-02', 1000, { finalidad: 'variable', recurrencia: 'recurrente' }), g('2026-10-03', 3000)]
    const a = analizar(movs, '2026-10', NOV5)
    expect(a.finalidades.sinClasificar).toMatchObject({ cantidad: 1, total: 3000 })
    expect(a.comportamiento.filas[0]).toMatchObject({ id: 'recurrente', total: 1000 })
    expect(a.comportamiento.sinClasificar.total).toBe(3000)
    expect(movs[1].finalidad).toBeUndefined()
  })
  it('con tope: estado y conclusión; sin tope: nada inventado', () => {
    const H = [g('2026-10-02', 6000), g('2026-10-03', 6000)]
    const con = analizar(H, '2026-10', NOV5, { cat: { ...CAT, tope: 10000 } })
    expect(con.tope).toMatchObject({ hay: true, tope: 10000, gastado: 12000, pct: 120 })
    expect(con.conclusiones.map(c => c.id)).toContain('topeSuperado')
    expect(analizar(H, '2026-10', NOV5).tope).toBeNull()
  })
  it('el bloque: tope del bloque aparte y peso de la categoría adentro', () => {
    const H = [g('2026-10-02', 3000)]
    const otra = { id: 'x1', tipo: 'pago_qr', monto: 7000, categoria: 'super', fecha: '2026-10-03', cuenta_origen_id: 'bru' }
    const a = analizar(H, '2026-10', NOV5, {
      bloque: { id: 'dia', nombre: 'Día a día', tope: 20000 }, historialBloque: [...H, otra] })
    expect(a.topeBloque).toMatchObject({ hay: true, de: 'bloque', gastado: 10000 })
    expect(a.enBloque).toMatchObject({ pct: 30, total: 10000 })
  })
  it('pocas compras: los hábitos no se afirman', () => {
    const a = analizar([g('2026-10-02', 1000)], '2026-10', NOV5)
    expect(a.habitos.suficiente).toBe(false)
    expect(a.habitos.diaMasCompras).toBeNull()
    expect(a.conclusiones.map(c => c.id)).toContain('pocosDatos')
  })
  it('una categoría de lo que entra se analiza por lo que entró', () => {
    const v = [g('2026-10-02', 200000, { tipo: 'transferencia_recibida', cuenta_destino_id: 'bru', cuenta_origen_id: null })]
    expect(modoDeCategoria(v)).toBe('ingreso')
    const a = analisisCompletoDeCategoria({ movs: v, historial: v, mes: '2026-10', hoy: NOV5, cat: CAT, modo: 'ingreso' })
    expect(a.resumen.total).toBe(200000)
    expect(a.finalidades).toBeNull()
  })
  it('todos los meses: sin comparativa, con la serie', () => {
    const H = [g('2026-09-02', 1000), g('2026-10-02', 2000)]
    const a = analisisCompletoDeCategoria({ movs: H, historial: H, mes: '', hoy: NOV5, cat: CAT })
    expect(a.comparativa).toBeNull()
    expect(a.serie.filter(s => !s.sinHistorial).map(s => s.total)).toEqual([1000, 2000, 0])
  })
})

describe('el PDF dice lo mismo que la pantalla', () => {
  it('la definición está completa y el gasto real es el del análisis', () => {
    const H = [g('2026-09-02', 1000), g('2026-10-02', 3000), g('2026-10-03', 1000)]
    const a = analizar(H, '2026-10', NOV5)
    const def = informeCategoria({ a, cat: CAT, movs: delMes(H, '2026-10'), hoy: '2026-11-05' })
    expect(problemasDe(def)).toEqual([])
    const k = def.bloques.find(b => b.tipo === 'kpis')
    expect(k.items[0].valor).toBe(formatMonto(a.resumen.total, 'ARS'))
    expect(def.bloques.some(b => b.tipo === 'tabla' && b.columnas[0].label === 'Contra')).toBe(true)
  })
})

// v2.928.0: el promedio mensual dice de qué meses sale
describe('el promedio mensual, con sus meses', () => {
  it('con un mes en curso: los meses del promedio, cortados al mismo día', () => {
    const H = [g('2026-08-03', 1000), g('2026-08-25', 9000), g('2026-09-04', 2000), g('2026-10-02', 3000)]
    const p = analizar(H, '2026-10', OCT10).resumen.promedio
    expect(p).toMatchObject({ meses: ['2026-08', '2026-09'], cantidadMeses: 2, alDia: 10, valor: 1500, sinMovimientos: 0 })
    expect(textoDelPromedio(p)).toMatch(/2 meses \(Agosto de 2026 a Septiembre de 2026\), cada uno del 1 al 10/i)
  })
  it('todos los meses: solo meses completos, sin el mes en curso, y los meses sin movimientos se dicen', () => {
    const H = [g('2026-07-02', 3000), g('2026-09-02', 1000), g('2026-10-02', 2000)]
    const a = analisisCompletoDeCategoria({ movs: H, historial: H, mes: '', hoy: OCT10, cat: CAT })
    expect(a.resumen.promedio).toMatchObject({ meses: ['2026-07', '2026-08', '2026-09'], excluyeMesEnCurso: true,
                                               sinMovimientos: 1, soloConGasto: 2000 })
    expect(a.resumen.promedioMensual).toBeCloseTo(1333.33, 2)
    const t = textoDelPromedio(a.resumen.promedio)
    expect(t).toMatch(/sin el mes en curso/)
    expect(t).toMatch(/1 sin movimientos cuenta como \$0 \(solo los meses con gasto: \$ 2\.000\)/)
  })
  it('sin meses completos no hay promedio (y se dice por qué)', () => {
    const H = [g('2026-10-02', 2000)]
    const a = analisisCompletoDeCategoria({ movs: H, historial: H, mes: '', hoy: OCT10, cat: CAT })
    expect(a.resumen.promedioMensual).toBeNull()
    expect(textoDelPromedio(a.resumen.promedio)).toMatch(/mes en curso/)
  })
})

describe('los casilleros sin clasificar se pueden abrir', () => {
  it('trae los ids de cada finalidad, de "sin clasificar" y de "sin marcar" (los mismos que suman)', () => {
    const movs = [g('2026-10-02', 1000, { finalidad: 'variable', recurrencia: 'recurrente' }), g('2026-10-03', 3000),
                  g('2026-10-04', 500, { interna: true, tipo: 'transferencia_enviada' })]
    const a = analizar(movs, '2026-10', NOV5)
    expect(a.finalidades.ids.sin).toEqual([movs[1].id])
    expect(a.finalidades.ids.variable).toEqual([movs[0].id])
    expect(a.comportamiento.sinClasificar.ids).toEqual([movs[1].id])
    expect(a.comportamiento.filas[0].ids).toEqual([movs[0].id])
  })
})
