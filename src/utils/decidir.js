// src/utils/decidir.js
//
// v2.690.0: 🧠 DECIDIR — "SI HAGO ESTE GASTO, ¿QUÉ PASA?"
//
// El resto de la suite contesta "¿cuánto debo?". Esto contesta la pregunta de
// ANTES: si compro esto, cómo quedan mis tarjetas, mis cuotas, el próximo
// vencimiento, los meses que vienen y el objetivo de bajar la deuda.
//
// ─── CÓMO SIMULA (y por qué así) ───
//
// No hay una cuenta paralela de "cómo sería". Se arma la compra como un
// movimiento HIPOTÉTICO —nunca se guarda— y se corren las MISMAS funciones que
// ya usan las pantallas, una vez sin la compra ("antes") y otra con ella
// ("después"):
//
//   planDeAccion       → el compromiso mes a mes y los planes que terminan
//   compromisoDelMes   → lo que vence en cada resumen (el de la card)
//   deudaPorCuotas     → la deuda de la tarjeta
//   estadoLimite       → el disponible, con el criterio y el ajuste de la tarjeta
//   destinoDeLaCompra  → en qué resumen cae, con los cierres reales
//
// Así el "antes" es exactamente lo que ya ves en Tarjetas y Panorama, y el
// "después" no puede discrepar por una regla distinta: es la misma regla con
// un movimiento más.
//
// ─── LO QUE NO HACE ───
//
// · No inventa: sin ingresos cargados no hay % de ingreso; sin límite no hay
//   disponible; sin el total financiado no hay costo financiero. Lo que falta se
//   dice (`faltantes`) y cada número dice si es real, estimado o simulado.
// · No decide: el nivel sale de reglas con número (`UMBRALES`) y cada una trae
//   su porqué. La lectura explica el impacto; la decisión es del usuario.
import { mesesEntreKeys } from './fechasMes' // v2.702.0
import {
  cuotasDelGasto, destinoDeLaCompra, deudaPorCuotas, datosDeMes,
  esRefiPlan, esCargoFinanciero, sumarMeses, fmtDia,
} from './tarjetas'
import { estadoLimite } from './limiteTarjeta'
import { planDeAccion } from './planTarjetas'
import { compromisoDelMes } from './compromisoTarjetas'
import { ratioEndeudamiento } from './patrimonio'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100
export const ID_SIMULADA = '__compra_simulada__'

/**
 * Las reglas del semáforo, con sus números. Son configurables a propósito: un
 * nivel sin la regla que lo decide es una opinión.
 */
export const UMBRALES = {
  // % del límite usado DESPUÉS de la compra
  utilizacion: { moderado: 70, alto: 90 },
  // cuánto de lo que entra por mes se lleva la cuota nueva, sola
  cuotaSobreIngreso: { moderado: 5, alto: 15 },
  // tramos de `ratioEndeudamiento` (el mismo "% comprometido" de Tarjetas)
  tramoDespues: { ajustado: 'moderado', riesgo: 'alto' },
  // meses que se atrasa llegar al objetivo de cuota mensual
  retrasoObjetivo: { moderado: 1, alto: 4 },
  // recargo de la financiación sobre el precio de contado, en %
  recargo: { alto: 20 },
  // compra que no va a tarjeta: % de la plata en cuentas que se lleva
  sobreCaja: { moderado: 30, alto: 60 },
}

const ORDEN_NIVEL = { bajo: 0, moderado: 1, alto: 2 }
const peor = (a, b) => (ORDEN_NIVEL[b] > ORDEN_NIVEL[a] ? b : a)

/** El movimiento hipotético. Nunca se escribe: solo se suma a la lista en memoria. */
export function compraSimulada({ tarjetaId, fecha, total, cuotas }) {
  return {
    id: ID_SIMULADA, tipo: 'pago_tarjeta', cuenta_origen_id: tarjetaId,
    fecha, monto: r2(total), cuotas: Math.max(1, Math.round(num(cuotas)) || 1),
    receptor: 'Compra simulada',
  }
}

/** El plan mes a mes (la serie de `planDeAccion`) indexado por mes. */
function serieDe({ tarjetas, comprobantes, mesActual, objetivo }) {
  const plan = planDeAccion({
    tarjetas, comprobantes, cuotasDe: cuotasDelGasto,
    esRefi: esRefiPlan, esCargo: esCargoFinanciero,
    mesActual, objetivo,
  })
  const porMes = Object.fromEntries((plan.meses || []).map(m => [m.mes, m]))
  return { plan, porMes }
}

