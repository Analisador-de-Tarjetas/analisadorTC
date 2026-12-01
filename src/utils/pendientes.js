// src/utils/pendientes.js
// v2.181.0: la cola de "a pagar" de cada servicio.
//
// Hasta ahora un servicio solo tenía pagos hechos y una estimación por promedio:
// cuando llegaba la boleta con el importe real no había dónde anotarlo. Un
// pendiente es eso: el monto que YA sabés que tenés que pagar, esperando a que lo
// pagues. Sale del analizador de expensas o se carga a mano, vive en
// `servicio.pendientes` y desaparece cuando registrás el pago.
//
// Cada pendiente:
// { id, monto, monto2, moneda, vence, vence2, concepto, periodo, periodoKey, origen, creadoEn }
//   monto  = importe del 1er vencimiento (o el único que trae la boleta)
//   monto2 = importe del 2do vencimiento, con recargo (null si no hay)
//   moneda = v2.251.0: en qué te cobran ESTE cargo. Si no está, manda la del
//            servicio — los pendientes viejos siguen andando igual.

import { monedaDelCargo, totalesPorMoneda } from './monedaServicio'
import { moraDePendiente } from './moraServicio' // v2.285.0
import { hoyISO, fechaLocal } from './fechas' // v2.957.0: las de siempre, no copias
export { hoyISO, fechaLocal } from './fechas'

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Días desde hoy hasta la fecha (negativo = ya pasó). */
export function diasHasta(iso) {
  const f = fechaLocal(iso)
  if (!f) return null
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  return Math.round((f - hoy) / 86400000)
}

/** Arma un pendiente nuevo, con id propio para poder borrarlo y marcarlo pagado. */
/**
 * v2.324.0: ¿la cuota de este plan ya está esperando en "A pagar"?
 * Se usa para no duplicarla y para que el botón muestre en qué estado está.
 */
export function cuotaEnCola(servicio, deudaId, cuotaNro, firma = null) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  return lista.find(p => {
    if (p?.deuda_id === deudaId && Number(p?.cuota_nro) === Number(cuotaNro)) return true
    // Los renglones viejos no guardan de qué cuota son: se los reconoce por
    // concepto, importe y vencimiento.
    if (!firma || p?.origen !== 'deuda') return false
    return (p.concepto || '') === (firma.concepto || '')
        && num(p.monto) === num(firma.monto)
        && (p.vence || '') === (firma.vence || '')
  }) || null
}

/**
 * v2.607.0: PAGAR UNA CUOTA LA SACA DE LA COLA.
 *
 * "Yo ya pagué la Deuda SAT 1 de 6 y sigue apareciendo en 'A pagar' a pesar de
 * que en Pagado ya figura el monto pagado."
 *
 * El camino que fallaba: mandás la cuota a "A pagar" con el botón ⏳ del plan,
 * y después la pagás desde el plan mismo (💰 Pagarla). La deuda queda saldada
 * —el pago está, el avance sube— pero el renglón de la cola no lo sacaba nadie:
 * el modal de la deuda no sabía que existía.
 *
 * ⚠️ Es el mismo defecto de la v2.596.0 en otro camino. Registrar el pago y
 * sacar el renglón de la cola son DOS escrituras, y cada vez que alguna
 * pantalla nueva hace la primera sin la segunda, queda plata figurando como
 * impaga para siempre. Por eso la decisión vive acá y no adentro de un modal.
 *
 * Un pago puede cancelar varias cuotas de una (la cancelación anticipada), así
 * que entra una LISTA de números de cuota, no uno.
 *
 * @returns { pendientes, quitados } — `quitados` son los renglones que salieron
 */
export function colaSinLasCuotas(servicio, deudaId, nros = []) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  const buscados = new Set((Array.isArray(nros) ? nros : [nros])
    .map(Number).filter(n => Number.isFinite(n)))
  if (!deudaId || buscados.size === 0) return { pendientes: lista, quitados: [] }
  const quitados = lista.filter(p =>
    p?.deuda_id === deudaId && buscados.has(Number(p?.cuota_nro)))
  return {
    pendientes: lista.filter(p => !quitados.includes(p)),
    quitados,
  }
}

