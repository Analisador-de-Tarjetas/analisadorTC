// src/utils/centinela.js
// v2.803.0: 🛡️ EL CENTINELA FINANCIERO — fase 4 de la ingesta.
//
// Mira el hogar entero y dice SOLO lo que pide una decisión: un tope que se
// pasa, una tarjeta que vence sin pagar, una refinanciación, un servicio que
// aumentó. No avisa por cada movimiento: "no molestar" es la regla de diseño.
//
// ⚠️ ACÁ NO SE CALCULA PLATA. Cada número entra hecho por la función que ya lo
// usa una pantalla:
//   · topes      → `panoramaTopes` (la de 🎯 Topes, sobre `gastadoDelMes`)
//   · sobrante   → `cajaDelMes` (la de 🗓️ Plan del mes, vía `useCajaDelMes`)
//   · cambios    → `queCambio` (la de 📈 Mes a mes, al mismo día)
//   · tarjetas   → `compromisoDelMes` + `fechasResumen` + `pagoMinimoDe`
//   · recargas   → `esCargoDeRecarga` + `comisionDeRecarga`
//   · servicios  → `variacionDelServicio`; recurrentes → `servicioSugerido`
//   · duplicados → `buscarDuplicado`; raros → `gastoFueraDeLoHabitual`
// Lo propio es decidir QUÉ vale la pena decir, con qué nivel y en qué grupo.
//
// ⚠️ NO REPETIR: cada alerta tiene `id` (qué es) y `firma` (cómo está). Si la
// diste por vista, vuelve recién cuando cambia la firma — la tarjeta pasa de
// "vence en 6 días" a "vence en 2", el tope pasa de 🟡 a 🟠. Lo vigila
// `filtrarVistas`, y lo visto vive en el dispositivo (es una comodidad).
//
// v2.804.0: PRIORIDAD y ¿POR QUÉ?
//   · `peso` ordena adentro de cada nivel: la plata en juego, y en las
//     tarjetas además lo cerca que está el vencimiento.
//   · `porque` explica el número con los MOVIMIENTOS que lo forman, y los
//     renglones suman exacto el total (lo que no se atribuye a un movimiento
//     va en un renglón con nombre: "créditos del resumen", "otras"). Si no se
//     puede explicar, no hay `porque`: nunca se inventa una causa.
import { NIVELES, gastoFueraDeLoHabitual } from './ingesta/impactoPrevio'
import { servicioSugerido } from './ingesta/situaciones'
import { compromisoDelMes } from './compromisoTarjetas'
import { fechasResumen, pagoMinimoDe, esRefiPlan, dateAIso, cuotasDelGasto } from './tarjetas'
import { esRefinanciacion, montoGastoReal } from './gastoReal'
import { esCargoDeRecarga, comisionDeRecarga } from './recargas'
import { variacionDelServicio } from './servicios/panorama'
import { buscarDuplicado } from './comprobante/duplicados'
import { claveComercio, pideRecurrencia } from './recurrencia'
import { diasEntre, sumarDias, sumarMeses } from './fechas'
import { nombreParaMostrar } from './nombreMovimiento' // v2.832.0

export { NIVELES }

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const fmtPorDefecto = (v) => `$${Math.round(num(v)).toLocaleString('es-AR')}`
const nombreDe = (c) => nombreParaMostrar(c) // v2.832.0: la regla común

/** Los grupos, en el orden en que se muestran. Agrupar es lo que evita la lluvia de avisos. */
export const GRUPOS = [
  { id: 'tarjetas',    icono: '💳', label: 'Tarjetas' },
  { id: 'caja',        icono: '💰', label: 'Libre a fin de mes' }, // v2.896.0: era "Sobrante" (otro número)
  { id: 'deuda',       icono: '🔴', label: 'Deuda nueva' },
  { id: 'topes',       icono: '🎯', label: 'Topes' },
  { id: 'servicios',   icono: '🧾', label: 'Servicios y recurrentes' },
  { id: 'movimientos', icono: '🔍', label: 'Movimientos para revisar' },
  { id: 'cambios',     icono: '📈', label: 'Cambios del mes' },
]

