// src/utils/claseIngreso.js
//
// v2.609.0: QUÉ TIPO DE INGRESO ES, DEDUCIDO DE LO QUE YA CLASIFICASTE.
//
// "Ya pasó varias veces que la AYUDA se clasifica como genuino pero no lo es.
// Quisiera poder determinar el tipo de ingreso en base a los que ya tenemos
// guardados de los meses anteriores — creo que ese dato lo tenemos."
//
// ─── EL DEFECTO ───
//
// `claseIngresoDe` devolvía `clase_ingreso || 'genuino'`. O sea: un movimiento
// que nadie clasificó se contaba como ingreso propio, y la pantalla lo mostraba
// con "✓ Genuino" puesto — indistinguible de uno que vos sí elegiste.
//
// ⚠️ Eso es una RESPUESTA INVENTADA, la misma familia de error que "0% sobre
// algo que nadie limitó" o "una cuenta nunca verificada no es 🟢 conciliada".
// Y no es cosmético: "Genuino" es el número que la app usa como tu ingreso
// real, así que una transferencia de tu viejo para pagar impuestos inflaba tus
// ingresos propios en $200.000 sin que nada lo dijera.
//
// ─── LA HUELLA LA DEJA EL USO ───
//
// El dato existe, como dice el pedido: los ingresos que SÍ clasificaste. Si las
// cinco transferencias anteriores de "Papa" las marcaste como Ayuda, la sexta
// es Ayuda. Igual con la categoría: si todo lo que va a la categoría "Ayuda"
// lo marcaste como ayuda, un ingreso nuevo con esa categoría ya se sabe.
//
// ⚠️ NO es una lista de palabras escrita en el código. Es la misma decisión que
// en `candidatosPagoViejo` (v2.599.0): una lista ("papa", "mama", "ayuda")
// jamás sabría que a tu suegra le decís "Mabel", y habría que mantenerla. Esto
// mejora solo con cada ingreso que clasificás, y se corrige solo si cambiás de
// idea.
//
// ⚠️ Y LO EXPLÍCITO SIEMPRE MANDA. Si el movimiento tiene `clase_ingreso`, eso
// es lo que vale: nada deducido puede pisar lo que alguien eligió a mano.

import { CLASES_FIJAS, esClaseFija, ICONO_SIN_CONFIGURAR,
         nombreDesdeKey } from '../data/clasesIngreso' // v2.655.0

const norm = (v) => String(v || '').trim().toLowerCase()
const num = (v) => Number(v) || 0

/** La clase que alguien ELIGIÓ para este movimiento, o null si nadie la eligió. */
export const claseElegida = (c) => {
  const k = String(c?.clase_ingreso || '').trim()
  return k || null
}

/** ¿Este movimiento es un ingreso recibido, de los que llevan clase? */
const esIngresoConClase = (c) =>
  c?.tipo === 'transferencia_recibida' && (!c?.interna || !!c?.recarga_id)

// Cuánto tiene que pesar la clase ganadora para que se aplique. Con 1 ejemplo
// alcanza (es lo que pide el caso: marcás una y las demás siguen); con 1 contra
// 1 no hay regla que aprender y se deja en paz.
const MAYORIA = 2 / 3

/** De los votos { clase: veces }, la que gana — o null si están repartidos. */
function ganadora(votos) {
  const pares = Object.entries(votos)
  if (pares.length === 0) return null
  const total = pares.reduce((s, [, n]) => s + n, 0)
  const [clase, veces] = pares.sort((a, b) => b[1] - a[1])[0]
  return veces / total >= MAYORIA ? { clase, veces, total } : null
}

/**
 * El diccionario de clases, aprendido de los ingresos que YA tienen una puesta
 * a mano. Dos huellas, de la más específica a la más general:
 *
 *   emisor    → quién te mandó la plata ("Papa", "Mama", "MASDE Group")
 *   categoria → en qué la clasificaste ("Ayuda", "Reintegros")
 *
 * ⚠️ Solo votan los movimientos con `clase_ingreso` EXPLÍCITO. Si votaran los
 * que no la tienen, el 'genuino' por defecto se votaría a sí mismo y el
 * diccionario aprendería justamente el error que vino a arreglar.
 */
