// src/utils/faltaDelMes.js
//
// v2.606.0: DE QUÉ ESTÁ HECHO EL "FALTA $X" DE SERVICIOS.
//
// "No concuerda el número que da ahí con los servicios que ya tienen cargado el
// monto a pagar."
//
// Tenía razón, y por DOS motivos distintos que se sumaban:
//
// ─── 1. CONTABA BOLETAS DE MESES QUE TODAVÍA NO LLEGARON (el defecto) ───
//
// El total sumaba `totalPendiente(servicio)`, que son TODAS las boletas en la
// cola de "A pagar", sin mirar de qué mes son. Si ya cargaste la de octubre,
// septiembre te la sumaba.
//
// Lo raro es que la pantalla YA sabía que eso está mal: la v2.299.0 arregló
// exactamente esto para el COLOR del servicio ("si ya cargaste octubre,
// noviembre y diciembre, agosto no te lo debe nadie") y dejó el total sumando
// todo. El color decía una cosa y el número de arriba otra.
//
// ─── 2. MEZCLABA LO CARGADO CON LO ESTIMADO (y no lo decía) ───
//
// A un servicio sin boleta cargada se le suma el promedio de sus últimos tres
// pagos. Está bien que se sume —si no, el mes parecería más barato de lo que
// va a ser— pero no estaba dicho en ningún lado, así que el número no coincidía
// con la suma de lo que uno tiene cargado y no había forma de darse cuenta.
//
// Por eso esto no devuelve un número: devuelve el número Y DE QUÉ ESTÁ HECHO.
// Un total que no se puede abrir es un total que no se puede corregir.
import { pendientesDeServicio, importeVigente } from './pendientes'
import { monedaDelCargo } from './monedaServicio'
import { hoyISO } from './fechas'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/**
 * El mes al que pertenece una boleta de "A pagar".
 *
 * ⚠️ Sin mes, se debe SIEMPRE. Es la misma regla que decide el color desde la
 * v2.299.0 y vive acá para que no haya dos.
 */
export function mesDelPendiente(p) {
  const k = String(p?.periodoKey || '')
  if (/^\d{4}-\d{2}$/.test(k)) return k
  const v = String(p?.vence || '')
  if (/^\d{4}-\d{2}/.test(v)) return v.slice(0, 7)
  const pe = String(p?.periodo || '')
  if (/^\d{4}-\d{2}/.test(pe)) return pe.slice(0, 7)
  return ''
}

// ─── ⚠️ v2.617.0: LOS TRES CAJONES, UNA SOLA REGLA ───
//
// "Se mezcla todo, no le encontramos gollete. Hagamos dos pestañas: cargos de
// este mes y deudas arrastradas... y que los números se acomoden a lo que
// tengo que pagar por mes."
//
// Hasta acá la pantalla tenía UN balde —"todo lo que se debe hasta este mes"—
// y de ahí salían el importe del tile, el color, los totales por categoría y
// el faltante. Un balde que mezcla julio con septiembre hace que TODOS esos
// números mezclen, y no hay forma de separarlos después.
//
// Ahora la boleta se clasifica UNA vez, acá, y cada pantalla pide el cajón que
// le corresponde. Es la misma regla de `mesDelPendiente`, con nombre.
const CAJON = { VIEJO: 'viejo', MES: 'mes', FUTURO: 'futuro' }

/**
 * ¿En qué cajón cae esta boleta, mirando `mes`?
 *   'viejo'  — de un mes ANTERIOR y ya vencida (o sin vencimiento): se arrastra
 *   'mes'    — de este mes, de uno anterior que VENCE en este, o SIN mes
 *   'futuro' — de un mes que todavía no llegó
 */
export function cajonDelPendiente(p, mes) {
  const m = mesDelPendiente(p)
  if (!m || !mes) return CAJON.MES
  // ⚠️ v2.755.0: una boleta de un mes anterior que TODAVÍA NO VENCIÓ no es
  // una deuda arrastrada: se paga en el mes en que vence. La cuota de
  // septiembre que el colegio cobra el 10 de octubre es lo que hay que pagar
  // en octubre; tomarla como "de septiembre" la mandaba a 🔴 Arrastradas y el
  // tile de octubre decía "Falta cargar" con la boleta ya cargada.
  if (m < mes) {
    const mv = /^\d{4}-\d{2}/.test(String(p?.vence || '')) ? String(p.vence).slice(0, 7) : ''
    if (mv === mes) return CAJON.MES
    if (mv > mes) return CAJON.FUTURO
    return CAJON.VIEJO
  }
  if (m > mes) return CAJON.FUTURO
  return CAJON.MES
}

