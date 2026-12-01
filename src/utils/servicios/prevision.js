// src/utils/servicios/prevision.js
//
// v2.872.0: 💳 CÓMO VOY A PAGAR LO QUE FALTA.
//
// "Me faltan pagar $525.000: de eso elegir cuánto pago con efectivo y cuánto
// con tarjeta, como una previsión de cómo haré los pagos."
//
// Es un PLAN, no un pago: no se registra ningún movimiento ni toca ningún
// saldo. Cada obligación que falta pagar se asigna a la cuenta con la que
// pensás pagarla, y de ahí sale cuánto sale en efectivo, cuánto por débito o
// transferencia y cuánto va a la tarjeta, y si la plata de cada cuenta alcanza.
//
// ⚠️ Los importes NO se calculan acá: salen de `faltaDelMes` (el mismo
// "falta pagar" del encabezado de Servicios). Si este total y aquel no
// coincidieran, la previsión sería de otra plata — `controlDePrevision` lo
// verifica y la pantalla lo dice.
//
// Se guarda en `hogar.previsionPagos = { 'YYYY-MM': { clave: cuentaId|null } }`.
// v2.875.0: la clave es el servicio para lo del mes y `servicio__anterior` para
// lo arrastrado: son dos obligaciones y se pueden pagar con cuentas distintas.
import { mesCortoKey } from '../fechasMes'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

export const TIPOS_DE_PAGO = [
  { id: 'efectivo', label: 'Efectivo',               icono: '💵' },
  { id: 'cuenta',   label: 'Débito / transferencia', icono: '🏦' },
  { id: 'tarjeta',  label: 'Tarjeta de crédito',     icono: '💳' },
]

/** Con qué se paga, según el tipo de la cuenta. */
export const tipoDePago = (cuenta) => !cuenta ? null
  : cuenta.tipo === 'tarjeta_credito' ? 'tarjeta'
  : cuenta.tipo === 'efectivo' ? 'efectivo' : 'cuenta'

// Dentro de cada persona: primero la plata en mano, después las cuentas y al
// final las tarjetas — el orden en que uno piensa "¿con qué pago esto?".
const ORDEN_TIPO = { efectivo: 0, cuenta: 1, tarjeta: 2 }

/**
 * v2.873.0: las cuentas separadas por DE QUIÉN son, para elegir con qué pagar.
 * Lo que no tiene dueño conocido va aparte ("Del hogar"), al final: no se
 * esconde, porque es plata que existe.
 * @returns [{ uid, nombre, cuentas: [cuenta] }]
 */
export function cuentasPorDueno(cuentas = [], miembrosInfo = {}) {
  const miembros = Object.values(miembrosInfo || {}).filter(m => m?.uid)
  const ordenar = (lista) => [...lista].sort((a, b) =>
    (ORDEN_TIPO[tipoDePago(a)] - ORDEN_TIPO[tipoDePago(b)]) || 0)
  const grupos = miembros.map(m => ({
    uid: m.uid, nombre: m.nombre || m.email || 'Sin nombre',
    cuentas: ordenar((cuentas || []).filter(c => c.propietario === m.uid)),
  })).filter(g => g.cuentas.length)
  const conocidos = new Set(miembros.map(m => m.uid))
  const sueltas = (cuentas || []).filter(c => !conocidos.has(c.propietario))
  if (sueltas.length) grupos.push({ uid: null, nombre: 'Del hogar', cuentas: ordenar(sueltas) })
  return grupos
}

/** De quién es una cuenta, para decirlo al lado del nombre. */
export const duenoDeCuenta = (cuenta, miembrosInfo = {}) =>
  (cuenta?.propietario && miembrosInfo?.[cuenta.propietario]?.nombre) || null

// ─── Las obligaciones ───────────────────────────────────────────────────────

export const SUFIJO_ANTERIOR = '__anterior'

