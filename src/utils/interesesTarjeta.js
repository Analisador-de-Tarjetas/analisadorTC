// src/utils/interesesTarjeta.js
// v2.301.0: cuánto de lo que pagás por mes es CUOTA y cuánto es INTERÉS.
//
// Refinanciar (la "opción elegida" de Naranja, el Pago FLEX) es tomar plata
// prestada: pagás una parte del resumen y el resto vuelve en N cuotas que suman
// más que lo que debías. Esa diferencia es el costo del crédito, y es el número
// que nadie te dice de frente — el resumen te muestra la cuota, no el interés.
//
// Todo esto sale de lo que YA está cargado:
//   · el plan FLEX guarda `interes_total` y el total en cuotas → capital = total − interés
//   · los cargos del resumen (intereses, punitorios, IVA) vienen marcados como
//     cargo financiero al importar
//
// Lo único que hace falta para tener la película completa son los resúmenes
// viejos: cada uno que importes suma su parte y el histórico se llena solo.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/**
 * La tasa mensual implícita de un plan: capital hoy, N cuotas iguales de `cuota`.
 *
 * Es la incógnita `i` de   capital = cuota × (1 − (1+i)^−n) / i
 *
 * No se despeja a mano, así que se busca por bisección entre 0% y 100% mensual.
 * 80 pasos alcanzan y sobran para clavarla al decimal, y nunca cicla.
 */
export function tasaMensual(capital, cuota, n) {
  const C = num(capital), P = num(cuota), N = Math.round(num(n))
  if (C <= 0 || P <= 0 || N <= 0) return null
  if (P * N <= C) return 0                    // sin interés (o negativo: no se informa)

  const valorPresente = (i) => i === 0 ? P * N : P * (1 - Math.pow(1 + i, -N)) / i
  let lo = 0, hi = 1                          // 0% a 100% mensual
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2
    if (valorPresente(mid) > C) lo = mid      // la tasa es más alta
    else hi = mid
  }
  return (lo + hi) / 2
}

/** De una tasa mensual: la nominal anual y la efectiva anual. */
export const aTNA = (tem) => tem === null ? null : r2(tem * 12 * 100)
export const aTEA = (tem) => tem === null ? null : r2((Math.pow(1 + tem, 12) - 1) * 100)

/**
 * El costo de UN plan financiado.
 * @param comp el `pago_tarjeta` del plan (monto = total en cuotas)
 */
export function costoDePlan(comp) {
  const nPlan = Math.max(Math.round(num(comp?.cuotas)) || 1, 1)
  const cuota = r2(num(comp?.monto) / nPlan)
  const pagas = Math.min(Math.max(Math.round(num(comp?.cuotas_pagas)), 0), nPlan - 1)

  // v2.306.0: EL CAPITAL DECLARADO MANDA.
  //
  // En la opción elegida de Naranja el plan se numera 1..N, pero la "cuota 1"
  // es la ENTREGA que pagaste ese día desde tu cuenta — y es de otro importe,
  // mucho más grande. O sea que el plan de "9 cuotas" son 8 cuotas de verdad,
  // y esa entrega ya está registrada aparte como pago del resumen.
  //
  // Cuando declaraste el capital, se sabe cuáles son las cuotas reales y el
  // interés sale de ahí. Sin capital declarado se mantiene la cuenta vieja
  // (monto − interes_total), que es la que corresponde a un plan registrado
  // desde 💰 Pagar → Pago FLEX, donde la cuota 1 sí es una cuota del plan.
  const capitalDeclarado = num(comp?.capital_refinanciado)
  const declarado = capitalDeclarado > 0

  const n = declarado ? Math.max(nPlan - pagas, 1) : nPlan
  const total = declarado ? r2(cuota * n) : r2(num(comp?.monto))
  // `interes_total` lo escribe el registro del FLEX. Si no está, no se inventa:
  // una compra normal en cuotas puede ser sin interés y suponerlo sería mentir.
  const capital = declarado ? r2(capitalDeclarado) : r2(total - Math.max(num(comp?.interes_total), 0))
  const interes = Math.max(r2(total - capital), 0)

  const tem = interes > 0 ? tasaMensual(capital, cuota, n) : 0
  return {
    id: comp?.id,
    nombre: comp?.nombre_real || comp?.receptor || 'Plan',
    fecha: comp?.fecha || '',
    tarjetaId: comp?.cuenta_origen_id || null,
    total, capital, interes, cuotas: n, cuota,
    // Cuánto más pagás por sobre lo que debías
    pctSobreCapital: capital > 0 ? r2((interes / capital) * 100) : 0,
    // Y cuánto de CADA cuota es interés (prorrateado en partes iguales)
    interesPorCuota: r2(interes / n),
    capitalPorCuota: r2(capital / n),
    tem: tem === null ? null : r2(tem * 100),
    tna: aTNA(tem), tea: aTEA(tem),
    esRefinanciacion: comp?.refinanciacion === true,
    declarado,
  }
}

