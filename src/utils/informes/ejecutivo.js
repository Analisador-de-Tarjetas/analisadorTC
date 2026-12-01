// src/utils/informes/ejecutivo.js
//
// v3.23.0: 🧠 EL RESUMEN EJECUTIVO — la lectura de dos minutos.
//
// QUÉ PASÓ → POR QUÉ → CÓMO ESTAMOS → QUÉ VIENE → QUÉ CONVIENE HACER.
//
// ⚠️ ACÁ NO SE CALCULA PLATA. Este archivo ELIGE y EXPLICA números que ya armó
// `armarInforme` con las funciones oficiales (gastoReal, plata, compromisos,
// agenda, topes, tarjetas). Lo único que agrega es:
//   · la serie de los últimos meses (cada mes con `seleccionar` +
//     `desglosarGasto`, las MISMAS del informe), y
//   · el porqué de un cambio con `descomponerCambio` (cantidad × ticket, la de
//     ¿Qué cambió? y Análisis de categoría).
// Las frases y las recomendaciones salen de reglas FIJAS, cada una con su `id`
// y la cifra que la respalda: un consejo sin su número es una opinión.
//
// Puro: sin Firebase, sin React. Lo dibuja `Informes/VistaEjecutiva`.
import { seleccionar } from './seleccion'
import { desglosarGasto } from '../gastoReal'
import { descomponerCambio } from '../analisisCompletoCategoria'
import { mesLabelKey, mesCortoKey } from '../fechasMes'
import { sumarMeses } from '../fechas'
import { pagosYCostosDelPeriodo } from './tarjetasInforme' // v3.29.0

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const r1 = (n) => Math.round(num(n) * 10) / 10
const lista = (v) => (Array.isArray(v) ? v : [])
const finDelMes = (mk) => {
  const [y, m] = mk.split('-').map(Number)
  return `${mk}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

// Una variación de categoría que no llega a esto no es noticia en el resumen
// (el detalle completo sigue en la sección Categorías).
const PISO_CAMBIO_PCT = 15
// v3.24.0: "importante" = se movió al menos un 2% del gasto total del período
// (un +100% sobre $3.000 no es lo que hay que leer primero).
const PISO_IMPORTE_PCT = 2
const MAX_RECOMENDACIONES = 5

/**
 * 📊 INGRESOS vs GASTOS, mes por mes, hasta el corte del informe.
 * Cada mes con los MISMOS filtros y la misma moneda del informe.
 * @returns [{ mes, label, corto, ingresos, gastos, resultado, incompleto }]
 */
export function serieIngresosGastos({ comprobantes = [], cuentas = [], filtros = null, corte = '', meses = 6, tarjetas = null } = {}) {
  if (!corte) return []
  const ultimo = corte.slice(0, 7)
  const out = []
  for (let i = Math.max(1, meses) - 1; i >= 0; i--) {
    const mk = sumarMeses(ultimo, -i)
    const fin = finDelMes(mk)
    const hasta = fin > corte ? corte : fin
    const sel = seleccionar(comprobantes, { alcance: { desde: `${mk}-01`, hasta }, filtros, cuentas })
    const f = desglosarGasto(sel.movimientos)
    // v3.29.0: el costo financiero de cada mes, con la MISMA función del informe
    const pyc = tarjetas ? pagosYCostosDelPeriodo({ movimientos: [...sel.movimientos, ...sel.traspasos], tarjetas, comprobantes }) : null
    const costo = pyc ? r2(Object.values(pyc.porTarjeta).reduce((a, t) => a + num(t.costoFinanciero), 0) + num(pyc.sinTarjeta)) : null
    out.push({
      costoFinanciero: costo,
      mes: mk, label: mesLabelKey(mk), corto: mesCortoKey(mk, { mayus: true }),
      ingresos: r2(f.ingresos), gastos: r2(f.gasto), resultado: r2(f.ingresos - f.gasto),
      // el mes del corte, si no terminó, no se compara de igual a igual
      incompleto: hasta < fin,
    })
  }
  // Los meses del principio sin nada cargado no son "cero": no hay datos.
  while (out.length > 1 && out[0].ingresos === 0 && out[0].gastos === 0) out.shift()
  return out
}

/** El porqué de un cambio, en palabras: ¿más compras o compras más caras? */
export function explicarCambio(d) {
  if (!d || !d.delta) return null
  const subio = d.delta > 0
  const pc = Math.abs(num(d.porCantidad)), pt = Math.abs(num(d.porTicket))
  if (pc < 0.01 && pt < 0.01) return null
  if (pt >= pc * 2) return subio ? 'cada compra salió más cara (ticket promedio)' : 'cada compra salió más barata (ticket promedio)'
  if (pc >= pt * 2) return subio ? 'hubo más compras' : 'hubo menos compras'
  return subio ? 'más compras y más caras' : 'menos compras y más baratas'
}

/** Las categorías que más se movieron, con su porqué. */
export function cambiosDelPeriodo({ categorias = [], previas = [], nombreCategoria = (v) => v, claseDe = null, n = 3, totalGasto = 0 } = {}) {
  const piso = num(totalGasto) * PISO_IMPORTE_PCT / 100
  const prev = Object.fromEntries(lista(previas).map(c => [c.categoria, c]))
  const filas = lista(categorias).map(c => {
    const p = prev[c.categoria]
    const cmp = c.comparacion || {}
    const desc = cmp.hayBase && p ? descomponerCambio({ total: c.total, cantidad: c.cantidad }, { total: p.total, cantidad: p.cantidad }) : null
    return {
      categoria: c.categoria, nombre: nombreCategoria(c.categoria),
      actual: r2(c.total), previo: r2(cmp.previo), delta: r2(cmp.delta), pct: cmp.pct ?? null,
      cantidad: c.cantidad || 0, cantidadPrevia: p?.cantidad || 0,
      ticket: c.cantidad ? r2(c.total / c.cantidad) : null, ticketPrevio: p?.cantidad ? r2(p.total / p.cantidad) : null,
      descomposicion: desc, porque: explicarCambio(desc),
      clase: claseDe ? claseDe(c.categoria) : null,
      nueva: !cmp.hayBase && c.total > 0,
      dejo: cmp.hayBase && !(c.total > 0),
      importante: Math.abs(num(cmp.delta)) >= piso,
    }
  })
  const relevantes = (f) => f.pct != null && Math.abs(f.pct) >= PISO_CAMBIO_PCT
  return {
    suben: filas.filter(f => f.delta > 0 && relevantes(f)).sort((a, b) => b.delta - a.delta).slice(0, n),
    bajan: filas.filter(f => f.delta < 0 && relevantes(f) && !f.dejo).sort((a, b) => a.delta - b.delta).slice(0, n),
    nuevas: filas.filter(f => f.nueva).sort((a, b) => b.actual - a.actual).slice(0, n),
    dejaron: filas.filter(f => f.dejo).sort((a, b) => b.previo - a.previo).slice(0, n),
    // Para la primera lectura: los aumentos y las reducciones que mueven plata de verdad
    importantes: {
      suben: filas.filter(f => f.delta > 0 && f.importante && (relevantes(f) || f.nueva)).sort((a, b) => b.delta - a.delta).slice(0, 2),
      bajan: filas.filter(f => f.delta < 0 && f.importante && (relevantes(f) || f.dejo)).sort((a, b) => a.delta - b.delta).slice(0, 2),
    },
  }
}

/** Nominal contra real: solo con el IPC del mes cargado. Nunca se inventa. */
export function ajustePorInflacion({ comparacion = null, mes = null, inflacionDe = null } = {}) {
  if (!comparacion?.hayBase || !mes) return { hay: false, motivo: 'Comparación nominal, sin ajuste por inflación.' }
  if (!inflacionDe) return { hay: false, motivo: 'Comparación nominal, sin ajuste por inflación (no hay índices cargados).' }
  const ipc = inflacionDe(mes, mes)
  if (!ipc || lista(ipc.faltan).length) {
    return { hay: false, motivo: `Comparación nominal, sin ajuste por inflación (falta el IPC de ${mesLabelKey(mes)}).` }
  }
  const nominal = num(comparacion.pct)
  const real = ((1 + nominal / 100) / (1 + num(ipc.pct) / 100) - 1) * 100
  return { hay: true, ipc: r1(ipc.pct), nominal: r1(nominal), real: r1(real) }
}

/**
 * Las recomendaciones: PROBLEMA → EVIDENCIA → RECOMENDACIÓN → IMPACTO → HORIZONTE.
 * Reglas fijas, en orden de prioridad. ⚠️ Nada de "gastá menos" a secas, y un
 * gasto ESENCIAL (comida, salud, casa) no se manda a recortar por pesar mucho:
 * se manda a controlar.
 * v3.24.0: lo CONCRETO (qué pagar, cuánto, cuándo) va en el plan de acción,
 * no acá: esto explica el problema y qué conviene hacer con él.
 */
export function recomendaciones({ resumen = {}, plata = {}, resultado = {}, topes = null, costos = null, recargas = 0,
  cambios = null, fmt = (v) => String(v), claseDeTope = null } = {}) {
  const out = []
  const p = resumen.platas || {}
  // 1. Hay más comprometido que plata
  if (p.podesUsar != null && num(p.podesUsar) < 0) {
    const c = plata.comprometido || {}
    const mayor = [['las tarjetas', c.tarjetas], ['los servicios', c.servicios], ['las cuotas de préstamos', c.cuotasDeuda]]
      .filter(([, v]) => num(v) > 0).sort((a, b) => num(b[1]) - num(a[1]))[0]
    out.push({ id: 'sinColchon', prioridad: 1, tono: 'rose',
      problema: 'Hay más comprometido este mes que plata en las cuentas',
      evidencia: `Comprometido ${fmt(p.comprometido)} contra ${fmt(p.tenes)} en las cuentas: faltan ${fmt(-num(p.podesUsar))}${mayor ? `. Lo más grande son ${mayor[0]} (${fmt(mayor[1])})` : ''}.`,
      accion: 'No sumar gastos nuevos hasta cubrirlo, y si no alcanza, priorizar lo que genera recargo o interés (servicios vencidos, el resumen de la tarjeta).',
      impacto: `Cubrir ${fmt(-num(p.podesUsar))}`, horizonte: 'Este mes' })
  }
  // 2. El Plan del mes proyecta faltante
  if (resultado.libre?.valor != null && num(resultado.libre.valor) < 0) {
    out.push({ id: 'deficitProyectado', prioridad: 2, tono: 'rose',
      problema: 'El mes proyecta terminar con faltante',
      evidencia: `Libre a fin de mes: ${fmt(resultado.libre.valor)} según el Plan del mes.`,
      accion: 'Revisar en 🗓️ Plan del mes qué gasto variable o extra se puede pasar al mes que viene.',
      impacto: `Cubrir ${fmt(-num(resultado.libre.valor))}`, horizonte: 'Antes de fin de mes' })
  }
  // 3. Costo de usar crédito, por clase (solo lo que se puede evitar)
  const k = costos || {}
  const mora = num(k.interes_mora), fin = num(k.interes_financiacion), com = num(k.comision)
  if (mora > 0) {
    out.push({ id: 'mora', prioridad: 3, tono: 'rose',
      problema: 'Se pagaron intereses por mora',
      evidencia: `${fmt(mora)} de punitorios en el período: son por pagar después del vencimiento.`,
      accion: 'Pagar antes del vencimiento, aunque sea el mínimo: los punitorios se cobran por cada día de atraso.',
      impacto: `Hasta ${fmt(mora)} menos por período`, horizonte: 'Próximo vencimiento' })
  }
  if (fin > 0) {
    out.push({ id: 'financiacion', prioridad: 4, tono: 'amber',
      problema: 'Se pagaron intereses de financiación',
      evidencia: `${fmt(fin)} de intereses en el período (pago parcial del resumen, FLEX o refinanciación).`,
      accion: 'Pagar el total del resumen cuando se pueda: lo que queda sin pagar genera intereses el mes siguiente.',
      impacto: `Hasta ${fmt(fin)} menos por período`, horizonte: 'Próximo resumen' })
  }
  if (num(recargas) > 0 || com > 0) {
    out.push({ id: 'comisiones', prioridad: 5, tono: 'amber',
      problema: num(recargas) > 0 ? 'Se usó la tarjeta para tener efectivo' : 'Se pagaron comisiones y seguros',
      evidencia: [num(recargas) > 0 ? `${fmt(recargas)} de recargas con tarjeta (vuelven en el próximo resumen)` : null,
                  com > 0 ? `${fmt(com)} de comisiones y seguros` : null].filter(Boolean).join('; ') + '.',
      accion: num(recargas) > 0
        ? 'Antes de recargar, mirar si lo comprometido del mes que viene lo puede absorber: cada recarga suma comisión ahora y deuda después.'
        : 'Revisar si la comisión o el seguro se pueden dar de baja o bonificar con el banco.',
      impacto: com > 0 ? `${fmt(com)} por período` : null, horizonte: 'Próximo resumen' })
  }
  // 4. Topes pasados (los dos que más se pasaron)
  const pasados = (topes?.grupos || []).flatMap(g => g.items.map(r => ({ ...r, familia: g.id })))
    .filter(r => r.banda === 'excedido' || r.banda === 'pasado')
    .sort((a, b) => num(b.exceso) - num(a.exceso)).slice(0, 2)
  pasados.forEach(r => {
    const esencial = claseDeTope ? claseDeTope(r) === 'esencial' : false
    out.push({ id: `tope_${r.familia}_${r.id}`, prioridad: 6, tono: 'amber',
      problema: `${r.icono || ''} ${r.nombre} se pasó del tope`.trim(),
      evidencia: `${fmt(r.gastado)} de ${fmt(r.tope)} (${Math.round(num(r.pct))}%): ${fmt(r.exceso)} de más.`,
      accion: esencial
        ? 'Es un gasto necesario: antes de recortarlo, revisar si el tope quedó corto para lo que cuesta hoy.'
        : `Frenar ${r.nombre} lo que queda del mes.`,
      impacto: `${fmt(r.exceso)} por encima del tope`, horizonte: 'Este mes', familia: r.familia, esencial })
  })
  // 5. Un gasto no esencial que subió fuerte
  const sube = (cambios?.suben || []).find(c => c.clase === 'no_esencial')
  if (sube) {
    out.push({ id: `sube_${sube.categoria}`, prioridad: 7, tono: 'amber',
      problema: `${sube.nombre} subió ${sube.pct != null ? `${sube.pct}%` : ''}`.trim(),
      evidencia: `Pasó de ${fmt(sube.previo)} a ${fmt(sube.actual)} (+${fmt(sube.delta)})${sube.porque ? `: ${sube.porque}` : ''}.`,
      accion: sube.porque?.startsWith('hubo más')
        ? 'La suba vino de comprar más veces, no del precio: es lo primero para mirar.'
        : 'La suba vino del precio de cada compra: conviene comparar dónde se compra.',
      impacto: `Volver al nivel anterior: ${fmt(sube.delta)}`, horizonte: 'Próximo mes' })
  }
  // 6. Resultado negativo sin un motivo más fuerte ya dicho
  if (num(resumen.resultado) < 0 && !out.some(x => x.id === 'sinColchon' || x.id === 'deficitProyectado')) {
    const peor = (cambios?.suben || [])[0]
    out.push({ id: 'deficit', prioridad: 8, tono: 'amber',
      problema: 'Resultado negativo del período',
      evidencia: `Se gastaron ${fmt(-num(resumen.resultado))} más de lo que entró.`,
      accion: peor ? `Empezar por lo que más subió: ${peor.nombre} (+${fmt(peor.delta)}).` : 'Revisar los gastos que no son de todos los meses.',
      impacto: null, horizonte: 'Próximo mes' })
  }
  return out.sort((a, b) => a.prioridad - b.prioridad).slice(0, MAX_RECOMENDACIONES)
}

/**
 * Lo que salió bien. v3.24.0: SIEMPRE con su contexto — un gasto que bajó
 * porque el mes anterior hubo una compra grande no es una mejora de hábitos, y
 * lo comprometido de un mes contra otro baja solo porque terminan cuotas (con
 * lo cargado HOY; las compras nuevas lo van a subir).
 */
export function oportunidades({ cambios = null, comparaciones = null, agenda = null, fmt = (v) => String(v) } = {}) {
  const out = []
  if (comparaciones?.hay && comparaciones.gastos?.relevante && num(comparaciones.gastos.delta) < 0) {
    const causa = [...(cambios?.dejaron || []).map(c => ({ ...c, d: -c.previo })), ...(cambios?.bajan || []).map(c => ({ ...c, d: c.delta }))]
      .sort((a, b) => a.d - b.d)[0]
    out.push({ id: 'gastoBaja', texto: `El gasto bajó ${fmt(-num(comparaciones.gastos.delta))} contra ${comparaciones.etiqueta}${causa
      ? `, sobre todo por ${causa.nombre} (${causa.dejo ? `${fmt(causa.previo)} el período anterior, nada ahora` : `−${fmt(-causa.delta)}`})` : ''}.`,
      contexto: causa?.dejo ? 'Si eso fue una compra puntual, la baja no es un cambio de hábito.' : null })
  }
  ;(cambios?.bajan || []).filter(c => c.importante).slice(0, 2).forEach(c => out.push({ id: `baja_${c.categoria}`,
    texto: `${c.nombre} bajó ${fmt(-c.delta)}${c.porque ? ` (${c.porque})` : ''}.`, contexto: null }))
  const m = agenda?.meses || []
  if (m.length >= 2 && num(m[m.length - 1].total) < num(m[0].total) * 0.85) {
    out.push({ id: 'compromisosBajan',
      texto: `Con lo cargado hoy, lo comprometido pasa de ${fmt(m[0].total)} en ${m[0].label} a ${fmt(m[m.length - 1].total)} en ${m[m.length - 1].label}.`,
      contexto: 'Es porque terminan cuotas ya cargadas: no cuenta las compras que se hagan desde hoy, que lo van a subir.' })
  }
  return out.slice(0, 3)
}

/**
 * 🗓️ EL PLAN DE ACCIÓN: lista corta de cosas concretas, con importe,
 * vencimiento y prioridad. No repite las recomendaciones: las vuelve tareas.
 * @returns [{ prioridad, accion, importe, cuando, tipo }]
 */
export function planDeAccion({ pendientes = null, agenda = null, topes = null, recs = [], fmt = (v) => String(v), fecha = (f) => f } = {}) {
  const out = []
  const pe = pendientes || {}
  // 1. Lo vencido y lo que vence este mes
  lista(pe.servicios).filter(x => x.vencido && x.monto > 0).forEach(x => out.push({ prioridad: 1, tipo: 'pagar',
    accion: `Pagar ${x.nombre} (vencido)`, importe: x.monto, cuando: x.vence ? fecha(x.vence) : 'ya' }))
  lista(pe.prestamos).filter(x => x.atrasada).forEach(x => out.push({ prioridad: 1, tipo: 'pagar',
    accion: `Pagar ${x.nombre} ${x.nota} (atrasada)`.trim(), importe: x.monto, cuando: 'ya' }))
  lista(pe.tarjetas).forEach(x => out.push({ prioridad: 2, tipo: 'pagar',
    accion: `Pagar el total del resumen de ${x.nombre}`, importe: x.monto, cuando: x.vence ? fecha(x.vence) : 'este mes' }))
  lista(pe.servicios).filter(x => !x.vencido && x.monto > 0).forEach(x => out.push({ prioridad: 3, tipo: 'pagar',
    accion: `Pagar ${x.nombre}`, importe: x.monto, cuando: x.vence ? fecha(x.vence) : 'este mes' }))
  lista(pe.prestamos).filter(x => !x.atrasada).forEach(x => out.push({ prioridad: 3, tipo: 'pagar',
    accion: `Pagar ${x.nombre} ${x.nota}`.trim(), importe: x.monto, cuando: 'este mes' }))
  const estimados = lista(pe.servicios).filter(x => x.estimado > 0)
  if (estimados.length) out.push({ prioridad: 4, tipo: 'cargar',
    accion: `Cargar las boletas que faltan: ${estimados.map(x => x.nombre).join(', ')}`, importe: estimados.reduce((a, x) => a + num(x.estimado), 0), cuando: 'cuando lleguen', estimado: true })
  // 2. Separar lo del mes que viene
  const prox = agenda?.meses?.[0]
  if (prox && num(prox.total) > 0) out.push({ prioridad: 5, tipo: 'separar',
    accion: `Separar lo comprometido de ${prox.label} (${[['tarjetas', prox.tarjetas], ['préstamos', prox.deudas], ['servicios estimados', prox.servicios]]
      .filter(([, v]) => num(v) > 0).map(([n, v]) => `${n} ${fmt(v)}`).join(', ')})`,
    importe: prox.total, cuando: 'al cobrar' })
  // 3. Frenar / controlar (de los topes)
  lista(recs).filter(r => r.id.startsWith('tope_') && !r.esencial).forEach(r => out.push({ prioridad: 6, tipo: 'frenar',
    accion: `No sumar más a ${r.problema.replace(/ se pasó del tope$/, '')}`, importe: null, cuando: 'hasta fin de mes' }))
  const cerca = (topes?.grupos || []).flatMap(g => g.items).filter(r => r.banda === 'cerca' && r.restante != null)
  cerca.slice(0, 2).forEach(r => out.push({ prioridad: 7, tipo: 'controlar',
    accion: `Controlar ${r.nombre}: quedan ${fmt(r.restante)} hasta el tope`, importe: null, cuando: 'hasta fin de mes' }))
  return out.sort((a, b) => a.prioridad - b.prioridad).slice(0, 8).map((x, i) => ({ ...x, orden: i + 1, importe: x.importe == null ? null : r2(x.importe) }))
}

/**
 * 🧠 LA LECTURA EJECUTIVA del informe ya armado.
 * @param o.bloques   los datos de cada sección (los de `armarInforme`)
 * @param o.serie     `serieIngresosGastos`
 * @param o.previas   `gastoPorCategoria` del período anterior (para cantidad × ticket)
 * @param o.pendientesDelMes  lo que falta pagar este mes, renglón por renglón
 * @param o.verificacion  `verificacionEjecutiva`
 */
export function lecturaEjecutiva({ bloques = {}, alcance = null, anterior = null, meta = {}, filtrado = false,
  serie = [], previas = [], nombreCategoria = (v) => v, claseDe = null, claseDeTope = null,
  inflacionDe = null, fmt = (v) => String(v), fecha = (f) => f, pendientesDelMes = null, verificacion = null,
  liquidez = null, unPagoVsCuotas = null, ingresoProyeccion = null } = {}) {
  const res = bloques.resumen || {}
  const p = res.platas || {}
  const cmp = bloques.comparaciones || {}
  const resultado = bloques.resultado || {}
  const agenda = bloques.agenda || null
  const gas = num(p.consumis), ing = num(p.generas), resu = r2(ing - gas)
  const cambios = cambiosDelPeriodo({ categorias: bloques.categorias, previas, nombreCategoria, claseDe, totalGasto: gas })
  const porBloque = lista(bloques.gastos?.porBloque)
  const filasBloque = Object.fromEntries(lista(bloques.bloquesMes?.filas).map(f => [f.id, f]))
  const destino = porBloque.slice(0, 6).map(b => {
    const f = filasBloque[b.id]
    const previos = f ? f.porMes.slice(0, -1).map(m => m.gastado).filter(v => v > 0) : []
    const promedio = previos.length ? r2(previos.reduce((s, v) => s + v, 0) / previos.length) : null
    const tope = lista(bloques.topes?.grupos).find(g => g.id === 'bloque')?.items.find(r => r.id === b.id) || null
    return { ...b, promedio, tope: tope ? { tope: tope.tope, pct: tope.pct, banda: tope.banda } : null }
  })
  const inflacion = ajustePorInflacion({ comparacion: cmp.gastos, mes: alcance?.mesKey || null, inflacionDe })
  const costos = meta.costosPorTipo || {}
  const costoFinanciero = r2(lista(bloques.tarjetas).reduce((s, t) => s + num(t.costoFinanciero), 0) + num(meta.costoFinancieroSinTarjeta))
  const comprometido = bloques.plata?.comprometido || {}
  const resEstado = res.resultadoEstado || null

  // ── El diagnóstico: 3 a 5 frases, cada una con su número ──
  const diag = []
  if (ing > 0) {
    const compara = cmp.hay && cmp.excedente?.hayBase
      ? ` (${num(cmp.excedente.delta) >= 0 ? `${fmt(cmp.excedente.delta)} más` : `${fmt(-num(cmp.excedente.delta))} menos`} que ${cmp.etiqueta})` : ''
    diag.push({ id: 'resultado', tono: resu >= 0 ? 'emerald' : 'rose',
      texto: `${resu >= 0 ? 'Resultado positivo' : 'Resultado negativo'} del período: ${fmt(Math.abs(resu))}${compara}. Entraron ${fmt(ing)} y se gastaron ${fmt(gas)}; no es plata ahorrada ni disponible.` })
  } else {
    diag.push({ id: 'sinIngresos', tono: 'amber', texto: `Se gastaron ${fmt(gas)} y no hay ingresos cargados en el período: el resultado no se puede leer.` })
  }
  const top = destino[0]
  const masSube = cambios.importantes.suben[0] || cambios.suben[0]
  if (top) {
    diag.push({ id: 'destino', tono: 'gray',
      texto: `El mayor destino fue ${top.icono ? `${top.icono} ` : ''}${top.nombre} (${top.pct}% del gasto)${masSube
        ? `; lo que más subió fue ${masSube.nombre} (+${fmt(masSube.delta)}${masSube.porque ? `, ${masSube.porque}` : ''})` : ''}.` })
  }
  const sem = res.semaforo
  if (sem) {
    const m = (sem.motivos || [])[0]
    diag.push({ id: 'situacion', tono: sem.tono, texto: `Situación del hogar: ${sem.label.toLowerCase()}. ${m ? m.texto : ''}`.trim() })
  }
  if (num(p.comprometido) > 0 || agenda?.meses?.[0]) {
    const prox = agenda?.meses?.[0]
    diag.push({ id: 'viene', tono: 'blue',
      texto: `Hoy quedan ${fmt(p.comprometido)} por pagar este mes${num(comprometido.estimado) > 0 ? ` (${fmt(comprometido.estimado)} estimados)` : ''}${prox && num(prox.total) > 0
        ? `; en ${prox.label} ya hay ${fmt(prox.total)} comprometidos` : ''}.` })
  }
  if (liquidez?.primeroEnRojo && diag.length < 5) {
    diag.push({ id: 'liquidez', tono: 'rose', texto: `La proyección (lo comprometido contra el ingreso promedio) se queda corta en ${mesLabelKey(liquidez.primeroEnRojo.mes)}: ${fmt(liquidez.primeroEnRojo.saldoFin)}.` })
  }
  if (resultado.libre?.valor != null) {
    const v = num(resultado.libre.valor)
    diag.push({ id: 'libre', tono: v >= 0 ? 'emerald' : 'rose',
      texto: v >= 0 ? `El Plan del mes proyecta terminar con ${fmt(v)} libres.` : `El Plan del mes proyecta un faltante de ${fmt(-v)} a fin de mes.` })
  }

  // ── v3.29.0: 🔮 la proyección de liquidez (la de 🔮 Proyección) ──
  const liq = liquidez ? {
    saldoHoy: r2(liquidez.saldoInicial),
    ingresoReferencia: r2(ingresoProyeccion?.promedio || 0), mesesIngreso: ingresoProyeccion?.meses || 0,
    filas: lista(liquidez.filas).map((f, i) => ({ mes: f.mes, label: mesLabelKey(f.mes), corto: mesCortoKey(f.mes, { mayus: true }),
      ingresos: f.ingresos, egresos: f.egresos, tarjetas: r2(f.porBloque?.tarjetas), servicios: r2(f.porBloque?.servicios), deudas: r2(f.porBloque?.deudas),
      saldoFin: f.saldoFin, enRojo: f.enRojo, actual: i === 0 })),
    primeroEnRojo: liquidez.primeroEnRojo ? { mes: liquidez.primeroEnRojo.mes, label: mesLabelKey(liquidez.primeroEnRojo.mes), saldo: liquidez.primeroEnRojo.saldoFin } : null,
    libera: lista(liquidez.libera).map(x => ({ ...x, label: mesLabelKey(x.mes) })),
  } : null
  // ── v3.29.0: 💵 lo que falta cobrar este mes (estimado con el mes anterior) ──
  const fuentes = bloques.ingresos?.fuentes
  const ingresosPendientes = meta.enCurso && fuentes ? lista(fuentes.fuentes)
    .filter(f => !f.terminada && f.anteriorEntero > f.actual)
    .map(f => ({ clave: f.clave, clase: f.clase, nombre: f.nombre, yaEntro: f.actual, mesAnterior: f.anteriorEntero, falta: r2(f.anteriorEntero - f.actual) }))
    .sort((a, b) => b.falta - a.falta) : []

  const recs = recomendaciones({ resumen: res, plata: bloques.plata, resultado, topes: bloques.topes,
    costos, recargas: meta.recargas, cambios, fmt, claseDeTope })
  if (liq?.primeroEnRojo && !recs.some(r => r.id === 'sinColchon')) {
    recs.unshift({ id: 'liquidez', prioridad: 2, tono: 'rose', problema: `La plata no alcanza en ${liq.primeroEnRojo.label}`,
      evidencia: `Con lo comprometido y un ingreso de ${fmt(liq.ingresoReferencia)} por mes (promedio), el saldo proyectado queda en ${fmt(liq.primeroEnRojo.saldo)}.`,
      accion: 'Antes de sumar cuotas nuevas, mirar en 🔮 Proyección qué mes aprieta y qué se puede correr.', impacto: `Cubrir ${fmt(-liq.primeroEnRojo.saldo)}`, horizonte: liq.primeroEnRojo.label })
    recs.splice(5)
  }
  const opor = oportunidades({ cambios, comparaciones: cmp, agenda, fmt })
  const plan = planDeAccion({ pendientes: pendientesDelMes, agenda, topes: bloques.topes, recs, fmt, fecha })

  return {
    periodo: {
      label: alcance?.label || '', detalle: alcance?.detalle || '',
      enCurso: !!meta.enCurso, corte: meta.corte || alcance?.hasta || '',
      comparaCon: cmp.hay ? cmp.etiqueta : null, parcial: !!cmp.parcial, detalleComparacion: cmp.detalle || '',
    },
    filtrado,
    estado: sem || null,
    resultadoEstado: resEstado,
    diagnostico: diag.slice(0, 5),
    kpis: {
      ingresos: { valor: ing, cmp: cmp.hay ? cmp.ingresos : null },
      gastos: { valor: gas, cmp: cmp.hay ? cmp.gastos : null },
      resultado: { valor: resu, cmp: cmp.hay ? cmp.excedente : null },
      tenes: p.tenes, debes: p.debes, comprometido: p.comprometido, comprometidoEstimado: p.comprometidoEstimado,
      podesUsar: p.podesUsar, libre: resultado.libre?.valor ?? null, libreMotivo: resultado.libreMotivo || null,
      fotoDelMes: meta.fotoDelMes || null,
    },
    // El detalle de 🟡 Comprometido: lo que descuenta "Podés usar"
    comprometidoDetalle: pendientesDelMes || { tarjetas: [], servicios: [], prestamos: [] },
    serie,
    destino,
    totalGasto: r2(gas),
    cambios,
    inflacion,
    deudas: {
      total: p.debes, costoFinanciero,
      costos: Object.entries(costos).filter(([, v]) => num(v) > 0).map(([id, monto]) => ({ id, monto: r2(monto) })),
      tarjetas: lista(bloques.tarjetas).filter(t => num(t.deuda) > 0 || num(t.costoFinanciero) > 0)
        .map(t => ({ id: t.id, nombre: t.nombre, deuda: t.deuda, costoFinanciero: t.costoFinanciero, utilizacion: t.utilizacion })),
      prestamos: lista(bloques.deudas).filter(d => num(d.pendiente) > 0).reduce((s, d) => r2(s + num(d.pendiente)), 0),
    },
    compromisos: {
      esteMes: {
        total: comprometido.total || 0, tarjetas: comprometido.tarjetas || 0,
        servicios: comprometido.serviciosConfirmados || 0, serviciosEstimados: comprometido.serviciosEstimados || 0,
        prestamos: comprometido.cuotasDeuda || 0,
      },
      proximos: lista(agenda?.meses).map(m => ({ mes: m.mes, label: m.label, total: m.total,
        tarjetas: m.tarjetas, servicios: m.servicios, deudas: m.deudas })),
    },
    recomendaciones: recs,
    oportunidades: opor,
    plan,
    verificacion,
    liquidez: liq,
    ingresosPendientes,
    graficos: {
      unPagoVsCuotas: unPagoVsCuotas && (unPagoVsCuotas.unPago + unPagoVsCuotas.cuotas) > 0 ? unPagoVsCuotas : null,
      costoPorMes: lista(serie).filter(m => m.costoFinanciero != null).map(m => ({ mes: m.mes, corto: m.corto, label: m.label, costo: m.costoFinanciero, incompleto: m.incompleto })),
    },
    calidad: lista(res.calidad),
  }
}