export function aprenderClases(comprobantes = []) {
  const porEmisor = {}, porCategoria = {}
  const sumar = (mapa, clave, clase) => {
    if (!clave) return
    if (!mapa[clave]) mapa[clave] = {}
    mapa[clave][clase] = (mapa[clave][clase] || 0) + 1
  }
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    if (!esIngresoConClase(c)) return
    const clase = claseElegida(c)
    if (!clase) return
    sumar(porEmisor, norm(c.emisor), clase)
    sumar(porCategoria, norm(c.categoria), clase)
  })
  const resolver = (mapa) => Object.fromEntries(
    Object.entries(mapa)
      .map(([k, votos]) => [k, ganadora(votos)])
      .filter(([, g]) => g))
  return { porEmisor: resolver(porEmisor), porCategoria: resolver(porCategoria) }
}

/**
 * Qué clase le corresponde a un ingreso que nadie clasificó, según el
 * diccionario. Devuelve también POR QUÉ: un dato deducido que no se explica
 * no se puede corregir cuando se equivoca.
 *
 * @returns { clase, porque, veces } | null
 */
export function claseSugerida(comp, dicc) {
  if (!comp || !dicc) return null
  if (claseElegida(comp)) return null          // ya la eligieron: no hay nada que sugerir
  if (comp.recarga_id) return null             // la recarga se reconoce sola

  const emisor = norm(comp.emisor)
  const porE = emisor ? dicc.porEmisor?.[emisor] : null
  if (porE) {
    return { clase: porE.clase, veces: porE.veces, por: 'emisor',
             porque: `${comp.emisor} te mandó plata ${porE.veces === 1 ? 'otra vez' : `${porE.veces} veces`} y así la clasificaste` }
  }
  const cat = norm(comp.categoria)
  const porC = cat ? dicc.porCategoria?.[cat] : null
  if (porC) {
    return { clase: porC.clase, veces: porC.veces, por: 'categoria',
             porque: `así clasificaste ${porC.veces === 1 ? 'el otro ingreso' : `los otros ${porC.veces} ingresos`} de esta categoría` }
  }
  return null
}

/**
 * LA CLASE DE UN INGRESO. Reemplaza al viejo `clase_ingreso || 'genuino'`.
 *
 * El orden importa y es el único que no inventa nada:
 *   1. lo que se eligió a mano
 *   2. la recarga, que se reconoce por el dato
 *   3. lo que dice el diccionario de lo ya clasificado
 *   4. recién ahí, 'genuino'
 *
 * @param dicc  opcional. Sin él se comporta como siempre — así ninguna pantalla
 *              que todavía no lo pasa cambia de números sin querer.
 */
export function claseDeIngreso(c, dicc = null) {
  const elegida = claseElegida(c)
  if (elegida) return elegida
  if (c?.recarga_id) return 'recarga'
  const sug = dicc ? claseSugerida(c, dicc) : null
  return sug?.clase || 'genuino'
}

/** ¿El 'genuino' de este movimiento lo eligió alguien, o es el por defecto? */
// v2.840.0: un Genuino que sale del historial de ESE EMISOR ("Sos San
// Bernardo, 9 veces Genuino") ya está clasificado: es la memoria, no el por
// defecto. Por categoría sola NO alcanza: que un sueldo de "Ingresos" sea
// Genuino no dice nada de la plata que te manda otra persona.
export const genuinoSinConfirmar = (c, dicc = null) =>
  !claseElegida(c) && !c?.recarga_id && claseSugerida(c, dicc)?.por !== 'emisor'
  && claseDeIngreso(c, dicc) === 'genuino'

/** Cuántos ingresos del período están sin clasificar (y cuánta plata son). */
export function sinClasificar(comprobantes = [], dicc = null) {
  const items = (Array.isArray(comprobantes) ? comprobantes : [])
    .filter(c => esIngresoConClase(c) && genuinoSinConfirmar(c, dicc))
  return {
    cantidad: items.length,
    total: Math.round(items.reduce((s, c) => s + num(c.monto), 0) * 100) / 100,
    items,
  }
}

