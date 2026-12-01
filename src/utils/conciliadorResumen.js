// src/utils/conciliadorResumen.js
//
// ─── v2.719.0: EL IMPORTADOR COMO CONCILIADOR ───
//
// El importador decía "ya cargado", "quedaría", "te estarías pasando". Todo
// cierto, pero no contestaba lo que uno viene a preguntar: de lo que dice el
// banco, qué ya está, qué falta, qué podría estar repetido y DÓNDE está la
// diferencia. Esto clasifica cada renglón del resumen contra lo que ya hay en
// la tarjeta, sin escribir nada: la pantalla solo lo muestra.
//
// Los niveles, de más seguro a menos:
//   fuerte    · mismo comercio (normalizado o por alias aprendido), mismo
//               plan, cae en este resumen y mismo importe → CONCILIADO
//   probable  · mismo importe y plan en este resumen (o mismo importe y fecha
//               a ≤5 días), pero otro nombre → REQUIERE REVISIÓN, no se importa
//   debil     · solo coincide el importe (otro plan u otro resumen) → se avisa,
//               pero NO se toma como duplicado: queda pendiente
//   pendiente · nada parecido → listo para importar
//
// ⚠️ Cada gasto de la app se usa UNA vez. Dos consumos de $5.000 en el mismo
// kiosco no pueden conciliarse los dos contra un único gasto cargado: el
// segundo queda pendiente, que es lo que es.
//
// ⚠️ Las reglas de "mismo importe" son las que el importador ya usaba (2% o
// $50 con el nombre confirmado; 0,5% o $1 cuando el importe es lo único), así
// que nada que antes se reconocía deja de reconocerse.
import { grupoDeCuotaCrudo } from './tarjetas'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const num = (n) => Number(n) || 0

// ─── Normalización de comercios ─────────────────────────────────────────────
// Las pasarelas (Mercado Pago, MODO, dLocal…) anteponen su nombre al del
// comercio: "MERPAGO*NATURGYNOA" es Naturgy. Se sacan, junto con acentos,
// números de sucursal y puntuación. El nombre ORIGINAL del banco nunca se
// toca: esto es solo para comparar.
const PASARELAS = /^(merpago|mercadopago|mercado pago|mpago|mp|modo|uala|dlo|dlocal|payu|smp|pedidosya|rappi|paypal|google|getnet|posnet|pago|compra|deb|debito|db)\s*\*?\s*/

export function normalizarComercio(nombre) {
  let s = String(nombre || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
  for (let i = 0; i < 3; i++) {
    const antes = s
    s = s.replace(PASARELAS, '')
    if (s === antes) break
  }
  return s.replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b\d+\b/g, ' ')          // sucursal / terminal
    .replace(/\s+/g, ' ')
    .trim()
}
const compacto = (s) => normalizarComercio(s).replace(/ /g, '')

/**
 * Alias aprendidos: cada comercio del hogar con su nombre, alias y variantes
 * (los nombres "sucios" con que lo trae el banco). Todos apuntan al mismo.
 * @returns (nombre) => nombre canónico o null
 */
export function armarCanon(comercios = []) {
  const mapa = new Map()
  ;(comercios || []).forEach(c => {
    ;[c?.nombre, c?.alias, ...(c?.variantes || [])].forEach(n => {
      const k = compacto(n)
      if (k && !mapa.has(k)) mapa.set(k, c.nombre)
    })
  })
  return (nombre) => mapa.get(compacto(nombre)) || null
}

/**
 * ¿Son el mismo comercio? Devuelve CÓMO se dio cuenta, o null.
 *   'alias'       · un alias aprendido los une
 *   'normalizado' · sin pasarelas ni números son iguales, o uno contiene al
 *                   otro ("naturgynoa" ⊃ "naturgy") con al menos 5 letras
 */
export function mismoComercio(a, b, canon = () => null) {
  const ca = canon(a), cb = canon(b)
  if (ca && cb && ca === cb) return 'alias'
  const ka = compacto(a), kb = compacto(b)
  if (!ka || !kb) return null
  if (ka === kb) return 'normalizado'
  const [corto, largo] = ka.length <= kb.length ? [ka, kb] : [kb, ka]
  if (corto.length >= 5 && largo.includes(corto)) return 'normalizado'
  return null
}

/**
 * v2.947.0: ✅ "Es el mismo gasto" se guarda EN EL GASTO: `nombres_resumen`
 * son los nombres con que el banco lo trae. Antes vivía solo en la pantalla
 * (y en un alias del comercio, que no siempre llegaba: si el gasto era de un
 * contacto o de otra ficha, el canon no lo veía), y al volver a abrir el
 * importador la pregunta aparecía otra vez.
 */
