// src/data/gruposCategoria.js
// v2.263.0: bloques para agrupar las categorías.
//
// Con 18+ categorías sueltas la pantalla es una lista larga donde no se ve
// nada. Agrupadas en bloques podés leer "en Día a día se me van $400.000" sin
// sumar de a una, y de paso se hace evidente qué categorías conviene fusionar:
// si dos están en el mismo bloque y las dos son chicas, probablemente sean una.
//
// El criterio de los bloques NO es temático sino de MANEJO, que es lo que
// sirve para decidir:
//   · lo que podés regular hoy (día a día)
//   · lo que ya está comprometido y no se toca (casa y fijos)
//   · lo que es plata que entra
//   · lo que ni siquiera es un gasto (interno y financiero)

export const GRUPOS_CATEGORIA = [
  { id: 'dia_a_dia',  nombre: 'Día a día',    icono: '🍽️', color: '#f59e0b',
    ayuda: 'Lo que se puede regular esta semana: super, comida, kiosco' },
  { id: 'casa',       nombre: 'Casa y servicios', icono: '🏠', color: '#8b5cf6',
    ayuda: 'Alquiler, servicios e impuestos: no se tocan, se pagan' },
  { id: 'transporte', nombre: 'Transporte',   icono: '🚗', color: '#0ea5e9',
    ayuda: 'Nafta, transporte público, auto' },
  { id: 'educacion',  nombre: 'Educación',    icono: '🎓', color: '#10b981',
    ayuda: 'Cuotas, día a día del colegio y eventos' },
  { id: 'salud',      nombre: 'Salud y cuidado', icono: '🏥', color: '#ec4899',
    ayuda: 'Salud, farmacia, ropa, cuidado personal' },
  { id: 'ocio',       nombre: 'Ocio, compras y viajes', icono: '🎬', color: '#f97316',
    ayuda: 'Salidas, entretenimiento, cosas que se compran de vez en cuando' },
  { id: 'ingresos',   nombre: 'Ingresos',     icono: '💰', color: '#22c55e',
    ayuda: 'Plata que entra' },
  // ⚠️ v2.676.0: "Financiero queda reservado para el COSTO financiero." El id
  // 'financiero' NO se toca —lo tienen guardado las categorías— pero el bloque
  // pasa a decir lo que es: plata que cambió de lugar, que NO es gasto.
  { id: 'financiero', nombre: 'Movimientos internos', icono: '🔄', color: '#64748b',
    ayuda: 'Recargas con tarjeta, refinanciaciones y movimientos entre cuentas. NO son gasto' },
  // v2.676.0: y lo que SÍ cuesta financiarse va aparte, y SÍ es gasto: la
  // comisión de una recarga, intereses, cargos financieros.
  { id: 'costo_financiero', nombre: 'Costo financiero', icono: '💸', color: '#dc2626',
    ayuda: 'Comisiones de recargas, intereses y cargos: lo que cuesta financiarse' },
  { id: 'otros',      nombre: 'Sin agrupar',  icono: '📌', color: '#94a3b8',
    ayuda: 'Lo que todavía no clasificaste' },
]

export const GRUPO_POR_DEFECTO = 'otros'

// v2.460.0: BLOQUES PROPIOS.
//
// Los nueve de arriba son los de fábrica. Cada hogar puede además CREAR los
// suyos ("Mascotas", "Vacaciones", "La quinta"), y viven en el mismo lugar que
// los renombres: `hogar.bloquesCategoria`, marcados con `propio: true`.
//
//   { b_l3k9x1a2: { propio: true, nombre: 'Mascotas', icono: '🐶',
//                   color: '#14b8a6', ayuda: '...', orden: 3 } }
//
// El id se genera una sola vez y NO se toca nunca más: es lo que tienen
// guardado las categorías, igual que con los de fábrica.
export const COLORES_BLOQUE = [
  '#f59e0b', '#8b5cf6', '#0ea5e9', '#10b981', '#ec4899', '#f97316',
  '#22c55e', '#ef4444', '#14b8a6', '#6366f1', '#d946ef', '#64748b',
]

