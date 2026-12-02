// src/utils/lectorResumen/generico.js
// Analisador: el lector GENÉRICO de resúmenes de tarjeta, sin IA.
//
// Arma el mismo "análisis" que en el Gestor armaba la IA (api/extract.js, PROMPT_ANALISIS),
// así el importador y la conciliación del Gestor (ModalImportarCuotas) se usan sin cambios.
//
// Qué reconoce: lo que casi todos los resúmenes argentinos tienen en común —un renglón por
// movimiento que EMPIEZA con la fecha, el comercio, a veces la cuota ("C.03/06", "03/06") y el
// importe a la derecha con coma decimal—. Los lectores afinados por banco (./bancos/) van antes
// que este y lo pisan cuando reconocen el resumen.
//
// Reglas que se traen del prompt del Gestor, porque son las trampas de siempre:
//   · Se transcribe, no se estima: un renglón que no se entiende NO se inventa, se cuenta aparte.
//   · El importe que se cobra es el de MÁS A LA DERECHA (el de la izquierda puede ser una base
//     de cálculo: "DB IVA 21%  7.343,85  1.542,21" → 1.542,21).
//   · Un importe con signo menos es un crédito o devolución, no un consumo.
//   · Los pagos del resumen no son devoluciones.

import { leerMonto, montosDelRenglon, fechaAlPrincipio, fechaEn, cuotaDelRenglon } from './numeros'

const RE_PAGO = /\b(SU PAGO|PAGO EN PESOS|PAGO EN DOLARES|PAGO RECIBIDO|PAGO REALIZADO|PAGO TARJETA|PAGO\s*$|^PAGO\b)/i
const RE_CARGO = /\b(INTERES|INTERESES|INT\.|IVA|I\.V\.A|IMPUESTO|IMP\.|SELLOS|PERCEP|PERC\.|COMISION|COM\.|SEGURO|CARGO|CARGOS|DB\.?\s?RG|IIBB|ING\.?\s?BRUTOS|PUNIT|MANTENIMIENTO|RENOVACION|ADMINISTRACION|DEB\.?\s?FIS)/i
const RE_CABECERA = /\b(TOTAL|SALDO|PAGO M[IÍ]NIMO|L[IÍ]MITE|DISPONIBLE|T\.?N\.?A|T\.?E\.?M|T\.?E\.?A|C\.?F\.?T|TASA|VENCIMIENTO|CIERRE|SUBTOTAL)\b/i
const RE_USD = /\b(U\$S|USD|U\$D|DOLAR|DÓLAR)\b/i

const BANCOS = [
  ['NARANJA', 'Naranja X'], ['NACION', 'Banco Nación'], ['NACIÓN', 'Banco Nación'], ['GALICIA', 'Galicia'],
  ['SANTANDER', 'Santander'], ['BBVA', 'BBVA'], ['MACRO', 'Macro'], ['ICBC', 'ICBC'], ['PROVINCIA', 'Banco Provincia'],
  ['CIUDAD', 'Banco Ciudad'], ['HSBC', 'HSBC'], ['PATAGONIA', 'Patagonia'], ['SUPERVIELLE', 'Supervielle'],
  ['BRUBANK', 'Brubank'], ['CREDICOOP', 'Credicoop'], ['COMAFI', 'Comafi'], ['HIPOTECARIO', 'Hipotecario'],
]
const MARCAS = [['MASTERCARD', 'Mastercard'], ['VISA', 'Visa'], ['AMERICAN EXPRESS', 'American Express'], ['AMEX', 'American Express'], ['CABAL', 'Cabal']]
const NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const r2 = (n) => Math.round(n * 100) / 100

