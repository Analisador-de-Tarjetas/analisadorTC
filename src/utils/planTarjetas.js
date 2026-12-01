// src/utils/planTarjetas.js
// v2.373.0: EL PLAN DE ACCIÓN — qué hacer para que las tarjetas pesen menos.
//
// Toda la suite de Tarjeta contesta preguntas sueltas: cuánto pago este mes,
// cuánto de eso es refinanciación, cuándo se libera cada plan. Lo que no había
// era la respuesta a la única pregunta que importa: **¿y entonces qué hago?**
//
// Este archivo mira las tres cosas a la vez —lo que ya está comprometido mes a
// mes, lo que se libera y lo que estás pagando de más por refinanciar— y saca
// recomendaciones CONCRETAS, con nombre, mes y monto. Nada de "gastá menos":
// "en noviembre ya tenés $X, no compres en cuotas este ciclo".
//
// Reglas de la casa:
//   · nada se inventa: si falta el dato (el ingreso, el interés de un plan) la
//     recomendación que lo necesita no aparece, y se dice qué falta cargar
//   · cada consejo trae el número que lo justifica, para poder discutirlo
//   · el orden es por impacto en plata, no por prolijidad temática
//
// v2.376.0: ESTE ES EL ÚNICO LUGAR DONDE VIVEN LAS REGLAS DE TARJETA.
//
// Hasta la v2.375.0 había dos motores de consejos: éste y `recomendaciones.js`,
// que tenía sus propias reglas de tarjeta —la del alivio hasta con el mismo
// emoji 🔓—. Dos motores dando consejos parecidos con números que podían no
// coincidir es peor que uno solo dando menos.
//
// Ahora `recomendaciones.js` importa de acá: cada regla dice con `general` si
// también aplica al hogar (y entonces aparece en 🧭 Qué hacer) o si es un
// detalle operativo de la tarjeta (y se queda en 🎯 Plan de acción).
//
// El contrato es el mismo que el del otro motor, para que las dos vistas puedan
// mezclar las listas sin traducir nada:
//   { id, nivel, icono, titulo, detalle, accion, monto }
// y acá se le suman `tipo`, `peso`, `mes` y `general`, que usa el plan.

import { planDeAtaque } from './interesesTarjeta'
import { sumarMesesKey as sumarMes } from './fechasMes' // v2.957.0: la de siempre, no una copia

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100
const pct = (a, b) => b > 0 ? Math.round((a / b) * 100) : 0


/**
 * El diagnóstico y las recomendaciones.
 *
 * @param opciones.tarjetas       las tarjetas de crédito
 * @param opciones.comprobantes   todos los movimientos
 * @param opciones.cuotasDe(c, t) las cuotas de un gasto
 * @param opciones.esRefi(c)      ¿es una refinanciación?
 * @param opciones.esCargo(c)     ¿es un cargo financiero (intereses, IVA)?
 * @param opciones.mesActual      'YYYY-MM'
 * @param opciones.ingresoMensual promedio del hogar (0 = no se sabe)
 * @param opciones.objetivo       cuánto querés pagar por mes como máximo (0 = sin objetivo)
 */