/** Lo que la compra en sí cuesta: precio, cuota, meses y el recargo si se sabe. */
export function costoDeLaCompra({ monto, cuotas = 1, interes = 'sin', totalFinanciado = 0 }) {
  const precio = r2(num(monto))
  const n = Math.max(1, Math.round(num(cuotas)) || 1)
  const conInteres = interes === 'con' && num(totalFinanciado) > 0
  // ⚠️ "Sin interés" lo dice el usuario; "desconocido" NO se asume sin interés
  // para el costo: se simula con el precio (es lo único que se sabe) y se avisa.
  const total = conInteres ? r2(num(totalFinanciado)) : precio
  const costoConocido = n === 1 || interes === 'sin' || conInteres
  const recargo = r2(total - precio)
  return {
    precio, total, cuotas: n, cuota: r2(total / n), meses: n,
    costoConocido,
    recargo: costoConocido ? recargo : null,
    recargoPct: costoConocido && precio > 0 ? Math.round((recargo / precio) * 1000) / 10 : null,
  }
}

/**
 * El análisis entero.
 *
 * @param compra { monto, medio: 'tarjeta'|'contado'|'transferencia'|'otro',
 *                 tarjetaId, cuotas, interes: 'sin'|'con'|'desconocido',
 *                 totalFinanciado, que, fecha }
 * @param ingresoMensual promedio real (0 = no hay datos)
 * @param objetivo       techo mensual de tarjetas del hogar (0 = sin objetivo)
 * @param enCuentas      plata en cuentas hoy (para lo que no va a tarjeta)
 */
