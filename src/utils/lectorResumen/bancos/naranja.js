// src/utils/lectorResumen/bancos/naranja.js
// Analisador: el lector de los resúmenes de Naranja X (tarjeta Naranja + NX Visa / NX Master).
//
// La forma del resumen (todo en texto, así lo saca pdf.js):
//   "Tu total a pagar es $2.251.349,20" / "y vence el 10/09/26."
//   "El resumen actual cerró el 27/08." / "El próximo resumen cierra el 27/09," … "y vence el 10/10."
//   "Del mes pasado: Tu cuenta está al día."             → sin arrastre: el total = los renglones
//   renglón:  FECHA  TARJETA  CUPON  DETALLE  [^ (F01)]  CUOTA/PLAN  $  [U$S]
//      "14/03/26 Naranja X 8775 CETROGAR 06/12 4.333,25"           → cuota 6 de 12
//      "25/07/26 NX Visa 425299 PAGO TIC 01 52.250,00"             → 1 pago
//      "01/08/26 Naranja X 3010 CHECK POINT Zeta 11.000,00"        → Plan Z (compras agrupadas)
//      "10/01/26 Naranja X 928048 OPCION ELEGIDA ENE/26 -PAGO DIGI ^ (F01) 09/09 162.374,35" → Pago FLEX
//      "27/08/26 *INTERES POR MORA CONSUMOS EN PESOS 73.567,37"    → cargo (los del banco van con *)
//   "Otros cargos:" — IVA (en DOS renglones: "IVA Operaciones…" y "(Base Imponible $X) importe") y Sellos
//   "Pago del resumen anterior" — "23/08/26 PAGO EN PESOS 2.088.144,00" → pago, no consumo
//   "Compra: $7.687.425." → límite de compra
//
// Devuelve lo mismo que leerGenerico, más `tarjeta` (banco, cierre, vencimiento, límite) para
// poder CREAR la tarjeta desde el PDF.

import { leerMonto, montosDelRenglon } from '../numeros'

const NOMBRE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const r2 = (n) => Math.round(n * 100) / 100
const iso = (d, m, a) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const anio4 = (a) => (Number(a) < 100 ? 2000 + Number(a) : Number(a))

const RE_RENGLON = /^(\d{2})\/(\d{2})\/(\d{2,4})\s+(?:(Naranja X|NX Visa|NX Master(?:card)?|NX Amex)\s+(\d+)\s+)?(.+?)\s+(?:\^\s*\(F\d+\)\s+)?(?:(\d{2}\/\d{2}|\d{2}|Zeta)\s+)?(-?\(?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}\)?-?)(?:\s+(-?\d{1,3}(?:\.\d{3})*,\d{2}-?))?$/i
const RE_PAGO = /\b(SU PAGO|PAGO EN PESOS|PAGO EN D[OÓ]LARES|PAGO RECIBIDO)\b/i
const RE_CARGO = /\b(INTERES|INTERESES|IVA|SELLOS|PLAN TURBO|MANTENIMIENTO|COMISI[OÓ]N|PERCEPCI[OÓ]N|PERCEP|SEGURO|CARGO|IIBB|PUNITORIO)\b/i

export const id = 'naranja'
export const nombre = 'Lector de Naranja X'

export function reconoce(texto) {
  const t = String(texto || '')
  return /Naranja X/i.test(t) && (/Tu total a pagar es/i.test(t) || /OPCION ELEGIDA|TARJETA NARANJA/i.test(t))
}