export const nombresDelResumen = (c) => (Array.isArray(c?.nombres_resumen) ? c.nombres_resumen : [])
export function loLlamaAsi(c, nombre) {
  const k = compacto(nombre)
  return !!k && nombresDelResumen(c).some(n => compacto(n) === k)
}
/** La lista con el nombre del banco sumado, o null si ya estaba. */
export function conNombreDelResumen(c, nombre) {
  const n = String(nombre || '').trim()
  if (!n || loLlamaAsi(c, n)) return null
  return [...nombresDelResumen(c), n]
}

/** v2.947.0: 🧾 QUÉ se compró (lo que escribiste al cargar), para mostrarlo al lado del nombre del banco. */
export function queSeCompro(c) {
  const concepto = String(c?.concepto || '').trim()
  if (concepto) return concepto
  const items = (c?.items || []).map(x => String(x?.descripcion || x?.nombre || '').trim()).filter(Boolean)
  return items.length ? items.slice(0, 3).join(', ') + (items.length > 3 ? '…' : '') : ''
}

// ─── Ajustes del banco: qué es cada cargo ───────────────────────────────────
export function tipoDeCargo(concepto) {
  const s = String(concepto || '').toLowerCase()
  if (/percep/.test(s)) return 'Percepciones'
  if (/iva|impuesto|sello|iibb|ingresos brutos|\bimp\b|db\.? ?iva/.test(s)) return 'Impuestos'
  if (/inter[eé]s|punit|financ/.test(s)) return 'Intereses'
  if (/comisi|manten|renovaci|seguro/.test(s)) return 'Comisiones'
  return 'Cargos'
}

// ─── En qué resumen está un gasto de la app ─────────────────────────────────
/** 'este' | 'anterior' | 'futuro' | 'sinResumen' */
export function relacionConElResumen(cuotas = [], mesResumen) {
  if (!cuotas.length) return 'sinResumen'
  if (cuotas.some(q => q.mesVence === mesResumen)) return 'este'
  return cuotas.every(q => q.mesVence < mesResumen) ? 'anterior' : 'futuro'
}

const diasEntre = (a, b) => {
  const [ya, ma, da] = String(a).split('-').map(Number)
  const [yb, mb, db] = String(b).split('-').map(Number)
  if (!ya || !yb) return Infinity
  return Math.abs((new Date(ya, ma - 1, da) - new Date(yb, mb - 1, db)) / 86_400_000) // fecha-ok: dos fechas locales
}
export const DIAS_TOLERANCIA = 5

/** Lo que un renglón del resumen cobra en ESTE resumen (la cuota, no la compra). */
export const cuotaDelItem = (it) => (num(it.cuotas) > 1 ? num(it.monto) / num(it.cuotas) : num(it.monto))
/**
 * v2.942.0: ¿el gasto de la app cobra distinto que el renglón del banco? Si
 * sí, cuánto tendría que valer la COMPRA (lo que se guarda en `monto`) para que
 * su cuota sea la del banco: cuota del banco × cuotas del gasto. Solo con el
 * mismo plan (si no, la cuota no es comparable) y nunca en un ticket dividido
 * (su importe se reparte entre partes: se corrige desde la ficha).
 * @returns null si no hay nada que corregir, o { monto, antes, cuotaBanco, cuotaApp, dif, cuotas }
 */
export function correccionDeImporte(it, comp) {
  if (!it || !comp || comp._partesIds || comp.division_id) return null
  const n = Math.max(num(comp.cuotas) || 1, 1)
  if (n !== Math.max(num(it.cuotas) || 1, 1)) return null
  const cuotaBanco = r2(cuotaDelItem(it))
  const cuotaApp = r2(num(comp.monto) / n)
  const dif = r2(cuotaBanco - cuotaApp)
  if (Math.abs(dif) < 0.005 || cuotaBanco <= 0) return null
  return { monto: r2(cuotaBanco * n), antes: r2(num(comp.monto)), cuotaBanco, cuotaApp, dif, cuotas: n }
}

/**
 * v2.944.0: 🚫 CUOTAS ANULADAS. Una compra en cuotas que se canceló sigue
 * apareciendo todos los meses DOS veces: la cuota y el mismo importe con signo
 * "−" (la devolución). Para el banco da cero; para el importador era una cuota
 * "pendiente" que, importada, inventaba deuda.
 *
 * Se reconoce de dos maneras, y las dos se DICEN en el renglón:
 *   · 'credito'   el resumen trae la devolución (`creditos_devoluciones` del
 *                 análisis) por el mismo importe de la cuota (0,5% / $1) y del
 *                 mismo comercio o con la misma cuota k/n;
 *   · 'recordada' la marcaste vos en otro resumen (`tarjeta.comprasAnuladas`):
 *                 mismo comercio, mismo plan y misma cuota.
 * Cada devolución anula UNA cuota. Solo propone: "No, importarla" lo deshace.
 * @returns Map(i → { motivo, credito })
 */
