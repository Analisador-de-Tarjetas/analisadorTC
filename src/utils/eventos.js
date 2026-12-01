// src/utils/eventos.js
// v3.9.0: 🎉 EVENTOS Y PROYECTOS — la capa de cálculo. Todo número del módulo
// sale de acá y las pantallas lo piden.
//
// ⚠️ UNA SOLA VERDAD. Un evento NO tiene movimientos propios: es una mirada
// sobre los de Finanzas. Asociar un gasto a un evento escribe SOLO en
// `asignacionesEvento` (un doc por movimiento) y nunca toca el monto, la fecha,
// la cuenta, la categoría ni el saldo. Borrar la asociación tampoco.
//
// ⚠️ Lo que cuenta como costo es lo mismo que cuenta como gasto en el resto de
// la app (`montoGastoReal`): una transferencia entre cuentas propias o el pago
// del resumen NO son costo del evento (la compra ya se contó al comprar), una
// compra en cuotas cuenta entera el día que se hizo, de una recarga solo la
// comisión. Un reintegro (`reintegrosDe`) baja el costo neto.
//
// ⚠️ Cada moneda por su lado. Nunca se suman pesos con dólares.

import { montoGastoReal, esGastoReal, motivoExcluido } from './gastoReal'
import { reintegrosDe } from './reintegro'
import { bandaDe } from './topes'
import { nombreDeContraparte } from './nombreMovimiento'
import { cuotasDelGasto, fechasResumen, dateAIso } from './tarjetas'
import { sinAcentos } from './textoPlano'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

export const TIPOS_EVENTO = [
  { id: 'cumple',    icono: '🎂', label: 'Cumpleaños' },
  { id: 'viaje',     icono: '✈️', label: 'Viaje' },
  { id: 'fiesta',    icono: '🎉', label: 'Fiesta / celebración' },
  { id: 'obra',      icono: '🔨', label: 'Obra / refacción' },
  { id: 'mudanza',   icono: '📦', label: 'Mudanza' },
  { id: 'compra',    icono: '🛍️', label: 'Compra grande' },
  { id: 'otro',      icono: '📌', label: 'Otro proyecto' },
]
export const tipoEvento = (id) => TIPOS_EVENTO.find(t => t.id === id) || TIPOS_EVENTO.at(-1)

export const ESTADOS_EVENTO = [
  { id: 'planificando', icono: '📝', label: 'Planificando' },
  { id: 'en_curso',     icono: '▶️', label: 'En curso' },
  { id: 'finalizado',   icono: '✅', label: 'Finalizado' },
  { id: 'cancelado',    icono: '🚫', label: 'Cancelado' },
]
export const estadoEvento = (id) => ESTADOS_EVENTO.find(e => e.id === id) || ESTADOS_EVENTO[0]
export const estaCerrado = (ev) => ev?.estado === 'finalizado' || ev?.estado === 'cancelado'

/**
 * Los estados de un pendiente y a qué número van.
 *   comprometido — ya está contratado: la plata se va a ir sí o sí
 *   previsto     — todavía se puede decidir (cotizar, planificar)
 *   null         — ya está registrado como gasto, o se canceló: no se suma
 * ⚠️ "Comprado / registrado" NO suma: ese gasto ya está en el ejecutado (si se
 * asoció el movimiento). Sumarlo acá sería contarlo dos veces.
 */
export const ESTADOS_PENDIENTE = [
  { id: 'por_cotizar', icono: '❓', label: 'Por cotizar',          va: 'previsto' },
  { id: 'cotizado',    icono: '💬', label: 'Cotizado',             va: 'previsto' },
  { id: 'planificado', icono: '🗓️', label: 'Planificado',          va: 'previsto' },
  { id: 'contratado',  icono: '🤝', label: 'Contratado',           va: 'comprometido' },
  { id: 'comprado',    icono: '🧾', label: 'Comprado / registrado', va: null },
  { id: 'cancelado',   icono: '🚫', label: 'Cancelado',            va: null },
]
export const estadoPendiente = (id) => ESTADOS_PENDIENTE.find(e => e.id === id) || ESTADOS_PENDIENTE[0]

export const monedaDeMovimiento = (c) => c?.moneda || 'ARS'
export const monedaDelEvento = (ev) => ev?.moneda || 'ARS'

/**
 * ¿Este movimiento se puede asociar, y como qué?
 *   'gasto'  — cuenta como costo (por `montoGastoReal`)
 *   'aporte' — plata que entró de afuera para el evento (regalo, seña de otro)
 *   null     — no se asocia: interna, pago de resumen, ajuste, rendimiento…
 */