export function analizarCompra({
  compra = {}, tarjetas = [], comprobantes = [], mesActual, hoy,
  ingresoMensual = 0, objetivo = 0, enCuentas = null, horizonte = 12,
  umbrales = UMBRALES, fmt = (v) => `$${Math.round(num(v)).toLocaleString('es-AR')}`,
  mesLabel = (m) => m,
} = {}) {
  const tarjetasPesos = (tarjetas || []).filter(t => (t?.moneda || 'ARS') === 'ARS')
  const esTarjeta = compra.medio === 'tarjeta'
  const t = esTarjeta ? tarjetasPesos.find(x => x.id === compra.tarjetaId) || null : null
  const costo = costoDeLaCompra({
    monto: compra.monto, cuotas: esTarjeta ? compra.cuotas : 1,
    interes: compra.interes, totalFinanciado: compra.totalFinanciado,
  })
  const fecha = compra.fecha || hoy
  const faltantes = []
  const razones = []
  let nivel = 'bajo'
  const sumar = (id, n, texto) => { razones.push({ id, nivel: n, texto }); nivel = peor(nivel, n) }

  const mesProx = sumarMeses(mesActual, 1)
  const antes = serieDe({ tarjetas: tarjetasPesos, comprobantes, mesActual, objetivo })
  const simulada = t ? compraSimulada({ tarjetaId: t.id, fecha, total: costo.total, cuotas: costo.cuotas }) : null
  const conCompra = simulada ? [...comprobantes, simulada] : comprobantes
  const despues = simulada ? serieDe({ tarjetas: tarjetasPesos, comprobantes: conCompra, mesActual, objetivo }) : antes

  // ── Las cuotas de la compra, mes a mes (con el cierre real de la tarjeta) ──
  const cuotasCompra = simulada ? cuotasDelGasto(simulada, t) : []
  const cuotaEnMes = Object.fromEntries(cuotasCompra.map(q => [q.mesVence, r2(num(q.montoCuota))]))
  const ultimaCuota = cuotasCompra.length ? cuotasCompra[cuotasCompra.length - 1].mesVence : null

  // ── El compromiso mensual: el del PRÓXIMO resumen, igual que el "% comprometido" ──
  const compAntes = compromisoDelMes(tarjetasPesos, comprobantes, mesProx).total
  const compDespues = simulada ? compromisoDelMes(tarjetasPesos, conCompra, mesProx).total : compAntes

  // ── 📅 Proyección: desde el mes actual hasta la última cuota (o el horizonte) ──
  const hasta = ultimaCuota && ultimaCuota > sumarMeses(mesActual, horizonte - 1)
    ? ultimaCuota : sumarMeses(mesActual, Math.max(horizonte - 1, 0))
  const proyeccion = []
  for (let m = mesActual; m <= hasta && proyeccion.length < 36; m = sumarMeses(m, 1)) {
    const a = antes.porMes[m] || { total: 0, terminan: [] }
    const nueva = cuotaEnMes[m] || 0
    const total = r2(num(a.total) + nueva)
    proyeccion.push({
      mes: m, actual: r2(num(a.total)), nueva, total,
      // contra lo que pagás el próximo resumen HOY: el impacto real de ese mes
      vsHoy: r2(total - compAntes),
      terminan: (a.terminan || []).map(p => ({ nombre: p.nombre, tarjeta: p.tarjeta, cuota: p.cuota })),
      liberaEnSiguiente: r2((a.terminan || []).reduce((s, p) => s + num(p.cuota), 0)),
    })
  }
  // Recortar la cola vacía (meses sin nada antes ni después)
  while (proyeccion.length > 1 && proyeccion[proyeccion.length - 1].total === 0
         && (!ultimaCuota || proyeccion[proyeccion.length - 1].mes > ultimaCuota)) proyeccion.pop()

  // ── v2.691.0: el mes MÁS CARGADO mientras dura la compra ──
  // El próximo resumen no alcanza para medir una compra: si se hace después del
  // cierre, empieza a pagarse un resumen más tarde y el próximo no cambia. El
  // mes que decide es el que más pesa con la compra adentro.
  const conNueva = proyeccion.filter(p => p.nueva > 0)
  const pico = conNueva.length ? conNueva.reduce((x, y) => (y.total > x.total ? y : x)) : null

  // ── Lo que se libera mientras dura la compra ──
  const mesesCompra = new Set(Object.keys(cuotaEnMes))
  const liberaciones = proyeccion
    .filter(p => p.liberaEnSiguiente > 0 && (!ultimaCuota || p.mes < ultimaCuota))
    .map(p => ({ mes: sumarMeses(p.mes, 1), monto: p.liberaEnSiguiente, planes: p.terminan }))
    .filter(l => !simulada || mesesCompra.has(l.mes))

  // ── 💳 La tarjeta ──
  let tarjeta = null
  if (t) {
    const estado = (lista) => {
      const d = datosDeMes(t, lista, mesActual)
      const deuda = deudaPorCuotas(t, lista, mesActual).total
      return { ...estadoLimite(t, d, deuda), deuda }
    }
    const ea = estado(comprobantes)
    const ed = estado(conCompra)
    const destino = destinoDeLaCompra(fecha, t, costo.cuotas)
    const resumenAntes = compromisoDelMes([t], comprobantes, destino.mes || mesProx).total
    const resumenDespues = compromisoDelMes([t], conCompra, destino.mes || mesProx).total
    tarjeta = {
      id: t.id, nombre: t.nombre || 'Tarjeta',
      hayLimite: ea.hayLimite,
      limite: ea.total,
      antes:   { disponible: ea.disponible, pct: ea.pct, deuda: r2(ea.deuda) },
      despues: { disponible: ed.disponible, pct: ed.pct, deuda: r2(ed.deuda) },
      // lo que el banco no te deja: comprar por encima del disponible
      noAlcanza: ea.hayLimite && costo.total > ea.disponible + 0.5,
      aumentoDeuda: r2(ed.deuda - ea.deuda),
      vencimiento: {
        mes: destino.mes,
        esElProximo: destino.mes === mesProx,
        cierre: destino.cierre ? fmtDia(destino.cierre) : null,
        vence: destino.vence ? fmtDia(destino.vence) : null,
        antes: r2(resumenAntes), despues: r2(resumenDespues),
        hayCierre: !!t.diaCierre,
      },
    }
    if (!ea.hayLimite) faltantes.push(`${tarjeta.nombre} no tiene el límite cargado: no puedo calcular el disponible.`)
    if (!t.diaCierre) faltantes.push(`${tarjeta.nombre} no tiene el día de cierre cargado: el resumen en el que cae es aproximado.`)

    if (tarjeta.noAlcanza) {
      sumar('limite', 'alto', `La compra (${fmt(costo.total)}) supera el disponible de ${tarjeta.nombre} (${fmt(ea.disponible)}).`)
    } else if (ea.hayLimite && ed.pct >= umbrales.utilizacion.alto) {
      sumar('limite', 'alto', `${tarjeta.nombre} quedaría usada al ${ed.pct}% del límite (hoy ${ea.pct}%).`)
    } else if (ea.hayLimite && ed.pct >= umbrales.utilizacion.moderado) {
      sumar('limite', 'moderado', `${tarjeta.nombre} quedaría usada al ${ed.pct}% del límite (hoy ${ea.pct}%).`)
    }
  } else if (esTarjeta) {
    faltantes.push('Elegí una tarjeta para simular dónde cae la compra.')
  }

  // ── 💰 Capacidad de pago ──
  // ⚠️ Son DOS números y los dos llevan su mes en el nombre:
  //   proximo → el próximo resumen sobre lo que entra: el MISMO "% comprometido"
  //             de Panorama. Una compra que cae un resumen más tarde no lo toca.
  //   pico    → el mes más cargado mientras dura la compra, antes y después.
  //             Es el que mide la compra, y el que usa el semáforo.
  let capacidad = null
  if (ingresoMensual > 0) {
    const tramo = (cuota) => {
      const x = ratioEndeudamiento(cuota, ingresoMensual)
      return { cuota: r2(cuota), pct: x.pct, tramo: x.label, nivel: x.nivel }
    }
    const proximo = { mes: mesProx, antes: tramo(compAntes), despues: tramo(compDespues) }
    const picoCap = pico ? { mes: pico.mes, antes: tramo(pico.actual), despues: tramo(pico.total) } : null
    const mide = picoCap || proximo
    capacidad = {
      ingreso: r2(ingresoMensual),
      proximo, pico: picoCap,
      // compatibles con la primera versión: el próximo resumen
      antes: proximo.antes, despues: proximo.despues,
      margen: r2(ingresoMensual - mide.despues.cuota),
      margenMes: mide.mes,
      cuotaSobreIngreso: esTarjeta ? Math.round((costo.cuota / ingresoMensual) * 1000) / 10 : null,
    }
    const ra = mide.antes; const rd = mide.despues
    const cuando = picoCap ? `en ${mesLabel(mide.mes)}, el mes más cargado,` : `el próximo resumen`
    const porTramo = umbrales.tramoDespues[rd.nivel]
    if (porTramo && rd.nivel !== ra.nivel) {
      sumar('tramo', porTramo, `Lo que pagás de tarjetas ${cuando} pasaría de ${ra.pct}% a ${rd.pct}% de lo que entra por mes (de "${ra.tramo}" a "${rd.tramo}").`)
    } else if (porTramo && rd.pct > ra.pct) {
      sumar('tramo', porTramo, `Ya estás en "${ra.tramo}" (${ra.pct}% de lo que entra) y ${cuando} pasarías a ${rd.pct}%.`)
    }
    if (capacidad.cuotaSobreIngreso != null) {
      const c = capacidad.cuotaSobreIngreso
      if (c >= umbrales.cuotaSobreIngreso.alto) sumar('cuota', 'alto', `La cuota nueva sola se lleva el ${c}% de lo que entra por mes.`)
      else if (c >= umbrales.cuotaSobreIngreso.moderado) sumar('cuota', 'moderado', `La cuota nueva se lleva el ${c}% de lo que entra por mes.`)
    }
  } else {
    faltantes.push('No tengo un ingreso mensual cargado, por lo que no puedo calcular una capacidad de pago real.')
  }

  // ── 🎯 El objetivo de bajar las tarjetas ──
  let objetivoInfo = null
  if (objetivo > 0) {
    // Si ningún mes del plan baja del objetivo, se llega cuando termina la
    // última cuota: el mes siguiente al último con algo por pagar.
    const llega = (p) => p.llegaSolo?.mes
      || (p.libreEn ? sumarMeses(p.libreEn, 1) : mesActual)
    const llegaAntes = llega(antes.plan)
    const llegaDespues = llega(despues.plan)
    const distancia = mesesEntreKeys
    const retraso = Math.max(0, distancia(llegaAntes, llegaDespues) || 0)
    objetivoInfo = {
      objetivo: r2(objetivo), llegaAntes, llegaDespues, retraso,
      sobreObjetivoProx: r2(Math.max(0, compDespues - objetivo)),
    }
    if (simulada && retraso != null && retraso >= umbrales.retrasoObjetivo.alto) {
      sumar('objetivo', 'alto', `Llegar a tu objetivo de ${fmt(objetivo)} por mes se correría ${retraso} meses (de ${mesLabel(llegaAntes)} a ${mesLabel(llegaDespues)}).`)
    } else if (simulada && retraso != null && retraso >= umbrales.retrasoObjetivo.moderado) {
      sumar('objetivo', 'moderado', `Llegar a tu objetivo de ${fmt(objetivo)} por mes se correría ${retraso} ${retraso === 1 ? 'mes' : 'meses'}.`)
    }
  }

  // ── Lo que no va a tarjeta: sale de la caja hoy ──
  let caja = null
  if (!esTarjeta) {
    if (enCuentas != null) {
      const pct = enCuentas > 0 ? Math.round((costo.total / enCuentas) * 1000) / 10 : null
      caja = { antes: r2(enCuentas), despues: r2(enCuentas - costo.total), pct }
      if (costo.total > enCuentas) sumar('caja', 'alto', `La compra (${fmt(costo.total)}) es más de lo que hay hoy en tus cuentas (${fmt(enCuentas)}).`)
      else if (pct >= umbrales.sobreCaja.alto) sumar('caja', 'alto', `Se lleva el ${pct}% de la plata que tenés hoy en cuentas.`)
      else if (pct >= umbrales.sobreCaja.moderado) sumar('caja', 'moderado', `Se lleva el ${pct}% de la plata que tenés hoy en cuentas.`)
    }
  }

  // ── ⚠️ El costo de financiar ──
  const costoAlto = costo.recargoPct != null && costo.recargoPct >= umbrales.recargo.alto
  if (esTarjeta && costo.cuotas > 1 && !costo.costoConocido) {
    faltantes.push('No tengo información suficiente para calcular el costo financiero exacto de esta financiación.')
  }

  // ── 💡 La lectura: qué pasa, en castellano y sin juzgar ──
  // v2.691.0: en cuatro partes, porque son cuatro preguntas distintas:
  //   A. qué cambia inmediatamente · B. qué pasa los próximos meses
  //   C. qué lo compensa (planes que terminan) · D. qué pasa con el objetivo
  // `lectura` sigue siendo la lista entera, en ese orden.
  const hoyL = [], mesesL = [], compensaL = [], objetivoL = []
  if (simulada) {
    if (tarjeta?.hayLimite) {
      hoyL.push(`La compra aumenta el uso de ${tarjeta.nombre} del ${tarjeta.antes.pct}% al ${tarjeta.despues.pct}% y reduce el disponible en unos ${fmt(tarjeta.antes.disponible - tarjeta.despues.disponible)} (queda ${fmt(tarjeta.despues.disponible)}).`)
    }
    if (compDespues !== compAntes) {
      hoyL.push(`El próximo resumen de tus tarjetas pasaría de ${fmt(compAntes)} a ${fmt(compDespues)}.`)
    } else if (tarjeta?.vencimiento?.mes && !tarjeta.vencimiento.esElProximo) {
      hoyL.push(`No toca el próximo resumen: empieza a pagarse en el de ${mesLabel(tarjeta.vencimiento.mes)}.`)
    }
    mesesL.push(costo.cuotas > 1
      ? `La compra agregaría ${fmt(costo.cuota)} por mes durante ${costo.cuotas} meses${ultimaCuota ? `, hasta ${mesLabel(ultimaCuota)}` : ''}.`
      : `La compra entra entera en un resumen: ${fmt(costo.total)}.`)
    if (cuotasCompra[0]?.mesVence) mesesL.push(`El primer pago impactaría en el resumen de ${mesLabel(cuotasCompra[0].mesVence)}.`)
    if (pico && costo.cuotas > 1) {
      mesesL.push(`El mes más cargado sería ${mesLabel(pico.mes)}: ${fmt(pico.total)} de tarjetas (sin la compra, ${fmt(pico.actual)})${capacidad?.pico ? `, el ${capacidad.pico.despues.pct}% de lo que entra` : ''}.`)
    }
    const libera = liberaciones.reduce((s, l) => s + l.monto, 0)
    if (libera > 0 && costo.cuotas > 1) {
      const primera = liberaciones[0]
      const fila = proyeccion.find(p => p.mes === primera.mes)
      compensaL.push(`A partir de ${mesLabel(primera.mes)} se liberan ${fmt(primera.monto)} por mes de otros planes${liberaciones.length > 1 ? ` (y ${fmt(libera - primera.monto)} más en los meses siguientes)` : ''}. Mientras dura, se terminan planes por ${fmt(libera)} por mes, así que el impacto real de esos meses es menor.`)
      if (fila) {
        const neto = fila.vsHoy
        compensaL.push(neto <= 0
          ? `Desde ${mesLabel(primera.mes)}, aun con la cuota nueva, pagarías ${fmt(Math.abs(neto))} por mes MENOS que el próximo resumen de hoy.`
          : `Desde ${mesLabel(primera.mes)}, el cambio neto contra el próximo resumen de hoy baja a +${fmt(neto)} por mes.`)
      }
    } else if (simulada && costo.cuotas > 1) {
      compensaL.push('Mientras dura la compra no termina ningún otro plan: la cuota nueva se suma entera cada mes.')
    }
  } else if (!esTarjeta) {
    hoyL.push(`Es un pago de ${fmt(costo.total)} que sale hoy de tus cuentas: no agrega cuotas ni toca tus tarjetas.`)
    if (caja) hoyL.push(`En cuentas quedarían ${fmt(caja.despues)}.`)
  }
  if (costo.costoConocido && costo.recargo > 0) {
    hoyL.push(`Financiado pagás ${fmt(costo.recargo)} más que al contado (${costo.recargoPct}% más).`)
  } else if (costo.costoConocido && costo.cuotas > 1) {
    hoyL.push('Sin interés: en cuotas pagás lo mismo que al contado.')
  }
  if (objetivoInfo && simulada) {
    objetivoL.push(objetivoInfo.retraso > 0
      ? `Si tu prioridad es bajar las tarjetas a ${fmt(objetivo)} por mes, esta financiación lo retrasa ${objetivoInfo.retraso} ${objetivoInfo.retraso === 1 ? 'mes' : 'meses'}: llegabas en ${mesLabel(objetivoInfo.llegaAntes)} y llegarías en ${mesLabel(objetivoInfo.llegaDespues)}.`
      : `Con esta compra, el objetivo de bajar las tarjetas a ${fmt(objetivo)} por mes continúa proyectándose para ${mesLabel(objetivoInfo.llegaDespues)}.`)
  }
  const lecturaPorTema = [
    { id: 'hoy', titulo: 'Qué cambia inmediatamente', lineas: hoyL },
    { id: 'meses', titulo: 'Qué pasa los próximos meses', lineas: mesesL },
    { id: 'compensa', titulo: 'Qué lo compensa', lineas: compensaL },
    { id: 'objetivo', titulo: 'Qué pasa con tu objetivo', lineas: objetivoL },
  ].filter(g => g.lineas.length)
  const lectura = lecturaPorTema.flatMap(g => g.lineas)

  return {
    compra: { ...costo, medio: compra.medio, que: (compra.que || '').trim(), fecha },
    tarjeta, proyeccion, liberaciones,
    compromiso: {
      mes: mesProx, antes: r2(compAntes), despues: r2(compDespues), aumento: r2(compDespues - compAntes),
      pico: pico ? { mes: pico.mes, antes: pico.actual, despues: pico.total } : null,
    },
    primerPago: cuotasCompra[0]?.mesVence || null, ultimaCuota,
    capacidad, objetivo: objetivoInfo, caja,
    nivel, razones, costoAlto, faltantes, lectura, lecturaPorTema,
  }
}

