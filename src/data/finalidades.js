// src/data/finalidades.js
//
// v2.471.0: ¿PARA QUÉ FUE ESTE GASTO?
//
// La categoría dice QUÉ compraste. No dice PARA QUÉ. Y esa es la pregunta que
// hay que contestar para decidir dónde recortar:
//
//   🍬 Golosinas $5.813  → barritas para el submarino  → se puede evitar
//   🍬 Golosinas $16.620 → para el colegio de los chicos → no se puede
//
// Las dos son "Golosinas" y tienen que seguir siéndolo: partir la categoría en
// tres ("Golosinas casa", "Golosinas colegio", "Golosinas cumpleaños") es
// multiplicar categorías para meter adentro del NOMBRE una información que es
// del movimiento. Por eso la finalidad es una SEGUNDA DIMENSIÓN: se guarda en
// el comprobante, al lado de la categoría, y no la reemplaza ni la modifica.
//
// ⚠️ Y por eso mismo la finalidad NO cambia el bloque. El bloque es una
// propiedad de la CATEGORÍA —lo comparten todos sus movimientos—, así que si
// marcar "Extra/Ocio" en una compra de golosinas moviera "Golosinas" al bloque
// Ocio, se llevaría puestas también las del colegio. Sería justo el problema
// que esto viene a resolver. El análisis por finalidad vive aparte, que es
// donde tiene sentido.

/**
 * Los siete destinos. `color` es el rol de Tailwind; `pregunta` es la ayuda
 * corta que se lee abajo del selector cuando lo elegís.
 */
import { pideFinalidadPorNaturaleza } from '../utils/naturaleza' // v2.579.0

export const FINALIDADES = [
  { id: 'necesario', emoji: '🟢', label: 'Necesario', color: 'emerald',
    // v2.825.0: la regla madre — la finalidad es el PAPEL que el gasto cumple en
    // el hogar, no si se podía evitar (casi todo se puede evitar).
    ayuda: 'Cubre una necesidad real o una obligación concreta: básica, familiar, escolar, laboral o contractual',
    // v2.827.0: la explicación larga, la de Categorías → 🎯 Finalidades
    descripcion: 'Gastos que cubren una necesidad real o una obligación del hogar.',
    evitable: false },
  { id: 'variable', emoji: '🟡', label: 'Variable', color: 'amber',
    ayuda: 'Habitual y propio de la vida del hogar, con margen para ajustar cuánto, cuándo o a qué nivel',
    descripcion: 'Es un gasto habitual o esperado, pero podés ajustar cuánto o cuándo gastar.',
    evitable: false },
  { id: 'ocio', emoji: '🔴', label: 'Extra / Ocio', color: 'rose',
    ayuda: 'Principalmente discrecional o recreativo: salidas, entretenimiento, gustos personales',
    descripcion: 'Gastos principalmente recreativos, discrecionales o prescindibles.',
    evitable: true },
  { id: 'trabajo', emoji: '🔵', label: 'Trabajo', color: 'blue',
    ayuda: 'Para producir, mantener o facilitar un trabajo o una actividad que genera ingresos',
    descripcion: 'Gastos para producir, mantener o facilitar un trabajo o una actividad que genera ingresos.',
    evitable: false },
  { id: 'extraordinario', emoji: '🟣', label: 'Extraordinario', color: 'purple',
    ayuda: 'Excepcional: sale claramente de la dinámica habitual del hogar (no alcanza con que sea caro o único)',
    descripcion: 'Gastos excepcionales que salen de la dinámica habitual del hogar.',
    evitable: false },
  // ⚠️ v2.649.0: LA AYUDA DECÍA SOLO "deuda, financiación o refinanciación".
  //
  // "Con respecto a los impuestos, ¿no tendríamos que hacer otra categoría
  // dentro de finalidad? ¿O dónde los tendría que ubicar?"
  //
  // La duda la causaba este texto. Una retención de IIBB no es deuda ni
  // financiación, pero es exactamente lo mismo de fondo: plata que se va por
  // MOVER o TENER plata, sin que hayas comprado nada. Lo mismo la comisión de
  // mantenimiento, el impuesto al cheque o el impuesto de sellos.
  //
  // ⚠️ Y NO se hizo una finalidad "Impuestos": "Impuestos" ya es una
  // CATEGORÍA, y la finalidad contesta otra pregunta (v2.523.0: el bloque mide
  // DÓNDE gastaste, la finalidad PARA QUÉ). Una finalidad "Impuestos" pondría
  // el monotributo (que es costo de trabajar), la patente (costo de tener el
  // auto) y una retención bancaria en el mismo balde — tres "para qué"
  // distintos— y encima duplicaría la categoría. Dos taxonomías para lo mismo
  // es el error que el proyecto ya evitó en los informes.
  { id: 'financiero', emoji: '⚫', label: 'Financiero', color: 'slate',
    ayuda: 'Cuesta mover o tener la plata: intereses, comisiones, retenciones e impuestos bancarios. No compraste nada',
    evitable: false },
  { id: 'otro', emoji: '⚪', label: 'Otro', color: 'gray',
    ayuda: 'Para revisar después',
    evitable: false },
]

