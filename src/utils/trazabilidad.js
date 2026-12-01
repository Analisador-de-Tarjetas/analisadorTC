// src/utils/trazabilidad.js
//
// v2.915.0: 🔎 SEGUIR LA PLATA — qué pasó en una cuenta después de un ingreso.
//
// "Recibí $90.000 y después transferí $68.000: ¿qué pasó en el medio?"
//
// ⚠️ La plata se MEZCLA en la cuenta. Esto describe cómo evolucionó el SALDO
// (lo que había, lo que entró, lo que salió), nunca "esta compra se pagó con
// ese ingreso": eso no está en ningún dato y sería inventarlo.
//
// ⚠️ No hay otra cuenta de saldos. El saldo de la cuenta sale de las mismas
// piezas que `saldoDeCuenta`:
//
//   saldo = saldoBase + Σ impactoEnCuenta(movimientos que cuentan para el saldo)
//
// con `cuentaParaElSaldo` (lo cargado antes del alta ya está en `saldoBase`),
// `monedaEnCuenta` + `bolsilloDe` (cada moneda su saldo, nunca se suman) y el
// orden de las listas (`claveOrdenMovimiento`: fecha real + hora + carga). El
// saldo de un momento es la base más lo que, en ese orden, pasó antes.
//
// Y la cuenta se controla contra la app: recorriendo TODOS los movimientos que
// cuentan, el último saldo tiene que dar `saldoDeCuenta`. Si no da, no se
// presenta como conciliado.
//
// Solo lee: no escribe ningún movimiento ni guarda la trazabilidad.
import { impactoEnCuenta } from './tiposComprobante'
import { saldoDeCuenta, cuentaParaElSaldo } from './saldos'
import { monedaEnCuenta, bolsilloDe, esBimonetaria } from './bimonetaria'
import { claveOrdenMovimiento, fechaReal } from './flujo'

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const segs = (c) => Number(c?.creadoEn?.seconds) || Number.MAX_SAFE_INTEGER
const isoLocal = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const hoyLocal = () => isoLocal(Date.now())

// v2.981.0: último desempate por id. Dos movimientos con la misma fecha, hora y
// segundo de carga quedaban en el orden en que llegaban de la base, y la línea
// de ✅ Revisado hasta acá (y el saldo intermedio) podía cambiar de lugar.
const porId = (a, b) => String(a?.id ?? '').localeCompare(String(b?.id ?? ''))

/** El orden de la cuenta, del más viejo al más nuevo (el de las listas, dado vuelta). */
export const ordenTraza = (a, b) =>
  claveOrdenMovimiento(a).localeCompare(claveOrdenMovimiento(b)) || segs(a) - segs(b) || porId(a, b)

// v2.980.0: el lugar de un movimiento en ese orden, guardable (✅ Revisado
// hasta acá). Comparar contra una posición guardada es la MISMA regla que
// `ordenTraza`, aunque el movimiento de la marca ya no exista. Un control
// viejo sin `id` compara hasta el segundo de carga.
export const posicionTraza = (c) => ({ clave: claveOrdenMovimiento(c), seg: segs(c), id: c?.id ?? null })
export const compararConPosicion = (c, pos) =>
  claveOrdenMovimiento(c).localeCompare(pos?.clave || '') || segs(c) - (Number(pos?.seg) || 0)
  || (pos?.id != null ? porId(c, pos) : 0)

/**
 * Qué FUE cada movimiento para esta cuenta, con lo que dicen sus datos (nada
 * se deduce de la categoría ni de la finalidad).
 */
export const CLASES_TRAZA = {
  origen:       { id: 'origen',       icono: '🎯', label: 'Ingreso que seguís',        lado: 'entra' },
  ingreso:      { id: 'ingreso',      icono: '💰', label: 'Otro ingreso',              lado: 'entra' },
  entradaPropia:{ id: 'entradaPropia',icono: '🔄', label: 'Entró de otra cuenta tuya', lado: 'entra' },
  rendimiento:  { id: 'rendimiento',  icono: '📈', label: 'Rendimiento',               lado: 'entra' },
  gasto:        { id: 'gasto',        icono: '🛒', label: 'Compra o gasto',            lado: 'sale' },
  salidaPropia: { id: 'salidaPropia', icono: '🔄', label: 'A otra cuenta tuya',        lado: 'sale' },
  tercero:      { id: 'tercero',      icono: '💸', label: 'Transferencia a terceros',  lado: 'sale' },
  pagoTarjeta:  { id: 'pagoTarjeta',  icono: '💳', label: 'Pago de tarjeta',           lado: 'sale' },
  cambio:       { id: 'cambio',       icono: '💱', label: 'Cambio de moneda',          lado: null },
  ajuste:       { id: 'ajuste',       icono: '⚖️', label: 'Ajuste de saldo',           lado: null },
}

