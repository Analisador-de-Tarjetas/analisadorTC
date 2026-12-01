// src/utils/financiacionTarjeta.js
//
// v2.393.0: ¿y si este mes pago solo el mínimo?
//
// La app ya sabía el total del resumen y podía guardar el pago mínimo, pero el
// mínimo a secas es un número tramposo: es la cuota más chica que el banco te
// acepta, no lo que te conviene pagar. Lo que falta al lado es EL PRECIO de
// elegirlo — el interés que te van a cobrar el mes que viene por lo que dejaste
// financiado. Sin ese número, "pagá el mínimo" parece la opción barata.
//
// Los datos salen del resumen (los lee la IA en `financiacion`) y se guardan en
// la tarjeta por mes, igual que el pago mínimo. Si el resumen no los trae, acá
// no se inventa nada: se devuelve null y la pantalla lo dice.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

// ── Dónde vive en la cuenta ────────────────────────────────────────────────
// tarjeta.financiacionPorMes = { '2026-08': { minimo, saldoFinanciado, tna, tem, tea, cft, tnaPunitoria, interes } }

export const financiacionDe = (t, mesKey) => t?.financiacionPorMes?.[mesKey] || null

/**
 * Normaliza lo que devolvió la IA a la forma que guardamos.
 * Devuelve null si el resumen no trajo NADA aprovechable: guardar un objeto
 * vacío haría que la pantalla muestre "hay datos" cuando no los hay.
 */
export function datosDeFinanciacion(analisis) {
  const f = analisis?.financiacion || {}
  const out = {
    minimo:          num(f.pago_minimo) || num(analisis?.pago_minimo),
    saldoFinanciado: num(f.saldo_financiado),
    // v2.504.0: CUÁNDO SALE LA PLATA. El resumen trae dos fechas y no siempre
    // coinciden: el vencimiento es hasta cuándo podés pagar sin intereses, y la
    // fecha de cobro es el día en que el banco DEBITA de la cuenta. Con débito
    // automático adherido esa segunda es la que importa — es el día en que, si
    // no está toda la plata, te sacan el mínimo.
    fechaDebito:      analisis?.fecha_debito || '',
    vencimiento:      analisis?.vencimiento || '',
    debitoAutomatico: analisis?.debito_automatico || null,
    tna:             num(f.tna_compensatoria),
    tem:             num(f.tem_compensatoria),
    tea:             num(f.tea_compensatoria),
    cft:             num(f.cft_tea),
    tnaPunitoria:    num(f.tna_punitoria),
    interes:         num(f.interes_proximo_resumen),
  }
  // Las fechas no son números: si el resumen solo trajo la fecha de cobro, eso
  // ya es un dato que vale guardar.
  return Object.values(out).some(v => (typeof v === 'number' ? v > 0 : !!v)) ? out : null
}

/**
 * v2.393.0: el mes de resumen al que corresponde un análisis.
 *
 * La app llama "resumen de agosto" al que se PAGA en agosto, así que el ancla
 * buena es el vencimiento. El texto de `periodo` ("junio 2026") es el período
 * liquidado y puede ser el mes anterior, por eso se usa solo si no hay fecha.
 */
export function mesDeResumen(analisis) {
  const v = String(analisis?.vencimiento || '')
  if (/^\d{4}-\d{2}/.test(v)) return v.slice(0, 7)
  const MESES = ['enero','febrero','marzo','abril','mayo','junio',
                 'julio','agosto','septiembre','octubre','noviembre','diciembre']
  const txt = String(analisis?.periodo || '').toLowerCase()
  const i = MESES.findIndex(m => txt.includes(m))
  const anio = (txt.match(/20\d{2}/) || [])[0]
  if (i < 0 || !anio) return null
  return `${anio}-${String(i + 1).padStart(2, '0')}`
}

/**
 * La tasa efectiva MENSUAL, en tanto por uno, salga de donde salga.
 *
 * Se prefiere la TEM si el resumen la trae (es la que el banco aplica tal cual);
 * si no, la TNA se divide por 12 —así la definen las tasas nominales— y recién
 * al final se cae a la TEA, que hay que desanualizar de verdad.
 */
export function tasaMensualDe(fin) {
  if (!fin) return 0
  if (num(fin.tem) > 0) return num(fin.tem) / 100
  if (num(fin.tna) > 0) return num(fin.tna) / 100 / 12
  if (num(fin.tea) > 0) return Math.pow(1 + num(fin.tea) / 100, 1 / 12) - 1
  return 0
}

/**
 * Qué te sale pagar el mínimo en vez del total.
 *
 * financiado = lo que dejás sin pagar. Sobre eso corre el interés compensatorio
 * y, arriba del interés, el IVA del 21% que el banco te suma en el resumen
 * siguiente. El punitorio NO entra: ese se cobra por pagar TARDE, y pagar el
 * mínimo en fecha no es pagar tarde.
 *
 * Devuelve null si no hay tasa: sin tasa no hay costo que mostrar, y un cero
 * mentiría diciendo que financiar es gratis.
 */
export function costoDelMinimo({ total, minimo, fin }) {
  const t = num(total), m = num(minimo)
  if (t <= 0 || m <= 0 || m >= t) return null
  const financiado = r2(t - m)
  // Si el resumen ya dice el interés, ese manda: es el número del banco.
  const tasa = tasaMensualDe(fin)
  const interes = num(fin?.interes) > 0 ? num(fin.interes) : r2(financiado * tasa)
  if (interes <= 0) return { financiado, interes: 0, iva: 0, costo: 0, tasa: 0, sinTasa: true }
  const iva = r2(interes * 0.21)
  return {
    financiado,
    interes: r2(interes),
    iva,
    costo: r2(interes + iva),
    tasa,
    // Cuánto representa el costo sobre lo que financiaste, ya con IVA. Es el
    // número con el que se compara contra cualquier otra forma de conseguir
    // esa plata (un préstamo, adelantar un plan, no comprar).
    pctMensual: financiado > 0 ? r2(((interes + iva) / financiado) * 100) : 0,
    sinTasa: false,
  }
}
