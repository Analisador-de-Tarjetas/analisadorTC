// src/utils/identidad.js
//
// ─── v2.808.0: EL MAESTRO DE IDENTIDADES ───
//
// La agenda (contactos + comercios) es el lugar donde el hogar dice QUIÉN es
// cada nombre que aparece en un movimiento. Hasta acá ese "quién" lo resolvían
// siete lugares con siete reglas distintas (exacto en la lista de contactos,
// parcial en el detalle, con variantes en comercios, sin variantes en
// contactos…), y el mismo nombre podía ser alguien en una pantalla y nadie en
// otra. Esto es UNA sola manera de contestarlo, pura, y las pantallas piden.
//
// Tres ideas que no se negocian:
//
//  1. NOMBRE DETECTADO ≠ IDENTIDAD. Lo que trajo el banco ("MERPAGO*EKOMARKET
//     SA") se guarda tal cual y nunca se pisa; la identidad ("Eko Market") es
//     una relación aparte. Asociar cambia la relación, nunca importe, fecha,
//     cuenta, concepto, categoría ni finalidad (`asociarIdentidad`).
//
//  2. LO PARCIAL NO ASOCIA SOLO. Un `includes()` une a "Pablo Montilla" con
//     "Pablo Montilla Construcciones", que son dos personas distintas. Todo lo
//     que no es exacto (o un dato fuerte: CBU, CUIT) sale como POSIBLE
//     COINCIDENCIA, con `needsConfirmation`, y sin `entityId`: el que lo quiera
//     usar tiene que preguntar.
//
//  3. SE APRENDE SOLO CON UN SÍ. Una sugerencia no escribe nada. Cuando el
//     usuario confirma, el nombre detectado pasa a ser una VARIANTE de la
//     identidad (`agregarVariante`), y la próxima vez es exacto. Cuando dice
//     que no, queda anotado (`noEs`) para no volver a preguntar lo mismo.
//
// Una identidad es un documento de `contactos` o de `comercios` — no hay una
// colección nueva. Lo que cambia es que las dos tienen variantes y que el ROL
// (contacto, ingreso, comercio, servicio, recurrente) se deduce y no parte a
// nadie en dos (`determinarRol`).

// ─── Normalización ──────────────────────────────────────────────────────────

import { familiaDe, categoriaConContexto } from './categoriasDivididas' // v2.833.0
/** Para MOSTRAR: el nombre como vino, sin espacios de más. */
export function normalizarNombreEntidad(nombre) {
  return String(nombre ?? '').replace(/\s+/g, ' ').trim()
}

// Las pasarelas anteponen su nombre al del comercio ("MERPAGO*NATURGYNOA").
// Es la lista del conciliador de resúmenes, pero pidiendo un separador
// después: sin eso "Débora" perdía el "deb" y "MPF" el "mp".
const PASARELAS = /^(merpago|mercadopago|mercado pago|mpago|mp|modo|uala|dlo|dlocal|payu|smp|pedidosya|rappi|paypal|getnet|posnet|pago|compra|deb|debito|db)(\s*\*\s*|\s+)/
// "EKOMARKET SA", "COTO S.A.", "LA ANONIMA SAIC": la forma societaria no es el
// nombre. Solo al FINAL, para no comerse un "SA" del medio.
const SOCIETARIA = /(\s(s a|s r l|s a s|s a i c|sa|srl|sas|saic|saci|sacif|sacifi|sacifia|sh|ltda|inc|llc))+$/

/**
 * Para COMPARAR: minúsculas, sin acentos, sin pasarela adelante, sin forma
 * societaria al final, sin números sueltos (sucursal / terminal) ni puntuación.
 * "MERPAGO*EKOMARKET S.A. 3312" → "ekomarket". "Mamá" → "mama".
 */