/**
 * v2.302.0: EL HISTORIAL DE REFINANCIACIONES, con cuánto llevás pagado.
 *
 * Un plan no es una foto: arrancó con N cuotas y hoy vas por la k. Para saber
 * "cuánto me está costando refinanciar así" hace falta ver los planes uno atrás
 * del otro y, de cada uno, qué parte ya pagaste y qué parte te queda.
 *
 * @param opciones.cuotasDe(comp, diaCierre) → las cuotas, con su mesVence
 * @param opciones.mesActual  para saber qué cuotas ya vencieron
 */
export function historialPlanes(gastos = [], opciones = {}) {
  const {
    cuotasDe = () => [], cierreDe = () => null, mesActual = '',
    // v2.306.0: quién cuenta como refinanciación. Por defecto solo las que
    // tienen el interés declarado; el panorama de la tarjeta pasa acá su
    // propio criterio (que además reconoce las "OPCION ELEGIDA" del resumen
    // todavía sin declarar) para poder mostrar las que faltan cargar.
    esRefi = (c) => num(c?.interes_total) > 0 || c?.refinanciacion === true,
  } = opciones

  const planes = (gastos || [])
    .filter(esRefi)
    .map(c => {
      const p = costoDePlan(c)
      const qs = cuotasDe(c, cierreDe(c))
      const vencidas = qs.filter(q => q.mesVence < mesActual).length
      // `cuotas_pagas` lo escribe el FLEX: la 1ª va adentro del pago inicial.
      // Con el capital declarado esa cuota ya quedó FUERA del plan (es la
      // entrega, que pagaste aparte), así que solo cuentan las que vencieron.
      const yaPagas = p.declarado
        ? vencidas
        : Math.max(vencidas, Math.round(num(c?.cuotas_pagas)))
      const pagadas = Math.min(yaPagas, p.cuotas)
      const restantes = Math.max(p.cuotas - pagadas, 0)
      return {
        ...p,
        pagadas, restantes,
        pagado: r2(pagadas * p.cuota),
        falta:  r2(restantes * p.cuota),
        interesPagado: r2(pagadas * p.interesPorCuota),
        interesQueFalta: r2(restantes * p.interesPorCuota),
        terminado: restantes === 0,
        avance: p.cuotas > 0 ? Math.round((pagadas / p.cuotas) * 100) : 0,
        // El mes en que se termina de pagar
        ultimoMes: qs.length ? qs[qs.length - 1].mesVence : null,
      }
    })
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))

  const activos = planes.filter(p => !p.terminado)
  return {
    planes, activos,
    cantidad: planes.length,
    // Lo que ya te costó y lo que te falta que te cueste
    interesPagado:   r2(planes.reduce((s, p) => s + p.interesPagado, 0)),
    interesQueFalta: r2(planes.reduce((s, p) => s + p.interesQueFalta, 0)),
    capitalTotal:    r2(planes.reduce((s, p) => s + p.capital, 0)),
    interesTotal:    r2(planes.reduce((s, p) => s + p.interes, 0)),
    // La cuota mensual que hoy sale solo por refinanciar
    cuotaMensualActiva: r2(activos.reduce((s, p) => s + p.cuota, 0)),
    interesMensualActivo: r2(activos.reduce((s, p) => s + p.interesPorCuota, 0)),
    primero: planes.length ? planes[planes.length - 1] : null,
    ultimo: planes[0] || null,
  }
}