/** La clave con la que se guarda la decisión de un renglón. */
export const claveDePlan = (r) => r.origen === 'arrastrada'
  ? `${r.servicioId}${SUFIJO_ANTERIOR}` : r.servicioId

const periodoDe = (boletas = []) => {
  const meses = [...new Set(boletas.map(b => b.mes).filter(Boolean))].sort()
  if (meses.length) return meses.map(m => mesCortoKey(m, { anio: true })).join(', ')
  const conceptos = [...new Set(boletas.map(b => b.concepto).filter(Boolean))]
  return conceptos.join(', ')
}

/**
 * Los renglones a planear, de `faltaDelMes`: las boletas del mes, lo estimado
 * (sin boleta) y, aparte, lo arrastrado de meses anteriores. Un mismo servicio
 * puede tener un renglón del mes y otro arrastrado: son dos obligaciones.
 * @returns [{ clave, clavePlan, servicioId, nombre, icono, monto, origen:
 *             'boleta'|'estimado'|'arrastrada', estimado, periodo, detalle }]
 */
export function renglonesDePrevision(falta) {
  const out = []
  const sumar = (lista, origen) => (lista || []).forEach(s => {
    if (!(Number(s?.total) > 0)) return
    const r = {
      clave: `${s.id}|${origen}`, servicioId: s.id, nombre: s.nombre, icono: s.icono || '📅',
      monto: r2(s.total), origen, estimado: origen === 'estimado',
      periodo: origen === 'estimado' ? '' : periodoDe(s.boletas),
      // qué boletas son, o de dónde sale el estimado
      detalle: origen === 'estimado'
        ? (s.deDondeSale || 'estimado por el historial')
        : [...new Set((s.boletas || []).map(b => b.concepto).filter(Boolean))].join(' · '),
    }
    out.push({ ...r, clavePlan: claveDePlan(r) })
  })
  sumar(falta?.cargado?.servicios, 'boleta')
  sumar(falta?.estimado?.servicios, 'estimado')
  sumar(falta?.atrasado?.servicios, 'arrastrada')
  return out
}

/** El plan del mes, solo con cuentas que existen (una cuenta borrada vuelve a "sin decidir"). */
export function planDelMes(hogar, mes, cuentas = []) {
  const crudo = hogar?.previsionPagos?.[mes] || {}
  const ids = new Set((cuentas || []).map(c => c.id))
  return Object.fromEntries(Object.entries(crudo).filter(([, cid]) => cid && ids.has(cid)))
}

/**
 * v2.875.0: la decisión de CADA renglón, leída del plan guardado.
 *   · `plan`: clavePlan → cuentaId (solo cuentas que existen hoy)
 *   · `huerfanas`: clavePlan → cuentaId de una cuenta borrada o archivada. NO
 *     se reasigna a otra: vuelve a "sin decidir" y se avisa.
 * Lo arrastrado guardado antes de la v2.875.0 está bajo el id suelto del
 * servicio: vale para el renglón arrastrado solo si ese servicio no tiene
 * también un renglón del mes (si no, no se sabe de cuál era).
 */
export function asignacionesDelMes({ crudo = {}, renglones = [], cuentas = [] } = {}) {
  const ids = new Set((cuentas || []).map(c => c.id))
  const conMes = new Set(renglones.filter(r => r.origen !== 'arrastrada').map(r => r.servicioId))
  const plan = {}, huerfanas = {}
  renglones.forEach(r => {
    let cid = crudo?.[r.clavePlan]
    if (cid === undefined && r.origen === 'arrastrada' && !conMes.has(r.servicioId)) cid = crudo?.[r.servicioId]
    if (!cid) return
    if (ids.has(cid)) plan[r.clavePlan] = cid
    else huerfanas[r.clavePlan] = cid
  })
  return { plan, huerfanas }
}