export function claseParaEvento(c) {
  if (!c) return null
  if (esGastoReal(c)) return 'gasto'
  if (c.interna || c.rendimiento || c.ajuste_saldo || c.reintegro_tarjeta) return null
  if (c.tipo === 'transferencia_recibida' && num(c.monto) > 0) return 'aporte'
  return null
}

/** Por qué no se puede asociar (para explicarlo en la pantalla). */
export function motivoNoAsociable(c) {
  if (claseParaEvento(c)) return null
  if (c?.reintegro_tarjeta) return 'Es un reintegro: se descuenta solo de la compra que lo generó'
  return motivoExcluido(c)?.largo || 'No es un gasto'
}

/** El techo de lo que se puede repartir de un movimiento entre eventos y rubros. */
export function montoAsignable(c) {
  const clase = claseParaEvento(c)
  if (clase === 'gasto') return montoGastoReal(c)
  if (clase === 'aporte') return r2(num(c.monto))
  return 0
}

/**
 * Valida el reparto COMPLETO de un movimiento (todas las partes, de todos los
 * eventos). Devuelve la lista de errores; vacía = se puede guardar.
 */
export function validarPartes(partes = [], c) {
  const errores = []
  const techo = montoAsignable(c)
  if (!(techo > 0)) errores.push(motivoNoAsociable(c) || 'Este movimiento no se puede asociar')
  const vistos = new Set()
  let suma = 0
  for (const p of partes) {
    if (!p?.eventoId) errores.push('Falta el evento')
    if (!(num(p?.monto) > 0)) errores.push('Cada parte tiene que tener un monto mayor a cero')
    const k = `${p?.eventoId}|${p?.rubroId || ''}`
    if (vistos.has(k)) errores.push('El mismo rubro está dos veces')
    vistos.add(k)
    suma += num(p?.monto)
  }
  if (techo > 0 && r2(suma) > r2(techo) + 0.009) {
    errores.push(`Lo repartido (${r2(suma)}) supera el movimiento (${r2(techo)})`)
  }
  return [...new Set(errores)]
}

/**
 * Reemplaza las partes de UN evento dentro del reparto de un movimiento,
 * dejando intactas las de los otros eventos. Pura: la usa la transacción, que
 * puede reintentar.
 */
export function repartoConEvento(partesActuales = [], eventoId, nuevas = [], { por = null, en = null, vivos = null } = {}) {
  // v3.15.0: las partes de eventos que ya no existen se limpian al reescribir
  const otras = (partesActuales || []).filter(p => p?.eventoId !== eventoId && (!vivos || vivos.has(p?.eventoId)))
  // v3.15.0: sin `id` por parte: era `${evento}_${rubro}_${i}`, derivable, y
  // ninguna pantalla lo usaba
  const propias = (nuevas || [])
    .filter(p => num(p?.monto) > 0)
    .map((p) => ({
      eventoId,
      rubroId: p.rubroId || null,
      monto: r2(num(p.monto)),
      ...(por ? { por } : {}),
      ...(en ? { en } : {}),
    }))
  return [...otras, ...propias]
}

/**
 * v3.15.0: el id de una asociación ES el del movimiento (id del doc). Los docs
 * viejos además guardaban `comprobanteId` con el mismo valor: ya no se escribe.
 */
export const idDeAsignacion = (a) => a?.id || a?.comprobanteId || null

/**
 * Lo que ya está repartido de un movimiento en OTROS eventos.
 * v3.15.0: con `vivos` (Set de ids de eventos que existen), las partes de un
 * evento BORRADO no ocupan lugar: si el borrado se cortó a mitad de camino
 * (sin señal, otro teléfono), esa plata no queda bloqueada para siempre.
 */
export function asignadoEnOtros(asignacion, eventoId, vivos = null) {
  return r2((asignacion?.partes || [])
    .filter(p => p.eventoId !== eventoId && (!vivos || vivos.has(p.eventoId)))
    .reduce((s, p) => s + num(p.monto), 0))
}

/**
 * v3.15.0: CÓMO ESTÁ UN MOVIMIENTO PARA UN EVENTO. La usan "Asociar
 * movimientos", "Ya lo compré" y la ficha (antes cada una hacía la cuenta).
 *   yaAca  — ya tiene partes en este evento (propio = cuánto)
 *   otros  — lo repartido en otros eventos (vivos)
 *   libre  — lo que todavía se puede asignar a este evento
 */
