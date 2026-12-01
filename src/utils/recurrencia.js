// src/utils/recurrencia.js
//
// v2.546.0: EL ASISTENTE DE LA RECURRENCIA, Y LO QUE SE APRENDE DEL HISTORIAL.
//
// Tres cosas viven acá, y son tres cosas distintas:
//
//   1. `sugerirRecurrencia`  propone si un gasto se repite, y explica por qué.
//   2. `recordarDelComercio` lee lo que YA clasificaste para ese comercio. Es
//      el aprendizaje: no hay una colección nueva ni un modelo entrenándose —
//      la memoria son los movimientos que ya cargaste, igual que
//      `concepto_tarjeta` en comercios.
//   3. `gastosRecurrentes` / `compromisoMensual`, que son el análisis.
//
// ⚠️ REGLA DE ORO: esto SUGIERE, no aplica. Devuelve `{ id, confianza, motivo }`
// y quien carga elige. Una sugerencia sin el porqué no se puede corregir, solo
// obedecer — es la misma regla que `utils/finalidad.js`.
//
// ⚠️ Y NO toca la finalidad. Que un gasto sea una suscripción no lo hace Ocio:
// Netflix es Ocio, Google Workspace para trabajar es Trabajo e internet es
// Necesario, y los tres son suscripciones. La categoría puede ayudar a
// sugerir; no puede imponer.
import { RECURRENCIAS, seRepite, normalizarRecurrencia } from '../data/recurrencia'
import { nombreDeContraparte } from './nombreMovimiento' // v2.832.0

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100

