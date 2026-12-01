// src/utils/panoramaTopes.js
//
// ─── v2.656.0: TODOS LOS TOPES, EN UNA SOLA PANTALLA ───
//
// "Me gustaría que agreguemos un botón que sea TOPES, que ahí dentro estén
// todos los diferentes topes que se fueron agregando a lo largo de toda la
// app, o sea que sea bien completo, separado por cada categoría y todo de
// dónde están, como una administración de los topes. De paso que plantee poner
// tope a cierta cosa que vea como posible."
//
// ⚠️ POR QUÉ HACÍA FALTA: LOS TOPES SE FUERON SUMANDO DE A UNO.
//
// La v2.519.0 trajo el de categoría y el de bloque, la v2.521.0 el de
// finalidad, la v2.552.0 el semanal, la v2.585.0 el de cada persona. Cada uno
// se pone en la pantalla donde vive lo que limita —que está bien, porque ahí es
// donde se entiende— pero eso dejó la respuesta a "¿qué límites tengo puestos?"
// repartida en cinco lugares. Y un tope que no sabés que existe no te frena, y
// uno que te falta no se nota.
//
// ⚠️ ACÁ NO SE CALCULA PLATA. Es la misma regla que los informes (v2.515.0):
// cada número entra YA calculado por la función que lo usa en su pantalla
// —`gastoRealPorCategoria`, `gastadoPorBloque`, `topeDelMes`— y esto solo los
// junta y los ordena. Si esta pantalla sumara por su cuenta, sería un sexto
// número que tarde o temprano deja de coincidir con los otros cinco.
import { topeDelMes, topeEsDelMes, estadoDeTope } from './topes'
import { FINALIDADES } from '../data/finalidades'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(num(n) * 100) / 100

/**
 * Las cinco FAMILIAS de tope, con dónde vive cada una.
 *
 * `donde` no es decorativo: es lo que convierte la pantalla en navegable. Una
 * lista de topes sin decir desde dónde se cambia cada uno es un informe, no una
 * administración.
 */
export const FAMILIAS = [
  { id: 'bloque',    icono: '🧱', label: 'Por bloque',
    donde: 'Admin → Categorías → vista Bloques',
    ayuda: 'Un bloque junta varias categorías: mide DÓNDE se te va la plata.' },
  { id: 'categoria', icono: '🏷️', label: 'Por categoría',
    donde: 'Admin → Categorías',
    ayuda: 'El límite más fino: una categoría sola.' },
  { id: 'finalidad', icono: '🎯', label: 'Por finalidad',
    donde: 'Admin → Categorías → vista 🎯 Finalidad',
    ayuda: 'Mide PARA QUÉ fue, cruzando bloques: el kiosco y una salida son la misma finalidad.' },
  { id: 'miembro',   icono: '👤', label: 'Por persona',
    donde: 'Admin → Cuentas → la persona',
    ayuda: 'Lo que gasta cada uno del hogar, sumando todas sus cuentas.' },
  { id: 'cuenta',    icono: '💳', label: 'Por cuenta',
    donde: 'Admin → Cuentas → la cuenta',
    ayuda: 'Lo que sale de una cuenta puntual.' },
]

export const familiaDe = (id) => FAMILIAS.find(f => f.id === id) || null

/**
 * v2.803.0: las entidades de cada familia, con su tope adentro. Las arman 🎯
 * Topes y el Centinela: si cada uno las leyera a su manera, uno vería un tope
 * que el otro no.
 * @param bloques    `bloquesDelHogar(hogar.bloquesCategoria)`
 */
export function entidadesDeTopes({ bloques = [], categorias = [], topesFinalidad = {} } = {}) {
  return {
    bloque:    bloques.filter(b => !b.oculto),
    categoria: categorias.filter(c => c.direccion !== 'ingreso')
                         .map(c => ({ ...c, id: c.value, nombre: c.nombre || c.label })),
    finalidad: FINALIDADES.map(f => ({
      ...f, id: f.id, nombre: f.label || f.nombre, icono: f.emoji || '',
      ...(topesFinalidad?.[f.id] || {}),
    })),
    miembro: [], cuenta: [],
  }
}

/**
 * UN renglón del panorama. La entidad ya trae su tope adentro (`tope`/`topes`),
 * así que se lee con `topeDelMes` — la misma función que usa la pantalla donde
 * se pone, para que no haya dos formas de leer el mismo campo.
 *
 * ⚠️ `gastado` ENTRA, no se calcula. Ver el encabezado.
 */
function renglon(entidad, { gastado = 0, mes = '' } = {}) {
  const tope = topeDelMes(entidad, mes)
  const hay = tope > 0
  const st = hay ? estadoDeTope({ tope, gastado }) : null
  return {
    id: entidad?.id ?? entidad?.value ?? entidad?.key ?? '',
    nombre: entidad?.nombre || entidad?.label || '',
    icono: entidad?.icono || '',
    tope,
    hayTope: hay,
    // ⚠️ Un tope puesto SOLO para este mes no es lo mismo que el de siempre
    // (v2.520.0): el de siempre es el que hace que exista en octubre sin que
    // nadie lo cargue. Que se distingan es medio punto de la pantalla.
    soloEsteMes: hay && topeEsDelMes(entidad, mes),
    gastado: r2(gastado),
    // Sin tope NO se inventa un estado: 0% sobre algo que nadie limitó es una
    // respuesta inventada (v2.519.0).
    estado: st,
    // ⚠️ Aplanados a propósito. `estadoDeTope` devuelve `{ ..., estado: ESTADOS.x }`,
    // así que la banda quedaba en `renglon.estado.estado.id` — tres niveles para
    // preguntar de qué color va. La pantalla y las pruebas leen `banda` y `pct`;
    // `estado` queda entero para quien necesite el resto (restante, exceso…).
    banda: st ? st.estado.id : null,
    pct:   st ? st.pct : null,
  }
}