// La banda del tope (topes.js) → el nivel. 'ok' no se dice.
const NIVEL_DE_BANDA = { cerca: 'atencion', excedido: 'importante', pasado: 'urgente' }

/** Umbrales, juntos y con nombre: un número suelto adentro de un `if` no se discute. */
export const UMBRALES_CENTINELA = {
  venceUrgente: 3,          // días: vence en 0–3 → 🔴
  venceImportante: 7,       // días: vence en 4–7 → 🟠 (más lejos no se dice)
  cuotasSube: 0.15,         // el resumen que viene es 15% más que el de este mes…
  cuotasSubeMinimo: 20000,  // …y al menos $20.000 más
  cuotasSubeFuerte: 0.3,    // 30% o más → 🟠
  servicioSube: 20,         // % del último pago contra el anterior
  servicioSubeFuerte: 50,
  servicioReciente: 40,     // días: un aumento de hace tres meses ya no es noticia
  categoriaSube: 0.3,       // 30% sobre el promedio de los meses previos…
  categoriaSubeMinimo: 20000,
  menosGasto: 10000,        // el aviso bueno: al menos $10.000 menos…
  menosGastoPct: 0.05,      // …y 5% del mes anterior
  diasDuplicados: 30,
  diasRaros: 7,
  diasRecurrentes: 30,
}
const U = UMBRALES_CENTINELA

// v2.899.0: `datos` son los números sueltos de la alerta (la fecha de
// vencimiento, lo que falta…) para quien la muestre de otra forma (☀️ Hoy).
function alerta({ id, grupo, nivel, titulo, texto, firma = '', filas = null, accion = null, peso = 0, porque = null, datos = null }) {
  return { id, grupo, nivel, icono: NIVELES[nivel].icono, titulo, texto, firma: String(firma), filas, accion,
           peso: r2(peso), porque, ...(datos ? { datos } : {}) }
}

/**
 * Un "¿por qué?" que suma exacto: los N renglones más grandes y el resto en
 * uno con nombre. `total` es el número que se está explicando.
 * @param items [{ label, monto }]
 */
export function porqueDe(items = [], total, { maximo = 5, resto = 'Otros movimientos', etiquetaTotal = 'Total' } = {}) {
  const lista = items.filter(i => Math.abs(num(i.monto)) >= 0.01)
    .sort((a, b) => Math.abs(b.monto) - Math.abs(a.monto))
  const primeros = lista.slice(0, maximo).map(i => ({ label: i.label, monto: r2(i.monto), fecha: i.fecha || null }))
  const sobra = r2(num(total) - primeros.reduce((s, i) => s + i.monto, 0))
  if (Math.abs(sobra) >= 1) primeros.push({ label: resto, monto: sobra })
  return primeros.length ? { filas: primeros, total: { label: etiquetaTotal, monto: r2(total) } } : null
}

const etiquetaMov = (c) => `${nombreDe(c)}${c?.fecha ? ` · ${String(c.fecha).slice(8, 10)}/${String(c.fecha).slice(5, 7)}` : ''}`

/**
 * ¿Qué compras hacen que el resumen que viene pese más que este? Por compra,
 * su cuota del mes que viene menos la de este (con `cuotasDelGasto`, lo mismo
 * que suma `compromisoDelMes`). Los planes que terminan restan. Lo que no es
 * de ninguna compra (créditos y reintegros del resumen) va en su renglón.
 */