/** Sin acentos, sin mayúsculas y sin la basura del resumen del banco. */
export const claveComercio = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/^(mercadopago|merpago|mercado pago|dlo|pedidosya|cp)\s*\*?\s*/i, '')
  .replace(/[*_.]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const TIPOS_GASTO = ['pago_qr', 'pago_debito', 'pago_tarjeta', 'pago_efectivo', 'transferencia_enviada']

/**
 * ¿A este movimiento le corresponde la pregunta?
 *
 * Los mismos que contestan la finalidad: un ingreso, un traspaso entre cuentas
 * propias, una recarga o un ajuste no "se repiten" en el sentido que interesa.
 */
export function pideRecurrencia(c) {
  if (!c) return false
  if (c.interna || c.rendimiento || c.ajuste_saldo || c.recarga_id) return false
  return TIPOS_GASTO.includes(c.tipo)
}

/** El nombre con el que se muestra un movimiento (sin importar de dónde venga). */
const nombreDe = nombreDeContraparte // v2.832.0: la regla común

// ─── v2.576.0: EL HISTORIAL APRENDE CONTEXTO, NO COMERCIO ───────────────────
//
// "Incorrecto: Herrera Fiambrería = Variable.
//  Correcto: compras similares a 'sánguche/comida fuera de casa' en Herrera
//  Fiambrería → Variable."
//
// Un comercio puede tener varios usos: en la misma fiambrería se compra el
// sánguche del almuerzo, el fiambre de la semana y un chocolate. Que las tres
// compartan el nombre del local no las hace la misma clase de gasto, y aprender
// "Herrera = Ocio" es aprender lo que NO se repite.
//
// La similitud se mide con las palabras con contenido que comparten los dos
// conceptos. No hace falta un modelo: "SANGUCHE DE BONDIOLA" y "SANGUCHE PARA
// ALMUERZO" comparten `sanguche`, y "CHOCOLATE" no comparte nada con ninguna de
// las dos. Además es EXPLICABLE —se puede decir cuál fue la palabra— y una
// sugerencia que no se puede explicar no se puede corregir.
const VACIAS = new Set([
  'para', 'por', 'con', 'sin', 'del', 'las', 'los', 'una', 'unos', 'unas',
  'que', 'como', 'este', 'esta', 'esto', 'pago', 'compra', 'gasto', 'varios',
  'varias', 'cosas', 'algo', 'mas', 'menos', 'cada',
])

/** Las palabras con contenido de un texto: 4+ letras y que digan algo. */
export function palabrasClave(texto) {
  return [...new Set(String(texto || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 4 && !VACIAS.has(w)))]
}

/**
 * ¿Estos dos conceptos hablan de lo mismo?
 *
 * @returns la palabra compartida (para poder decirla), o null.
 */
export function conceptoParecido(a, b) {
  const pa = palabrasClave(a)
  if (!pa.length) return null
  const pb = new Set(palabrasClave(b))
  return pa.find(w => pb.has(w)) || null
}

/**
 * LO QUE YA SABEMOS DE ESTE COMERCIO.
 *
 * @returns {
 *   veces,          cuántos movimientos hay de ese comercio
 *   meses,          en cuántos MESES distintos apareció
 *   recurrencia,    la que más veces elegiste (o null)
 *   vecesRecurrencia,
 *   finalidad,      la que más veces elegiste (o null)
 *   vecesFinalidad,
 *   automatico,     si alguno salió por débito automático
 *   ultimoMonto,
 * }
 */
export function recordarDelComercio(comprobantes = [], comercio,
                                    { excluirId = null, concepto = '' } = {}) {
  const clave = claveComercio(comercio)
  const vacio = { veces: 0, meses: 0, recurrencia: null, vecesRecurrencia: 0,
                  finalidad: null, vecesFinalidad: 0, automatico: false, ultimoMonto: 0,
                  contexto: null }
  if (!clave) return vacio

  const propios = (comprobantes || []).filter(c =>
    c && c.id !== excluirId && pideRecurrencia(c) && claveComercio(nombreDe(c)) === clave)
  if (propios.length === 0) return vacio

  const masVotada = (campo) => {
    const cuenta = {}
    propios.forEach(c => { if (c[campo]) cuenta[c[campo]] = (cuenta[c[campo]] || 0) + 1 })
    const [id, veces] = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0] || []
    return { id: id || null, veces: veces || 0 }
  }
  const rec = masVotada('recurrencia')
  const fin = masVotada('finalidad')
  const porFecha = [...propios].sort((a, b) =>
    String(a.fecha || '').localeCompare(String(b.fecha || '')))

  // ⚠️ v2.576.0: la memoria DEL MISMO USO, no la del local entero.
  //
  // De las compras de este comercio, las que hablan de lo mismo que la que se
  // está cargando. Si hay al menos una, esa memoria vale mucho más que el
  // promedio del local — y viene con la palabra que las emparentó, para poder
  // explicarlo ("las dos dicen sanguche").
  let contexto = null
  if (concepto) {
    const parecidos = []
    propios.forEach(c => {
      const palabra = conceptoParecido(concepto, c.concepto)
      if (palabra) parecidos.push({ c, palabra })
    })
    if (parecidos.length) {
      const cuenta = {}
      parecidos.forEach(({ c }) => {
        if (c.finalidad) cuenta[c.finalidad] = (cuenta[c.finalidad] || 0) + 1
      })
      const [id, veces] = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0] || []
      contexto = {
        veces: parecidos.length,
        finalidad: id || null,
        vecesFinalidad: veces || 0,
        palabra: parecidos[0].palabra,
        ejemplo: String(parecidos[0].c.concepto || ''),
      }
    }
  }

  return {
    veces: propios.length,
    meses: new Set(propios.map(c => String(c.fecha || '').slice(0, 7)).filter(Boolean)).size,
    recurrencia: rec.id, vecesRecurrencia: rec.veces,
    finalidad: fin.id, vecesFinalidad: fin.veces,
    automatico: propios.some(c => c.debito_automatico === true),
    ultimoMonto: num(porFecha[porFecha.length - 1]?.monto),
    contexto,
    // v2.578.0: la evidencia de que se repite DE VERDAD, no solo de que aparece
    patron: patronDeRepeticion(propios),
  }
}

// ─── v2.578.0: REPETIRSE NO ES APARECER VARIAS VECES ────────────────────────
//
// Del pedido, §16: "No considerar que un movimiento es recurrente simplemente
// porque el comercio aparece varias veces. Debe existir evidencia de repetición
// temporal, periodicidad, concepto similar, importe similar, patrón
// consistente."
//
// Antes alcanzaba con `memoria.meses >= 3` para decir "recurrente" con
// confianza ALTA. Con eso, una fiambrería donde comprás seguido queda marcada
// como gasto de todos los meses — y Netflix y la fiambrería quedan iguales,
// cuando son justamente el ejemplo de lo contrario.
//
// Lo que distingue a Netflix no es aparecer seguido: es aparecer SIEMPRE IGUAL.
// Mismo importe, mismo intervalo, mismo concepto. Eso se puede medir.
const diasEntre = (a, b) =>
  Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000)

