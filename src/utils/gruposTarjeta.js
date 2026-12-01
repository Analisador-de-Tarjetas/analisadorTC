// src/utils/gruposTarjeta.js
// v2.379.0: TUS PROPIOS GRUPOS para los gastos de tarjeta.
//
// El detalle de una tarjeta viene agrupado por PLAN DE CUOTAS: 1 pago, 3×, 6×,
// 🍊 Pago FLEX, 🏦 cargos. Eso lo decide el banco y está bien que exista, pero
// contesta "cómo lo estoy pagando", no "qué es". Dos compras en 3 cuotas pueden
// ser el supermercado y una llanta, y en la lista aparecen juntas.
//
// Acá viven los grupos que armás vos —"Casa", "Auto", "Regalos", lo que sea— y
// que se pueden colgar de cualquier gasto de tarjeta. No reemplazan al plan de
// cuotas: son otra forma de mirar la misma lista, y en el detalle se elige con
// qué criterio agrupar.
//
// Por qué no usar las categorías del hogar: una categoría es del MOVIMIENTO
// (comida, ocio) y la usa toda la app para el gasto real. Esto es una etiqueta
// de la TARJETA, sirve para leer el resumen y no tiene por qué coincidir — el
// mismo grupo "Vacaciones" puede tener nafta, comida y ocio adentro.
//
// Se guardan en el hogar (los ve toda la casa) y en cada comprobante queda solo
// el id, en `grupo_tarjeta`.

import { sinAcentos } from './textoPlano' // v2.832.0
const limpio = (s) => String(s ?? '').trim()

/** Los colores disponibles, con los mismos nombres que `ESTILOS_PLAN`. */
export const COLORES_GRUPO = [
  { id: 'blue',    label: 'Azul' },
  { id: 'emerald', label: 'Verde' },
  { id: 'purple',  label: 'Violeta' },
  { id: 'amber',   label: 'Amarillo' },
  { id: 'orange',  label: 'Naranja' },
  { id: 'rose',    label: 'Rosa' },
  { id: 'red',     label: 'Rojo' },
  { id: 'fuchsia', label: 'Fucsia' },
  { id: 'slate',   label: 'Gris' },
]
export const COLOR_POR_DEFECTO = 'blue'

