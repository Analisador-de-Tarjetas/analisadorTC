// src/utils/analisisCuenta.js
// v2.247.0: análisis con IA de los movimientos de UNA CUENTA en un período.
//
// Hermano de analisisPeriodo.js (que analiza una tarjeta), pero una cuenta
// bancaria NO es una tarjeta y por eso los datos son otros:
//   · Una tarjeta solo tiene GASTOS, y lo que importa son los planes de
//     cuotas y los cargos financieros.
//   · Una cuenta tiene ENTRADAS y SALIDAS: lo que importa es el flujo (qué
//     entró, qué salió, cómo quedó el neto), de quién viene la plata y a
//     quién se le va, y qué parte del movimiento es "real" contra qué parte
//     es plata que solo cambió de bolsillo (transferencias internas).
//
// El signo se toma de `impactoEnCuenta`, no de `contribucionSobrante`: acá
// miramos UNA cuenta, así que pasar plata de esta cuenta a otra propia SÍ es
// una salida de ESTA cuenta (aunque para el hogar no sea un gasto). Igual se
// informa aparte cuánto de todo eso fue interno, para no confundir "salió de
// acá" con "lo gastamos".
//
// Igual que en el análisis de tarjeta: los números los calculamos nosotros y
// a la IA se le pide SOLO la lectura cualitativa. No hay nada que transcribir.

import {
  fechaReal, esInterna, esRendimiento, esPagoResumen, esAjuste,
} from './flujo'
import { impactoEnCuenta, varianteComprobante } from './tiposComprobante'
import { sumarDias } from './fechas' // v2.957.0: la de siempre, no una copia

const num = (v) => Number(v) || 0
const r2 = (v) => Math.round(num(v) * 100) / 100