/** Cuánto se desvían unos números de su promedio, en proporción (0 = idénticos). */
function dispersion(nums) {
  const xs = nums.filter(n => Number.isFinite(n) && n > 0)
  if (xs.length < 2) return null
  const media = xs.reduce((a, b) => a + b, 0) / xs.length
  if (!(media > 0)) return null
  const varianza = xs.reduce((a, b) => a + (b - media) ** 2, 0) / xs.length
  return Math.sqrt(varianza) / media
}

/**
 * ⚠️ LAS SEÑALES DE QUE ALGO SE REPITE DE VERDAD.
 *
 * Tres, independientes, y se cuentan:
 *   · periodico  los intervalos entre apariciones se parecen entre sí
 *   · montoIgual los importes se parecen entre sí
 *   · mismoTema  los conceptos hablan de lo mismo
 *
 * Con 2 o 3 es un hábito. Con 1 es una casualidad con buena cara. Con 0 son
 * compras sueltas en un lugar al que vas seguido, que es otra cosa.
 */
export function patronDeRepeticion(movs = []) {
  const ordenados = [...movs]
    .filter(c => c?.fecha)
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
  const meses = new Set(ordenados.map(c => String(c.fecha).slice(0, 7))).size

  if (ordenados.length < 3) {
    return { señales: 0, periodico: false, montoIgual: false, mismoTema: false,
             meses, apariciones: ordenados.length, intervalo: null }
  }

  const intervalos = ordenados.slice(1).map((c, i) => diasEntre(ordenados[i].fecha, c.fecha))
  const dispIntervalo = dispersion(intervalos)
  const intervalo = Math.round(intervalos.reduce((a, b) => a + b, 0) / intervalos.length)
  // Un 35% de desvío deja pasar "todos los meses" (28 a 31 días) y un pago que
  // se atrasó una semana, sin dejar pasar 3, 40 y 90 días.
  const periodico = dispIntervalo !== null && dispIntervalo <= 0.35 && intervalo >= 5

  const dispMonto = dispersion(ordenados.map(c => Number(c.monto) || 0))
  const montoIgual = dispMonto !== null && dispMonto <= 0.2

  // La mayoría de los conceptos comparte alguna palabra con el primero.
  const base = ordenados[0].concepto
  const parecidos = ordenados.slice(1).filter(c => conceptoParecido(base, c.concepto)).length
  const mismoTema = !!base && parecidos >= Math.ceil((ordenados.length - 1) / 2)

  return {
    señales: [periodico, montoIgual, mismoTema].filter(Boolean).length,
    periodico, montoIgual, mismoTema,
    meses, apariciones: ordenados.length, intervalo,
  }
}

// Suscripciones y servicios que se reconocen por el nombre. ⚠️ Solo dicen que
// el gasto SE REPITE — no dicen para qué es. Netflix y Google Workspace están
// los dos acá y tienen finalidades distintas.
const SUSCRIPCIONES = /(netflix|spotify|youtube ?premium|disney|hbo|max\b|prime video|amazon prime|meli\+|meli ?mas|mercado ?libre ?nivel|apple ?(music|tv|one|icloud)|icloud|google (one|workspace|storage)|dropbox|office ?365|microsoft ?365|adobe|canva|chatgpt|openai|claude|gym|gimnasio|smartfit|megatlon)/i
const SERVICIOS = /(internet|fibertel|flow|telecentro|movistar|personal|claro|tuenti|edenor|edesur|edet|edesa|metrogas|camuzzi|aysa|osde|swiss ?medical|galeno|sancor ?salud|seguro|prevencion|alquiler|expensas|colegio|cuota ?escolar)/i

/**
 * ¿ESTE GASTO SE REPITE? La propuesta, con su motivo.
 *
 * El orden importa y es a propósito:
 *   1. lo que VOS ya decidiste para ese comercio (el aprendizaje manda);
 *   2. el débito automático, que es un hecho, no una pista;
 *   3. el historial: si aparece en varios meses distintos, se repite;
 *   4. el nombre, si es una suscripción o un servicio conocido;
 *   5. si nada de eso, no inventa: lo dice.
 *
 * @param comercio      el nombre del comercio / receptor
 * @param comprobantes  todos los movimientos (para el historial)
 * @param debitoAutomatico  si este movimiento sale por débito automático
 * @param servicio      si viene de un servicio del hogar (se repite por definición)
 */