export function porqueDeCuotas({ tarjetas = [], comprobantes = [], mes, mesProx, sube }) {
  const ids = new Set(tarjetas.filter(t => (t.moneda || 'ARS') === 'ARS').map(t => t.id))
  const items = []
  let terminan = 0
  comprobantes.forEach(c => {
    if (c?.tipo !== 'pago_tarjeta' || !ids.has(c.cuenta_origen_id)) return
    const t = tarjetas.find(x => x.id === c.cuenta_origen_id)
    let delta = 0
    cuotasDelGasto(c, t).forEach(q => {
      if (q.mesVence === mesProx) delta += num(q.montoCuota)
      if (q.mesVence === mes) delta -= num(q.montoCuota)
    })
    if (delta > 0.004) items.push({ label: `${etiquetaMov(c)}${num(c.cuotas) > 1 ? ` (${c.cuotas} cuotas)` : ''}`, monto: delta })
    else if (delta < -0.004) terminan += delta
  })
  if (terminan) items.push({ label: 'Planes que terminan este mes', monto: terminan })
  return porqueDe(items, sube, { resto: 'Créditos y ajustes del resumen', etiquetaTotal: 'Suben' })
}

// ── 💳 Tarjetas: vencimiento, mínimo, atraso ───────────────────────────────
export function alertasDeTarjetas({ tarjetas = [], comprobantes = [], mes, hoy, fmt = fmtPorDefecto } = {}) {
  const out = []
  const mesProx = sumarMeses(mes, 1)
  const comp = compromisoDelMes(tarjetas, comprobantes, mes)
  const prox = compromisoDelMes(tarjetas, comprobantes, mesProx)
  // v2.804.0: también el resumen que viene, si vence en los próximos días —
  // el 30 de octubre, el que vence el 2 de noviembre ya es urgente.
  const evaluar = (m, f, soloProximo) => {
    const t = tarjetas.find(x => x.id === f.id)
    if (!t || !(f.falta > 0)) return
    const fechas = fechasResumen(m, t.diaCierre, t.diaVencimiento, (t.fechasResumenOverride || {})[m])
    const vence = fechas?.vence ? dateAIso(fechas.vence) : null
    if (!vence) return
    const dias = diasEntre(hoy, vence)
    if (soloProximo && (dias < 0 || dias > U.venceImportante)) return
    const minimo = pagoMinimoDe(t, m)
    const pagado = f.saldado
    const filas = [['Total', f.total], ...(minimo > 0 ? [['Mínimo', minimo]] : []), ['Pagado', pagado]]
    // Lo que falta, pesado por lo cerca que está: a igual plata, vence antes
    const cerca = dias < 0 ? 2 : 1 + (U.venceImportante - Math.min(dias, U.venceImportante)) / U.venceImportante
    const base = { id: `tarjeta:${t.id}:${m}`, grupo: 'tarjetas', filas, accion: { tipo: 'tarjeta', id: t.id },
                   peso: f.falta * cerca,
                   datos: { tarjetaId: t.id, nombre: t.nombre || 'Tarjeta', mes: m, vence, dias,
                            total: r2(f.total), falta: r2(f.falta), minimo: r2(minimo), pagado: r2(pagado) } }
    const nombre = String(t.nombre || 'Tarjeta').toUpperCase()

    if (dias < 0) {
      const atraso = -dias
      if (minimo > 0 && pagado >= minimo) {
        // Pagar el mínimo en fecha NO es mora: el resto se financia (costoTarjeta.js)
        out.push(alerta({ ...base, nivel: 'importante', firma: `financia:${r2(pagado)}`,
          titulo: `💳 ${nombre} — saldo financiado`,
          texto: `Venció hace ${atraso} día${atraso === 1 ? '' : 's'}. Cubriste el mínimo: ${fmt(f.falta)} quedan financiados con interés hasta el próximo resumen.` }))
      } else {
        out.push(alerta({ ...base, nivel: 'urgente', firma: `atraso:${r2(pagado)}`,
          titulo: `💳 ${nombre} — pago atrasado`,
          texto: minimo > 0
            ? `Venció hace ${atraso} día${atraso === 1 ? '' : 's'} sin cubrir el mínimo (faltan ${fmt(minimo - pagado)}). Corren intereses y punitorios.`
            : `Venció hace ${atraso} día${atraso === 1 ? '' : 's'} con ${fmt(f.falta)} sin pagar. Corren intereses y, si no cubriste el mínimo, punitorios.` }))
      }
      return
    }
    if (dias > U.venceImportante) return
    const nivel = dias <= U.venceUrgente ? 'urgente' : 'importante'
    const cuando = dias === 0 ? 'Vence hoy' : dias === 1 ? 'Vence mañana' : `Vence en ${dias} días`
    const pend = minimo > 0 && pagado < minimo ? 'Pago mínimo pendiente.' : pagado > 0 ? `Faltan ${fmt(f.falta)}.` : 'Acción pendiente.'
    out.push(alerta({ ...base, nivel, firma: `${nivel}:${r2(pagado)}`,
      titulo: `💳 ${nombre} — ${cuando.toLowerCase()}`, texto: `${cuando}. ${pend}` }))
  }
  comp.porTarjeta.forEach(f => evaluar(mes, f, false))
  prox.porTarjeta.forEach(f => evaluar(mesProx, f, true))

  // 📈 Las cuotas del resumen que viene contra las de este
  const sube = r2(prox.total - comp.total)
  if (comp.total > 0 && sube >= U.cuotasSubeMinimo && sube / comp.total >= U.cuotasSube) {
    const pct = Math.round((sube / comp.total) * 100)
    out.push(alerta({ id: `cuotas:${mes}`, grupo: 'tarjetas', nivel: pct >= U.cuotasSubeFuerte * 100 ? 'importante' : 'atencion',
      firma: Math.floor(pct / 10), peso: sube,
      titulo: '📈 Suben las cuotas del mes que viene',
      texto: `El próximo resumen ya suma ${fmt(prox.total)}, ${fmt(sube)} más que el de este mes (+${pct}%), y todavía puede crecer.`,
      porque: porqueDeCuotas({ tarjetas, comprobantes, mes, mesProx, sube }) }))
  }
  return out
}

