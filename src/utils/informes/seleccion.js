// src/utils/informes/seleccion.js
//
// v2.515.0: QUÉ MOVIMIENTOS ENTRAN AL INFORME.
//
// Un informe que no dice contra qué se filtró no se puede auditar seis meses
// después, que es exactamente para lo que se exporta. Por eso esto devuelve
// dos cosas: los movimientos que quedaron, y la lista de filtros EN CASTELLANO
// para escribirla arriba de todo.
//
// ⚠️ v2.937.0: la fecha que manda es `fecha` —el mes CONTABLE—, la misma que
// usan Movimientos, Categorías y los topes: un movimiento imputado a otro mes
// (v2.164.0) cae en el mes al que se imputó. Hasta acá se usaba `fechaReal`
// (cuándo salió de verdad la plata), que hace justo lo contrario, y el informe
// de un mes no coincidía con Movimientos.
import { fechaReal } from '../flujo'
import { enAlcance } from './alcance'

/** El día que cuenta para el período: el contable, o el real si no hay otro. */
export const fechaContable = (m) => m?.fecha || fechaReal(m)

const lista = (v) => (Array.isArray(v) ? v : [])
const enLista = (valor, filtro) => filtro.length === 0 || filtro.includes(valor)

/** Los filtros sin nada elegido: todo entra. */
export const SIN_FILTROS = {
  cuentas: [], categorias: [], tipos: [], personas: [], moneda: null,
}

/**
 * ¿Este movimiento es un traspaso entre DOS cuentas propias?
 *
 * v2.515.0 (regla 13 del pedido): si la plata pasa de la cuenta A a la cuenta
 * B, no es un ingreso ni un gasto — es la misma plata cambiando de lugar. El
 * hogar no tiene un peso más ni un peso menos.
 *
 * La app ya tiene el flag `interna`, pero depende de que quien carga se
 * acuerde de tildarlo. Con las dos puntas apuntando a cuentas del hogar no
 * hace falta acordarse de nada: se sabe mirando el movimiento.
 */
export function esTraspasoPropio(mov, idsPropias = []) {
  if (!mov) return false
  const propias = new Set(lista(idsPropias))
  const origen = mov.cuenta_origen_id, destino = mov.cuenta_destino_id
  if (!origen || !destino || origen === destino) return false
  return propias.has(origen) && propias.has(destino)
}

/** De quién es la plata de este movimiento: el dueño de la cuenta que la mueve. */
export function personaDelMovimiento(mov, cuentas = []) {
  const id = mov?.cuenta_origen_id || mov?.cuenta_destino_id
  if (!id) return ''
  return lista(cuentas).find(c => c.id === id)?.propietario || ''
}

/**
 * Aplica el período y los filtros.
 *
 * @param movimientos  todos los comprobantes del hogar
 * @param o.alcance    el que devuelve `alcanceDe`
 * @param o.filtros    { cuentas, categorias, tipos, personas, moneda }
 * @param o.cuentas    las cuentas del hogar (para la persona y los traspasos)
 * @returns {
 *   movimientos  los que entran
 *   traspasos    los traspasos entre cuentas propias, apartados
 *   monedas      las monedas que aparecen, para no mezclarlas
 *   etiquetas    los filtros en castellano, para la portada
 * }
 */
export function seleccionar(movimientos = [], {
  alcance = null, filtros = SIN_FILTROS, cuentas = [], etiquetas = {},
} = {}) {
  const f = { ...SIN_FILTROS, ...(filtros || {}) }
  const idsPropias = lista(cuentas).map(c => c.id)
  const dentro = []
  const traspasos = []

  lista(movimientos).forEach(m => {
    if (alcance && !enAlcance(fechaContable(m), alcance)) return
    if (f.cuentas.length && !f.cuentas.includes(m.cuenta_origen_id)
        && !f.cuentas.includes(m.cuenta_destino_id)) return
    if (!enLista(m.categoria || 'otro', f.categorias)) return
    if (!enLista(m.tipo, f.tipos)) return
    if (f.personas.length && !f.personas.includes(personaDelMovimiento(m, cuentas))) return
    if (f.moneda && (m.moneda || 'ARS') !== f.moneda) return
    // El traspaso propio se aparta ACÁ y no se descarta: el informe lo muestra
    // en su renglón. Tirarlo sin decir nada deja un hueco que nadie entiende.
    if (esTraspasoPropio(m, idsPropias)) traspasos.push(m)
    else dentro.push(m)
  })

  const monedas = [...new Set(dentro.map(m => m.moneda || 'ARS'))].sort()
  const nombre = {
    cuenta: etiquetas.cuenta || ((id) => lista(cuentas).find(c => c.id === id)?.nombre || id),
    categoria: etiquetas.categoria || ((v) => v),
    tipo: etiquetas.tipo || ((v) => v),
    persona: etiquetas.persona || ((v) => v),
  }
  const etq = []
  if (f.cuentas.length)    etq.push(`Cuentas: ${f.cuentas.map(nombre.cuenta).join(', ')}`)
  if (f.categorias.length) etq.push(`Categorías: ${f.categorias.map(nombre.categoria).join(', ')}`)
  if (f.tipos.length)      etq.push(`Tipo: ${f.tipos.map(nombre.tipo).join(', ')}`)
  if (f.personas.length)   etq.push(`Persona: ${f.personas.map(nombre.persona).join(', ')}`)
  if (f.moneda)            etq.push(`Moneda: ${f.moneda}`)

  return {
    movimientos: dentro,
    traspasos,
    monedas: monedas.length ? monedas : ['ARS'],
    etiquetas: etq,
    // Para poder decir "de 412 movimientos entraron 38", que es lo que hace
    // que un informe vacío se entienda en vez de dar miedo.
    deTotal: lista(movimientos).length,
  }
}
