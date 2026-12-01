// src/utils/chequeoBanco.js
//
// v2.960.0: ✅ CHEQUEO CON EL BANCO.
//
// "Tengo que agarrar la app del banco y mi aplicación y ver si esto ya está,
// esto ya está… la idea es tener la lista de los movimientos del mes y hacer
// un checklist."
//
// Es una NOTA de quien revisa, como el punteo del resumen de la tarjeta: vive en
// la cuenta, por mes, y no toca ningún movimiento.
//
//   cuenta.chequeoBanco = { 'YYYY-MM': [clave, …] }
//
// La clave es la del RENGLÓN de la lista de la cuenta: el id del movimiento, o
// `ticket:…` para un pago dividido en categorías (el banco lo muestra como UNO).
// Un tilde de un movimiento que después se borró no cuenta (`estadoDelChequeo`
// mira solo los renglones que existen).

import { sinAcentos } from './textoPlano'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** Las claves tildadas de un mes, sin repetidos. */
export function chequeoDelMes(cuenta, mes) {
  const lista = cuenta?.chequeoBanco?.[mes]
  return [...new Set(Array.isArray(lista) ? lista.filter(Boolean).map(String) : [])]
}

/** La lista con una clave puesta o sacada. */
export function conTilde(lista = [], clave, tildado) {
  const s = new Set(lista || [])
  if (tildado) s.add(String(clave)); else s.delete(String(clave))
  return [...s]
}

/** La lista con varias claves puestas o sacadas (un día entero). */
export function conTildes(lista = [], claves = [], tildado) {
  const s = new Set(lista || [])
  ;(claves || []).forEach(k => (tildado ? s.add(String(k)) : s.delete(String(k))))
  return [...s]
}

/**
 * Cómo va el chequeo de los renglones del mes. `_impacto` es lo que el
 * movimiento movió en ESTA cuenta (+ entra, − sale), el mismo número del renglón.
 * @returns { total, hechos, faltan, entraSinChequear, saleSinChequear, completo }
 */
export function estadoDelChequeo(filas = [], tildados = []) {
  const t = new Set(tildados || [])
  let hechos = 0, entra = 0, sale = 0
  ;(filas || []).forEach(f => {
    if (t.has(String(f.id))) { hechos += 1; return }
    const imp = num(f._impacto)
    if (imp > 0) entra += imp; else sale += -imp
  })
  const total = (filas || []).length
  return { total, hechos, faltan: total - hechos, entraSinChequear: r2(entra), saleSinChequear: r2(sale),
           completo: total > 0 && hechos === total }
}

/**
 * El saldo que dice el banco contra el de la app. Positivo = el banco tiene MÁS
 * (falta cargar un ingreso, o sobra un gasto); negativo = tiene menos.
 * null si no se escribió un número.
 */
export function diferenciaConElBanco(saldoBanco, saldoApp) {
  if (saldoBanco === null || saldoBanco === undefined || saldoBanco === '' || !Number.isFinite(Number(saldoBanco))) return null
  const dif = r2(num(saldoBanco) - num(saldoApp))
  return { dif, coincide: Math.abs(dif) < 0.01 }
}

/** El filtro de la lista: todos / sin chequear / chequeados. */
export const FILTROS_CHEQUEO = [
  { id: 'todos', label: 'Todos' },
  { id: 'faltan', label: 'Sin chequear' },
  { id: 'hechos', label: 'Chequeados' },
]

export function pasaFiltroChequeo(fila, tildados, filtro) {
  const hecho = new Set(tildados || []).has(String(fila?.id))
  if (filtro === 'faltan') return !hecho
  if (filtro === 'hechos') return hecho
  return true
}

/**
 * v2.961.0: 🔎 buscar en el chequeo por NOMBRE o por MONTO. Con números, un
 * renglón entra si su monto (sin signo) contiene esos dígitos: "19500",
 * "19.500" y "19.500,00" encuentran $ 19.500,00, y "195" también (mientras se
 * escribe). Con letras, busca en el nombre, el concepto y el tipo, sin acentos
 * ni mayúsculas. Vacío deja pasar todo.
 */
export function pasaBusquedaChequeo(fila, texto, { nombre = '', tipo = '' } = {}) {
  const q = String(texto || '').trim()
  if (!q) return true
  const soloNumero = /^[\d.,\s$-]+$/.test(q)
  if (soloNumero) {
    const dq = q.replace(/[^\d]/g, '')
    if (!dq) return true
    const m = Math.abs(num(fila?._impacto))
    const entero = String(Math.trunc(m))
    const conCentavos = (Math.round(m * 100)).toString()
    // "19.500,00" trae los centavos: se compara contra el monto con centavos
    return entero.includes(dq) || conCentavos.includes(dq)
  }
  const pq = sinAcentos(q)
  return [nombre, tipo, fila?.concepto, fila?.receptor, fila?.emisor, fila?.nombre_real]
    .some(s => sinAcentos(s).includes(pq))
}