/**
 * v2.306.0: EL PANORAMA DE UNA TARJETA — el informe que se actualiza solo.
 *
 * Dos preguntas que solo se contestan mirando los meses en fila:
 *
 *  1. ¿Cuánto de cada resumen es refinanciación y cuánto son compras?
 *     Es LA curva: si sube mes a mes, cada vez pagás más por lo que compraste
 *     el año pasado y menos por lo que estás usando hoy.
 *
 *  2. ¿Cuándo se te libera la plata?
 *     Cada plan que termina baja la cuota fija del mes siguiente. Saber en qué
 *     mes y cuánto es la diferencia entre "estoy tapado" y "en noviembre me
 *     sobran $200.000".
 *
 * @param gastos       los `pago_tarjeta` de la tarjeta
 * @param opciones.esRefi(c)      ¿es refinanciación?
 * @param opciones.cuotasDe(c,d)  las cuotas del gasto
 * @param opciones.mesActual      'YYYY-MM'
 * @param opciones.meses          cuántos meses de historia mirar (default 12)
 */
export function panoramaRefis(gastos = [], opciones = {}) {
  const {
    cuotasDe = () => [], cierreDe = () => null, esRefi = () => false,
    mesActual = '', meses = 12,
  } = opciones

  // Todas las cuotas de la tarjeta, con su mes y si son de un plan refinanciado
  const porMes = {}
  const tocar = (m) => porMes[m] || (porMes[m] = { mes: m, total: 0, refi: 0, propio: 0, planes: 0 })
  ;(gastos || []).forEach(c => {
    const refi = esRefi(c)
    cuotasDe(c, cierreDe(c)).forEach(q => {
      if (!q?.mesVence) return
      const a = tocar(q.mesVence)
      const m = num(q.montoCuota)
      a.total = r2(a.total + m)
      if (refi) { a.refi = r2(a.refi + m); a.planes += 1 }
      else a.propio = r2(a.propio + m)
    })
  })

  const todos = Object.values(porMes).sort((a, b) => a.mes.localeCompare(b.mes))
  const pasados = todos
    .filter(m => !mesActual || m.mes <= mesActual)
    .slice(-meses)
    .map(m => ({ ...m, pct: m.total > 0 ? Math.round((m.refi / m.total) * 100) : 0 }))

  // ── Lo que viene: cuánto se paga de refis cada mes y qué se libera ──
  const futuros = todos
    .filter(m => mesActual && m.mes > mesActual && m.refi > 0)
    .map(m => ({ ...m, pct: m.total > 0 ? Math.round((m.refi / m.total) * 100) : 0 }))

  // Qué plan termina en cada mes (su última cuota)
  const finPorMes = {}
  ;(gastos || []).forEach(c => {
    if (!esRefi(c)) return
    const qs = cuotasDe(c, cierreDe(c))
    const ult = qs[qs.length - 1]
    if (!ult?.mesVence || (mesActual && ult.mesVence <= mesActual)) return
    ;(finPorMes[ult.mesVence] = finPorMes[ult.mesVence] || []).push({
      nombre: c?.nombre_real || c?.receptor || 'Plan',
      cuota: r2(num(ult.montoCuota)),
    })
  })

  const liberacion = futuros.map((m, i) => {
    const sig = futuros[i + 1]
    return {
      ...m,
      // Lo que baja la cuota fija a partir del mes siguiente
      libera: sig ? Math.max(r2(m.refi - sig.refi), 0) : r2(m.refi),
      terminan: finPorMes[m.mes] || [],
    }
  })

  const ahora = pasados[pasados.length - 1] || null
  return {
    pasados, futuros: liberacion,
    mesActualDetalle: ahora,
    // El mes en que te quedás sin cuotas de refinanciación
    libreEn: futuros.length ? futuros[futuros.length - 1].mes : null,
    // Cuánto se paga por mes de acá en adelante, hoy
    cuotaProxima: futuros[0]?.refi || 0,
    // El pico histórico de dependencia
    peor: pasados.reduce((a, b) => (b.pct > (a?.pct ?? -1) ? b : a), null),
    totalRefiPasado: r2(pasados.reduce((s, m) => s + m.refi, 0)),
    totalPasado: r2(pasados.reduce((s, m) => s + m.total, 0)),
  }
}

/**
 * Simulador: "si refinancio X en N cuotas de Y, ¿cuánto me sale?"
 * Es la misma cuenta al revés, para poder decidir ANTES de firmar.
 */
