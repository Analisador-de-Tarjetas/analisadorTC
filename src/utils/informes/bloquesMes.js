// src/utils/informes/bloquesMes.js
//
// v2.520.0: CADA BLOQUE, MES A MES.
//
// El informe ya comparaba el período contra el anterior, pero eso contesta
// "¿gasté más o menos?" y no "¿en QUÉ estoy gastando más?". Ver Ocio de este
// mes al lado del de los cinco anteriores es otra pregunta: muestra si algo se
// está yendo de a poco, que es como se van las cosas de verdad —nunca de un mes
// para el otro, siempre de a un 8% por mes durante medio año—.
//
// ⚠️ No calcula el gasto: lo hace `gastoRealPorCategoria`, la misma función que
// usan la pantalla de Categorías y los topes. Y el bloque de cada categoría
// sale de `grupoVisibleDeCategoria`, que se inyecta porque necesita los bloques
// del hogar.
import { sumarMeses } from '../fechas'
import { mesLabelKey } from '../fechasMes'
import { variacion } from './comparar'
import { topeDelMes } from '../topes'
import { agruparPorComercio } from '../recurrencia' // v2.817.0

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])

/**
 * @param o.porCategoriaDeMes  (mesKey) => { [categoriaValue]: total }. La
 *                             inyecta quien llama, con `gastoRealPorCategoria`
 *                             sobre los comprobantes de ese mes.
 * @param o.categorias         las del hogar
 * @param o.bloques            los del hogar, ya con nombre, color y tope
 * @param o.bloqueDe           (categoria) => id del bloque visible
 * @param o.hasta              último mes de la serie ('YYYY-MM')
 * @param o.meses              cuántos meses hacia atrás, contando el último
 */
export function bloquesPorMes({
  porCategoriaDeMes = () => ({}), categorias = [], bloques = [],
  bloqueDe = () => '', hasta = '', meses = 6,
} = {}) {
  if (!hasta) return { meses: [], filas: [], totalPorMes: {}, hay: false }
  const n = Math.max(1, Math.min(24, meses))
  const claves = []
  for (let i = n - 1; i >= 0; i--) claves.push(sumarMeses(hasta, -i))

  // El gasto por bloque, mes por mes
  const porBloque = {}
  const totalPorMes = {}
  claves.forEach(mk => {
    const porCat = porCategoriaDeMes(mk) || {}
    let totalMes = 0
    lista(categorias).forEach(cat => {
      const id = bloqueDe(cat)
      if (!id) return
      const v = num(porCat[cat.value])
      if (!porBloque[id]) porBloque[id] = {}
      porBloque[id][mk] = r2((porBloque[id][mk] || 0) + v)
      totalMes = r2(totalMes + v)
    })
    totalPorMes[mk] = totalMes
  })

  const ultimo = claves[claves.length - 1]
  const anterior = claves.length > 1 ? claves[claves.length - 2] : null

  const filas = lista(bloques)
    .map(b => {
      const porMes = claves.map(mk => {
        const gastado = r2(porBloque[b.id]?.[mk] || 0)
        const tope = topeDelMes(b, mk)
        return {
          mes: mk, label: mesLabelKey(mk), gastado,
          tope, // 0 = no había tope ese mes
          // Marcar el mes en que el bloque se pasó del tope que tenía ENTONCES
          // es lo que hace que la serie sirva para algo más que mirar: es
          // "acá se fue de las manos", con el criterio de ese momento.
          paso: tope > 0 && gastado > tope,
        }
      })
      const valores = porMes.map(m => m.gastado)
      const total = r2(valores.reduce((s, v) => s + v, 0))
      const conGasto = valores.filter(v => v > 0)
      return {
        id: b.id, nombre: b.nombre, icono: b.icono, color: b.color,
        esGasto: b.id !== 'ingresos' && b.id !== 'financiero',
        porMes, total,
        promedio: conGasto.length ? r2(total / conGasto.length) : 0,
        maximo: valores.length ? Math.max(...valores) : 0,
        // El último contra el anterior: es la pregunta que uno se hace primero.
        comparacion: anterior
          ? variacion(porBloque[b.id]?.[ultimo] || 0, porBloque[b.id]?.[anterior] || 0)
          : null,
        // Y contra el promedio de los meses anteriores, que es lo que
        // distingue un mes raro de una tendencia.
        vsPromedio: (() => {
          const previos = valores.slice(0, -1).filter(v => v > 0)
          if (!previos.length) return null
          const prom = r2(previos.reduce((s, v) => s + v, 0) / previos.length)
          return variacion(valores[valores.length - 1], prom)
        })(),
      }
    })
    // Los bloques sin un peso en toda la serie no son una fila: son ruido.
    .filter(f => f.total > 0)
    .sort((a, b) => b.total - a.total)

  return {
    meses: claves.map(mk => ({ mes: mk, label: mesLabelKey(mk) })),
    filas, totalPorMes,
    ultimo, anterior,
    hay: filas.length > 0,
  }
}

