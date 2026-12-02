// src/utils/retencionesIIBB.js
//
// v2.982.0: 🧾 RETENCIONES DE INGRESOS BRUTOS — el anexo de recaudaciones
// bancarias (F.611/A Web de Rentas de Tucumán), armado con lo que ya está
// cargado en la app.
//
// ⚠️ UNA sola regla de "este ingreso lleva retención": `retencionQueCorresponde`.
// La usa el alta de movimientos (comprobantesService, que crea la retención
// sola) y este reporte (para encontrar los ingresos que se quedaron SIN su
// retención). Si fueran dos reglas, el reporte diría que falta algo que el
// alta nunca iba a crear, o al revés.
//
// ⚠️ La retención de la app es una CUENTA (el % de la cuenta sobre lo que
// entra), no el dato del banco: el banco puede retener otra alícuota o juntar
// varios ingresos en una. Por eso cada renglón se puede marcar "confirmado con
// el banco" (`retencion_confirmada`) y el reporte dice cuántos lo están.
//
// La FECHA de cada renglón es la del día en que se retuvo (`fechaReal`): una
// retención imputada a otro mes sigue habiendo pasado ese día en el banco.
//
// Puro: no lee ni escribe Firestore.
import { fechaReal } from './flujo'
import { entidadDeCbu } from './cbu'
import { plano } from './textoPlano'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

// ─── La regla de la retención (la misma del alta) ──────────────────────────

/** ¿Es plata que ENTRA a una cuenta y podría llevar retención? (sin mirar la cuenta) */
export function entraConRetencion(datos) {
  if (!datos) return false
  const entrante = datos.tipo === 'transferencia_recibida'
    || (datos.interna && datos.cuenta_destino_id && datos.tipo === 'transferencia_enviada')
  return !!(entrante && datos.cuenta_destino_id && !datos.rendimiento && !datos.ajuste_saldo
    && !datos.retencion_iibb && !datos.cambio_id && !datos.reintegro_tarjeta)
}

/**
 * La retención que le corresponde a un ingreso en esa cuenta, o null.
 * Sobre lo que ENTRA y en pesos (`monto_destino` si hubo cambio de moneda).
 */
export function retencionQueCorresponde(datos, cuenta) {
  if (!entraConRetencion(datos)) return null
  const monedaEntra = datos.moneda_destino || datos.moneda || 'ARS'
  const pct = Number(cuenta?.porcentajeIIBB)
  if (monedaEntra !== 'ARS' || !cuenta?.retieneIngresosBrutos || !(pct > 0)) return null
  const base = Number(datos.monto_destino) || Number(datos.monto) || 0
  const monto = Math.round(base * pct) / 100
  return monto > 0 ? { pct, base, monto } : null
}

/**
 * Los campos del movimiento de retención (sin hogar, autor ni fechas de alta:
 * eso lo pone quien guarda). `retencionAlMes` = el mes al que va imputada.
 */
export function comprobanteDeRetencion(datos, cuenta, { pct, base, monto }, { cuentaId, retencionAlMes = null, horaAhora = '' } = {}) {
  const mesRet = retencionAlMes || datos.imputado_a_mes || null
  const fechaDelHecho = datos.fecha_real || datos.fecha
  const impu = mesRet
    ? { fecha: `${mesRet}-01`, imputado_a_mes: mesRet, fecha_real: fechaDelHecho }
    : { fecha: datos.fecha }
  return {
    tipo:             'otro',
    tipo_personalizado: 'Retención IIBB',
    monto,
    moneda:           'ARS',
    ...impu,
    hora:             datos.hora || horaAhora,
    emisor:           datos.receptor || 'ARCA',
    receptor:         'Ingresos Brutos',
    categoria:        'impuestos',
    cuenta_origen_id: cuentaId || datos.cuenta_destino_id,
    banco_origen:     cuenta?.banco || '',
    concepto:         `Retención IIBB ${pct}% sobre ${datos.monto}${datos.interna ? ' (transferencia interna)' : ` (transferencia de ${datos.emisor || 's/d'})`}`
                        + (mesRet ? ` · retenida el ${fechaDelHecho}, imputada a ${mesRet}` : ''),
    // la retención es un GASTO REAL (un impuesto): no es interna
    interna:          false,
    retencion_iibb:   true,
    retencion_base:   base,
    retencion_pct:    pct,
  }
}