export function planDeAccion({
  tarjetas = [], comprobantes = [], cuotasDe = () => [],
  esRefi = () => false, esCargo = () => false,
  mesActual = '', ingresoMensual = 0, objetivo = 0, horizonte = 12,
  // La plata y los meses se escriben acá adentro, así que el formato entra como
  // dependencia: la app pasa el suyo (con la moneda y el ocultar-saldos puestos)
  // y los tests uno simple.
  fmt = (v) => `$${Math.round(num(v)).toLocaleString('es-AR')}`,
  mesLabel = (m) => m,
} = {}) {
  const porT = Object.fromEntries(tarjetas.map(t => [t.id, t]))
  const gastosDe = (tid) => comprobantes.filter(
    c => c?.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tid)

  // ── 1. La serie: qué se paga cada mes, de acá en adelante ──
  const porMes = {}
  const tocar = (m) => porMes[m] || (porMes[m] = {
    // v2.391.0: `financiacion` son las compras en cuotas y `refi` la deuda
    // reciclada. NO son lo mismo y hasta ahora se sumaban juntas.
    mes: m, total: 0, cant: 0, refi: 0, cargos: 0, financiacion: 0,
    porTarjeta: {}, terminan: [],
  })
  tarjetas.forEach(t => {
    gastosDe(t.id).forEach(c => {
      const qs = cuotasDe(c, t)
      const refi  = esRefi(c)
      const cargo = esCargo(c)
      qs.forEach((q, i) => {
        if (!q?.mesVence || q.mesVence < mesActual) return
        const m = tocar(q.mesVence)
        const v = num(q.montoCuota)
        m.total += v
        m.cant  += 1
        if (refi)  m.refi   += v
        if (cargo) m.cargos += v
        // Una compra en más de una cuota que no es refi ni cargo: eso es
        // financiación de consumo, y en la Argentina suele ser SIN interés.
        if (!refi && !cargo && qs.length > 1) m.financiacion += v
        m.porTarjeta[t.id] = (m.porTarjeta[t.id] || 0) + v
        if (i === qs.length - 1 && qs.length > 1) {
          m.terminan.push({
            nombre: c.nombre_real || c.receptor || 'Plan',
            tarjeta: t.nombre, tarjetaId: t.id, cuota: r2(v), refi,
          })
        }
      })
    })
  })

  const claves = Object.keys(porMes).sort()
  const meses = []
  if (claves.length) {
    for (let m = mesActual || claves[0]; m <= claves[claves.length - 1]; m = sumarMes(m, 1)) {
      const x = porMes[m] || { mes: m, total: 0, cant: 0, refi: 0, cargos: 0,
                               financiacion: 0, porTarjeta: {}, terminan: [] }
      x.total = r2(x.total); x.refi = r2(x.refi); x.cargos = r2(x.cargos)
      x.financiacion = r2(x.financiacion)
      meses.push(x)
      if (meses.length >= horizonte * 2) break
    }
  }
  meses.forEach((m, i) => {
    const sig = meses[i + 1]
    m.libera = r2(Math.max(m.total - (sig ? sig.total : 0), 0))
    m.pctIngreso = ingresoMensual > 0 ? pct(m.total, ingresoMensual) : null
  })

  const proximos = meses.slice(0, horizonte)
  const esteMes  = meses[0] || null
  const pico     = proximos.reduce((a, b) => (b.total > (a?.total ?? -1) ? b : a), null)
  const comprometidoTotal = r2(meses.reduce((s, m) => s + m.total, 0))
  const libreEn = meses.length ? meses[meses.length - 1].mes : null

  // El primer mes en que la cuota baja del objetivo, sin hacer nada
  const llegaSolo = objetivo > 0 ? meses.find(m => m.total <= objetivo) || null : null

  // ── 2. Las refinanciaciones de todas las tarjetas, juntas ──
  const ataques = tarjetas.map(t => {
    const a = planDeAtaque(gastosDe(t.id), { cuotasDe: (c) => cuotasDe(c, t), mesActual })
    return { tarjeta: t, ...a }
  }).filter(a => a.cantidad > 0)
  const todosLosPlanes = ataques
    .flatMap(a => a.activos.map(p => ({ ...p, tarjeta: a.tarjeta.nombre, tarjetaId: a.tarjeta.id })))
    .sort((a, b) => ((b.rindeMes || 0) - (a.rindeMes || 0)) || (b.teAhorras - a.teAhorras))
  const ahorroPosible = r2(todosLosPlanes.reduce((s, p) => s + p.teAhorras, 0))
  const ponerParaAhorrar = r2(todosLosPlanes.reduce((s, p) => s + p.ponesHoy, 0))

  // ── 3. Las recomendaciones ──
  const recs = []
  // `ambito` deja ver, en 🧭 Qué hacer, cuáles vienen de las tarjetas
  const agregar = (r) => recs.push({ ambito: 'tarjetas', ...r })

  // (a) El techo del ciclo: lo que compres hoy cae en el resumen que viene
  if (esteMes) {
    const sig = meses[1]
    if (sig) {
      const margen = objetivo > 0 ? r2(objetivo - sig.total) : null
      agregar({
        id: 'techo-ciclo', tipo: 'compras', icono: '🛒', peso: 90,
        nivel: margen !== null && margen <= 0 ? 'critico' : 'atencion', general: false,
        accion: 'Antes de comprar, mirá en qué mes cae. Una compra en 3 no molesta este mes: molesta en el resumen que ya venía cargado.',
        titulo: margen !== null && margen <= 0
          ? `No compres nada en cuotas este ciclo`
          : `Lo que compres ahora cae en ${mesLabel(sig.mes)}`,
        detalle: margen !== null
          ? (margen <= 0
              ? `${mesLabel(sig.mes)} ya tiene ${fmt(sig.total)} comprometidos y tu objetivo es ${fmt(objetivo)}: ya te pasaste por ${fmt(-margen)} sin haber comprado nada. Cada compra nueva empeora ese mes.`
              : `${mesLabel(sig.mes)} ya tiene ${fmt(sig.total)} comprometidos. Para no pasar de tu objetivo de ${fmt(objetivo)}, este ciclo podés poner hasta ${fmt(margen)} en 1 pago (o, si comprás en cuotas, la parte que caiga ahí).`)
          : `${mesLabel(sig.mes)} ya tiene ${fmt(sig.total)} de cuotas ya cargadas${sig.pctIngreso !== null ? `, el ${sig.pctIngreso}% de lo que entra por mes` : ''}. Todo lo que compres de acá al cierre se suma arriba de eso.`,
        monto: sig.total, mes: sig.mes,
      })
    }
  }

  // (b) El pico: el mes que hay que cuidar
  if (pico && pico.total > 0 && meses.length > 1) {
    const cuotasQueCaen = [3, 6, 9, 12].filter(n => {
      const destino = sumarMes(mesActual, n)
      return destino === pico.mes
    })
    agregar({
      id: 'pico', tipo: 'compras', icono: '⛰️', peso: 80,
      nivel: 'atencion', general: false,
      accion: 'Es el mes que hay que llegar con aire. Guardate ese número y evitá que caiga nada nuevo ahí.',
      titulo: `Tu mes más pesado es ${mesLabel(pico.mes)}`,
      detalle: `Ahí caen ${fmt(pico.total)}${pico.pctIngreso !== null ? ` — el ${pico.pctIngreso}% de tu ingreso` : ''}. `
        + (cuotasQueCaen.length
            ? `Ojo con comprar en ${cuotasQueCaen.join(' o ')} cuotas ahora: la última cae justo ahí.`
            : `Si comprás en cuotas, fijate que el plan no termine de cargar ese mes.`),
      monto: pico.total, mes: pico.mes,
    })
  }

  // (c) El respiro: el mes en que se libera plata
  const mejorLibera = meses.slice(0, -1).reduce((a, b) => (b.libera > (a?.libera ?? 0) ? b : a), null)
  if (mejorLibera && mejorLibera.libera > 0) {
    agregar({
      id: 'alivio', tipo: 'esperar', icono: '🔓', peso: 70,
      nivel: 'bien', general: true,
      accion: 'No gastes ese aire antes de que llegue: es la única baja que no te cuesta nada conseguir.',
      titulo: `Después de ${mesLabel(mejorLibera.mes)} pagás ${fmt(mejorLibera.libera)} menos por mes`,
      detalle: mejorLibera.terminan.length
        ? `Termina${mejorLibera.terminan.length > 1 ? 'n' : ''} ${mejorLibera.terminan.map(t => `${t.nombre} (${t.tarjeta})`).join(', ')}. `
          + `Si aguantás sin comprar en cuotas hasta ahí, esa baja es real; si comprás, la tapás con lo nuevo.`
        : `Es lo que baja la cuota fija sola, sin hacer nada. Cada compra nueva en cuotas se come esa baja.`,
      monto: mejorLibera.libera, mes: mejorLibera.mes,
    })
  }

  // (d) La refinanciación más cara
  if (todosLosPlanes.length) {
    const p = todosLosPlanes[0]
    agregar({
      id: 'atacar', tipo: 'atacar', icono: '🎯', peso: 100,
      nivel: (p.rindeMes || 0) >= 5 ? 'critico' : 'atencion', general: true,
      accion: `Preguntale al banco cuánto es la cancelación anticipada de ese plan. Si te pide algo parecido a ${fmt(p.ponesHoy)}, es el mejor uso que le podés dar a esa plata.`,
      titulo: `Cancelá ${p.nombre} y te ahorrás ${fmt(p.teAhorras)}`,
      detalle: `Es de ${p.tarjeta}. Ponés ${fmt(p.ponesHoy)} hoy y te sacás ${fmt(p.teAhorras)} de interés`
        + (p.rindeMes ? ` — rinde ${p.rindeMes}% por mes` : '')
        + `. Además te libera ${fmt(p.liberaPorMes)} de cuota mensual.`,
      monto: p.teAhorras, tarjetaId: p.tarjetaId,
    })
  }

  // (e) Cuánto de lo que pagás es refinanciación y no compras
  if (esteMes && esteMes.total > 0 && esteMes.refi > 0) {
    const p = pct(esteMes.refi, esteMes.total)
    agregar({
      id: 'peso-refi', tipo: 'diagnostico', icono: '🍊', peso: p >= 40 ? 95 : 60,
      nivel: p >= 40 ? 'critico' : 'atencion', general: true,
      accion: p >= 40
        ? 'Regla dura mientras esté así: no refinanciar el resumen que viene. Pagalo entero aunque duela, o el mes siguiente arrancás peor.'
        : 'Miralo mes a mes: si el porcentaje baja, vas saliendo; si sube, estás tapando un agujero con otro.',
      titulo: `${p}% de lo que pagás este mes es refinanciación`,
      detalle: `${fmt(esteMes.refi)} de ${fmt(esteMes.total)} no son compras: es deuda vieja pasada a cuotas. `
        + (p >= 40
            ? `Con esa proporción, cada resumen nuevo que refinancies te hunde más: el mes que viene vas a estar pagando esto MÁS lo nuevo.`
            : `Mientras baje mes a mes vas bien; si sube, es que estás refinanciando más de lo que terminás.`),
      monto: esteMes.refi,
    })
  }

  // (f) Intereses y cargos puros. Se miran las DOS puntas: lo que ya pagaste en
  // los últimos meses (el hábito) y lo que ya está cargado hacia adelante (la
  // herencia). Antes esto vivía partido entre los dos motores, cada uno con una
  // punta, y los dos números no se cruzaban nunca.
  const cargos12 = r2(proximos.reduce((s, m) => s + m.cargos, 0))
  const mesesAtras = [1, 2, 3].map(n => sumarMes(mesActual, -n))
  const pagadoEnCargos = r2(comprobantes
    .filter(c => c?.tipo === 'pago_tarjeta' && porT[c.cuenta_origen_id]
              && esCargo(c) && mesesAtras.includes(String(c.fecha || '').slice(0, 7)))
    .reduce((s, c) => s + num(c.monto), 0))
  const porMesAtras = r2(pagadoEnCargos / 3)
  if (cargos12 > 0 || pagadoEnCargos > 0) {
    const grave = ingresoMensual > 0 && porMesAtras > ingresoMensual * 0.03
    agregar({
      id: 'intereses', tipo: 'diagnostico', icono: '🩸', peso: grave ? 75 : 50,
      nivel: grave ? 'critico' : 'atencion', general: true,
      titulo: porMesAtras > 0
        ? `${fmt(porMesAtras)} por mes en intereses y cargos`
        : `${fmt(cargos12)} en intereses y cargos ya comprometidos`,
      detalle: (porMesAtras > 0
          ? `En los últimos 3 meses pagaste ${fmt(pagadoEnCargos)} de intereses, punitorios, IVA y sellos. `
          : '')
        + (cargos12 > 0
            ? `Y ya hay ${fmt(cargos12)} más cargados en los próximos ${proximos.length} meses. `
            : '')
        + 'Es plata que no compró nada.',
      accion: 'Es lo primero que hay que matar: pagar el resumen completo y en fecha, y no quedarse en el mínimo. '
        + (porMesAtras > 0 ? `Cada mes que lo evites son ${fmt(porMesAtras)} que quedan en tu bolsillo.` : ''),
      monto: Math.max(porMesAtras, r2(cargos12 / Math.max(proximos.length, 1))),
    })
  }

  // (j) Cuánto del mes ya está vendido antes de empezar. Vivía en
  // recomendaciones.js; se muda acá porque es una regla de tarjeta pura y así
  // usa exactamente los mismos números que el resto del plan.
  //
  // v2.391.0: PARTIDO EN DOS, y esto cambia el consejo.
  //
  // Sumar "todas las cuotas" y decir "no compres en cuotas" es un consejo malo
  // en la Argentina. Doce cuotas fijas SIN INTERÉS con inflación no son una
  // deuda que te aprieta: la última cuota vale, en plata de verdad, bastante
  // menos que la primera — es financiación gratis. Refinanciar al 165% de CFT
  // es lo contrario. Las dos cosas venían en el mismo número y con el mismo
  // reto, así que el plan empujaba a evitar lo que conviene hacer.
  if (esteMes && esteMes.total > 0 && ingresoMensual > 0) {
    const p = pct(esteMes.total, ingresoMensual)
    const pRefi = pct(esteMes.refi, ingresoMensual)
    const caro = esteMes.refi + esteMes.cargos
    const pCaro = pct(caro, ingresoMensual)
    agregar({
      id: 'cuotas_mes', tipo: 'diagnostico', icono: '💳',
      peso: pCaro >= 20 ? 98 : p >= 30 ? 80 : 35,
      nivel: pCaro >= 20 ? 'critico' : p >= 30 ? 'atencion' : 'bien', general: true,
      titulo: `El ${p}% de lo que entra ya está comprometido en cuotas`,
      detalle: `Este mes vencen ${fmt(esteMes.total)} sobre ${fmt(ingresoMensual)} de ingreso. `
        + (esteMes.refi > 0
            ? `De eso, ${fmt(esteMes.refi)} (${pRefi}% del ingreso) es REFINANCIACIÓN —deuda vieja pasada a cuotas, con interés— `
              + `y ${fmt(esteMes.financiacion)} son compras que hiciste en cuotas.`
            : `Son compras que hiciste en cuotas, no deuda refinanciada.`),
      accion: pCaro >= 20
        ? 'Ojo con el consejo fácil: el problema NO son las cuotas, son las refinanciaciones. '
          + 'Una compra en cuotas sin interés con esta inflación es financiación gratis y conviene tenerla. '
          + 'Lo que hay que cortar es la opción elegida: eso sí tiene interés y es lo que te está comiendo el mes.'
        : p >= 30
          ? 'Es mucho, pero fijate de qué está hecho antes de frenar todo: si son cuotas sin interés, el problema es el TAMAÑO, no el instrumento. Si hay refinanciación adentro, ahí sí hay que cortar.'
          : 'Margen sano. Las cuotas sin interés no son deuda cara: mientras no aparezca refinanciación, esto está bien.',
      monto: esteMes.total,
    })
  }

  // (k) v2.391.0: el consejo que faltaba — no adelantes lo que no te cuesta.
  if (esteMes && esteMes.financiacion > 0 && esteMes.refi === 0 && esteMes.cargos === 0) {
    agregar({
      id: 'sin-interes', tipo: 'diagnostico', icono: '👍',
      peso: 25, nivel: 'bien', general: false,
      titulo: 'Lo que tenés en cuotas no te está costando intereses',
      detalle: `Los ${fmt(esteMes.total)} de este mes son compras en cuotas, sin refinanciación ni cargos del banco.`,
      accion: 'No las adelantes. Con inflación, una cuota fija que pagás dentro de seis meses te sale más barata en plata de verdad que hoy. '
        + 'La plata rinde más en tu cuenta que cancelando algo que no genera interés.',
      monto: esteMes.total,
    })
  }

  // (g) El objetivo. Ojo con mirar solo el mes en curso: podés estar cómodo hoy
  // y tener tres meses seguidos por arriba del techo ya cargados.
  if (objetivo > 0 && esteMes) {
    const exceso = r2(esteMes.total - objetivo)
    const pasados = proximos.filter(m => m.total > objetivo)
    const peor = pasados.reduce((a, b) => (b.total > (a?.total ?? -1) ? b : a), null)
    agregar({
      id: 'objetivo', tipo: 'objetivo', icono: '🏁', peso: 85,
      nivel: exceso > 0 ? 'critico' : pasados.length ? 'atencion' : 'bien', general: false,
      accion: exceso > 0
        ? 'Las dos palancas son: no sumar cuotas nuevas y cancelar el plan que más rinde. Recortar el consumo del ciclo baja el mes que viene, no éste.'
        : 'Mantenerlo es no sumar cuotas nuevas. Ese es todo el secreto.',
      titulo: exceso > 0
        ? `Te falta bajar ${fmt(exceso)} por mes para llegar a tu objetivo`
        : pasados.length
          ? `Este mes estás dentro, pero ${pasados.length} de los próximos ${proximos.length} se ${pasados.length === 1 ? 'pasa' : 'pasan'}`
          : 'Estás dentro de tu objetivo, y los meses que vienen también',
      detalle: exceso > 0
        ? (llegaSolo
            ? `Hoy pagás ${fmt(esteMes.total)} y tu techo es ${fmt(objetivo)}. Sin comprar nada más en cuotas, llegás solo en ${mesLabel(llegaSolo.mes)}. Para llegar antes hay que cancelar planes.`
            : `Hoy pagás ${fmt(esteMes.total)} y tu techo es ${fmt(objetivo)}. Con lo que ya está cargado no bajás del techo en los próximos ${proximos.length} meses: hay que cancelar planes o dejar de refinanciar.`)
        : pasados.length
          ? `Pagás ${fmt(esteMes.total)} contra un techo de ${fmt(objetivo)}, pero el problema está adelante: ${peor ? `${mesLabel(peor.mes)} llega a ${fmt(peor.total)}` : ''}. Eso ya está cargado, no depende de lo que compres.`
          : `Pagás ${fmt(esteMes.total)} contra un techo de ${fmt(objetivo)} y ningún mes de los que vienen se pasa. Lo que compres en cuotas de acá en más te come ese margen.`,
      monto: Math.abs(exceso),
    })
  }

  // (h) La tarjeta que más pesa
  const pesoPorTarjeta = tarjetas.map(t => ({
    tarjeta: t,
    total: r2(proximos.reduce((s, m) => s + num(m.porTarjeta[t.id]), 0)),
  })).filter(x => x.total > 0).sort((a, b) => b.total - a.total)
  if (pesoPorTarjeta.length > 1) {
    const top = pesoPorTarjeta[0]
    const totalTodas = pesoPorTarjeta.reduce((s, x) => s + x.total, 0)
    agregar({
      id: 'tarjeta-pesada', tipo: 'diagnostico', icono: '💳', peso: 40,
      nivel: 'atencion', general: false,
      accion: 'Si tenés que comprar en cuotas, hacelo en la que menos pesa.',
      titulo: `${top.tarjeta.nombre} se lleva el ${pct(top.total, totalTodas)}% de todo`,
      detalle: `${fmt(top.total)} de ${fmt(totalTodas)} comprometidos en los próximos ${proximos.length} meses. `
        + `Si vas a comprar en cuotas, hacelo en la que menos pesa: repartir no baja el total, pero evita que un resumen se vuelva impagable.`,
      monto: top.total, tarjetaId: top.tarjeta.id,
    })
  }

  // (i) Falta cargar el ingreso
  if (!(ingresoMensual > 0)) {
    agregar({
      id: 'sin-ingreso', tipo: 'falta', icono: 'ℹ️', peso: 30,
      nivel: 'atencion', general: false,
      accion: 'Cargá los ingresos de los últimos meses en Cargar o en Movimientos.',
      titulo: 'No puedo decirte si esto es mucho o poco',
      detalle: 'Para eso necesito saber cuánto entra por mes, y todavía no hay ingresos cargados de los últimos meses. '
        + 'Cargalos y el plan pasa a hablarte en porcentaje de lo que ganás, que es lo que importa.',
    })
  }

  return {
    meses, proximos, esteMes, pico, libreEn, comprometidoTotal,
    ingresoMensual, pctIngresoEsteMes: esteMes?.pctIngreso ?? null,
    planes: todosLosPlanes, ahorroPosible, ponerParaAhorrar,
    objetivo, llegaSolo,
    recomendaciones: recs.sort((a, b) => b.peso - a.peso),
    // Las que también valen a nivel hogar, para 🧭 Qué hacer
    generales: recs.filter(r => r.general).sort((a, b) => b.peso - a.peso),
  }
}
