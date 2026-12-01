// src/utils/divisionCategorias.js
//
// v2.866.0: ✂️ UN PAGO PARA DOS COSAS.
//
// "Compramos dos pizzas para comer anoche y un sándwich de miga triple. Cargué
// $16.000 y me gustaría que abajo diga $8.000 van para tal categoría y $8.000
// para tal otra, cada una con su finalidad."
//
// ⚠️ NO ES UN MOVIMIENTO CON DOS CATEGORÍAS: SON DOS MOVIMIENTOS ATADOS.
//
// Igual que el pago entre dos cuentas (`pagoDividido.js`). Casi cien archivos
// leen `c.categoria` y `c.finalidad` en singular —Categorías, Topes, Bloques,
// Mes a mes, Informes, Centinela, Decidir…—: una lista de partes adentro de un
// movimiento la verían todas como UNA categoría con el total entero. Dos
// movimientos, cada uno con SU importe, SU categoría y SU finalidad, los cuenta
// bien cada pantalla sin que ninguna tenga que aprender nada nuevo.
//
// Las patas salen de la MISMA cuenta, el mismo día y del mismo comercio: el
// saldo baja lo mismo que con un solo movimiento, porque los importes son
// PARTES del total, no copias. Las ata `division_id`.
//
// Todo es PURO: acá se valida y se arman los movimientos; la pantalla los
// guarda.
import { formatMonto } from './dinero'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

// Más de cuatro cosas distintas en un mismo pago ya es un ticket: para eso
// está la carga por foto, que lee renglón por renglón.
export const MAX_PARTES_DIVISION = 4