// ─── v2.655.0: LA LISTA DE TIPOS, ARMADA EN UN SOLO LUGAR ───
//
// Es la misma forma que `armarCategorias` (`categoriasService.js`): una función
// PURA que junta las de fábrica, las del hogar y las que aparecen en los datos.
// Así la pantalla de gestión, el selector del movimiento y cualquier cosa nueva
// leen exactamente la misma lista, y no puede haber dos.
/**
 * ⚠️ LAS TRES PROCEDENCIAS, Y POR QUÉ IMPORTAN LAS TRES.
 *
 *   fija        — de fábrica. El cálculo la conoce por su key: no se borra.
 *   propia      — la creó el hogar y está en `hogar.clasesIngreso`.
 *   sinConfigurar — NO está en ningún lado, pero HAY MOVIMIENTOS usándola.
 *
 * La tercera es la que hacía falta. Los tipos que se crearon hasta la v2.654.0
 * vivían en el `localStorage` de un teléfono, así que desde cualquier otro
 * lado solo se los veía deducidos de los movimientos, con un 🏷️ genérico y sin
 * forma de tocarlos. En vez de migrarlos a ciegas —escribir en el hogar datos
 * que nadie pidió— aparecen en la lista tal como están, marcados, y se
 * adoptan cuando les ponés nombre e ícono. Un dato que se ve y se puede
 * arreglar es mejor que uno migrado en silencio.
 *
 * ⚠️ El override de una fija NO la duplica: le cambia el nombre y el ícono y
 * la deja fija. Es el mismo trato que `categoriasOverride` le da a una
 * categoría default.
 *
 * @param hogar         el doc del hogar (`clasesIngreso`)
 * @param comprobantes  para encontrar las que están en uso y contarlas
 */
export function armarClasesIngreso(hogar, comprobantes = []) {
  const propias = Array.isArray(hogar?.clasesIngreso) ? hogar.clasesIngreso : []
  const porKey = new Map()

  const label = (c) => `${c.icono} ${c.nombre}`.trim()

  CLASES_FIJAS.forEach(c => porKey.set(c.key, { ...c, origen: 'fija', label: label(c) }))

  propias.forEach(c => {
    const key = String(c?.key || '').trim()
    if (!key) return
    const base = porKey.get(key)
    const junta = {
      key,
      nombre: String(c.nombre || base?.nombre || nombreDesdeKey(key)).trim(),
      icono:  String(c.icono  || base?.icono  || ICONO_SIN_CONFIGURAR).trim(),
      desc:   String(c.desc ?? base?.desc ?? '').trim(),
      // Vestir una fija no la vuelve borrable: el cálculo la sigue conociendo.
      origen: base ? 'fija' : 'propia',
      vestida: !!base,   // una fija a la que el hogar le cambió el nombre/ícono
    }
    porKey.set(key, { ...junta, label: label(junta) })
  })

  // Las que solo existen porque hay movimientos que las usan.
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const k = String(c?.clase_ingreso || '').trim()
    if (!k || porKey.has(k)) return
    const nombre = nombreDesdeKey(k) || k
    porKey.set(k, {
      key: k, nombre, icono: ICONO_SIN_CONFIGURAR, desc: '',
      origen: 'sinConfigurar', label: `${ICONO_SIN_CONFIGURAR} ${nombre}`,
    })
  })

  return [...porKey.values()]
}

/**
 * Cuántos movimientos usa cada tipo y cuánta plata son. Es lo que convierte la
 * pantalla de gestión en algo que se puede decidir: borrar un tipo con 14
 * movimientos adentro no es lo mismo que borrar uno que nadie usó.
 */
export function usoDeClases(comprobantes = []) {
  const uso = {}
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const k = String(c?.clase_ingreso || '').trim()
    if (!k) return
    if (!uso[k]) uso[k] = { cantidad: 0, total: 0 }
    uso[k].cantidad += 1
    uso[k].total = Math.round((uso[k].total + num(c.monto)) * 100) / 100
  })
  return uso
}

export { esClaseFija }