/**
 * ⚖️ Cobertura de una cuenta con lo que le asignaste.
 *   alcanza / noAlcanza: saldo de hoy contra lo asignado (restante = saldo − asignado)
 *   noVerificable: el saldo no es un número o está en otra moneda que la deuda
 *   tarjeta: no sale de ningún saldo ahora — va al resumen
 */
export function coberturaDeCuenta(cuenta, asignado, moneda = 'ARS') {
  const total = r2(asignado)
  if (tipoDePago(cuenta) === 'tarjeta') {
    const v = Number(cuenta?.saldoActual)
    return { estado: 'tarjeta', asignado: total, deuda: Number.isFinite(v) && v < 0 ? r2(-v) : 0 }
  }
  const mon = cuenta?.moneda || 'ARS'
  const saldoRaw = mon === moneda ? cuenta?.saldoActual : cuenta?.saldosExtra?.[moneda]
  const saldo = Number(saldoRaw)
  if (saldoRaw === undefined || saldoRaw === null || !Number.isFinite(saldo)) {
    return { estado: 'noVerificable', asignado: total, saldo: null, restante: null, falta: null,
             porQue: mon !== moneda ? `la cuenta está en ${mon}` : 'no hay un saldo calculado' }
  }
  const restante = r2(saldo - total)
  return { estado: restante >= 0 ? 'alcanza' : 'noAlcanza', asignado: total,
           saldo: r2(saldo), restante, falta: r2(Math.max(0, -restante)) }
}

/**
 * 📊 Cómo sale la plata con este plan.
 * ⚠️ Las identidades que se cumplen siempre (y prueban las pruebas):
 *   total = asignado + sinDecidir
 *   efectivo + cuenta + tarjeta = asignado
 *   Σ porCuenta.asignado = asignado
 * @returns { total, delMes, delMesConfirmado, delMesEstimado, arrastrado,
 *            asignado, sinDecidir, sinDecidirCuantos, completo,
 *            porTipo: {efectivo, cuenta, tarjeta},
 *            porCuenta: [{ cuenta, tipo, cantidad, ...coberturaDeCuenta }],
 *            porRenglon: { clavePlan: { cuentaId, tipo, estado } } }
 */
export function resumenDePrevision(renglones = [], plan = {}, cuentas = [], { moneda = 'ARS' } = {}) {
  const porId = new Map((cuentas || []).map(c => [c.id, c]))
  const porTipo = { efectivo: 0, cuenta: 0, tarjeta: 0 }
  const acc = new Map()
  let sinDecidir = 0, sinDecidirCuantos = 0, delMesConfirmado = 0, delMesEstimado = 0, arrastrado = 0
  renglones.forEach(r => {
    if (r.origen === 'arrastrada') arrastrado += r.monto
    else if (r.estimado) delMesEstimado += r.monto
    else delMesConfirmado += r.monto
    const cuenta = porId.get(plan[r.clavePlan ?? r.servicioId])
    if (!cuenta) { sinDecidir += r.monto; sinDecidirCuantos += 1; return }
    const tipo = tipoDePago(cuenta)
    porTipo[tipo] += r.monto
    if (!acc.has(cuenta.id)) acc.set(cuenta.id, { cuenta, tipo, total: 0, cantidad: 0 })
    const a = acc.get(cuenta.id)
    a.total += r.monto
    a.cantidad += 1
  })
  const porCuenta = [...acc.values()]
    .map(a => ({ cuenta: a.cuenta, tipo: a.tipo, cantidad: a.cantidad, ...coberturaDeCuenta(a.cuenta, a.total, moneda) }))
    .sort((x, y) => y.asignado - x.asignado)
  const estadoDe = new Map(porCuenta.map(a => [a.cuenta.id, a.estado]))
  const porRenglon = Object.fromEntries(renglones.map(r => {
    const cid = porId.has(plan[r.clavePlan ?? r.servicioId]) ? plan[r.clavePlan ?? r.servicioId] : null
    return [r.clavePlan ?? r.servicioId, { cuentaId: cid, tipo: cid ? tipoDePago(porId.get(cid)) : null,
                                           estado: cid ? estadoDe.get(cid) : null }]
  }))
  const delMes = r2(delMesConfirmado + delMesEstimado)
  const total = r2(delMes + arrastrado)
  const sinDec = r2(sinDecidir)
  return {
    total, delMes, delMesConfirmado: r2(delMesConfirmado), delMesEstimado: r2(delMesEstimado),
    arrastrado: r2(arrastrado),
    asignado: r2(total - sinDec), sinDecidir: sinDec, sinDecidirCuantos,
    completo: renglones.length > 0 && sinDecidirCuantos === 0,
    porTipo: Object.fromEntries(Object.entries(porTipo).map(([k, v]) => [k, r2(v)])),
    porCuenta, porRenglon,
  }
}