const n2 = (v) => (Number(v) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const conMoneda = (monto, moneda) => `${moneda && moneda !== 'ARS' ? `${moneda} ` : '$ '}${n2(monto)}`

/**
 * v2.965.0: 📋 lo que dice cada renglón del chequeo, para reconocerlo contra el
 * banco sin abrir la ficha: de dónde vino o a dónde fue la plata (la cuenta
 * propia de la otra punta, con su dueño, o la persona / comercio), el cambio de
 * moneda, la categoría, el concepto, las cuotas, las partes de un ticket y el
 * n° de operación. Solo lee lo que ya tiene el movimiento.
 *
 * @param f       el renglón (con `_impacto` en ESTA cuenta y, si es un ticket, `_ticket`)
 * @param ctx     { cuentaId, cuentas, categorias, miembrosInfo }
 * @returns [{ id, icono, rotulo, texto }]
 */
export function detalleDeChequeo(f, { cuentaId = null, cuentas = [], categorias = [], miembrosInfo = {} } = {}) {
  if (!f) return []
  const out = []
  const cuentaDe = (id) => (id ? (cuentas || []).find(c => c.id === id) : null)
  const dueno = (c) => (c?.propietario && miembrosInfo?.[c.propietario]?.nombre) || ''
  const nombreCuenta = (c) => `${c.nombre}${dueno(c) && !String(c.nombre).includes(dueno(c).split(' ')[0]) ? ` (${dueno(c)})` : ''}`
  const base = f._ticket?.partes?.[0] || f
  const entra = num(f._impacto) > 0

  // 1) la otra punta
  if (f.cambio_id) {
    out.push({ id: 'punta', icono: '💱', rotulo: 'Cambio', texto: 'en la misma cuenta' })
  } else if (entra) {
    const otra = base.cuenta_origen_id && base.cuenta_origen_id !== cuentaId ? cuentaDe(base.cuenta_origen_id) : null
    const texto = otra ? `tu cuenta ${nombreCuenta(otra)}`
      : f.rendimiento ? (/cashback/i.test(`${f.receptor || ''} ${f.tipo_personalizado || ''} ${f.rendimiento_clase || ''}`) ? 'cashback de la cuenta' : 'rendimiento de la cuenta')
      : [String(base.emisor || base.nombre_real || '').trim(), base.banco_origen].filter(Boolean).join(' · ')
    if (texto) out.push({ id: 'punta', icono: '⬅️', rotulo: 'Vino de', texto })
  } else {
    const otra = base.cuenta_destino_id && base.cuenta_destino_id !== cuentaId ? cuentaDe(base.cuenta_destino_id) : null
    const texto = otra
      ? (otra.tipo === 'tarjeta_credito' ? `el resumen de ${nombreCuenta(otra)}` : `tu cuenta ${nombreCuenta(otra)}`)
      : [String(base.nombre_real || base.receptor || base.comercio || '').trim(), base.banco_destino].filter(Boolean).join(' · ')
    if (texto) out.push({ id: 'punta', icono: '➡️', rotulo: 'Fue a', texto })
  }

  // 2) cambio de moneda: lo que salió y lo que entró, con el precio
  const otraMoneda = base.moneda_destino && base.moneda_destino !== (base.moneda || 'ARS') && num(base.monto_destino) > 0
  if (otraMoneda) {
    const precio = num(base.precio_dolar) > 0 ? ` · a $ ${n2(base.precio_dolar)}` : ''
    out.push({ id: 'cambio', icono: '💱', rotulo: 'Cambio',
               texto: `${conMoneda(base.monto, base.moneda)} → ${conMoneda(base.monto_destino, base.moneda_destino)}${precio}` })
  } else if (base.moneda_origen && num(base.monto_origen) > 0 && base.moneda_origen !== (base.moneda || 'ARS')) {
    out.push({ id: 'cambio', icono: '💱', rotulo: 'Cambio',
               texto: `${conMoneda(base.monto_origen, base.moneda_origen)} → ${conMoneda(base.monto, base.moneda)}` })
  }

  // 3) categoría (un ticket: las de sus partes)
  const cat = (v) => (categorias || []).find(c => c.value === v)
  if (f._ticket?.partes?.length) {
    const partes = f._ticket.partes.map(p => {
      const c = cat(p.categoria)
      return `${c ? `${c.icono || ''} ${c.label}`.trim() : (p.categoria || 'sin categoría')} ${conMoneda(p.monto, p.moneda)}`
    })
    out.push({ id: 'partes', icono: '🧾', rotulo: `${partes.length} partes`, texto: partes.join(' · ') })
  } else if (f.categoria) {
    const c = cat(f.categoria)
    out.push({ id: 'categoria', icono: '🏷️', rotulo: 'Categoría', texto: c ? `${c.icono || ''} ${c.label}`.trim() : f.categoria })
  }

  // 4) concepto, si dice algo más que el nombre
  const concepto = String(base.concepto || '').trim()
  const nombre = String(base.nombre_real || (entra ? base.emisor : base.receptor) || '').trim()
  if (concepto && sinAcentos(concepto) !== sinAcentos(nombre)) out.push({ id: 'concepto', icono: '💬', rotulo: 'Concepto', texto: concepto })

  // 5) cuotas
  if (base.tipo === 'pago_tarjeta' && num(base.cuotas) > 1) {
    out.push({ id: 'cuotas', icono: '💳', rotulo: 'Cuotas', texto: `${base.cuotas} cuotas de ${conMoneda(num(base.monto) / num(base.cuotas), base.moneda)}` })
  }

  // 6) n° de operación (lo que más rápido se busca en la app del banco)
  const op = base.numero_operacion || base.numero_transaccion || base.coelsa_id
  if (op) out.push({ id: 'operacion', icono: '#️⃣', rotulo: 'Operación', texto: String(op) })
  return out
}