export function simular(capital, cuota, n) {
  const C = num(capital), P = num(cuota), N = Math.round(num(n))
  if (C <= 0 || P <= 0 || N <= 0) return null
  const total = r2(P * N)
  const interes = r2(total - C)
  const tem = tasaMensual(C, P, N)
  return {
    capital: r2(C), cuota: r2(P), cuotas: N, total, interes,
    pctSobreCapital: r2((interes / C) * 100),
    tem: tem === null ? null : r2(tem * 100),
    tna: aTNA(tem), tea: aTEA(tem),
  }
}

/**
 * v2.364.0: EL PLAN DE ATAQUE — con cuál terminar primero.
 *
 * Ver la lista de refinanciaciones no alcanza para decidir. La pregunta real es
 * "si tengo plata para matar UNO, ¿cuál conviene?", y la respuesta no es ni el
 * más grande ni el más viejo: es el que te devuelve más interés por cada peso
 * que ponés hoy.
 *
 * Cancelar un plan antes de tiempo es pagar el CAPITAL que falta y ahorrarte el
 * INTERÉS que falta. Entonces, por cada plan:
 *
 *     ponés hoy   = capital de las cuotas que faltan
 *     te ahorrás  = interés de esas mismas cuotas
 *     retorno     = te ahorrás / ponés hoy
 *
 * Pero el retorno solo NO alcanza para ordenar: 30% en 3 meses es mucho mejor
 * negocio que 40% en 12. Lo que compara planes distintos de verdad es la tasa
 * MENSUAL de la operación: ponés `ponesHoy` hoy y a cambio dejás de pagar
 * `cuota` durante `restantes` meses. Esa es exactamente la misma cuenta que
 * `tasaMensual`, y da un número que se puede poner al lado de un plazo fijo.
 *
 * Ojo: el banco no está obligado a cancelarte un plan perdonándote el interés
 * completo. Esto es lo que TE CONVIENE pedir; cuánto te lo deja, lo dice él.
 */
export function planDeAtaque(gastos = [], opciones = {}) {
  const { cuotasDe = () => [], cierreDe = () => null, mesActual = '', esRefi } = opciones
  const h = historialPlanes(gastos, { cuotasDe, cierreDe, mesActual, ...(esRefi ? { esRefi } : {}) })
  const porId = Object.fromEntries((gastos || []).map(c => [c.id, c]))

  const activos = h.activos.map(p => {
    const comp = porId[p.id]
    const qs = comp ? cuotasDe(comp, cierreDe(comp)) : []
    // Las que faltan son las ÚLTIMAS `restantes` del plan: así coincide con la
    // cuenta de pagadas/restantes venga de las cuotas vencidas o de cuotas_pagas.
    const pendientes = qs.slice(Math.max(qs.length - p.restantes, 0))
      .map(q => ({ mes: q.mesVence, monto: r2(num(q.montoCuota)), k: q.k, n: q.n }))
    const ponesHoy  = r2(Math.max(p.falta - p.interesQueFalta, 0))
    const teAhorras = r2(p.interesQueFalta)
    // La tasa de la operación "cancelar": ponés `ponesHoy` y te sacás de encima
    // `restantes` cuotas de `cuota`. Es comparable entre planes y contra
    // cualquier inversión, que es lo que el retorno pelado no permite.
    const temCanc = ponesHoy > 0 && p.restantes > 0
      ? tasaMensual(ponesHoy, p.cuota, p.restantes) : null
    return {
      ...p,
      pendientes,
      proximoMes: pendientes[0]?.mes || p.ultimoMes || null,
      ponesHoy, teAhorras,
      // Cuánto rinde en total la plata que pongas hoy en matar este plan
      retorno: ponesHoy > 0 ? r2((teAhorras / ponesHoy) * 100) : 0,
      // Y cuánto rinde por mes — el número que ordena el ataque
      rindeMes:   temCanc === null ? null : r2(temCanc * 100),
      rindeAnual: aTEA(temCanc),
      // Cuánta cuota mensual te libera cuando muere
      liberaPorMes: r2(p.cuota),
    }
  })

  // Los dos órdenes que tienen sentido, y son distintos:
  //  · caro  → el que más rinde por mes (ahorrás más plata por peso y por tiempo)
  //  · corto → el más barato de matar (te libera la cuota antes, con menos plata)
  const porCaro  = activos.slice().sort((a, b) => ((b.rindeMes || 0) - (a.rindeMes || 0)) || (b.teAhorras - a.teAhorras))
  const porCorto = activos.slice().sort((a, b) => (a.ponesHoy - b.ponesHoy) || (a.restantes - b.restantes))

  // ── El calendario: qué se paga cada mes y qué plan muere ahí ──
  const porMes = {}
  activos.forEach(p => {
    p.pendientes.forEach((q, i) => {
      const m = porMes[q.mes] || (porMes[q.mes] = { mes: q.mes, total: 0, items: [], terminan: [] })
      m.total = r2(m.total + q.monto)
      m.items.push({ id: p.id, nombre: p.nombre, monto: q.monto, cuota: `${q.k}/${q.n}` })
      if (i === p.pendientes.length - 1) m.terminan.push({ nombre: p.nombre, cuota: q.monto })
    })
  })
  const calendario = Object.values(porMes).sort((a, b) => a.mes.localeCompare(b.mes))
  // Lo que baja la cuota fija a partir del mes siguiente a cada uno
  calendario.forEach((m, i) => {
    const sig = calendario[i + 1]
    m.libera = sig ? Math.max(r2(m.total - sig.total), 0) : r2(m.total)
  })

  return {
    activos, porCaro, porCorto, calendario,
    cantidad: activos.length,
    // Matar TODO hoy: cuánto ponés y cuánto interés te sacás de encima
    ponesHoyTodo:  r2(activos.reduce((s, p) => s + p.ponesHoy, 0)),
    ahorroTotal:   r2(activos.reduce((s, p) => s + p.teAhorras, 0)),
    faltaTotal:    r2(activos.reduce((s, p) => s + p.falta, 0)),
    cuotaMensual:  r2(activos.reduce((s, p) => s + p.cuota, 0)),
    interesMensual: r2(activos.reduce((s, p) => s + p.interesPorCuota, 0)),
    // El mes de la última cuota de todas
    libreEn: calendario.length ? calendario[calendario.length - 1].mes : null,
    recomendado: porCaro[0] || null,
    masBarato:   porCorto[0] || null,
  }
}

