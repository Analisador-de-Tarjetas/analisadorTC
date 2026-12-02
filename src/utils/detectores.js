// src/utils/detectores.js
// Helpers para detección automática en la carga de comprobantes

import { hoyISO, sumarDias } from './fechas' // v2.440.0
import { indiceDeIdentidades, resolverIdentidad, esIdentidadSegura, identidadPorId } from './identidad' // v2.808.0
import { familiaDe, decidirLado } from './categoriasDivididas' // v2.833.0

/**
 * Normaliza un string para comparación: minúsculas, sin tildes, sin espacios extra
 */
function normalizar(s) {
  if (!s) return ''
  return s.trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Detecta si una cuenta matchea con un nombre de banco extraído.
 * Compara contra el nombre de la cuenta, el banco, el alias.
 */
export function cuentaMatcheaBanco(cuenta, bancoExtraido) {
  if (!bancoExtraido || !cuenta) return false
  const target = normalizar(bancoExtraido)
  // v2.737.0: un campo VACÍO no matchea nada. `'banco nacion'.includes('')` es
  // true, así que toda cuenta sin `banco` (el efectivo, los dólares) coincidía
  // con cualquier banco y la detección salía siempre "ambigua".
  const banco = normalizar(cuenta.banco)
  const nombre = normalizar(cuenta.nombre)
  return !!target && (
    (!!banco && (banco.includes(target) || target.includes(banco))) ||
    (!!nombre && (nombre.includes(target) || target.includes(nombre)))
  )
}

/**
 * Busca la cuenta del usuario que matchea con un banco extraído.
 * Devuelve null si no encuentra una sola, o el id si encuentra exactamente una.
 */
export function detectarCuentaPorBanco(cuentas, bancoExtraido, propietarioPreferido = null) {
  if (!bancoExtraido || !cuentas?.length) return null

  // Primero priorizar las del usuario
  const cuentasPropias = propietarioPreferido
    ? cuentas.filter(c => c.propietario === propietarioPreferido)
    : cuentas

  const matchesPropias = cuentasPropias.filter(c => cuentaMatcheaBanco(c, bancoExtraido))
  if (matchesPropias.length === 1) return matchesPropias[0].id
  if (matchesPropias.length > 1) return null // ambiguo

  // Fallback: cualquier cuenta del hogar
  const matchesTodas = cuentas.filter(c => cuentaMatcheaBanco(c, bancoExtraido))
  if (matchesTodas.length === 1) return matchesTodas[0].id

  return null
}

/**
 * Sugiere categoría basándose en:
 *  1) Si el receptor está en comercios/contactos, usar su categoría
 *  2) Si hay comprobantes pasados con el mismo receptor, usar la categoría más usada
 */
// v2.340.0: la memoria de categorías pesa lo RECIENTE.
//
// Antes ganaba la categoría más usada de toda la historia, contando igual una
// elección de hace un año que la de anteayer. Si cambiabas de criterio —"esto
// en realidad va en Interno"— tenías que corregir a mano seis o siete veces
// hasta que la mayoría se diera vuelta, y mientras tanto la app te seguía
// sugiriendo lo viejo. Ahora lo último manda:
//
//   · últimos 30 días → vale 4
//   · 31 a 90 días    → vale 2
//   · más viejo       → vale 1
//   · empate          → gana la elección más reciente
//
// Con dos o tres correcciones nuevas alcanza para dar vuelta un historial largo,
// que es exactamente lo que uno espera cuando se corrige a sí mismo.
const isoMenosDias = (dias) => {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * v2.833.0: si lo que sugiere el historial es una categoría PARTIDA (Panadería
 * → Hogar / Trabajo), el lado lo decide el contexto del movimiento (`mov`):
 * concepto, historial con esa contraparte, pista laboral. Sin evidencia
 * devuelve null — mejor no sugerir que sugerir la histórica o adivinar.
 */
export function sugerirCategoria(receptor, lista, comprobantesPasados = [], opciones = {}) {
  const cat = sugerirCategoriaCruda(receptor, lista, comprobantesPasados, opciones)
  const fam = familiaDe(cat)
  if (!fam) return cat
  const mov = { receptor, ...(opciones.mov || {}) }
  return decidirLado(fam, mov, { comprobantes: comprobantesPasados, base: cat }).categoria
}

function sugerirCategoriaCruda(receptor, lista, comprobantesPasados = [], { direccion = null } = {}) {
  if (!receptor) return null
  const target = normalizar(receptor)

  // 1) Match exacto en lista (comercios o contactos)
  const match = lista?.find(item => normalizar(item.nombre) === target ||
                                    (item.alias && normalizar(item.alias) === target))
  // ⚠️ v2.675.0: UN CONTACTO TIENE DOS CATEGORÍAS, una por sentido.
  // "Elijo que la plata entra desde SOS SAN BERNARDO y la categoría sale
  // Movilidad / Estacionamiento; tendría que ser Ingresos / Sueldo." Lo que le
  // PAGÁS a alguien y lo que te PAGA no son la misma cosa: se definen aparte en
  // la agenda (`categoria_ingreso` / `categoria_egreso`), y la vieja
  // `categoria` vale solo para lo que sale.
  const fija = direccion === 'ingreso' ? match?.categoria_ingreso
    : direccion === 'egreso' ? (match?.categoria_egreso || match?.categoria)
    : match?.categoria
  if (fija && fija !== 'otro') return fija

  // 2) La memoria: qué elegiste vos para este mismo nombre.
  //    Se mira de los DOS lados. En un ingreso la contraparte es el emisor
  //    ("Recarga con NACION VISA"), no el receptor, y antes esos movimientos
  //    no se reconocían nunca.
  if (comprobantesPasados.length > 0) {
    const corte30 = isoMenosDias(30)
    const corte90 = isoMenosDias(90)
    const puntos = {}   // categoria → { score, ultima }

    comprobantesPasados.forEach(c => {
      if (!c?.categoria || c.categoria === 'otro') return
      // ⚠️ v2.675.0: la memoria, del MISMO sentido. Sin esto, haberle pagado el
      // estacionamiento a alguien hacía que la plata que te manda saliera
      // "Movilidad" — que es de donde venía el caso.
      if (direccion && (esIngresoPasado(c) ? 'ingreso' : 'egreso') !== direccion) return
      const coincide = normalizar(c.receptor) === target || normalizar(c.emisor) === target
      if (!coincide) return
      const fecha = String(c.fecha_real || c.fecha || '')
      const peso = fecha >= corte30 ? 4 : fecha >= corte90 ? 2 : 1
      const p = puntos[c.categoria] || (puntos[c.categoria] = { score: 0, ultima: '' })
      p.score += peso
      if (fecha > p.ultima) p.ultima = fecha
    })

    const top = Object.entries(puntos)
      .sort((a, b) => (b[1].score - a[1].score) || b[1].ultima.localeCompare(a[1].ultima))[0]
    if (top) return top[0]
  }

  return null
}

// v2.675.0: de qué lado estaba un movimiento viejo, para la memoria de arriba.
const esIngresoPasado = (c) => c?.tipo === 'transferencia_recibida' || c?.es_ingreso === true

// v2.193.0: la sucursal ("CASA PAN BALCARCE" ⊃ "Casa Pan") la reconoce el
// motor de identidades como posible coincidencia — ver `parecido` en identidad.js.

/**
 * v2.115.0: RESOLVER DE CONTRAPARTE.
 * Dado un nombre entrante (y opcionalmente alias/CBU/CUIT), lo busca en AMBAS
 * agendas a la vez y devuelve qué es y su categoría. Sirve para la carga con IA:
 * si el comprobante trae el nombre del dueño ("JUAN PEREZ") pero vos lo tenés
 * registrado como variante del comercio "Panadería La Esquina", lo reconoce.
 *
 * ⚠️ v2.808.0: es una vista del MAESTRO DE IDENTIDADES (`utils/identidad.js`),
 * no una regla propia. Devuelve lo SEGURO (exacto, CBU, CUIT) y, de lo
 * parecido, solo la sucursal —marcada `requiereConfirmacion`, porque lo
 * parcial no asocia solo—. Ante un empate entre un comercio y un contacto gana
 * el comercio, como siempre.
 *
 * @returns { tipo:'comercio'|'contacto', item, nombre, categoria, matchPor,
 *            confianza, requiereConfirmacion, identidad } | null
 *   matchPor: 'cbu' | 'cuit' | 'alias' | 'variante' | 'nombre' | 'sucursal'
 */
const MATCH_POR = { cbu: 'cbu', cuit: 'cuit', aliasBanco: 'alias', alias: 'alias', variante: 'variante', nombre: 'nombre', normalizado: 'variante', asociado: 'nombre' }

export function resolverContraparte({ nombre, alias, cbu, cuit, entidadId, entidadTipo } = {}, { contactos = [], comercios = [], tipoPreferido = 'comercio' } = {}) {
  const indice = indiceDeIdentidades({ contactos, comercios })
  const r = resolverIdentidad(nombre || '', { indice, alias, cbu, cuit, entidadId, entidadTipo, tipoPreferido })
  const armar = (ent, matchPor, requiereConfirmacion) => ({
    tipo: ent.tipo, item: ent.item, matchPor, nombre: ent.item.nombre,
    categoria: ent.item.categoria || 'otro',
    confianza: requiereConfirmacion ? r.confidence : 'alta', requiereConfirmacion, identidad: r,
  })
  if (esIdentidadSegura(r)) return armar(identidadPorId(indice, r.entityId, r.entityType), MATCH_POR[r.reason] || 'nombre', false)
  // la sucursal: el comercio entero al principio, y uno solo
  const suc = r.candidatos.filter(c => c.motivo === 'sucursal' && c.ent.tipo === 'comercio')
  if (r.reason === 'sucursal' && suc.length === 1) return armar(suc[0].ent, 'sucursal', true)
  return null
}
/**
 * Devuelve la fecha en formato YYYY-MM-DD para "hoy", "ayer", "anteayer"
 */
export function fechaRelativa(offsetDias) {
  // v2.440.0: salía del día EN UTC, así que después de las 21:00 "hoy" era
  // mañana y "ayer" era hoy. Justo lo que se dicta cargando un gasto de noche.
  return sumarDias(hoyISO(), offsetDias)
}

/**
 * ¿Este nombre es el de ese miembro? Flexible: uno contiene al otro, o dos
 * palabras en común ("BEATRIZ MARIA PRUEBA" = "Beatriz Prueba").
 */
export function esNombreDeMiembro(nombre, nombreMiembro) {
  const n = normalizar(nombre)
  const nm = normalizar(nombreMiembro)
  if (!nm || !n) return false
  if (nm === n || nm.includes(n) || n.includes(nm)) return true
  const palabrasN = n.split(/\s+/).filter(w => w.length > 2)
  const palabrasM = nm.split(/\s+/).filter(w => w.length > 2)
  return palabrasN.filter(w => palabrasM.includes(w)).length >= 2
}

/**
 * v2.822.0: el miembro del hogar que hizo el movimiento, por el NOMBRE del
 * comprobante ("Enviado por BEATRIZ…"). Sus cuentas van primero: si lo cargás
 * vos, la plata igual salió de las de ella.
 * @param miembrosInfo  hogar.miembrosInfo ({ uid: { nombre } })
 */
export function miembroPorNombre(nombre, miembrosInfo = null) {
  if (!nombre || !miembrosInfo) return null
  const hits = Object.entries(miembrosInfo).filter(([, m]) => esNombreDeMiembro(nombre, m?.nombre))
  return hits.length === 1 ? hits[0][0] : null
}

/**
 * Corrige el tipo enviada/recibida según la perspectiva de los miembros del hogar.
 * Si el receptor es un miembro y el emisor no → es RECIBIDA (aunque el
 * comprobante diga "Enviaste": esa era la perspectiva de quien lo generó).
 * Si el emisor es un miembro y el receptor no → es ENVIADA.
 */
export function corregirPerspectiva(data, nombresMiembros = []) {
  if (!data || !nombresMiembros.length) return data
  if (!['transferencia_enviada', 'transferencia_recibida'].includes(data.tipo)) return data

  const esMiembro = (nombre) => nombresMiembros.some(m => esNombreDeMiembro(nombre, m))

  const emisorEsMiembro   = esMiembro(data.emisor)
  const receptorEsMiembro = esMiembro(data.receptor)

  if (receptorEsMiembro && !emisorEsMiembro && data.tipo === 'transferencia_enviada') {
    return { ...data, tipo: 'transferencia_recibida', _perspectivaCorregida: true }
  }
  if (emisorEsMiembro && !receptorEsMiembro && data.tipo === 'transferencia_recibida') {
    return { ...data, tipo: 'transferencia_enviada', _perspectivaCorregida: true }
  }
  return data
}


/**
 * Detecta a qué servicio corresponde un comprobante comparando el
 * numeroCliente de cada servicio contra los datos extraídos de la factura.
 * Compara solo dígitos para tolerar guiones, barras y espacios.
 */
export function detectarServicioPorNumero(servicios, data) {
  if (!servicios?.length || !data) return null
  const soloDigitos = (v) => String(v || '').replace(/\D/g, '')

  const candidatos = [
    data.numero_cliente,
    data.numero_transaccion,
    data.concepto,
    data.receptor,
  ].map(soloDigitos).filter(v => v.length >= 4)

  if (!candidatos.length) return null

  for (const s of servicios) {
    if (s.activo === false) continue
    const num = soloDigitos(s.numeroCliente)
    if (num.length < 4) continue
    if (candidatos.some(c => c === num || c.includes(num))) return s.id
  }
  return null
}

/**
 * Detecta una cuenta comparando el CBU/CVU. Match muy preciso.
 * Ignora espacios, guiones y otros no-dígitos.
 */
export function detectarCuentaPorCBU(cuentas, cbuExtraido, propietarioPreferido = null) {
  if (!cbuExtraido || !cuentas?.length) return null
  const cbuTarget = String(cbuExtraido).replace(/\D/g, '')
  if (cbuTarget.length < 10) return null

  const cuentasPropias = propietarioPreferido
    ? cuentas.filter(c => c.propietario === propietarioPreferido)
    : cuentas

  const buscar = (lista) => lista.find(c => {
    const cbuC = String(c.cbu || '').replace(/\D/g, '')
    if (!cbuC || cbuC.length < 10) return false
    return cbuC === cbuTarget || cbuC.includes(cbuTarget) || cbuTarget.includes(cbuC)
  })
  const exacta = buscar(cuentasPropias)?.id || buscar(cuentas)?.id
  if (exacta) return exacta
  // v2.822.0: la IA lee 22 dígitos de una captura y a veces le erra a UNO.
  // Con los 22 y un solo dígito distinto se acepta, pero solo si hay UNA
  // cuenta así (dos CVU de la misma billetera difieren en pocos dígitos).
  if (cbuTarget.length !== 22) return null
  const casi = cuentas.filter(c => {
    const cbuC = String(c.cbu || '').replace(/\D/g, '')
    if (cbuC.length !== 22) return false
    let distintos = 0
    for (let i = 0; i < 22 && distintos < 2; i++) if (cbuC[i] !== cbuTarget[i]) distintos++
    return distintos === 1
  })
  return casi.length === 1 ? casi[0].id : null
}

/**
 * v2.167.0: detecta la TARJETA por los últimos 4 dígitos que trae el comprobante.
 * "Pagaste con: Tarjeta de crédito Visa ****0122" → la cuenta cuyo campo
 * ultimosDigitos termina en 0122. Es el dato más preciso que hay para un pago
 * con tarjeta: la detección por banco se confunde y elige la caja de ahorro.
 */
export function detectarCuentaPorUltimos4(cuentas, ultimos4, propietarioPreferido = null) {
  const target = String(ultimos4 || '').replace(/\D/g, '').slice(-4)
  if (target.length !== 4 || !cuentas?.length) return null

  const matchea = (c) => String(c.ultimosDigitos || '').replace(/\D/g, '').slice(-4) === target

  const cuentasPropias = propietarioPreferido
    ? cuentas.filter(c => c.propietario === propietarioPreferido)
    : []
  return cuentasPropias.find(matchea)?.id || cuentas.find(matchea)?.id || null
}

/**
 * Detecta una cuenta por alias (los típicos de billeteras: "nombre.banco").
 */
export function detectarCuentaPorAlias(cuentas, aliasExtraido, propietarioPreferido = null) {
  if (!aliasExtraido || !cuentas?.length) return null
  const target = normalizar(aliasExtraido).replace(/^@/, '').trim()
  if (target.length < 3) return null

  const cuentasPropias = propietarioPreferido
    ? cuentas.filter(c => c.propietario === propietarioPreferido)
    : cuentas

  const buscar = (lista) => lista.find(c => {
    const a = normalizar(c.alias || '').replace(/^@/, '').trim()
    return a && a === target
  })
  return buscar(cuentasPropias)?.id || buscar(cuentas)?.id || null
}