export function leer(texto) {
  const lineas = String(texto || '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const todo = lineas.join('\n')
  const avisos = []

  // ── Cabecera ──
  const mTotal = todo.match(/Tu total a pagar es\s*\$?\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i)
  const total_resumen = mTotal ? leerMonto(mTotal[1]).monto : null
  const mVence = todo.match(/y vence el (\d{1,2})\/(\d{1,2})\/(\d{2,4})/i)
  const vencimiento = mVence ? iso(+mVence[1], +mVence[2], anio4(mVence[3])) : null
  const anio = mVence ? anio4(mVence[3]) : new Date().getFullYear()
  const mCierre = todo.match(/resumen actual cerr[oó] el (\d{1,2})\/(\d{1,2})/i)
  const cierre = mCierre
    ? iso(+mCierre[1], +mCierre[2], (mVence && +mCierre[2] > +mVence[2]) ? anio - 1 : anio) : null
  // el próximo: "cierra el 27/09," … "y vence el 10/10." (sin año, varias líneas después)
  const iProx = lineas.findIndex(l => /pr[oó]ximo resumen cierra el/i.test(l))
  const mProxCierre = iProx >= 0 ? lineas[iProx].match(/cierra el (\d{1,2})\/(\d{1,2})/i) : null
  let mProxVence = null
  for (let i = Math.max(iProx, 0); iProx >= 0 && i < Math.min(lineas.length, iProx + 6) && !mProxVence; i++) {
    mProxVence = lineas[i].match(/y vence el (\d{1,2})\/(\d{1,2})(?!\/)/i)
  }
  const mLimite = todo.match(/\bCompra:\s*\$\s*(\d{1,3}(?:\.\d{3})*)(?:,\d{2})?/i)
  const mMinimo = todo.match(/PAGO M[IÍ]NIMO:\s*\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/i)
  const pago_minimo = mMinimo ? leerMonto(mMinimo[1]).monto : null
  const alDia = /Tu cuenta est[aá] al d[ií]a/i.test(todo)

  // ── Renglones ──
  const consumos_un_pago = [], cuotas_activas = [], cargos_financieros = [], creditos_devoluciones = []
  const zeta = [], sinLeer = []
  let pagos = 0, enOtrosCargos = false, pendiente = ''

  for (const linea of lineas) {
    // "Otros cargos": IVA y Sellos, sin fecha; el IVA en dos renglones
    if (/^Otros\b/i.test(linea)) { enOtrosCargos = true; pendiente = linea.replace(/^Otros\s*/i, ''); continue }
    if (enOtrosCargos) {
      if (/^Total\b/i.test(linea)) { enOtrosCargos = false; continue }
      if (/^cargos:?$/i.test(linea)) continue
      const ms = montosDelRenglon(linea)
      if (!ms.length) { pendiente = `${pendiente} ${linea}`.trim(); continue }
      // lo que queda del renglón sin la base imponible y sin el importe; si no queda nada, el
      // nombre vino en el renglón de arriba ("IVA Operaciones Identificadas con *")
      const propio = linea.replace(/\(Base Imponible[^)]*\)/i, '')
        .replace(/-?\$?\s?\d{1,3}(?:\.\d{3})*,\d{2}-?\s*$/, '').trim()
      const concepto = (propio || pendiente || 'Cargo').replace(/\s+/g, ' ').trim()
      cargos_financieros.push({ concepto, monto: ms[ms.length - 1].monto, fecha: cierre })
      pendiente = ''
      continue
    }

    const m = linea.match(RE_RENGLON)
    if (!m) continue
    const [, d, mes, a, tarjeta, , detalleCrudo, cuotaTxt, montoTxt, montoUsd] = m
    const fecha = iso(+d, +mes, anio4(a))
    const monto = leerMonto(montoTxt)
    if (!monto) { sinLeer.push(linea); continue }
    if (montoUsd) { sinLeer.push(linea); continue }   // dos importes: uno es en dólares (no se mezclan)
    const detalle = detalleCrudo.replace(/^\*\s*/, '').replace(/\s+/g, ' ').trim()

    if (!tarjeta && RE_PAGO.test(detalle)) { pagos += monto.monto; continue }
    if (monto.negativo) {
      const c = cuotaTxt && /\//.test(cuotaTxt) ? cuotaTxt.split('/').map(Number) : null
      creditos_devoluciones.push({ comercio: detalle, monto: monto.monto, fecha,
        cuota_actual: c ? c[0] : null, cuotas_totales: c ? c[1] : null })
      continue
    }
    if (!tarjeta && (detalleCrudo.startsWith('*') || RE_CARGO.test(detalle))) {
      cargos_financieros.push({ concepto: detalle, monto: monto.monto, fecha })
      continue
    }
    if (/^zeta$/i.test(cuotaTxt || '')) { zeta.push({ comercio: detalle, monto: monto.monto, fecha }); continue }
    if (cuotaTxt && /\//.test(cuotaTxt)) {
      const [k, n] = cuotaTxt.split('/').map(Number)
      if (n > 1 && k >= 1 && k <= n) {
        cuotas_activas.push({ comercio: detalle, cuota_actual: k, cuotas_totales: n, monto_cuota: monto.monto,
          restante_estimado: r2(monto.monto * (n - k)), fecha })
        continue
      }
    }
    consumos_un_pago.push({ comercio: detalle, monto: monto.monto, fecha, categoria: 'Otro' })
  }

  const planes_agrupados = zeta.length ? [{
    nombre: 'Compras en Z',
    total_plan: r2(zeta.reduce((s, z) => s + z.monto, 0)),
    cuota_actual: 1, cuotas_totales: 1,
    monto_cuota: r2(zeta.reduce((s, z) => s + z.monto, 0)),
    cantidad_consumos: zeta.length,
    detalle: zeta,
  }] : []

  // ── Verificación: con la cuenta al día, el total del resumen ES la suma de los renglones ──
  const suma = (xs, k) => r2(xs.reduce((s, x) => s + (Number(x[k]) || 0), 0))
  const consumos = r2(suma(consumos_un_pago, 'monto') + suma(cuotas_activas, 'monto_cuota')
    + suma(cargos_financieros, 'monto') + suma(planes_agrupados, 'monto_cuota') - suma(creditos_devoluciones, 'monto'))
  const esperado = total_resumen
  const diferencia = esperado == null ? null : r2(esperado - consumos)
  const cierra = diferencia != null && Math.abs(diferencia) <= 1
  if (total_resumen == null) avisos.push('No encontré "Tu total a pagar": revisá los renglones antes de importar.')
  else if (!cierra) avisos.push('Los renglones leídos no dan el total del resumen: puede faltar alguno o haber uno de más.')
  if (!alDia) avisos.push('El resumen no dice que la cuenta esté al día: puede haber un saldo del mes anterior.')
  if (sinLeer.length) avisos.push(`${sinLeer.length} renglón(es) no se importan (en dólares o con un formato que no reconozco).`)

  const mesRef = (vencimiento || '').slice(0, 7)
  const tarjetaConfig = {
    banco: 'Naranja X',
    nombre: 'Naranja X',
    diaCierre: mCierre ? +mCierre[1] : (mProxCierre ? +mProxCierre[1] : null),
    diaVencimiento: mVence ? +mVence[1] : (mProxVence ? +mProxVence[1] : null),
    limite: mLimite ? Number(mLimite[1].replace(/\./g, '')) : null,
  }

  const analisis = {
    entidad: 'Naranja X',
    periodo: mesRef ? `${NOMBRE_MES[Number(mesRef.slice(5, 7)) - 1]} ${mesRef.slice(0, 4)}` : null,
    titular: null,
    total_resumen,
    // al día = sin arrastre: el banco dice que no queda nada del mes pasado
    saldo_anterior: alDia ? 0 : null,
    pagos_del_periodo: alDia ? 0 : null,
    pagos_leidos: r2(pagos),
    total_usd: null,
    pago_minimo,
    vencimiento,
    cierre,
    fecha_debito: null,
    debito_automatico: null,
    financiacion: { pago_minimo, saldo_financiado: null, tna_compensatoria: null, tem_compensatoria: null,
      tea_compensatoria: null, cft_tea: null, tna_punitoria: null, interes_proximo_resumen: null },
    cantidad_movimientos: consumos_un_pago.length + cuotas_activas.length + zeta.length,
    gastos_por_categoria: [],
    top_gastos: [...consumos_un_pago].sort((a, b) => b.monto - a.monto).slice(0, 8)
      .map(c => ({ comercio: c.comercio, monto: c.monto, fecha: c.fecha })),
    cuotas_activas,
    consumos_un_pago,
    planes_agrupados,
    compromiso_futuro_cuotas: suma(cuotas_activas, 'restante_estimado'),
    gastos_recurrentes: [],
    cargos_financieros,
    creditos_devoluciones,
    total_cargos_financieros: suma(cargos_financieros, 'monto'),
    gastos_hormiga: null,
    analisis_ejecutivo: null,
    alertas: [],
    recomendaciones: [],
    lector: 'naranja',
  }
  return { analisis, verificacion: { consumos, esperado, diferencia, cierra }, avisos, sinLeer, tarjeta: tarjetaConfig }
}