/**
 * v2.603.0: LO MISMO, PERO POR CATEGORÍA.
 *
 * "Me gustaría que agreguemos un tile de comparación con meses pasados en base
 * a los diferentes gastos que se hicieron."
 *
 * La serie, la variación contra el mes anterior y la variación contra el
 * promedio de los previos son exactamente la misma cuenta que para un bloque:
 * lo único que cambia es por qué agrupás. Por eso esto NO vuelve a calcular
 * nada — arma las filas y le pasa el trabajo a `bloquesPorMes`.
 *
 * ⚠️ `porCategoriaDeMes` la inyecta quien llama, y ahí está el punto: la
 * pantalla de Movimientos manda la suya (`egresosPorCategoriaDelMes`, que sabe
 * de caja y consumo) y el informe manda `gastoRealPorCategoria`. Si esta
 * función eligiera una, el número de la comparación no coincidiría con la lista
 * que tiene arriba.
 */
export function categoriasPorMes({
  porCategoriaDeMes = () => ({}), categorias = [], hasta = '', meses = 6,
  // v2.763.0: con el mes en curso la serie va CORTADA al mismo día (`alDia`).
  // Sin decirlo, "Septiembre $3.499" se lee como el mes entero, que fue otro
  // número. `completoDeMes` (mes → { id: total }) da el mes entero para
  // mostrarlo AL LADO — no reemplaza al cortado, que es el que se compara.
  alDia = null, completoDeMes = null,
} = {}) {
  const cats = lista(categorias).filter(c => c?.value)
  const datos = bloquesPorMes({
    porCategoriaDeMes,
    categorias: cats,
    // Cada categoría es su propio grupo. `tope`/`topes` viajan con ella, así
    // que el "se pasó del tope que tenía entonces" sigue funcionando igual.
    bloques: cats.map(c => ({
      id: c.value, nombre: c.label || c.nombre || c.value,
      icono: c.icono || '', color: c.color || '',
      tope: c.tope, topes: c.topes,
    })),
    bloqueDe: (c) => c.value,
    hasta, meses,
  })
  if (!datos || (!alDia && !completoDeMes)) return datos
  return {
    ...datos, alDia,
    filas: lista(datos.filas).map(f => {
      const porMes = lista(f.porMes).map(m => ({
        ...m, completo: completoDeMes ? (Number(completoDeMes(m.mes)?.[f.id]) || 0) : null,
      }))
      // v2.845.0: el mes anterior ENTERO, para decirlo al lado del chip. El
      // chip compara 1–7 contra 1–7; sin este número, "+53% vs sep" se leía
      // como "cobré más que en todo septiembre" y era al revés.
      const ant = porMes.length > 1 ? porMes[porMes.length - 2] : null
      return { ...f, alDia, porMes, mesEnteroAnterior: alDia && ant?.completo != null ? ant.completo : null }
    }),
  }
}

/**
 * v2.817.0: LO MISMO, PERO POR COMERCIO.
 *
 * "Le agreguemos el mismo modal y gráfico a cada una de las agrupaciones": la
 * solapa 🧮 Agrupados dice cuánto se fue en LAS DELICIAS este mes, pero no si
 * eso es lo de siempre o se disparó.
 *
 * ⚠️ El grupo de cada mes lo arma `agruparPorComercio`, la MISMA función que
 * arma la solapa: si la serie agrupara con otra clave, el total del renglón y
 * la última barrita dirían dos números. Y la comparación es `categoriasPorMes`
 * con cada comercio como "categoría": la cuenta es idéntica a la de arriba.
 *
 * @param o.movimientos  los del casillero, de TODOS los meses (con `_valor`)
 * @param o.hasta        último mes de la serie ('YYYY-MM')
 * @param o.alDia        con el mes en curso, cortar cada mes a ese día (la
 *                       regla de Movimientos: 15 días contra meses enteros
 *                       siempre "baja")
 */