// ── 💰 Poco libre a fin de mes ────────────────────────────────────────────────────────
export function alertasDeCaja(caja, { fmt = fmtPorDefecto, mes = '' } = {}) {
  if (!caja) return []
  // La cuenta de la caja, renglón por renglón (`cajaDelMes`): suma exacto finDeMes
  const porque = {
    filas: [
      { label: 'Entró', monto: r2(caja.entro) },
      { label: 'Ya salió', monto: -r2(caja.salioTotal) },
      ...(num(caja.ahorrado) ? [{ label: 'Ahorrado', monto: -r2(caja.ahorrado) }] : []),
      { label: 'Falta pagar (servicios y tarjetas)', monto: -r2(caja.faltaPagar) },
      ...(num(caja.faltaGastar) ? [{ label: 'Falta del día a día', monto: -r2(caja.faltaGastar) }] : []),
      ...(num(caja.faltaAhorrar) ? [{ label: 'Falta ahorrar', monto: -r2(caja.faltaAhorrar) }] : []),
      ...(num(caja.faltaEntrar) ? [{ label: 'Falta entrar', monto: r2(caja.faltaEntrar) }] : []),
    ],
    total: { label: 'Libre a fin de mes', monto: r2(caja.finDeMes) },
  }
  const conPorque = Number.isFinite(caja.entro) ? porque : null
  if (caja.finDeMes < 0) {
    return [alerta({ id: `caja:${mes}`, grupo: 'caja', nivel: 'urgente', firma: 'deficit', peso: -caja.finDeMes, porque: conPorque,
      titulo: '🧮 Déficit proyectado', texto: `Con lo previsto del mes faltan ${fmt(-caja.finDeMes)} para cubrir todo.` })]
  }
  if (caja.margen > 0 && caja.finDeMes < caja.margen) {
    return [alerta({ id: `caja:${mes}`, grupo: 'caja', nivel: 'importante', firma: 'bajo', peso: caja.margen - caja.finDeMes, porque: conPorque,
      titulo: '💰 Poco libre a fin de mes', texto: `A fin de mes quedarían ${fmt(caja.finDeMes)}: menos que tu margen de seguridad (${fmt(caja.margen)}).` })]
  }
  return []
}

