// src/utils/asistente/plataExtra.js
//
// v2.557.0: EL NÚMERO QUE MANDA — ¿CUÁNTA PLATA EXTRA NECESITÉ ESTE MES?
//
// "Qué hacer" ya calculaba el déficit, pero como un PROMEDIO de los últimos
// tres meses cerrados. Eso contesta "cómo venís" y no contesta la pregunta con
// la que uno entra: cuánto me faltó ESTE mes, y si voy mejorando.
//
// Plata extra necesaria = lo que salió menos lo que entró, cuando sale más.
// No es un concepto nuevo: es el déficit, dicho como lo que es — la plata que
// hubo que sacar de algún lado (la tarjeta, casi siempre) para cerrar el mes.
//
// ⚠️ NO SE INVENTA NINGÚN CRITERIO DE PLATA. El +entra / −sale sale de
// `contribucionSobrante` (utils/flujo.js), que es la misma función que usan
// 🧮 Sobrante y el diagnóstico de siempre, y que ya resuelve lo que no hay que
// contar dos veces: las transferencias entre cuentas propias, los pagos de
// resumen (el gasto se contó al comprar), los ajustes de saldo y los
// rendimientos. Acá solo se agrupa por mes.
//
// ⚠️ EL MES EN CURSO ESTÁ A MEDIO ANDAR y se marca como tal. El día 3 cualquiera
// parece un asceta: compararlo contra un mes entero diría "mejoraste" cuando lo
// único que pasó es que el mes no terminó. Por eso la TENDENCIA solo mira meses
// cerrados, y el mes en curso se muestra aparte, avisado.
import { sumarMesesKey as sumarMes } from '../fechasMes' // v2.957.0: la de siempre, no una copia
export { sumarMesesKey as sumarMes } from '../fechasMes'
const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0
const mesDe = (iso) => String(iso || '').slice(0, 7)

/**
 * El mes, en sus tres números.
 *
 * @param opciones.contribucion(c) → +entra / −sale (se inyecta `contribucionSobrante`)
 * @returns {{ mes, entra, sale, neto, extra, excedente, autosuficiente, hayDatos, movimientos }}
 */
export function plataExtraDelMes(comprobantes = [], mes, opciones = {}) {
  const { contribucion = () => 0 } = opciones
  let entra = 0, sale = 0, movimientos = 0
  ;(comprobantes || []).forEach(c => {
    if (mesDe(c?.fecha) !== mes) return
    const v = contribucion(c)
    if (v > 0) { entra = r2(entra + v); movimientos += 1 }
    else if (v < 0) { sale = r2(sale + -v); movimientos += 1 }
  })
  const neto = r2(entra - sale)
  return {
    mes, entra, sale, neto, movimientos,
    // Los dos lados del mismo número, nombrados para no confundirlos nunca:
    extra:     neto < 0 ? r2(-neto) : 0,   // lo que hubo que conseguir
    excedente: neto > 0 ? neto : 0,        // lo que sobró
    autosuficiente: movimientos > 0 && neto >= 0,
    hayDatos: movimientos > 0,
  }
}

/**
 * Los últimos `cuantos` meses, del más viejo al más nuevo, con el mes en curso
 * al final y marcado `enCurso`.
 */
export function serieDePlataExtra(comprobantes = [], mesActual, cuantos = 6, opciones = {}) {
  const claves = Array.from({ length: cuantos }, (_, i) => sumarMes(mesActual, -(cuantos - 1 - i)))
  return claves.map(m => ({
    ...plataExtraDelMes(comprobantes, m, opciones),
    enCurso: m === mesActual,
  }))
}

/**
 * ¿Estoy mejorando o empeorando?
 *
 * ⚠️ Compara solo meses CERRADOS. Con el mes en curso adentro, el día 5 diría
 * siempre "mejoraste muchísimo" — y no mejoró nada: falta el mes.
 *
 * @returns {{ estado: 'mejora'|'empeora'|'estable'|'sin_datos', ... }}
 */