export function anulacionesDelResumen(items = [], { creditos = [], recordadas = [], canon = () => null } = {}) {
  const out = new Map()
  const usados = new Set()
  const cerca = (a, b) => Math.abs(num(a) - num(b)) <= Math.max(num(b) * 0.005, 1)
  items.forEach((it, i) => {
    if (it.esCargo || it.esPlan) return
    const cuota = cuotaDelItem(it)
    const j = (creditos || []).findIndex((cr, jj) => !usados.has(jj) && num(cr?.monto) > 0 && cerca(Math.abs(num(cr.monto)), cuota)
      && (mismoComercio(it.comercio, cr.comercio, canon)
        || (num(cr.cuotas_totales) > 1 && num(cr.cuotas_totales) === num(it.cuotas) && num(cr.cuota_actual) === num(it.k))))
    if (j >= 0) { usados.add(j); out.set(i, { motivo: 'credito', credito: creditos[j] }); return }
    const rec = (recordadas || []).find(a => num(a?.cuotas) === (num(it.cuotas) || 1)
      && cerca(num(a.montoCuota), cuota) && mismoComercio(it.comercio, a.comercio, canon))
    if (rec) out.set(i, { motivo: 'recordada', credito: null })
  })
  return out
}

/** La marca que se guarda en la tarjeta para reconocer la compra anulada en los resúmenes que siguen. */
export const marcaDeAnulada = (it) => ({ comercio: String(it.comercio || '').trim(), cuotas: num(it.cuotas) || 1, montoCuota: r2(cuotaDelItem(it)) })

/** El grupo del renglón: 'cargo' o la cantidad de cuotas. */
export const grupoDelItem = (it, esCargo = () => false) =>
  (it.esCargo || esCargo(it)) ? 'cargo' : num(it.cuotas) || 1

/**
 * Clasifica cada renglón del resumen contra los gastos de la tarjeta.
 *
 * @param items       renglones del resumen: { comercio, monto, cuotas, k?, fechaBanco?, esCargo? }
 * @param existentes  gastos (`pago_tarjeta`) de esa tarjeta
 * @param mesResumen  'YYYY-MM' del resumen elegido
 * @param cuotasDe    (comp) => cuotas de ese gasto (`cuotasDelGasto` con su tarjeta)
 * @param canon       alias aprendidos (`armarCanon`)
 * @param decisiones  { [i]: 'mismo' | 'distinto' | 'ignorar', [i+'_comp']: id }
 * @returns [{ i, nivel, estado, comp, candidatos, debiles, motivo, duda, relacion, porNombre }]
 */
