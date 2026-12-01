// src/utils/controlRevision.js
//
// v2.980.0: ✅ REVISADO HASTA ACÁ — el punto donde quedó el control de una
// cuenta contra el banco.
//
// ⚠️ No hay otra cuenta de saldos. El saldo en el punto de control es el que ya
// muestra la lista debajo de cada renglón (`saldosDeLaCuenta`: base + impacto
// de lo que cuenta para el saldo, en el orden de la cuenta, cada moneda en su
// bolsillo). Si esa cuenta NO cuadra con el saldo de la app, no se deja marcar:
// un saldo validado que no se puede reconstruir no valida nada.
//
// ⚠️ Es una NOTA del usuario: no escribe movimientos, no toca el ✅ del chequeo
// con el banco ni concilia nada. Lo que se guarda es un retrato del tramo
// revisado: el movimiento, su lugar en el orden, el saldo de cada moneda y una
// huella (qué movimientos y con qué impacto). Con eso se detecta después si
// algo de ese tramo cambió.
//
// Puro: no lee ni escribe Firestore.
import { saldosDeLaCuenta, posicionTraza, compararConPosicion } from './trazabilidad'
import { impactoEnCuenta } from './tiposComprobante'
import { fechaReal } from './flujo'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100

const hash = (txt) => {
  let h = 0x811c9dc5
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16)
}
const firma = (movs, cuentaId) => movs.map(c => `${c.id}:${r2(impactoEnCuenta(c, cuentaId))}`).sort().join('|')

// La huella del tramo: SOLO lo que mueve el saldo (qué movimientos y su impacto).
// Cambiar la categoría, el concepto, el comercio o la finalidad no la toca: no
// afecta el control.
function huellaDe(movs, cuentaId) {
  return `${movs.length}-${hash(firma(movs, cuentaId))}`
}

// v2.981.0: la misma huella, DÍA POR DÍA (fecha real). No decide si el control
// está afectado —eso lo hacen la huella y el saldo—: dice EN QUÉ DÍA cambió
// algo y cómo (cantidad y suma), para señalar el movimiento que lo causó y no
// cualquiera que se haya editado después (una categoría cambiada no es causa).
// Se guarda como UN texto (`fecha~n~suma~hash;…`): un mapa con cientos de días
// serían cientos de campos indexados en el documento de la cuenta.
const diaDe = (c) => fechaReal(c) || 'sin-fecha'
function diasDe(movs, cuentaId) {
  const grupos = {}
  movs.forEach(c => { (grupos[diaDe(c)] ||= []).push(c) })
  return Object.fromEntries(Object.entries(grupos).map(([f, l]) => [f, {
    n: l.length, s: r2(l.reduce((t, c) => t + impactoEnCuenta(c, cuentaId), 0)), h: hash(firma(l, cuentaId)),
  }]))
}
const diasATexto = (dias) => Object.keys(dias).sort().map(f => `${f}~${dias[f].n}~${dias[f].s}~${dias[f].h}`).join(';')
function leerDias(txt) {
  if (typeof txt !== 'string' || !txt) return null
  const out = {}
  txt.split(';').forEach(p => {
    const [f, n, sm, h] = p.split('~')
    if (f) out[f] = { n: Number(n) || 0, s: Number(sm) || 0, h: h || '' }
  })
  return out
}

/** Por qué un día de lo revisado ya no es el que se revisó. */
export const MOTIVOS_CONTROL = {
  importe: 'Cambió lo que un movimiento revisado mueve en la cuenta (el importe o el tipo).',
  agregado: 'Se cargó un movimiento con fecha dentro de lo que ya estaba revisado.',
  entro: 'Un movimiento cambió de fecha, hora o cuenta y quedó dentro de lo revisado.',
  salio: 'Falta un movimiento que estaba revisado: se borró, o se le cambió la fecha, la hora o la cuenta.',
  cambio: 'Cambiaron los movimientos de ese día, aunque el total es el mismo.',
  base: 'Cambió el saldo de partida de la cuenta (el saldo inicial o la fecha de alta).',
  marca: 'El movimiento donde estaba el control ya no está en esta cuenta.',
}

