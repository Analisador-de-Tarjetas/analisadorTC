// src/utils/informes/compromisos.js
//
// v2.937.0: LO QUE HAY QUE PAGAR ESTE MES, PARA EL INFORME.
//
// 🟡 Comprometido llegaba con los servicios y las cuotas de préstamos en CERO:
// la pantalla nunca se los pasaba, así que "lo que realmente podés usar" salía
// más alto de lo que es. Y la sección Servicios mostraba el monto estimado fijo
// de cada uno, como si la app no supiera qué boleta está cargada, cuál se pagó
// y cuál se arrastra.
//
// ⚠️ NO CALCULA NADA POR SU CUENTA. Es la misma cadena de ☀️ Hoy y de la
// pantalla de Servicios:
//   servicio → `servicioEnElMes` (qué le toca al mes, los tres cajones)
//            → `faltaDelMes` (boleta del mes / arrastrado / estimado)
//            → `estadoDelServicio` (vencido / falta pagar / falta cargar…)
//   préstamos → `deudasPorMes` (🔮 Proyección), sin las cuotas que ya están
//               en la cola "A pagar" de un servicio (ahí ya se cuentan).
// `vencimientoDe` (proximoVencimiento) y `montoDe` (montoEstimadoInteligente)
// viven en services con Firebase: los inyecta la pantalla.
import { pagosPorServicioYMes, servicioEnElMes } from '../servicios/delMes'
import { estadoDelServicio, ESTADOS_SERVICIO } from '../servicios/panorama'
import { faltaDelMes } from '../faltaDelMes'
import { pendientesDeServicio } from '../pendientes'
import { deudasPorMes, clavesDeMeses, sumarMes } from '../proyeccion'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])

// Cuántos meses para atrás se buscan cuotas de préstamos impagas
const MESES_ATRAS_DEUDAS = 24

/**
 * Los servicios vistos desde un mes, con su estado y sus importes.
 *
 * @returns {
 *   lista: [{ id, nombre, icono, estado, pagado, delMes, arrastrado, estimado,
 *             sinDato, vence }]
 *   delMes      boletas cargadas de este mes, sin pagar
 *   arrastrado  boletas de meses anteriores, vencidas y sin pagar
 *   estimado    lo que se estima de los que todavía no tienen boleta
 *   sinImporte  cuántos no tienen ni boleta ni con qué estimar (no se inventa)
 *   otrasMonedas  lo pendiente en otra moneda: no se suma
 *   cuotasEnCola  'deudaId:nro' de las cuotas de préstamo que ya están en la
 *                 cola de un servicio
 * }
 */