/** Un id para atar las partes de un mismo pago. */
export const nuevaDivisionId = () =>
  `dv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

export const parteDivisionVacia = (extra = {}) => ({ monto: '', categoria: '', finalidad: '', concepto: '', ...extra })

/**
 * Las dos partes de arranque. La primera hereda lo que ya estaba elegido
 * arriba (categoría y finalidad), para no hacer elegirlo dos veces.
 */
export const partesDivisionIniciales = ({ categoria = '', finalidad = '', concepto = '' } = {}) => [
  parteDivisionVacia({ categoria: categoria && categoria !== 'otro' ? categoria : '', finalidad: finalidad || '',
                       concepto: concepto || '' }),
  parteDivisionVacia(),
]

/**
 * ⚠️ ¿LAS PARTES SUMAN EL TOTAL?
 *
 * Exacto, y no se ajusta solo: completar sola la última parte esconde
 * justamente el error de haber escrito mal una de las anteriores. Se toleran
 * diferencias de menos de un centavo (punto flotante, no plata).
 *
 * Dos partes con la MISMA categoría y la MISMA finalidad no son una división:
 * es un solo gasto escrito en dos renglones.
 *
 * @returns { ok, suma, resto, error }  `resto` = lo que falta (negativo si sobra)
 */
export function validarDivision(total, partes = []) {
  const t = r2(total)
  const lista = Array.isArray(partes) ? partes : []
  const suma = r2(lista.reduce((s, p) => s + num(p?.monto), 0))
  const resto = r2(t - suma)
  const mal = (error) => ({ ok: false, suma, resto, error })

  if (t <= 0) return mal('Poné primero el monto total del gasto.')
  if (lista.length < 2) return mal('Para dividirlo hacen falta al menos dos partes.')
  if (lista.length > MAX_PARTES_DIVISION) return mal(`Como mucho ${MAX_PARTES_DIVISION} partes.`)
  const sinCat = lista.findIndex(p => !p?.categoria)
  if (sinCat >= 0) return mal(`Elegí la categoría de la parte ${sinCat + 1}.`)
  const sinMonto = lista.findIndex(p => !(num(p?.monto) > 0))
  if (sinMonto >= 0) return mal(`Poné cuánto fue la parte ${sinMonto + 1}.`)
  const vistas = new Map()
  for (let i = 0; i < lista.length; i++) {
    const k = `${lista[i].categoria}|${lista[i].finalidad || ''}`
    if (vistas.has(k)) {
      return mal(`Las partes ${vistas.get(k) + 1} y ${i + 1} tienen la misma categoría y finalidad: es un solo gasto, juntalas.`)
    }
    vistas.set(k, i)
  }
  if (Math.abs(resto) >= 0.01) return { ok: false, suma, resto, error: null }
  return { ok: true, suma, resto: 0, error: null }
}

/** Lo que falta para el total sin contar la parte `salteando` (nunca negativo). */
export function restoDeDivision(total, partes = [], salteando = -1) {
  const otras = (Array.isArray(partes) ? partes : [])
    .filter((_, i) => i !== salteando)
    .reduce((s, p) => s + num(p?.monto), 0)
  return r2(Math.max(0, num(total) - otras))
}

/**
 * Las partes que propone una COMPRA MIXTA leída de un ticket (v2.742.0): el
 * resolvedor ya separó los productos por categoría con su importe y su
 * finalidad. Solo se proponen si suman el total; si no, se arranca de cero
 * (ofrecer importes que no cierran sería pedir que se los corrija a ciegas).
 */
export function partesDesdeCompraMixta(total, mixta = []) {
  const ps = (Array.isArray(mixta) ? mixta : []).filter(p => p?.categoria && num(p.importe) > 0)
  if (ps.length < 2 || ps.length > MAX_PARTES_DIVISION) return null
  const suma = r2(ps.reduce((s, p) => s + num(p.importe), 0))
  if (Math.abs(suma - r2(total)) >= 0.01) return null
  return ps.map(p => parteDivisionVacia({
    monto: String(r2(p.importe)), categoria: p.categoria, finalidad: p.finalidad || '',
    concepto: (p.items || []).slice(0, 3).join(', '),
  }))
}

/**
 * ⚠️ LOS MOVIMIENTOS QUE SE GUARDAN. Cada pata es el movimiento base ENTERO
 * (cuenta, fecha, comercio, tipo, cuotas) con SU importe, SU categoría y SU
 * finalidad. El "¿qué fue?" de la parte es su concepto (el general no se hereda).
 *
 * Lo que dependía del importe total no puede quedar copiado en cada pata:
 * el desglose del comprobante, los ítems del ticket y las partes de la compra
 * mixta describen el pago ENTERO, y repetidos en cada una sumarían de más.
 * Quedan en la primera, que es la que lleva el archivo. El importe de la
 * cuota del papel no queda en ninguna: con él, una parte "costaría" lo que
 * cuesta la cuota entera (situaciones.js saca el costo de ahí).
 */
const DEL_TOTAL = ['desglose', 'items', 'compra_mixta', 'compra_mixta_partes']
const DE_LA_CUOTA = ['importe_cuota', 'monto_cuota']

export function patasDeDivision(base, partes = [], { id = nuevaDivisionId() } = {}) {
  const lista = (Array.isArray(partes) ? partes : []).filter(Boolean)
  const total = r2(lista.reduce((s, p) => s + num(p.monto), 0))
  return lista.map((p, i) => {
    const pata = {
      ...base,
      monto: r2(p.monto),
      categoria: p.categoria,
      division_id: id,
      division_parte: i + 1,
      division_partes: lista.length,
      division_total: total,
    }
    if (p.finalidad) pata.finalidad = p.finalidad
    else delete pata.finalidad
    // v2.867.0: dividido, el concepto general no se pregunta: cada parte
    // lleva el SUYO (o ninguno). Heredar el de arriba le pondría "2 pizzas"
    // al sándwich.
    const concepto = String(p.concepto || '').trim()
    if (concepto) pata.concepto = concepto
    else delete pata.concepto
    DE_LA_CUOTA.forEach(k => { delete pata[k] })
    if (i > 0) {
      DEL_TOTAL.forEach(k => { delete pata[k] })
      // el archivo es UNO: lo lleva la primera parte
      pata.archivoURL = null; pata.storagePath = null
    }
    return pata
  })
}

/**
 * ⚠️ EL PAGO ENTERO, DESDE CUALQUIERA DE SUS PARTES. Abrir la de $8.000 sin
 * decir que es la mitad de un pago de $16.000 no se entiende ni se audita.
 * @returns { id, partes, total, cuantas, esperadas, completa, estaEs } o null
 */
export function armarDivision(comp, comprobantes = []) {
  const id = comp?.division_id
  if (!id) return null
  const partes = (Array.isArray(comprobantes) ? comprobantes : []).filter(c => c?.division_id === id)
  if (!partes.some(c => c.id === comp.id)) partes.push(comp)
  const ordenadas = [...partes].sort((a, b) => num(a.division_parte) - num(b.division_parte))
  const esperadas = num(comp.division_partes) || ordenadas.length
  return {
    id,
    partes: ordenadas,
    total: r2(ordenadas.reduce((s, c) => s + num(c.monto), 0)),
    cuantas: ordenadas.length,
    esperadas,
    // falta una parte: se borró a mano. Se dice en vez de mostrar otro total.
    completa: ordenadas.length >= esperadas,
    estaEs: num(comp.division_parte) || 0,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.869.0: 🧾 UN TICKET, AUNQUE SEAN VARIOS MOVIMIENTOS.
//
// Por dentro siguen siendo N movimientos (así cada pantalla cuenta cada parte
// en su categoría sin aprender nada). Lo que cambia es cómo se VEN y se
// EDITAN: un renglón en la lista, una ficha con el reparto, y lo que es del
// pago entero (cuándo, de dónde, con qué, a quién) se cambia en todas juntas.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Lo que es del PAGO, no de la parte: si cambia en una, cambia en todas. Lo
 * demás —importe, categoría, finalidad, concepto, comportamiento— es de cada
 * parte y no se toca.
 */
export const CAMPOS_DEL_TICKET = [
  'fecha', 'fecha_real', 'imputado_a_mes', 'hora',
  'tipo', 'via_qr', 'medio_pago', 'cuotas', 'moneda', 'plataforma', 'interna',
  'cuenta_origen_id', 'cuenta_destino_id', 'banco_origen', 'banco_destino',
  'emisor', 'alias_emisor', 'cbu_origen', 'cuit_cuil_origen',
  'receptor', 'alias_receptor', 'cbu_destino', 'cuit_cuil_destino',
  'comercio', 'nombre_real', 'nombre_detectado', 'entidad_id', 'entidad_tipo',
  'numero_operacion', 'numero_transaccion',
  // lo que el banco hace con la COMPRA entera: dónde cae, qué cuotas cobró, si
  // ya se controló contra el papel
  'pasa_al_siguiente', 'vuelve_al_anterior', 'cuotas_pagas', 'cuotas_salteadas', 'cuotas_reubicadas',
  'plan_z', 'plan_z_en', 'controlado',
]

const igual = (a, b) => {
  if (a && b && typeof a === 'object') return JSON.stringify(a) === JSON.stringify(b)
  return (a ?? null) === (b ?? null) || (a ?? '') === (b ?? '')
}

/** De lo que cambió en una parte, lo que hay que llevar a las otras. */
export function cambiosDelTicket(antes = {}, despues = {}) {
  const out = {}
  CAMPOS_DEL_TICKET.forEach(k => {
    if (k in despues && !igual(antes[k], despues[k])) out[k] = despues[k] ?? null
  })
  return out
}

/**
 * Las filas de una lista de movimientos, con cada ticket en UN renglón: el de
 * su primera parte visible, con el total de las partes que se ven. Si por un
 * filtro se ve una sola parte, queda suelta (con su número de parte).
 * @returns [comp | { ...primera, id: 'ticket:…', monto, _ticket: { id, partes, total } }]
 */
export function filasConTickets(lista = []) {
  const porTicket = new Map()
  ;(lista || []).forEach(c => {
    if (!c?.division_id) return
    if (!porTicket.has(c.division_id)) porTicket.set(c.division_id, [])
    porTicket.get(c.division_id).push(c)
  })
  const puestos = new Set()
  const out = []
  ;(lista || []).forEach(c => {
    const partes = c?.division_id ? porTicket.get(c.division_id) : null
    if (!partes || partes.length < 2) { out.push(c); return }
    if (puestos.has(c.division_id)) return
    puestos.add(c.division_id)
    const ordenadas = [...partes].sort((a, b) => num(a.division_parte) - num(b.division_parte))
    const total = r2(ordenadas.reduce((s, p) => s + num(p.monto), 0))
    out.push({
      ...ordenadas[0],
      id: `ticket:${c.division_id}`,
      monto: total,
      _ticket: { id: c.division_id, partes: ordenadas, total, primera: ordenadas[0] },
    })
  })
  return out
}

/** Las partes de un ticket guardado, para editarlas con el mismo bloque de la carga. */
export const partesParaEditar = (division) => (division?.partes || []).map(p => parteDivisionVacia({
  id: p.id, monto: String(r2(p.monto)), categoria: p.categoria || '', finalidad: p.finalidad || '',
  concepto: p.concepto || '',
}))

const numeracion = (n, i, total) => ({ division_parte: i + 1, division_partes: n, division_total: total })

/**
 * ✏️ CAMBIAR EL REPARTO de un ticket guardado. Cada parte que ya existía se
 * actualiza, una nueva se crea con los datos del pago y una que se sacó se
 * borra.
 * v2.890.0: `total` (opcional) corrige el importe del TICKET: "pagué $48.900,
 * no $26.100". Corregirlo en una parte suelta descuadraba el reparto; acá se
 * cambia el total y las partes tienen que sumarlo.
 * @returns { ok, error, total, actualizar: [{id, cambios}], crear: [pata], borrar: [id] }
 */
export function planDeReparto(division, nuevas = [], { total: totalNuevo } = {}) {
  const total = num(totalNuevo) > 0 ? r2(totalNuevo) : division?.total
  const v = validarDivision(total, nuevas)
  const plata = (n) => formatMonto(n, division?.partes?.[0]?.moneda || 'ARS')
  if (!v.ok) return { ok: false, error: v.error || (v.resto > 0 ? `Faltan ${plata(v.resto)} por repartir.` : `Te pasaste por ${plata(-v.resto)}.`), actualizar: [], crear: [], borrar: [] }
  const viejas = division.partes || []
  const base = viejas[0] || {}
  const quedan = new Set(nuevas.map(p => p.id).filter(Boolean))
  const n = nuevas.length
  const actualizar = []
  const crear = []
  nuevas.forEach((p, i) => {
    const propia = {
      monto: r2(p.monto), categoria: p.categoria, finalidad: p.finalidad || null,
      concepto: String(p.concepto || '').trim() || null, ...numeracion(n, i, total),
    }
    if (p.id && viejas.some(x => x.id === p.id)) actualizar.push({ id: p.id, cambios: propia })
    else {
      const [pata] = patasDeDivision(base, [p], { id: division.id })
      const { id: _id, creadoEn: _c, actualizadoEn: _a, creadoPor: _p, creadoPorInfo: _pi, ...limpia } = pata
      // lo del pago entero (archivo, ítems, desglose) ya lo tiene la primera
      DEL_TOTAL.forEach(k => { delete limpia[k] })
      crear.push({ ...limpia, ...propia, archivoURL: null, storagePath: null })
    }
  })
  const borrar = viejas.filter(x => !quedan.has(x.id)).map(x => x.id)
  return { ok: true, error: null, total, actualizar, crear, borrar }
}

/**
 * 🔗 JUNTAR un ticket en UN movimiento: la primera parte queda con el total y
 * la categoría/finalidad elegidas; las otras se borran.
 */
export function planDeJuntar(division, { categoria, finalidad = null, concepto = null } = {}) {
  const [primera, ...resto] = division?.partes || []
  if (!primera || !categoria) return null
  return {
    actualizar: [{ id: primera.id, cambios: {
      monto: division.total, categoria, finalidad: finalidad || null,
      concepto: concepto ?? (division.partes.map(p => p.concepto).filter(Boolean).join(' + ') || null),
      division_id: null, division_parte: null, division_partes: null, division_total: null,
    } }],
    borrar: resto.map(p => p.id),
  }
}

/**
 * 💳 Para comparar contra el BANCO, un ticket es UNA compra: el resumen trae
 * un renglón de $16.000, no dos de $8.000. Cada ticket pasa a un solo gasto
 * con el total (y el id de su primera parte, para las decisiones); `_partesIds`
 * dice a qué movimientos hay que escribirles lo que se decida ("controlado").
 * Lo demás queda igual, así que las sumas del resumen no cambian.
 */
export function ticketsComoUnaCompra(lista = []) {
  return filasConTickets(lista).map(f => {
    if (!f._ticket) return f
    const { _ticket, ...resto } = f
    return {
      ...resto,
      id: _ticket.primera.id,
      controlado: _ticket.partes.every(p => p.controlado),
      _partesIds: _ticket.partes.map(p => p.id),
    }
  })
}

/**
 * 💳 Las cuotas de un resumen como las lista el banco: las de un ticket (misma
 * compra, misma cuota k) van en UN renglón con la suma. El renglón queda con
 * la primera parte (su clave de punteo es la de siempre) y `_partes` dice
 * cuántas son. El total del resumen no cambia.
 */
export function cuotasComoElBanco(cuotas = []) {
  const juntas = new Map()
  const out = []
  ;(cuotas || []).forEach(q => {
    const id = q?.comp?.division_id
    if (!id) { out.push(q); return }
    const k = `${id}|${q.k}`
    const ya = juntas.get(k)
    if (!ya) {
      const fila = { ...q, _partes: 1, _conceptos: [q.comp.concepto].filter(Boolean) }
      juntas.set(k, fila)
      out.push(fila)
      return
    }
    ya.montoCuota = r2(ya.montoCuota + num(q.montoCuota))
    ya._partes += 1
    if (q.comp.concepto) ya._conceptos.push(q.comp.concepto)
    // queda la parte 1 como "la compra" (clave de punteo, abrir la ficha)
    if (num(q.comp.division_parte) < num(ya.comp.division_parte)) ya.comp = q.comp
  })
  return out
}
