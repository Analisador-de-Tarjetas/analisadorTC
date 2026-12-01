// src/utils/comparacionIngreso.js
//
// v3.31.0: 💼 AL CARGAR UN INGRESO, ¿SUBIÓ O NO SUBIÓ?
//
// "Cuando me ingresa sueldo de X laburo, saber si ese sueldo subió o no, ahí
// en ese momento que me entero." Es el mismo cuadrito que se ve al cargar un
// gasto (ComparacionAlCargar), pero la fila es la FUENTE: lo que mandó esa
// misma persona / empresa en los meses de atrás.
//
// ⚠️ Se compara contra el ÚLTIMO MES QUE ESA FUENTE PAGÓ, no contra el mes
// pasado a secas: un aguinaldo o un cliente que paga cada dos meses daría
// "nuevo" todas las veces. El rótulo dice qué mes es.
// ⚠️ Se compara el TOTAL del mes con este incluido: un sueldo que entra en dos
// transferencias no tiene que dar "−50%" con la primera.
// ⚠️ (v3.32.0) La fuente es QUIÉN + CONCEPTO cuando esa persona manda cosas
// distintas: el Ministerio paga "80 %" y "20 %" por separado, y juntarlos daba
// "+20%" que no era ningún aumento. Con dos o más conceptos y ninguno elegido,
// no se compara (`pideConcepto`): primero se elige cuál es.
// ⚠️ Entra exactamente lo que suma el tile de Ingresos (`esIngresoDelDesglose`):
// sin recargas, sin internas, sin dólares.
import { esIngresoDelDesglose } from './desglose'
import { nombreDeContraparte } from './nombreMovimiento'
import { plano } from './textoPlano'
import { sumarMesesKey, mesLabelKey } from './fechasMes'
import { variacion } from './informes/comparar'
import { inflacionAcumulada } from '../services/inflacionService'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
// v3.33.0: el concepto NÚCLEO — sin la cola que agrega imputar a otro mes
// (aplicarImputacion: "20% · Adelanto cobrado el 2026-11-30, imputado a
// Diciembre de 2026"). Con la cola, cada adelanto era un concepto distinto y
// la lista mostraba uno por mes en vez de "20 %" y "80 %".
const COLA_IMPUTACION = /\s*·?\s*(Adelanto cobrado|Gastado|Movido) el \d{4}-\d{2}-\d{2}, imputado a .*$/i
export const conceptoNucleo = (t) => String(t || '').replace(COLA_IMPUTACION, '').trim()
// "80 %" y "80%" son el mismo concepto
const claveConcepto = (t) => plano(conceptoNucleo(t)).replace(/\s+/g, '')

// los ingresos (lo que suma el tile) de ese nombre
function ingresosDe(comprobantes, quien, excluirId) {
  const clave = plano(quien)
  if (clave.length < 3) return null
  return comprobantes.filter(c => c && !(excluirId && c.id === excluirId) && esIngresoDelDesglose(c)
    && [nombreDeContraparte(c), c.emisor].map(plano).includes(clave))
}

/**
 * v3.32.0: los conceptos con que te mandó plata ese nombre, el más reciente
 * primero, con lo último que mandó por cada uno. Para elegir el concepto con
 * un toque apenas se sabe quién.
 * @returns [{ concepto, veces, total, desde, ultimo: { fecha, monto } }]
 *   (v3.36.0: `total` y `desde`, para la lista completa)
 */
export function conceptosDeLaFuente({ comprobantes = [], quien, excluirId = null }) {
  const lista = ingresosDe(comprobantes, quien, excluirId)
  if (!lista) return []
  const acc = new Map()
  for (const c of lista) {
    const k = claveConcepto(c.concepto)
    if (!k) continue
    const f = String(c.fecha || '')
    const x = acc.get(k)
    if (!x) acc.set(k, { concepto: conceptoNucleo(c.concepto), veces: 1, total: r2(c.monto), desde: f, ultimo: { fecha: f, monto: r2(c.monto) } })
    else {
      x.veces++
      x.total = r2(x.total + (Number(c.monto) || 0))
      if (f < x.desde) x.desde = f
      if (f > x.ultimo.fecha) { x.ultimo = { fecha: f, monto: r2(c.monto) }; x.concepto = conceptoNucleo(c.concepto) }
    }
  }
  return [...acc.values()].sort((a, b) => b.ultimo.fecha.localeCompare(a.ultimo.fecha))
}