export function estadoParaEvento(c, asignacion, eventoId, vivos = null) {
  const a = asignacionVigente(asignacion, c)
  const otros = asignadoEnOtros(a, eventoId, vivos)
  const propio = r2((a?.partes || []).filter(p => p.eventoId === eventoId).reduce((s, p) => s + num(p.monto), 0))
  return { yaAca: propio > 0, propio, otros, libre: r2(Math.max(montoAsignable(c) - otros, 0)), asignacion: a }
}

/**
 * v3.13.0: SI EL MOVIMIENTO CAMBIÓ DE IMPORTE DESPUÉS DE ASOCIARLO.
 * Las partes guardan montos; `totalAlAsignar` es cuánto valía el movimiento
 * cuando se repartió. Si ahora vale otra cosa, las partes se escalan en la
 * misma proporción (todo asociado sigue siendo todo; la mitad sigue siendo la
 * mitad). Sin `totalAlAsignar` (asociaciones de antes de la v3.13.0) solo se
 * achican si ya no entran en el movimiento: nunca se agrandan solas.
 */
export function factorDeAjuste(asignacion, c) {
  if (!asignacion || !c) return 1
  const actual = montoAsignable(c)
  const suma = (asignacion.partes || []).reduce((s, p) => s + num(p.monto), 0)
  const base = num(asignacion.totalAlAsignar)
  if (base > 0) return Math.abs(actual - base) > 0.009 ? actual / base : 1
  return suma > actual + 0.009 && suma > 0 ? actual / suma : 1
}

/** v3.13.0: la asociación con las partes ya escaladas al importe actual. */
export function asignacionVigente(asignacion, c) {
  const f = factorDeAjuste(asignacion, c)
  if (!asignacion || f === 1) return asignacion
  return { ...asignacion, partes: (asignacion.partes || []).map(p => ({ ...p, monto: r2(num(p.monto) * f) })) }
}

/** Las partes de un evento, con su movimiento (o marcadas huérfanas). */
export function partesDelEvento(eventoId, asignaciones = [], porId = new Map()) {
  const out = []
  for (const a of asignaciones || []) {
    const c = porId.get(idDeAsignacion(a)) || null
    const f = c ? factorDeAjuste(a, c) : 1
    for (const p of a?.partes || []) {
      if (p.eventoId !== eventoId) continue
      out.push({ ...p, monto: f === 1 ? p.monto : r2(num(p.monto) * f), montoGuardado: p.monto,
        ajustado: f !== 1, comprobanteId: idDeAsignacion(a), comprobante: c, huerfana: !c })
    }
  }
  return out
}

const pctDe = (valor, presupuesto) => (num(presupuesto) > 0 ? r2(num(valor) / num(presupuesto) * 100) : null)

/**
 * El semáforo de un evento o de un rubro. Sin presupuesto, GRIS: un 0% o un
 * "∞%" sobre algo que nadie limitó no dice nada.
 */
export function semaforo(gastado, presupuesto) {
  const pct = pctDe(gastado, presupuesto)
  if (pct === null) return { hay: false, pct: null, banda: null, tono: 'gray', icono: '⚪', label: 'Sin presupuesto definido' }
  const b = bandaDe(pct)
  return { hay: true, pct, banda: b.id, tono: b.tono, icono: b.icono, label: b.label }
}

function bolsa() {
  return { ejecutado: 0, reintegros: 0, aportes: 0, comprometido: 0, previsto: 0, cantidad: 0,
           pagado: 0, aPagarCompras: 0 }
}

/**
 * v3.13.0: ¿CUÁNTO DE UNA COMPRA YA SE PAGÓ? (sobre su monto entero)
 *
 * El costo de una compra en cuotas es el total, el día que se compró. Lo que
 * ya salió de las cuentas es otra cosa: las cuotas cuyo resumen YA VENCIÓ
 * (más las marcadas pagas, `cuotas_pagas`). Se usa la MISMA `cuotasDelGasto`
 * que Tarjetas (respeta corrimientos, salteadas, reubicadas) y la fecha de
 * vencimiento real de cada resumen (`fechasResumen`, con sus overrides).
 * Sin datos de vencimiento, cuenta como paga la cuota de un mes anterior al
 * de hoy.
 *
 * Todo lo que no es tarjeta se pagó el día del movimiento: pagado si la fecha
 * ya pasó, pendiente si es a futuro.
 *
 * ⚠️ pagado + pendiente = monto. Las cuotas NO se suman al costo: lo reparten.
 */