export function clasificarRenglones({ items = [], existentes = [], mesResumen, cuotasDe, canon = () => null, decisiones = {} }) {
  const cuotasDeC = new Map(existentes.map(c => [c.id, cuotasDe(c) || []]))
  const usados = new Set()
  const cuotaC = (c) => num(c.monto) / Math.max(num(c.cuotas) || 1, 1)
  const enEste = (c) => (cuotasDeC.get(c.id) || []).some(q => q.mesVence === mesResumen)
  const kEnEste = (c) => (cuotasDeC.get(c.id) || []).find(q => q.mesVence === mesResumen)?.k ?? null
  const mismoPlan = (c, it) => (num(c.cuotas) || 1) === (num(it.cuotas) || 1)
  const cerca = (a, b, estricto) => Math.abs(a - b) <= (estricto ? Math.max(b * 0.005, 1) : Math.max(b * 0.02, 50))
  const porNombre = (c, it) => (loLlamaAsi(c, it.comercio) ? 'confirmado' : null)
    || mismoComercio(it.comercio, c.receptor, canon)
    || mismoComercio(it.comercio, c.nombre_real, canon)

  const out = items.map((it, i) => ({ i, it, nivel: 'pendiente', comp: null, candidatos: [], debiles: [] }))

  // 0 · lo que el usuario ya decidió manda sobre cualquier regla
  out.forEach(r => {
    const d = decisiones[r.i]
    if (d === 'mismo') {
      const c = existentes.find(x => x.id === decisiones[`${r.i}_comp`])
      if (c) { usados.add(c.id); r.comp = c }
      r.nivel = 'fuerte'; r.confirmado = true
    }
  })

  // 1 · fuertes: mismo comercio + plan + este resumen + importe
  out.forEach(r => {
    if (r.confirmado || decisiones[r.i]) return
    const it = r.it
    const c = existentes.find(x => !usados.has(x.id) && mismoPlan(x, it) && enEste(x)
      && cerca(cuotaC(x), cuotaDelItem(it), false) && porNombre(x, it))
    if (!c) return
    usados.add(c.id)
    r.nivel = 'fuerte'; r.comp = c; r.porNombre = porNombre(c, it)
  })

  // 2 · probables: mismo importe estricto + plan en este resumen, o 1 pago con fecha cerca
  out.forEach(r => {
    if (r.nivel !== 'pendiente' || decisiones[r.i]) return
    const it = r.it
    const cands = existentes.filter(x => !usados.has(x.id) && mismoPlan(x, it) && (
      (enEste(x) && cerca(cuotaC(x), cuotaDelItem(it), true))
      || ((num(it.cuotas) || 1) === 1 && it.fechaBanco && x.fecha
          && cerca(num(x.monto), num(it.monto), true) && diasEntre(x.fecha, it.fechaBanco) <= DIAS_TOLERANCIA)))
    if (!cands.length) return
    r.nivel = 'probable'; r.candidatos = cands; r.comp = cands[0]
    usados.add(cands[0].id)
  })

  // 3 · débiles: solo el importe (otro plan u otro resumen). Se avisa, no se descarta.
  out.forEach(r => {
    if (r.nivel !== 'pendiente') return
    const it = r.it
    r.debiles = existentes.filter(x => !usados.has(x.id)
      && (cerca(num(x.monto), num(it.monto), true) || cerca(cuotaC(x), cuotaDelItem(it), true)))
    if (r.debiles.length && !decisiones[r.i]) r.nivel = 'debil'
  })

  return out.map(r => {
    const d = decisiones[r.i]
    const c = r.comp
    const rel = c ? relacionConElResumen(cuotasDeC.get(c.id) || [], mesResumen) : null
    const k = c ? kEnEste(c) : null
    let motivo = '', duda = ''
    if (r.nivel === 'fuerte' && !r.confirmado && r.porNombre === 'confirmado') {
      motivo = 'Ya confirmaste que es este gasto (el banco lo llama así) + plan + importe'
    } else if (r.nivel === 'fuerte' && !r.confirmado) {
      motivo = 'Mismo comercio + plan + importe, y cae en este resumen'
      if (r.it.fechaBanco && c.fecha && diasEntre(c.fecha, r.it.fechaBanco) <= DIAS_TOLERANCIA) motivo += ' + fecha'
    } else if (r.nivel === 'fuerte') {
      motivo = 'Lo confirmaste vos'
    } else if (r.nivel === 'probable') {
      const porFecha = !enEste(c)
      motivo = porFecha ? `Importe + fecha (a ${DIAS_TOLERANCIA} días o menos)`
        : `Importe + plan${r.it.k && k === r.it.k ? ' + cuota' : ''}`
      duda = 'Mismo importe, pero el comercio figura con otro nombre'
        + (rel && rel !== 'este' ? ', y la app lo tiene en otro resumen' : '')
    } else if (r.nivel === 'debil') {
      duda = 'Solo coincide el importe'
    }
    const estado = d === 'ignorar' ? 'ignorado'
      : d === 'anulada' ? 'anulado'
      : d === 'distinto' ? 'pendiente'
      : r.nivel === 'fuerte' ? 'conciliado'
      : r.nivel === 'probable' ? 'revision'
      : 'pendiente'
    return {
      i: r.i, nivel: r.nivel, estado, comp: c, candidatos: r.candidatos, debiles: r.debiles,
      motivo, duda, relacion: rel, porNombre: r.porNombre || null, confirmado: !!r.confirmado,
      manual: c ? !c.importado_resumen : null,
    }
  })
}

/**
 * Los gastos de la app que caen en este resumen y que NINGÚN renglón del
 * banco reclamó. Si la app "se pasa", casi siempre la diferencia está acá.
 */
export function sobrantesDeLaApp({ existentes = [], clasificados = [], mesResumen, cuotasDe }) {
  const reclamados = new Set(clasificados
    .filter(r => r.estado === 'conciliado' || r.estado === 'revision')
    .map(r => r.comp?.id).filter(Boolean))
  const out = []
  existentes.forEach(c => {
    if (reclamados.has(c.id)) return
    ;(cuotasDe(c) || []).forEach(q => {
      if (q.mesVence !== mesResumen) return
      out.push({ comp: c, grupo: grupoDeCuotaCrudo(c, q.n), k: q.k, n: q.n, montoCuota: r2(q.montoCuota) })
    })
  })
  return out.sort((a, b) => b.montoCuota - a.montoCuota)
}