/** Un id corto y estable para un grupo nuevo. */
export const nuevoGrupoId = () =>
  `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

/** Los grupos del hogar, normalizados y ordenados como los dejaste. */
export function gruposDelHogar(hogar) {
  const lista = Array.isArray(hogar?.gruposTarjeta) ? hogar.gruposTarjeta : []
  return lista
    .filter(g => g && limpio(g.id) && limpio(g.nombre))
    .map((g, i) => ({
      id: limpio(g.id),
      nombre: limpio(g.nombre),
      icono: limpio(g.icono) || '🏷️',
      color: COLORES_GRUPO.some(c => c.id === g.color) ? g.color : COLOR_POR_DEFECTO,
      orden: Number.isFinite(Number(g.orden)) ? Number(g.orden) : i,
    }))
    .sort((a, b) => a.orden - b.orden)
}

/** El grupo de un gasto, o null si no le pusiste ninguno. */
export function grupoDeGasto(comp, grupos = []) {
  const id = limpio(comp?.grupo_tarjeta)
  if (!id) return null
  return grupos.find(g => g.id === id) || null
}

/**
 * Cuánto suma cada grupo en una lista de cuotas, con los que no tienen grupo
 * juntos al final. Devuelve también los grupos vacíos afuera, para no dibujar
 * secciones sin nada adentro.
 */
export function agruparCuotasPorGrupo(cuotas = [], grupos = []) {
  const acc = new Map()
  const tocar = (clave, info) => {
    if (!acc.has(clave)) acc.set(clave, { clave, ...info, total: 0, cuotas: [] })
    return acc.get(clave)
  }
  ;(cuotas || []).forEach(q => {
    const g = grupoDeGasto(q?.comp, grupos)
    const a = g
      ? tocar(g.id, { nombre: g.nombre, icono: g.icono, color: g.color, orden: g.orden })
      : tocar('__sin__', { nombre: 'Sin grupo', icono: '➖', color: 'slate', orden: 9999 })
    a.total += Number(q?.montoCuota) || 0
    a.cuotas.push(q)
  })
  return [...acc.values()]
    .map(a => ({ ...a, total: Math.round(a.total * 100) / 100, cantidad: a.cuotas.length }))
    .sort((a, b) => a.orden - b.orden || b.total - a.total)
}

/**
 * v2.538.0: FAMILIAS DE GRUPOS.
 *
 * Con el uso, los nombres se escriben solos con una forma: "1 pago - OCIO",
 * "1 pago - Supermercado", "1 pago - Servicios"… Nueve de quince grupos
 * arrancaban igual, y el rótulo que uno viene a leer —OCIO, Supermercado—
 * quedaba después de tres palabras repetidas.
 *
 * Esto junta los que comparten lo que está ANTES del " - " y arma un techo
 * plegable. No renombra nada: el nombre que pusiste queda igual, y adentro de
 * la familia se muestra solo la parte que cambia (`corto`).
 *
 * ⚠️ Una familia de UNO no es una familia (`sola`): se dibuja como estaba y con
 * el nombre entero, porque sacarle el "1 pago -" sin un techo arriba que lo
 * diga sería perder el dato.
 *
 * El orden es el de los grupos que entran (que ya viene ordenado por tu
 * catálogo): la familia aparece donde aparecía su primer grupo, así lo que
 * estaba arriba sigue arriba.
 *
 * @param grupos la salida de `agruparCuotasPorGrupo`
 */
export function agruparEnFamilias(grupos = []) {
  const partir = (nombre) => {
    const m = /^(.+?)\s+-\s+(.+)$/.exec(limpio(nombre))
    return m ? [m[1].trim(), m[2].trim()] : [null, limpio(nombre)]
  }
  const orden = []
  const acc = new Map()
  ;(grupos || []).forEach(g => {
    const [familia, corto] = partir(g?.nombre)
    // Sin prefijo, cada grupo es su propia familia (y se dibuja como siempre).
    const clave = familia ? `fam:${familia.toLowerCase()}` : `solo:${g?.clave}`
    if (!acc.has(clave)) {
      acc.set(clave, { clave, familia, grupos: [], total: 0, cantidad: 0 })
      orden.push(clave)
    }
    const f = acc.get(clave)
    f.grupos.push({ ...g, corto })
    f.total += Number(g?.total) || 0
    f.cantidad += Number(g?.cantidad) || 0
  })
  return orden.map(k => acc.get(k)).map(f => ({
    ...f,
    total: Math.round(f.total * 100) / 100,
    sola: f.grupos.length < 2,
  }))
}

/** Sacar un grupo del catálogo (los gastos que lo tenían quedan "sin grupo"). */
export const quitarGrupo = (grupos, id) => grupos.filter(g => g.id !== id)

/**
 * v2.381.0: SUGERENCIAS, sacadas de lo que ya tenés cargado.
 *
 * Arrancar de cero con un campo de texto vacío es la peor parte de cualquier
 * catálogo: hay que inventar los nombres antes de saber qué grupos te van a
 * servir. Pero los grupos ya existen en tus datos — los planes de cuotas que
 * usás, las recargas, los cargos del banco, las categorías con las que venís
 * etiquetando. Esto los propone, con el color que ya tienen en la app.
 *
 * Se ordenan por la PLATA que representa cada uno, no alfabéticamente: el
 * primero que ves es el que más te conviene separar. Y no se propone lo que ya
 * creaste (comparando por nombre, sin acentos ni mayúsculas).
 *
 * @param gastos          los `pago_tarjeta` de tus tarjetas
 * @param grupos          los que ya tenés, para no repetirlos
 * @param labelCategoria  (value) => 'Comida' — para nombrar las de categoría
 * @param esCargo/esRefi  los mismos criterios que usa el resto de la app
 */
export function sugerenciasDeGrupos({
  gastos = [], grupos = [], labelCategoria = (v) => v,
  esCargo = () => false, esRefi = () => false, max = 8,
} = {}) {
  const monto = (c) => Math.abs(Number(c?.monto) || 0)
  const acc = new Map()
  const sumar = (clave, info, c) => {
    if (!acc.has(clave)) acc.set(clave, { ...info, total: 0, cantidad: 0 })
    const a = acc.get(clave)
    a.total += monto(c)
    a.cantidad += 1
  }

  ;(gastos || []).forEach(c => {
    if (!c) return
    // 1. Lo que NO es una compra tuya va primero, porque es lo que más ensucia
    //    la lista mezclado con el resto.
    if (c.recarga_id) {
      sumar('recargas', { nombre: 'Recargas', icono: '🔁', color: 'blue',
                          motivo: 'plata que te adelantaste con la tarjeta' }, c)
      return
    }
    if (esCargo(c)) {
      sumar('cargos', { nombre: 'Intereses y cargos', icono: '🏦', color: 'rose',
                        motivo: 'intereses, punitorios, IVA y sellos' }, c)
      return
    }
    if (esRefi(c)) {
      sumar('flex', { nombre: 'Refinanciaciones', icono: '🍊', color: 'fuchsia',
                      motivo: 'las opciones elegidas / Pago FLEX' }, c)
      return
    }
    // 2. El plan de cuotas con el que la compraste
    const n = Math.max(Math.round(Number(c.cuotas)) || 1, 1)
    sumar(`plan-${n}`, {
      nombre: n === 1 ? 'Compras en 1 pago' : `Compras en ${n} cuotas`,
      icono: n === 1 ? '🧾' : '▭',
      color: COLOR_PLAN[n] || 'slate',
      motivo: n === 1 ? 'lo que pagás de una' : `los planes de ${n}`,
    }, c)
    // 3. Y la categoría con la que ya lo venías etiquetando
    const cat = limpio(c.categoria)
    if (cat && cat !== 'otro') {
      sumar(`cat-${cat}`, {
        nombre: limpio(labelCategoria(cat)) || cat,
        icono: '🏷️', color: 'purple', motivo: 'por la categoría del gasto',
      }, c)
    }
  })

  const yaEstan = new Set(grupos.map(g => normalizar(g.nombre)))
  return [...acc.values()]
    .filter(x => x.cantidad > 0 && !yaEstan.has(normalizar(x.nombre)))
    .map(x => ({ ...x, total: Math.round(x.total * 100) / 100 }))
    .sort((a, b) => b.total - a.total)
    .slice(0, max)
}

// Los colores de los planes, iguales a los de `colorDePlan` en utils/tarjetas.
// Se copian y no se importan para no atar este catálogo a la capa de tarjetas
// por una tabla de seis entradas.
const COLOR_PLAN = { 1: 'emerald', 3: 'blue', 6: 'purple', 9: 'amber', 12: 'orange', 18: 'red' }

const normalizar = (s) => sinAcentos(s).trim()