/** Una retención que el banco hizo y la app no generó: se carga a mano. */
export function retencionAMano({ cuenta, fecha, hora = '', monto }) {
  const m = r2(monto)
  return {
    tipo: 'otro', tipo_personalizado: 'Retención IIBB', monto: m, moneda: 'ARS',
    fecha, hora,
    emisor: cuenta?.nombre || '', receptor: 'Ingresos Brutos', categoria: 'impuestos',
    cuenta_origen_id: cuenta?.id || null, banco_origen: cuenta?.banco || '',
    concepto: 'Retención IIBB cargada a mano (según el banco)',
    interna: false, retencion_iibb: true, retencion_manual: true,
    // la cargaste mirando el banco: ya está confirmada
    retencion_confirmada: true,
  }
}

// ─── CUIT ───────────────────────────────────────────────────────────────────

const soloDigitos = (s) => String(s || '').replace(/\D/g, '')

/** CUIT/CUIL con su dígito verificador correcto (11 dígitos). */
export function cuitValido(cuit) {
  const d = soloDigitos(cuit)
  if (d.length !== 11) return false
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
  const suma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0)
  let dv = 11 - (suma % 11)
  if (dv === 11) dv = 0
  if (dv === 10) return false
  return dv === Number(d[10])
}

/** "20123456789" → "20-12345678-9" (lo que no son 11 dígitos queda como vino). */
export function formatoCuit(cuit) {
  const d = soloDigitos(cuit)
  return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : String(cuit || '').trim()
}

// Agentes de recaudación que ya se vieron en un F.611/A del hogar. Solo se
// SUGIEREN (botón "Usar"): nunca se ponen solos. No se agrega ninguno sin un
// papel que lo respalde: un CUIT inventado en una declaración jurada es peor
// que un casillero vacío.
export const AGENTES_CONOCIDOS = [
  // el CVU que figura en el F.611/A de agosto 2026 empieza así
  { id: 'mercadopago', palabras: ['mercado pago', 'mercadopago', 'mercado libre'], prefijosCbu: ['0000003100'],
    nombre: 'MERCADO LIBRE S.R.L.', cuit: '30-70308853-4' },
]

/** El agente sugerido para una cuenta (por su nombre, banco o el CBU), o null. */
export function agenteSugerido(cuenta) {
  if (!cuenta) return null
  const texto = plano(`${cuenta.nombre || ''} ${cuenta.banco || ''} ${(entidadDeCbu(cuenta.cbu) || []).join(' ')}`)
  const cbu = soloDigitos(cuenta.cbu)
  return AGENTES_CONOCIDOS.find(a => a.palabras.some(p => texto.includes(plano(p)))
    || (cbu && (a.prefijosCbu || []).some(pre => cbu.startsWith(pre)))) || null
}

// ─── El reporte de un mes ──────────────────────────────────────────────────

const mesDe = (c) => String(fechaReal(c) || '').slice(0, 7)

/**
 * El anexo de un mes para UNA persona (titular de las cuentas).
 *
 * @returns {
 *   cuentas: las cuentas de la persona que retienen o tuvieron retenciones,
 *   filas: [{ id, fecha, hora, agente, cuitAgente, cbu, importe, confirmada, manual, cuenta, comp }],
 *   total, confirmadas, sinConfirmar,
 *   sinRetencion: [{ mov, cuenta, retencion }]   ingresos del mes que no tienen la suya,
 *   faltantes: [{ id, texto, cuentaId? }]          lo que falta para que el papel esté completo,
 * }
 */