export function serviciosDelInforme({
  servicios = [], comprobantes = [], mes = '', hoy = '', moneda = 'ARS',
  montoDe = null, vencimientoDe = null,
} = {}) {
  const pagosPorMes = pagosPorServicioYMes(comprobantes)
  const delMes = lista(servicios)
    .filter(s => s && s.activo !== false)
    .map(s => ({
      ...s,
      _fechaVenc: vencimientoDe ? vencimientoDe(s) : null,
      _pendientes: pendientesDeServicio(s),
      _estimado: montoDe ? montoDe(s) : null,
    }))
    .map(s => servicioEnElMes(s, { mk: mes, mesEnCurso: hoy.slice(0, 7) || mes, pagosPorMes }))
    .filter(Boolean)

  const falta = faltaDelMes(delMes, { mes, hoy, moneda })
  const cargadoDe = Object.fromEntries((falta.todo?.servicios || []).map(s => [s.id, s]))
  const estimadoDe = Object.fromEntries((falta.estimado?.servicios || []).map(s => [s.id, s]))

  const filas = delMes
    .filter(s => (s.moneda || 'ARS') === moneda)
    .map(s => {
      const estado = estadoDelServicio(s, { mes, hoy })
      const c = cargadoDe[s.id]
      const estimado = r2(estimadoDe[s.id]?.total || 0)
      return {
        id: s.id, nombre: s.nombre, icono: s.icono || '📅',
        estado, estadoInfo: ESTADOS_SERVICIO[estado] || null,
        pagado: r2(s._pago?.total || 0),
        delMes: r2(c?.delMes || 0),
        arrastrado: r2(c?.atrasado || 0),
        estimado,
        // "Falta cargar" sin nada con qué estimar: el importe NO se sabe. No es $0.
        sinDato: estado === 'falta_cargar' && estimado <= 0,
        vence: s._venceEnMes || null,
      }
    })
    .sort((a, b) => ORDEN_ESTADO.indexOf(a.estado) - ORDEN_ESTADO.indexOf(b.estado)
      || (b.delMes + b.arrastrado + b.estimado) - (a.delMes + a.arrastrado + a.estimado))

  const cuotasEnCola = new Set()
  delMes.forEach(s => lista(s._pendientes).forEach(p => {
    if (p?.deuda_id && p?.cuota_nro) cuotasEnCola.add(`${p.deuda_id}:${Number(p.cuota_nro)}`)
  }))

  return {
    lista: filas,
    delMes: r2(falta.cargado?.total || 0),
    arrastrado: r2(falta.atrasado?.total || 0),
    estimado: r2(falta.estimado?.total || 0),
    pagado: r2(filas.reduce((s, f) => s + f.pagado, 0)),
    sinImporte: filas.filter(f => f.sinDato).length,
    otrasMonedas: falta.fuera?.monedas || [],
    cuotasEnCola,
  }
}
const ORDEN_ESTADO = ['vencido', 'falta_pagar', 'falta_cargar', 'futuro', 'sin_vencimiento', 'pagado']

/**
 * Las cuotas de préstamos que hay que pagar en `mes`, y las de meses anteriores
 * que siguen impagas (atrasadas: también hay que pagarlas).
 * @param excluir  Set 'deudaId:nro' — las que ya cuenta la cola de un servicio
 */
export function cuotasDeDeudasDelMes({ deudas = [], progresoDe = null, mes = '', excluir = null } = {}) {
  if (!progresoDe || !mes) return { delMes: 0, atrasadas: 0, total: 0, detalle: [] }
  const claves = clavesDeMeses(sumarMes(mes, -MESES_ATRAS_DEUDAS), MESES_ATRAS_DEUDAS + 1)
  const { porMes, detalle } = deudasPorMes(deudas, progresoDe, claves, { excluir })
  const delMes = r2(porMes[mes] || 0)
  const atrasadas = r2(claves.filter(k => k < mes).reduce((s, k) => s + num(porMes[k]), 0))
  return {
    delMes, atrasadas, total: r2(delMes + atrasadas),
    detalle: claves.flatMap(k => (detalle[k] || []).map(x => ({ ...x, mes: k, atrasada: k < mes }))),
  }
}

/**
 * 🟡 Lo comprometido de UN mes, con la cuenta abierta. Los tres pedazos salen
 * de sus funciones oficiales; acá solo se juntan.
 * @param tarjetas  `compromisoDelMes(...).falta` (lo que falta pagar del resumen)
 */
export function compromisosDelMes({ tarjetas = 0, servicios = null, deudas = null } = {}) {
  const sv = servicios || { delMes: 0, arrastrado: 0, estimado: 0 }
  const de = deudas || { total: 0 }
  const serviciosConfirmados = r2(num(sv.delMes) + num(sv.arrastrado))
  const total = r2(num(tarjetas) + serviciosConfirmados + num(sv.estimado) + num(de.total))
  return {
    total,
    tarjetas: r2(tarjetas),
    // `servicios` = todo lo de servicios (confirmado + estimado), para la fila
    servicios: r2(serviciosConfirmados + num(sv.estimado)),
    serviciosConfirmados,
    serviciosEstimados: r2(sv.estimado),
    cuotasDeuda: r2(de.total),
    // De todo esto, cuánto es una estimación (servicios sin boleta)
    estimado: r2(sv.estimado),
  }
}
