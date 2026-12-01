// src/utils/nafta.js
// v2.196.0: las cargas de nafta, con su histórico.
//
// Cargar nafta no es un gasto más: lo que importa no es cuánto pagaste sino
// cuántos litros te dieron por esa plata, y cuántos kilómetros hiciste con
// ellos. Con la estación, el precio del litro, el monto y el kilometraje se
// puede sacar todo lo demás:
//
//   litros    = monto ÷ precio del litro
//   km hechos = km de esta carga − km de la anterior
//   consumo   = km hechos ÷ litros           (km por litro)
//   costo/km  = monto ÷ km hechos
//
// El consumo es exacto cuando llenás el tanque las dos veces; si no, es una
// aproximación y se muestra con ~.

import { hoyISO } from './fechas' // v2.440.0

const num = (v) => Number(v) || 0
const redondear = (v, d = 2) => Math.round(num(v) * 10 ** d) / 10 ** d

/** ¿Este servicio es el de la nafta? */
export function esServicioNafta(servicio) {
  if (!servicio) return false
  if (servicio.esCombustible === true) return true
  return /nafta|combustible|gasoil|gas.?oil|surtidor|estaci[oó]n de servicio/i
    .test(`${servicio.nombre || ''} ${servicio.subcategoria || ''}`)
}

/** Litros que entraron: lo que pagaste dividido el precio del litro. */
export function litrosDe(monto, precioLitro) {
  const p = num(precioLitro)
  return p > 0 ? redondear(num(monto) / p, 2) : 0
}

/**
 * v3.8.0: 🏷️ LOS LITROS CON UN DESCUENTO EN EL MOMENTO.
 *
 * El surtidor marca $31.000 y la app de la estación te cobra $27.900: los
 * litros son los de $31.000. Con el monto pagado solo, la cuenta daba MENOS
 * litros de los que cargaste (y un consumo peor del real). El descuento suma
 * para los litros; el gasto (`monto`) sigue siendo lo que pagaste, así el costo
 * por km es el de verdad.
 * ⚠️ No confundir con el `reintegro` (v2.618.0): eso vuelve DESPUÉS a otra
 * cuenta y no cambia ni el monto ni los litros.
 */
export function litrosConDescuento(monto, precioLitro, descuento = 0) {
  return litrosDe(num(monto) + Math.max(0, num(descuento)), precioLitro)
}

export function nuevaCarga(datos = {}) {
  const monto = redondear(datos.monto)
  const precioLitro = redondear(datos.precioLitro)
  return {
    id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fecha: datos.fecha || hoyISO(),
    estacion: (datos.estacion || '').trim(),
    precioLitro,
    monto,
    // Se guardan calculados para que el histórico no dependa de recalcular
    litros: datos.litros != null ? redondear(datos.litros) : litrosConDescuento(monto, precioLitro, datos.descuento),
    km: num(datos.km) || null,
    // v2.511.0: qué combustible. Sin esto, comparar el precio del litro contra
    // la carga anterior mezclaba súper con premium y daba subas que no
    // existieron.
    tipoNafta: datos.tipoNafta || '',
    tanqueLleno: datos.tanqueLleno !== false,
    comprobante_id: datos.comprobante_id || null,
    // ⚠️ v2.618.0: lo que devolvió la promo (Club La Gaceta, Serviclub). Va acá
    // y NO se descuenta del `monto`: esos litros se compraron a ese precio, y
    // el reintegro es plata que vuelve después, a otra cuenta. Restarlo del
    // monto rompería el precio por litro y el costo por km.
    // ⚠️ Esta lista es BLANCA: un campo que no esté acá se pierde en silencio.
    reintegro: num(datos.reintegro) || 0,
    // v3.8.0: 🏷️ descuento en el momento (los litros salen de monto + descuento)
    descuento: Math.max(0, num(datos.descuento)) || 0,
    motivoDescuento: String(datos.motivoDescuento || '').trim().slice(0, 60),
    notas: datos.notas || '',
  }
}