// el saldo de cada moneda al final del tramo, leído de `saldosDeLaCuenta`
function saldosDelTramo(tramo, porId) {
  const out = {}
  tramo.forEach(c => { const p = porId.get(c.id); if (p) out[p.moneda] = p.saldo })
  return out
}

// un ticket dividido son N movimientos: la marca va en la parte que el saldo suma última
export function movimientoParaMarcar(c, comprobantes = [], porId = new Map()) {
  if (!c?.division_id) return c
  const partes = (comprobantes || []).filter(x => x?.division_id === c.division_id)
  return partes.reduce((m, x) => ((porId.get(x.id)?.orden ?? -1) > (porId.get(m.id)?.orden ?? -1) ? x : m), c)
}

/**
 * Lo que se guarda al marcar `movId`. Devuelve `{ error }` si no se puede:
 * 'tarjeta' (no tiene saldo propio), 'noCuadra' (la cuenta de saldos no da el
 * de la app) o 'fuera' (el movimiento no suma al saldo: anterior al alta o sin
 * impacto en esta cuenta).
 */
export function puntoDeControl(cuenta, comprobantes = [], movId) {
  if (!cuenta || cuenta.tipo === 'tarjeta_credito') return { error: 'tarjeta' }
  const s = saldosDeLaCuenta(cuenta, comprobantes)
  if (!s.cuadra) return { error: 'noCuadra' }
  const idx = s.enOrden.findIndex(c => c.id === movId)
  if (idx < 0) return { error: 'fuera' }
  const mov = s.enOrden[idx]
  const tramo = s.enOrden.slice(0, idx + 1)
  const p = s.porId.get(mov.id)
  return {
    movId: mov.id,
    ...posicionTraza(mov),
    fecha: fechaReal(mov),
    hora: mov.hora || null,
    moneda: p.moneda,
    saldo: p.saldo,
    saldos: saldosDelTramo(tramo, s.porId),
    cantidad: tramo.length,
    huella: huellaDe(tramo, cuenta.id),
    dias: diasATexto(diasDe(tramo, cuenta.id)),
    // mismo día y alguno sin hora: el saldo de ESE punto puede no ser el real
    dudoso: s.ordenIncierto.has(mov.id),
    pendientes: contarRenglones(s.enOrden.slice(idx + 1)),
    mov,
  }
}

// un ticket dividido cuenta como UN renglón, igual que en la lista
const contarRenglones = (movs) => new Set(movs.map(c => c.division_id ? `t:${c.division_id}` : c.id)).size

/**
 * v2.993.0: ✓ la clave del renglón en la lista de la cuenta (la MISMA del
 * ✅ chequeo con el banco: `ticket:…` para un dividido).
 */
export const claveDeRenglon = (c) => (c?.division_id ? `ticket:${c.division_id}` : String(c?.id || ''))

/**
 * Todo lo tildado en la cuenta (`cuenta.chequeoBanco`, todos los meses).
 *
 * v3.19.0: ↔️ CON `cuentas`, TAMBIÉN LO TILDADO DEL OTRO LADO. Una transferencia
 * entre dos cuentas tuyas es UN solo movimiento que aparece en las dos: si lo
 * viste llegar en Brubank-Ana, también salió de Brubank-Bea. Se suman las
 * claves de las otras cuentas; como la clave es el id del movimiento, solo
 * "pega" en los que esta cuenta comparte con esa (un id ajeno a esta cuenta no
 * aparece en su lista). Se DEDUCE al leer: no se copia el tilde a la otra
 * cuenta, así vale también para lo ya tildado y no hay dos datos que mantener.
 */