export function comerciosPorMes({ movimientos = [], hasta = '', meses = 6, alDia = null } = {}) {
  if (!hasta) return null
  const porMes = {}, enteros = {}
  lista(movimientos).forEach(m => {
    const f = String(m?.fecha || '')
    const mk = f.slice(0, 7)
    if (!mk) return
    ;(enteros[mk] = enteros[mk] || []).push(m)
    if (alDia && Number(f.slice(8, 10)) > alDia) return
    ;(porMes[mk] = porMes[mk] || []).push(m)
  })
  const nombres = {}
  const armar = (movs) => {
    const out = {}
    agruparPorComercio(movs || []).forEach(g => {
      out[g.clave] = g.total
      if (!nombres[g.clave]) nombres[g.clave] = g.nombre
    })
    return out
  }
  const cache = {}, cacheEntero = {}
  const deMes = (mk) => cache[mk] || (cache[mk] = armar(porMes[mk]))
  const completoDeMes = alDia ? (mk) => cacheEntero[mk] || (cacheEntero[mk] = armar(enteros[mk])) : null
  const n = Math.max(1, Math.min(24, meses))
  // El mes que se mira primero: el nombre que se muestra es el de ahora.
  for (let i = 0; i < n; i++) deMes(sumarMeses(hasta, -i))
  return categoriasPorMes({
    porCategoriaDeMes: deMes,
    categorias: Object.keys(nombres).map(k => ({ value: k, label: nombres[k] })),
    hasta, meses: n, alDia, completoDeMes,
  })
}

/**
 * v2.604.0: QUÉ ENCONTRÓ LA COMPARACIÓN, EN UNA LÍNEA.
 *
 * Para que el bloque pueda vivir ARRIBA de la lista sin empujarla: colapsado
 * ocupa un renglón, y ese renglón tiene que valer la pena. "Ver comparación"
 * no dice nada; "3 subieron contra agosto, la que más Supermercado" ya es el
 * hallazgo — y recién si te interesa lo abrís.
 *
 * ⚠️ No calcula nada: cuenta las filas que ya vienen comparadas. Solo entran
 * las variaciones RELEVANTES (`variacion` descarta el ruido de un 2%): decir
 * "8 categorías cambiaron" cuando seis se movieron un peso es no decir nada.
 */
export function titularDeCambios(datos) {
  const filas = lista(datos?.filas)
  if (!filas.length || !datos?.anterior) return null
  const suben  = filas.filter(f => f.comparacion?.hayBase && f.comparacion.relevante && f.comparacion.delta > 0)
  const bajan  = filas.filter(f => f.comparacion?.hayBase && f.comparacion.relevante && f.comparacion.delta < 0)
  // "Apareció" no es "subió": una categoría que el mes pasado no existía se
  // cuenta aparte, porque no tiene porcentaje contra el que compararse.
  const nuevas = filas.filter(f => f.comparacion && !f.comparacion.hayBase && f.comparacion.valor > 0)
  const mayor = suben.slice().sort((a, b) => b.comparacion.pct - a.comparacion.pct)[0] || null
  return {
    suben: suben.length, bajan: bajan.length, nuevas: nuevas.length,
    // v2.743.0: QUIÉNES son, para poder filtrar la lista por cada grupo
    ids: { suben: suben.map(f => f.id), bajan: bajan.map(f => f.id), nuevas: nuevas.map(f => f.id) },
    mayorSuba: mayor ? { id: mayor.id, nombre: mayor.nombre, pct: mayor.comparacion.pct } : null,
    hayAlgo: suben.length + bajan.length + nuevas.length > 0,
  }
}

/**
 * v2.847.0: LA MISMA SERIE, CON LOS MESES ANTERIORES ENTEROS.
 *
 * Con el mes en curso la serie va cortada al mismo día (`alDia`) y es lo
 * justo cuando todavía puede entrar plata. Pero hay ingresos que ya entraron
 * enteros a principio de mes: ahí lo que importa es el número FINAL de cada
 * mes. Cada mes anterior pasa a su `completo`; el actual queda como está (es
 * lo que hay hasta hoy, y nadie sabe cuánto más va a entrar).
 *
 * ⚠️ No toca la serie original: devuelve otra, y la comparación contra el
 * anterior se rehace con la MISMA `variacion` de siempre.
 * @returns { porMes, maximo, promedio, comparacion } | null
 */
export function serieConMesesCompletos(porMes = []) {
  const lista0 = lista(porMes)
  if (!lista0.length) return null
  const ult = lista0.length - 1
  const meses = lista0.map((m, i) => (i === ult || m.completo == null ? m : { ...m, gastado: m.completo }))
  const valores = meses.map(m => num(m.gastado))
  const previos = valores.slice(0, -1).filter(v => v !== 0)
  return {
    porMes: meses,
    maximo: Math.max(0, ...valores.map(Math.abs)),
    promedio: previos.length ? r2(previos.reduce((s, v) => s + v, 0) / previos.length) : null,
    comparacion: meses.length > 1 ? variacion(valores[ult], valores[ult - 1]) : null,
  }
}