export function nuevoPendiente(datos = {}) {
  const monto = Math.round(num(datos.monto) * 100) / 100
  const m2 = Math.round(num(datos.monto2) * 100) / 100
  return {
    id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    monto,
    // el recargo tiene que ser MÁS caro que pagar en fecha, si no no es recargo
    monto2: m2 > monto ? m2 : null,
    // v2.285.0: lo que ya pagaste a cuenta de este renglón, y cuánto era antes
    // de empezar a pagarlo. Van acá para que sobrevivan a una edición.
    pagadoParcial: Math.round(num(datos.pagadoParcial) * 100) / 100 || 0,
    montoOriginal: Math.round(num(datos.montoOriginal) * 100) / 100 || 0,
    moneda: datos.moneda || null, // v2.251.0: null = la del servicio
    vence:  datos.vence  || '',
    vence2: datos.vence2 || '',
    concepto:   datos.concepto   || '',
    periodo:    datos.periodo    || '',
    periodoKey: datos.periodoKey || '',
    origen:     datos.origen     || 'manual',
    // v2.324.0: de qué cuota de qué plan salió este renglón. Con esto la cola
    // sabe que ya lo tiene y no lo agrega dos veces.
    deuda_id:   datos.deuda_id   || null,
    cuota_nro:  Number(datos.cuota_nro) || null,
    // v2.419.0: de qué circular del colegio salió. Mismo papel que `deuda_id`:
    // sirve para que tocar dos veces "Mandar a A pagar" no cargue el renglón
    // de nuevo, y para poder decir en la pantalla del colegio cuál ya está en
    // la cola de pagos.
    colegio_ref: datos.colegio_ref || null,
    // v2.501.0: para QUÉ ALUMNO es. Null = para todos / no aplica (la cuota
    // de una circular cubre a la familia). El nombre igual va en el concepto,
    // porque desde Finanzas —donde se paga— lo único que se ve es ese texto;
    // el id es para que la app pueda filtrar sin adivinar por el nombre.
    colegio_alumno: datos.colegio_alumno || null,
    // v2.614.0: de qué mes lo pasaste. ⚠️ Va en la LISTA BLANCA o una edición
    // del renglón lo borra y la boleta vuelve sola al mes de origen.
    pasadoDesde: datos.pasadoDesde || null,
    creadoEn:   hoyISO(),
  }
}