/**
 * v2.916.0: 💱 el tipo de cambio TAL COMO SE GUARDÓ (pesos por unidad de la
 * otra moneda): el precio pactado (`precio_dolar`) o el `tipo_cambio` de una
 * compra (monto en pesos ÷ lo que entró). Sin dato → null: no se calcula uno.
 */
export function tasaRegistrada(c) {
  const sale = c?.moneda || 'ARS'
  const entra = c?.moneda_destino
  if (!entra || entra === sale || (sale !== 'ARS' && entra !== 'ARS')) return null
  const otra = sale === 'ARS' ? entra : sale
  if (Number(c.precio_dolar) > 0) return { valor: Number(c.precio_dolar), por: otra }
  if (sale === 'ARS' && Number(c.tipo_cambio) > 0) return { valor: Number(c.tipo_cambio), por: otra }
  return null
}

/**
 * v2.916.0: lo que pasó en un tramo, POR TIPO, para el resumen de arriba.
 * Cada fila dice cuánto entró y cuánto salió de esa clase; nada se suma entre
 * filas acá (la cuenta del saldo usa `resumen`). Lo propio y los cambios van
 * con su aclaración: no son plata ganada ni consumo.
 */
const TIPOS_RESUMEN = [
  { id: 'ingresos',    icono: '💰', label: 'Otros ingresos',                 clases: ['ingreso'] },
  { id: 'rendimientos',icono: '📈', label: 'Rendimientos',                   clases: ['rendimiento'] },
  { id: 'gastos',      icono: '🛒', label: 'Compras y gastos',               clases: ['gasto'], siempre: true },
  { id: 'tarjeta',     icono: '💳', label: 'Pagos de tarjeta',               clases: ['pagoTarjeta'] },
  { id: 'terceros',    icono: '💸', label: 'Transferencias a terceros',      clases: ['tercero'], siempre: true },
  { id: 'propias',     icono: '🔄', label: 'Entre tus cuentas',              clases: ['entradaPropia', 'salidaPropia'], siempre: true,
    nota: 'Plata que se mueve entre cuentas tuyas: no es ingreso ganado ni consumo.' },
  { id: 'cambios',     icono: '💱', label: 'Cambios de moneda',              clases: ['cambio'], siempre: true,
    nota: 'Se cuenta solo la moneda de esta cuenta; la otra no se suma.' },
  { id: 'ajustes',     icono: '⚖️', label: 'Ajustes de saldo',               clases: ['ajuste'] },
]
//
// v2.917.0: cada fila trae SUS renglones (los mismos objetos de la línea de
// tiempo, en su orden) para desplegarlos debajo: lo que se ve abierto es
// exactamente lo que suma la fila, sin otra cuenta. `entran`/`salen` los
// separan por sentido (entre tus cuentas, cambios). Con `conVacias`, las
// cuatro de `siempre` aparecen aunque no tengan movimientos (cantidad 0).
export function resumenPorTipo(renglones = [], { conVacias = false } = {}) {
  return TIPOS_RESUMEN.map(t => {
    const rs = renglones.filter(r => !r.enBase && r.clase !== 'origen' && t.clases.includes(r.clase))
    const entran = rs.filter(r => r.impacto > 0), salen = rs.filter(r => r.impacto < 0)
    return {
      id: t.id, icono: t.icono, label: t.label, nota: t.nota || null, cantidad: rs.length,
      entra: r2(entran.reduce((s, r) => s + r.impacto, 0)),
      sale: r2(salen.reduce((s, r) => s - r.impacto, 0)),
      renglones: rs, entran, salen, siempre: !!t.siempre,
    }
  }).filter(f => f.cantidad || (conVacias && f.siempre))
}