/** Las boletas de un servicio, repartidas en los tres cajones. */
export function partirPendientes(pendientes = [], mes = '') {
  const r = { viejos: [], mes: [], futuros: [] }
  const lista = Array.isArray(pendientes) ? pendientes : []
  lista.forEach(p => {
    const c = cajonDelPendiente(p, mes)
    if (c === CAJON.VIEJO) r.viejos.push(p)
    else if (c === CAJON.FUTURO) r.futuros.push(p)
    else r.mes.push(p)
  })
  return r
}

/**
 * ⚠️ ¿La boleta de ESTE mes la pasaste vos a otro?
 *
 * "Si la SAT tengo que pagar algo en octubre, que ya septiembre no me marque
 * que sigo con deuda."
 *
 * Tenía razón y era un defecto de verdad: al pasar la boleta al mes que viene,
 * el servicio se quedaba SIN nada cargado en este mes y la pantalla caía en la
 * estimación por promedio — te cobraba un estimado de septiembre por una
 * boleta que vos ya habías decidido pagar en octubre, y que encima ya estaba
 * cargada con su importe real.
 *
 * `pasadoDesde` dice de qué mes salió. Si salió de ESTE, este mes está resuelto
 * por decisión tuya: no se estima nada.
 */
export const pasasteElDeEsteMes = (pendientes = [], mes = '') =>
  !!mes && (Array.isArray(pendientes) ? pendientes : []).some(p => p?.pasadoDesde === mes)

/** ¿Esta boleta se debe en el mes que estoy mirando (o antes)? */
export const venceHasta = (p, mes) => cajonDelPendiente(p, mes) !== CAJON.FUTURO

/**
 * ⚠️ v2.652.0: QUÉ SERVICIOS ARMAN EL "FALTA $X".
 *
 * "Cuando filtre por el botón de Falta, que solo me muestre los tiles que
 * poseen deuda y no hayan pasado al otro mes; o sea, los que acumulan ese 217."
 *
 * El filtro de la pantalla preguntaba otra cosa: "¿no tiene pago, o debe algo
 * de este mes?". Eso deja entrar a servicios que NO suman un peso al total —
 * el que todavía no tiene nada cargado ni promedio para estimar, y sobre todo
 * el que pasaste al mes que viene, que justamente por eso ya no se estima
 * (v2.617.0). El número decía una cosa y la lista de abajo otra.
 *
 * Los que lo arman ya están calculados acá: los que tienen boleta de este mes
 * (`cargado`) y los que se estiman (`estimado`). Lo arrastrado NO entra, porque
 * `total` es del mes y lo viejo vive en su pestaña.
 *
 * Que la regla viva al lado del número es el punto: si salieran de dos cuentas
 * distintas, tarde o temprano dejan de coincidir — que es exactamente lo que
 * pasaba.
 *
 * @returns Set con los ids de los servicios que suman a `falta.total`
 */
export function idsQueSuman(falta) {
  const de = (b) => (b?.servicios || []).map(s => s.id).filter(Boolean)
  return new Set([...de(falta?.cargado), ...de(falta?.estimado)])
}

/**
 * @param servicios  los del mes, ya con `_pago` (el pago registrado) y
 *                   `_estimado` (`montoEstimadoInteligente`)
 * @param mes        'YYYY-MM' que se está mirando
 * @param moneda     la del total (los demás cargos quedan afuera y se informan)
 */
