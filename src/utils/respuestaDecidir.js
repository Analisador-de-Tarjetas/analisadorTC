// src/utils/respuestaDecidir.js
//
// v2.690.0: LA RESPUESTA A UNA PREGUNTA LIBRE DE 🧠 DECIDIR.
//
// Toma lo que `interpretarPregunta` sacó de la frase y corre el MISMO motor que
// el formulario. Cada renglón dice de dónde sale su número:
//   'real'      → un dato cargado en la app
//   'estimado'  → sale de un promedio (los ingresos)
//   'simulado'  → cómo quedaría si hicieras la compra o el pago
// y lo que falta para contestar se dice, en vez de rellenarlo.
import {
  analizarCompra, compararTarjetas, cuantoPuedoGastar,
} from './decidir'
import { EJEMPLOS_PREGUNTA } from './preguntaDecidir'
import { sumarMeses, datosDeMes, deudaPorCuotas } from './tarjetas'
import { estadoLimite } from './limiteTarjeta'
import { compraDeDecidir } from './cajaDelMes'
import { compraContraObjetivo } from './planSalida'

const r = (texto, fuente = null) => ({ texto, fuente })

/**
 * @param p        lo que devuelve `interpretarPregunta`
 * @param ctx      { tarjetas, comprobantes, mesActual, hoy, ingresoMensual, objetivo,
 *                   enCuentas, fmt, mesLabel, form: la compra del formulario (para
 *                   completar lo que la frase no dice) }
 * @returns { titulo, renglones: [{ texto, fuente }], compra?: la compra para cargar en el formulario }
 */