/** v2.918.0: a qué tipo del resumen va una clase (el color de la fila y del renglón). */
export const tipoDeClase = (clase) => TIPOS_RESUMEN.find(t => t.clases.includes(clase))?.id || null

/**
 * v2.918.0: para lo que va entre cuentas tuyas (y los cambios), DE DÓNDE vino
 * o A DÓNDE fue, con la cuenta registrada en el movimiento. Sin la otra
 * cuenta en el dato, lo dice (`cuenta: null`), no la adivina.
 */
export function direccionDelRenglon(r) {
  if (!r || !['entradaPropia', 'salidaPropia', 'cambio'].includes(r.clase)) return null
  const entra = r.impacto > 0
  return { sentido: entra ? 'desde' : 'hacia', cuenta: r.contraparte?.nombre || null }
}

/** v2.916.0: los filtros de la línea de tiempo (el ingreso que seguís queda siempre). */
export const FILTROS_TRAZA = [
  { id: 'todas', label: 'Todas' }, { id: 'entradas', label: 'Entradas' }, { id: 'salidas', label: 'Salidas' },
  { id: 'propias', label: 'Entre tus cuentas' }, { id: 'cambios', label: 'Cambios' },
]
export function pasaFiltroTraza(r, filtro = 'todas') {
  if (r.clase === 'origen' || filtro === 'todas') return true
  if (filtro === 'entradas') return r.impacto > 0
  if (filtro === 'salidas') return r.impacto < 0
  if (filtro === 'propias') return r.clase === 'entradaPropia' || r.clase === 'salidaPropia'
  if (filtro === 'cambios') return r.clase === 'cambio'
  return true
}

/** @param idsPropias las cuentas del hogar (las dos puntas propias = traspaso). */
export function claseEnLaTraza(c, cuentaId, idsPropias = new Set()) {
  const imp = impactoEnCuenta(c, cuentaId)
  if (c?.ajuste_saldo) return 'ajuste'
  const otraMoneda = c?.moneda_destino && c.moneda_destino !== (c.moneda || 'ARS')
  if (otraMoneda || c?.cambio_id) return 'cambio'   // v2.930.0: también un cambio adentro de la cuenta
  const otra = imp > 0 ? c.cuenta_origen_id : c.cuenta_destino_id
  const propia = !!otra && otra !== cuentaId && idsPropias.has(otra)
  if (imp > 0) {
    if (c?.rendimiento) return 'rendimiento'
    if (propia || c?.interna) return 'entradaPropia'
    return 'ingreso'
  }
  if (c?.pago_resumen_tarjeta || c?.pago_tarjeta_credito) return 'pagoTarjeta'
  if (propia || c?.interna) return 'salidaPropia'
  if (c?.tipo === 'transferencia_enviada') return 'tercero'
  return 'gasto'
}

/** ¿Se puede seguir este movimiento? Tiene que ENTRAR a una cuenta del hogar que no sea tarjeta. */
export function cuentaParaSeguir(c, cuentas = []) {
  const id = c?.cuenta_destino_id
  const cuenta = (cuentas || []).find(x => x.id === id)
  if (!cuenta || cuenta.tipo === 'tarjeta_credito') return null
  return impactoEnCuenta(c, id) > 0 ? cuenta : null
}

/**
 * LA TRAZABILIDAD de un ingreso en su cuenta.
 *
 * @param origen       el movimiento que entra (por su id real)
 * @param cuentaId     la cuenta (por defecto, la de destino del origen)
 * @param hasta        { tipo: 'ultimo' } (hasta HOY) | { tipo: 'fecha', fecha } | { tipo: 'movimiento', id }
 *                     Un mismo día se ordena por hora y, si no, por carga (`ordenTraza`).
 * @param hoy          'YYYY-MM-DD' (para las pruebas; por defecto, hoy)
 * @returns {
 *   ok, motivo?            — false si no se puede seguir (y por qué)
 *   cuenta, moneda
 *   saldoAntes, saldoDespues   null si no se puede reconstruir
 *   renglones: [{ c, clase, impacto, saldo, enBase, ordenIncierto, contraparte }]
 *   resumen: { otrosIngresos, entradasPropias, rendimientos, gastos, salidasPropias,
 *              terceros, pagosTarjeta, cambiosEntran, cambiosSalen, ajustes, entradas, salidas }
 *   saldoFinal, ultimo, cuadra, saldoApp, controlApp
 *   porTipo: resumenPorTipo de lo que pasó después del ingreso
 *   destino?: { c, monto, diferencia, entraronEnElMedio, salieronEnElMedio, porTipo, saldoQueQuedo }
 *   estado: 'conciliado' | 'diferencia' | 'noVerificable', diferenciaApp, avisos: [{ id, texto }]
 * }
 */