export function tildadosDeLaCuenta(cuenta, cuentas = null) {
  const out = new Set()
  const sumar = (c) => Object.values(c?.chequeoBanco || {}).forEach(l => (Array.isArray(l) ? l : []).forEach(k => k && out.add(String(k))))
  sumar(cuenta)
  if (Array.isArray(cuentas)) cuentas.forEach(c => { if (c && c.id !== cuenta?.id) sumar(c) })
  return out
}

/**
 * v3.19.0: qué otras cuentas tienen tildado este movimiento (y en qué mes de su
 * chequeo). Para DESTILDAR: si no se saca también de ahí, el tilde del otro
 * lado lo seguiría mostrando tildado.
 */
export function tildesEnOtrasCuentas(comp, cuentaId, cuentas = []) {
  const clave = claveDeRenglon(comp)
  const out = []
  for (const c of cuentas || []) {
    if (!c || c.id === cuentaId) continue
    for (const [mes, lista] of Object.entries(c.chequeoBanco || {})) {
      if (Array.isArray(lista) && lista.map(String).includes(clave)) out.push({ cuenta: c, mes, lista: lista.map(String) })
    }
  }
  return out
}

const ms = (t) => (t?.seconds != null ? t.seconds * 1000 : (typeof t === 'number' ? t : 0))

/**
 * Cómo está el control guardado contra los movimientos de HOY.
 * estado: 'sinControl' | 'integro' | 'pendiente' | 'afectado'
 *   - afectado: el tramo revisado ya no es el que se revisó (entró, se borró o
 *     cambió el importe de algo de ese tramo) o el saldo en ese punto cambió.
 *   - pendiente: el tramo está igual y hay movimientos después.
 */