function primerMontoTrasRotulo(lineas, re) {
  for (let i = 0; i < lineas.length; i++) {
    if (!re.test(lineas[i])) continue
    const resto = lineas[i].slice(lineas[i].search(re))   // lo que viene DESPUÉS del rótulo
    const ms = montosDelRenglon(resto)
    if (ms.length) return ms[0].negativo ? -ms[0].monto : ms[0].monto
    const sig = montosDelRenglon(lineas[i + 1] || '')
    if (sig.length) return sig[0].negativo ? -sig[0].monto : sig[0].monto
  }
  return null
}
function fechaTrasRotulo(lineas, re, excluir = null) {
  for (let i = 0; i < lineas.length; i++) {
    if (!re.test(lineas[i]) || (excluir && excluir.test(lineas[i]))) continue
    const f = fechaEn(lineas[i].slice(lineas[i].search(re))) || fechaEn(lineas[i + 1] || '')
    if (f) return f
  }
  return null
}
function limpiarComercio(t) {
  return String(t)
    .replace(/\b\d{6,}\b/g, ' ')          // nros de comprobante / cupón
    .replace(/\*+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function detectarEntidad(texto) {
  const T = String(texto).toUpperCase()
  const banco = BANCOS.find(([k]) => T.includes(k))?.[1] || null
  const marca = MARCAS.find(([k]) => T.includes(k))?.[1] || null
  return [marca, banco].filter(Boolean).join(' ') || null
}

/**
 * @returns {{ analisis, verificacion, avisos, sinLeer }}
 *  - analisis: el formato del Gestor (consumos_un_pago, cuotas_activas, cargos_financieros…)
 *  - verificacion: { consumos, esperado, diferencia, cierra } — ¿los renglones dan el total?
 *  - sinLeer: renglones con fecha e importe que no se pudieron clasificar (para mostrarlos)
 */
export function leerGenerico(texto, { anio = null } = {}) {
  const lineas = String(texto || '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const avisos = []

  const vencimiento = fechaTrasRotulo(lineas, /VENCIMIENTO|VTO\.?/i, /PR[OÓ]X|ANTERIOR/i)
  const cierre = fechaTrasRotulo(lineas, /CIERRE/i, /PR[OÓ]X|ANTERIOR/i)
  const anioBase = anio || Number((cierre || vencimiento || '').slice(0, 4)) || new Date().getFullYear()

  const total_resumen = primerMontoTrasRotulo(lineas, /TOTAL A PAGAR|SALDO ACTUAL|SALDO A PAGAR|TOTAL ACTUAL/i)
  const pago_minimo = primerMontoTrasRotulo(lineas, /PAGO M[IÍ]NIMO/i)
  // Cada banco lo llama distinto: "Saldo anterior", "Saldo del resumen anterior", "Saldo pendiente
  // del período anterior", "Resumen anterior"…
  const saldo_anterior = primerMontoTrasRotulo(lineas,
    /SALDO\s+(DEL\s+)?(RESUMEN\s+|PER[IÍ]ODO\s+|MES\s+)?ANTERIOR|SALDO\s+PENDIENTE|RESUMEN\s+ANTERIOR|SALDO\s+DEUDOR\s+ANTERIOR/i)

  const consumos_un_pago = [], cuotas_activas = [], cargos_financieros = [], creditos_devoluciones = [], sinLeer = []
  let pagos = 0, enDolares = 0

  for (const linea of lineas) {
    const f = fechaAlPrincipio(linea, anioBase)
    const resto = f ? linea.slice(f.largo) : linea
    const montos = montosDelRenglon(resto)
    if (!montos.length) continue
    // Sin fecha: solo se aceptan cargos (impuestos e intereses suelen venir sin fecha).
    if (!f && (!RE_CARGO.test(resto) || RE_CABECERA.test(resto))) continue
    if (f && RE_CABECERA.test(resto) && !RE_CARGO.test(resto)) continue

    const importe = montos[montos.length - 1]          // el de más a la derecha
    const antesDelImporte = resto.slice(0, montos[0].pos)
    const cuota = cuotaDelRenglon(antesDelImporte)
    const comercio = limpiarComercio(cuota ? antesDelImporte.replace(cuota.texto, ' ') : antesDelImporte)
    const fecha = f?.iso || null

    if (RE_USD.test(resto)) { enDolares += 1; continue }
    if (RE_PAGO.test(comercio)) { pagos += importe.monto; continue }
    if (!comercio) { sinLeer.push(linea); continue }

    if (importe.negativo) {
      creditos_devoluciones.push({ comercio, monto: importe.monto, fecha,
        cuota_actual: cuota?.actual ?? null, cuotas_totales: cuota?.total ?? null })
    } else if (RE_CARGO.test(comercio)) {
      cargos_financieros.push({ concepto: comercio, monto: importe.monto, fecha })
    } else if (cuota && cuota.total > 1) {
      cuotas_activas.push({ comercio, cuota_actual: cuota.actual, cuotas_totales: cuota.total,
        monto_cuota: importe.monto, restante_estimado: r2(importe.monto * (cuota.total - cuota.actual)), fecha })
    } else {
      consumos_un_pago.push({ comercio, monto: importe.monto, fecha, categoria: 'Otro' })
    }
  }
  if (enDolares) avisos.push(`${enDolares} renglón(es) en dólares no se importan: cargalos a mano en los dólares de la tarjeta.`)

  const suma = (xs, k) => r2(xs.reduce((a, x) => a + (Number(x[k]) || 0), 0))
  const consumos = r2(suma(consumos_un_pago, 'monto') + suma(cuotas_activas, 'monto_cuota')
    + suma(cargos_financieros, 'monto') - suma(creditos_devoluciones, 'monto'))
  // ⚠️ Sin el saldo anterior, el pago solo NO sirve: "0 − pagos" se lee como un saldo a favor
  // del tamaño del pago y el importador espera el doble de consumos (pasó con un resumen de
  // Naranja X). Sin los dos datos, el arrastre queda "sin datos" y no se inventa.
  const hayArrastre = saldo_anterior != null
  if (!hayArrastre && pagos > 0) avisos.push('No encontré el "saldo anterior" del resumen: lo que venía del mes pasado se toma de lo que ya tenés cargado (lo podés corregir en el paso que sigue).')
  const esperado = total_resumen == null ? null
    : hayArrastre ? r2(total_resumen - saldo_anterior + (pagos || 0)) : total_resumen
  let diferencia = esperado == null ? null : r2(esperado - consumos)
  let cierra = diferencia != null && Math.abs(diferencia) <= Math.max(1, Math.abs(esperado) * 0.01)
  // Si con el saldo anterior y los pagos NO cierra, pero los renglones solos YA dan el total, la
  // cuenta está al día y el saldo anterior se leyó mal (pasó con un Visa Banco Nación): se compara
  // contra el total a secas y el arrastre queda en cero (saldo anterior = pagos).
  let alDia = false
  if (!cierra && total_resumen != null && Math.abs(total_resumen - consumos) <= Math.max(1, Math.abs(total_resumen) * 0.01)) {
    alDia = true
    diferencia = r2(total_resumen - consumos)
    cierra = true
  }
  if (total_resumen == null) avisos.push('No encontré el "Total a pagar": revisá los renglones antes de importar.')
  else if (!cierra) avisos.push('Los renglones leídos no dan el total del resumen: puede faltar alguno o haber uno de más.')

  const mesRef = (vencimiento || cierre || '').slice(0, 7)
  const periodo = mesRef ? `${NOMBRE_MES[Number(mesRef.slice(5, 7)) - 1]} ${mesRef.slice(0, 4)}` : null

  const analisis = {
    entidad: detectarEntidad(texto),
    periodo,
    titular: null,
    total_resumen,
    saldo_anterior: alDia ? r2(pagos) : saldo_anterior,
    pagos_del_periodo: alDia ? r2(pagos) : hayArrastre ? r2(pagos) : null,
    pagos_leidos: r2(pagos),
    total_usd: null,
    pago_minimo,
    vencimiento,
    cierre,
    fecha_debito: null,
    debito_automatico: null,
    financiacion: { pago_minimo, saldo_financiado: null, tna_compensatoria: null, tem_compensatoria: null,
      tea_compensatoria: null, cft_tea: null, tna_punitoria: null, interes_proximo_resumen: null },
    cantidad_movimientos: consumos_un_pago.length + cuotas_activas.length,
    gastos_por_categoria: [],
    top_gastos: [...consumos_un_pago].sort((a, b) => b.monto - a.monto).slice(0, 8)
      .map(c => ({ comercio: c.comercio, monto: c.monto, fecha: c.fecha })),
    cuotas_activas,
    consumos_un_pago,
    planes_agrupados: [],
    compromiso_futuro_cuotas: suma(cuotas_activas, 'restante_estimado'),
    gastos_recurrentes: [],
    cargos_financieros,
    creditos_devoluciones,
    total_cargos_financieros: suma(cargos_financieros, 'monto'),
    gastos_hormiga: null,
    analisis_ejecutivo: null,
    alertas: [],
    recomendaciones: [],
    lector: 'generico',
  }
  return { analisis, verificacion: { consumos, esperado: alDia ? total_resumen : esperado, diferencia, cierra }, avisos, sinLeer }
}

export { leerMonto }