const diffDias = (desde, hasta) => {
  const [y1, m1, d1] = desde.split('-').map(Number)
  const [y2, m2, d2] = hasta.split('-').map(Number)
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000)
}
const fmtDDMM = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}` }
const esMesCompleto = (desde, hasta) => {
  const [y1, m1, d1] = desde.split('-').map(Number)
  const [y2, m2, d2] = hasta.split('-').map(Number)
  return d1 === 1 && y1 === y2 && m1 === m2 && d2 === new Date(y1, m1, 0).getDate()
}
const labelPeriodoCuenta = (desde, hasta) => {
  if (esMesCompleto(desde, hasta)) {
    const [y, m] = desde.split('-').map(Number)
    return new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })
  }
  const [y1] = desde.split('-'); const [y2] = hasta.split('-')
  return y1 === y2
    ? `${fmtDDMM(desde)} al ${fmtDDMM(hasta)} de ${y1}`
    : `${desde.split('-').reverse().join('/')} al ${hasta.split('-').reverse().join('/')}`
}

const nombreContraparte = (c, esEntrada) => {
  const n = esEntrada
    ? (c.emisor || c.receptor || '')
    : (c.receptor || c.emisor || '')
  return String(n).trim() || 'Sin nombre'
}

/**
 * v2.248.0: el foco puede ser UNA cuenta o TODAS las de una persona. Se
 * generaliza a un GRUPO de cuentas y el impacto pasa a ser la suma sobre el
 * grupo — con una consecuencia importante y gratis: si una transferencia va
 * de una cuenta del grupo a otra del MISMO grupo, los dos impactos se anulan
 * y el movimiento desaparece solo. Es lo correcto: mirando el total de una
 * persona, pasar plata de su Brubank a su efectivo no es ni entrada ni
 * salida, no movió un peso de su patrimonio.
 *
 * @param comprobantes   todos los del hogar
 * @param foco           { nombre, icono, moneda, cuentaIds: [id], esPersona }
 * @param desde, hasta   'YYYY-MM-DD' inclusive (por fecha REAL del movimiento)
 * @param labelCategoria (value) => 'Supermercado'
 * @param cuentas        todas las cuentas del hogar (para nombrar la contraparte
 *                       de una transferencia interna)
 */
export function armarDatosCuenta(comprobantes, foco, desde, hasta, labelCategoria = (v) => v, cuentas = []) {
  const nombreCuenta = (id) => cuentas.find(c => c.id === id)?.nombre || null
  const ids = foco.cuentaIds || []
  // El impacto NETO sobre el grupo: 0 si el movimiento no lo toca, o si es
  // una transferencia interna entre dos cuentas del propio grupo.
  const impactoGrupo = (c) => ids.reduce((s, id) => s + impactoEnCuenta(c, id), 0)

  // Todo lo que movió el saldo del grupo en el período
  const movs = (comprobantes || [])
    .filter(c => {
      const f = fechaReal(c)
      if (!f || f < desde || f > hasta) return false
      if (c.moneda && foco.moneda && c.moneda !== foco.moneda) return false
      return impactoGrupo(c) !== 0
    })
    .sort((a, b) => `${fechaReal(b)} ${b.hora || ''}`.localeCompare(`${fechaReal(a)} ${a.hora || ''}`))

  let entra = 0, sale = 0
  let internasEntran = 0, internasSalen = 0
  let rendimientos = 0, ajustes = 0, pagosResumen = 0
  const porCatSalida = {}
  const porFuente = {}      // de dónde vino lo que entró
  const porDestino = {}     // a dónde se fue lo que salió
  const porMedio = {}
  const entradas = [], salidas = []

  movs.forEach(c => {
    const v = impactoGrupo(c)
    const esEntrada = v > 0
    const monto = Math.abs(v)
    // Los tres tipos son EXCLUYENTES a propósito: un pago de resumen viene
    // marcado `interna` (va de una cuenta propia a la tarjeta), así que si no
    // se descuenta acá se resta dos veces en `salio_de_verdad` y el gasto
    // real puede dar negativo.
    const pagoResumen = esPagoResumen(c)
    const interna = !pagoResumen && esInterna(c) && !c.recarga_id

    if (esEntrada) {
      entra += monto
      entradas.push({ c, monto })
      if (interna) internasEntran += monto
      if (esRendimiento(c)) rendimientos += monto
      const key = interna
        ? `↔️ ${nombreCuenta(c.cuenta_origen_id) || 'otra cuenta propia'}`
        : nombreContraparte(c, true)
      if (!porFuente[key]) porFuente[key] = { nombre: key, total: 0, cantidad: 0, interna }
      porFuente[key].total += monto
      porFuente[key].cantidad += 1
    } else {
      sale += monto
      salidas.push({ c, monto })
      if (interna) internasSalen += monto
      if (pagoResumen) pagosResumen += monto
      const key = pagoResumen
        ? `🏷️ Resumen ${nombreCuenta(c.cuenta_destino_id) || 'de tarjeta'}`
        : interna
        ? `↔️ ${nombreCuenta(c.cuenta_destino_id) || 'otra cuenta propia'}`
        : nombreContraparte(c, false)
      if (!porDestino[key]) porDestino[key] = { nombre: key, total: 0, cantidad: 0, interna: interna || pagoResumen }
      porDestino[key].total += monto
      porDestino[key].cantidad += 1

      // Categorías: solo de lo que realmente se gastó (no de lo interno ni
      // del pago de resumen, que es plata que se va pero no es un consumo)
      if (!interna && !pagoResumen) {
        const k = c.categoria || 'otro'
        if (!porCatSalida[k]) porCatSalida[k] = { categoria: labelCategoria(k), total: 0, cantidad: 0 }
        porCatSalida[k].total += monto
        porCatSalida[k].cantidad += 1
      }
      const vari = varianteComprobante(c, cuentas)
      const mk = vari.label || c.tipo || 'Otro'
      if (!porMedio[mk]) porMedio[mk] = { medio: mk, total: 0, cantidad: 0 }
      porMedio[mk].total += monto
      porMedio[mk].cantidad += 1
    }
    if (esAjuste(c)) ajustes += monto
  })

  const lista = (obj, n = 12) => Object.values(obj)
    .map(x => ({ ...x, total: r2(x.total) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, n)

  const topSalidas = salidas.slice().sort((a, b) => b.monto - a.monto).slice(0, 8)
    .map(({ c, monto }) => ({
      nombre: nombreContraparte(c, false), monto: r2(monto), fecha: fechaReal(c) || null,
      categoria: labelCategoria(c.categoria || 'otro'),
    }))
  const topEntradas = entradas.slice().sort((a, b) => b.monto - a.monto).slice(0, 8)
    .map(({ c, monto }) => ({ nombre: nombreContraparte(c, true), monto: r2(monto), fecha: fechaReal(c) || null }))

  // Gastos chicos que se acumulan (solo gasto real, ver nota de exclusión arriba)
  const hormiga = salidas.filter(({ c, monto }) =>
    !esInterna(c) && !esPagoResumen(c) && monto > 0 && monto < 5000)


  // El período anterior de igual duración, para comparar
  const dias = diffDias(desde, hasta) + 1
  const desdeAnt = sumarDias(desde, -dias)
  const hastaAnt = sumarDias(desde, -1)
  let entraAnt = 0, saleAnt = 0
  ;(comprobantes || []).forEach(c => {
    const f = fechaReal(c)
    if (!f || f < desdeAnt || f > hastaAnt) return
    if (c.moneda && foco.moneda && c.moneda !== foco.moneda) return
    const v = impactoGrupo(c)
    if (v > 0) entraAnt += v
    else if (v < 0) saleAnt += -v
  })

  const periodo = labelPeriodoCuenta(desde, hasta)
  const entidad = foco.nombre
  // El saldo del grupo: la suma de las cuentas que lo componen
  const saldoTotal = ids.reduce((s, id) => s + num(cuentas.find(c => c.id === id)?.saldoActual), 0)

  const gastos_por_categoria = lista(porCatSalida)
  const fuentes  = lista(porFuente)
  const destinos = lista(porDestino)
  const medios   = lista(porMedio, 8)

  // Lo que se le manda a la IA: ya agregado, compacto, nada para transcribir
  const datosParaIA = {
    cuenta: entidad,
    // v2.248.0: si es el total de una persona se lo decimos, así el análisis
    // habla de "tus cuentas" y no de una cuenta suelta
    foco: foco.esPersona ? `Todas las cuentas de ${foco.nombre} (${ids.length})` : 'Una sola cuenta',
    moneda: foco.moneda || 'ARS',
    periodo,
    entro: r2(entra),
    salio: r2(sale),
    neto: r2(entra - sale),
    cantidad_movimientos: movs.length,
    saldo_actual: r2(saldoTotal),
    // Cuánto de ese movimiento fue plata que solo cambió de bolsillo
    internas: { entraron: r2(internasEntran), salieron: r2(internasSalen) },
    salio_de_verdad: r2(sale - internasSalen - pagosResumen),
    rendimientos: r2(rendimientos),
    pagos_de_resumen_de_tarjeta: r2(pagosResumen),
    gastos_por_categoria,
    de_donde_entro: fuentes,
    a_donde_se_fue: destinos,
    con_que_se_pago: medios,
    top_salidas: topSalidas,
    top_entradas: topEntradas,
    gastos_hormiga: { total: r2(hormiga.reduce((s, h) => s + h.monto, 0)), cantidad: hormiga.length },
    periodoAnterior: (entraAnt > 0 || saleAnt > 0)
      ? { dias, entro: r2(entraAnt), salio: r2(saleAnt), neto: r2(entraAnt - saleAnt) }
      : null,
  }

  // Lo que dibuja la pantalla de resultado. Narrativa vacía: la llena la IA.
  const analisisBase = {
    entidad, periodo,
    esPersona: !!foco.esPersona, cantidad_cuentas: ids.length,
    saldo_actual: r2(saldoTotal),
    moneda: foco.moneda || 'ARS',
    entro: r2(entra), salio: r2(sale), neto: r2(entra - sale),
    cantidad_movimientos: movs.length,
    salio_de_verdad: r2(sale - internasSalen - pagosResumen),
    internas: { entraron: r2(internasEntran), salieron: r2(internasSalen) },
    rendimientos: r2(rendimientos),
    pagos_de_resumen_de_tarjeta: r2(pagosResumen),
    ajustes: r2(ajustes),
    gastos_por_categoria, fuentes, destinos, medios,
    top_salidas: topSalidas, top_entradas: topEntradas,
    gastos_hormiga: { ...datosParaIA.gastos_hormiga, descripcion: '' },
    periodoAnterior: datosParaIA.periodoAnterior,
    analisis_ejecutivo: '', alertas: [], recomendaciones: [],
    periodo_desde: desde, periodo_hasta: hasta,
  }

  return { datosParaIA, analisisBase }
}