export function trazabilidadDeIngreso({ origen, cuentaId = null, comprobantes = [], cuentas = [], hasta = { tipo: 'ultimo' }, hoy = null } = {}) {
  const id = cuentaId || origen?.cuenta_destino_id
  const cuenta = (cuentas || []).find(x => x.id === id)
  if (!origen || !cuenta) return { ok: false, motivo: 'sinCuenta' }
  if (cuenta.tipo === 'tarjeta_credito') return { ok: false, motivo: 'tarjeta' }
  const impOrigen = impactoEnCuenta(origen, id)
  if (!(impOrigen > 0)) return { ok: false, motivo: 'noEntra' }

  const principal = cuenta.moneda || 'ARS'
  const moneda = bolsilloDe(cuenta, monedaEnCuenta(origen, id))
  const idsPropias = new Set((cuentas || []).map(x => x.id))
  const corteMs = cuenta.fechaCorte ? Date.parse(cuenta.fechaCorte) : 0
  const corteISO = corteMs ? isoLocal(corteMs) : null
  const base = moneda === principal ? Number(cuenta.saldoBase ?? cuenta.saldoInicial) || 0
                                    : Number(cuenta.saldoBaseExtra?.[moneda]) || 0

  // Los movimientos de ESTA cuenta en ESTA moneda, como los cuenta el saldo
  const visto = new Set()
  const todos = (comprobantes || []).filter(c => {
    if (!c || visto.has(c.id)) return false            // una operación vinculada no se cuenta dos veces
    if (c.cuenta_origen_id !== id && c.cuenta_destino_id !== id) return false
    if (!impactoEnCuenta(c, id)) return false
    if (bolsilloDe(cuenta, monedaEnCuenta(c, id)) !== moneda) return false
    visto.add(c.id)
    return true
  })
  if (!visto.has(origen.id)) todos.push(origen)
  todos.sort(ordenTraza)
  const cuenta_ = (c) => cuentaParaElSaldo(c, id, corteMs)

  const iOrigen = todos.findIndex(c => c.id === origen.id)
  const origenCuenta = cuenta_(origen)
  const avisos = []

  // ⚠️ Antes del alta no hay saldo conocido: la base es el saldo del día del alta.
  const antesDelAlta = !origenCuenta || (corteISO && fechaReal(origen) < corteISO)
  if (antesDelAlta) {
    avisos.push({ id: 'antesDelAlta', texto: corteISO
      ? `El ingreso es de antes del ${corteISO.split('-').reverse().join('/')}, cuando diste de alta la cuenta con su saldo de partida: lo que había antes no se puede reconstruir. Los movimientos y sus importes son reales; los saldos no se muestran.`
      : 'El ingreso ya está adentro del saldo de partida de la cuenta: lo que había antes no se puede reconstruir.' })
  }

  // Hasta dónde
  let iFin = todos.length - 1
  let destino = null
  // Por fecha (y "hasta hoy", que es la fecha de hoy): entra todo lo de ese
  // día, en el orden de la cuenta. Lo de una fecha futura no entra en "hoy".
  const corteFecha = hasta?.tipo === 'fecha' && hasta.fecha ? hasta.fecha
    : hasta?.tipo === 'movimiento' && hasta.id ? null : (hoy || hoyLocal())
  if (corteFecha) {
    iFin = iOrigen
    todos.forEach((c, i) => { if (i > iOrigen && fechaReal(c) <= corteFecha) iFin = i })
  } else if (hasta?.tipo === 'movimiento' && hasta.id) {
    const iD = todos.findIndex(c => c.id === hasta.id)
    if (iD <= iOrigen) return { ok: false, motivo: 'destinoAntes' }
    iFin = iD
    destino = todos[iD]
  }

  // El saldo justo antes del ingreso: la base + lo que contó y pasó antes, en orden
  const antes = todos.slice(0, iOrigen).filter(cuenta_)
  const saldoAntes = antesDelAlta ? null : r2(base + antes.reduce((s, c) => s + impactoEnCuenta(c, id), 0))

  // Mismo día sin hora: el orden entre ellos no es seguro
  const sinHora = (a, b) => !a.hora || !b.hora
  const dudoso = (c) => (c.id !== origen.id && fechaReal(c) === fechaReal(origen) && sinHora(c, origen))
    || (!!destino && c.id !== destino.id && fechaReal(c) === fechaReal(destino) && sinHora(c, destino))
  const renglones = []
  let saldo = saldoAntes
  for (let i = iOrigen; i <= iFin; i++) {
    const c = todos[i]
    const imp = impactoEnCuenta(c, id)
    const cuentaSaldo = cuenta_(c)
    if (saldo !== null && cuentaSaldo) saldo = r2(saldo + imp)
    const clase = c.id === origen.id ? 'origen' : claseEnLaTraza(c, id, idsPropias)
    const otraId = imp > 0 ? c.cuenta_origen_id : c.cuenta_destino_id
    renglones.push({
      c, clase, impacto: r2(imp),
      saldo: saldo !== null && cuentaSaldo ? saldo : null,
      enBase: !cuentaSaldo,
      ordenIncierto: dudoso(c),
      contraparte: otraId && otraId !== id && idsPropias.has(otraId) ? { cuentaId: otraId, nombre: (cuentas || []).find(x => x.id === otraId)?.nombre || '' } : null,
      // 💱 la otra moneda de un cambio, tal como está registrada (nunca se suma acá)
      // v2.930.0: la pata que ENTRA de un cambio en la cuenta guarda lo que salió aparte
      otraMoneda: clase === 'cambio' && c.cambio_rol === 'entra'
        ? { moneda: c.moneda_origen || null, monto: Number(c.monto_origen) || null, tasa: null }
        : clase === 'cambio' ? { moneda: imp < 0 ? c.moneda_destino : (c.moneda || 'ARS'),
                                         monto: imp < 0 ? Number(c.monto_destino) || null : Number(c.monto) || null,
                                         tasa: tasaRegistrada(c) } : null,
    })
  }
  // También dudoso lo que, siendo del mismo día, quedó ANTES del ingreso
  const dudososAntes = todos.slice(0, iOrigen).filter(dudoso).length
  const dudosos = renglones.filter(r => r.ordenIncierto).length + dudososAntes
  if (dudosos) avisos.push({ id: 'ordenIncierto', texto:
    `${dudosos} movimiento${dudosos === 1 ? '' : 's'} del mismo día no ${dudosos === 1 ? 'tiene' : 'tienen'} hora: el orden entre ellos puede no ser el real. El saldo final no cambia; el de justo antes del ingreso (o el de la salida elegida) sí puede ser otro.` })
  const enBase = renglones.filter(r => r.enBase && r.clase !== 'origen').length
  const futuros = hasta?.tipo !== 'fecha' && corteFecha ? todos.slice(iFin + 1).filter(c => fechaReal(c) > corteFecha).length : 0
  if (futuros) avisos.push({ id: 'futuros', texto:
    `${futuros} movimiento${futuros === 1 ? '' : 's'} con fecha posterior a hoy no ${futuros === 1 ? 'entra' : 'entran'} en "hasta hoy" (el saldo de la app ya ${futuros === 1 ? 'lo cuenta' : 'los cuenta'}).` })
  if (enBase) avisos.push({ id: 'enBase', texto:
    `${enBase} movimiento${enBase === 1 ? '' : 's'} se cargó antes del alta de la cuenta: ya ${enBase === 1 ? 'está' : 'están'} en el saldo de partida y no ${enBase === 1 ? 'mueve' : 'mueven'} el saldo de acá.` })

  // Resumen de lo que pasó DESPUÉS del ingreso (sin el ingreso), con los que mueven el saldo
  const res = { otrosIngresos: 0, entradasPropias: 0, rendimientos: 0, gastos: 0, salidasPropias: 0,
                terceros: 0, pagosTarjeta: 0, cambiosEntran: 0, cambiosSalen: 0, ajustes: 0 }
  const campo = { ingreso: 'otrosIngresos', entradaPropia: 'entradasPropias', rendimiento: 'rendimientos',
                  gasto: 'gastos', salidaPropia: 'salidasPropias', tercero: 'terceros', pagoTarjeta: 'pagosTarjeta' }
  renglones.forEach(r => {
    if (r.clase === 'origen' || r.enBase) return
    if (r.clase === 'cambio') res[r.impacto > 0 ? 'cambiosEntran' : 'cambiosSalen'] += Math.abs(r.impacto)
    else if (r.clase === 'ajuste') res.ajustes += r.impacto      // con signo
    else res[campo[r.clase]] += Math.abs(r.impacto)
  })
  Object.keys(res).forEach(k => { res[k] = r2(res[k]) })
  res.entradas = r2(res.otrosIngresos + res.entradasPropias + res.rendimientos + res.cambiosEntran + Math.max(0, res.ajustes))
  res.salidas = r2(res.gastos + res.salidasPropias + res.terceros + res.pagosTarjeta + res.cambiosSalen + Math.max(0, -res.ajustes))

  const ingreso = r2(impOrigen)
  const saldoDespues = saldoAntes === null ? null : r2(saldoAntes + (origenCuenta ? ingreso : 0))
  const saldoFinal = saldoAntes === null ? null : r2(saldoAntes + (origenCuenta ? ingreso : 0) + res.entradas - res.salidas)
  const ultimoSaldo = [...renglones].reverse().find(r => r.saldo !== null)?.saldo ?? saldoDespues
  const cuadra = saldoFinal !== null && Math.abs(saldoFinal - ultimoSaldo) < 0.01

  // El control contra la app: recorrer TODO lo que cuenta tiene que dar el saldo de hoy
  const app = saldoDeCuenta(cuenta, comprobantes)
  const saldoApp = moneda === principal ? app.saldoActual : Number(app.saldosExtra?.[moneda]) || 0
  const recorrido = r2(base + todos.filter(cuenta_).reduce((s, c) => s + impactoEnCuenta(c, id), 0))
  const controlApp = Math.abs(recorrido - saldoApp) < 0.01
  const diferenciaApp = controlApp ? 0 : r2(saldoApp - recorrido)
  if (!controlApp) avisos.push({ id: 'noConcilia', texto: 'Los movimientos de la cuenta no reconstruyen su saldo actual: hay una diferencia que esta pantalla no puede explicar.' })

  // 🎯 La transferencia elegida como final: qué la separa del ingreso
  let dest = null
  if (destino) {
    const monto = r2(-impactoEnCuenta(destino, id))
    const medio = renglones.slice(1, -1).filter(r => !r.enBase)
    const entraron = r2(medio.filter(r => r.impacto > 0).reduce((s, r) => s + r.impacto, 0))
    const salieron = r2(medio.filter(r => r.impacto < 0).reduce((s, r) => s - r.impacto, 0))
    dest = {
      c: destino, monto,
      diferencia: r2(ingreso - monto),
      entraronEnElMedio: entraron, salieronEnElMedio: salieron,
      porTipo: resumenPorTipo(medio, { conVacias: true }),
      // el saldo después de la salida, con TODO lo que pasó (no ingreso − salida)
      saldoQueQuedo: saldoFinal,
      medio,
    }
  }

  // v2.916.0: TRES estados, y ninguno dice "cada peso del ingreso está
  // identificado" (la plata se mezcla: eso no lo sabe nadie).
  //   diferencia    = los movimientos no reconstruyen el saldo (con el monto)
  //   noVerificable = falta el saldo de partida, o hay movimientos del mismo
  //                   día sin hora en el borde (el saldo de antes o el de la
  //                   salida pueden ser otros)
  //   conciliado    = los saldos cierran con los movimientos y con la app
  const estado = !controlApp || (saldoAntes !== null && !cuadra) ? 'diferencia'
    : saldoAntes === null || dudosos ? 'noVerificable' : 'conciliado'
  return {
    ok: true, cuenta, moneda, ingreso, saldoAntes, saldoDespues, renglones, resumen: res,
    porTipo: resumenPorTipo(renglones, { conVacias: true }),
    saldoFinal, ultimo: todos[iFin], cuadra, saldoApp, controlApp, diferenciaApp,
    destino: dest, estado, avisos,
    // Lo que sale de la cuenta después del ingreso: candidatos a "hasta esta transferencia"
    salidasPosibles: todos.slice(iOrigen + 1).filter(c => impactoEnCuenta(c, id) < 0),
  }
}