export function sugerirRecurrencia({
  comercio = '', concepto = '', comprobantes = [], debitoAutomatico = false,
  servicio = null, excluirId = null,
} = {}) {
  const memoria = recordarDelComercio(comprobantes, comercio, { excluirId })

  if (memoria.recurrencia && memoria.vecesRecurrencia >= 2) {
    return {
      id: normalizarRecurrencia(memoria.recurrencia), confianza: 'alta', aprendido: true,
      motivo: `Lo marcaste así ${memoria.vecesRecurrencia} veces en este comercio.`,
    }
  }
  // ⚠️ v2.547.0: el débito automático dice que el gasto VUELVE —nadie pone en
  // automático algo que pasa una vez—, pero la propuesta es "recurrente", no
  // "automático": cómo se cobra es otra pregunta y tiene su propio control.
  // ⚠️ v2.547.0: el débito automático dice que el gasto VUELVE —nadie pone en
  // automático algo que pasa una vez—, pero la propuesta es un COMPORTAMIENTO:
  // cómo se cobra es otra pregunta y tiene su propio control.
  // v2.580.0: y lo que se debita solo vuelve con un ciclo fijo, que es
  // exactamente PERIÓDICO. Antes decía "recurrente", que ahora significa otra
  // cosa: aparece seguido, sin ritmo.
  if (debitoAutomatico || memoria.automatico) {
    return {
      id: 'periodico', confianza: 'alta', aprendido: false,
      motivo: debitoAutomatico
        ? 'Sale por débito automático: vuelve solo, en un ciclo fijo.'
        : 'Otras veces este gasto salió por débito automático, así que vuelve en un ciclo fijo.',
    }
  }
  if (servicio) {
    return {
      id: 'periodico', confianza: 'alta', aprendido: false,
      motivo: `Es el pago de un servicio del hogar (${servicio.nombre || 'servicio'}), y esos vuelven en un ciclo previsible.`,
    }
  }
  if (memoria.recurrencia && memoria.vecesRecurrencia === 1) {
    return {
      id: normalizarRecurrencia(memoria.recurrencia), confianza: 'media', aprendido: true,
      motivo: 'La vez anterior lo marcaste así en este comercio.',
    }
  }
  // ⚠️ v2.580.0: LA EVIDENCIA SEPARA PERIÓDICO DE RECURRENTE.
  //
  // La v2.578.0 usaba estas tres señales para separar RECURRENTE de ÚNICO, y
  // con eso la fiambrería donde comprás seguido quedaba "única". Estaba mal
  // puesta la línea: aparecer seguido SÍ es recurrente —el importe, la fecha y
  // el intervalo pueden cambiar y sigue siendo un gasto habitual—. Lo que la
  // evidencia distingue es otra cosa:
  //
  //   📅 PERIÓDICO   vuelve con un ritmo previsible (el colegio, el seguro)
  //   🔄 RECURRENTE  aparece seguido, sin ritmo (el súper, la fiambrería)
  //
  // El trabajo de medir el patrón no se tira: se movió una raya más arriba,
  // que es donde de verdad corta.
  const p = memoria.patron || { señales: 0 }
  if (memoria.meses >= 3 && p.señales >= 2 && p.periodico) {
    const dice = [
      `vuelve cada ${p.intervalo} días`,
      p.montoIgual && 'por un importe parecido',
      p.mismoTema  && 'y siempre por lo mismo',
    ].filter(Boolean).join(', ')
    return {
      id: 'periodico', confianza: 'alta', aprendido: false,
      motivo: `Apareció ${p.apariciones} veces en ${memoria.meses} meses: ${dice}.`,
    }
  }
  if (memoria.meses >= 3) {
    return {
      id: 'recurrente', confianza: 'alta', aprendido: false,
      motivo: `Apareció ${p.apariciones || memoria.veces} veces en ${memoria.meses} meses. `
            + 'No siempre por lo mismo ni con un ritmo fijo, pero es un gasto que aparece seguido.',
    }
  }
  const texto = `${comercio} ${concepto}`
  if (SUSCRIPCIONES.test(texto)) {
    return {
      id: 'periodico', confianza: 'media', aprendido: false,
      motivo: 'Parece una suscripción, y esas se cobran en un ciclo fijo. Ojo: que sea suscripción no dice para qué es — la finalidad la elegís vos.',
    }
  }
  if (SERVICIOS.test(texto)) {
    return {
      id: 'periodico', confianza: 'media', aprendido: false,
      motivo: 'Parece un servicio o una cuota, y esos vuelven en un ciclo previsible.',
    }
  }
  if (memoria.meses === 2) {
    return {
      id: 'recurrente', confianza: 'media', aprendido: false,
      motivo: 'Ya apareció en dos meses distintos. Con uno más, seguro que se repite.',
    }
  }
  return {
    id: null, confianza: null, aprendido: false,
    motivo: memoria.veces > 0
      ? 'Es la primera vez que aparece en este mes; todavía no hay con qué decir si se repite.'
      : 'No hay historial de este comercio todavía.',
  }
}