export function estadoDelControl(cuenta, comprobantes = [], control = cuenta?.controlRevision, { cuentas = null } = {}) {
  if (!control?.movId) {
    const tildes = tildadosDeLaCuenta(cuenta, cuentas)
    return { estado: 'sinControl', pendientes: 0, tildado: (c) => !!c && tildes.has(claveDeRenglon(c)) }
  }
  const s = saldosDeLaCuenta(cuenta, comprobantes)
  const idx = s.enOrden.findIndex(c => c.id === control.movId)
  const tramo = idx >= 0 ? s.enOrden.slice(0, idx + 1) : s.enOrden.filter(c => compararConPosicion(c, control) <= 0)
  const enTramo = new Set(tramo.map(c => c.id))
  const enOrden = new Set(s.enOrden.map(c => c.id))
  // lo que no suma al saldo (anterior al alta) se ubica por su lugar en el orden
  const pos = idx >= 0 ? posicionTraza(s.enOrden[idx]) : control
  const despues = s.enOrden.filter(c => !enTramo.has(c.id))
  // v2.993.0: lo tildado de a uno (✓ en la lista o en el chequeo) ya está revisado:
  // deja de contar como pendiente. No mueve la línea ni el saldo validado.
  const tildes = tildadosDeLaCuenta(cuenta, cuentas)
  const tildado = (c) => !!c && tildes.has(claveDeRenglon(c))
  const sinTildar = despues.filter(c => !tildado(c))
  const ahora = saldosDelTramo(tramo, s.porId)
  const antes = control.saldos || { [control.moneda]: control.saldo }
  const diferencias = [...new Set([...Object.keys(antes), ...Object.keys(ahora)])]
    .map(mo => ({ moneda: mo, antes: antes[mo] ?? null, ahora: ahora[mo] ?? null }))
    .map(d => ({ ...d, dif: d.antes != null && d.ahora != null ? r2(d.ahora - d.antes) : null }))
    .filter(d => d.dif == null ? true : Math.abs(d.dif) >= 0.01)
  const huellaIgual = huellaDe(tramo, cuenta.id) === control.huella
  const marcaBorrada = idx < 0
  const afectado = !huellaIgual || diferencias.length > 0 || marcaBorrada
  // lo que se cargó o tocó DESPUÉS del control: las causas posibles
  const marcado = Number(control.marcadoEn) || 0
  const tocadoDespues = (c) => {
    const creado = ms(c.creadoEn), tocado = Math.max(creado, ms(c.actualizadoEn))
    return tocado > marcado ? (creado > marcado ? 'nuevo' : 'editado') : null
  }
  const conTipo = (c) => { const tipo = tocadoDespues(c); return tipo ? { mov: c, tipo } : null }
  // v2.981.0: con la huella por día se señala SOLO lo de los días que cambiaron
  const antesDias = afectado ? leerDias(control.dias) : null
  let dias = []
  let cambios = []
  if (afectado && antesDias) {
    const ahoraDias = diasDe(tramo, cuenta.id)
    const vacio = { n: 0, s: 0, h: '' }
    dias = [...new Set([...Object.keys(antesDias), ...Object.keys(ahoraDias)])]
      .filter(f => { const a = antesDias[f] || vacio, b = ahoraDias[f] || vacio; return a.n !== b.n || a.h !== b.h || Math.abs(a.s - b.s) >= 0.01 })
      .sort((a, b) => b.localeCompare(a))
      .map(f => {
        const a = antesDias[f] || vacio, b = ahoraDias[f] || vacio
        const movimientos = tramo.filter(c => diaDe(c) === f).map(conTipo).filter(Boolean)
        const motivo = b.n > a.n ? (movimientos.some(x => x.tipo === 'nuevo') ? 'agregado' : 'entro')
          : b.n < a.n ? 'salio'
          : Math.abs(a.s - b.s) >= 0.01 ? 'importe' : 'cambio'
        return { fecha: f, antes: { n: a.n, s: a.s }, ahora: { n: b.n, s: b.s }, dif: r2(b.s - a.s), motivo, movimientos }
      })
    // lo que salió del tramo pero sigue en la cuenta (fecha u hora nueva): editado y ahora pendiente
    const movidos = dias.some(d => d.motivo === 'salio')
      ? s.enOrden.filter(c => !enTramo.has(c.id) && tocadoDespues(c) === 'editado').map(c => ({ mov: c, tipo: 'movido' }))
      : []
    const vistos = new Set()
    cambios = [...dias.flatMap(d => d.movimientos), ...movidos].filter(x => !vistos.has(x.mov.id) && vistos.add(x.mov.id))
    if (!dias.length && diferencias.length) dias = [{ fecha: null, motivo: 'base', dif: diferencias[0]?.dif ?? null, movimientos: [] }]
  } else if (afectado) {
    // un control de antes de la huella por día: todo lo tocado después, sin poder separar
    cambios = tramo.map(conTipo).filter(Boolean)
  }
  if (afectado && marcaBorrada) dias = [{ fecha: control.fecha || null, motivo: 'marca', dif: null, movimientos: [] }, ...dias]
  // lo que estaba en el tramo y ya no está (borrado, o pasado a otra fecha o cuenta)
  const nuevos = tramo.filter(c => tocadoDespues(c) === 'nuevo').length
  const salieron = afectado ? Math.max(0, (Number(control.cantidad) || 0) - (tramo.length - nuevos)) : 0
  return {
    // ⚠️ v3.7.0: ÍNTEGRO = la marca llega al ÚLTIMO movimiento. Tildar es
    // "este lo vi", no "el saldo coincide": con todo lo de después tildado pero
    // sin validar, sigue 'pendiente' (con `todoTildado`), nunca verde.
    estado: afectado ? 'afectado' : despues.length ? 'pendiente' : 'integro',
    todoTildado: !afectado && despues.length > 0 && sinTildar.length === 0,
    pendientes: contarRenglones(sinTildar),
    tildadosDespues: contarRenglones(despues) - contarRenglones(sinTildar),
    tildado,
    // afectado y TODO lo que lo causó ya tildado: falta volver a validar el saldo
    cambiosTildados: afectado && cambios.length > 0 && cambios.every(x => tildado(x.mov)),
    diferencias,
    cambios,
    dias,
    // cambió el tramo y no hay a quién señalar: se borró algo, o se fue a otra fecha o cuenta
    sinRastro: afectado && cambios.length === 0,
    salieron,
    marcaBorrada,
    cuadra: s.cuadra,
    enTramo: (c) => !!c && (enTramo.has(c.id) || (!enOrden.has(c.id) && compararConPosicion(c, pos) <= 0)),
  }
}

