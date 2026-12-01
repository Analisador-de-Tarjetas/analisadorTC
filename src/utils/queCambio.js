// src/utils/queCambio.js
// v2.802.0: 🔍 ¿QUÉ CAMBIÓ? — el mes contra el anterior y contra el promedio
// reciente, en pocas líneas: las categorías que más se movieron, las cuotas de
// tarjeta, los servicios, lo que entró y el sobrante.
//
// ⚠️ NINGUNA REGLA NUEVA. Cada número es el de 📈 Mes a mes
// (`comparacionMensual.js`: gasto real por categoría, ingresos genuinos, el
// versus de caja) y el de las tarjetas (`compromisoDelMes`). Y no se inventan
// causas: se dice CUÁNTO cambió cada cosa, no POR QUÉ.
//
// ⚠️ EL MES EN CURSO SE COMPARA AL MISMO DÍA. El 5 de octubre contra septiembre
// entero diría que todo bajó; se compara contra los primeros 5 días de cada mes
// anterior (`alDia`). Las cuotas no se cortan: el resumen del mes es uno solo.
import {
  indexarPorMes, totalesDelMes, versusDelMes, movimientosDeClave, cortarAlDia, avanceDelMes,
  estadoDeRenglon, clavesPresentes, explicarCambioDeSobrante, mesesHasta, ESTADOS_RENGLON,
} from './comparacionMensual'
import { montoGastoReal } from './gastoReal'
import { compromisoDelMes } from './compromisoTarjetas'
import { sumarMesesKey } from './fechasMes'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** Una fila comparada: contra el anterior y contra el promedio de los previos con dato. */
function fila(id, nombre, tipo, actual, anterior, previos) {
  const conDato = previos.filter(v => v > 0)
  const promedio = conDato.length ? r2(conDato.reduce((a, b) => a + b, 0) / conDato.length) : null
  return {
    id, nombre, tipo,
    actual: r2(actual), anterior: r2(anterior), dif: r2(actual - anterior),
    promedio, difPromedio: promedio === null ? null : r2(actual - promedio),
    // "Apareció" no es "subió": sin base no hay comparación que hacer
    nuevo: !(anterior > 0) && actual > 0,
  }
}

/**
 * @param comprobantes  todos
 * @param tarjetas      las cuentas tarjeta_credito (para las cuotas)
 * @param mes           'YYYY-MM' a mirar
 * @param hoy           Date (decide si el mes está en curso)
 * @param labelCat      (value) => nombre de la categoría
 * @param dicc          lo aprendido de las recargas (`aprenderClases`), como Mes a mes
 * @param maxCategorias cuántas categorías mostrar (las que más se movieron en plata)
 */
