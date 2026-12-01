// src/utils/calendarioMes.js
// v2.270.0: armar el mes del calendario.
//
// Antes cada celda decía el día y un número. Con eso el calendario servía para
// una sola cosa: ver qué día se gastó más. Pero un día no es un número — es
// "gasté 40 lucas en el super y me entró el sueldo", y eso se puede contar en
// la misma celda si se elige bien qué mostrar.
//
// Cada día ahora trae, además del total: lo que entró, en qué se fue (los
// íconos de las categorías que más pesaron), cuántos movimientos hubo y qué se
// vence ese día.
//
// La clasificación (qué es gasto, qué es ingreso) y los vencimientos se
// INYECTAN: dependen de reglas que viven en otro lado y este archivo es
// aritmética de fechas.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Monto abreviado para que entre en la celda: 12k / 1,2M */
export function montoCorto(n) {
  const v = Math.abs(num(n))
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')}M`
  if (v >= 1_000)     return `${Math.round(v / 1_000)}k`
  return String(Math.round(v))
}

/**
 * Intensidad del mapa de calor. Verde si ese día entró más de lo que salió.
 * Se mantiene igual que en v2.77.0: la escala ya estaba bien calibrada.
 */
export function claseCalor(gasto, ingreso, maxGasto) {
  if (ingreso > gasto && ingreso > 0) return gasto > 0 ? 'bg-emerald-100' : 'bg-emerald-50'
  if (!gasto) return 'bg-white'
  const r = gasto / (maxGasto || 1)
  if (r > 0.75) return 'bg-rose-200'
  if (r > 0.5)  return 'bg-rose-100'
  if (r > 0.25) return 'bg-orange-100'
  return 'bg-amber-50'
}

/**
 * El mes completo, listo para pintar.
 *
 * @param comprobantes   todos (se filtran acá)
 * @param mesKey         'YYYY-MM'
 * @param opciones.esGasto(c)      → ¿cuenta como gasto del hogar?
 * @param opciones.esIngreso(c)    → ¿cuenta como ingreso?
 * @param opciones.signoDe(c)      v2.289.0: para el calendario de UNA CUENTA.
 *                 Devuelve cuánto movió el saldo (negativo = salió, positivo =
 *                 entró, 0 = no lo movió). Cuando está, manda sobre
 *                 esGasto/esIngreso y sobre `c.monto`: mirando una cuenta el
 *                 monto del comprobante no dice nada por sí solo —el mismo
 *                 movimiento le suma a una cuenta y le resta a la otra—.
 * @param opciones.iconoCategoria(valor) → el emoji de una categoría
 * @param opciones.vencimientos    [{ fecha, icono, titulo, monto, tipo }]
 * @param opciones.hoy             para el promedio del mes en curso
 *
 * @returns { grilla, stats, maxGasto } — `grilla` arranca con los huecos que
 *          hacen falta para que el 1° caiga en su día de la semana (lunes = 0).
 */