/**
 * v2.547.0: ¿ESTE GASTO SE COBRA SOLO?
 *
 * Es la otra pregunta, y va aparte a propósito: recurrencia = cada cuánto
 * vuelve; débito automático = cómo se cobra. Internet y MELI+ son los dos
 * recurrentes y solo uno se debita.
 *
 * @returns { si, motivo } — `si` es la propuesta, nunca la decisión
 */
export function sugerirDebitoAutomatico({
  comercio = '', concepto = '', comprobantes = [], servicio = null, excluirId = null,
} = {}) {
  const memoria = recordarDelComercio(comprobantes, comercio, { excluirId })
  if (memoria.automatico) {
    return { si: true, motivo: `Otras veces este gasto en ${comercio} salió por débito automático.` }
  }
  if (servicio?.debitoAutomatico === true) {
    return { si: true, motivo: 'Este servicio del hogar está marcado como débito automático.' }
  }
  if (SUSCRIPCIONES.test(`${comercio} ${concepto}`)) {
    return { si: true, motivo: 'Las suscripciones normalmente se cobran solas todos los meses.' }
  }
  return { si: false, motivo: '' }
}

/**
 * v2.548.0: LOS MISMOS GASTOS, JUNTOS.
 *
 * "En cada categoría, agruparlos en los que son iguales: que me muestre en qué
 * se gastó, bien detallado, y si tienen diferentes nombres que me permita
 * editarlos."
 *
 * Una categoría de 68 movimientos no dice en qué se te fue: dice que hubo 68
 * movimientos. Juntando los del mismo comercio aparece la respuesta —"Mostaza,
 * 5 veces, $128.000"— y aparece también el problema de fondo: el mismo lugar
 * escrito de tres formas ("Mostaza", "MOSTAZA", "MERPAGO*MOSTAZA"), que es por
 * lo que las estadísticas nunca terminan de cerrar.
 *
 * Agrupa con `claveComercio`, que ya sabe sacar el "MERPAGO*" y las mayúsculas.
 * `nombres` trae las formas distintas que encontró, para poder ofrecer
 * unificarlas.
 *
 * @returns [{ clave, nombre, nombres, cant, total, promedio, movs }] por plata
 */
export function agruparPorComercio(movs = []) {
  const acc = new Map()
  ;(movs || []).forEach(m => {
    const texto = nombreDeContraparte(m) || 'Sin nombre' // v2.832.0: la regla común
    const clave = claveComercio(texto) || 'sin-nombre'
    if (!acc.has(clave)) acc.set(clave, { clave, nombres: new Map(), total: 0, movs: [] })
    const g = acc.get(clave)
    g.nombres.set(texto, (g.nombres.get(texto) || 0) + 1)
    g.total += Math.abs(Number(m?._valor ?? m?.monto) || 0)
    g.movs.push(m)
  })
  return [...acc.values()].map(g => {
    // El nombre que se muestra es el que más veces escribiste; a igual
    // cantidad, el más largo, que suele ser el más informativo.
    const nombres = [...g.nombres.entries()]
      .map(([texto, cant]) => ({ texto, cant }))
      .sort((a, b) => b.cant - a.cant || b.texto.length - a.texto.length)
    const cant = g.movs.length
    return {
      clave: g.clave,
      nombre: nombres[0]?.texto || 'Sin nombre',
      nombres,
      cant,
      total: r2(g.total),
      promedio: cant ? r2(g.total / cant) : 0,
      movs: [...g.movs].sort((a, b) =>
        Math.abs(Number(b._valor ?? b.monto) || 0) - Math.abs(Number(a._valor ?? a.monto) || 0)),
    }
  }).sort((a, b) => b.total - a.total)
}