/**
 * La misma compra en cada tarjeta, para comparar. No elige: devuelve los
 * números de cada una (disponible, resumen en el que cae, cuándo vence).
 */
export function compararTarjetas(base) {
  const tarjetas = (base.tarjetas || []).filter(t => (t?.moneda || 'ARS') === 'ARS')
  return tarjetas.map(t => {
    const a = analizarCompra({ ...base, compra: { ...base.compra, medio: 'tarjeta', tarjetaId: t.id } })
    return {
      id: t.id, nombre: t.nombre || 'Tarjeta',
      hayLimite: !!a.tarjeta?.hayLimite,
      disponibleAntes: a.tarjeta?.antes.disponible ?? null,
      disponibleDespues: a.tarjeta?.despues.disponible ?? null,
      pctDespues: a.tarjeta?.despues.pct ?? null,
      noAlcanza: !!a.tarjeta?.noAlcanza,
      deudaAntes: a.tarjeta?.antes.deuda ?? 0,
      resumen: a.tarjeta?.vencimiento || null,
      nivel: a.nivel,
    }
  })
}

/**
 * ¿Cuánto puedo gastar? Un RANGO orientativo, con de dónde sale cada punta.
 * No es un permiso: son los números que acotan la respuesta.
 */
export function cuantoPuedoGastar({ tarjetas = [], comprobantes = [], mesActual, ingresoMensual = 0, objetivo = 0 }) {
  const mesProx = sumarMeses(mesActual, 1)
  const compProx = compromisoDelMes(tarjetas, comprobantes, mesProx).total
  const disponibles = (tarjetas || []).filter(t => (t?.moneda || 'ARS') === 'ARS').map(t => {
    const e = estadoLimite(t, datosDeMes(t, comprobantes, mesActual), deudaPorCuotas(t, comprobantes, mesActual).total)
    return { nombre: t.nombre, hayLimite: e.hayLimite, disponible: e.disponible }
  })
  const conLimite = disponibles.filter(d => d.hayLimite)
  const r = ratioEndeudamiento(compProx, ingresoMensual)
  return {
    compromisoProx: r2(compProx),
    // hasta dónde deja el banco (suma de disponibles)
    disponibleTarjetas: conLimite.length ? r2(conLimite.reduce((s, d) => s + d.disponible, 0)) : null,
    porTarjeta: disponibles,
    // cuánta cuota mensual más entra sin pasar del 30% de lo que entra
    margenCuotaAl30: r ? r.margenAl30 : null,
    ingreso: ingresoMensual > 0 ? r2(ingresoMensual) : null,
    // cuánta cuota mensual más entra sin pasarte de tu objetivo
    margenObjetivo: objetivo > 0 ? r2(Math.max(0, objetivo - compProx)) : null,
    objetivo: objetivo > 0 ? r2(objetivo) : null,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.691.0: 🔀 ¿QUÉ PASA SI...? — LA MISMA COMPRA EN VARIOS ESCENARIOS
//
// Cada escenario es `analizarCompra` corrido con una sola cosa cambiada. No hay
// fórmulas nuevas: si un escenario da otro número es porque cambió el dato de
// entrada (la fecha, las cuotas, lo que ya pagaste), no la regla.
// ─────────────────────────────────────────────────────────────────────────────

/** 'YYYY-MM-DD' un mes más adelante, sin pasarse del último día del mes. */
export function unMesDespues(iso) {
  const [y, m, d] = String(iso).split('-').map(Number)
  const mk = sumarMeses(`${y}-${String(m).padStart(2, '0')}`, 1)
  const [y2, m2] = mk.split('-').map(Number)
  const ultimo = new Date(y2, m2, 0).getDate()
  return `${mk}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}

/** Lo que se muestra de un escenario, en una fila de la tabla. */
function filaDe(id, titulo, a, extra = {}) {
  const t = a.tarjeta
  return {
    id, titulo,
    cuota: a.compra.cuota, total: a.compra.total, costoConocido: a.compra.costoConocido,
    cuotas: a.compra.cuotas,
    usoAntes: t?.hayLimite ? t.antes.pct : null,
    uso: t?.hayLimite ? t.despues.pct : null,
    disponible: t?.hayLimite ? t.despues.disponible : null,
    deuda: t ? t.despues.deuda : null,
    primerPago: a.primerPago, hasta: a.ultimaCuota,
    // el compromiso que mide la compra: el mes más cargado mientras dura
    pico: a.compromiso.pico
      ? { mes: a.compromiso.pico.mes, total: a.compromiso.pico.despues, pct: a.capacidad?.pico?.despues.pct ?? null }
      : { mes: a.compromiso.mes, total: a.compromiso.despues, pct: a.capacidad?.proximo?.despues.pct ?? null },
    objetivo: a.objetivo ? a.objetivo.llegaDespues : null,
    nivel: a.nivel,
    fuente: 'simulado',
    ...extra,
  }
}

/**
 * Los escenarios de la misma compra.
 *
 * @param base       lo mismo que recibe `analizarCompra`
 * @param pagoPrevio cuánto pagarías de la tarjeta ANTES de comprar (0 = no se simula)
 * @param planes     las cantidades de cuotas a comparar
 */
export function compararEscenarios(base, { pagoPrevio = 0, planes = [1, 3, 6, 9, 12, 18, 24] } = {}) {
  const fmt = base.fmt || ((v) => `$${Math.round(num(v)).toLocaleString('es-AR')}`)
  const mesLabel = base.mesLabel || ((m) => m)
  const ahora = analizarCompra(base)
  if (base.compra?.medio !== 'tarjeta' || !ahora.tarjeta) {
    return { ahora, esperar: null, pagar: null, filas: [filaDe('ahora', '🕐 Comprar ahora', ahora)], comparacionEspera: null }
  }

  // ── 📅 Esperar un mes: todo corrido un mes, con los mismos movimientos ──
  // ⚠️ Supone que pagás los resúmenes que vencen en el medio: por eso las
  // cuotas de este mes dejan de pesar en la deuda. Es una ESTIMACIÓN y se dice.
  const hoy2 = unMesDespues(base.hoy)
  const esperar = analizarCompra({
    ...base, mesActual: sumarMeses(base.mesActual, 1), hoy: hoy2,
    compra: { ...base.compra, fecha: hoy2 },
  })

  // ── 💵 Pagar deuda primero ──
  // ⚠️ Un pago baja la DEUDA y sube el DISPONIBLE, pero no cancela las cuotas
  // que vienen: esas siguen venciendo igual. Por eso el compromiso de los
  // próximos meses no cambia, y se dice. Cómo lo imputa el banco es
  // estimación.
  let pagar = null
  const pago = Math.max(0, num(pagoPrevio))
  if (pago > 0) {
    const t = ahora.tarjeta
    const aplicado = Math.min(pago, t.antes.deuda)
    const dispHoy = t.hayLimite ? Math.min(t.limite, t.antes.disponible + aplicado) : null
    const dispLuego = t.hayLimite ? Math.max(0, Math.min(t.limite, t.despues.disponible + aplicado)) : null
    const uso = (disp) => (t.hayLimite && t.limite > 0 ? Math.min(100, Math.round(((t.limite - disp) / t.limite) * 100)) : null)
    pagar = {
      pago: r2(pago), aplicado: r2(aplicado),
      sobra: r2(pago - aplicado),
      deudaHoy: t.antes.deuda,
      deudaTrasPago: r2(t.antes.deuda - aplicado),
      deudaTrasCompra: r2(t.despues.deuda - aplicado),
      disponibleHoy: t.antes.disponible,
      disponibleTrasPago: dispHoy, disponibleTrasCompra: dispLuego,
      usoHoy: t.hayLimite ? t.antes.pct : null,
      usoTrasPago: dispHoy != null ? uso(dispHoy) : null,
      usoTrasCompra: dispLuego != null ? uso(dispLuego) : null,
      // lo que ya no alcanza con el disponible de hoy y sí después del pago
      ahoraAlcanza: t.noAlcanza && t.hayLimite && ahora.compra.total <= dispHoy + 0.5,
    }
  }

  // ── Las filas de la tabla ──
  const filas = [
    filaDe('ahora', '🕐 Comprar ahora', ahora),
    filaDe('esperar', '📅 Esperar 1 mes', esperar, { fuente: 'estimado' }),
  ]
  if (pagar) {
    filas.push({
      ...filaDe('pagar', `💵 Pagar ${fmt(pagar.pago)} primero`, ahora, { fuente: 'estimado' }),
      uso: pagar.usoTrasCompra, disponible: pagar.disponibleTrasCompra, deuda: pagar.deudaTrasCompra,
    })
  }
  const elegidas = Math.max(1, Math.round(num(base.compra.cuotas)) || 1)
  const usados = new Set((base.comprobantes || [])
    .filter(c => c?.tipo === 'pago_tarjeta' && c.cuenta_origen_id === base.compra.tarjetaId)
    .map(c => Math.max(1, Math.round(num(c.cuotas)) || 1)))
  const cuotas = [...new Set([...planes, elegidas])].sort((x, y) => x - y).map(n => {
    const esLaElegida = n === elegidas
    const a = esLaElegida ? ahora : analizarCompra({
      ...base,
      compra: {
        ...base.compra, cuotas: n,
        interes: n === 1 ? 'sin' : base.compra.interes === 'sin' ? 'sin' : 'desconocido',
        totalFinanciado: 0,
      },
    })
    return filaDe(`cuotas-${n}`, n === 1 ? '1 pago' : `${n} cuotas`, a, {
      elegida: esLaElegida,
      // los planes con los que YA compraste en esta tarjeta: la app no sabe qué
      // te ofrece el comercio, pero sí qué usaste antes
      usadoAntes: usados.has(n),
    })
  })

  // ── 🕐 vs 📅: qué cambia esperando ──
  const comparacionEspera = (() => {
    const pA = ahora.primerPago; const pB = esperar.primerPago
    if (!pA || !pB) return null
    // los planes que terminan entre el primer pago de hoy y el de dentro de un mes
    const libera = ahora.proyeccion
      .filter(p => p.mes >= sumarMeses(pA, -1) && p.mes < sumarMeses(pB, -1))
      .reduce((s, p) => s + p.liberaEnSiguiente, 0)
    const totalA = ahora.proyeccion.find(p => p.mes === pA)?.total ?? null
    const totalB = esperar.proyeccion.find(p => p.mes === pB)?.total ?? null
    const lineas = []
    lineas.push(pA === pB
      ? `Esperar un mes no cambia el resumen en el que empieza a pagarse (${mesLabel(pA)}).`
      : `Esperando un mes, la primera cuota cae en ${mesLabel(pB)} en vez de ${mesLabel(pA)}.`)
    if (libera > 0) {
      lineas.push(`Para entonces se liberan ${fmt(libera)} por mes de otros planes, así que la compra tendría un impacto menor sobre tu compromiso.`)
    } else {
      lineas.push('En el medio no termina ningún plan: el peso mensual de la compra es el mismo.')
    }
    if (totalA != null && totalB != null) {
      lineas.push(`El primer mes con la compra pagarías ${fmt(totalB)} de tarjetas esperando, contra ${fmt(totalA)} comprando ahora.`)
    }
    if (ahora.tarjeta?.hayLimite && esperar.tarjeta?.hayLimite) {
      lineas.push(`El disponible después de comprar sería ${fmt(esperar.tarjeta.despues.disponible)} esperando, contra ${fmt(ahora.tarjeta.despues.disponible)} ahora (supone que pagás el resumen de este mes).`)
    }
    return { primerPagoAhora: pA, primerPagoEsperando: pB, libera: r2(libera), totalAhora: totalA, totalEsperando: totalB, lineas }
  })()

  return { ahora, esperar, pagar, filas, cuotas, comparacionEspera }
}