export function normalizarClaveEntidad(nombre) {
  let s = String(nombre ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  for (let i = 0; i < 3; i++) {
    const antes = s
    s = s.replace(PASARELAS, '')
    if (s === antes) break
  }
  s = s.replace(/[^a-z0-9ñ]+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim()
  return s.replace(SOCIETARIA, '').trim()
}

/** La clave sin espacios: "EKO MARKET" y "EKOMARKET" son la misma. */
const compacta = (clave) => clave.replace(/ /g, '')
const digitos = (v) => String(v ?? '').replace(/\D/g, '')
const aliasBancario = (v) => String(v ?? '').trim().toLowerCase().replace(/^@/, '')

// ─── Confianza y roles ──────────────────────────────────────────────────────

export const CONFIANZA = Object.freeze({
  alta:  { id: 'alta',  emoji: '🟢', label: 'Alta' },
  media: { id: 'media', emoji: '🟡', label: 'Media' },
  baja:  { id: 'baja',  emoji: '🔴', label: 'Baja' },
})

/** Cómo se reconoció — lo que lee el usuario en "🔗 Nombres reconocidos". */
export const MOTIVOS = Object.freeze({
  asociado:     'Asociado a mano',
  cbu:          'Por CBU / CVU',
  cuit:         'Por CUIT',
  aliasBanco:   'Por alias bancario',
  variante:     'Nombre reconocido',
  alias:        'Por alias',
  nombre:       'Por nombre',
  normalizado:  'Mismo nombre escrito distinto',
  sucursal:     'Empieza igual (¿sucursal?)',
  contiene:     'Un nombre contiene al otro',
  sigla:        'Puede ser la sigla',
  abreviatura:  'Puede ser una abreviatura',
  parecido:     'Se escribe parecido',
  ambiguo:      'Coincide con más de una',
  nueva:        'Nueva identidad',
})

export const ROLES = Object.freeze({
  contacto:   { id: 'contacto',   emoji: '👤', label: 'Contacto' },
  ingreso:    { id: 'ingreso',    emoji: '💰', label: 'Ingreso' },
  comercio:   { id: 'comercio',   emoji: '🏪', label: 'Comercio' },
  servicio:   { id: 'servicio',   emoji: '🔧', label: 'Servicio' },
  recurrente: { id: 'recurrente', emoji: '🔄', label: 'Recurrente' },
})

// ─── El índice ──────────────────────────────────────────────────────────────

/** Todos los nombres con que se reconoce una identidad, con de dónde sale. */
export function nombresDeIdentidad(item) {
  const out = []
  if (item?.nombre) out.push({ nombre: item.nombre, via: 'nombre' })
  if (item?.alias) out.push({ nombre: item.alias, via: 'alias' })
  ;(item?.variantes || []).forEach(v => v && out.push({ nombre: v, via: 'variante' }))
  return out
}

const entidadDe = (tipo, item) => ({
  id: item.id, tipo, nombre: normalizarNombreEntidad(item.nombre || item.alias), item,
  archivada: item.archivada === true,
})

const cacheIndices = new WeakMap()

/**
 * Nombre / alias / variante / CBU / CUIT → identidad. Se arma UNA vez por
 * agenda (las listas de la escucha son arrays nuevos solo cuando cambian), así
 * que resolver mil movimientos no recorre mil veces la agenda.
 */
export function indiceDeIdentidades({ contactos = [], comercios = [] } = {}) {
  const porC = cacheIndices.get(contactos)
  const enCache = porC?.get(comercios)
  if (enCache) return enCache

  const exacto = new Map()     // clave → [{ ent, via }]
  const compacto = new Map()   // clave sin espacios → [{ ent, via }]
  const fuerte = { cbu: new Map(), cuit: new Map(), aliasBanco: new Map() }
  const entidades = []
  const porId = new Map()
  const meter = (mapa, k, v) => { if (!k) return; const l = mapa.get(k); l ? l.push(v) : mapa.set(k, [v]) }

  const cargar = (tipo, lista) => (lista || []).forEach(item => {
    if (!item?.id) return
    const ent = entidadDe(tipo, item)
    entidades.push(ent)
    porId.set(`${tipo}:${item.id}`, ent)
    if (!porId.has(item.id)) porId.set(item.id, ent)
    nombresDeIdentidad(item).forEach(({ nombre, via }) => {
      const k = normalizarClaveEntidad(nombre)
      meter(exacto, k, { ent, via })
      meter(compacto, compacta(k), { ent, via })
    })
    const cbu = digitos(item.cbu)
    if (cbu.length >= 10) meter(fuerte.cbu, cbu, { ent, via: 'cbu' })
    const cuit = digitos(item.cuit)
    if (cuit.length >= 8) meter(fuerte.cuit, cuit, { ent, via: 'cuit' })
    // el alias BANCARIO ("juan.perez.mp") identifica como un CBU
    const ab = aliasBancario(item.alias)
    if (ab.includes('.') && !ab.includes(' ')) meter(fuerte.aliasBanco, ab, { ent, via: 'aliasBanco' })
  })
  cargar('comercio', comercios)
  cargar('contacto', contactos)

  const indice = { entidades, porId, exacto, compacto, fuerte }
  if (!porC) cacheIndices.set(contactos, new WeakMap([[comercios, indice]]))
  else porC.set(comercios, indice)
  return indice
}

/** La identidad por id (acepta "comercio:abc" o "abc"). */
export function identidadPorId(indice, id, tipo) {
  if (!id || !indice) return null
  return indice.porId.get(tipo ? `${tipo}:${id}` : id) || indice.porId.get(id) || null
}

// ─── Búsqueda exacta ────────────────────────────────────────────────────────

const PRIORIDAD_VIA = { variante: 0, alias: 1, nombre: 2 }

/** Sin repetir la misma identidad (un nombre puede estar como nombre y variante). */
function unicas(hits) {
  const vistos = new Map()
  ;(hits || []).forEach(h => {
    const k = `${h.ent.tipo}:${h.ent.id}`
    const prev = vistos.get(k)
    if (!prev || PRIORIDAD_VIA[h.via] < PRIORIDAD_VIA[prev.via]) vistos.set(k, h)
  })
  return [...vistos.values()]
}

/** ¿Lo rechazó el usuario para esta identidad? ("No, no es esta") */
const rechazado = (ent, clave) => (ent.item.noEs || []).some(n => normalizarClaveEntidad(n) === clave)

/** Coincidencias EXACTAS por nombre, alias o variante (ya normalizados). */
export function buscarEntidadExacta(nombre, indice) {
  const k = normalizarClaveEntidad(nombre)
  if (!k || !indice) return []
  return unicas(indice.exacto.get(k)).filter(h => !rechazado(h.ent, k))
}

/** Solo por variante: los nombres que el hogar ya confirmó. */
export function buscarPorVariante(nombre, indice) {
  return buscarEntidadExacta(nombre, indice).filter(h => h.via === 'variante')
}

// ─── Lo parecido (solo sugiere) ─────────────────────────────────────────────

const VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en'])
const palabras = (k) => k.split(' ').filter(Boolean)
const significativas = (k) => palabras(k).filter(w => !VACIAS.has(w))

function distancia(a, b) {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}
const similitud = (a, b) => (a && b) ? 1 - distancia(a, b) / Math.max(a.length, b.length) : 0

/** Las palabras de `corto` están enteras y seguidas al principio de `largo`. */
const empiezaCon = (largo, corto) => {
  const l = palabras(largo), c = palabras(corto)
  return c.length > 0 && l.length > c.length && c.every((w, i) => l[i] === w)
}
/** Las palabras de `corto` están enteras adentro de `largo` (en orden). */
const contienePalabras = (largo, corto) => {
  const l = palabras(largo), c = palabras(corto)
  if (!c.length || l.length <= c.length) return false
  for (let i = 0; i + c.length <= l.length; i++) {
    if (c.every((w, j) => l[i + j] === w)) return true
  }
  return false
}
/** "mpf" → "ministerio publico fiscal" (las iniciales, sin "de", "la"…). */
const esSigla = (sigla, nombre) => {
  const s = sigla.replace(/ /g, '')
  const ps = significativas(nombre)
  return s.length >= 2 && s.length <= 6 && ps.length === s.length && !sigla.includes(' ')
    && ps.map(w => w[0]).join('') === s
}
/** "min publ fiscal" → "ministerio publico fiscal": cada palabra es el comienzo de la otra. */
const esAbreviatura = (abrev, nombre) => {
  const a = significativas(abrev), n = significativas(nombre)
  return a.length >= 2 && a.length === n.length && a.some((w, i) => w !== n[i])
    && a.every((w, i) => w.length >= 2 && n[i].startsWith(w))
}

// La sucursal es lo más seguro de lo parecido: el comercio está ENTERO al
// principio. Pero tiene que ser específico (2+ palabras o una de 6+ letras):
// "pan" no puede reclamar a "pan de azúcar".
const especifico = (k) => palabras(k).length >= 2 || (palabras(k)[0] || '').length >= 6

/** Cómo se parece `entrante` a uno de los nombres de una identidad, y cuánto (0–1). */
function parecido(entrante, base) {
  if (!entrante || !base || entrante === base) return null
  if (empiezaCon(entrante, base) && especifico(base)) return { motivo: 'sucursal', puntaje: 0.8 }
  if (esSigla(entrante, base) || esSigla(base, entrante)) return { motivo: 'sigla', puntaje: 0.75 }
  if (esAbreviatura(entrante, base) || esAbreviatura(base, entrante)) return { motivo: 'abreviatura', puntaje: 0.75 }
  if ((contienePalabras(entrante, base) && especifico(base)) || (contienePalabras(base, entrante) && especifico(entrante))) {
    return { motivo: 'contiene', puntaje: 0.65 }
  }
  const ce = compacta(entrante), cb = compacta(base)
  // con más de 20% de diferencia de largo no llega a 0,8: no vale la cuenta
  if (Math.min(ce.length, cb.length) >= 4 && Math.abs(ce.length - cb.length) <= Math.max(ce.length, cb.length) * 0.2) {
    const s = similitud(ce, cb)
    if (s >= 0.8) return { motivo: 'parecido', puntaje: Math.round(s * 0.8 * 100) / 100 }
  }
  return null
}

/**
 * Las identidades que SE PARECEN al nombre, mejor primero. Nunca asocia: es la
 * lista para "🟡 POSIBLE COINCIDENCIA" y para "ASOCIAR A EXISTENTE".
 * @returns [{ ent, motivo, puntaje, nombre }]
 */
export function sugerirIdentidad(nombre, indice, { max = 3 } = {}) {
  const k = normalizarClaveEntidad(nombre)
  if (!k || !indice) return []
  const mejores = new Map()
  indice.entidades.forEach(ent => {
    if (rechazado(ent, k)) return
    nombresDeIdentidad(ent.item).forEach(({ nombre: n }) => {
      const p = parecido(k, normalizarClaveEntidad(n))
      if (!p) return
      const key = `${ent.tipo}:${ent.id}`
      const prev = mejores.get(key)
      if (!prev || p.puntaje > prev.puntaje) mejores.set(key, { ent, ...p, nombre: n })
    })
  })
  return [...mejores.values()]
    .sort((a, b) => (b.puntaje - a.puntaje) || (a.ent.archivada - b.ent.archivada))
    .slice(0, max)
}

// ─── El resolvedor ──────────────────────────────────────────────────────────

const resultado = (rawName, ent, confidence, reason, extra = {}) => ({
  entityId: ent?.id ?? null,
  entityType: ent?.tipo ?? null,
  entityName: ent?.nombre ?? null,
  rawName: rawName ?? '',
  confidence,
  reason,
  needsConfirmation: confidence !== 'alta',
  candidatos: [],
  ...extra,
})

/** Si hay más de una, el contexto (¿buscamos un comercio o una persona?) desempata. */
function elegir(hits, tipoPreferido) {
  const lista = unicas(hits)
  if (lista.length <= 1) return lista[0] || null
  if (tipoPreferido) {
    const delTipo = lista.filter(h => h.ent.tipo === tipoPreferido)
    if (delTipo.length === 1) return delTipo[0]
  }
  const activas = lista.filter(h => !h.ent.archivada)
  return activas.length === 1 ? activas[0] : null
}

/**
 * ¿QUIÉN es este nombre?
 *
 * Prioridad: asociación existente > dato fuerte (CBU/CVU, CUIT, alias
 * bancario) > variante > alias > nombre > el mismo nombre sin espacios o forma
 * societaria > (solo sugerencia) lo parecido.
 *
 * @param contexto { indice, entidadId, entidadTipo, cbu, cuit, alias,
 *                   tipoPreferido: 'contacto'|'comercio' }
 * @returns { entityId, entityType, entityName, rawName, confidence, reason,
 *            needsConfirmation, candidatos, nueva? }
 *   ⚠️ Con `needsConfirmation` el `entityId` es null: la identidad propuesta va
 *   en `candidatos[0]`. Nadie puede asociar sin preguntar por descuido.
 */
export function resolverIdentidad(nombreDetectado, contexto = {}) {
  const { indice, entidadId, entidadTipo, cbu, cuit, alias, tipoPreferido } = contexto
  const raw = nombreDetectado ?? ''
  if (!indice) return resultado(raw, null, 'baja', 'nueva', { nueva: true })

  // 1. Lo que el usuario ya asoció a mano manda sobre cualquier regla.
  const asociada = identidadPorId(indice, entidadId, entidadTipo)
  if (asociada) return resultado(raw, asociada, 'alta', 'asociado')

  // 2. Un dato fuerte identifica sin mirar el nombre.
  const fuertes = [
    ['cbu', digitos(cbu).length >= 10 ? digitos(cbu) : ''],
    ['cuit', digitos(cuit).length >= 8 ? digitos(cuit) : ''],
    ['aliasBanco', aliasBancario(alias).includes('.') ? aliasBancario(alias) : ''],
  ]
  for (const [campo, valor] of fuertes) {
    if (!valor) continue
    const h = elegir(indice.fuerte[campo].get(valor), tipoPreferido)
    if (h) return resultado(raw, h.ent, 'alta', campo)
  }

  // 3. Exacto: variante > alias > nombre (todos normalizados).
  const nombres = [raw, alias].filter(n => normalizarClaveEntidad(n))
  for (const n of nombres) {
    const hits = buscarEntidadExacta(n, indice)
    if (!hits.length) continue
    const h = elegir(hits, tipoPreferido)
    if (h) return resultado(raw, h.ent, 'alta', h.via)
    return resultado(raw, null, 'media', 'ambiguo', {
      candidatos: unicas(hits).map(x => ({ ent: x.ent, motivo: x.via, puntaje: 1, nombre: n })),
    })
  }

  // 4. El mismo nombre sin espacios ni puntuación ("EKO MARKET" = "EKOMARKET SA").
  const k = normalizarClaveEntidad(raw)
  if (k) {
    const hits = unicas(indice.compacto.get(compacta(k))).filter(h => !rechazado(h.ent, k))
    if (hits.length) {
      const h = elegir(hits, tipoPreferido)
      if (h) return resultado(raw, h.ent, 'alta', 'normalizado')
      return resultado(raw, null, 'media', 'ambiguo', {
        candidatos: hits.map(x => ({ ent: x.ent, motivo: 'normalizado', puntaje: 1, nombre: raw })),
      })
    }
  }

  // 5. Parecido: SOLO sugiere.
  const candidatos = sugerirIdentidad(raw, indice)
  if (candidatos.length) {
    const [mejor, segundo] = candidatos
    const confianza = mejor.puntaje >= 0.7 && !(segundo && segundo.puntaje === mejor.puntaje) ? 'media' : 'baja'
    return resultado(raw, null, confianza, mejor.motivo, { candidatos })
  }
  return resultado(raw, null, 'baja', 'nueva', { nueva: !!k })
}

/** ¿Se puede usar sin preguntar? */
export const esIdentidadSegura = (r) => !!(r && r.entityId && !r.needsConfirmation)

// ─── Aprender (cada una devuelve el CAMBIO a escribir; no escribe) ─────────

/** ¿Este nombre ya lo reconoce la identidad (nombre, alias o variante)? */
export function reconoceNombre(item, nombre) {
  const k = normalizarClaveEntidad(nombre)
  return !!k && nombresDeIdentidad(item).some(n => normalizarClaveEntidad(n.nombre) === k)
}

/**
 * Suma el nombre como variante. Devuelve `{ variantes, noEs? }` o null si ya
 * lo reconocía. Se llama SOLO cuando el usuario confirmó.
 */
export function agregarVariante(item, nombre) {
  const limpio = normalizarNombreEntidad(nombre)
  if (!limpio || reconoceNombre(item, limpio)) return null
  const cambio = { variantes: [...(item?.variantes || []), limpio] }
  const k = normalizarClaveEntidad(limpio)
  const noEs = item?.noEs || []
  if (noEs.some(n => normalizarClaveEntidad(n) === k)) {
    cambio.noEs = noEs.filter(n => normalizarClaveEntidad(n) !== k)
  }
  return cambio
}

/** Saca una variante (por clave: "COTO 3312" saca "Coto 3312"). */
export function quitarVariante(item, nombre) {
  const k = normalizarClaveEntidad(nombre)
  const variantes = (item?.variantes || []).filter(v => normalizarClaveEntidad(v) !== k)
  return variantes.length === (item?.variantes || []).length ? null : { variantes }
}

/** Pasa una variante de una identidad a otra. */
export function moverVariante(origen, destino, nombre) {
  const sale = quitarVariante(origen, nombre)
  if (!sale) return null
  const original = (origen.variantes || []).find(v => normalizarClaveEntidad(v) === normalizarClaveEntidad(nombre)) || nombre
  return { origen: sale, destino: agregarVariante(destino, original) }
}

/** "No, no es esta": se anota para no volver a proponer el par. */
export function rechazarCoincidencia(item, nombre) {
  const limpio = normalizarNombreEntidad(nombre)
  const k = normalizarClaveEntidad(limpio)
  const noEs = item?.noEs || []
  if (!k || noEs.some(n => normalizarClaveEntidad(n) === k)) return null
  return { noEs: [...noEs, limpio] }
}

/**
 * Lo que se escribe en el MOVIMIENTO al asociarlo: la relación y el nombre
 * detectado, nada más. ⚠️ No toca importe, fecha, cuenta, concepto, categoría
 * ni finalidad, y el `emisor`/`receptor` original queda como vino.
 */
export function asociarIdentidad(movimiento, ent, { rawName } = {}) {
  if (!ent?.id) return null
  const crudo = movimiento?.nombre_detectado
    || normalizarNombreEntidad(rawName ?? nombreDelMovimiento(movimiento))
  return { entidad_id: ent.id, entidad_tipo: ent.tipo, ...(crudo ? { nombre_detectado: crudo } : {}) }
}

/** Con quién es el movimiento, como lo trajo (el emisor si entra, si no el receptor). */
export function nombreDelMovimiento(c) {
  if (!c) return ''
  const entra = c.tipo === 'transferencia_recibida' || c.es_ingreso === true
  return (entra ? c.emisor : (c.comercio || c.receptor)) || ''
}

/**
 * La identidad de un movimiento YA guardado: su asociación si tiene, si no lo
 * que se reconoce SEGURO por nombre / CBU / CUIT. Lo dudoso da null.
 */
export function identidadDelMovimiento(c, indice) {
  if (!c || !indice) return null
  const entra = c.tipo === 'transferencia_recibida' || c.es_ingreso === true
  const r = resolverIdentidad(nombreDelMovimiento(c), {
    indice, entidadId: c.entidad_id, entidadTipo: c.entidad_tipo,
    cbu: entra ? c.cbu_origen : c.cbu_destino,
    cuit: entra ? c.cuit_cuil_origen : c.cuit_cuil_destino,
  })
  return esIdentidadSegura(r) ? identidadPorId(indice, r.entityId, r.entityType) : null
}

// ─── Unificar ───────────────────────────────────────────────────────────────

/**
 * FUSIONAR IDENTIDADES: `origen` pasa a ser parte de `destino` (pueden ser de
 * distinto tipo: un contacto que en realidad es el dueño de un comercio). Cada
 * uno lleva su `tipo` ('contacto' | 'comercio'). Sus nombres
 * (nombre, alias, variantes) quedan como variantes del destino, y los datos
 * que al destino le faltan (CBU, CUIT, banco, notas) se completan — nunca se
 * pisan. Devuelve los cambios; los movimientos asociados al origen se
 * re-asocian con `movimientosAReasociar`.
 */
export function unificarIdentidades(origen, destino) {
  if (!origen?.id || !destino?.id || origen.id === destino.id) return null
  let actual = { ...destino, variantes: [...(destino.variantes || [])] }
  nombresDeIdentidad(origen).forEach(({ nombre }) => {
    const c = agregarVariante(actual, nombre)
    if (c) actual = { ...actual, ...c }
  })
  const cambio = { variantes: actual.variantes }
  ;['cbu', 'cuit', 'banco', 'notas'].forEach(campo => {
    if (origen[campo] && !destino[campo]) cambio[campo] = origen[campo]
  })
  // una fuente de ingreso sigue siéndolo: en un contacto es `esIngreso`, en un
  // comercio queda como rol (multi-rol, no dos fichas)
  const ingreso = origen.esIngreso === true || (origen.recibos || []).length > 0
  if (ingreso && destino.esIngreso !== true && destino.tipo !== 'comercio') cambio.esIngreso = true
  const roles = [...new Set([...(destino.roles || []), ...(origen.roles || []),
    ...(ingreso && destino.tipo === 'comercio' ? ['ingreso'] : [])])]
  if (roles.length > (destino.roles || []).length) cambio.roles = roles
  return cambio
}

/** Los movimientos que estaban asociados al origen, con el cambio a escribir. */
export function movimientosAReasociar(comprobantes = [], origen, destino) {
  if (!origen?.id || !destino?.id) return []
  return comprobantes
    .filter(c => c.entidad_id === origen.id && (!c.entidad_tipo || c.entidad_tipo === origen.tipo))
    .map(c => ({ id: c.id, cambio: { entidad_id: destino.id, entidad_tipo: destino.tipo } }))
}

// ─── Roles ──────────────────────────────────────────────────────────────────

/**
 * Qué ES una identidad para el hogar. Una persona que te paga y a la que le
 * comprás es UNA identidad con dos roles, no dos fichas.
 * @param tipo 'contacto' | 'comercio'
 * @param contexto { servicios, recibeIngresos, recurrente }
 */
export function determinarRol(item, tipo, { servicios = [], recibeIngresos = false, recurrente = false } = {}) {
  const roles = new Set(item?.roles || [])
  roles.add(tipo === 'comercio' ? 'comercio' : 'contacto')
  if (tipo !== 'comercio' && (item?.esIngreso === true || (item?.recibos || []).length > 0 || recibeIngresos)) roles.add('ingreso')
  if (servicioDeIdentidad(item, tipo, servicios)) roles.add('servicio')
  if (recurrente) roles.add('recurrente')
  return Object.keys(ROLES).filter(r => roles.has(r))
}

/**
 * El servicio del hogar que ES esta identidad: atado a mano (`entidad_id`) o
 * con el mismo nombre exacto. EDET es un comercio Y un servicio, no dos cosas.
 */
export function servicioDeIdentidad(item, tipo, servicios = []) {
  if (!item) return null
  const atado = servicios.find(s => s?.entidad_id === item.id && (!s.entidad_tipo || s.entidad_tipo === tipo))
  if (atado) return atado
  const claves = new Set(nombresDeIdentidad(item).map(n => normalizarClaveEntidad(n.nombre)).filter(Boolean))
  const porNombre = servicios.filter(s => !s?.entidad_id && claves.has(normalizarClaveEntidad(s?.nombre)))
  return porNombre.length === 1 ? porNombre[0] : null
}

// ─── Duplicados ─────────────────────────────────────────────────────────────

/**
 * Identidades que probablemente son la misma ("Mamá" / "Mama", "EKO MARKET" /
 * "Ekomarket"): mismo nombre normalizado o compacto. Solo para SUGERIR fusionar.
 */
export function duplicadosProbables(indice) {
  if (!indice) return []
  const pares = new Map()
  for (const hits of indice.compacto.values()) {
    const ents = unicas(hits).map(h => h.ent).filter(e => !e.archivada)
    for (let i = 0; i < ents.length; i++) {
      for (let j = i + 1; j < ents.length; j++) {
        const [a, b] = [ents[i], ents[j]].sort((x, y) => `${x.tipo}:${x.id}`.localeCompare(`${y.tipo}:${y.id}`))
        const key = `${a.tipo}:${a.id}|${b.tipo}:${b.id}`
        if (!pares.has(key)) pares.set(key, { a, b })
      }
    }
  }
  return [...pares.values()]
}

// ─── v2.808.0 · Fase 2: la identidad al CARGAR un movimiento ───────────────
//
// Todas las entradas (foto, compartido, formulario, carga manual) preguntan lo
// mismo con estas funciones. La pantalla guarda la DECISIÓN del usuario en el
// campo de control `_identidad` (no se guarda en el movimiento):
//   { accion: 'asociar', id, tipo }   · es esta identidad (SÍ, ES ESTA / ASOCIAR)
//   { accion: 'crear', tipo }         · es nueva: crearla (CREAR)
//   { accion: 'sinAsociar' }          · DEJAR SIN ASOCIAR
//   + rechazadas: [{ id, tipo }]      · los "NO" a una posible coincidencia

const TIPOS_CONTACTO = ['transferencia_enviada', 'transferencia_recibida']
const TIPOS_COMERCIO = ['pago_qr', 'pago_debito', 'pago_tarjeta', 'pago_efectivo']

/**
 * ¿Qué identidad le corresponde a este movimiento? 'contacto' para una
 * transferencia, 'comercio' para un pago, null si no lleva (interno, ajuste,
 * rendimiento, recarga, un pago de servicio — esos viven en Servicios).
 */
export function tipoDeIdentidadPara(m) {
  if (!m || m.interna || m.rendimiento || m.ajuste_saldo || m.retencion_iibb || m.recarga_id || m.servicio_id) return null
  if (TIPOS_CONTACTO.includes(m.tipo)) return 'contacto'
  if (TIPOS_COMERCIO.includes(m.tipo)) return 'comercio'
  return null
}

/**
 * Lo que la pantalla tiene que mostrar para el movimiento que se está cargando:
 *   'reconocida' · 🟢 se sabe quién es (y si el nombre vino distinto, se dice)
 *   'posible'    · 🟡 POSIBLE COINCIDENCIA: [SÍ, ES ESTA] [NO]
 *   'nueva'      · 🆕 NUEVA IDENTIDAD: [CREAR] [ASOCIAR A EXISTENTE] [DEJAR SIN ASOCIAR]
 *   null         · el movimiento no lleva identidad, o no tiene nombre
 */
export function propuestaDeIdentidad(m, indice) {
  const tipo = tipoDeIdentidadPara(m)
  const nombre = normalizarNombreEntidad(nombreDelMovimiento(m))
  if (!tipo || !nombre || !indice) return null
  const entra = m.tipo === 'transferencia_recibida'
  const decision = m._identidad || null
  const rechazadas = new Set((decision?.rechazadas || []).map(x => `${x.tipo}:${x.id}`))
  const r = resolverIdentidad(nombre, {
    indice, entidadId: decision?.accion === 'asociar' ? decision.id : m.entidad_id,
    entidadTipo: decision?.accion === 'asociar' ? decision.tipo : m.entidad_tipo,
    alias: entra ? m.alias_emisor : m.alias_receptor,
    cbu: entra ? m.cbu_origen : m.cbu_destino,
    cuit: entra ? m.cuit_cuil_origen : m.cuit_cuil_destino,
    tipoPreferido: tipo,
  })
  if (esIdentidadSegura(r)) {
    const ent = identidadPorId(indice, r.entityId, r.entityType)
    const mismoNombre = normalizarClaveEntidad(ent.nombre) === normalizarClaveEntidad(nombre)
      && normalizarNombreEntidad(ent.nombre).toLowerCase() === nombre.toLowerCase()
    return { estado: 'reconocida', tipo, nombre, ent, resolucion: r, mismoNombre }
  }
  const candidatos = r.candidatos.filter(c => !rechazadas.has(`${c.ent.tipo}:${c.ent.id}`))
  if (candidatos.length) return { estado: 'posible', tipo, nombre, candidatos, resolucion: r }
  return { estado: 'nueva', tipo, nombre, resolucion: r, parecidas: parecidasParaCrear(nombre, indice, rechazadas) }
}

/**
 * Antes de CREAR: identidades que comparten una palabra de peso (4+ letras) o
 * se escriben bastante parecido. Más flojo que `sugerirIdentidad` a propósito
 * (por ejemplo, después de un NO a la primera propuesta):
 * no propone asociar, solo frena para avisar "⚠️ YA EXISTE UNA IDENTIDAD
 * PARECIDA". Las que el usuario ya dijo que no, no cuentan.
 */
export function parecidasParaCrear(nombre, indice, rechazadas = new Set()) {
  const k = normalizarClaveEntidad(nombre)
  if (!k || !indice) return []
  const mias = significativas(k).filter(w => w.length >= 4)
  // Un nombre de pila repetido ("Juan Pérez" / "Juan Gómez") no es parecido:
  // hacen falta dos palabras en común, o la única palabra (5+ letras) del más corto.
  const comparten = (kn) => {
    const suyas = significativas(kn).filter(w => w.length >= 4)
    const comunes = suyas.filter(w => mias.includes(w))
    const corto = Math.min(significativas(kn).length, significativas(k).length)
    return comunes.length >= 2 || (corto === 1 && comunes.some(w => w.length >= 5))
  }
  const out = []
  indice.entidades.forEach(ent => {
    if (ent.archivada || rechazadas.has(`${ent.tipo}:${ent.id}`) || rechazado(ent, k)) return
    const toca = nombresDeIdentidad(ent.item).some(({ nombre: n }) => {
      const kn = normalizarClaveEntidad(n)
      return comparten(kn) || similitud(compacta(kn), compacta(k)) >= 0.7
    })
    if (toca) out.push(ent)
  })
  return out.slice(0, 3)
}

/**
 * La categoría de la identidad como VALOR POR DEFECTO: solo si el movimiento
 * no tiene una (vacía u 'otro'). Nunca pisa una elegida.
 */
export function categoriaPorDefecto(m, ent) {
  if (!m || !ent || (m.categoria && m.categoria !== 'otro')) return null
  const it = ent.item || ent
  const entra = m.tipo === 'transferencia_recibida'
  const cat = entra ? it.categoria_ingreso : (it.categoria_egreso || it.categoria)
  if (!cat || cat === 'otro') return null
  // v2.833.0: la ficha dice "Panadería" (o un lado): el lado lo decide el contexto
  return familiaDe(cat) ? categoriaConContexto(cat, m, { nombreIdentidad: it.nombre || '' }).categoria : cat
}

/** Datos que la identidad no tenía y el movimiento trae (nunca pisa los que tiene). */
const CATEGORIAS_GENERICAS = ['otro', 'transferencia', 'interno']

function completarDatos(item, m, tipo) {
  const cambio = {}
  if (tipo === 'contacto') {
    const entra = m.tipo === 'transferencia_recibida'
    const datos = {
      banco: entra ? m.banco_origen : m.banco_destino,
      cbu: entra ? m.cbu_origen : m.cbu_destino,
      cuit: entra ? m.cuit_cuil_origen : m.cuit_cuil_destino,
    }
    Object.entries(datos).forEach(([k, v]) => { if (v && !item[k]) cambio[k] = v })
    // v2.815.0: la primera categoría que ELEGISTE para esa persona queda como la
    // suya (solo si no tenía; las genéricas de transferencia no enseñan nada).
    // Así un pago a "RUBEN …" deja de caer en Movimientos internos la próxima.
    const campoCat = entra ? 'categoria_ingreso' : 'categoria_egreso'
    if (m.categoria && !CATEGORIAS_GENERICAS.includes(m.categoria) && !item[campoCat]
        && !(campoCat === 'categoria_egreso' && item.categoria)) cambio[campoCat] = m.categoria
  } else {
    if (m.banco_origen && !item.medioPagoFrecuente) cambio.medioPagoFrecuente = m.banco_origen
    // el comercio recuerda la última categoría que ELEGISTE (es su valor por
    // defecto para la próxima, no corrige movimientos)
    if (m.categoria && m.categoria !== 'otro' && item.categoria !== m.categoria) cambio.categoria = m.categoria
  }
  return cambio
}

/**
 * Qué hay que ESCRIBIR en la agenda después de guardar un movimiento, según la
 * decisión. Devuelve operaciones; no escribe:
 *   { op: 'editar', tipo, id, cambio } · { op: 'crear', tipo, datos }
 *
 * Sin decisión: lo seguro actualiza la identidad, lo NUEVO se crea (como
 * siempre se hizo), y lo DUDOSO no hace nada — crear ahí sería fabricar el
 * duplicado que la pregunta quería evitar.
 */
export function cambiosDeAgenda(m, decision, indice) {
  const tipo = tipoDeIdentidadPara(m)
  // el nombre del COMPROBANTE (si se guardó con el de la ficha, está en nombre_detectado)
  const nombre = normalizarNombreEntidad(m?.nombre_detectado || nombreDelMovimiento(m))
  if (!tipo || !nombre || !indice) return []
  const ops = []
  ;(decision?.rechazadas || []).forEach(x => {
    const ent = identidadPorId(indice, x.id, x.tipo)
    const c = ent && rechazarCoincidencia(ent.item, nombre)
    if (c) ops.push({ op: 'editar', tipo: ent.tipo, id: ent.id, cambio: c })
  })
  if (decision?.accion === 'sinAsociar') return ops
  // 🏷️ la preferencia "guardar con el nombre de la ficha" queda en la ficha
  const preferencia = (ent) => (typeof decision?.usarNombre === 'boolean' && decision.usarNombre !== (ent.item.usarNombre === true))
    ? { usarNombre: decision.usarNombre } : {}
  const editar = (ent, extra = {}) => {
    const cambio = { ...completarDatos(ent.item, m, ent.tipo), ...preferencia(ent), ...extra }
    if (Object.keys(cambio).length) ops.push({ op: 'editar', tipo: ent.tipo, id: ent.id, cambio })
  }
  if (decision?.accion === 'asociar') {
    const ent = identidadPorId(indice, decision.id, decision.tipo)
    if (ent) editar(ent, agregarVariante(ent.item, nombre) || {})   // ← se APRENDE acá
    return ops
  }
  const p = propuestaDeIdentidad({ ...m, _identidad: decision }, indice)
  if (decision?.accion !== 'crear' && p?.estado === 'reconocida') { editar(p.ent); return ops }
  if (decision?.accion !== 'crear' && p?.estado === 'posible') return ops
  // con una parecida a la vista, crear necesita el "CREAR DE TODAS FORMAS"
  if (decision?.accion !== 'crear' && p?.parecidas?.length) return ops
  const tipoNuevo = decision?.tipo || tipo
  const entra = m.tipo === 'transferencia_recibida'
  ops.push({ op: 'crear', tipo: tipoNuevo, datos: tipoNuevo === 'contacto' ? {
    nombre, alias: m.alias_contacto || '',
    banco: (entra ? m.banco_origen : m.banco_destino) || '',
    cbu: (entra ? m.cbu_origen : m.cbu_destino) || '',
    cuit: (entra ? m.cuit_cuil_origen : m.cuit_cuil_destino) || '',
  } : {
    nombre, alias: m.alias_comercio || '', categoria: m.categoria || 'otro',
    medioPagoFrecuente: m.banco_origen || '',
  } })
  return ops
}

// ─── v2.810.0 · Fase 3: la Agenda ───────────────────────────────────────────

/** Movimientos que no son con nadie: internos, ajustes, recargas, pago del resumen. */
export function cuentaParaLaAgenda(c) {
  return !!c && !c.interna && !c.rendimiento && !c.ajuste_saldo && !c.retencion_iibb
    && !c.recarga_id && !c.pago_resumen_tarjeta && !c.pago_tarjeta_credito
}

/** ¿El movimiento ENTRA plata desde esa identidad? */
export const esEntradaDeIdentidad = (c) => c?.tipo === 'transferencia_recibida' || c?.es_ingreso === true

/**
 * EL agrupador de la Agenda: cada movimiento va a UNA identidad (su asociación
 * o lo que se reconoce SEGURO). La lista, el detalle y las estadísticas leen
 * de acá: antes la lista comparaba exacto y el detalle con `includes()`, y el
 * mismo contacto tenía dos números.
 * @returns Map<'tipo:id', [{ c, via, nombre }]>  (nombre = como vino en el movimiento)
 */
export function agruparMovimientos(comprobantes = [], indice) {
  const grupos = new Map()
  if (!indice) return grupos
  comprobantes.forEach(c => {
    if (!cuentaParaLaAgenda(c)) return
    const nombre = nombreDelMovimiento(c)
    const entra = esEntradaDeIdentidad(c)
    const r = resolverIdentidad(nombre, {
      indice, entidadId: c.entidad_id, entidadTipo: c.entidad_tipo,
      cbu: entra ? c.cbu_origen : c.cbu_destino,
      cuit: entra ? c.cuit_cuil_origen : c.cuit_cuil_destino,
    })
    if (!esIdentidadSegura(r)) return
    const k = `${r.entityType}:${r.entityId}`
    const l = grupos.get(k)
    const fila = { c, via: r.reason, nombre: normalizarNombreEntidad(c.nombre_detectado || nombre) }
    l ? l.push(fila) : grupos.set(k, [fila])
  })
  return grupos
}

/**
 * Los números de una identidad. Recibido = lo que entró DE ella; enviado = lo
 * que le pagaste o transferiste (gasto). `total` es el volumen (las dos cosas)
 * y `gastado` es solo lo que salió: no se mezclan en el mismo rótulo.
 */
export function estadisticasDeIdentidad(filas = []) {
  const s = { totalRecibido: 0, countRecibido: 0, totalEnviado: 0, countEnviado: 0, ultimaFecha: '' }
  filas.forEach(({ c }) => {
    const m = Number(c.monto) || 0
    if (esEntradaDeIdentidad(c)) { s.totalRecibido += m; s.countRecibido += 1 }
    else { s.totalEnviado += m; s.countEnviado += 1 }
    const f = String(c.fecha_real || c.fecha || '')
    if (f > s.ultimaFecha) s.ultimaFecha = f
  })
  const count = s.countRecibido + s.countEnviado
  return {
    ...s,
    balance: s.totalRecibido - s.totalEnviado,
    total: s.totalRecibido + s.totalEnviado,
    count,
    gastado: s.totalEnviado,
    promedio: s.countEnviado ? s.totalEnviado / s.countEnviado : 0,
    recibeIngresos: s.countRecibido > 0,
  }
}

/**
 * "🔗 Nombres reconocidos": cada nombre de la identidad con cuántos movimientos
 * entraron por él, y los nombres que llegaron por CBU / CUIT / asociación a
 * mano sin ser ninguno de los suyos.
 */
export function nombresReconocidos(item, filas = []) {
  const usos = new Map()
  filas.forEach(({ nombre }) => {
    const k = normalizarClaveEntidad(nombre)
    if (k) usos.set(k, (usos.get(k) || 0) + 1)
  })
  const propios = nombresDeIdentidad(item).map(n => {
    const k = normalizarClaveEntidad(n.nombre)
    return { ...n, usos: usos.get(k) || 0 }
  })
  const claves = new Set(propios.map(p => normalizarClaveEntidad(p.nombre)))
  const otros = new Map()
  filas.forEach(({ nombre, via }) => {
    const k = normalizarClaveEntidad(nombre)
    if (!k || claves.has(k)) return
    // el mismo nombre escrito distinto ("EKOMARKET SA") no es otro nombre
    if (propios.some(p => compacta(normalizarClaveEntidad(p.nombre)) === compacta(k))) return
    const o = otros.get(k) || { nombre, via, usos: 0 }
    o.usos += 1
    otros.set(k, o)
  })
  return { propios, otros: [...otros.values()].sort((a, b) => b.usos - a.usos) }
}

/**
 * Renombrar sin perder: el nombre anterior queda como variante, así los
 * movimientos que llegaron con él se siguen reconociendo.
 */
export function renombrarIdentidad(item, nuevoNombre) {
  const nuevo = normalizarNombreEntidad(nuevoNombre)
  const viejo = normalizarNombreEntidad(item?.nombre)
  if (!nuevo || nuevo === viejo) return null
  let variantes = (item?.variantes || []).filter(v => normalizarClaveEntidad(v) !== normalizarClaveEntidad(nuevo))
  if (viejo && normalizarClaveEntidad(viejo) !== normalizarClaveEntidad(nuevo)
      && !variantes.some(v => normalizarClaveEntidad(v) === normalizarClaveEntidad(viejo))) {
    variantes = [...variantes, viejo]
  }
  return { nombre: nuevo, variantes }
}

/** Una variante corregida (mal escrita): reemplaza a la vieja. */
export function editarVariante(item, vieja, nueva) {
  const sin = quitarVariante(item, vieja)
  if (!sin) return null
  return agregarVariante({ ...item, variantes: sin.variantes }, nueva) || sin
}

const MESES_INACTIVA = 12

/**
 * 💡 Sugerencias de la Agenda (nunca hacen nada solas):
 *   coincidencia · nombres de movimientos VIEJOS que se parecen a alguien
 *                  (`nombresDudosos`) → SÍ, ES ESTA / NO
 *   duplicado · dos identidades con el mismo nombre normalizado → FUSIONAR
 *   inactiva  · tuvo movimientos y ninguno en 12 meses → 📦 ARCHIVAR
 */
export function sugerenciasDeAgenda({ indice, grupos = new Map(), hoy = new Date(), comprobantes = null } = {}) {
  if (!indice) return []
  const out = (comprobantes ? nombresDudosos(comprobantes, indice) : [])
    .map(d => ({ tipo: 'coincidencia', id: `coinc:${normalizarClaveEntidad(d.nombre)}`, ...d }))
  out.push(...duplicadosProbables(indice).map(({ a, b }) => ({ tipo: 'duplicado', id: `dup:${a.tipo}:${a.id}|${b.tipo}:${b.id}`, a, b })))
  const corte = new Date(hoy.getFullYear(), hoy.getMonth() - MESES_INACTIVA, hoy.getDate())
  const corteIso = `${corte.getFullYear()}-${String(corte.getMonth() + 1).padStart(2, '0')}-${String(corte.getDate()).padStart(2, '0')}`
  indice.entidades.forEach(ent => {
    if (ent.archivada) return
    const filas = grupos.get(`${ent.tipo}:${ent.id}`) || []
    if (!filas.length) return
    const ultima = estadisticasDeIdentidad(filas).ultimaFecha
    if (ultima && ultima < corteIso) out.push({ tipo: 'inactiva', id: `inactiva:${ent.tipo}:${ent.id}`, ent, ultima })
  })
  return out
}

/**
 * 🔄 Recurrente: aparece en 4 o más de los últimos 6 meses. No mira el
 * importe (eso es de Servicios): solo que vuelve.
 */
export function esRecurrente(filas = [], hoy = new Date()) {
  const desde = new Date(hoy.getFullYear(), hoy.getMonth() - 5, 1)
  const desdeKey = `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, '0')}`
  const meses = new Set(filas.map(({ c }) => String(c.fecha_real || c.fecha || '').slice(0, 7)).filter(m => m >= desdeKey))
  return meses.size >= 4
}

/** Los roles de una identidad YA con sus movimientos (lo que muestran las tarjetas). */
export function rolesDeIdentidad(item, tipo, { filas = [], servicios = [], hoy = new Date() } = {}) {
  return determinarRol(item, tipo, {
    servicios,
    recibeIngresos: filas.some(({ c }) => esEntradaDeIdentidad(c)),
    recurrente: esRecurrente(filas, hoy),
  })
}

// ─── v2.811.0 · Fase 4: el resto de la app pregunta acá ────────────────────

/**
 * El nombre CANÓNICO de una fuente / contraparte: el de su identidad si se la
 * reconoce seguro (o si el movimiento está asociado a mano), y si no, el nombre
 * como vino. "MIN PUBL FISCAL" (aprendido), "MINISTERIO PUBLICO FISCAL" y
 * "Ministerio Público Fiscal" son UN renglón en Mes a mes.
 * ⚠️ Es una LECTURA: no reescribe claves guardadas (el histórico y las marcas
 * fijo/eventual siguen con su nombre de siempre y se leen traducidas).
 */
export function claveCanonicaCon(indice) {
  const cache = new Map()
  return (nombre, c = null) => {
    const raw = String(nombre ?? '').trim()
    if (!indice || !raw) return raw
    if (c?.entidad_id) {
      const ent = identidadPorId(indice, c.entidad_id, c.entidad_tipo)
      if (ent) return ent.nombre
    }
    if (!cache.has(raw)) {
      const r = resolverIdentidad(raw, { indice })
      cache.set(raw, esIdentidadSegura(r) ? r.entityName : raw)
    }
    return cache.get(raw)
  }
}

// ─── v2.811.0 · Fase 5: lo que ya estaba cargado ───────────────────────────
//
// ⚠️ NO HAY MIGRACIÓN QUE ESCRIBA. Lo exacto (nombre, alias, variante, CBU,
// CUIT) ya se reconoce al LEER, así que escribirle `entidad_id` a cada
// movimiento viejo serían miles de escrituras para no ganar nada (y la cuota de
// Firestore ya se agotó una vez). Las asociaciones a mano se respetan como
// están. Lo DUDOSO se junta por nombre y se pregunta UNA vez por nombre: el SÍ
// aprende la variante y todos los movimientos con ese nombre pasan a
// reconocerse; el NO lo anota. Lo que no se parece a nadie queda sin asociar.

/**
 * Los nombres de movimientos que NO se reconocen seguro pero se parecen a una
 * identidad, agrupados por nombre (un "CARREFOUR ARG" con 12 movimientos es
 * UNA pregunta, no doce). Los más usados primero.
 * @returns [{ nombre, cantidad, total, ultimaFecha, candidatos }]
 */
export function nombresDudosos(comprobantes = [], indice, { max = 20 } = {}) {
  if (!indice) return []
  const porNombre = new Map()
  comprobantes.forEach(c => {
    if (!cuentaParaLaAgenda(c) || c.entidad_id || !tipoDeIdentidadParaLeer(c)) return
    const nombre = normalizarNombreEntidad(nombreDelMovimiento(c))
    const k = normalizarClaveEntidad(nombre)
    if (!k) return
    const g = porNombre.get(k) || { nombre, cantidad: 0, total: 0, ultimaFecha: '' }
    g.cantidad += 1
    g.total += Number(c.monto) || 0
    const f = String(c.fecha || '')
    if (f > g.ultimaFecha) g.ultimaFecha = f
    porNombre.set(k, g)
  })
  const out = []
  for (const g of porNombre.values()) {
    const r = resolverIdentidad(g.nombre, { indice })
    if (esIdentidadSegura(r) || !r.candidatos.length) continue
    out.push({ ...g, total: Math.round(g.total * 100) / 100, candidatos: r.candidatos.slice(0, 2) })
  }
  return out.sort((a, b) => b.cantidad - a.cantidad || b.total - a.total).slice(0, max)
}

/** Para LEER lo viejo: también los pagos de un servicio (EDET) son con alguien. */
const tipoDeIdentidadParaLeer = (c) => TIPOS_CONTACTO.includes(c?.tipo) || TIPOS_COMERCIO.includes(c?.tipo)

/**
 * v2.814.0: "¿Es otro de tu agenda?" — las identidades parecidas a un nombre,
 * para ELEGIR a mano (también cuando el nombre ya se reconoció: puede ser el
 * contacto equivocado). Junta lo que propone `sugerirIdentidad` con lo que
 * frena el "ya existe una parecida" (`parecidasParaCrear`: "RUBEN ALEJANDRO
 * DADONE" ↔️ "Rubén Dadone"). Nunca asocia: es la lista para tocar.
 * @returns [{ ent, motivo }]
 */
export function alternativasDeIdentidad(nombre, indice, { excluir = null, max = 5 } = {}) {
  if (!indice || !normalizarClaveEntidad(nombre)) return []
  const fuera = excluir ? `${excluir.tipo}:${excluir.id}` : null
  const out = new Map()
  sugerirIdentidad(nombre, indice, { max }).forEach(s => out.set(`${s.ent.tipo}:${s.ent.id}`, { ent: s.ent, motivo: s.motivo }))
  parecidasParaCrear(nombre, indice).forEach(ent => {
    const k = `${ent.tipo}:${ent.id}`
    if (!out.has(k)) out.set(k, { ent, motivo: 'parecido' })
  })
  return [...out.entries()].filter(([k, v]) => k !== fuera && !v.ent.archivada).map(([, v]) => v).slice(0, max)
}

// ─── v2.815.0: el NOMBRE COMERCIAL en los movimientos ──────────────────────
//
// "MERCADO PANINI SA" es Havanna; "RUBEN ALEJANDRO DADONE" es el kiosco. Con
// `usarNombre: true` en la ficha (o tildado al cargar), el movimiento se guarda
// con el nombre de la ficha y el del comprobante queda en `nombre_detectado`:
// no se pierde, y el motor lo sigue reconociendo por los dos.

/** La identidad que corresponde al movimiento que se está guardando (decisión o reconocimiento seguro). */
export function identidadParaGuardar(m, indice) {
  if (!m || !indice || !tipoDeIdentidadPara(m)) return null
  const d = m._identidad
  if (d?.accion === 'asociar' && d.id) return identidadPorId(indice, d.id, d.tipo)
  if (d?.accion === 'sinAsociar' || d?.accion === 'crear') return null
  return identidadDelMovimiento(m, indice)
}

/** ¿Se guarda con el nombre de la ficha? Manda lo tildado al cargar; si no, la preferencia de la ficha. */
export function usaNombreDeLaFicha(m, ent) {
  if (!ent) return false
  const d = m?._identidad
  return typeof d?.usarNombre === 'boolean' ? d.usarNombre : ent.item?.usarNombre === true
}

/**
 * El movimiento con el nombre de la ficha (si corresponde). Solo cambia
 * `receptor` (o `emisor` si entra) y anota `nombre_detectado` con el original.
 * `decision` es el `_identidad` (los formularios ya lo sacaron del movimiento).
 */
export function conNombreDeLaFicha(m, indice, decision = m?._identidad) {
  const conDecision = { ...m, _identidad: decision }
  const ent = identidadParaGuardar(conDecision, indice)
  if (!ent || !usaNombreDeLaFicha(conDecision, ent)) return m
  const entra = m.tipo === 'transferencia_recibida' || m.es_ingreso === true
  const campo = entra ? 'emisor' : 'receptor'
  const crudo = normalizarNombreEntidad(m.nombre_detectado || nombreDelMovimiento(m))
  if (!crudo || crudo === ent.nombre) return m
  const out = { ...m, [campo]: ent.nombre, nombre_detectado: crudo }
  if (!entra && out.comercio) out.comercio = ent.nombre
  return out
}

/**
 * Desde la Agenda: los movimientos de una identidad que llegaron con OTRO
 * nombre, con el cambio para mostrar el de la ficha. Escritura explícita (el
 * usuario lo pide con un botón); el nombre original queda en `nombre_detectado`.
 */
export function renombresDeMovimientos(filas = [], ent) {
  if (!ent?.nombre) return []
  return filas
    .map(({ c }) => {
      const entra = c.tipo === 'transferencia_recibida' || c.es_ingreso === true
      const campo = entra ? 'emisor' : 'receptor'
      const actual = normalizarNombreEntidad(c[campo])
      if (!actual || actual === ent.nombre) return null
      return { id: c.id, cambio: { [campo]: ent.nombre, nombre_detectado: c.nombre_detectado || actual } }
    })
    .filter(Boolean)
}

/**
 * v2.816.0: 🏷️ "Mostrar como" — los nombres con los que se puede mostrar un
 * movimiento: el de la ficha, su alias, los reconocidos y el que vino en el
 * comprobante. Sin repetir (por clave). El primero es el que se muestra hoy.
 * @returns [{ nombre, via: 'actual'|'ficha'|'alias'|'variante'|'detectado' }]
 */
export function nombresParaMostrar(c, item) {
  const entra = c?.tipo === 'transferencia_recibida' || c?.es_ingreso === true
  const actual = normalizarNombreEntidad(entra ? c?.emisor : (c?.comercio || c?.receptor))
  const out = []
  const vistos = new Set()
  const sumar = (nombre, via) => {
    const n = normalizarNombreEntidad(nombre)
    const k = n.toLowerCase()
    if (!n || vistos.has(k)) return
    vistos.add(k)
    out.push({ nombre: n, via })
  }
  sumar(actual, 'actual')
  sumar(item?.nombre, 'ficha')
  sumar(c?.nombre_detectado, 'detectado')
  sumar(item?.alias, 'alias')
  ;(item?.variantes || []).forEach(v => sumar(v, 'variante'))
  return out
}

/**
 * El cambio para mostrar el movimiento con OTRO nombre. Solo `receptor`
 * (o `emisor` si entra) y, la primera vez, `nombre_detectado` con el original:
 * el nombre del comprobante nunca se pierde.
 */
export function cambioNombreMostrado(c, nombre) {
  const n = normalizarNombreEntidad(nombre)
  if (!c || !n) return null
  const entra = c.tipo === 'transferencia_recibida' || c.es_ingreso === true
  const campo = entra ? 'emisor' : 'receptor'
  const actual = normalizarNombreEntidad(c[campo])
  if (actual === n) return null
  const cambio = { [campo]: n }
  if (!c.nombre_detectado && actual) cambio.nombre_detectado = actual
  if (!entra && c.comercio) cambio.comercio = n
  return cambio
}

// ─── v2.818.0: 🧠 LA MEMORIA DE LA AGENDA ──────────────────────────────────
//
// "Quiero ver todas las asociaciones que ya tienen, para saber, cuando cargue
// un comprobante, a qué contacto o comercio va a ir y a qué categoría."
//
// ⚠️ No es otra regla: muestra lo que el motor YA usa (nombres, variantes,
// alias, CBU/CUIT, `noEs`, `usarNombre`, la categoría de la ficha) y el
// probador corre `resolverIdentidad` + `categoriaPorDefecto`, lo mismo que la
// carga. Si mostrara una cuenta propia, la memoria y la carga podrían diferir.

const MOV_EGRESO = { tipo: 'pago_qr' }
const MOV_INGRESO = { tipo: 'transferencia_recibida' }

/** Lo que recuerda UNA ficha. `filas` = sus movimientos en `grupos`. */
export function memoriaDeIdentidad(ent, filas = []) {
  const it = ent?.item || {}
  const { propios, otros } = nombresReconocidos(it, filas)
  const fuertes = []
  if (digitos(it.cbu).length >= 10) fuertes.push({ via: 'cbu', valor: String(it.cbu) })
  if (digitos(it.cuit).length >= 8) fuertes.push({ via: 'cuit', valor: String(it.cuit) })
  const categorias = ent?.tipo === 'contacto'
    ? { egreso: categoriaPorDefecto(MOV_EGRESO, ent), ingreso: categoriaPorDefecto(MOV_INGRESO, ent) }
    : { egreso: categoriaPorDefecto(MOV_EGRESO, ent), ingreso: null }
  const nombres = propios.filter(p => p.via !== 'nombre')
  const noEs = (it.noEs || []).filter(Boolean)
  return {
    id: ent?.id, tipo: ent?.tipo, nombre: ent?.nombre || '', archivada: ent?.archivada === true,
    item: it,
    usarNombre: it.usarNombre === true,
    nombres, otros, fuertes, noEs, categorias,
    usos: filas.length,
    // v2.821.0: los movimientos de la ficha, el más nuevo arriba (los de `grupos`)
    movimientos: [...filas].sort((a, b) => String(b.c?.fecha || '').localeCompare(String(a.c?.fecha || ''))),
    // ¿hay algo aprendido, además del nombre de la ficha?
    tieneAsociaciones: nombres.length + otros.length + fuertes.length + noEs.length > 0,
  }
}

/**
 * Toda la memoria, para el modal. Primero las fichas con asociaciones (las
 * más usadas arriba); `buscar` filtra por cualquiera de sus nombres.
 */
export function memoriaDeLaAgenda(indice, { tipo = null, grupos = null, buscar = '' } = {}) {
  if (!indice) return []
  const q = normalizarClaveEntidad(buscar)
  return indice.entidades
    .filter(ent => !tipo || ent.tipo === tipo)
    .map(ent => memoriaDeIdentidad(ent, grupos?.get(`${ent.tipo}:${ent.id}`) || []))
    .filter(m => !q || [m.nombre, ...m.nombres.map(n => n.nombre), ...m.otros.map(n => n.nombre),
      ...m.fuertes.map(f => f.valor)].some(n => normalizarClaveEntidad(n).includes(q)))
    .sort((a, b) => Number(b.tieneAsociaciones) - Number(a.tieneAsociaciones)
      || b.usos - a.usos || a.nombre.localeCompare(b.nombre))
}

/**
 * 🔎 "Si llega un comprobante con este nombre, ¿adónde va?". El mismo
 * `resolverIdentidad` de la carga: lo parecido NO va solo, pregunta.
 * @returns null (vacío) · { estado: 'va', ent, via, categorias, guardaComo }
 *          · { estado: 'pregunta'|'ambiguo', candidatos: [ent] } · { estado: 'nuevo' }
 */
export function probarNombre(nombre, indice, { tipoPreferido } = {}) {
  const crudo = normalizarNombreEntidad(nombre)
  if (!normalizarClaveEntidad(nombre) || !indice) return null
  const r = resolverIdentidad(nombre, { indice, tipoPreferido })
  if (esIdentidadSegura(r)) {
    const ent = identidadPorId(indice, r.entityId, r.entityType)
    const m = memoriaDeIdentidad(ent)
    return {
      estado: 'va', ent, via: r.reason, categorias: m.categorias,
      guardaComo: m.usarNombre ? ent.nombre : crudo,
    }
  }
  const candidatos = []
  ;(r.candidatos || []).forEach(c => {
    if (c?.ent && !candidatos.some(x => x.tipo === c.ent.tipo && x.id === c.ent.id)) candidatos.push(c.ent)
  })
  if (candidatos.length) return { estado: r.reason === 'ambiguo' ? 'ambiguo' : 'pregunta', via: r.reason, candidatos }
  return { estado: 'nuevo' }
}

/**
 * v2.819.0: elegir la categoría de una ficha desde la 🧠 Memoria. Devuelve el
 * CAMBIO (no escribe). `sentido`: 'egreso' (lo que le pagás) o 'ingreso' (lo
 * que te paga, solo contactos). Vacío = "sin categoría propia".
 * ⚠️ Un contacto viejo puede tener `categoria` suelta, que `categoriaPorDefecto`
 * lee si falta `categoria_egreso`: al dejarlo sin categoría se borran las dos,
 * si no "sin categoría" no se quedaría.
 */
export function cambioCategoriaDeFicha(tipo, item, sentido, valor) {
  const v = valor || ''
  if (tipo === 'comercio') return { categoria: v }
  if (sentido === 'ingreso') return { categoria_ingreso: v }
  const cambio = { categoria_egreso: v }
  if (!v && item?.categoria) cambio.categoria = ''
  return cambio
}

/**
 * v2.821.0: fichas a las que se puede MOVER un movimiento desde la Memoria
 * (buscador). Excluye la ficha en la que está; sin texto, las más usadas no:
 * se pide escribir, porque una lista de 60 fichas no se lee en un teléfono.
 */
export function fichasParaMover(indice, buscar, { excluir = null, max = 8 } = {}) {
  const q = normalizarClaveEntidad(buscar)
  if (!indice || !q) return []
  return indice.entidades
    .filter(e => !e.archivada && !(excluir && e.tipo === excluir.tipo && e.id === excluir.id))
    .filter(e => nombresDeIdentidad(e.item).some(n => normalizarClaveEntidad(n.nombre).includes(q)))
    .slice(0, max)
}