// ─────────────────────────────────────────────────────────────────────────────
// EL ANÁLISIS
// ─────────────────────────────────────────────────────────────────────────────

const mesDe = (c) => String(c?.fecha || '').slice(0, 7)

/**
 * LO QUE SE REPITE TODOS LOS MESES, y de qué finalidad es.
 *
 * ⚠️ NO SUMAR DOS VECES: una compra en cuotas ya está contada en el compromiso
 * de tarjetas —de a una cuota por mes—, así que un gasto recurrente pagado en
 * varias cuotas se deja afuera de acá. Contarlo en los dos lados sería contar
 * la misma plata dos veces, que es justo lo que este modelo viene a evitar.
 *
 * @returns { total, cantidad, porFinalidad: { [id]: { total, cantidad } },
 *            automatico: { total, cantidad }, items }
 */
export function gastosRecurrentes(comprobantes = [], mes) {
  const items = (comprobantes || []).filter(c => {
    if (!pideRecurrencia(c) || !seRepite(c.recurrencia)) return false
    if (mes && mesDe(c) !== mes) return false
    // La cuota de una compra financiada vive en el compromiso de tarjetas
    if (c.tipo === 'pago_tarjeta' && num(c.cuotas) > 1) return false
    return true
  })
  const porFinalidad = {}
  let automatico = { total: 0, cantidad: 0 }
  items.forEach(c => {
    const f = c.finalidad || 'otro'
    if (!porFinalidad[f]) porFinalidad[f] = { total: 0, cantidad: 0 }
    porFinalidad[f].total += num(c.monto)
    porFinalidad[f].cantidad += 1
    // ⚠️ v2.547.0: automático = cómo se COBRA (`debito_automatico`), no el
    // comportamiento. Antes se leía de la recurrencia y eran dos cosas.
    if (c.debito_automatico === true) {
      automatico = { total: automatico.total + num(c.monto), cantidad: automatico.cantidad + 1 }
    }
  })
  Object.values(porFinalidad).forEach(v => { v.total = r2(v.total) })
  return {
    total: r2(items.reduce((s, c) => s + num(c.monto), 0)),
    cantidad: items.length,
    porFinalidad,
    automatico: { total: r2(automatico.total), cantidad: automatico.cantidad },
    items,
  }
}

/**
 * EL COMPROMISO DEL MES: cuánta plata ya está gastada antes de gastar.
 *
 * Son dos cosas que no se mezclan y por eso se devuelven separadas:
 *
 *   recurrente   se repite todos los meses, pero NO es deuda. Si lo dás de
 *                baja, deja de salir.
 *   cuotas       ya generó una obligación: exista o no exista este mes, se
 *                paga igual.
 *
 * `automatico` es un SUBCONJUNTO de `recurrente` (los que salen solos), no un
 * tercer sumando: sumarlo aparte contaría MELI+ dos veces.
 *
 * @param cuotasDelMes  lo que ya calcula `compromisoDelMes` de tarjetas
 */
export function compromisoMensual(comprobantes = [], mes, cuotasDelMes = 0) {
  const rec = gastosRecurrentes(comprobantes, mes)
  const cuotas = r2(cuotasDelMes)
  const total = r2(rec.total + cuotas)
  return {
    total,
    recurrente: rec.total,
    cuotas,
    automatico: rec.automatico.total,   // ⚠️ ya está adentro de `recurrente`
    // (los que se cobran solos, que son un SUBCONJUNTO de los recurrentes)
    porFinalidad: rec.porFinalidad,
    cantidad: rec.cantidad,
    // Cuánto del compromiso es cosas que se podrían dar de baja
    ocioRecurrente: r2(rec.porFinalidad.ocio?.total || 0),
    pctCuotas: total > 0 ? Math.round((cuotas / total) * 100) : 0,
  }
}

/** Todas las recurrencias, para las pantallas que las listan. */
export const TODAS = RECURRENCIAS