export function queCambio({ comprobantes = [], tarjetas = [], mes, hoy = new Date(), labelCat = (v) => v,
                            dicc = null, mesesPromedio = 3, maxCategorias = 4 } = {}) {
  if (!mes) return { filas: [], gasto: null, hayDatos: false }
  // v2.807.0: el corte al día es UNO (`cortarAlDia`, el mismo de Mes a mes)
  const { enCurso, dia: diaHoy, diasMes } = avanceDelMes(mes, hoy)
  const dia = enCurso ? diaHoy : null
  const idxCompleto = indexarPorMes(comprobantes)
  const idx = enCurso ? cortarAlDia(idxCompleto, dia) : idxCompleto
  const anterior = sumarMesesKey(mes, -1)
  const previos = Array.from({ length: mesesPromedio }, (_, i) => sumarMesesKey(mes, -(i + 1)))

  // ── Categorías: las que más movieron el total, en PLATA (no en %) ──
  const egresos = (m) => totalesDelMes(idx, m, 'egreso', { labelCat }).porClave
  const eAct = egresos(mes), ePrev = previos.map(egresos)
  // v2.803.0: el gasto TOTAL va aparte (no es una fila): lo usa el Centinela
  // para el aviso bueno ("gastaste $X menos"), con el mismo corte al día.
  const sumaDe = (mapa) => Object.values(mapa || {}).reduce((s, v) => s + num(v), 0)
  const gasto = fila('gasto', 'Gasto total', 'gasto', sumaDe(eAct), sumaDe(ePrev[0]), ePrev.map(sumaDe))
  const claves = [...new Set([...Object.keys(eAct), ...Object.keys(ePrev[0] || {})])]
  const categorias = claves
    .map(k => fila(`cat:${k}`, k, 'gasto', num(eAct[k]), num(ePrev[0]?.[k]), ePrev.map(p => num(p[k]))))
    .filter(f => Math.abs(f.dif) >= Math.max(1000, f.anterior * 0.05))
    .sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif))
    .slice(0, maxCategorias)
    .map(f => ({ ...f, explicacion: explicarCambio(f, idx, mes, anterior, labelCat) }))
  // v2.807.0: el estado sin ambigüedad ("Nuevo en tu historial", "Volvió",
  // "Todavía no aparece"…). El historial se mira entero (sin corte), 24 meses.
  const historia = clavesPresentes(mesesHasta(sumarMesesKey(anterior, -1), 24)
    .map(m => totalesDelMes(idxCompleto, m, 'egreso', { labelCat }).porClave))
  const anteriorCompleto = enCurso ? totalesDelMes(idxCompleto, anterior, 'egreso', { labelCat }).porClave : null
  categorias.forEach(f => {
    const k = f.nombre
    f.estado = estadoDeRenglon({ actual: f.actual, previo: f.anterior, enCurso,
      previoCompleto: anteriorCompleto ? num(anteriorCompleto[k]) : null, aparecioAntes: historia.has(k) })
  })

  // ── Cuotas de tarjeta (el resumen que vence ese mes, entero) ──
  const cuotas = (m) => compromisoDelMes(tarjetas, comprobantes, m).total
  const cuotasFila = tarjetas.length
    ? fila('cuotas', 'Cuotas de tarjeta', 'gasto', cuotas(mes), cuotas(anterior), previos.map(cuotas))
    : null

  // ── Servicios: los pagos atados a un servicio del hogar ──
  const servicios = (m) => r2((idx.get(m) || []).filter(c => c?.servicio_id && (c.moneda || 'ARS') === 'ARS')
    .reduce((s, c) => s + montoGastoReal(c), 0))
  const servFila = fila('servicios', 'Servicios', 'gasto', servicios(mes), servicios(anterior), previos.map(servicios))

  // ── Lo que entró y el sobrante (el versus de caja, como el Sobrante) ──
  const ingresos = (m) => totalesDelMes(idx, m, 'ingreso', { dicc }).total
  const ingFila = fila('ingresos', 'Ingresos', 'ingreso', ingresos(mes), ingresos(anterior), previos.map(ingresos))
  const sobr = (m) => versusDelMes(idx, m, { dicc }).balance
  const sobrFila = fila('sobrante', 'Sobrante', 'sobrante', sobr(mes), sobr(anterior), previos.map(sobr))
  // v2.807.0: 🧠 ¿por qué cambió? — la misma cuenta del versus, partida
  sobrFila.explicacion = explicarCambioDeSobrante(versusDelMes(idx, mes, { dicc }), versusDelMes(idx, anterior, { dicc }))

  const resumen = [cuotasFila, servFila, ingFila, sobrFila]
    .filter(f => f && (f.actual !== 0 || f.anterior !== 0))
  const filas = [...categorias, ...resumen]
  return { mes, anterior, alDia: dia, diasMes, enCurso, filas, gasto, hayDatos: filas.length > 0 }
}

/**
 * v2.804.0: ¿la categoría se movió por COMPRAR MÁS VECES o por PAGAR MÁS CADA
 * VEZ? Con los movimientos que forman cada renglón (`movimientosDeClave`, los
 * mismos que lista 📈 Mes a mes) la cuenta es exacta:
 *   dif = (n₁ − n₀) × promedio₀  +  n₁ × (promedio₁ − promedio₀)
 * Sin compras en alguno de los dos meses no hay explicación (apareció o
 * desapareció): null, y se dice solo cuánto cambió.
 */