/**
 * v2.903.0: 📋 LA TABLA DE LOS MESES.
 *
 * "Una tabla que compare en base a los diferentes meses cargados, todos los
 * números de qué subió, qué bajó, cuántas son nuevas." La cabecera dice eso
 * solo para el último mes; esto lo dice para CADA mes contra el suyo anterior.
 *
 * ⚠️ No calcula plata: lee las mismas filas de `categoriasPorMes` y cuenta con
 * `variacion` y las MISMAS reglas que `titularDeCambios`, así que la fila del
 * último mes dice exactamente lo que la cabecera (lo vigila una prueba).
 *
 * ⚠️ Con el mes en curso (`alDia`), el último par va al MISMO DÍA (es la
 * comparación de la cabecera); los meses anteriores, ya cerrados, van ENTEROS
 * (`completo`): cortar julio contra junio al día 19 no tiene sentido.
 *
 * Los meses de antes del primero con movimientos no son ceros: no se
 * cargaron, y no entran.
 * @returns { meses: [{ mes, total, cortado, vs, suben, bajan, nuevas }], filas, alDia } | null
 */
export function tablaDeMeses(datos) {
  const filas = lista(datos?.filas)
  const meses = lista(datos?.meses)
  if (!filas.length || meses.length < 2) return null
  const ult = meses.length - 1
  const alDia = datos.alDia || null
  // Lo que vale una fila en el mes i: entero si el mes ya cerró y se tiene
  const valor = (f, i) => {
    const m = f.porMes?.[i]
    if (!m) return 0
    return alDia && i < ult && m.completo != null ? num(m.completo) : num(m.gastado)
  }
  // Para el par (i-1, i): el último par compara lo cortado, como la cabecera
  const previoDe = (f, i) => (i === ult ? num(f.porMes?.[i - 1]?.gastado) : valor(f, i - 1))
  const totales = meses.map((_, i) => r2(filas.reduce((s, f) => s + valor(f, i), 0)))
  const primero = totales.findIndex(t => t !== 0)
  if (primero < 0 || primero >= ult) return null

  const columnas = []
  for (let i = primero; i <= ult; i++) {
    const cambios = { suben: [], bajan: [], nuevas: [] }
    if (i > primero) {
      filas.forEach(f => {
        const v = i === ult ? f.comparacion : variacion(valor(f, i), previoDe(f, i))
        if (!v) return
        const item = { id: f.id, nombre: f.nombre, icono: f.icono, v }
        if (!v.hayBase) { if (v.valor > 0) cambios.nuevas.push(item) }
        else if (v.relevante && v.delta > 0) cambios.suben.push(item)
        else if (v.relevante && v.delta < 0) cambios.bajan.push(item)
      })
      cambios.suben.sort((a, b) => b.v.delta - a.v.delta)
      cambios.bajan.sort((a, b) => a.v.delta - b.v.delta)
      cambios.nuevas.sort((a, b) => b.v.valor - a.v.valor)
    }
    const previoTotal = i === primero ? null
      : i === ult ? r2(filas.reduce((s, f) => s + num(f.porMes?.[i - 1]?.gastado), 0)) : totales[i - 1]
    columnas.push({
      mes: meses[i].mes, label: meses[i].label, total: totales[i],
      cortado: !!(alDia && i === ult),
      vs: previoTotal == null ? null : variacion(totales[i], previoTotal),
      ...cambios,
    })
  }

  // Por renglón: lo de cada mes y cómo se movió contra el anterior
  const estadoDe = (v) => (!v ? null : !v.hayBase ? (v.valor > 0 ? 'nueva' : null)
    : !v.relevante ? 'igual' : v.delta > 0 ? 'sube' : 'baja')
  const renglones = filas.map(f => ({
    id: f.id, nombre: f.nombre, icono: f.icono,
    celdas: columnas.map((c, j) => {
      const i = primero + j
      const valorMes = valor(f, i)
      const v = j === 0 ? null : i === ult ? f.comparacion : variacion(valorMes, previoDe(f, i))
      return { mes: c.mes, valor: valorMes, estado: estadoDe(v) }
    }),
  })).filter(r => r.celdas.some(c => c.valor !== 0))

  return { meses: columnas, filas: renglones, alDia }
}
