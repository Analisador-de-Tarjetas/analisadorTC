// src/utils/servicios/panorama.js
//
// ─── v2.745.0: SERVICIOS, ENTENDIDO EN UN VISTAZO ───
//
// "Que la pantalla me diga en segundos: tengo $1.400.000 de obligaciones, ya
// pagué $300.000, me quedan $1.100.000, $250.000 vencen esta semana y hay
// $80.000 que todavía no tienen boleta."
//
// ⚠️ NO HAY UNA CUENTA NUEVA. Todo sale de lo que la pantalla ya calcula:
//   · `_pago`, `_pendMes`, `_estimado`, `_pasoAlQueViene` de cada servicio
//   · `faltaDelMes()` — el número de siempre, con sus tres partes
// Esto solo lo mira de otra forma: por ESTADO y por VENTANA de tiempo.
//
// ⚠️ FALTA CARGAR ≠ FALTA PAGAR. "Spotify vence el 09, falta cargar" y "Luz
// $85.000 vence el 05" son dos situaciones distintas: de la primera no sabés
// el importe; lo que se muestra es una ESTIMACIÓN, y no es una deuda.
import { hoyISO, sumarDias } from '../fechas'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** Los estados, en el orden en que importan. Siempre emoji + texto. */
export const ESTADOS_SERVICIO = {
  vencido:         { id: 'vencido',         emoji: '🔴', label: 'Vencido',         tono: 'rose' },
  falta_pagar:     { id: 'falta_pagar',     emoji: '🟠', label: 'Falta pagar',     tono: 'orange' },
  falta_cargar:    { id: 'falta_cargar',    emoji: '🟡', label: 'Falta cargar',    tono: 'amber' },
  futuro:          { id: 'futuro',          emoji: '🔵', label: 'Futuro',          tono: 'blue' },
  sin_vencimiento: { id: 'sin_vencimiento', emoji: '⚪', label: 'Sin vencimiento', tono: 'gray' },
  pagado:          { id: 'pagado',          emoji: '🟢', label: 'Pagado',          tono: 'emerald' },
}


/**
 * El estado de UN servicio en el mes que se está mirando.
 * @param s  el servicio enriquecido por la pantalla (`_pago`, `_pendMes`, …)
 */
export function estadoDelServicio(s, { mes = '', hoy = hoyISO() } = {}) {
  const pendMes = Array.isArray(s?._pendMes) ? s._pendMes : []
  if (pendMes.length) {
    // Vencido = TIENE importe y la fecha ya pasó. Sin importe no hay vencido:
    // hay "falta cargar".
    const vencida = pendMes.some(p => p?.vence && String(hoy) > String(p.vence))
    return vencida ? 'vencido' : 'falta_pagar'
  }
  if (s?._pago) return 'pagado'
  // La pasaste al mes que viene: este mes está resuelto por decisión tuya
  if (s?._pasoAlQueViene) return 'futuro'
  if (s?.sinVencimiento === true || s?._sinFecha) return 'sin_vencimiento'
  if (mes && mes > String(hoy).slice(0, 7)) return 'futuro'
  return 'falta_cargar'
}

/** "basado en último pago" / "promedio de 3 pagos" — de dónde sale la estimación. */
export function origenDelEstimado(est) {
  if (!est || !(num(est.monto) > 0)) return null
  if (est.esCalculado) {
    const n = num(est.cantPagos)
    return n <= 1 ? 'basado en el último pago' : `promedio de ${n} pagos`
  }
  return 'el monto estimado del servicio'
}

/**
 * ¿Aumentó? El último pago contra el anterior, en la MISMA moneda. Informa,
 * no decide: un aumento de 3% no se marca (es ruido), uno de 10% o más sí.
 * @returns {{ ultimo, anterior, pct, aumento: boolean, moneda } | null}
 */
export const UMBRAL_AUMENTO = 10
export function variacionDelServicio(pagos = []) {
  const lista = (pagos || [])
    .filter(c => num(c?.monto) > 0 && c?.fecha)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
  if (lista.length < 2) return null
  const ultimo = lista[0]
  const moneda = ultimo.moneda || 'ARS'
  const anterior = lista.slice(1).find(c => (c.moneda || 'ARS') === moneda)
  if (!anterior) return null
  const pct = ((num(ultimo.monto) - num(anterior.monto)) / num(anterior.monto)) * 100
  return { ultimo: num(ultimo.monto), anterior: num(anterior.monto), moneda,
           pct: Math.round(pct * 10) / 10, aumento: pct >= UMBRAL_AUMENTO }
}