/** Un id de bloque propio. Sin puntos ni barras: es clave de un mapa de Firestore. */
// v2.514.0: seis caracteres de azar, no cuatro. Dos ids creados en el mismo
// milisegundo comparten la parte del reloj, así que lo único que los separa es
// esta cola: con cuatro (1,7 millones de combinaciones) la prueba que genera 50
// seguidos chocaba una de cada mil cuatrocientas corridas. Una prueba que falla
// sola es peor que no tenerla — acá el build es lo que publica, y un rojo
// inventado deja el deploy sin salir.
export const nuevoIdBloque = () =>
  `b_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

const esBloquePropio = (o) => !!(o && o.propio === true)
const esDeFabrica = (id) => GRUPOS_CATEGORIA.some(g => g.id === id)

/**
 * v2.294.0: LOS BLOQUES, CON LOS NOMBRES DE TU CASA.
 *
 * Los bloques de acá arriba son el default, pero cada hogar los llama como
 * quiere: "Transporte" puede ser MOVILIDAD si adentro van Uber, nafta y
 * estacionamiento. Lo que se renombra es la ETIQUETA, nunca el `id`: el id es
 * lo que tienen guardado las categorías y lo que usa todo el resto de la app,
 * así que renombrar no puede romper nada ni desagrupar lo ya clasificado.
 *
 * Los cambios viven en `hogar.bloquesCategoria`:
 *   { transporte: { nombre: 'Movilidad', icono: '🛵', ayuda: '...' } }
 */
export function bloquesDelHogar(overrides, opciones = {}) {
  const ov = (overrides && typeof overrides === 'object') ? overrides : {}
  const { incluirOcultos = false } = opciones
  const fabrica = GRUPOS_CATEGORIA.map(g => {
    const o = ov[g.id] || {}
    const nombre = String(o.nombre || '').trim()
    const icono  = String(o.icono  || '').trim()
    const ayuda  = String(o.ayuda  || '').trim()
    return {
      ...g,
      nombre: nombre || g.nombre,
      icono:  icono  || g.icono,
      ayuda:  ayuda  || g.ayuda,
      renombrado: !!(nombre || icono || ayuda),
      nombreOriginal: g.nombre,
      propio: false,
      oculto: !!o.oculto,   // v2.465.0
      tope: Number(o.tope) || 0,   // v2.519.0
      topes: o.topes || null,      // v2.520.0
      topeSemana: Number(o.topeSemana) || 0,  // v2.552.0
      semanas: o.semanas || null,             // v2.552.0
    }
  })

  // v2.460.0: los bloques que armó la casa. Van ANTES de "Sin agrupar", que
  // queda siempre último porque es el cajón de lo que todavía no clasificaste.
  const propios = Object.entries(ov)
    .filter(([id, o]) => esBloquePropio(o) && !esDeFabrica(id) && String(o.nombre || '').trim())
    .map(([id, o], i) => {
      const nombre = String(o.nombre).trim()
      return {
        id,
        nombre,
        icono: String(o.icono || '').trim() || '🗂️',
        color: String(o.color || '').trim() || COLORES_BLOQUE[i % COLORES_BLOQUE.length],
        ayuda: String(o.ayuda || '').trim() || 'Un bloque tuyo',
        orden: Number(o.orden) || 0,
        propio: true,
        renombrado: false,
        nombreOriginal: nombre,
        oculto: !!o.oculto,   // v2.465.0
        tope: Number(o.tope) || 0,   // v2.519.0
        topes: o.topes || null,      // v2.520.0
        topeSemana: Number(o.topeSemana) || 0,  // v2.552.0
        semanas: o.semanas || null,             // v2.552.0
      }
    })
    .sort((a, b) => (a.orden - b.orden) || a.nombre.localeCompare(b.nombre))

  // La SECUENCIA POR DEFECTO: los de fábrica en el orden del código y los
  // propios antes de "Sin agrupar", que es el cajón de lo no clasificado.
  const base = propios.length === 0
    ? fabrica
    : [...fabrica.slice(0, -1), ...propios, fabrica[fabrica.length - 1]]

  // v2.462.0: EL ORDEN LO ELEGÍS VOS.
  //
  // La secuencia de arriba es un punto de partida —es la que le pareció bien a
  // la app, no la que usás vos—. `pos` es la posición que elegiste; cuando
  // reordenás se escribe en TODOS los bloques a la vez, así que o están todas
  // o no hay ninguna y no se mezclan dos criterios. El que no tenga (uno
  // creado después) cae en su lugar de la secuencia por defecto.
  // v2.465.0: LOS BLOQUES ESCONDIDOS.
  //
  // Los nueve de fábrica no se pueden borrar —el mapa de defaults los usa para
  // saber dónde va cada categoría conocida— pero sí se pueden sacar de la
  // vista: si en tu casa no hay auto, "Movilidad" es una fila que estorba en
  // todas las listas y en el selector de cada categoría.
  //
  // Esconder NO toca ninguna categoría: mientras el bloque esté escondido, lo
  // que tenga adentro se ve en "Sin agrupar" (lo resuelve
  // `grupoVisibleDeCategoria` solo, porque el bloque ya no está en la lista), y
  // si lo traés de vuelta vuelven todas solas. Por eso no hace falta reescribir
  // nada al esconder ni al mostrar.
  //
  // "Sin agrupar" nunca se puede esconder: es el piso donde caen las
  // categorías que se quedaron sin bloque.
  return base
    .filter(b => incluirOcultos || !b.oculto || b.id === GRUPO_POR_DEFECTO)
    .map((b, i) => ({ ...b, posBase: i, pos: Number(ov[b.id]?.pos) }))
    .sort((a, b) => {
      const pa = Number.isFinite(a.pos) ? a.pos : a.posBase
      const pb = Number.isFinite(b.pos) ? b.pos : b.posBase
      return (pa - pb) || (a.posBase - b.posBase)
    })
}

/** Un bloque puntual, ya con el nombre que le pusiste. */
export const bloqueInfo = (id, overrides) => {
  const lista = bloquesDelHogar(overrides)
  return lista.find(g => g.id === id) || lista[lista.length - 1]
}

/** La lista lista para guardar: se descartan los que quedaron en el default. */
/**
 * v2.520.0: el mapa de topes por mes, dejando solo lo que es un mes de verdad.
 *
 * Una clave que no tiene forma de mes ('YYYY-MM') es basura: guardarla haría
 * que el tope de ese mes nunca se encuentre y nadie sepa por qué. Y un mapa
 * vacío no se guarda: sería un campo que no dice nada.
 */
function topesLimpios(topes) {
  if (!topes || typeof topes !== 'object') return null
  const out = {}
  Object.entries(topes).forEach(([mes, v]) => {
    if (!/^\d{4}-\d{2}$/.test(mes)) return
    const n = Number(v)
    if (Number.isFinite(n) && n >= 0) out[mes] = n
  })
  return Object.keys(out).length ? out : null
}

/** v2.552.0: lo mismo para las semanas, que son 'YYYY-Www'. */
function semanasLimpias(semanas) {
  if (!semanas || typeof semanas !== 'object') return null
  const out = {}
  Object.entries(semanas).forEach(([sem, v]) => {
    if (!/^\d{4}-W\d{2}$/.test(sem)) return
    const n = Number(v)
    if (Number.isFinite(n) && n >= 0) out[sem] = n
  })
  return Object.keys(out).length ? out : null
}

export function limpiarOverrides(overrides) {
  const out = {}
  Object.entries(overrides || {}).forEach(([id, o]) => {
    const base = GRUPOS_CATEGORIA.find(g => g.id === id)
    // v2.460.0: un bloque propio no tiene default con el que comparar, así que
    // se guarda entero. Lo único obligatorio es el nombre.
    if (!base) {
      if (!esBloquePropio(o)) return
      const nom = String(o?.nombre || '').trim()
      if (!nom) return
      const dato = { propio: true, nombre: nom }
      const ico = String(o?.icono || '').trim()
      const ayu = String(o?.ayuda || '').trim()
      const col = String(o?.color || '').trim()
      const ord = Number(o?.orden)
      if (ico) dato.icono = ico
      if (ayu) dato.ayuda = ayu
      if (col) dato.color = col
      if (Number.isFinite(ord) && ord) dato.orden = ord
      const pos = Number(o?.pos)                       // v2.462.0
      if (Number.isFinite(pos)) dato.pos = pos
      if (o?.oculto) dato.oculto = true                // v2.465.0
      const tope = Number(o?.tope)                     // v2.519.0
      if (Number.isFinite(tope) && tope > 0) dato.tope = tope
      const topes = topesLimpios(o?.topes)             // v2.520.0
      if (topes) dato.topes = topes
      const topeSem = Number(o?.topeSemana)            // v2.552.0
      if (Number.isFinite(topeSem) && topeSem > 0) dato.topeSemana = topeSem
      const semanas = semanasLimpias(o?.semanas)       // v2.552.0
      if (semanas) dato.semanas = semanas
      out[id] = dato
      return
    }
    const nombre = String(o?.nombre || '').trim()
    const icono  = String(o?.icono  || '').trim()
    const ayuda  = String(o?.ayuda  || '').trim()
    const dato = {}
    if (nombre && nombre !== base.nombre) dato.nombre = nombre
    if (icono  && icono  !== base.icono)  dato.icono  = icono
    if (ayuda  && ayuda  !== base.ayuda)  dato.ayuda  = ayuda
    // v2.462.0: un bloque de fábrica que no renombraste pero SÍ moviste tiene
    // que sobrevivir a la limpieza. Antes acá solo se miraban las etiquetas.
    const pos = Number(o?.pos)
    if (Number.isFinite(pos)) dato.pos = pos
    // v2.465.0: un bloque escondido tiene que sobrevivir a la limpieza aunque
    // no le hayas tocado ni el nombre ni la posición
    if (o?.oculto) dato.oculto = true
    // v2.519.0: y el tope mensual, por lo mismo. Es la tercera vez que un campo
    // nuevo tiene que acordarse de entrar acá (grupo, pos, oculto): si mañana
    // hay un cuarto, esta lista es el lugar.
    const tope = Number(o?.tope)
    if (Number.isFinite(tope) && tope > 0) dato.tope = tope
    const topes = topesLimpios(o?.topes)   // v2.520.0
    if (topes) dato.topes = topes
    const topeSem = Number(o?.topeSemana)  // v2.552.0
    if (Number.isFinite(topeSem) && topeSem > 0) dato.topeSemana = topeSem
    const semanas = semanasLimpias(o?.semanas)  // v2.552.0
    if (semanas) dato.semanas = semanas
    if (Object.keys(dato).length) out[id] = dato
  })
  return out
}

/**
 * v2.460.0: el mapa de bloques CON UNO NUEVO ADENTRO.
 *
 * Vive acá y no en la pantalla porque lo usan dos: Categorías (el botón
 * "Bloque nuevo") y el modal de la categoría (el tile ➕ del selector). Si cada
 * uno armara el id y el orden por su cuenta, tarde o temprano uno de los dos
 * se olvidaría de algo.
 *
 * Devuelve el id nuevo además del mapa: quien lo llame casi siempre quiere
 * dejar ese bloque elegido.
 */
export function conBloqueNuevo(overrides, datos) {
  const previos = (overrides && typeof overrides === 'object') ? overrides : {}
  const orden = Object.values(previos)
    .reduce((m, o) => Math.max(m, Number(o?.orden) || 0), 0) + 1
  const id = nuevoIdBloque()
  // v2.462.0: si ya elegiste un orden, el bloque nuevo se suma AL FINAL. Sin
  // `pos` caería en el medio, en el lugar que le toca en la secuencia por
  // defecto, que no es donde uno espera ver lo que acaba de crear.
  const posiciones = Object.values(previos)
    .map(o => Number(o?.pos)).filter(n => Number.isFinite(n))
  const pos = posiciones.length ? Math.max(...posiciones) + 1 : null
  return {
    id,
    overrides: limpiarOverrides({
      ...previos,
      [id]: { ...datos, propio: true, orden, ...(pos === null ? {} : { pos }) },
    }),
  }
}

/**
 * v2.462.0: EL MAPA DE BLOQUES CON EL ORDEN QUE ELEGISTE.
 *
 * `ids` es la lista completa, ya en el orden final. Se le escribe `pos` a
 * todos —incluidos los de fábrica que no tocaste nunca— porque media lista
 * ordenada y media por defecto es la forma más rápida de que el orden se sienta
 * al azar. Función pura: entra el mapa y la lista, sale el mapa nuevo.
 */
export function conOrdenBloques(overrides, ids) {
  const previos = (overrides && typeof overrides === 'object') ? overrides : {}
  const nuevos = { ...previos }
  ;(Array.isArray(ids) ? ids : []).forEach((id, i) => {
    nuevos[id] = { ...(previos[id] || {}), pos: i }
  })
  return limpiarOverrides(nuevos)
}

/**
 * v2.518.0: EL MAPA CON UN BLOQUE EDITADO, SIN PERDER LO QUE NO SE EDITÓ.
 *
 * El modal de un bloque maneja tres campos —nombre, ícono y ayuda—, pero en la
 * entrada del bloque viven además `pos` (la posición que elegiste con ↕️
 * Ordenar), `oculto` y, en los propios, `color` y `orden`.
 *
 * La pantalla guardaba `{ ...datos }`, o sea REEMPLAZANDO la entrada entera.
 * Renombrar un bloque le borraba la posición, así que se iba al lugar que le
 * toca por fábrica —normalmente mucho más abajo— y como los otros bloques sí
 * conservaban la suya, la lista quedaba mezclada entre dos criterios. El
 * usuario lo describió como "le cambio el nombre y se va al fondo y se
 * desordena todo", y venía peleándolo poniéndole números al nombre ("1- OCIO").
 *
 * Por eso esto es una FUSIÓN y vive acá al lado de `conOrdenBloques`, que ya
 * fusionaba bien: las dos escrituras sobre el mismo mapa tienen que tratarlo
 * igual.
 */
export function conBloqueEditado(overrides, id, datos = {}) {
  const previos = (overrides && typeof overrides === 'object') ? overrides : {}
  if (!id) return limpiarOverrides(previos)
  return limpiarOverrides({
    ...previos,
    // Lo que el formulario NO maneja se conserva tal cual estaba.
    [id]: { ...(previos[id] || {}), ...datos },
  })
}

/** El mapa SIN posiciones: vuelve al orden que trae la app. */
export function sinOrdenBloques(overrides) {
  const out = {}
  Object.entries(overrides || {}).forEach(([id, o]) => {
    const { pos, ...resto } = o || {}   // eslint-disable-line no-unused-vars
    out[id] = resto
  })
  return limpiarOverrides(out)
}

/**
 * v2.465.0: esconder o traer de vuelta un bloque. "Sin agrupar" no se puede
 * esconder: es donde caen las categorías que se quedaron sin bloque, y sin él
 * habría categorías que no se ven en ninguna parte.
 */
export function conBloqueOculto(overrides, id, oculto = true) {
  if (id === GRUPO_POR_DEFECTO) return limpiarOverrides(overrides)
  const previos = (overrides && typeof overrides === 'object') ? overrides : {}
  const actual = { ...(previos[id] || {}) }
  if (oculto) actual.oculto = true
  else delete actual.oculto
  return limpiarOverrides({ ...previos, [id]: actual })
}

/** v2.465.0: saca un bloque propio del mapa. Los de fábrica no se borran. */
export function sinBloque(overrides, id) {
  const previos = (overrides && typeof overrides === 'object') ? overrides : {}
  if (esDeFabrica(id)) return limpiarOverrides(previos)
  const nuevos = { ...previos }
  delete nuevos[id]
  return limpiarOverrides(nuevos)
}

/**
 * Mueve un id un lugar para arriba (-1) o para abajo (+1). Devuelve una lista
 * nueva; si el movimiento se cae del borde, devuelve la misma.
 */
export function moverEnLista(ids, id, delta) {
  const lista = [...(Array.isArray(ids) ? ids : [])]
  const i = lista.indexOf(id)
  const j = i + delta
  if (i < 0 || j < 0 || j >= lista.length) return lista
  ;[lista[i], lista[j]] = [lista[j], lista[i]]
  return lista
}

/** El bloque que le corresponde a cada categoría predeterminada. */
export const GRUPO_DE_DEFAULT = {
  supermercado: 'dia_a_dia',
  restaurante:  'dia_a_dia',
  panaderia:    'dia_a_dia',
  panaderia_hogar:   'dia_a_dia',   // v2.833.0
  panaderia_trabajo: 'dia_a_dia',   // v2.833.0
  hogar:        'casa',
  servicios:    'casa',
  impuestos:    'casa',
  transporte:   'transporte',
  educacion:    'educacion',
  colegio:      'educacion',
  colegio_eventos: 'educacion',
  salud:        'salud',
  ropa:         'salud',
  entretenimiento: 'ocio',
  electronica:  'ocio',
  rendimientos: 'ingresos',
  reintegros:   'ingresos',
  transferencia: 'financiero',
  interno:      'financiero',
  recarga_tarjeta:  'financiero',        // v2.676.0
  costo_financiero: 'costo_financiero',  // v2.676.0
  // Analisador: las nuevas, en su bloque
  delivery:      'dia_a_dia',
  suscripciones: 'ocio',
  viajes:        'ocio',
  deportes:      'salud',
  belleza:       'salud',
  mascotas:      'casa',
  regalos:       'ocio',
  seguros:       'casa',
  otro:         'otros',
}

// Palabras que delatan a qué bloque va una categoría hecha a mano. Se usan solo
// como sugerencia inicial: el bloque se puede cambiar siempre a mano.
const PISTAS = [
  ['dia_a_dia',  /super|almac|verdul|carnic|panad|kiosco|comida|resta|delivery|bar|caf|fiambr|pescad|frut/i],
  ['casa',       /alquil|expensa|luz|gas|agua|internet|cable|servicio|impuesto|municip|arba|afip|patente|seguro|hogar|casa|limpiez|jardin|arregl|plomer|electricis/i],
  ['transporte', /nafta|combusti|transporte|auto|colectiv|sube|taxi|uber|remis|peaje|cochera|estacion|gomer|mecanic|moto|bici/i],
  ['educacion',  /colegio|escuela|univers|facultad|educ|cuota|matric|utiles|libreria|curso|clase/i],
  ['salud',      /salud|farmac|medic|dentist|obra social|prepaga|psicolog|gimnasio|gym|peluqu|barber|manicur|belleza|ropa|calzado|indument/i],
  ['ocio',       /entreten|cine|salida|viaje|vacacion|hotel|juego|streaming|spotify|netflix|regalo|electron|tecnolog|celular|compra/i],
  // v2.676.0: el COSTO va antes que el movimiento: "comisión de recarga" es costo
  ['costo_financiero', /interes|comision|costo financ|cargo financ/i],
  ['financiero', /transfer|recarga|refinanc|flex|interno|ajuste|prestamo|credito/i],
  ['ingresos',   /sueldo|ingreso|rendimient|reintegr|cobro|honorar|aguinaldo|venta/i],
]

/**
 * Qué bloque le toca a una categoría.
 * Manda lo que el usuario haya elegido; si no, el default conocido; si no, se
 * adivina por el nombre; y como último recurso, "Sin agrupar".
 */
export function grupoDeCategoria(cat) {
  if (!cat) return GRUPO_POR_DEFECTO
  // v2.460.0: se confía en el bloque elegido aunque no sea de fábrica — desde
  // esta versión puede ser uno propio, y acá no tenemos la lista del hogar. Si
  // ese bloque ya no existe, `grupoVisibleDeCategoria` la manda a "Sin agrupar":
  // una categoría nunca puede quedar fuera de todos los bloques.
  if (cat.grupo) return cat.grupo
  if (GRUPO_DE_DEFAULT[cat.value]) return GRUPO_DE_DEFAULT[cat.value]

  const texto = `${cat.nombre || ''} ${cat.value || ''}`
  // Una categoría de ingreso va a Ingresos salvo que el nombre diga otra cosa
  for (const [id, re] of PISTAS) {
    if (re.test(texto)) return id
  }
  if (cat.direccion === 'ingreso') return 'ingresos'
  return GRUPO_POR_DEFECTO
}

/**
 * v2.460.0: EL BLOQUE EN EL QUE SE VE.
 *
 * Igual que `grupoDeCategoria`, pero contra los bloques que existen HOY en este
 * hogar. Si borraste el bloque en el que estaba, la categoría cae en "Sin
 * agrupar" en vez de desaparecer de la pantalla.
 */
export function grupoVisibleDeCategoria(cat, overrides) {
  const g = grupoDeCategoria(cat)
  const lista = Array.isArray(overrides) ? overrides : bloquesDelHogar(overrides)
  return lista.some(b => b.id === g) ? g : GRUPO_POR_DEFECTO
}

/**
 * v2.820.0: ¿sirve esta categoría para un movimiento de esa dirección?
 * Una categoría hecha a mano nace con `direccion: 'egreso'` aunque viva en el
 * bloque 💰 Ingresos ("Sueldo"): filtrando solo por `direccion`, "Si te paga"
 * ofrecía Rendimientos y Reintegros y escondía el sueldo. Para INGRESO, todo
 * lo que está en el bloque Ingresos sirve, diga lo que diga el campo.
 */
export function sirveParaDireccion(cat, direccion, overrides) {
  if (!direccion || !cat) return true
  if (!cat.direccion || cat.direccion === 'ambos' || cat.direccion === direccion) return true
  return direccion === 'ingreso' && grupoVisibleDeCategoria(cat, overrides) === 'ingresos'
}

/**
 * Agrupa una lista de categorías en bloques, con el total de cada uno.
 * `totalDe(cat)` y `usoDe(cat)` se inyectan para no atar esto a ninguna
 * fuente de datos. Los bloques vacíos no se devuelven.
 */
// v2.294.0: `overrides` = hogar.bloquesCategoria, para que los encabezados
// salgan con el nombre que le puso la casa
export function agruparCategorias(categorias = [], totalDe = () => 0, usoDe = () => 0, overrides = null) {
  const lista = bloquesDelHogar(overrides)
  const porGrupo = {}
  ;(Array.isArray(categorias) ? categorias : []).forEach(cat => {
    const g = grupoVisibleDeCategoria(cat, lista)
    if (!porGrupo[g]) porGrupo[g] = []
    porGrupo[g].push(cat)
  })

  return lista
    .filter(g => porGrupo[g.id]?.length)
    .map(g => {
      const cats = porGrupo[g.id]
      const total = Math.round(cats.reduce((s, c) => s + (Number(totalDe(c)) || 0), 0) * 100) / 100
      return {
        ...g,
        categorias: cats,
        total,
        movimientos: cats.reduce((s, c) => s + (Number(usoDe(c)) || 0), 0),
        // Cuenta como gasto todo menos ingresos y lo financiero: sirve para el
        // total de "cuánto se fue" sin contar dos veces.
        esGasto: g.id !== 'ingresos' && g.id !== 'financiero',
      }
    })
}

/**
 * v2.814.0: las categorías que caen en un bloque (contra los bloques de HOY
 * del hogar). Es lo que se ofrece al "cambiar el bloque" de un movimiento: el
 * bloque sale de la categoría, así que cambiarlo ES elegir una categoría de
 * ese bloque. Sin las ocultas.
 */
export function categoriasDelBloque(categorias = [], bloqueId, overrides = null) {
  const bloques = Array.isArray(overrides) ? overrides : bloquesDelHogar(overrides)
  return (categorias || [])
    .filter(c => c && !c.oculto && !c.historica && c.value && c.value !== 'otro' && grupoVisibleDeCategoria(c, bloques) === bloqueId)
}