/** Los ingresos de una cuenta que se pueden seguir, del más nuevo al más viejo. */
export function ingresosParaSeguir(cuenta, comprobantes = [], max = 30) {
  if (!cuenta || cuenta.tipo === 'tarjeta_credito') return []
  return (comprobantes || [])
    .filter(c => c?.cuenta_destino_id === cuenta.id && impactoEnCuenta(c, cuenta.id) > 0)
    .sort((a, b) => ordenTraza(b, a))
    .slice(0, max)
}

/**
 * v2.949.0: 🧮 EL SALDO DESPUÉS DE CADA MOVIMIENTO, para ponerlo debajo del
 * renglón en el detalle de la cuenta ("saldo $ 193.709,67") y poder seguir
 * dónde se descuadra.
 *
 * Misma cuenta que arriba (y que `saldoDeCuenta`): base + Σ impactoEnCuenta de
 * lo que `cuentaParaElSaldo`, en el orden de las listas (`ordenTraza`), cada
 * moneda por su lado. Lo cargado antes del alta ya está en la base: no mueve
 * el saldo y no lleva número (sería inventar lo que había antes).
 *
 * ⚠️ Control: el último saldo de cada moneda tiene que dar el de la app
 * (`saldoDeCuenta`). Si no da (no debería), `cuadra: false` y la pantalla no
 * muestra los números: un saldo corrido que no termina en el saldo de la
 * cuenta es peor que ninguno.
 *
 * @returns { porId: Map(id → { saldo, moneda, orden }), cuadra, ordenIncierto: Set(id),
 *            enOrden: [comprobante] (los que mueven el saldo, del primero al último) }
 */