// ── 🔴 Deuda nueva: refinanciaciones y recargas del mes ────────────────────
export function alertasDeDeuda({ comprobantes = [], mes, fmt = fmtPorDefecto } = {}) {
  const out = []
  const delMes = comprobantes.filter(c => c && String(c.fecha || '').slice(0, 7) === mes)
  const refis = delMes.filter(c => c.tipo === 'pago_tarjeta' && (esRefinanciacion(c) || esRefiPlan(c)))
  if (refis.length) {
    const total = r2(refis.reduce((s, c) => s + num(c.monto), 0))
    out.push(alerta({ id: `refi:${mes}`, grupo: 'deuda', nivel: 'importante', firma: refis.length, peso: total,
      porque: porqueDe(refis.map(c => ({ label: etiquetaMov(c), monto: num(c.monto) })), total, { maximo: 8 }),
      titulo: '🔴 Refinanciación este mes',
      texto: `${refis.length === 1 ? 'Una refinanciación' : `${refis.length} refinanciaciones`} por ${fmt(total)}. Es deuda sobre deuda: suma cuotas con interés.` }))
  }
  const cargos = delMes.filter(esCargoDeRecarga)
  const comision = r2(cargos.reduce((s, c) => s + comisionDeRecarga(c, comprobantes), 0))
  if (cargos.length && comision > 0) {
    out.push(alerta({ id: `recargas:${mes}`, grupo: 'deuda', nivel: 'importante', firma: cargos.length, peso: comision,
      porque: porqueDe(cargos.map(c => ({ label: `Comisión ${etiquetaMov(c)}`, monto: comisionDeRecarga(c, comprobantes) })), comision,
        { maximo: 8, etiquetaTotal: 'Comisión total' }),
      titulo: '💳 Recargas con comisión',
      texto: `${cargos.length === 1 ? 'Una recarga' : `${cargos.length} recargas`} con tarjeta este mes: ${fmt(comision)} de comisión. Es liquidez prestada, no ingreso.` }))
  }
  return out
}

// ── 🎯 Topes ────────────────────────────────────────────────────────────────
// Solo los que piden algo (🟡 o peor). Varios en el mismo grupo se leen juntos.
/**
 * @param movimientosDe (familia, id) => los movimientos del mes que suman a
 *        ese tope (los arma el hook con las mismas funciones que `gastadoDelMes`).
 *        Sin ella, la alerta sale igual pero sin "¿por qué?".
 */
export function alertasDeTopes(panorama, { mes = '', fmt = fmtPorDefecto, movimientosDe = null } = {}) {
  if (!panorama?.grupos) return []
  return panorama.grupos
    .filter(g => ['bloque', 'categoria', 'finalidad'].includes(g.id))
    .flatMap(g => g.items.filter(r => r.hayTope && NIVEL_DE_BANDA[r.banda]).map(r => {
      const nivel = NIVEL_DE_BANDA[r.banda]
      const que = `${g.id === 'bloque' ? 'Bloque' : g.id === 'finalidad' ? 'Finalidad' : 'Categoría'} ${r.nombre}`
      const movs = movimientosDe ? movimientosDe(g.id, r.id) : null
      return alerta({ id: `tope:${g.id}:${r.id}:${mes}`, grupo: 'topes', nivel, firma: r.banda,
        peso: Math.max(0, r.gastado - r.tope * 0.8),
        porque: movs ? porqueDe(movs.map(c => ({ label: etiquetaMov(c), monto: montoGastoReal(c) })), r.gastado,
          { etiquetaTotal: `Gastado (tope ${fmt(r.tope)})` }) : null,
        titulo: `${r.icono ? `${r.icono} ` : ''}${que}`,
        texto: r.pct >= 100
          ? `Te pasaste del tope: ${fmt(r.gastado)} de ${fmt(r.tope)} (${Math.round(r.pct)}%).`
          : `Cerca del tope: ${fmt(r.gastado)} de ${fmt(r.tope)} (${Math.round(r.pct)}%).` })
    }))
}