/**
 * La diferencia, partida por plan: cuánto dice el banco en ese grupo contra
 * cuánto tiene la app (más lo tildado). El grupo con más diferencia es por
 * dónde empezar a mirar.
 */
// v2.945.0: `excluir` = índices de renglones que el banco no cobra (cuotas
// anuladas: vienen con su devolución en "−" y para el banco dan cero).
export function diferenciaPorGrupo({ items = [], seleccion = [], existentes = [], mesResumen, cuotasDe, esCargo = () => false, excluir = null }) {
  const map = {}
  const tocar = (g) => map[g] || (map[g] = { grupo: g, banco: 0, app: 0, sel: 0 })
  existentes.forEach(c => (cuotasDe(c) || []).forEach(q => {
    if (q.mesVence !== mesResumen) return
    tocar(grupoDeCuotaCrudo(c, q.n)).app += num(q.montoCuota)
  }))
  items.forEach((it, i) => {
    if (excluir?.has(i)) return
    const a = tocar(grupoDelItem(it, esCargo))
    a.banco += cuotaDelItem(it)
    if (seleccion[i]) a.sel += cuotaDelItem(it)
  })
  return Object.values(map)
    .map(a => ({ ...a, banco: r2(a.banco), app: r2(a.app), sel: r2(a.sel),
                 dif: r2(a.app + a.sel - a.banco) }))   // + = la app tiene de más
    .sort((a, b) => Math.abs(b.dif) - Math.abs(a.dif))
}

/** Los números del bloque "Conciliación del resumen". */
export function resumenDeConciliacion({ clasificados = [], items = [], seleccion = [] }) {
  const cuenta = (pred) => {
    const rs = clasificados.filter(pred)
    return { cant: rs.length, monto: r2(rs.reduce((s, r) => s + cuotaDelItem(items[r.i]), 0)) }
  }
  return {
    total: items.length,
    conciliados: cuenta(r => r.estado === 'conciliado'),
    revision:    cuenta(r => r.estado === 'revision'),
    pendientes:  cuenta(r => r.estado === 'pendiente'),
    ignorados:   cuenta(r => r.estado === 'ignorado'),
    anulados:    cuenta(r => r.estado === 'anulado'),
    seleccionados: cuenta(r => !!seleccion[r.i]),
  }
}

const NOMBRE_GRUPO = (g) => g === 'cargo' ? 'intereses y cargos' : g === 1 ? 'compras de 1 pago' : `compras en ${g} cuotas`
export const nombreDelGrupo = NOMBRE_GRUPO

/**
 * 🤖 La lectura del importador, en castellano y con los números de verdad.
 * Una línea por cosa que hizo; ninguna si no hay nada que decir.
 */
export function lecturaDelImportador({ resumen, diferencia = 0, principal = null, fmt = (n) => String(n) }) {
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
  const lineas = [`Analicé ${plural(resumen.total, 'movimiento', 'movimientos')} del resumen.`]
  if (resumen.conciliados.cant) lineas.push(`${plural(resumen.conciliados.cant, 'ya está conciliado', 'ya están conciliados')} con lo que tenés cargado.`)
  if (resumen.revision.cant) lineas.push(`${plural(resumen.revision.cant, 'tiene', 'tienen')} una posible coincidencia y ${resumen.revision.cant === 1 ? 'quedó afuera' : 'quedaron afuera'} para no duplicar: ${resumen.revision.cant === 1 ? 'revisalo' : 'revisalos'}.`)
  if (resumen.anulados?.cant) lineas.push(`${plural(resumen.anulados.cant, 'cuota está anulada', 'cuotas están anuladas')} (el banco la devuelve con un renglón en "−"): no se ${resumen.anulados.cant === 1 ? 'importa' : 'importan'}.`)
  if (resumen.pendientes.cant) lineas.push(`${plural(resumen.pendientes.cant, 'no tiene', 'no tienen')} coincidencia y ${resumen.pendientes.cant === 1 ? 'está listo' : 'están listos'} para importar.`)
  if (Math.abs(diferencia) >= 1) {
    lineas.push(`Además hay una diferencia de ${fmt(Math.abs(diferencia))}`
      + (principal && Math.abs(principal.dif) >= 1 ? `, concentrada sobre todo en ${NOMBRE_GRUPO(principal.grupo)}.` : '.'))
  }
  return lineas
}