// Las cinco que entran en una fila y resuelven el 95% de los casos. Las otras
// dos aparecen con "⚙️ Más opciones": cargar un gasto no puede volverse más
// lento por dos casos que aparecen una vez cada veinte.
export const FINALIDADES_RAPIDAS = ['necesario', 'variable', 'ocio', 'trabajo', 'extraordinario']

export const finalidadInfo = (id) =>
  FINALIDADES.find(f => f.id === id) || null

/** La etiqueta corta para una lista: "🔴 Extra / Ocio". */
export const labelFinalidad = (id) => {
  const f = finalidadInfo(id)
  return f ? `${f.emoji} ${f.label}` : ''
}

/** ¿Es plata que se podría no haber gastado? Hoy: solo Extra / Ocio. */
export const esEvitable = (id) => !!finalidadInfo(id)?.evitable

// v2.481.0: el motor de sugerencia se mudó a `utils/finalidad.js`.
//
// Acá quedaba una lista de palabras sueltas donde la primera que enganchaba
// ganaba, y eso clasificaba "regalo para la maestra del colegio" como
// Necesario. Leer el conjunto —qué se compró vs. para qué— es cálculo, y el
// cálculo va en utils/ (como `tarjetas.js`). En este archivo queda la LISTA
// de finalidades, que es un dato.
// v2.579.0: quién contesta si un movimiento pide finalidad.

/**
 * ¿Este movimiento tiene que contestar la pregunta?
 *
 * Solo los gastos de verdad. Un ingreso, una transferencia entre cuentas
 * propias, una recarga o un ajuste no se hicieron "para" nada: pedirles una
 * finalidad es sumar un paso que no aporta y ensuciar las estadísticas.
 */
export function pideFinalidad(c) {
  if (!c) return false
  // ⚠️ v2.579.0: la contesta `naturaleza.js`, que es quien sabe qué clase de
  // movimiento es esto. Acá había una copia de la misma regla —interna,
  // rendimiento, ajuste, recarga, tipos de gasto— y dos lugares contestando lo
  // mismo se separan a la primera corrección que se hace en uno solo. Esta
  // versión además reconoce los movimientos financieros, que la copia no veía.
  return pideFinalidadPorNaturaleza(c)
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.521.0: EL TOPE DE UNA FINALIDAD.
//
// Los topes de la v2.519.0 son por categoría y por bloque, y los dos son
// propiedades de la CATEGORÍA. La finalidad es la otra dimensión —para qué fue
// ese gasto, no qué se compró— así que su tope es otra pregunta:
//
//   tope de bloque      "no más de $200.000 en Ocio y compras"
//   tope de finalidad   "no más de $150.000 en cosas que se podrían evitar"
//
// La segunda cruza bloques: unas golosinas del kiosco y una salida son la
// misma finalidad y viven en categorías distintas. Por eso no se puede sacar
// del tope del bloque, y por eso vive acá.
//
// Se guarda en el hogar (`hogar.topesFinalidad`), como los bloques: la
// finalidad no es una colección, es una lista fija del código.

/**
 * Limpia el mapa de topes por finalidad antes de guardarlo.
 *
 * ⚠️ Es una lista blanca, como las de los bloques y las categorías — y esas ya
 * se comieron campos en silencio tres veces (`grupo` v2.264.0, `pos` v2.462.0,
 * `oculto` v2.465.0). Acá los campos son solo dos, y hay una prueba.
 */
export function limpiarTopesFinalidad(mapa) {
  const out = {}
  Object.entries(mapa || {}).forEach(([id, v]) => {
    if (!FINALIDADES.some(f => f.id === id)) return   // una finalidad que no existe
    const dato = {}
    const tope = Number(v?.tope)
    if (Number.isFinite(tope) && tope > 0) dato.tope = tope
    const porMes = {}
    Object.entries(v?.topes || {}).forEach(([mes, n]) => {
      if (!/^\d{4}-\d{2}$/.test(mes)) return
      const x = Number(n)
      if (Number.isFinite(x) && x >= 0) porMes[mes] = x
    })
    if (Object.keys(porMes).length) dato.topes = porMes
    // v2.552.0: el tope SEMANAL, con la misma forma. Cuarta vez que un campo
    // nuevo tiene que acordarse de entrar en una lista blanca: hay prueba.
    const topeSem = Number(v?.topeSemana)
    if (Number.isFinite(topeSem) && topeSem > 0) dato.topeSemana = topeSem
    const porSemana = {}
    Object.entries(v?.semanas || {}).forEach(([sem, n]) => {
      if (!/^\d{4}-W\d{2}$/.test(sem)) return
      const x = Number(n)
      if (Number.isFinite(x) && x >= 0) porSemana[sem] = x
    })
    if (Object.keys(porSemana).length) dato.semanas = porSemana
    if (Object.keys(dato).length) out[id] = dato
  })
  return out
}

/** El mapa con el tope de una finalidad cambiado, sin pisar el resto. */
export function conTopeFinalidad(mapa, id, datos = {}) {
  const previos = (mapa && typeof mapa === 'object') ? mapa : {}
  if (!id) return limpiarTopesFinalidad(previos)
  return limpiarTopesFinalidad({
    ...previos,
    [id]: { ...(previos[id] || {}), ...datos },
  })
}

/** Lo guardado para una finalidad, listo para `topeDelMes`. */
export const topesDeFinalidad = (mapa, id) => (mapa && mapa[id]) || {}