/**
 * @param comprobantes  todos los movimientos
 * @param quien         el nombre que se está escribiendo (emisor / nombre real)
 * @param monto         lo que entra con este
 * @param fecha         'YYYY-MM-DD' del ingreso que se carga
 * @param concepto      el concepto escrito (v3.32.0): separa lo que manda el mismo
 * @param excluirId     el que se está editando (no se compara consigo mismo)
 * @param indices       hogar.inflacionIPC ({ 'YYYY-MM': % mensual })
 * @param meses         cuántos meses de atrás dibuja la serie
 * @returns null si no hay quién o fecha; si no:
 *   { mes, quien, actual, conEste, base: { mes, total } | null, variacion,
 *     real: { pct, inflacion, faltan } | null, ultimo, porMes, maximo, veces }
 */
export function comparacionDelIngreso({ comprobantes = [], quien, monto = 0, fecha, excluirId = null,
                                        concepto = '', indices = null, meses = 6 }) {
  const mes = String(fecha || '').slice(0, 7)
  const deEse = ingresosDe(comprobantes, quien, excluirId)
  if (!deEse || mes.length !== 7) return null
  const conceptos = conceptosDeLaFuente({ comprobantes, quien, excluirId })
  const kc = claveConcepto(concepto)
  // con un solo concepto (o ninguno) en la historia, la fuente es el nombre
  const porConcepto = conceptos.length >= 2 || (kc && conceptos.length === 1)
  if (conceptos.length >= 2 && !kc) {
    return { pideConcepto: true, quien: String(quien).trim(), conceptos, mes }
  }
  const importe = r2(monto)
  const porMesMap = new Map()
  let ultimo = null
  let repetido = null
  let veces = 0
  for (const c of deEse) {
    if (porConcepto && claveConcepto(c.concepto) !== kc) continue
    const f = String(c.fecha || '')
    const mk = f.slice(0, 7)
    if (!mk || mk > mes) continue
    porMesMap.set(mk, r2((porMesMap.get(mk) || 0) + (Number(c.monto) || 0)))
    veces++
    if (mk < mes && (!ultimo || f > ultimo.fecha)) ultimo = { fecha: f, monto: r2(c.monto) }
    if (mk === mes && porConcepto && (!repetido || f > repetido.fecha)) repetido = { fecha: f, monto: r2(c.monto) }
  }
  const actual = porMesMap.get(mes) || 0
  // v3.34.0: ⚠️ el MISMO concepto ya entró este mes (el "20 %" del 01/11 y otro
  // "20 %" el 30/11): casi siempre es el adelanto del mes que viene sin imputar.
  // Sumarlos daba "+95%". Se compara este pago contra ese, y se avisa.
  const conEste = repetido ? importe : r2(actual + importe)
  // el último mes ANTERIOR en que esta fuente pagó (hasta un año para atrás)
  let base = null
  if (repetido) base = { mes, total: repetido.monto, fecha: repetido.fecha }
  else for (let i = 1; i <= 12; i++) {
    const mk = sumarMesesKey(mes, -i)
    if (porMesMap.get(mk) > 0) { base = { mes: mk, total: porMesMap.get(mk) }; break }
  }
  const v = base ? variacion(conEste, base.total) : null
  // 📉 real: descontada la inflación de los meses que pasaron desde la base
  let real = null
  if (v?.hayBase && indices && base.mes < mes) {
    const infl = inflacionAcumulada(indices, base.mes, sumarMesesKey(mes, -1))
    const conDato = infl.meses.length - infl.faltan.length
    if (conDato > 0) {
      const pct = Math.round((((1 + v.pct / 100) / (1 + infl.pct / 100)) - 1) * 1000) / 10
      real = { pct, inflacion: Math.round(infl.pct * 10) / 10, faltan: infl.faltan }
    }
  }
  const porMes = []
  for (let i = meses; i >= 0; i--) {
    const mk = sumarMesesKey(mes, -i)
    porMes.push({ mes: mk, label: mesLabelKey(mk), gastado: i === 0 ? r2(actual + importe) : (porMesMap.get(mk) || 0) })
  }
  const maximo = Math.max(0, ...porMes.map(m => m.gastado))
  return { mes, quien: String(quien).trim(), concepto: porConcepto ? conceptoNucleo(concepto) : '', conceptos, actual, conEste, base, repetido, variacion: v, real, ultimo, porMes, maximo, veces }
}