// ── 🧾 Servicios que aumentaron y gastos recurrentes nuevos ────────────────
export function alertasDeServicios({ servicios = [], comprobantes = [], hoy, fmt = fmtPorDefecto, noRecurrentes = [] } = {}) {
  const out = []
  const desde = sumarDias(hoy, -U.servicioReciente)
  servicios.forEach(s => {
    if (!s?.id) return
    const pagos = comprobantes.filter(c => c?.servicio_id === s.id && num(c.monto) > 0 && c.fecha)
    const v = variacionDelServicio(pagos)
    if (!v || v.pct < U.servicioSube) return
    const orden = [...pagos].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    const ultimo = orden[0]
    if (!ultimo || ultimo.fecha < desde) return
    const anterior = orden.slice(1).find(c => (c.moneda || 'ARS') === v.moneda)
    out.push(alerta({ id: `servicio:${s.id}`, grupo: 'servicios', nivel: v.pct >= U.servicioSubeFuerte ? 'importante' : 'atencion',
      firma: ultimo.id || ultimo.fecha, peso: v.ultimo - v.anterior,
      porque: { filas: [{ label: 'Pago anterior', monto: v.anterior, fecha: anterior?.fecha || null },
                        { label: 'Último pago', monto: v.ultimo, fecha: ultimo.fecha }],
                total: { label: 'Aumento', monto: r2(v.ultimo - v.anterior) } },
      titulo: `🧾 ${s.nombre || 'Servicio'} aumentó`,
      texto: `El último pago fue ${fmt(v.ultimo)}, ${String(v.pct).replace('.', ',')}% más que el anterior (${fmt(v.anterior)}).` }))
  })

  // 🔄 Recurrentes que todavía no son un servicio: uno por comercio
  const desdeRec = sumarDias(hoy, -U.diasRecurrentes)
  const vistos = new Set()
  ;[...comprobantes]
    .filter(c => c && !c.servicio_id && !c.interna && c.fecha >= desdeRec && c.fecha <= hoy && pideRecurrencia(c))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .forEach(c => {
      const clave = claveComercio(nombreDe(c))
      if (!clave || vistos.has(clave)) return
      vistos.add(clave)
      const sug = servicioSugerido(c, { comprobantes, servicios, descartados: noRecurrentes })
      if (!sug) return
      out.push(alerta({ id: `recurrente:${clave}`, grupo: 'servicios', nivel: 'atencion', firma: '1', peso: num(sug.promedio),
        porque: { filas: sug.pagos.map(p => ({ label: 'Pago', monto: p.monto, fecha: p.fecha })), total: null },
        titulo: `${sug.tipo === 'recurrente' ? '🔄' : '💡'} ${sug.propuesta.nombre} se repite`,
        texto: `Por tu historial apareció ${sug.apariciones} veces, ${sug.ritmo.label}${sug.promedio !== null ? `, unos ${fmt(sug.promedio)}` : ''}. Si es un servicio, cargalo en Servicios para que entre en el plan del mes.` }))
    })
  return out
}