/** Las cargas de un servicio, de la más vieja a la más nueva. */
export function cargasDeServicio(servicio) {
  const lista = Array.isArray(servicio?.cargasNafta) ? servicio.cargasNafta : []
  return lista
    .filter(c => c && num(c.monto) > 0)
    .sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || '')))
}

/** Las estaciones que ya usaste, de la más frecuente a la menos. */
export function estacionesUsadas(servicio) {
  const cuenta = new Map()
  cargasDeServicio(servicio).forEach(c => {
    const e = (c.estacion || '').trim()
    if (e) cuenta.set(e, (cuenta.get(e) || 0) + 1)
  })
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([e]) => e)
}

/**
 * El histórico con todo lo derivado. Devuelve las cargas de la más vieja a la
 * más nueva, cada una con:
 *   kmRecorridos · consumo (km/l) · costoKm · varPrecio (% vs la carga anterior)
 * Los campos quedan en null cuando no se pueden calcular (primera carga, sin
 * kilometraje cargado, o si el km es menor al anterior).
 */
export function analizarCargas(servicio) {
  const cargas = cargasDeServicio(servicio)
  return cargas.map((c, i) => {
    const prev = i > 0 ? cargas[i - 1] : null
    const kmRecorridos = prev && num(c.km) > 0 && num(prev.km) > 0 && num(c.km) > num(prev.km)
      ? redondear(num(c.km) - num(prev.km), 0)
      : null
    const litros = num(c.litros) || litrosConDescuento(c.monto, c.precioLitro, c.descuento)
    const consumo = kmRecorridos && litros > 0 ? redondear(kmRecorridos / litros, 2) : null
    const costoKm = kmRecorridos ? redondear(num(c.monto) / kmRecorridos, 2) : null
    const varPrecio = prev && num(prev.precioLitro) > 0 && num(c.precioLitro) > 0
      ? redondear(((num(c.precioLitro) - num(prev.precioLitro)) / num(prev.precioLitro)) * 100, 1)
      : null
    // El consumo es confiable solo si las DOS cargas fueron a tanque lleno
    const exacto = !!(prev && c.tanqueLleno !== false && prev.tanqueLleno !== false)
    return { ...c, litros, kmRecorridos, consumo, costoKm, varPrecio, consumoExacto: exacto }
  })
}

/** Resumen de todo el histórico: promedios y totales. */
export function resumenCargas(servicio) {
  const analizadas = analizarCargas(servicio)
  const conConsumo = analizadas.filter(c => c.consumo > 0)
  const totalLitros = analizadas.reduce((s, c) => s + num(c.litros), 0)
  const totalGastado = analizadas.reduce((s, c) => s + num(c.monto), 0)
  const totalKm = analizadas.reduce((s, c) => s + num(c.kmRecorridos), 0)

  // Promedio de consumo ponderado por litros: una carga chica no pesa igual
  // que una grande. Es el km/l real del período, no el promedio de promedios.
  const litrosConKm = conConsumo.reduce((s, c) => s + num(c.litros), 0)
  const consumoPromedio = litrosConKm > 0
    ? redondear(conConsumo.reduce((s, c) => s + num(c.kmRecorridos), 0) / litrosConKm, 2)
    : null

  const ultima = analizadas[analizadas.length - 1] || null
  const primera = analizadas[0] || null
  const varPrecioTotal = primera && ultima && num(primera.precioLitro) > 0 && primera !== ultima
    ? redondear(((num(ultima.precioLitro) - num(primera.precioLitro)) / num(primera.precioLitro)) * 100, 1)
    : null

  // OJO: el costo por km se calcula SOLO con las cargas que tienen kilómetros
  // medidos. Dividir todo lo gastado por los km recorridos mete la primera carga
  // (que no tiene tramo anterior) y el número sale inflado.
  const gastadoConKm = analizadas
    .filter(c => c.kmRecorridos > 0)
    .reduce((s, c) => s + num(c.monto), 0)

  return {
    cargas: analizadas,
    cantidad: analizadas.length,
    totalLitros: redondear(totalLitros),
    totalGastado: redondear(totalGastado),
    totalKm: redondear(totalKm, 0),
    consumoPromedio,
    costoKmPromedio: totalKm > 0 ? redondear(gastadoConKm / totalKm, 2) : null,
    precioActual: ultima ? num(ultima.precioLitro) : null,
    varPrecioTotal,
    ultima,
  }
}