/** ¿Este movimiento (fecha/hora) cae ANTES del último control? Lo de la misma
 *  fecha y hora va después: se cargó más tarde. */
export function esAnteriorAlControl({ fecha, hora } = {}, control) {
  if (!control?.clave || !fecha) return false
  const clave = `${String(fecha).slice(0, 10)} ${hora || '00:00'}`
  return clave < control.clave
}

/** El renglón del historial: lo que pasó y con qué control. */
export function entradaDeHistorial({ accion, control = null, previo = null, uid, nombre, motivo = '', estadoPrevio = null }) {
  // v2.981.0: si el control que se reemplaza (o se quita) estaba afectado, qué
  // se había detectado queda escrito: el nuevo no borra esa trazabilidad
  const detectados = estadoPrevio?.estado === 'afectado'
    ? (estadoPrevio.dias || []).slice(0, 10).map(d => ({ fecha: d.fecha || null, motivo: d.motivo, dif: d.dif ?? null }))
    : null
  return {
    accion,                                  // 'marcar' | 'avanzar' | 'retroceder' | 'quitar'
    en: Date.now(),
    uid: uid || null, nombre: nombre || '',
    movId: control?.movId || previo?.movId || null,
    fecha: control?.fecha || previo?.fecha || null,
    hora: control?.hora ?? previo?.hora ?? null,
    saldo: control?.saldo ?? previo?.saldo ?? null,
    moneda: control?.moneda || previo?.moneda || null,
    desde: previo ? { movId: previo.movId, fecha: previo.fecha, hora: previo.hora || null, saldo: previo.saldo } : null,
    motivo,
    ...(detectados ? { previoAfectado: true, detectados } : {}),
  }
}

/** marcar / avanzar / retroceder / revalidar (el mismo movimiento) respecto del control anterior */
export function accionDeMarcar(nuevo, previo) {
  if (!previo?.clave) return 'marcar'
  if (nuevo.movId === previo.movId) return 'revalidar'
  const cmp = `${nuevo.clave}`.localeCompare(previo.clave) || (Number(nuevo.seg) || 0) - (Number(previo.seg) || 0)
  return cmp < 0 ? 'retroceder' : 'avanzar'
}

/** Lo que va a la base: sin el movimiento entero ni lo que se recalcula. */
export function controlParaGuardar(punto, { uid, nombre }) {
  const guardar = { ...punto }
  ;['mov', 'pendientes', 'dudoso', 'error'].forEach(k => delete guardar[k])
  // `estado` es el del registro ('activo'); si está íntegro o afectado se calcula
  // al mirar (`estadoDelControl`): guardado, quedaría viejo con el primer cambio.
  return { ...guardar, id: `${punto.movId}-${Date.now().toString(36)}`, estado: 'activo',
           uid: uid || null, nombre: nombre || '', marcadoEn: Date.now(), dudoso: !!punto.dudoso }
}

// ─── Cómo se dice ───────────────────────────────────────────────────────────

/** "3/11" o "3/11/25" si es de otro año que `hoy` */
export function fechaCortaControl(fecha, hoy = new Date()) {
  const f = String(fecha || '')
  if (f.length < 10) return ''
  const [a, m, d] = f.slice(0, 10).split('-').map(Number)
  return a === hoy.getFullYear() ? `${d}/${m}` : `${d}/${m}/${String(a).slice(2)}`
}

