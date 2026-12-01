// src/utils/tarjetaFinalidad.js
//
// v2.488.0: LA TARJETA CRUZADA CON LA FINALIDAD.
//
// La app ya sabía CUÁNTO se debe (`deudaPorCuotas`, `detalleDeuda`). Lo que no
// sabía es DE QUÉ está hecha esa deuda: si las cuotas que vienen son del
// supermercado o de salidas. Eso es lo que contesta este archivo, y es una
// pregunta distinta de todas las que ya había.
//
// ─── LA REGLA DE ORO ───
//
// El MEDIO DE PAGO no es la NATURALEZA del gasto. Que algo se haya pagado con
// tarjeta no lo vuelve financiero, ni extraordinario, ni nada: la tarjeta es
// cómo se pagó. Acá NO se toca ni se deduce ninguna categoría ni finalidad —
// se leen las que el movimiento ya tiene. Son cuatro dimensiones del mismo
// movimiento y ninguna manda sobre las otras:
//
//   categoría   → qué compré
//   finalidad   → para qué lo compré
//   medio       → cómo lo pagué
//   modalidad   → en cuántas cuotas, y cuánto futuro comprometí
//
// ─── CONSUMO vs COMPROMISO: DOS NÚMEROS, NINGUNO REEMPLAZA AL OTRO ───
//
// Una TV de $1.200.000 en 6 cuotas es UN gasto de $1.200.000 en el mes en que
// se compró, y ADEMÁS $1.000.000 de futuro comprometido. Sumar las dos cosas
// sería contar la misma plata dos veces; mostrar una sola sería esconder la
// mitad de la historia. Por eso van separadas y con nombres distintos.
//
// ─── ⚠️ COMPROMISO NO ES LO MISMO QUE DEUDA ───
//
// Esto es lo que más fácil se confunde, así que queda escrito:
//
//   `deudaPorCuotas` (utils/tarjetas.js) = lo que le debés al banco. Incluye
//   la compra en 1 pago que todavía no venció, porque esa plata la debés.
//
//   `compromisoPorCuotas` (acá)          = lo que te ataste a futuro POR
//   FINANCIARTE. Una compra en 1 pago NO genera compromiso: la tarjeta fue
//   solo el medio de pago, y en el resumen que viene se termina.
//
// Los dos números son correctos y responden preguntas distintas. Ninguno
// reemplaza al otro, y por eso este archivo no toca `deudaPorCuotas`.
import { cuotasDelGasto, esRefiPlan, esCargoFinanciero, hoyMes,
         fechasResumen, fmtDia } from './tarjetas'
import { FINALIDADES } from '../data/finalidades'

const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0
const SIN = 'sin'   // la clave de "todavía no lo clasificaste"

const esDeTarjeta = (c, ids) =>
  c?.tipo === 'pago_tarjeta' && (!ids || ids.has(c.cuenta_origen_id))

/** ¿Esta compra ata plata futura? En 1 pago, no: la tarjeta fue el medio. */
export const financia = (c) =>
  (Math.max(Math.round(num(c?.cuotas)) || 1, 1) > 1) || esRefiPlan(c)