export function pagadoDeLaCompra(c, tarjeta, hoy) {
  const monto = montoAsignable(c)
  if (!(monto > 0)) return { monto: 0, pagado: 0, pendiente: 0, cuotasPendientes: 0 }
  const enCuotas = c.tipo === 'pago_tarjeta' && monto === r2(num(c.monto))
  if (!enCuotas) {
    const pagado = String(c.fecha || '') <= String(hoy || '') ? monto : 0
    return { monto, pagado, pendiente: r2(monto - pagado), cuotasPendientes: 0 }
  }
  const qs = cuotasDelGasto(c, tarjeta)          // las que NO están marcadas pagas
  const n = Math.max(num(c.cuotas) || 1, 1)
  const cuota = monto / n
  let pagadas = n - qs.length
  for (const q of qs) {
    const f = tarjeta ? fechasResumen(q.mesVence, tarjeta.diaCierre, tarjeta.diaVencimiento, (tarjeta.fechasResumenOverride || {})[q.mesVence]) : null
    const vence = f?.vence ? dateAIso(f.vence) : null
    if (vence ? vence <= hoy : (q.mesVence || '9999') < String(hoy).slice(0, 7)) pagadas++
  }
  const pagado = pagadas >= n ? monto : r2(cuota * pagadas)
  return { monto, pagado, pendiente: r2(monto - pagado), cuotasPendientes: n - pagadas }
}

/**
 * v3.13.0: QUIÉN PUSO LA PLATA, según la cuenta de origen.
 * Solo con el dato: la cuenta de un integrante → ese integrante; una cuenta
 * que no es de ningún integrante → "Cuentas compartidas"; sin cuenta →
 * "Sin identificar". Nunca se adivina por quién cargó el movimiento.
 */
export function quienPago(c, cuentaPorId, miembrosInfo = {}) {
  const cuenta = cuentaPorId.get(c?.cuenta_origen_id) || null
  if (!cuenta) return { clave: 'sin', label: 'Sin identificar', tipo: 'sin' }
  const prop = cuenta.propietario
  if (prop && miembrosInfo?.[prop]) return { clave: prop, label: miembrosInfo[prop].nombre || 'Integrante', tipo: 'miembro' }
  return { clave: 'compartida', label: 'Cuentas compartidas', tipo: 'compartida' }
}

/** v3.13.0: CON QUÉ se financió (crédito / débito / billetera / transferencia / efectivo). */
export const MEDIOS_FINANCIACION = {
  credito:       { id: 'credito', label: 'Tarjeta de crédito', icono: '💳' },
  debito:        { id: 'debito', label: 'Débito y QR del banco', icono: '🏦' },
  billetera:     { id: 'billetera', label: 'Billeteras virtuales', icono: '📱' },
  transferencia: { id: 'transferencia', label: 'Transferencias', icono: '💸' },
  efectivo:      { id: 'efectivo', label: 'Efectivo', icono: '💵' },
  otro:          { id: 'otro', label: 'Otro', icono: '•' },
}
export function medioDeFinanciacion(c, cuenta) {
  if (c?.tipo === 'pago_tarjeta') return MEDIOS_FINANCIACION.credito
  if (c?.tipo === 'pago_efectivo' || cuenta?.tipo === 'efectivo') return MEDIOS_FINANCIACION.efectivo
  if (cuenta?.tipo === 'billetera') return MEDIOS_FINANCIACION.billetera
  if (c?.tipo === 'transferencia_enviada') return MEDIOS_FINANCIACION.transferencia
  if (c?.tipo === 'pago_debito' || c?.tipo === 'pago_qr') return MEDIOS_FINANCIACION.debito
  return MEDIOS_FINANCIACION.otro
}

/**
 * EL NÚMERO DEL EVENTO.
 * @param evento        el doc del evento
 * @param asignaciones  todos los docs de `asignacionesEvento` del hogar
 * @param comprobantes  todos los movimientos (Directorio)
 * @param cuentas       para saber de quién es cada cuenta y las tarjetas
 * @param hoyMes        'YYYY-MM' (para separar las cuotas que faltan)
 */