/** Los pendientes de un servicio, del que vence primero al que vence último. */
export function pendientesDeServicio(servicio) {
  // v2.182.0: si el campo quedó guardado con cualquier otra cosa que no sea un
  // array, se ignora en vez de romper el render del servicio entero
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  // v2.324.0: una misma cuota de un plan no puede estar dos veces en la cola.
  // Pasaba al tocar "A pagar" más de una vez: se agregaba un renglón nuevo cada
  // vez y la deuda parecía el doble de lo que era. Se descarta el repetido acá
  // también, así los que ya quedaron duplicados dejan de mostrarse sin tener
  // que borrarlos a mano.
  const vistos = new Set()
  return [...lista]
    .filter(p => {
      if (!p || !(num(p.monto) > 0)) return false
      // Los cargados desde un plan traen de qué cuota son. Los que se cargaron
      // antes de que eso existiera no, así que para esos se usa la firma del
      // renglón: mismo concepto, mismo importe y mismo vencimiento. Un plan
      // nunca tiene dos cuotas idénticas el mismo día —el concepto lleva el
      // número—, así que si coincide todo es el mismo renglón cargado dos veces.
      const k = (p.deuda_id && p.cuota_nro)
        ? `id:${p.deuda_id}#${p.cuota_nro}`
        : (p.origen === 'deuda'
            ? `firma:${p.concepto || ''}|${num(p.monto)}|${p.vence || ''}`
            : null)
      if (!k) return true          // los manuales pueden repetirse: son tuyos
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
    .sort((a, b) => String(a.vence || a.creadoEn || '').localeCompare(String(b.vence || b.creadoEn || '')))
}

/**
 * Cuánto te sale pagarlo HOY. Pasado el primer vencimiento entra el importe con
 * recargo: mostrar el de la fecha vencida sería mentirte con la plata que ponés.
 *
 * v2.285.0: si le pasás el `servicio` y ese servicio tiene una regla de mora
 * cargada (la cochera: "después del 10 se recarga"), el recargo se calcula y se
 * suma. No se pisa con el `monto2` de la boleta: si la boleta ya trae su
 * segundo vencimiento, ese manda — es el número que te cobran de verdad.
 *
 * @returns { monto, montoSinMora, mora, conRecargo, vence, diasMora }
 *   monto = lo que ponés hoy (con mora si corresponde)
 */
export function importeVigente(pendiente, hoy = hoyISO(), servicio = null) {
  const monto = num(pendiente?.monto)
  const monto2 = num(pendiente?.monto2)
  const venceUno = pendiente?.vence || ''
  const vencido = !!venceUno && String(hoy) > venceUno
  const conRecargoBoleta = monto2 > monto && vencido
  const base = conRecargoBoleta ? monto2 : monto
  const vence = conRecargoBoleta ? (pendiente.vence2 || '') : venceUno

  // La boleta con dos importes ya trae su propio recargo: no se le suma otro
  const mora = (servicio && !conRecargoBoleta)
    ? moraDePendiente(pendiente, servicio, base, hoy)
    : null

  return {
    monto: mora?.aplica ? r2(base + mora.monto) : base,
    montoSinMora: base,
    mora: mora?.aplica ? mora.monto : 0,
    diasMora: mora?.aplica ? mora.dias : 0,
    conRecargo: conRecargoBoleta || !!mora?.aplica,
    vence,
  }
}

/**
 * v2.285.0: PAGO PARCIAL — pagás una parte y el resto sigue debiéndose.
 *
 * Se trabaja con lo que FALTA (no con lo que pusiste): es lo que sabe el modal
 * de pago, que es el único que puede descontar bien el recargo y los
 * descuentos. Devuelve el pendiente con el resto, o null si quedó saldado.
 *
 * `pagadoParcial` cuenta contra el importe del renglón —no contra el recargo—,
 * así "ya llevás pagado X de Y" se lee contra la deuda de verdad.
 */
function pendienteConResto(pendiente, restante) {
  const resto = r2(num(restante))
  if (resto <= 0.009) return null
  const antes = num(pendiente?.monto)
  const puesto = Math.max(r2(antes - resto), 0)
  const m2 = num(pendiente?.monto2)
  const nuevoM2 = m2 > 0 ? r2(m2 - puesto) : 0
  return {
    ...pendiente,
    monto: resto,
    // Si el segundo importe quedó por debajo del primero ya no es un recargo
    monto2: nuevoM2 > resto ? nuevoM2 : null,
    pagadoParcial: r2(num(pendiente?.pagadoParcial) + puesto),
    montoOriginal: num(pendiente?.montoOriginal) || antes,
  }
}

/** La lista de pendientes del servicio después de un pago parcial. */
export function conPagoParcial(servicio, id, restante) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  return lista
    .map(p => p?.id === id ? pendienteConResto(p, restante) : p)
    .filter(Boolean)
}

/**
 * v2.614.0: "ESTO LO PAGO EL MES QUE VIENE."
 *
 * "Me gustaría poder, por ejemplo EDET, pasarlo al pago para el otro mes.
 * Desde el tile. Así como cuando pasamos las tarjetas de un resumen al otro."
 *
 * El plan del mes (🗓️ Plan del mes) ya lo hacía con su botón "Pasar a Octubre",
 * pero eso vive en el PRESUPUESTO: saca el renglón del plan de septiembre y lo
 * arrastra al de octubre. Desde la pantalla de Servicios no había nada, y es
 * donde uno está parado cuando decide no pagar algo.
 *
 * ⚠️ LO QUE SE MUEVE ES EL PERÍODO, NO EL VENCIMIENTO.
 *
 * La boleta venció el 15/09: eso pasó y no se puede deshacer decidiendo pagarla
 * más tarde. Si se corriera `vence`, el recargo por mora dejaría de calcularse
 * y la app diría que estás al día con una boleta vencida — te mentiría a favor,
 * que es la peor forma de mentir de una app de plata.
 *
 * Lo que cambia es a qué MES pertenece (`periodoKey`), que es lo que miran el
 * color del servicio, el "Falta $X" del mes y el plan. Sigue diciendo que está
 * vencida, porque lo está.
 *
 * `pasadoDesde` guarda de dónde vino, para poder decirlo y para poder volver.
 */
export function pasarAlMes(servicio, id, mes) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  if (!/^\d{4}-\d{2}$/.test(String(mes || ''))) return lista
  return lista.map(p => {
    if (p?.id !== id) return p
    return {
      ...p,
      // De dónde salió. Si ya lo habías movido, se conserva el ORIGEN real:
      // pasarlo dos veces no tiene que borrar de dónde venía.
      pasadoDesde: p.pasadoDesde || mesDelPendienteCrudo(p),
      periodoKey: mes,
    }
  })
}