function explicarCambio(f, idx, mes, anterior, labelCat) {
  const clave = String(f.id).slice(4)
  const n1 = movimientosDeClave(idx, mes, clave, 'egreso', { labelCat }).length
  const n0 = movimientosDeClave(idx, anterior, clave, 'egreso', { labelCat }).length
  if (!(n0 > 0 && n1 > 0) || !(f.anterior > 0)) return null
  const prom0 = f.anterior / n0
  const porCantidad = r2((n1 - n0) * prom0)
  return { cantidadActual: n1, cantidadAnterior: n0, porCantidad, porTicket: r2(f.dif - porCantidad) }
}

/** ¿Este cambio es bueno o malo? Gastar más es malo; entrar o sobrar más es bueno. */
export const tonoDelCambio = (f) => {
  if (!f || Math.abs(f.dif) < 1) return 'igual'
  const sube = f.dif > 0
  return f.tipo === 'gasto' ? (sube ? 'malo' : 'bueno') : (sube ? 'bueno' : 'malo')
}

/** El rótulo del estado de una fila (lo que antes era un "Apareció" suelto). */
export const rotuloDeEstado = (estado) => ESTADOS_RENGLON[estado] || ''

/**
 * v2.807.0: 🧠 LECTURA DEL MES — unas pocas frases armadas SOLO con los números
 * de `queCambio`. No hay IA ni adjetivos: cada frase sale de una fila y dice lo
 * que la fila demuestra. "Principalmente por X" solo si X explica al menos la
 * mitad del cambio y va en el mismo sentido; si no, se dice el cambio solo.
 * @returns string[] (como mucho 4)
 */
export function lecturaDelMes(cambio, { fmt = (v) => `$${Math.round(num(v)).toLocaleString('es-AR')}`, nombreMes = (m) => m } = {}) {
  if (!cambio?.hayDatos) return []
  const fila = (id) => cambio.filas.find(f => f.id === id)
  const cuando = cambio.alDia ? ' al mismo día' : ''
  const out = []
  const ing = fila('ingresos')
  if (ing && ing.anterior > 0 && ing.actual > 0 && Math.abs(ing.dif) >= Math.max(1000, ing.anterior * 0.02)) {
    out.push(`Los ingresos vienen ${ing.dif > 0 ? 'por encima' : 'por debajo'} de ${nombreMes(cambio.anterior)}${cuando} (${ing.dif > 0 ? '+' : '−'}${fmt(Math.abs(ing.dif))}).`)
  }
  const cats = cambio.filas.filter(f => String(f.id).startsWith('cat:'))
  const suben = cats.filter(f => f.dif > 0).sort((a, b) => b.dif - a.dif).slice(0, 2).map(f => f.nombre)
  if (suben.length) out.push(`${suben.join(' y ')} ${suben.length > 1 ? 'son los principales aumentos' : 'es el principal aumento'}.`)
  const cuotas = fila('cuotas')
  if (cuotas && Math.abs(cuotas.dif) >= 1000) out.push(`Las cuotas de tarjeta ${cuotas.dif > 0 ? 'subieron' : 'bajaron'} ${fmt(Math.abs(cuotas.dif))}.`)
  const sob = fila('sobrante')
  if (sob && Math.abs(sob.dif) >= 1000) {
    const e = sob.explicacion
    const principal = e?.filas?.filter(f => Math.sign(f.monto) === Math.sign(e.total))
      .sort((a, b) => Math.abs(b.monto) - Math.abs(a.monto))[0]
    const motivo = principal && Math.abs(principal.monto) >= Math.abs(e.total) * 0.5
      ? `, principalmente por ${({ ingresos: e.total < 0 ? 'menos ingresos' : 'más ingresos', tarjetas: e.total < 0 ? 'más pago de tarjetas' : 'menos pago de tarjetas', servicios: e.total < 0 ? 'más servicios' : 'menos servicios', otros: e.total < 0 ? 'más gastos' : 'menos gastos' })[principal.id]}`
      : ''
    out.push(`El sobrante ${sob.dif > 0 ? 'subió' : 'cayó'} ${fmt(Math.abs(sob.dif))}${motivo}.`)
  }
  return out.slice(0, 4)
}