/**
 * v2.613.0: EL INFORME DE REFINANCIACIONES, COMO UN DATO.
 *
 * "Dentro de la Naranja está la sección refinanciaciones FLEX; quiero un
 * informe más detallado con deuda por saldar, plan de acción y todo. No se
 * entiende bien hoy cómo está conformado ese campo."
 *
 * Los tres números existían, repartidos en tres pestañas que contestaban tres
 * preguntas sueltas: el panorama decía cuánto de tu cuota fija es refinanciar,
 * el plan de ataque con cuál convenía empezar, y los planes servían para
 * declarar el interés. Ninguna contestaba la que uno trae: **¿cuánto debo de
 * esto, cuánto me va a costar, y qué hago?**
 *
 * ⚠️ ACÁ NO SE CALCULA NADA NUEVO. Compone `historialPlanes`, `panoramaRefis` y
 * `planDeAtaque` — las mismas que ya alimentan las otras pestañas. Es la misma
 * regla que los informes de finanzas: "el informe se arma UNA vez, como DATOS";
 * si esto recalculara, el informe y las pestañas dirían números distintos sobre
 * la misma deuda.
 *
 * ⚠️ Y SEPARA TRES PLATAS QUE NO SON LA MISMA:
 *
 *   capital que falta  → lo que de verdad debés. Son compras que YA contaste
 *                        como gasto cuando las hiciste: pagarlas no es un gasto
 *                        nuevo, es sacarte una deuda.
 *   interés que falta  → lo que te va a costar de acá en adelante. Esto sí es
 *                        plata que se va y no compró nada. Es lo único que
 *                        todavía se puede evitar cancelando.
 *   interés ya pagado  → lo que ya te costó. No se recupera; sirve para saber
 *                        el tamaño real de lo que viene pasando.
 *
 * Sumarlas daría "la deuda", un número más grande y menos útil: no se puede
 * decidir nada con él.
 */