/** "12,5 L" · "1.234 km" — formatos cortos para la UI. */
export const fmtLitros = (v) => `${num(v).toLocaleString('es-AR', { maximumFractionDigits: 2 })} L`
export const fmtKm = (v) => `${num(v).toLocaleString('es-AR', { maximumFractionDigits: 0 })} km`
export const fmtConsumo = (v) => `${num(v).toLocaleString('es-AR', { maximumFractionDigits: 2 })} km/L`

/**
 * v2.511.0: LA TABLA DE PRECIOS, POR COMBUSTIBLE.
 *
 * El precio del litro es el dato que más se mueve y el que explica por qué la
 * misma plata rinde menos. Estaba guardado en cada carga pero no había dónde
 * verlo junto, así que la única lectura posible era "la vez pasada" — un solo
 * salto, sin contexto.
 *
 * Se agrupa POR TIPO y no todo junto: mezclar súper con premium da una serie que
 * sube y baja sola, según qué cargaste ese día, y esa no es la inflación de la
 * nafta.
 *
 * @returns [{ tipo, cargas: [{ fecha, precio, estacion, variacion }],
 *             primero, ultimo, variacionTotal, meses }]
 *          ordenadas de la que más cargas tiene a la que menos.
 */
export function preciosPorTipo(servicio) {
  const porTipo = {}
  cargasDeServicio(servicio).forEach(c => {
    const precio = num(c.precioLitro)
    if (!(precio > 0)) return
    // Las cargas viejas no tienen tipo: van a una serie propia y NO se mezclan
    // con la súper. Suponerlas sería inventar de qué precio se está hablando.
    const tipo = c.tipoNafta || ''
    ;(porTipo[tipo] = porTipo[tipo] || []).push({
      fecha: c.fecha || '', precio, estacion: (c.estacion || '').trim(), id: c.id,
    })
  })

  return Object.entries(porTipo).map(([tipo, lista]) => {
    const cargas = lista
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
      .map((c, i, arr) => ({
        ...c,
        variacion: i > 0 && arr[i - 1].precio > 0
          ? redondear(((c.precio - arr[i - 1].precio) / arr[i - 1].precio) * 100, 1)
          : null,
      }))
    const primero = cargas[0]
    const ultimo = cargas[cargas.length - 1]
    return {
      tipo, cargas,
      primero, ultimo,
      variacionTotal: cargas.length > 1 && primero.precio > 0
        ? redondear(((ultimo.precio - primero.precio) / primero.precio) * 100, 1)
        : null,
      // Cuántos meses distintos abarca: una suba del 80% en dos meses y en dos
      // años no son la misma noticia.
      meses: new Set(cargas.map(c => String(c.fecha).slice(0, 7))).size,
    }
  }).sort((a, b) => b.cargas.length - a.cargas.length)
}

/**
 * La última carga DEL MISMO combustible, que es contra la que hay que comparar.
 * Sin tipo elegido, la última de todas (como era antes de la v2.511.0).
 */
export function ultimaCargaDe(servicio, tipo = '') {
  const cargas = cargasDeServicio(servicio)
  const mismas = tipo ? cargas.filter(c => (c.tipoNafta || '') === tipo) : cargas
  return mismas[mismas.length - 1] || null
}