/**
 * EL PANORAMA ENTERO.
 *
 * Todo se INYECTA: las entidades y cuánto gastó cada una. Esta función no sabe
 * leer Firebase ni sumar movimientos — igual que `informes/bloquesMes.js`
 * recibe `bloquesHogar` y `bloqueDe` desde la pantalla.
 *
 * @param entidades  { bloque: [], categoria: [], finalidad: [], miembro: [], cuenta: [] }
 * @param gastado    { bloque: {id: n}, categoria: {...}, ... }
 * @param mes        'YYYY-MM'
 */
export function panoramaTopes({ entidades = {}, gastado = {}, mes = '' } = {}) {
  const grupos = FAMILIAS.map(f => {
    const lista = Array.isArray(entidades[f.id]) ? entidades[f.id] : []
    const gastos = gastado[f.id] || {}
    const items = lista
      .map(e => renglon(e, { gastado: num(gastos[e?.id ?? e?.value ?? e?.key]), mes }))
      .filter(r => r.id !== '')
    const conTope = items.filter(r => r.hayTope)
    return {
      ...f,
      items: [...items].sort(ordenar),
      conTope: conTope.length,
      sinTope: items.length - conTope.length,
      // Los totales son SOLO de lo que tiene tope: sumar el gastado de lo que
      // nadie limitó adentro de "usaste X de Y" mezclaría dos cosas.
      tope:    r2(conTope.reduce((s, r) => s + r.tope, 0)),
      gastado: r2(conTope.reduce((s, r) => s + r.gastado, 0)),
    }
  })

  const todos = grupos.flatMap(g => g.items.map(r => ({ ...r, familia: g.id })))
  const conTope = todos.filter(r => r.hayTope)

  return {
    grupos,
    resumen: {
      cuantos:   conTope.length,
      sinTope:   todos.length - conTope.length,
      pasados:   conTope.filter(r => r.banda === 'pasado').length,
      excedidos: conTope.filter(r => r.banda === 'excedido').length,
      cerca:     conTope.filter(r => r.banda === 'cerca').length,
      tope:    r2(conTope.reduce((s, r) => s + r.tope, 0)),
      gastado: r2(conTope.reduce((s, r) => s + r.gastado, 0)),
    },
    // Lo que se pasó, junto y arriba de todo: es lo único de esta pantalla que
    // pide una decisión hoy.
    alerta: conTope
      .filter(r => r.pct !== null && r.pct >= 100)
      .sort((a, b) => b.pct - a.pct),
  }
}

// Primero lo que se pasó, después lo que más consume, y al final lo que no
// tiene tope: el orden de lo que pide atención.
function ordenar(a, b) {
  if (a.hayTope !== b.hayTope) return a.hayTope ? -1 : 1
  if (a.hayTope) return (b.pct || 0) - (a.pct || 0)
  return b.gastado - a.gastado
}

// ─────────────────────────────────────────────────────────────────────────────
/**
 * ⚠️ v2.656.0: "QUE PLANTEE PONER TOPE A CIERTA COSA QUE VEA COMO POSIBLE".
 *
 * Una sugerencia de tope solo sirve si trae el NÚMERO y de dónde sale. "Poné
 * un tope en Supermercado" no ayuda: la pregunta que frena es "¿de cuánto?".
 *
 * ⚠️ Y no se sugiere sobre UN mes. Un mes puede ser raro —el de las vacaciones,
 * el del arreglo del auto— y un tope calculado ahí nace mal: o te aprieta todos
 * los meses o no limita nada. Se pide historial y se dice cuántos meses lo
 * respaldan, para que se pueda desconfiar del número.
 *
 * El tope propuesto es el PROMEDIO, no el máximo ni el mínimo. El máximo
 * legitima el peor mes; el mínimo es un límite que vas a romper siempre y que
 * deja de significar algo a la tercera vez.
 *
 * @param items     renglones sin tope (de `panoramaTopes`), con su `familia`
 * @param historial { [id]: [n, n, n] } lo gastado en cada uno de los últimos meses
 * @param minMeses  cuántos meses hacen falta para animarse a proponer
 */
export function sugerenciasDeTope(items = [], historial = {}, { minMeses = 3, cuantas = 5 } = {}) {
  return (Array.isArray(items) ? items : [])
    .filter(r => r && !r.hayTope)
    .map(r => {
      const serie = (historial[r.id] || []).map(num).filter(n => n > 0)
      if (serie.length < minMeses) return null
      const promedio = r2(serie.reduce((s, n) => s + n, 0) / serie.length)
      if (promedio <= 0) return null
      const maximo = r2(Math.max(...serie))
      return {
        ...r,
        meses: serie.length,
        promedio,
        maximo,
        // El tope propuesto, redondeado a mil: un límite de $47.382 es un
        // número de planilla, no una decisión que alguien vaya a recordar.
        propuesto: Math.max(1000, Math.round(promedio / 1000) * 1000),
        // ⚠️ Si un mes se despega mucho del promedio, el promedio solo miente.
        // Se dice, en vez de esconderlo adentro del número.
        irregular: maximo > promedio * 1.5,
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.promedio - a.promedio)
    .slice(0, cuantas)
}