/** Lo contrario: vuelve al mes del que salió. */
export function traerDeSuMes(servicio, id) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  return lista.map(p => {
    if (p?.id !== id || !p.pasadoDesde) return p
    const { pasadoDesde, ...resto } = p
    return { ...resto, periodoKey: pasadoDesde }
  })
}

/** El mes al que pertenecía antes de moverlo (sin mirar `pasadoDesde`). */
function mesDelPendienteCrudo(p) {
  const v = String(p?.vence || '')
  if (/^\d{4}-\d{2}/.test(v)) return v.slice(0, 7)
  const pe = String(p?.periodo || '')
  if (/^\d{4}-\d{2}/.test(pe)) return pe.slice(0, 7)
  return ''
}

/** ¿Este renglón lo pasaste vos de otro mes? */
export const fuePasado = (p) => !!p?.pasadoDesde

/**
 * Total que falta pagar de un servicio, al importe que corresponda hoy.
 * v2.251.0: solo suma los cargos de UNA moneda (por defecto la del servicio).
 * Sumar USD 11,99 con $4.500 daría un número sin ningún sentido.
 */
export function totalPendiente(servicio, hoy = hoyISO(), moneda = undefined) {
  const mo = moneda || servicio?.moneda || 'ARS'
  return pendientesDeServicio(servicio)
    .filter(p => monedaDelCargo(p, servicio) === mo)
    // v2.285.0: con el servicio, así entra el recargo por mora si lo tiene
    .reduce((s, p) => s + importeVigente(p, hoy, servicio).monto, 0)
}

/** v2.251.0: lo que falta pagar, abierto por moneda. { ARS: 4500, USD: 11.99 } */
export function pendientePorMoneda(servicio, hoy = hoyISO()) {
  return totalesPorMoneda(pendientesDeServicio(servicio), servicio,
                          (p) => importeVigente(p, hoy, servicio).monto)
}

/** La lista sin ese pendiente (para guardar después de pagarlo o borrarlo). */
export function sinElPendiente(servicio, id) {
  const lista = Array.isArray(servicio?.pendientes) ? servicio.pendientes : []
  return lista.filter(p => p?.id !== id)
}

/** Etiqueta corta del estado: "Vence hoy", "Vencido hace 3d", "En 5 días". */
export function labelVencimiento(iso) {
  const d = diasHasta(iso)
  if (d === null) return null
  if (d < 0)  return `Vencido hace ${Math.abs(d)}d`
  if (d === 0) return 'Vence hoy'
  if (d === 1) return 'Vence mañana'
  return `En ${d} días`
}