export function tendenciaDePlataExtra(serie = []) {
  const cerrados = serie.filter(m => !m.enCurso && m.hayDatos)
  if (cerrados.length < 2) {
    return { estado: 'sin_datos', variacion: 0, pct: 0, desde: null, hasta: null,
             motivo: cerrados.length === 1
               ? 'Hace falta más de un mes cerrado para saber si mejorás'
               : 'Todavía no hay meses cerrados para comparar' }
  }
  const hasta = cerrados[cerrados.length - 1]
  const desde = cerrados[cerrados.length - 2]
  // La variación es de la NECESIDAD: baja = mejora.
  const variacion = r2(hasta.extra - desde.extra)
  const base = desde.extra
  const pct = base > 0 ? Math.round(Math.abs(variacion / base) * 1000) / 10 : 0
  // Un movimiento de menos del 5% sobre la base no es una tendencia, es ruido.
  const ruido = base > 0 ? Math.abs(variacion) < base * 0.05 : Math.abs(variacion) < 1
  return {
    estado: ruido ? 'estable' : (variacion < 0 ? 'mejora' : 'empeora'),
    variacion: Math.abs(variacion), pct, desde, hasta,
    // Los dos casos que la palabra sola no distingue
    salioDelRojo: desde.extra > 0 && hasta.extra === 0,
    entroEnRojo:  desde.extra === 0 && hasta.extra > 0,
  }
}

/** Los objetivos, en orden. Llegar a cero no es el final. */
const ESCALERA = [
  { id: 'cero',      emoji: '🎯', label: 'Llegar a $0 de plata extra',
    ayuda: 'Que el mes cierre sin tener que sacar plata de ningún lado' },
  { id: 'excedente', emoji: '🟢', label: 'Generar excedente',
    ayuda: 'Que sobre algo todos los meses, aunque sea poco' },
  { id: 'deuda',     emoji: '🏦', label: 'Bajar la deuda',
    ayuda: 'Usar el excedente para deber menos, no para gastar más' },
  { id: 'ahorro',    emoji: '🛟', label: 'Construir ahorro',
    ayuda: 'Un colchón que aguante un mes malo sin volver a la tarjeta' },
]

/**
 * La meta: cuánto falta para $0 de plata extra, y cuál es el objetivo de ahora.
 *
 * @param mes  el resultado de `plataExtraDelMes` del mes que se está mirando
 * @param o.deuda    deuda de tarjetas (para saber si ya toca atacarla)
 * @param o.ahorros  saldo de las cuentas
 */
export function metaDePlataExtra(mes, { deuda = 0, ahorros = 0 } = {}) {
  const necesidad = num(mes?.extra)
  const alcanzada = !!mes?.hayDatos && necesidad === 0
  let objetivo = ESCALERA[0]
  if (alcanzada) {
    if (num(mes.excedente) <= 0)      objetivo = ESCALERA[1]
    else if (num(deuda) > 0)          objetivo = ESCALERA[2]
    else                              objetivo = ESCALERA[3]
  }
  return {
    necesidad, meta: 0, falta: necesidad, alcanzada,
    objetivo,
    // En qué escalón está, para dibujar el progreso
    escalon: ESCALERA.findIndex(e => e.id === objetivo.id),
    total: ESCALERA.length,
    ahorros: num(ahorros),
  }
}

/**
 * POR QUÉ necesitás esa plata: qué pesó más en el mes.
 *
 * No inventa causas: parte lo que SALIÓ en los grupos que ya sabe distinguir la
 * app, usando las funciones que ya existen —se le inyectan— y devuelve cuánto
 * de la necesidad explica cada uno.
 *
 * @param o.grupos  [{ id, label, emoji, total }] ya calculados por quien llama
 */
export function porQueFaltaPlata(mes, grupos = []) {
  const extra = num(mes?.extra)
  const sale = num(mes?.sale)
  if (!(sale > 0)) return { hay: false, partes: [] }
  const partes = grupos
    .filter(g => num(g.total) > 0)
    .sort((a, b) => b.total - a.total)
    .map(g => ({
      ...g,
      total: r2(num(g.total)),
      pctDelGasto: Math.round((num(g.total) / sale) * 1000) / 10,
      // ⚠️ "cubre" no es "es la causa": es cuánto de la necesidad taparía si
      // ese grupo no existiera. Con déficit 0 no tiene sentido y da 0.
      cubreDeLaFalta: extra > 0 ? Math.min(100, Math.round((num(g.total) / extra) * 1000) / 10) : 0,
    }))
  return { hay: partes.length > 0, partes, sale: r2(sale), extra }
}