export function reporteRetenciones({ comprobantes = [], cuentas = [], uid, mes, fiscal = {} } = {}) {
  const deLaPersona = (cuentas || []).filter(c => c && c.tipo !== 'tarjeta_credito' && (!uid || c.propietario === uid))
  const porId = new Map(deLaPersona.map(c => [c.id, c]))
  const retenciones = (comprobantes || []).filter(c =>
    c?.retencion_iibb && porId.has(c.cuenta_origen_id) && (c.moneda || 'ARS') === 'ARS' && mesDe(c) === mes)
  const conRetencion = new Set(retenciones.map(c => c.cuenta_origen_id))
  const cuentasDelReporte = deLaPersona.filter(c => c.retieneIngresosBrutos || conRetencion.has(c.id))

  const filas = retenciones
    .map(c => {
      const cuenta = porId.get(c.cuenta_origen_id)
      return {
        id: c.id, fecha: fechaReal(c), hora: c.hora || '',
        agente: cuenta?.agenteIIBB?.nombre || '', cuitAgente: formatoCuit(cuenta?.agenteIIBB?.cuit || ''),
        cbu: soloDigitos(cuenta?.cbu) || '', importe: r2(c.monto),
        confirmada: !!c.retencion_confirmada, manual: !!c.retencion_manual, cuenta, comp: c,
      }
    })
    // por fecha y hora; mismo momento → por id (siempre igual)
    .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`) || String(a.id).localeCompare(String(b.id)))
  const total = r2(filas.reduce((s, f) => s + f.importe, 0))
  const confirmadas = filas.filter(f => f.confirmada).length

  // ingresos del mes en esas cuentas que llevaban retención y no tienen la suya
  const origenes = new Set((comprobantes || []).filter(c => c?.retencion_iibb && c.comprobante_origen_id).map(c => c.comprobante_origen_id))
  const sinRetencion = (comprobantes || [])
    .filter(c => c && porId.has(c.cuenta_destino_id) && mesDe(c) === mes && !origenes.has(c.id))
    .map(c => ({ mov: c, cuenta: porId.get(c.cuenta_destino_id), retencion: retencionQueCorresponde(c, porId.get(c.cuenta_destino_id)) }))
    .filter(x => x.retencion)
    .sort((a, b) => String(fechaReal(a.mov)).localeCompare(String(fechaReal(b.mov))))

  const faltantes = []
  if (!String(fiscal.denominacion || '').trim()) faltantes.push({ id: 'denominacion', texto: 'Falta el apellido y nombre del titular' })
  if (!cuitValido(fiscal.cuit)) faltantes.push({ id: 'cuit', texto: fiscal.cuit ? 'El CUIT del titular no es válido' : 'Falta el CUIT del titular' })
  const usadas = new Set(filas.map(f => f.cuenta?.id))
  cuentasDelReporte.filter(c => usadas.has(c.id)).forEach(c => {
    if (!String(c.agenteIIBB?.nombre || '').trim()) faltantes.push({ id: `agente:${c.id}`, cuentaId: c.id, texto: `Falta el agente de recaudación de ${c.nombre}` })
    if (!cuitValido(c.agenteIIBB?.cuit)) faltantes.push({ id: `cuitAgente:${c.id}`, cuentaId: c.id, texto: c.agenteIIBB?.cuit ? `El CUIT del agente de ${c.nombre} no es válido` : `Falta el CUIT del agente de ${c.nombre}` })
    if (soloDigitos(c.cbu).length !== 22) faltantes.push({ id: `cbu:${c.id}`, cuentaId: c.id, texto: `Falta el CBU/CVU de ${c.nombre} (se carga en Editar cuenta)` })
  })

  return { cuentas: cuentasDelReporte, filas, total, confirmadas, sinConfirmar: filas.length - confirmadas, sinRetencion, faltantes }
}