/** Una suscripción es un servicio normal: se la reconoce por su subcategoría. */
export const esSuscripcion = (s) => /suscrip/i.test(String(s?.subcategoria || ''))

/**
 * EL PANORAMA DEL MES.
 *
 * @param lista     los servicios del mes (enriquecidos)
 * @param desglose  lo que devolvió `faltaDelMes` para ese mes — la fuente del
 *                  "falta": acá no se vuelve a sumar ninguna boleta
 * @returns {{
 *   total, pagado, faltaPagar, porEstado, cantidades,
 *   vencido: {total, cantidad}, proximos: {total, cantidad, dias},
 *   sinImporte: {cantidad, estimado}, suscripciones: {cantidad, total},
 *   otrasMonedas: [{moneda, total, cantidad}], aumentos: [{id, nombre, pct}],
 * }}
 */
export function panoramaDelMes(lista = [], desglose = null, { mes = '', hoy = hoyISO(), dias = 7 } = {}) {
  const servs = Array.isArray(lista) ? lista : []
  const porEstado = {}
  servs.forEach(s => {
    const e = estadoDelServicio(s, { mes, hoy })
    ;(porEstado[e] = porEstado[e] || []).push(s.id)
  })
  const cantidades = Object.fromEntries(Object.entries(porEstado).map(([k, v]) => [k, v.length]))

  // Pagado en pesos (los totales van en pesos; lo de otra moneda se dice aparte)
  const pagado = r2(servs.filter(s => s._pago && (s.moneda || 'ARS') === 'ARS')
    .reduce((a, s) => a + num(s._pago.total), 0))

  // Lo confirmado (con boleta) de ESTE mes: sale de faltaDelMes
  const boletas = desglose?.cargado?.servicios?.flatMap(x => x.boletas || []) || []
  const faltaPagar = r2(desglose?.cargado?.total || 0)
  const limite = sumarDias(hoy, dias)
  const vencidas = boletas.filter(b => b.vence && String(hoy) > String(b.vence))
  const proximas = boletas.filter(b => b.vence && String(b.vence) >= String(hoy) && String(b.vence) <= limite)
  const sumaB = (l) => r2(l.reduce((a, b) => a + num(b.monto), 0))

  // Sin importe: los que esperan boleta. Los que tienen estimación la dicen;
  // los demás cuentan igual (es un servicio del que todavía no sabés nada).
  const sinImporte = {
    cantidad: cantidades.falta_cargar || 0,
    estimado: r2(desglose?.estimado?.total || 0),
  }

  const subs = servs.filter(esSuscripcion)
  const montoDe = (s) => s._pago ? num(s._pago.total)
    : (s._pendMes?.length ? s._pendMes.reduce((a, p) => a + num(p.monto), 0) : num(s._estimado?.monto))
  const subsPesos = subs.filter(s => (s.moneda || 'ARS') === 'ARS')

  const aumentos = servs
    .map(s => ({ s, v: variacionDelServicio(s._hist?.pagos || []) }))
    .filter(x => x.v?.aumento)
    .map(x => ({ id: x.s.id, nombre: x.s.nombre, icono: x.s.icono || '📅', pct: x.v.pct }))
    .sort((a, b) => b.pct - a.pct)

  return {
    total: r2(pagado + faltaPagar + sinImporte.estimado),
    pagado,
    faltaPagar,
    porEstado,
    cantidades,
    vencido: { total: sumaB(vencidas), cantidad: vencidas.length, ids: [...new Set(vencidas.map(b => b.servicioId))] },
    proximos: { total: sumaB(proximas), cantidad: proximas.length, dias, ids: [...new Set(proximas.map(b => b.servicioId))] },
    sinImporte,
    suscripciones: { cantidad: subs.length, ids: subs.map(x => x.id), total: r2(subsPesos.reduce((a, s) => a + montoDe(s), 0)),
                     otrasMonedas: subs.length - subsPesos.length },
    otrasMonedas: desglose?.fuera?.monedas || [],
    aumentos,
  }
}

/** Filtros rápidos por estado: qué ids muestra cada uno. */
export function idsDelFiltro(panorama, filtro) {
  if (!panorama || !filtro) return null
  const p = panorama.porEstado || {}
  if (filtro === 'falta_pagar') return new Set([...(p.falta_pagar || []), ...(p.vencido || [])])
  if (filtro === 'proximos') return new Set(panorama.proximos?.ids || [])
  if (filtro === 'suscripciones') return new Set(panorama.suscripciones?.ids || [])
  return new Set(p[filtro] || [])
}