/** Un acumulador por una clave (finalidad, categoría, tarjeta…). */
function repartir(items, valorDe, claveDe = (x) => x.finalidad || SIN) {
  const acc = {}
  items.forEach(x => {
    const f = claveDe(x) || SIN
    if (!acc[f]) acc[f] = { id: f, total: 0, cantidad: 0 }
    acc[f].total += valorDe(x)
    acc[f].cantidad += 1
  })
  const total = Object.values(acc).reduce((s, f) => s + f.total, 0)
  return {
    total: r2(total),
    filas: Object.values(acc)
      .map(f => ({ ...f, total: r2(f.total),
                   pct: total > 0 ? Math.round((f.total / total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total),
  }
}

/**
 * LO CONSUMIDO CON TARJETA en un mes, por la fecha de LA COMPRA.
 *
 * Ojo con la fecha: acá manda cuándo se compró, no en qué resumen cae. Son dos
 * preguntas distintas y mezclarlas es el error clásico — "gasté" pasó el día
 * que compraste; el resumen es cuándo lo pagás.
 *
 * @returns { total, unPago, enCuotas, porFinalidad, movimientos }
 */
/**
 * v2.600.0: LAS COMPRAS QUE CAEN EN EL RESUMEN DE UN MES.
 *
 * "Cuando quiero sacar las finalidades en base a las compras hechas con
 * tarjeta, no me toma el cierre. Puedo haber comprado después del cierre de
 * agosto, pero eso va a septiembre y no se me refleja."
 *
 * Tiene razón, y es una pregunta que el mes calendario no puede contestar: con
 * una tarjeta que cierra el 24, lo comprado el 26 de agosto NO está en el
 * resumen de agosto — está en el de septiembre. Mirando "agosto" en el
 * calendario esa compra aparece; mirando el resumen de agosto, no tiene que
 * aparecer. Las dos son ciertas y son dos preguntas.
 *
 * ⚠️ NO hay un campo nuevo en el movimiento ni una segunda finalidad. La
 * finalidad de una compra no cambia según por qué ventana la mires: una pizza
 * es Extra/Ocio en el resumen y en el mes. Lo único que cambia es QUÉ
 * MOVIMIENTOS entran, y eso ya lo sabe decidir `cuotasDelGasto` — la misma
 * función que ubica las cuotas en su resumen. Un campo "finalidad por cierre"
 * sería un segundo dato que hay que mantener a mano y que puede contradecir al
 * primero.
 *
 * ⚠️ La compra entra ENTERA, como en todo el resto de la app: una compra en 6
 * cuotas es un gasto del día que la hiciste. Lo que se paga de a cuotas en ese
 * resumen es otro número —el compromiso— y vive en `compromisoPorMes`. Sumar
 * los dos sería contar la misma plata dos veces.
 *
 * @param mesResumen  'YYYY-MM' del resumen (el que cierra y se paga ese mes)
 */
export function comprasDelResumen(comprobantes = [], tarjetas = [], mesResumen = '') {
  const lista = (Array.isArray(tarjetas) ? tarjetas : []).filter(t => t?.id)
  // ⚠️ Sin tarjetas NO se filtra por tarjeta ni se inventa un día de cierre:
  // `cuotasDelGasto` sin la tarjeta ubica la compra en su propio mes, que es
  // el comportamiento que ya tenía y que una prueba vigila. Pasar una lista
  // vacía y devolver nada haría desaparecer compras en silencio.
  const ids = lista.length ? new Set(lista.map(t => t.id)) : null
  const porId = Object.fromEntries(lista.map(t => [t.id, t]))
  if (!mesResumen) return []
  return (Array.isArray(comprobantes) ? comprobantes : []).filter(c => {
    if (!esDeTarjeta(c, ids)) return false
    if (esCargoFinanciero(c)) return false   // no compraste nada
    if (esRefiPlan(c)) return false          // su capital son compras ya contadas
    const primera = cuotasDelGasto(c, porId[c.cuenta_origen_id])[0]
    return primera?.mesVence === mesResumen
  })
}

/**
 * v2.600.0: LA VENTANA QUE CUBRE UN RESUMEN, para poder decirla en pantalla.
 *
 * ⚠️ "El resumen de septiembre" es el que se PAGA en septiembre, y por eso
 * contiene compras de agosto (y de fines de julio). Es la misma convención de
 * toda la app —"compra de julio → 1ª cuota en el resumen de agosto"— pero es
 * justo la que confunde, así que la pantalla no puede limitarse a decir
 * "septiembre": tiene que decir del 25/07 al 24/08. Sale de `fechasResumen`,
 * que es la misma que dibuja 📅 Cierres, con el override de esa tarjeta si el
 * cierre de ese mes cayó otro día.
 */
export function ventanaDelResumen(tarjeta, mesResumen) {
  if (!tarjeta || !mesResumen) return null
  const f = fechasResumen(mesResumen, tarjeta.diaCierre, tarjeta.diaVencimiento,
                          (tarjeta.fechasResumenOverride || {})[mesResumen])
  if (!f) return null
  return { ...f, texto: `del ${fmtDia(f.desde)} al ${fmtDia(f.hasta)}` }
}

export function consumoConTarjeta(comprobantes = [], {
  mesKey = null, tarjetaIds = null, tarjetas = null, porCiclo = false,
} = {}) {
  const ids = tarjetaIds ? new Set(tarjetaIds) : null
  const lista = (tarjetas || []).filter(t => !ids || ids.has(t.id))
  const delCiclo = new Set((porCiclo && mesKey)
    ? comprasDelResumen(comprobantes, lista, sumarMes(mesKey)).map(c => c.id)
    : [])
  const movs = (Array.isArray(comprobantes) ? comprobantes : []).filter(c => {
    if (!esDeTarjeta(c, ids)) return false
    // Un cargo financiero (interés, IVA, sellos) no es un consumo: no compraste
    // nada. Va aparte, en `costoFinanciero`.
    if (esCargoFinanciero(c)) return false
    // Una refinanciación tampoco: su capital son compras viejas ya contadas.
    if (esRefiPlan(c)) return false
    if (!mesKey) return true
    // v2.494.0: DOS FORMAS DE DECIR "ESTE MES", y las dos son ciertas.
    //
    //   mes calendario → lo que compraste en septiembre. Es lo que dicen
    //     Movimientos, Categorías y el resumen del hogar, así que es el que
    //     hace que los números de la app cierren entre sí.
    //   ciclo          → lo que va a caer en el próximo resumen. Con una
    //     tarjeta que cierra el 24, lo comprado del 25 en adelante NO entra en
    //     ese resumen sino en el siguiente, y el mes calendario lo mezcla.
    //
    // Ninguna reemplaza a la otra: son dos preguntas. El ciclo sale de
    // `cuotasDelGasto`, la misma función que ubica las cuotas, para que no
    // haya dos maneras de decidir en qué resumen cae una compra.
    // v2.600.0: lo decide `comprasDelResumen`, que es la misma regla con
    // nombre. Acá el resumen que interesa es el que VIENE (el que todavía no
    // recibiste), por eso `sumarMes`.
    if (porCiclo) return delCiclo.has(c.id)
    return String(c.fecha || '').slice(0, 7) === mesKey
  })

  const unPago = movs.filter(c => !financia(c))
  const enCuotas = movs.filter(c => financia(c))
  const sumar = (l) => r2(l.reduce((s, c) => s + num(c.monto), 0))

  return {
    total: sumar(movs),
    unPago: sumar(unPago),
    enCuotas: sumar(enCuotas),
    movimientos: movs.length,
    porFinalidad: repartir(movs, c => num(c.monto)),
    // Lo mismo pero SOLO de lo que se financió: contesta "¿qué estoy pagando
    // en cuotas?", que no es lo mismo que "¿qué compré con tarjeta?".
    financiadoPorFinalidad: repartir(enCuotas, c => num(c.monto)),
    // v2.490.0: en qué se gastó y con qué tarjeta.
    //
    // Ojo con la categoría: `movs` ya viene sin los cargos financieros ni las
    // refinanciaciones, así que "Interno / Financiero" no puede aparecer acá
    // aunque el movimiento lo tenga puesto. Es lo que pedía la regla 7.4: un
    // análisis de CONSUMO no se mezcla con movimientos financieros, porque si
    // no la categoría más grande termina siendo la que no compró nada.
    porCategoria: repartir(movs, c => num(c.monto), c => c.categoria || 'otro'),
    porTarjeta: repartir(movs, c => num(c.monto), c => c.cuenta_origen_id),
    // Los dos lados del 1 pago / cuotas, con cantidad y peso
    modalidad: {
      unPago:   { total: sumar(unPago), cantidad: unPago.length },
      enCuotas: { total: sumar(enCuotas), cantidad: enCuotas.length },
    },
  }
}

/**
 * v2.490.0: EL COMPROMISO MES A MES, con de qué está hecho cada mes.
 *
 * `compromisoPorCuotas` da el total y el mes que viene. Esto da la fila de
 * cada mes, que es lo que necesita 📅 Vencimientos para poder decir "de los
 * $780.000 de octubre, $150.000 son de salidas".
 */
export function compromisoPorMes(tarjetas = [], comprobantes = [], mesActual = hoyMes(), meses = 6) {
  const filas = {}
  ;(Array.isArray(tarjetas) ? tarjetas : []).forEach(t => {
    if (!t?.id) return
    ;(comprobantes || []).forEach(c => {
      if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== t.id) return
      if (!financia(c)) return
      cuotasDelGasto(c, t).forEach(q => {
        if (!q?.mesVence || q.mesVence <= mesActual) return
        if (!filas[q.mesVence]) filas[q.mesVence] = []
        filas[q.mesVence].push({ finalidad: c.finalidad, monto: num(q.montoCuota) })
      })
    })
  })
  return Object.keys(filas).sort().slice(0, meses).map(mes => ({
    mes,
    total: r2(filas[mes].reduce((s, q) => s + q.monto, 0)),
    porFinalidad: repartir(filas[mes], q => q.monto),
  }))
}

/**
 * LO QUE YA ESTÁ COMPROMETIDO PARA ADELANTE, y de qué está hecho.
 *
 * Solo cuenta las cuotas que vencen DESPUÉS del mes en curso y solo de compras
 * que financian (ver `financia`). Una compra en 1 pago no aparece acá aunque
 * su resumen todavía no haya vencido: no es futuro comprometido, es el pago de
 * este ciclo. Esa plata está en `deudaPorCuotas`, que es otro número.
 *
 * @returns { total, proximoMes, cuotas, porFinalidad, proximoPorFinalidad,
 *            porTarjeta, ocio }
 */
export function compromisoPorCuotas(tarjetas = [], comprobantes = [], mesActual = hoyMes()) {
  const porTarjeta = {}
  const pendientes = []          // { finalidad, monto, mesVence, tarjetaId }

  ;(Array.isArray(tarjetas) ? tarjetas : []).forEach(t => {
    if (!t?.id) return
    porTarjeta[t.id] = { id: t.id, nombre: t.nombre || 'Tarjeta', total: 0, proximoMes: 0 }
    ;(comprobantes || []).forEach(c => {
      if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== t.id) return
      if (!financia(c)) return
      cuotasDelGasto(c, t).forEach(q => {
        if (!q?.mesVence || q.mesVence <= mesActual) return
        const monto = num(q.montoCuota)
        pendientes.push({ finalidad: c.finalidad, monto, mesVence: q.mesVence, tarjetaId: t.id })
        porTarjeta[t.id].total += monto
      })
    })
  })

  const proximo = sumarMes(mesActual)
  const delProximo = pendientes.filter(q => q.mesVence === proximo)
  delProximo.forEach(q => { porTarjeta[q.tarjetaId].proximoMes += q.monto })

  const porFinalidad = repartir(pendientes, q => q.monto)
  const proximoPorFinalidad = repartir(delProximo, q => q.monto)

  return {
    total: r2(pendientes.reduce((s, q) => s + q.monto, 0)),
    proximoMes: r2(delProximo.reduce((s, q) => s + q.monto, 0)),
    mesProximo: proximo,
    cuotas: pendientes.length,
    porFinalidad,
    proximoPorFinalidad,
    porTarjeta: Object.values(porTarjeta)
      .map(t => ({ ...t, total: r2(t.total), proximoMes: r2(t.proximoMes) }))
      .filter(t => t.total > 0)
      .sort((a, b) => b.total - a.total),
    // El número del que sale la alerta: cuánto de lo que viene es de gastos
    // que se podrían haber evitado, y cuánto pesa por mes.
    ocio: {
      total: r2(pendientes.filter(q => q.finalidad === 'ocio')
        .reduce((s, q) => s + q.monto, 0)),
      proximoMes: r2(delProximo.filter(q => q.finalidad === 'ocio')
        .reduce((s, q) => s + q.monto, 0)),
    },
  }
}

/** Lo que se paga por financiarse: intereses, IVA, sellos, comisiones. */
export function costoFinanciero(comprobantes = [], { mesKey = null, tarjetaIds = null } = {}) {
  const ids = tarjetaIds ? new Set(tarjetaIds) : null
  const cargos = (Array.isArray(comprobantes) ? comprobantes : []).filter(c =>
    esDeTarjeta(c, ids) && esCargoFinanciero(c) &&
    (!mesKey || String(c.fecha || '').slice(0, 7) === mesKey))
  return {
    total: r2(cargos.reduce((s, c) => s + num(c.monto), 0)),
    cantidad: cargos.length,
  }
}

const sumarMes = (mesKey) => {
  const [a, m] = String(mesKey).split('-').map(Number)
  if (!a || !m) return mesKey
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

/** El orden en que se muestran las finalidades: el de la lista, y "sin" último. */
export function ordenarFinalidades(filas = []) {
  const pos = {}
  FINALIDADES.forEach((f, i) => { pos[f.id] = i })
  return [...filas].sort((a, b) => {
    if (a.id === SIN) return 1
    if (b.id === SIN) return -1
    return (pos[a.id] ?? 99) - (pos[b.id] ?? 99)
  })
}