export function saldosDeLaCuenta(cuenta, comprobantes = []) {
  const vacio = { porId: new Map(), cuadra: false, ordenIncierto: new Set(), enOrden: [] }
  if (!cuenta || cuenta.tipo === 'tarjeta_credito') return vacio
  const id = cuenta.id
  const principal = cuenta.moneda || 'ARS'
  const corteMs = cuenta.fechaCorte ? Date.parse(cuenta.fechaCorte) : 0
  const visto = new Set()
  const todos = (comprobantes || []).filter(c => {
    if (!c || visto.has(c.id)) return false
    if (c.cuenta_origen_id !== id && c.cuenta_destino_id !== id) return false
    if (!impactoEnCuenta(c, id)) return false
    visto.add(c.id)
    return true
  }).sort(ordenTraza)

  const saldos = {}
  // la base y el bolsillo, exactamente como `saldoDeCuenta`
  const baseDe = (mo) => (mo === principal ? Number(cuenta.saldoBase) || 0 : Number(cuenta.saldoBaseExtra?.[mo]) || 0)
  const doble = esBimonetaria(cuenta)
  const porId = new Map()
  const ordenIncierto = new Set()
  const enOrden = []   // v2.952.0: los que mueven el saldo, del primero al último
  todos.forEach((c, i) => {
    if (!cuentaParaElSaldo(c, id, corteMs)) return
    enOrden.push(c)
    const mo = doble ? bolsilloDe(cuenta, monedaEnCuenta(c, id)) : principal
    if (!(mo in saldos)) saldos[mo] = baseDe(mo)
    saldos[mo] = r2(saldos[mo] + impactoEnCuenta(c, id))
    porId.set(c.id, { saldo: saldos[mo], moneda: mo, orden: i })
    // mismo día y alguno sin hora: el orden entre ellos (y el saldo intermedio) puede no ser el real
    const vecino = (o) => o && fechaReal(o) === fechaReal(c) && (!o.hora || !c.hora)
    if (vecino(todos[i - 1]) || vecino(todos[i + 1])) ordenIncierto.add(c.id)
  })

  const app = saldoDeCuenta(cuenta, comprobantes)
  const esperado = (mo) => (mo === principal ? app.saldoActual : app.saldosExtra?.[mo])
  const cuadra = Object.keys(saldos).every(mo => esperado(mo) == null || Math.abs(saldos[mo] - esperado(mo)) < 0.01)
  return { porId, cuadra, ordenIncierto, enOrden }
}