export function informeDeRefis(gastos = [], opciones = {}) {
  const h   = historialPlanes(gastos, opciones)
  const pan = panoramaRefis(gastos, opciones)
  const ataque = planDeAtaque(gastos, opciones)

  const capitalQueFalta = r2(Math.max(ataque.faltaTotal - ataque.ahorroTotal, 0))
  const porSaldar = r2(ataque.faltaTotal)

  // Cuánto de cada peso que todavía vas a pagar es interés. Es el número que
  // dice si conviene pelearla: 8% es ruido, 45% es otra conversación.
  const pctInteres = porSaldar > 0 ? Math.round((ataque.ahorroTotal / porSaldar) * 1000) / 10 : null

  // ⚠️ "Cuántos meses de cuota" es la unidad en la que uno piensa, no los pesos.
  const mesesDeCuota = ataque.cuotaMensual > 0
    ? Math.round((porSaldar / ataque.cuotaMensual) * 10) / 10 : null

  // ── El plan de acción, en pasos, del más barato al más caro de ejecutar ──
  //
  // ⚠️ El orden NO es "el más grande primero". Es el que devuelve más interés
  // por peso puesto hoy (`rindeMes`), que es lo que compara planes de plazos
  // distintos — 30% en 3 meses es mejor negocio que 40% en 12.
  const pasos = []
  if (ataque.cantidad === 0) {
    pasos.push({
      id: 'sin-planes', emoji: '✅', titulo: 'No tenés refinanciaciones activas',
      detalle: 'Nada que atacar: lo que pagás de tarjeta son compras tuyas, no intereses de un plan.',
    })
  } else {
    const mejor = ataque.porCaro[0]
    if (mejor) {
      pasos.push({
        id: 'mejor', emoji: '🎯', titulo: `Si podés matar uno, que sea ${mejor.nombre}`,
        detalle: `Ponés ${mejor.ponesHoy} hoy y te sacás ${mejor.teAhorras} de interés`
               + (mejor.rindeMes ? ` — rinde ${r2(mejor.rindeMes * 100)}% mensual, que es con lo que se compara contra cualquier otra cosa que puedas hacer con esa plata.` : '.'),
        monto: mejor.ponesHoy, ahorro: mejor.teAhorras, planId: mejor.id,
      })
    }
    const corto = ataque.porCorto[0]
    if (corto && mejor && corto.id !== mejor.id) {
      pasos.push({
        id: 'corto', emoji: '🪶', titulo: `El más barato de sacar es ${corto.nombre}`,
        detalle: `Con ${corto.ponesHoy} lo cerrás y liberás ${corto.cuota} por mes de cuota fija.`,
        monto: corto.ponesHoy, ahorro: corto.teAhorras, planId: corto.id,
      })
    }
    pasos.push({
      id: 'no-sumar', emoji: '🛑', titulo: 'No refinanciar el próximo resumen',
      detalle: 'Cada FLEX nuevo se apila sobre estos: la cuota fija sube y el mes que viene arranca'
             + ' con menos aire. Es lo único de esta lista que no cuesta plata.',
    })
    if (pan.libreEn) {
      pasos.push({
        id: 'libre', emoji: '🏁', titulo: `Sin hacer nada, quedás libre en ${mesLabelDeMes(pan.libreEn)}`,
        detalle: `Hasta entonces pagás ${ataque.cuotaMensual} por mes, de los cuales ${ataque.interesMensual} son interés.`,
      })
    }
  }

  return {
    hay: h.cantidad > 0,
    // ── Qué debés ──
    deuda: {
      porSaldar,                      // todo lo que falta pagar de los planes
      capital: capitalQueFalta,       // de eso, lo que es deuda de verdad
      interes: r2(ataque.ahorroTotal),// de eso, lo que es costo
      pctInteres,
      mesesDeCuota,
      planes: ataque.cantidad,
    },
    // ── Qué te está costando ──
    costo: {
      yaPagado: r2(h.interesPagado),
      porMes: r2(ataque.interesMensual),
      cuotaPorMes: r2(ataque.cuotaMensual),
      // Cuánto de tu cuota fija de tarjeta es refinanciar, hoy
      pctDeLaCuota: pan.mesActualDetalle?.pct ?? null,
      peor: pan.peor || null,
    },
    // ── Cuándo se termina ──
    horizonte: {
      libreEn: pan.libreEn,
      proximaLiberacion: pan.futuros.find(m => m.libera > 0) || null,
      calendario: ataque.calendario,
    },
    pasos,
    planes: ataque.activos,
    // Para poder mostrar la foto sin volver a calcularla
    panorama: pan, historial: h, ataque,
  }
}

/** 'YYYY-MM' → "septiembre de 2026". Local para no importar de otra capa. */
function mesLabelDeMes(m) {
  const [a, ms] = String(m || '').split('-')
  const nombres = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
                   'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  return nombres[Number(ms)] ? `${nombres[Number(ms)]} de ${a}` : String(m || '')
}
