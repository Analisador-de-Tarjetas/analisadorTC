// src/utils/servicios/delMes.js
//
// v2.899.0: QUÉ LE TOCA A CADA SERVICIO EN UN MES.
//
// Vivía adentro de `ServiciosView` (el `lista = base.map(…)` del useMemo). Ahora
// lo necesita también ☀️ Hoy, y dos copias de "¿vence este mes? ¿está pago?
// ¿qué boletas son de este mes y cuáles se arrastran?" son dos respuestas que
// tarde o temprano dejan de coincidir. Una función, dos pantallas.
//
// Recibe el servicio YA con `_pendientes` y `_fechaVenc` (los arma la pantalla:
// `proximoVencimiento` vive en un service que trae Firebase).
import { partirPendientes, pasasteElDeEsteMes } from '../faltaDelMes'
import { fuePasado } from '../pendientes'
import { esServicioNafta } from '../nafta'
import { vencimientoDelServicio } from './vencimiento'

const PERIODO_MESES = { mensual: 1, bimestral: 2, trimestral: 3, anual: 12 }

/**
 * Los pagos de cada servicio, por el mes que SALDAN (no el mes en que salió la
 * plata): `periodo_servicio` si lo tiene, si no la fecha (que la imputación ya
 * reescribe). Pagar septiembre en agosto deja septiembre pagado.
 * @returns { [servicioId]: { [YYYY-MM]: { total, cantidad, ultima } } }
 */
export function pagosPorServicioYMes(comprobantes = []) {
  const acc = {}
  ;(comprobantes || []).forEach(c => {
    if (!c?.servicio_id) return
    const per = String(c.periodo_servicio || '')
    const mk = /^\d{4}-\d{2}$/.test(per) ? per : String(c.fecha || '').slice(0, 7)
    if (!mk) return
    const porMes = acc[c.servicio_id] || (acc[c.servicio_id] = {})
    const cell = porMes[mk] || (porMes[mk] = { total: 0, cantidad: 0, ultima: '' })
    cell.total    += Number(c.monto) || 0
    cell.cantidad += 1
    if ((c.fecha || '') > cell.ultima) cell.ultima = c.fecha || ''
  })
  return acc
}

/**
 * El servicio visto desde el mes `mk`, o null si ese mes no le toca.
 *
 * ⚠️ Los TRES CAJONES (v2.617.0): `_pendMes` (lo que pide este mes),
 * `_pendViejos` (lo arrastrado) — con `partirPendientes`, la MISMA regla de
 * `faltaDelMes`. La fecha es la de la boleta antes que el día fijo (v2.870.0).
 *
 * @param s           servicio con `_pendientes` y `_fechaVenc`
 * @param mk          'YYYY-MM' que se mira
 * @param mesEnCurso  'YYYY-MM' de hoy
 * @param pagosPorMes lo que devuelve `pagosPorServicioYMes`
 */
export function servicioEnElMes(s, { mk, mesEnCurso, pagosPorMes = {} }) {
  const [anio, mes] = String(mk).split('-').map(Number)
  const pago = pagosPorMes[s.id]?.[mk] || null
  const cajones = partirPendientes(s._pendientes || [], mk)
  const pendMes    = cajones.mes
  const pendViejos = cajones.viejos
  const pendFuturos = cajones.futuros.length
  const pasados = pendMes.filter(fuePasado).length
  // "Debe este mes" es de ESTE mes: septiembre puede estar al día con julio abierto.
  const debeMes = pendMes.length > 0
  // Una boleta ya cargada para un mes que viene no es deuda de este.
  const debe = (pendMes.length > 0 || pendViejos.length > 0) && mk >= mesEnCurso
  // La de este mes pasada al que viene: este mes quedó resuelto por decisión tuya.
  const paso = pasasteElDeEsteMes(s._pendientes || [], mk)
  const extra = { _pago: pago, _pendMes: pendMes, _pendViejos: pendViejos,
                  _debeMes: debeMes, _arrastra: pendViejos.length > 0,
                  _pendFuturos: pendFuturos, _pasados: pasados, _pasoAlQueViene: paso }
  // Un servicio "sin vencimiento fijo" (la nafta) se paga cuando se usa: no se
  // proyecta ni cuenta como pendiente. El resto vence todos los meses aunque no
  // tenga el día puesto.
  const sinVenc = s.sinVencimiento === true || esServicioNafta(s)
  const conFecha = (proyectada) => {
    const v = vencimientoDelServicio({ pendMes, pendViejos, proyectada })
    return { _venceEnMes: v?.fecha || null, _venceOrigen: v?.origen || null }
  }
  if (!s.diaVencimiento || !s._fechaVenc) {
    if (pago || debe) return { ...s, ...extra, ...conFecha(null) }
    return sinVenc ? null : { ...s, ...extra, _venceEnMes: null, _pago: null, _sinFecha: true }
  }
  const per = PERIODO_MESES[s.periodicidad] || 1
  const diff = (anio - s._fechaVenc.getFullYear()) * 12 + ((mes - 1) - s._fechaVenc.getMonth())
  // el módulo se normaliza para que funcione también con meses pasados
  const vence = ((diff % per) + per) % per === 0
  if (!vence) return (pago || debe) ? { ...s, ...extra, ...conFecha(null) } : null
  return { ...s, ...extra, ...conFecha(new Date(anio, mes - 1, s.diaVencimiento)) }
}