export function faltaDelMes(servicios = [], { mes = '', hoy = hoyISO(), moneda = 'ARS' } = {}) {
  const lista = Array.isArray(servicios) ? servicios : []
  const cargados = []      // con boleta cargada en "A pagar"
  const estimados = []     // sin boleta: se usa el promedio
  const futuras = []       // boletas de meses que todavía no llegaron
  const otrasMonedas = {}  // lo que no entra en el total porque no es su moneda
  let mora = 0, moraCuantas = 0

  lista.forEach(s => {
    const pend = pendientesDeServicio(s)
    const propia = s?.moneda || 'ARS'

    // Lo que se debe en otra moneda no entra en el total: sumar USD 11,99 como
    // si fueran pesos daría un número mentiroso. Pero tampoco se esconde.
    pend.forEach(p => {
      const mo = monedaDelCargo(p, s)
      if (mo === moneda) return
      const imp = importeVigente(p, hoy, s)
      if (!otrasMonedas[mo]) otrasMonedas[mo] = { moneda: mo, total: 0, cantidad: 0 }
      otrasMonedas[mo].total = r2(otrasMonedas[mo].total + imp.monto)
      otrasMonedas[mo].cantidad += 1
    })

    if (propia !== moneda) return

    const enMoneda = pend.filter(p => monedaDelCargo(p, s) === moneda)
    const cajones = partirPendientes(enMoneda, mes)
    const hasta = [...cajones.viejos, ...cajones.mes]
    const esAtrasada = (p) => cajonDelPendiente(p, mes) === CAJON.VIEJO

    cajones.futuros.forEach(p => {
      const imp = importeVigente(p, hoy, s)
      futuras.push({ id: s.id, nombre: s.nombre, icono: s.icono || '📅',
                     mes: mesDelPendiente(p), monto: imp.monto,
                     // v2.617.0: si la pasaste vos desde el mes que estoy
                     // mirando, se dice — no es una boleta que "apareció".
                     pasadaDeAca: p?.pasadoDesde === mes,
                     concepto: p?.concepto || p?.periodo || '' })
    })

    if (hasta.length > 0) {
      const boletas = hasta.map(p => {
        const imp = importeVigente(p, hoy, s)
        if (imp.mora > 0) { mora = r2(mora + imp.mora); moraCuantas += 1 }
        return {
          // v2.617.0: el id del renglón y el del servicio, para poder ACTUAR
          // sobre la boleta (pasarla de mes) desde la pestaña de arrastradas.
          id: p?.id, servicioId: s.id, servicio: s.nombre, icono: s.icono || '📅',
          concepto: p?.concepto || p?.periodo || p?.periodoKey || '',
          vence: imp.vence || p?.vence || '',
          mes: mesDelPendiente(p),
          atrasada: esAtrasada(p),
          monto: imp.monto, montoSinMora: imp.montoSinMora,
          mora: imp.mora, diasMora: imp.diasMora,
        }
      })
      const sumaDe = (l) => r2(l.reduce((a, b) => a + b.monto, 0))
      cargados.push({
        id: s.id, nombre: s.nombre, icono: s.icono || '📅',
        total: sumaDe(boletas),
        // v2.616.0: las dos mitades, para poder mostrarlas separadas
        atrasado: sumaDe(boletas.filter(b => b.atrasada)),
        delMes:   sumaDe(boletas.filter(b => !b.atrasada)),
        boletas,
        // ⚠️ Un servicio con un pago hecho PERO con una boleta impaga sigue
        // debiendo: el pago no lo saca de acá (v2.199.0).
        yaPagoAlgo: !!s._pago,
      })
      return
    }

    // Sin boleta cargada: si no lo pagaste, se estima.
    if (s._pago) return
    // ⚠️ v2.617.0: …salvo que la boleta de este mes la hayas pasado al que
    // viene. Ahí este mes no pide nada, y estimarlo era cobrarte dos veces la
    // misma boleta: una estimada acá y la real allá.
    if (pasasteElDeEsteMes(enMoneda, mes)) return
    const est = num(s._estimado?.monto)
    if (est <= 0) return
    estimados.push({
      id: s.id, nombre: s.nombre, icono: s.icono || '📅', total: r2(est),
      // De dónde sale el número: el promedio de los últimos pagos, o el monto
      // estimado que cargaste a mano en el servicio.
      deDondeSale: s._estimado?.esCalculado
        ? `promedio de ${s._estimado.cantPagos} pago${s._estimado.cantPagos === 1 ? '' : 's'}`
        : 'el monto estimado del servicio',
    })
  })

  const sumar = (l, campo = 'total') => r2(l.reduce((a, x) => a + (x[campo] || 0), 0))
  const totalCargado = sumar(cargados)
  const totalEstimado = sumar(estimados)
  // ─── ⚠️ v2.616.0: LO DE ESTE MES Y LO ATRASADO SON DOS NÚMEROS ───
  //
  // "Sigue contando las deudas viejas. Yo quiero lo que me falta pagar que
  // vence este mes... si no, no sé cuánto me falta realmente y cuánto tengo que
  // pagar por mes."
  //
  // Tenía razón. Desde la v2.606.0 el total ya no cuenta las boletas de meses
  // que no llegaron, pero sí sigue contando las de meses ANTERIORES que quedaron
  // impagas — y eso es correcto como deuda (se siguen debiendo) pero rompe la
  // pregunta del mes: con una boleta de julio arrastrada, "falta $439.089" no es
  // lo que septiembre te pide, y el "82% del mes pagado" tampoco es de septiembre.
  //
  // Son dos preguntas y las dos importan:
  //   ¿cuánto me pide ESTE mes?   → para saber si llego
  //   ¿cuánto vengo arrastrando?  → para saber el agujero real
  //
  // Sumarlas en un solo número no contesta ninguna. `total` pasa a ser la del
  // mes —que es la que se mira todos los días— y lo atrasado va aparte, a la
  // vista: no se esconde, se separa.
  const atrasadoCargado = sumar(cargados, 'atrasado')
  const delMesCargado   = sumar(cargados, 'delMes')

  // ⚠️ v2.617.0: AGRUPAR POR MES. "Que los números se acomoden a lo que tengo
  // que pagar por mes": una pila de boletas sueltas no contesta eso; el mismo
  // montón partido por mes sí. Una sola función para lo arrastrado y para lo
  // que viene, así los dos se leen igual.
  const agruparPorMes = (items, campoMonto = 'monto') =>
    Object.values(items.reduce((acc, it) => {
      const k = it.mes || 'sin-mes'
      if (!acc[k]) acc[k] = { mes: it.mes || '', total: 0, cantidad: 0, items: [] }
      acc[k].total = r2(acc[k].total + (Number(it[campoMonto]) || 0))
      acc[k].cantidad += 1
      acc[k].items.push(it)
      return acc
    }, {})).sort((a, b) => String(a.mes).localeCompare(String(b.mes)))

  // Los renglones de un cajón: los servicios que tienen algo ahí, con SOLO las
  // boletas de ese cajón y su subtotal. Una sola forma para los tres, así el
  // modal los dibuja igual y no hay un bloque que se arme distinto.
  const bloque = (campo, cual) => {
    const servs = cargados.filter(s => s[campo] > 0)
      .map(s => ({ ...s, total: s[campo], boletas: s.boletas.filter(cual) }))
      .sort((a, b) => b.total - a.total)
    const boletas = servs.flatMap(s => s.boletas)
    return {
      total: sumar(cargados, campo),
      cantidad: servs.length,
      boletas: boletas.length,
      servicios: servs,
      // Las boletas sueltas, agrupadas por el mes al que pertenecen.
      porMes: agruparPorMes(boletas),
    }
  }

  return {
    total: r2(delMesCargado + totalEstimado),
    // Lo que se arrastra de meses anteriores. ⚠️ NO está adentro de `total`.
    atrasado: bloque('atrasado', b => b.atrasada),
    // Todo lo que se debe hasta hoy: el mes MÁS lo arrastrado. Para quien
    // necesita el agujero entero en un número (el asistente, por ejemplo: una
    // boleta de julio impaga es plata que igual tiene que salir).
    totalConAtrasado: r2(delMesCargado + totalEstimado + atrasadoCargado),
    cargado: bloque('delMes', b => !b.atrasada),
    // Las dos mitades juntas, sin volver a sumarlas afuera.
    todo: {
      total: totalCargado,
      cantidad: cargados.length,
      boletas: cargados.reduce((a, s) => a + s.boletas.length, 0),
      servicios: [...cargados].sort((a, b) => b.total - a.total),
    },
    estimado: { total: totalEstimado, cantidad: estimados.length,
                servicios: estimados.sort((a, b) => b.total - a.total) },
    // El recargo por mora ya está DENTRO de `cargado`: se informa aparte para
    // poder decir "de esto, $X es recargo por pagar tarde", que es plata que
    // todavía se puede evitar.
    mora: { total: mora, cantidad: moraCuantas },
    fuera: {
      // ⚠️ v2.616.0: AGRUPADAS POR MES. "Tengo 5 cuotas más del agua pero que
      // vencen una por mes": en una lista plana eso parecía una deuda enorme;
      // por mes se ve lo que de verdad va a pedir cada uno.
      futuras: { total: sumar(futuras.map(f => ({ total: f.monto }))),
                 cantidad: futuras.length,
                 items: futuras.sort((a, b) => String(a.mes).localeCompare(String(b.mes))),
                 porMes: agruparPorMes(futuras) },
      monedas: Object.values(otrasMonedas),
    },
  }
}