// ── 🔍 Posibles duplicados y gastos fuera de lo habitual ───────────────────
export function alertasDeMovimientos({ comprobantes = [], hoy, fmt = fmtPorDefecto } = {}) {
  const out = []
  const desdeDup = sumarDias(hoy, -U.diasDuplicados)
  const pares = new Set()
  comprobantes
    .filter(c => c?.id && c.fecha >= desdeDup && c.fecha <= hoy && !c.recarga_id)
    .forEach(c => {
      const d = buscarDuplicado(c, comprobantes)
      if (!d || d.fuerza !== 'fuerte' || !d.comprobante?.id) return
      const par = [c.id, d.comprobante.id].sort().join('|')
      if (pares.has(par)) return
      pares.add(par)
      out.push(alerta({ id: `duplicado:${par}`, grupo: 'movimientos', nivel: 'atencion', firma: '1', peso: num(c.monto),
        titulo: '⚠️ Posible duplicado',
        texto: `${nombreDe(c)} ${fmt(c.monto)} (${c.fecha}): ${String(d.motivo || '').toLowerCase()}. Si es el mismo, borrá uno.`,
        accion: { tipo: 'movimiento', id: c.id } }))
    })

  const desdeRaro = sumarDias(hoy, -U.diasRaros)
  comprobantes
    .filter(c => c?.id && c.fecha >= desdeRaro && c.fecha <= hoy)
    .forEach(c => {
      const a = gastoFueraDeLoHabitual(c, comprobantes)
      if (!a) return
      out.push(alerta({ id: `raro:${c.id}`, grupo: 'movimientos', nivel: 'atencion', firma: r2(c.monto), peso: a.diferencia,
        titulo: `${nombreDe(c)}: fuera de lo habitual`,
        texto: `Este importe es bastante más alto que lo que solés pagar en este comercio (+${a.pct}%). No te frena: revisalo si no lo esperabas.`,
        filas: [['Lo habitual', a.mediana], ['Este gasto', num(c.monto)], ['Diferencia', a.diferencia]],
        accion: { tipo: 'movimiento', id: c.id } }))
    })
  return out
}

// ── 📈 Cambios del mes: lo que se disparó y lo bueno ───────────────────────

/** La explicación de una fila de `queCambio`, si la tiene (más compras / ticket más alto). */
export function porqueDelCambio(f) {
  const e = f?.explicacion
  if (!e) return null
  return {
    filas: [
      { label: `Cantidad de compras (${e.cantidadAnterior} → ${e.cantidadActual})`, monto: e.porCantidad },
      { label: 'Importe promedio por compra', monto: e.porTicket },
    ],
    total: { label: 'Contra el mes anterior', monto: f.dif },
  }
}
export function alertasDeCambios(cambio, { fmt = fmtPorDefecto } = {}) {
  if (!cambio?.mes) return []
  const out = []
  ;(cambio.filas || [])
    .filter(f => String(f.id).startsWith('cat:') && f.promedio > 0
      && f.actual - f.promedio >= U.categoriaSubeMinimo && f.actual >= f.promedio * (1 + U.categoriaSube))
    .forEach(f => {
      const pct = Math.round(((f.actual - f.promedio) / f.promedio) * 100)
      out.push(alerta({ id: `sube:${f.id}:${cambio.mes}`, grupo: 'cambios', nivel: 'atencion', firma: Math.floor(pct / 25),
        peso: f.actual - f.promedio, porque: porqueDelCambio(f),
        titulo: `📈 ${f.nombre} arriba de lo normal`,
        texto: `${fmt(f.actual)} contra un promedio de ${fmt(f.promedio)} (+${pct}%)${cambio.alDia ? `, al día ${cambio.alDia}` : ''}.` }))
    })
  const g = cambio.gasto
  if (g && g.anterior > 0 && -g.dif >= Math.max(U.menosGasto, g.anterior * U.menosGastoPct)) {
    const bajaron = (cambio.filas || []).filter(f => String(f.id).startsWith('cat:') && f.dif < 0)
      .map(f => ({ label: f.nombre, monto: f.dif }))
    out.push(alerta({ id: `menos:${cambio.mes}`, grupo: 'cambios', nivel: 'info', firma: Math.floor(-g.dif / 50000), peso: -g.dif,
      porque: bajaron.length ? porqueDe(bajaron, g.dif, { resto: 'El resto de las categorías', etiquetaTotal: 'Diferencia' }) : null,
      titulo: '🟢 Gastaste menos',
      texto: `Este mes gastaste ${fmt(-g.dif)} menos que el mes anterior${cambio.alDia ? ` a esta altura (al día ${cambio.alDia})` : ''}.` }))
  }
  return out
}

/**
 * Todas las alertas, de la más grave a la menos, y agrupadas.
 *
 * @param mes, hoy     'YYYY-MM' y 'YYYY-MM-DD'
 * @param caja         `useCajaDelMes().caja` (o null sin plan)
 * @param topes        `panoramaTopes(...)` del mes
 * @param cambio       `queCambio(...)` del mes
 */