export function resumenEvento(evento, { asignaciones = [], comprobantes = [], cuentas = [], miembrosInfo = {}, hoyMes = null, hoy = null } = {}) {
  // v3.13.0: `hoy` (ISO) decide qué ya se pagó. Sin él, el último día de `hoyMes`.
  const hoyISO = hoy || (hoyMes ? `${hoyMes}-31` : '9999-12-31')
  hoyMes = hoyMes || hoyISO.slice(0, 7)
  const monedaEv = monedaDelEvento(evento)
  const porId = comprobantes instanceof Map ? comprobantes : new Map((comprobantes || []).map(c => [c.id, c]))
  const lista = comprobantes instanceof Map ? [...comprobantes.values()] : (comprobantes || [])
  const cuentaPorId = new Map((cuentas || []).map(c => [c.id, c]))
  const partes = partesDelEvento(evento?.id, asignaciones, porId)

  const monedas = {}
  const de = (m) => (monedas[m] ||= bolsa())
  de(monedaEv)

  const rubros = (evento?.rubros || []).map(r => ({ ...r, gastado: 0, cantidad: 0, pendientes: 0, comprometido: 0, previsto: 0 }))
  const rubroPorId = new Map(rubros.map(r => [r.id, r]))
  const sinRubro = { id: null, nombre: 'Sin rubro', gastado: 0, cantidad: 0, pendientes: 0, comprometido: 0, previsto: 0 }

  const movimientos = []
  const huerfanas = []
  const aportes = []
  const agrupar = { persona: new Map(), cuenta: new Map(), comercio: new Map(), financiacion: new Map() }
  const sumarEn = (mapa, clave, label, moneda, monto, extra = {}) => {
    const k = `${clave}|${moneda}`
    const x = mapa.get(k) || { clave, label, moneda, monto: 0, cantidad: 0, ...extra }
    x.monto = r2(x.monto + monto); x.cantidad++
    mapa.set(k, x)
  }
  const porFecha = new Map()

  for (const p of partes) {
    if (p.huerfana) { huerfanas.push(p); continue }
    const c = p.comprobante
    const clase = claseParaEvento(c)
    const moneda = monedaDeMovimiento(c)
    if (!clase) { huerfanas.push({ ...p, motivo: motivoNoAsociable(c) }); continue }
    const monto = r2(num(p.monto))
    if (clase === 'aporte') {
      de(moneda).aportes = r2(de(moneda).aportes + monto)
      aportes.push({ ...p, moneda, monto })
      continue
    }
    // La parte del reintegro que le toca a esta parte (si se asoció la mitad
    // de la compra, baja la mitad del reintegro).
    const total = montoAsignable(c)
    const reint = r2(reintegrosDe(c, lista).reduce((s, r) => s + num(r.monto), 0))
    const reintParte = total > 0 ? r2(reint * monto / total) : 0
    const neto = r2(monto - reintParte)
    const b = de(moneda)
    b.ejecutado = r2(b.ejecutado + monto)
    b.reintegros = r2(b.reintegros + reintParte)
    b.cantidad++
    // v3.13.0: pagado / a pagar de ESTA parte. El reintegro baja primero lo
    // que falta pagar y después lo pagado: pagado + aPagar = neto, siempre.
    const tarjeta = c.tipo === 'pago_tarjeta' ? (cuentaPorId.get(c.cuenta_origen_id) || null) : null
    const pg = pagadoDeLaCompra(c, tarjeta, hoyISO)
    const frac = total > 0 ? monto / total : 0
    const aPagarBruto = r2(pg.pendiente * frac)
    const aPagarParte = r2(Math.max(aPagarBruto - reintParte, 0))
    const pagadoParte = r2(neto - aPagarParte)
    b.pagado = r2(b.pagado + pagadoParte)
    b.aPagarCompras = r2(b.aPagarCompras + aPagarParte)
    const r = (p.rubroId && rubroPorId.get(p.rubroId)) || sinRubro
    if (moneda === monedaEv) { r.gastado = r2(r.gastado + neto); r.cantidad++ }

    const cuenta = cuentaPorId.get(c.cuenta_origen_id) || null
    const quien = quienPago(c, cuentaPorId, miembrosInfo)
    sumarEn(agrupar.persona, quien.clave, quien.label, moneda, neto, { tipo: quien.tipo })
    const fin = medioDeFinanciacion(c, cuenta)
    sumarEn(agrupar.financiacion, fin.id, `${fin.icono} ${fin.label}`, moneda, neto)
    sumarEn(agrupar.cuenta, cuenta?.id || '—', cuenta?.nombre || 'Sin cuenta', moneda, neto)
    const comercio = nombreDeContraparte(c) || c.concepto || 'Sin nombre'
    sumarEn(agrupar.comercio, comercio.toLowerCase(), comercio, moneda, neto)
    const f = String(c.fecha || '').slice(0, 10)
    const kf = `${f}|${moneda}`
    porFecha.set(kf, r2((porFecha.get(kf) || 0) + neto))

    movimientos.push({ ...p, moneda, monto, reintegro: reintParte, neto, pagado: pagadoParte, aPagar: aPagarParte,
      cuotasPendientes: pg.cuotasPendientes, rubro: r.id ? r : null })
  }

  // Pendientes: comprometido y previsto, por rubro y por moneda
  const pendientesActivos = []
  for (const pe of evento?.pendientes || []) {
    const va = estadoPendiente(pe.estado).va
    if (!va) continue
    const moneda = pe.moneda || monedaEv
    const monto = r2(num(pe.estimado))
    pendientesActivos.push(pe)
    de(moneda)[va] = r2(de(moneda)[va] + monto)
    const r = (pe.rubroId && rubroPorId.get(pe.rubroId)) || sinRubro
    r.pendientes++
    if (moneda === monedaEv) r[va] = r2(r[va] + monto)
  }

  const presupuesto = num(evento?.presupuesto) > 0 ? r2(num(evento.presupuesto)) : null
  // v3.13.0: un ajuste manual de la estimación (± en la moneda del evento),
  // para lo que se sabe que falta y todavía no es un pendiente.
  const ajuste = r2(num(evento?.ajusteEstimacion?.monto))
  for (const [m, b] of Object.entries(monedas)) {
    // costo registrado (neto de reintegros): cada compra entera, una vez
    b.neto = r2(b.ejecutado - b.reintegros)
    // lo que todavía hay que pagar: cuotas que no vencieron + lo contratado
    b.pendientePago = r2(b.aPagarCompras + b.comprometido)
    b.ajuste = m === monedaEv ? ajuste : 0
    // ⚠️ la proyección suma el COSTO (no las cuotas: ya están adentro)
    b.proyeccion = r2(b.neto + b.comprometido + b.previsto + b.ajuste)
    b.pusoElHogar = r2(b.neto - b.aportes)
    if (m === monedaEv && presupuesto !== null) {
      b.presupuesto = presupuesto
      // Disponible = lo que queda sin comprometer (contra la proyección)
      b.disponible = r2(presupuesto - b.proyeccion)
      // y aparte, lo que todavía no se gastó (contra el costo registrado)
      b.sinGastar = r2(presupuesto - b.neto)
    } else {
      b.presupuesto = null; b.disponible = null; b.sinGastar = null
    }
  }

  const principal = monedas[monedaEv]
  for (const r of [...rubros, sinRubro]) {
    const pres = num(r.presupuesto) > 0 ? r2(num(r.presupuesto)) : null
    r.presupuesto = pres
    r.diferencia = pres === null ? null : r2(pres - r.gastado)
    r.semaforo = semaforo(r.gastado, pres)
    // v3.12.0: qué parte del gasto del evento se llevó este rubro (para la
    // barra cuando no hay presupuesto). Sin gasto, null: nada de % sobre cero.
    r.participacion = principal.neto > 0 ? r2(r.gastado / principal.neto * 100) : null
  }
  const sumaRubros = r2(rubros.reduce((s, r) => s + num(r.presupuesto), 0))

  // Evolución: acumulado día por día, por moneda, con las fechas reales
  const evolucion = {}
  for (const [k, v] of [...porFecha.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const [fecha, m] = k.split('|')
    const serie = (evolucion[m] ||= [])
    const prev = serie.at(-1)?.acumulado || 0
    serie.push({ fecha, monto: v, acumulado: r2(prev + v) })
  }

  const ordenar = (mapa) => [...mapa.values()].sort((a, b) => b.monto - a.monto)
  const movsOrdenados = movimientos.sort((a, b) => String(b.comprobante?.fecha || '').localeCompare(String(a.comprobante?.fecha || '')))
  return {
    moneda: monedaEv,
    monedas,
    principal,
    otrasMonedas: Object.keys(monedas).filter(m => m !== monedaEv && (monedas[m].ejecutado || monedas[m].aportes || monedas[m].comprometido || monedas[m].previsto)),
    semaforo: semaforo(principal.neto, presupuesto),
    rubros,
    sinRubro,
    sumaRubros,
    rubrosExcedenTotal: presupuesto !== null && sumaRubros > presupuesto,
    movimientos: movsOrdenados,
    // v3.15.0: un renglón por movimiento, calculado UNA vez (antes cada
    // pantalla llamaba a `gastosDelEvento` por su cuenta, hasta tres veces)
    gastos: gastosDelEvento({ movimientos: movsOrdenados }),
    aportes,
    huerfanas,
    pendientesActivos,
    porPersona: ordenar(agrupar.persona),
    porCuenta: ordenar(agrupar.cuenta),
    porFinanciacion: ordenar(agrupar.financiacion),
    porComercio: ordenar(agrupar.comercio),
    evolucion,
  }
}

/** ¿Se puede borrar este rubro? No mientras tenga plata asignada. */
export function asignacionesDelRubro(eventoId, rubroId, asignaciones = []) {
  let n = 0
  for (const a of asignaciones || []) for (const p of a?.partes || []) {
    if (p.eventoId === eventoId && p.rubroId === rubroId) n++
  }
  return n
}

/**
 * En qué solapa de la lista cae un evento.
 *   finalizados — finalizado o cancelado
 *   proximos    — no empezó todavía (fecha de inicio en el futuro)
 *   activos     — el resto
 */
export function grupoTemporal(ev, hoy) {
  if (estaCerrado(ev)) return 'finalizados'
  if (ev?.fechaInicio && hoy && ev.fechaInicio > hoy) return 'proximos'
  return 'activos'
}

/** Los eventos a los que se le puede sumar un gasto al cargarlo. */
export function eventosAbiertos(eventos = []) {
  return (eventos || []).filter(ev => !estaCerrado(ev))
}

/** Un id corto y estable para rubros y pendientes. */
export const nuevoId = (prefijo = 'r') => `${prefijo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/**
 * PLANTILLA: copia la ESTRUCTURA y NUNCA los movimientos, las asociaciones,
 * las cuentas ni los pagos. Cada cosa se copia solo si se pidió.
 * v3.13.0: opciones
 *   rubros       — los rubros (con ids NUEVOS)
 *   presupuestos — 'copiar' (los presupuestos del anterior) | 'gastado' (lo
 *                  que se gastó de verdad en cada rubro, como REFERENCIA para
 *                  el presupuesto nuevo: es un presupuesto, no un gasto) | 'no'
 *   pendientes   — como tareas por cotizar, sin proveedor ni gasto vinculado
 *   notas        — descripción y notas
 * @param res  el resumen del evento anterior (para 'gastado')
 */
export function estructuraDePlantilla(ev, opciones = {}, res = null) {
  const o = { rubros: true, presupuestos: 'copiar', pendientes: true, notas: false, ...opciones }
  const nuevos = new Map()
  const gastadoDe = new Map((res?.rubros || []).map(r => [r.id, r.gastado]))
  const rubros = o.rubros ? (ev?.rubros || []).map(r => {
    const id = nuevoId('r')
    nuevos.set(r.id, id)
    const presupuesto = o.presupuestos === 'copiar' ? (r.presupuesto ?? null)
      : o.presupuestos === 'gastado' ? (num(gastadoDe.get(r.id)) > 0 ? r2(num(gastadoDe.get(r.id))) : null)
      : null
    return { id, nombre: r.nombre, presupuesto }
  }) : []
  return {
    tipo: ev?.tipo || 'otro',
    moneda: monedaDelEvento(ev),
    presupuesto: o.presupuestos === 'copiar' && num(ev?.presupuesto) > 0 ? r2(num(ev.presupuesto)) : null,
    rubros,
    pendientes: o.pendientes ? (ev?.pendientes || []).filter(p => p.estado !== 'cancelado').map(p => ({
      id: nuevoId('p'), nombre: p.nombre, estimado: p.estimado ?? null, moneda: p.moneda || null,
      estado: 'por_cotizar', rubroId: nuevos.get(p.rubroId) || null, proveedor: '', notas: '', fecha: '',
    })) : [],
    ...(o.notas ? { descripcion: ev?.descripcion || '', notas: ev?.notas || '' } : {}),
  }
}

/**
 * v3.13.0: 📊 la lectura de los rubros. Sale de `resumenEvento`, no recalcula.
 *   masCostoso      — el que más gastó
 *   masDesviado     — el que más se pasó de SU presupuesto (solo si alguno se pasó)
 *   debajo          — los que quedaron por debajo de lo previsto
 *   noPlanificado   — lo gastado sin rubro o en rubros sin presupuesto
 */
export function analisisRubros(res) {
  const conGasto = (res?.rubros || []).filter(r => r.gastado > 0)
  const masCostoso = [...conGasto, ...(res?.sinRubro?.gastado > 0 ? [res.sinRubro] : [])]
    .sort((a, b) => b.gastado - a.gastado)[0] || null
  const pasados = (res?.rubros || []).filter(r => r.presupuesto !== null && r.diferencia < 0)
    .sort((a, b) => a.diferencia - b.diferencia)
  const debajo = (res?.rubros || []).filter(r => r.presupuesto !== null && r.diferencia >= 0)
  const sinPres = (res?.rubros || []).filter(r => r.presupuesto === null && r.gastado > 0)
  const noPlanificado = r2(sinPres.reduce((s, r) => s + r.gastado, 0) + num(res?.sinRubro?.gastado))
  return {
    masCostoso, masDesviado: pasados[0] || null, pasados, debajo,
    noPlanificado, rubrosNoPlanificados: sinPres, sinRubro: num(res?.sinRubro?.gastado),
    usados: conGasto.length,
  }
}

const claveRubro = (nombre) => sinAcentos(String(nombre || '').trim()).replace(/\s+/g, ' ')

/**
 * v3.13.0: COMPARAR EVENTOS. Cada uno en su moneda y con su costo registrado.
 * Los rubros se emparejan por NOMBRE (sin acentos ni mayúsculas): "Torta" de
 * la comunión con "torta" del cumple. Un rubro que un evento no tiene es
 * `null` ("no registrado"), NUNCA 0: no tenerlo no es haber gastado cero.
 * La variación es NOMINAL contra el primero: no hay índice de inflación acá.
 * @param items [{ ev, res }]
 */
export function compararEventos(items = []) {
  const base = items[0]
  const general = items.map(({ ev, res }) => {
    const p = res.principal
    return {
      id: ev.id, nombre: ev.nombre, fecha: ev.fechaInicio || '', moneda: res.moneda, estado: ev.estado,
      costo: p.neto, presupuesto: p.presupuesto,
      diferencia: p.presupuesto !== null ? r2(p.presupuesto - p.neto) : null,
      gastos: gastosDelEvento(res).length,
      rubrosUsados: res.rubros.filter(r => r.gastado > 0).length,
    }
  })
  const mismaMoneda = (g) => g.moneda === general[0]?.moneda
  for (const g of general) {
    g.variacion = base && g.id !== base.ev.id && mismaMoneda(g) ? r2(g.costo - general[0].costo) : null
    g.variacionPct = g.variacion !== null && general[0].costo > 0 ? r2(g.variacion / general[0].costo * 100) : null
  }
  const nombres = new Map()
  for (const { res } of items) for (const r of res.rubros) {
    const k = claveRubro(r.nombre)
    if (!nombres.has(k)) nombres.set(k, r.nombre)
  }
  const rubros = [...nombres.entries()].map(([k, nombre]) => ({
    clave: k, nombre,
    valores: items.map(({ res }) => {
      const r = res.rubros.find(x => claveRubro(x.nombre) === k)
      return r ? { gastado: r.gastado, presupuesto: r.presupuesto, cantidad: r.cantidad } : null
    }),
  }))
  return { general, rubros, sinRubro: items.map(({ res }) => res.sinRubro.gastado || 0) }
}

export function aCSV(filas) {
  const esc = (v) => {
    const s = String(v ?? '')
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return filas.map(f => f.map(esc).join(';')).join('\n')
}

/**
 * v3.11.0: los gastos del evento AGRUPADOS POR MOVIMIENTO (el resumen trae una
 * fila por parte). Para la lista: un renglón por movimiento, con sus partes.
 *   parcial — en este evento hay menos que el movimiento entero
 *   unRubro — el id del rubro si está todo en uno (null = sin rubro), o
 *             undefined si está repartido en varios
 */
export function gastosDelEvento(res) {
  if (res?.gastos) return res.gastos
  const porId = new Map()
  for (const m of res?.movimientos || []) {
    const g = porId.get(m.comprobanteId) || {
      comprobanteId: m.comprobanteId, comprobante: m.comprobante, moneda: m.moneda,
      partes: [], monto: 0, neto: 0, reintegro: 0, total: montoAsignable(m.comprobante),
    }
    g.partes.push(m)
    g.monto = r2(g.monto + m.monto); g.neto = r2(g.neto + m.neto); g.reintegro = r2(g.reintegro + m.reintegro)
    porId.set(m.comprobanteId, g)
  }
  return [...porId.values()].map(g => ({
    ...g,
    parcial: g.total > 0 && g.monto < g.total - 0.009,
    unRubro: g.partes.length === 1 ? (g.partes[0].rubroId || null) : undefined,
  }))
}