export function armarMesCalendario(comprobantes = [], mesKey, opciones = {}) {
  const {
    esGasto = () => false, esIngreso = () => false, signoDe = null,
    iconoCategoria = () => '', vencimientos = [], hoy = new Date(),
  } = opciones

  const [anio, mes] = String(mesKey || '').split('-').map(Number)
  if (!anio || !mes) return { grilla: [], stats: vacio(), maxGasto: 0 }

  const porFecha = {}
  const dia = (f) => porFecha[f] || (porFecha[f] = {
    movs: [], gasto: 0, ingreso: 0, porCategoria: {}, vencimientos: [],
  })

  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const f = String(c?.fecha || '')
    if (f.slice(0, 7) !== mesKey) return

    // v2.289.0: por cuenta manda el impacto en el saldo; por hogar, las reglas
    // de gasto/ingreso de siempre
    if (signoDe) {
      const v = num(signoDe(c))
      if (!v) return                 // no movió esta cuenta: ni se cuenta
      const d = dia(f)
      d.movs.push(c)
      if (v < 0) {
        d.gasto = r2(d.gasto + -v)
        const cat = c.categoria || 'otro'
        d.porCategoria[cat] = r2((d.porCategoria[cat] || 0) + -v)
      } else {
        d.ingreso = r2(d.ingreso + v)
      }
      return
    }

    const d = dia(f)
    d.movs.push(c)
    const monto = num(c.monto)
    if (esGasto(c)) {
      d.gasto = r2(d.gasto + monto)
      // En qué se fue: se acumula por categoría para poder mostrar los íconos
      const cat = c.categoria || 'otro'
      d.porCategoria[cat] = r2((d.porCategoria[cat] || 0) + monto)
    } else if (esIngreso(c)) {
      d.ingreso = r2(d.ingreso + monto)
    }
  })

  ;(Array.isArray(vencimientos) ? vencimientos : []).forEach(v => {
    const f = String(v?.fecha || '')
    if (f.slice(0, 7) !== mesKey) return
    dia(f).vencimientos.push(v)
  })

  const ultimoDia = new Date(anio, mes, 0).getDate()
  let inicio = new Date(anio, mes - 1, 1).getDay() - 1 // lunes = 0
  if (inicio < 0) inicio = 6

  const grilla = []
  for (let i = 0; i < inicio; i++) grilla.push(null)
  for (let d = 1; d <= ultimoDia; d++) {
    const fecha = `${mesKey}-${String(d).padStart(2, '0')}`
    const info = porFecha[fecha] || { movs: [], gasto: 0, ingreso: 0, porCategoria: {}, vencimientos: [] }
    // Las categorías que más pesaron ese día, con su ícono. Son las que se
    // dibujan en la celda: dicen EN QUÉ se fue sin tener que abrir el día.
    const categorias = Object.entries(info.porCategoria)
      .sort((a, b) => b[1] - a[1])
      .map(([valor, total]) => ({ valor, total, icono: iconoCategoria(valor) || '•' }))
    grilla.push({
      dia: d, fecha, ...info, categorias,
      cantidad: info.movs.length,
      neto: r2(info.ingreso - info.gasto),
      finDeSemana: [0, 6].includes(new Date(anio, mes - 1, d).getDay()),
    })
  }

  const conDatos = grilla.filter(Boolean)
  const gastoTotal = r2(conDatos.reduce((s, d) => s + d.gasto, 0))
  const conGasto = conDatos.filter(d => d.gasto > 0)
  const pico = conGasto.reduce((mx, d) => d.gasto > (mx?.gasto || 0) ? d : mx, null)
  // En el mes en curso el promedio se divide por los días que YA pasaron: con
  // los 31 del mes, el día 3 te diría que gastás una miseria por día.
  const mesActual = mesKey === `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  const diasBase = mesActual ? Math.max(1, hoy.getDate()) : ultimoDia

  return {
    grilla,
    maxGasto: pico?.gasto || 0,
    stats: {
      gastoTotal,
      ingresoTotal: r2(conDatos.reduce((s, d) => s + d.ingreso, 0)),
      promedioDiario: r2(gastoTotal / diasBase),
      pico,
      cantMovs: conDatos.reduce((s, d) => s + d.cantidad, 0),
      diasConGasto: conGasto.length,
      diasSinGasto: (mesActual ? Math.min(diasBase, ultimoDia) : ultimoDia) - conGasto.length,
      diaMasBarato: conGasto.length
        ? conGasto.reduce((mn, d) => d.gasto < mn.gasto ? d : mn) : null,
      vencimientos: conDatos.reduce((s, d) => s + d.vencimientos.length, 0),
    },
  }
}

function vacio() {
  return {
    gastoTotal: 0, ingresoTotal: 0, promedioDiario: 0, pico: null, cantMovs: 0,
    diasConGasto: 0, diasSinGasto: 0, diaMasBarato: null, vencimientos: 0,
  }
}