/** "hoy" · "ayer" · "hace 3 días" · "hace 2 meses" (por días de calendario) */
export function haceCuanto(msMarca, ahora = Date.now()) {
  if (!msMarca) return ''
  const dia = (t) => { const x = new Date(t); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) }
  const dias = Math.round((dia(ahora) - dia(msMarca)) / 86400000)
  if (dias <= 0) return 'hoy'
  if (dias === 1) return 'ayer'
  if (dias < 60) return `hace ${dias} días`
  return `hace ${Math.round(dias / 30)} meses`
}

const primerNombre = (n) => String(n || '').trim().split(/\s+/)[0] || ''

export const ICONO_ACCION_CONTROL = { marcar: '✅', avanzar: '⏩', retroceder: '⏪', revalidar: '🔁', quitar: '🗑️' }
export const TEXTO_ACCION_CONTROL = {
  marcar: 'Marcó el control', avanzar: 'Avanzó el control', retroceder: 'Movió el control para atrás',
  revalidar: 'Volvió a validar el control', quitar: 'Quitó el control',
}

/**
 * Lo que dice el resumen de arriba de la cuenta: `{ titulo, detalle }`.
 * Verde solo si está íntegro; con pendientes, ámbar; afectado, naranja.
 * `fmtSaldo` (opcional) dice el saldo validado en el detalle.
 */
export function textoDelControl(estado, control, { ahora = Date.now(), hoy = new Date(ahora), fmtSaldo = null } = {}) {
  const e = estado?.estado || 'sinControl'
  if (e === 'sinControl' || !control) {
    return { titulo: '⚪ Todavía no realizaste un control en esta cuenta.',
             detalle: 'Abrí el último movimiento que coincide con el banco y tocá ✅ Marcar como revisado hasta acá.' }
  }
  const hasta = `Revisado hasta el ${fechaCortaControl(control.fecha, hoy)}`
  const saldo = fmtSaldo && control.saldo != null ? fmtSaldo(control.saldo, control.moneda) : null
  const quien = [primerNombre(control.nombre) && `por ${primerNombre(control.nombre)}`, haceCuanto(control.marcadoEn, ahora)]
  if (e === 'afectado') {
    return { titulo: '🟠 Control afectado',
             detalle: [hasta, ...quien, estado.cambiosTildados
               ? 'lo que cambió ya está tildado: revalidá el control'
               : 'cambió algo de lo revisado'].filter(Boolean).join(' · ') }
  }
  const pend = estado.pendientes || 0
  const tild = estado.tildadosDespues || 0
  return {
    titulo: pend ? `🟡 ${pend} ${pend === 1 ? 'movimiento pendiente' : 'movimientos pendientes'}`
      : estado.todoTildado ? '🟡 Todo tildado · falta validar el saldo' : '🟢 Control íntegro',
    detalle: [`✅ ${hasta}`, tild && `✓ ${tild} ${tild === 1 ? 'tildado' : 'tildados'} después`,
              saldo && `saldo validado ${saldo}`, ...quien].filter(Boolean).join(' · '),
  }
}

/** Cuando no queda nada por revisar. */
export const TEXTO_SIN_PENDIENTES = '✅ Esta cuenta está revisada hasta el último movimiento registrado.'

/** El chip de la cuenta en la lista de Cuentas. */
export function indicadorDeLista(estado) {
  const e = estado?.estado || 'sinControl'
  const n = estado?.pendientes || 0
  if (e === 'afectado') return { estado: e, texto: '🟠 Control afectado · Revisar cambios' }
  if (e === 'pendiente' && estado.todoTildado) return { estado: e, texto: '🟡 Todo tildado · falta validar el saldo' }
  if (e === 'pendiente') return { estado: e, texto: `🟡 ${n} ${n === 1 ? 'movimiento' : 'movimientos'} sin revisar` }
  if (e === 'integro') return { estado: e, texto: '🟢 Control íntegro · 0 pendientes' }
  return { estado: 'sinControl', texto: '⚪ Sin control registrado' }
}