export function centinela({ comprobantes = [], tarjetas = [], servicios = [], caja = null, topes = null,
                            cambio = null, mes, hoy, fmt = fmtPorDefecto, movimientosDeTope = null,
                            noRecurrentes = [] } = {}) {
  if (!mes || !hoy) return { alertas: [], grupos: [], cuantas: 0, peor: 'info' }
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  const alertas = [
    ...alertasDeTarjetas({ tarjetas, comprobantes: lista, mes, hoy, fmt }),
    ...alertasDeCaja(caja, { fmt, mes }),
    ...alertasDeDeuda({ comprobantes: lista, mes, fmt }),
    ...alertasDeTopes(topes, { mes, fmt, movimientosDe: movimientosDeTope }),
    ...alertasDeServicios({ servicios, comprobantes: lista, hoy, fmt, noRecurrentes }),
    ...alertasDeMovimientos({ comprobantes: lista, hoy, fmt }),
    ...alertasDeCambios(cambio, { fmt }),
  ].sort(porPrioridad)
  return resumirAlertas(alertas)
}

/** Primero el nivel; adentro del nivel, lo que más plata pone en juego. */
export const porPrioridad = (a, b) =>
  (NIVELES[b.nivel].orden - NIVELES[a.nivel].orden) || (num(b.peso) - num(a.peso))

/** Agrupa y cuenta. `cuantas` son las que piden algo: lo 🟢 no suma. */
export function resumirAlertas(alertas = []) {
  const grupos = GRUPOS
    .map(g => {
      const items = alertas.filter(a => a.grupo === g.id).sort(porPrioridad)
      const peor = items.reduce((p, a) => (NIVELES[a.nivel].orden > NIVELES[p].orden ? a.nivel : p), 'info')
      return { ...g, items, peor }
    })
    .filter(g => g.items.length)
    .sort((a, b) => (NIVELES[b.peor].orden - NIVELES[a.peor].orden) || (num(b.items[0]?.peso) - num(a.items[0]?.peso)))
  const serias = [...alertas].sort(porPrioridad).filter(a => a.nivel !== 'info')
  // 🔴 1 urgente · 🟠 3 importantes · 🟡 4 para revisar · 🟢 2 buenas noticias
  const porNivel = Object.fromEntries(Object.keys(NIVELES).map(n => [n, alertas.filter(a => a.nivel === n).length]))
  return {
    alertas, grupos, cuantas: serias.length, porNivel,
    urgentes: alertas.filter(a => a.nivel === 'urgente').length,
    peor: serias[0]?.nivel || 'info',
  }
}

/** Saca las que ya diste por vistas con la MISMA firma. `vistas` = { id: firma }. */
export function filtrarVistas(alertas = [], vistas = {}) {
  return alertas.filter(a => vistas?.[a.id] !== a.firma)
}

/** Anota como vistas; se queda con las 300 más nuevas para que no crezca sin fin. */
export function marcarVistas(vistas = {}, alertas = []) {
  const nuevo = { ...(vistas || {}) }
  alertas.forEach(a => { delete nuevo[a.id]; nuevo[a.id] = a.firma })
  const claves = Object.keys(nuevo)
  return claves.length > 300 ? Object.fromEntries(claves.slice(-300).map(k => [k, nuevo[k]])) : nuevo
}

/**
 * v2.804.0: las alertas que pesan en una COMPRA, para 🧠 Decidir: la caja del
 * mes, la deuda nueva, los topes pasados y las cuotas que suben. Las más
 * graves primero, como mucho `maximo`.
 */
export function senalesParaDecidir(alertas = [], { maximo = 4 } = {}) {
  return [...alertas]
    .filter(a => a.nivel !== 'info'
      && (a.grupo === 'caja' || a.grupo === 'deuda' || String(a.id).startsWith('cuotas:')
        || (a.grupo === 'topes' && a.nivel !== 'atencion')))
    .sort(porPrioridad)
    .slice(0, maximo)
}