/**
 * v3.34.0: 🏦 A QUÉ CUENTA ENTRA LO DE ESTA FUENTE. "El Ministerio entra a
 * Banco Nación, SOS a ICBC, salvo la parte en efectivo." Se aprende del
 * historial, como `cuentaHabitualDelComercio` en los gastos: sin nada que
 * configurar, y se corrige solo si cambia.
 * - Solo vota entre las cuentas que sirven para ESTE ingreso (`tipos`): con
 *   efectivo, las cajas; con transferencia, las del banco.
 * - Con concepto, primero lo de ese concepto; si no hay, todo lo del nombre.
 * - Pide 2 veces como mínimo y que gane sola (sin empate).
 * @returns { id, veces, total } | null
 */
export function cuentaHabitualDelIngreso({ comprobantes = [], quien, concepto = '', tipos = null, cuentas = [] }) {
  const lista = ingresosDe(comprobantes, quien, null)
  if (!lista?.length) return null
  const sirve = (id) => {
    const cta = cuentas.find(x => x.id === id)
    return !!cta && cta.activa !== false && (!tipos || tipos.includes(cta.tipo))
  }
  const votar = (movs) => {
    const votos = {}
    movs.forEach(c => { if (c.cuenta_destino_id && sirve(c.cuenta_destino_id)) votos[c.cuenta_destino_id] = (votos[c.cuenta_destino_id] || 0) + 1 })
    const orden = Object.entries(votos).sort((a, b) => b[1] - a[1])
    const total = orden.reduce((a, [, n]) => a + n, 0)
    if (!orden.length || orden[0][1] < 2 || (orden[1] && orden[1][1] === orden[0][1])) return null
    return { id: orden[0][0], veces: orden[0][1], total }
  }
  const kc = claveConcepto(concepto)
  return (kc && votar(lista.filter(c => claveConcepto(c.concepto) === kc))) || votar(lista)
}

/**
 * v3.35.0: 💼 QUIÉN TE MANDA PLATA, POR TIPO DE INGRESO. "Elijo Genuino y me
 * salen los genuinos para elegir." Cada nombre va con el tipo que más veces
 * tuvo (`claseDe`, la misma memoria de la ficha), cuántas veces mandó y la
 * última, el más reciente primero. Sin recargas ni internas (el tile de Ingresos).
 * @param claseDe  (c) => clave del tipo (claseDeIngreso con el diccionario)
 * @returns { [clase]: [{ nombre, veces, ultimo: { fecha, monto } }] }
 */
export function fuentesPorClase({ comprobantes = [], claseDe }) {
  const porNombre = new Map()
  for (const c of comprobantes) {
    if (!c || !esIngresoDelDesglose(c) || c.tipo !== 'transferencia_recibida') continue
    const nombre = nombreDeContraparte(c)
    const k = plano(nombre)
    if (k.length < 2) continue
    const f = String(c.fecha || '')
    const clase = claseDe(c) || 'genuino'
    let x = porNombre.get(k)
    if (!x) { x = { nombre, veces: 0, ultimo: { fecha: '', monto: 0 }, votos: {} }; porNombre.set(k, x) }
    x.veces++
    x.votos[clase] = (x.votos[clase] || 0) + 1
    if (f > x.ultimo.fecha) { x.ultimo = { fecha: f, monto: r2(c.monto) }; x.nombre = nombre }
  }
  const out = {}
  for (const x of porNombre.values()) {
    const clase = Object.entries(x.votos).sort((a, b) => b[1] - a[1])[0][0]
    ;(out[clase] ||= []).push({ nombre: x.nombre, veces: x.veces, ultimo: x.ultimo })
  }
  Object.values(out).forEach(l => l.sort((a, b) => b.ultimo.fecha.localeCompare(a.ultimo.fecha)))
  return out
}