/**
 * ✅ Control: los renglones suman lo mismo que el "falta pagar" de Servicios.
 * Si no, se dice cuánto difiere — nunca se ajusta un importe para que cierre.
 */
export function controlDePrevision(falta, renglones = []) {
  const delMes = r2(renglones.filter(r => r.origen !== 'arrastrada').reduce((a, r) => a + r.monto, 0))
  const anterior = r2(renglones.filter(r => r.origen === 'arrastrada').reduce((a, r) => a + r.monto, 0))
  const esperadoMes = r2(falta?.total)
  const esperadoAnterior = r2(falta?.atrasado?.total)
  const ok = Math.abs(delMes - esperadoMes) < 0.01 && Math.abs(anterior - esperadoAnterior) < 0.01
  return {
    ok, delMes, anterior, esperadoMes, esperadoAnterior,
    diferencia: r2((delMes + anterior) - (esperadoMes + esperadoAnterior)),
    // lo que no entra porque está en otra moneda: se dice, no se suma
    otrasMonedas: falta?.fuera?.monedas || [],
  }
}

/** "Todo lo que falta decidir, con esta cuenta": solo completa, no pisa lo ya elegido. */
export function completarCon(renglones = [], plan = {}, cuentaId) {
  if (!cuentaId) return {}
  const cambios = {}
  renglones.forEach(r => { const k = r.clavePlan ?? r.servicioId; if (!plan[k]) cambios[k] = cuentaId })
  return cambios
}

/** Lo que tocaría "todo con…", para decirlo ANTES de confirmar. */
export function alcanceDeCompletar(renglones = [], plan = {}) {
  const libres = renglones.filter(r => !plan[r.clavePlan ?? r.servicioId])
  const suma = (l) => r2(l.reduce((a, r) => a + r.monto, 0))
  return {
    cantidad: libres.length,
    total: suma(libres),
    delMes: suma(libres.filter(r => r.origen !== 'arrastrada')),
    anterior: suma(libres.filter(r => r.origen === 'arrastrada')),
  }
}

/**
 * 💡 "Siempre lo pagás con…": solo si los pagos reales lo respaldan — al menos
 * `minimo` de los últimos `ventana` pagos y `proporcion` de ellos con la misma
 * cuenta. Un pago suelto no es "siempre", y pagos repartidos no son preferencia.
 * @returns { cuentaId, veces, de } | null
 */
export function cuentaHabitualDelServicio(pagos = [], { ventana = 6, minimo = 2, proporcion = 0.6 } = {}) {
  const ultimos = [...(pagos || [])]
    .filter(c => c?.cuenta_origen_id)
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
    .slice(0, ventana)
  if (!ultimos.length) return null
  const votos = {}
  ultimos.forEach(c => { votos[c.cuenta_origen_id] = (votos[c.cuenta_origen_id] || 0) + 1 })
  const [cuentaId, veces] = Object.entries(votos).sort((a, b) => b[1] - a[1])[0]
  if (veces < minimo || veces / ultimos.length < proporcion) return null
  return { cuentaId, veces, de: ultimos.length }
}