export function responderPregunta(p, ctx) {
  const { fmt, mesLabel, form = {} } = ctx
  const tarjetas = (ctx.tarjetas || []).filter(t => (t?.moneda || 'ARS') === 'ARS')
  const nombre = (id) => tarjetas.find(t => t.id === id)?.nombre || 'la tarjeta'
  const monto = p.monto || Number(form.monto) || 0
  const cuotas = p.cuotas || Number(form.cuotas) || 1
  const tarjetaId = p.tarjetaIds?.[0] || form.tarjetaId || tarjetas[0]?.id || null
  const base = {
    tarjetas, comprobantes: ctx.comprobantes, mesActual: ctx.mesActual, hoy: ctx.hoy,
    ingresoMensual: ctx.ingresoMensual, objetivo: ctx.objetivo, enCuentas: ctx.enCuentas,
    fmt, mesLabel,
  }
  const pideMonto = {
    titulo: 'Me falta el monto',
    renglones: [r('Decime cuánto: por ejemplo "¿qué tarjeta uso para $400.000 en 6 cuotas?", o cargalo arriba en el formulario.')],
  }

  if (p.intencion === 'nada') {
    return {
      titulo: 'No entendí la pregunta',
      renglones: [r('Puedo contestar cosas como:'), ...EJEMPLOS_PREGUNTA.map(e => r(`· ${e}`))],
    }
  }

  if (p.intencion === 'cuanto') {
    const c = cuantoPuedoGastar(base)
    const renglones = [r(`El próximo resumen de tus tarjetas ya suma ${fmt(c.compromisoProx)}.`, 'real')]
    renglones.push(c.disponibleTarjetas != null
      ? r(`Entre las tarjetas con límite cargado tenés ${fmt(c.disponibleTarjetas)} disponibles: es lo máximo que el banco te deja comprar hoy.`, 'real')
      : r('Ninguna tarjeta tiene el límite cargado: no sé cuánto te deja comprar el banco.'))
    if (c.margenCuotaAl30 != null) {
      renglones.push(r(`Con lo que entra por mes (${fmt(c.ingreso)}, promedio), podés sumar hasta ${fmt(c.margenCuotaAl30)} de cuota mensual sin pasar del 30% comprometido.`, 'estimado'))
    } else {
      renglones.push(r('No tengo un ingreso mensual cargado, por lo que no puedo calcular cuánta cuota más entra.'))
    }
    if (c.margenObjetivo != null) {
      renglones.push(r(`Para no pasarte de tu objetivo de ${fmt(c.objetivo)} por mes, te quedan ${fmt(c.margenObjetivo)} de cuota el mes que viene.`, 'real'))
    }
    renglones.push(r('Es un rango para orientarte, no un permiso: la decisión es tuya.'))
    return { titulo: '¿Cuánto podés gastar?', renglones }
  }

  // ── v2.691.0: preguntas sobre la TARJETA, sin compra de por medio ──
  if (p.intencion === 'disponible' || p.intencion === 'bajarUso') {
    const t = tarjetas.find(x => x.id === tarjetaId)
    if (!t) return { titulo: 'No tenés tarjetas en pesos', renglones: [] }
    const estadoEn = (m) => estadoLimite(t, datosDeMes(t, ctx.comprobantes, m), deudaPorCuotas(t, ctx.comprobantes, m).total)
    const hoy = estadoEn(ctx.mesActual)
    if (!hoy.hayLimite) {
      return { titulo: t.nombre, renglones: [r(`${t.nombre} no tiene el límite cargado: no puedo calcular el disponible ni el uso. Se carga desde la card de la tarjeta.`)] }
    }

    if (p.intencion === 'bajarUso') {
      const pct = p.pct || 50
      const pagar = Math.max(0, hoy.usado - (hoy.total * pct) / 100)
      const renglones = [r(`Hoy ${t.nombre} está usada al ${hoy.pct}%: ${fmt(hoy.usado)} de ${fmt(hoy.total)}.`, 'real')]
      if (pagar <= 0.5) {
        renglones.push(r(`Ya estás por debajo del ${pct}%: no hace falta pagar nada para eso.`, 'real'))
      } else {
        renglones.push(r(`Para bajar al ${pct}% tendrías que pagar unos ${fmt(pagar)}: el uso quedaría en ${fmt(hoy.total * pct / 100)}.`, 'estimado'))
      }
      if (Number(form.monto) > 0) {
        const a = analizarCompra({ ...base, compra: { ...form, medio: 'tarjeta', tarjetaId: t.id, fecha: ctx.hoy } })
        if (a.tarjeta?.hayLimite) {
          const pagarCon = Math.max(0, (a.tarjeta.limite - a.tarjeta.despues.disponible) - (hoy.total * pct) / 100)
          renglones.push(r(`Con la compra de ${fmt(form.monto)} que estás simulando, serían ${fmt(pagarCon)}.`, 'simulado'))
        }
      }
      renglones.push(r('Cómo lo imputa el banco depende de qué resumen cancele ese pago.'))
      return { titulo: `¿Cuánto pagar para bajar ${t.nombre} al ${pct}%?`, renglones }
    }

    // 'disponible': cómo se va liberando el límite si pagás cada resumen y no comprás más.
    // "Después de pagar el resumen de X" = el estado del mes siguiente: lo que
    // queda son las cuotas que vencen de ahí en adelante.
    const trasPagar = (m) => estadoEn(sumarMeses(m, 1))
    const renglones = [r(`Hoy ${t.nombre} tiene ${fmt(hoy.disponible)} disponibles (uso ${hoy.pct}%).`, 'real')]
    ;[0, 2, 5].forEach(n => {
      const m = sumarMeses(ctx.mesActual, n)
      const e = trasPagar(m)
      renglones.push(r(`Después de pagar el resumen de ${mesLabel(m)}: unos ${fmt(e.disponible)} (uso ${e.pct}%).`, 'estimado'))
    })
    let libre = null
    for (let n = 0; n <= 36 && !libre; n++) {
      const m = sumarMeses(ctx.mesActual, n)
      if (trasPagar(m).usado <= 0.5) libre = m
    }
    if (libre) renglones.push(r(`Queda con todo el límite libre después de pagar el resumen de ${mesLabel(libre)}, que tiene la última cuota.`, 'estimado'))
    const quiero = p.monto || Number(form.monto) || 0
    if (quiero > 0) {
      if (hoy.disponible >= quiero) {
        renglones.push(r(`Para ${fmt(quiero)} ya alcanza hoy.`, 'real'))
      } else {
        let desde = null
        for (let n = 0; n <= 36 && !desde; n++) {
          const m = sumarMeses(ctx.mesActual, n)
          if (trasPagar(m).disponible >= quiero) desde = m
        }
        renglones.push(r(desde
          ? `Para tener ${fmt(quiero)} disponibles, alcanza después de pagar el resumen de ${mesLabel(desde)}.`
          : `Con las cuotas que tenés, ${fmt(quiero)} no llegan a quedar disponibles en los próximos 3 años.`, 'estimado'))
      }
    }
    renglones.push(r('Supone que pagás cada resumen entero y que no comprás nada más.'))
    return { titulo: `¿Cuándo se libera ${t.nombre}?`, renglones }
  }

  if (!monto) return pideMonto

  if (p.intencion === 'tarjeta') {
    const compra = { monto, medio: 'tarjeta', cuotas, interes: form.interes || 'desconocido', fecha: ctx.hoy }
    let filas = compararTarjetas({ ...base, compra })
    if (p.tarjetaIds?.length >= 2) filas = filas.filter(f => p.tarjetaIds.includes(f.id))
    if (!filas.length) return { titulo: 'No tenés tarjetas en pesos', renglones: [] }
    const renglones = filas.map(f => r(
      `${f.nombre}: ${f.hayLimite
        ? (f.noAlcanza ? `no alcanza (tiene ${fmt(f.disponibleAntes)} disponibles)` : `quedarían ${fmt(f.disponibleDespues)} disponibles (${f.pctDespues}% usado)`)
        : 'sin límite cargado'}`
      + (f.resumen?.mes ? ` · entra en el resumen de ${mesLabel(f.resumen.mes)}${f.resumen.vence ? `, que vence el ${f.resumen.vence}` : ''}` : ''),
      'simulado'))
    // Los dos criterios que más se usan, dichos como hechos — no se elige por vos
    const conLimite = filas.filter(f => f.hayLimite && !f.noAlcanza)
    const masAire = conLimite.slice().sort((a, b) => b.disponibleDespues - a.disponibleDespues)[0]
    const masTiempo = filas.filter(f => f.resumen?.mes).slice().sort((a, b) => b.resumen.mes.localeCompare(a.resumen.mes))[0]
    if (masAire) renglones.push(r(`La que más disponible te deja después es ${masAire.nombre}.`))
    if (masTiempo && filas.some(f => f.resumen?.mes && f.resumen.mes !== masTiempo.resumen.mes)) {
      renglones.push(r(`La que más tarda en cobrártela es ${masTiempo.nombre}: cae en el resumen de ${mesLabel(masTiempo.resumen.mes)}.`))
    }
    renglones.push(r('No elijo por vos: depende de si te importa más el disponible o tener más tiempo para pagar.'))
    return { titulo: `${fmt(monto)} en ${cuotas} ${cuotas === 1 ? 'pago' : 'cuotas'}: cómo queda cada tarjeta`, renglones }
  }

  if (!tarjetaId) return { titulo: 'No tenés tarjetas en pesos', renglones: [r('Para simular en cuotas hace falta una tarjeta de crédito cargada.')] }
  const compra = { monto, medio: 'tarjeta', tarjetaId, cuotas, interes: form.interes || 'desconocido', fecha: ctx.hoy, que: form.que }

  if (p.intencion === 'esperar') {
    const hoy = analizarCompra({ ...base, compra })
    const [y, m, d] = String(ctx.hoy).split('-')
    const dentroDeUnMes = `${sumarMeses(`${y}-${m}`, 1)}-${d}`
    const luego = analizarCompra({ ...base, compra: { ...compra, fecha: dentroDeUnMes } })
    const renglones = [
      r(`Comprando hoy: entra en el resumen de ${mesLabel(hoy.tarjeta?.vencimiento?.mes)} y el próximo resumen pasa de ${fmt(hoy.compromiso.antes)} a ${fmt(hoy.compromiso.despues)}.`, 'simulado'),
      r(`Esperando un mes: entra en el resumen de ${mesLabel(luego.tarjeta?.vencimiento?.mes)}${luego.compromiso.aumento === 0 ? ' y el próximo resumen no cambia' : ''}.`, 'simulado'),
    ]
    const hasta = sumarMeses(ctx.mesActual, 1)
    const libera = hoy.liberaciones.filter(l => l.mes <= sumarMeses(hasta, 1)).reduce((s, l) => s + l.monto, 0)
    if (libera > 0) renglones.push(r(`Para entonces se terminan planes por ${fmt(libera)} por mes.`, 'real'))
    renglones.push(r('Lo que no cambia esperando es el total: la compra es la misma.'))
    return { titulo: `¿Y si esperás un mes? · ${fmt(monto)} con ${nombre(tarjetaId)}`, renglones, compra }
  }

  if (p.intencion === 'pagarPrimero') {
    const pago = p.monto
    const compraForm = Number(form.monto) > 0
      ? { ...compra, monto: Number(form.monto), cuotas: Number(form.cuotas) || 1, tarjetaId: form.tarjetaId || tarjetaId }
      : null
    const a = analizarCompra({ ...base, compra: compraForm || { ...compra, monto: 0 } })
    const t = a.tarjeta
    if (!t) return { titulo: 'Elegí una tarjeta', renglones: [r('Para simular el pago hace falta una tarjeta.')] }
    const deudaLuego = Math.max(0, t.antes.deuda - pago)
    const renglones = [
      r(`Pagando ${fmt(pago)} primero, la deuda de ${t.nombre} baja de ${fmt(t.antes.deuda)} a ${fmt(deudaLuego)}.`, 'simulado'),
    ]
    if (t.hayLimite) {
      renglones.push(r(`El disponible subiría de ${fmt(t.antes.disponible)} a unos ${fmt(Math.min(t.limite, t.antes.disponible + pago))}.`, 'simulado'))
    }
    if (compraForm) {
      renglones.push(r(`Si después hacés la compra de ${fmt(compraForm.monto)}, la deuda quedaría en ${fmt(deudaLuego + a.compra.total)} (sin el pago: ${fmt(t.despues.deuda)}).`, 'simulado'))
    }
    renglones.push(r('Cómo lo imputa el banco depende de qué resumen cancele ese pago.'))
    return { titulo: `¿Y si primero pagás ${fmt(pago)}?`, renglones }
  }

  // 'compra': la simulación entera, resumida
  const a = analizarCompra({ ...base, compra })
  const renglones = a.lectura.map(l => r(l, 'simulado'))
  a.razones.forEach(x => renglones.push(r(`${x.nivel === 'alto' ? '🔴' : '🟡'} ${x.texto}`)))
  // v2.692.0: y contra la caja del mes (Sobrante), si hay plan
  const enCaja = compraDeDecidir(ctx.cajaMes, a, ctx.mesActual)
  if (enCaja) {
    const s = (v) => (v < 0 ? `−${fmt(-v)}` : fmt(v))
    renglones.push(r(enCaja.ahora !== enCaja.antes
      ? `💰 Tu dinero libre proyectado del mes pasaría de ${s(enCaja.antes)} a ${s(enCaja.ahora)}.`
      : `💰 Este mes no cambia tu dinero libre (${s(enCaja.antes)}); en los meses que pague te quedarían unos ${s(enCaja.proximos)}.`, 'simulado'))
    renglones.push(r(`${enCaja.icono} ${enCaja.label}: ${enCaja.texto}.`))
  }
  // v2.693.0: y contra el objetivo de normalizar las tarjetas
  const objetivo = compraContraObjetivo(a, ctx.indiceSalida || null, fmt)
  if (objetivo) renglones.push(r(`🧹 ${objetivo.texto}`))
  a.faltantes.forEach(f => renglones.push(r(`ℹ️ ${f}`)))
  renglones.push(r('🔀 También podés comparar qué pasa si esperás un mes, si pagás primero parte de la deuda o si cambiás la cantidad de cuotas: tocá "Ver el análisis completo".'))
  return {
    titulo: `${fmt(monto)} en ${cuotas} ${cuotas === 1 ? 'pago' : 'cuotas'} con ${nombre(tarjetaId)}`,
    renglones, compra, nivel: a.nivel,
  }
}
