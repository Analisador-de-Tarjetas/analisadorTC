// src/services/inflacionService.js
// v2.174.0: índice de inflación mensual (IPC) del hogar y cálculo de los
// ajustes periódicos de un servicio — típicamente el alquiler, que sube cada
// N meses según la inflación acumulada del período anterior.
//
// El índice se guarda como un mapa { 'YYYY-MM': porcentajeMensual } dentro del
// doc del hogar (campo `inflacionIPC`), así lo comparten todos los miembros.
// Se puede cargar a mano o traer automáticamente de la API pública de
// ArgentinaDatos (IPC del INDEC).

import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { limpiar } from './escribir' // v2.441.0
import { escribirMapa } from './hogarService' // v2.895.0
import { sumarMesesKey as sumarMes, rangoDeMeses } from '../utils/fechasMes' // v2.957.0: las de siempre, no copias

/**
 * Guarda/actualiza los valores del índice en el hogar.
 * v2.895.0: con `previo` (la tabla al abrir el modal) escribe solo los meses
 * que cambiaron: el IPC que el otro dispositivo trajo mientras tanto no se pisa.
 */
export async function guardarIndices(hogarId, indices, previo) {
  await escribirMapa(hogarId, 'inflacionIPC', indices || {}, previo)
}

/**
 * v2.878.0: agrega meses SUELTOS a la tabla, una ruta por mes: lo que otro
 * miembro guardó en otros meses no se pisa (guardarIndices reemplaza el mapa).
 */
export async function agregarIndices(hogarId, nuevos) {
  const rutas = Object.fromEntries(Object.entries(nuevos).map(([mk, v]) => [`inflacionIPC.${mk}`, v]))
  if (Object.keys(rutas).length) await updateDoc(doc(db, 'hogares', hogarId), limpiar(rutas))
}

/** Lista de meses entre dos claves, incluyendo ambas puntas. */
export const mesesEntre = (desde, hasta) => rangoDeMeses(desde, hasta) // v2.957.0: la de fechasMes

/**
 * Inflación ACUMULADA (compuesta) entre dos meses, ambos incluidos.
 * Los porcentajes mensuales se componen: (1+i1)·(1+i2)·… − 1
 * Devuelve { pct, meses, faltan } — `faltan` son los meses sin dato cargado.
 */
export function inflacionAcumulada(indices, desde, hasta) {
  if (!desde || !hasta || desde > hasta) return { pct: 0, meses: [], faltan: [] }
  const meses = mesesEntre(desde, hasta)
  const faltan = []
  let factor = 1
  meses.forEach(mk => {
    const v = Number(indices?.[mk])
    if (!Number.isFinite(v)) { faltan.push(mk); return }
    factor *= (1 + v / 100)
  })
  return { pct: (factor - 1) * 100, meses, faltan }
}

/**
 * v2.174.0: calendario de ajustes de un servicio ajustable por inflación.
 *
 * Config esperada en el servicio:
 *   ajustaPorInflacion: true
 *   ajusteCadaMeses:    3            (cada cuántos meses ajusta)
 *   contratoDesde:      'YYYY-MM'    (primer mes del contrato)
 *   montoBase:          number       (el valor con el que arrancó)
 *   ajustesAplicados:   [{ mes, pct, montoAnterior, montoNuevo, aplicadoEn }]
 *
 * Cómo funciona (caso alquiler, cada 3 meses desde abril):
 *   - Meses 1-3 (abr, may, jun) → pagás el monto base
 *   - En el mes 4 (jul) ajusta: se aplica la inflación de abr+may+jun
 *   - Meses 4-6 → el monto nuevo, y así.
 */
export function planAjustes(servicio, indices, hastaMes) {
  const cada = Number(servicio?.ajusteCadaMeses) || 0
  const desde = servicio?.contratoDesde
  const base = Number(servicio?.montoBase) || 0
  if (!servicio?.ajustaPorInflacion || !cada || !desde || !base) return []

  const aplicados = Object.fromEntries(
    (servicio.ajustesAplicados || []).map(a => [a.mes, a]))

  const out = []
  let monto = base
  // cada tramo empieza `cada` meses después del anterior
  for (let k = 1; k <= 40; k++) {
    const mesAjuste = sumarMes(desde, cada * k)
    if (hastaMes && mesAjuste > sumarMes(hastaMes, cada)) break
    // el período que se mide son los `cada` meses previos al ajuste
    const periodoDesde = sumarMes(mesAjuste, -cada)
    const periodoHasta = sumarMes(mesAjuste, -1)
    const infl = inflacionAcumulada(indices, periodoDesde, periodoHasta)
    const guardado = aplicados[mesAjuste]
    // si ya lo aplicaste a mano, mandan tus números
    const pct = guardado ? Number(guardado.pct) : infl.pct
    const montoNuevo = guardado
      ? Number(guardado.montoNuevo)
      : Math.round(monto * (1 + pct / 100) * 100) / 100
    out.push({
      mes: mesAjuste,
      periodoDesde, periodoHasta,
      pct,
      montoAnterior: monto,
      montoNuevo,
      faltanDatos: guardado ? [] : infl.faltan,
      aplicado: !!guardado,
    })
    monto = montoNuevo
    if (out.length >= 40) break
  }
  return out
}

/** El monto que corresponde pagar en un mes dado, según el plan de ajustes. */
export function montoVigente(servicio, indices, mesKey) {
  const base = Number(servicio?.montoBase) || 0
  if (!servicio?.ajustaPorInflacion || !base) return null
  const plan = planAjustes(servicio, indices, mesKey)
  const vigentes = plan.filter(a => a.mes <= mesKey)
  if (vigentes.length === 0) return base
  return vigentes[vigentes.length - 1].montoNuevo
}

/** El próximo ajuste pendiente (el primero que todavía no aplicaste). */
export function proximoAjuste(servicio, indices) {
  const plan = planAjustes(servicio, indices)
  return plan.find(a => !a.aplicado) || null
}

/**
 * Trae el IPC mensual del INDEC desde la API pública de ArgentinaDatos.
 * Devuelve { 'YYYY-MM': pct }. Si falla, tira el error para que la UI avise:
 * el índice se puede cargar igual a mano.
 */
export async function traerIPCArgentina() {
  const r = await fetch('https://api.argentinadatos.com/v1/finanzas/indices/inflacion')
  if (!r.ok) throw new Error(`La API respondió ${r.status}`)
  const data = await r.json()
  if (!Array.isArray(data)) throw new Error('Respuesta inesperada de la API')
  const out = {}
  data.forEach(x => {
    // { fecha: '2026-06-01', valor: 2.1 }
    const mk = String(x?.fecha || '').slice(0, 7)
    const v = Number(x?.valor)
    if (mk && Number.isFinite(v)) out[mk] = v
  })
  if (Object.keys(out).length === 0) throw new Error('La API no devolvió datos')
  return out
}
