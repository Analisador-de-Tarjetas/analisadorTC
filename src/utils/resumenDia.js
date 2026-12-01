// src/utils/resumenDia.js
// v2.223.0: el cierre del día.
//
// Al final de la jornada la pregunta es simple —"¿cuánto gasté hoy y en qué?"—
// y sin embargo hay que sumarla de cabeza mirando la lista. Esto arma ese
// número, con el mismo criterio que usa el resto de la app:
//
//   · Se agrupa por la fecha REAL (cuándo pasó), no por el mes al que se imputa.
//   · Lo que entra y lo que sale sale de `contribucionSobrante`: las
//     transferencias internas del hogar no son gasto (mover plata de una cuenta
//     a otra no es gastarla) y el consumo con tarjeta tampoco toca la caja hoy
//     —se paga con el resumen—, así que se informan aparte.
//
// v2.226.0: las salidas del día son DOS baldes, no uno, y ahora los dos vienen
// con el desglose completo (categorías, medios, dónde):
//
//   · CAJA    — plata que se fue de tus cuentas hoy
//   · CRÉDITO — lo que cae en el resumen de la tarjeta y se paga el mes que viene
//
// Y el balde de crédito se arma mirando la CUENTA DE ORIGEN, no solo el tipo:
// ver `vaAlResumen`.

import {
  contribucionSobrante, fechaReal, esInterna, esRendimiento,
  esPagoResumen, ajusteEsCorreccion,
} from './flujo'
import { esTarjeta, impactoEnCuenta, medioDePago } from './tiposComprobante'
import { APP_NOMBRE } from '../data/app' // v2.426.0
import { nombreParaMostrar } from './nombreMovimiento' // v2.832.0

const num = (v) => Number(v) || 0
const redondear = (v) => Math.round(num(v) * 100) / 100

/** Los movimientos de ese día (por la fecha en que pasaron de verdad). */
const movimientosDelDia = (comprobantes, iso, hasta = null) =>
  // v2.320.0: con `hasta` cubre un rango (la semana). Sin él se comporta igual
  // que siempre: un solo día. Así el resumen semanal sale del MISMO cálculo que
  // el diario y no hay forma de que digan cosas distintas.
  (comprobantes || []).filter(c => {
    const f = fechaReal(c)
    return hasta ? (f >= iso && f <= hasta) : f === iso
  })

/** El lunes de la semana de una fecha, y su domingo. */
export function semanaDe(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return { desde: iso, hasta: iso }
  const dt = new Date(y, m - 1, d)
  const dow = (dt.getDay() + 6) % 7          // 0 = lunes
  const lun = new Date(y, m - 1, d - dow)
  const dom = new Date(y, m - 1, d - dow + 6)
  const iso2 = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  return { desde: iso2(lun), hasta: iso2(dom) }
}

// Cómo se pagó: es lo que uno recuerda del día ("pagué en efectivo").
// v2.591.0: se mudó a `tiposComprobante.js` porque la clasificación masiva
// muestra el mismo dato. Dos switch sobre `tipo` en dos archivos terminan
// diciendo cosas distintas el día que aparece un tipo nuevo.
const medioDe = medioDePago

const nombreDe = (c) => nombreParaMostrar({ ...c, concepto: '' }, 'Sin nombre') // v2.832.0

// v2.225.0: categoría propia para las internas cuando se mira UNA cuenta
const ENTRE_CUENTAS = '__entre_cuentas'
const ROTULO_ENTRE_CUENTAS = 'Pasada a otra cuenta'

/**
 * v2.226.0: ¿este gasto cae en el resumen de una tarjeta (y NO en la caja de hoy)?
 *
 * Antes esto era `esTarjeta(c.tipo)` a secas, y por eso el bloque de crédito
 * mostraba de menos: un pago cargado como QR o débito pero cuya CUENTA DE ORIGEN
 * es una tarjeta de crédito quedaba contado como plata que salió hoy. No salió:
 * la cuenta que lo pagó es una tarjeta, así que se paga con el resumen.
 *
 * La cuenta manda sobre el tipo: el tipo es una etiqueta que se elige al cargar
 * y se puede errar, la cuenta es de dónde salió la plata de verdad.
 */
const vaAlResumen = (c, idsTarjeta) =>
  !esPagoResumen(c) && (esTarjeta(c?.tipo) || idsTarjeta.has(c?.cuenta_origen_id))

/**
 * v2.288.0: ¿es plata que se movió ENTRE CUENTAS PROPIAS?
 *
 * Mirando el hogar esto ya no contaba, pero mirando UNA cuenta sí: como el
 * signo salía de `impactoEnCuenta`, pasar plata de Brubank al efectivo te
 * aparecía como "gastado" del día. Y no se gastó nada — la plata sigue siendo
 * tuya, cambió de bolsillo. Se informa aparte, igual que en la vista del hogar.
 *
 * Se pide que tenga las DOS puntas (origen y destino) porque eso es lo que
 * define un movimiento entre cuentas. Así, la entrada de una recarga con
 * tarjeta —que solo tiene destino— sigue contando como plata que entró, y el
 * pago del resumen (cuenta → tarjeta) sigue siendo plata que salió de verdad,
 * que para eso está `esPagoResumen`.
 */
export const esEntreCuentas = (c) =>
  esInterna(c) && !esPagoResumen(c) && !esRendimiento(c)
  && !!c?.cuenta_origen_id && !!c?.cuenta_destino_id

/**
 * Arma el desglose de un conjunto de salidas.
 * @param pares  [{ c, v }] — el comprobante y cuánto salió (positivo)
 */
function armarDesglose(pares, labelCategoria, opciones = {}) {
  const porCategoria = {}
  const porMedio = {}
  const porLugar = {}
  let total = 0

  pares.forEach(({ c, v }) => {
    total += v
    // Mirando una cuenta, la interna sí es una salida, pero no tiene
    // categoría: sin esto caía en "otro" y no se entendía qué era.
    const cat = (opciones.rotularInternas && esInterna(c) && !esRendimiento(c))
      ? ENTRE_CUENTAS
      : (c.categoria || 'otro')
    porCategoria[cat] = (porCategoria[cat] || 0) + v

    const m = medioDe(c)
    const acc = porMedio[m.id] || (porMedio[m.id] = { ...m, total: 0, cantidad: 0 })
    acc.total += v
    acc.cantidad += 1

    const n = nombreDe(c)
    porLugar[n] = (porLugar[n] || 0) + v
  })

  const categorias = Object.entries(porCategoria)
    .map(([clave, v]) => ({
      clave,
      label: clave === ENTRE_CUENTAS ? ROTULO_ENTRE_CUENTAS : labelCategoria(clave),
      total: redondear(v),
      pct: total > 0 ? Math.round((v / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total - a.total)

  const mayor = pares.slice().sort((a, b) => b.v - a.v)[0] || null

  return {
    total: redondear(total),
    cantidad: pares.length,
    categorias,
    medios: Object.values(porMedio)
      .map(m => ({ ...m, total: redondear(m.total) }))
      .sort((a, b) => b.total - a.total),
    lugares: Object.entries(porLugar)
      .map(([nombre, v]) => ({ nombre, total: redondear(v) }))
      .sort((a, b) => b.total - a.total),
    mayor: mayor
      ? { nombre: nombreDe(mayor.c), monto: redondear(mayor.v), comp: mayor.c }
      : null,
    items: pares.map(p => p.c),
  }
}

/**
 * v2.267.0: el "foco" del resumen — sobre qué saldo se está mirando el día.
 *
 * Puede ser el hogar entero (null), UNA cuenta (`cuentaId`) o VARIAS a la vez
 * (`cuentaIds`), que es lo que hace falta para mirar el día de una persona:
 * todas sus cuentas juntas. Con varias, el impacto es la SUMA sobre todas —así
 * pasar plata de una cuenta suya a otra suya da cero, que es exactamente lo que
 * pasó con su plata—.
 */
function focoDeCuentas(opciones = {}) {
  const lista = opciones.cuentaIds
    ? [...opciones.cuentaIds].filter(Boolean)
    : (opciones.cuentaId ? [opciones.cuentaId] : [])
  if (lista.length === 0) return null
  const ids = new Set(lista)
  return {
    ids,
    // ¿este movimiento toca alguna de las cuentas del foco?
    toca: (c) => ids.has(c?.cuenta_origen_id) || ids.has(c?.cuenta_destino_id),
    // cuánto movió el saldo del conjunto
    impacto: (c) => lista.reduce((s, id) => s + impactoEnCuenta(c, id), 0),
  }
}

/**
 * El resumen del día.
 *
 * @param comprobantes  todos los del hogar (se filtran acá adentro)
 * @param iso           'YYYY-MM-DD'
 * @param labelCategoria  (value) => 'Supermercado' — para los rótulos
 * @param opciones.cuentaId   v2.225.0: mirar el día DE UNA CUENTA.
 * @param opciones.cuentaIds  v2.267.0: mirar el día de VARIAS cuentas juntas
 *                            (todas las de una persona). Ver `focoDeCuentas`.
 * @param opciones.cuentas   v2.226.0: las cuentas del hogar, para reconocer
 *                           cuáles son tarjetas de crédito (ver `vaAlResumen`).
 *
 * Con `cuentaId` cambia el criterio, y tiene que cambiar: para el hogar, pasar
 * plata de Brubank al efectivo no es un gasto —la plata sigue siendo tuya— pero
 * PARA BRUBANK esos pesos salieron. Así que el signo deja de salir de
 * `contribucionSobrante` (la mirada del hogar) y sale de `impactoEnCuenta`, que
 * es lo que efectivamente movió el saldo de esa cuenta. Por lo mismo, las
 * internas dejan de ir al apartado "no salió de la caja": acá sí salieron.
 */
export function resumenDelDia(comprobantes, iso, labelCategoria = (v) => v, opciones = {}) {
  const foco = focoDeCuentas(opciones)
  const cuentaId = opciones.cuentaId || null
  const idsTarjeta = new Set(
    (opciones.cuentas || []).filter(x => x?.tipo === 'tarjeta_credito').map(x => x.id))

  const delDia = movimientosDelDia(comprobantes, iso, opciones.hasta || null)
    .filter(c => c.moneda !== 'USD')   // no son sumables con los pesos
    .filter(c => !foco || foco.toca(c))

  let entra = 0
  // v2.224.0: el mismo desglose, pero de lo que ENTRÓ: de quién vino y por qué
  // vía. Sin esto, tocar "Entró" no tenía nada que mostrar.
  const porFuente = {}
  const porClase = {}
  const ingresos = []
  const internas = []
  const conTarjeta = []
  const salidasCaja = []

  // v2.288.0: lo que se movió entre cuentas propias, mirando una cuenta
  let internasEntra = 0
  let internasSale = 0
  const salidasInternas = []

  // v2.296.0: DESDE QUÉ CUENTA. El día dice cuánto y en qué, pero no de dónde
  // salió la plata ni a dónde entró, que es lo que uno mira para saber si le
  // queda saldo en la cuenta que usa. Se arma con la clasificación de acá
  // abajo, así cada peso cae en el mismo balde que en el resto del resumen.
  const porCuenta = {}
  const tocarCuenta = (id) => {
    if (!id) return null
    return porCuenta[id] || (porCuenta[id] = {
      cuentaId: id, entra: 0, sale: 0, credito: 0, internas: 0, cantidad: 0,
    })
  }

  delDia.forEach(c => {
    const monto = num(c.monto)
    if (!monto) return

    // Mirando UNA cuenta cuenta todo lo que movió su saldo... menos lo que se
    // pasó a otra cuenta tuya: eso no es un gasto, es la misma plata en otro
    // bolsillo. v2.288.0.
    if (foco && esEntreCuentas(c)) {
      const v = foco.impacto(c)
      if (v === 0) return          // entró y salió del mismo foco: ni se nombra
      internas.push(c)
      if (v > 0) internasEntra += v
      else { internasSale += -v; salidasInternas.push({ c, v: -v }) }
      return
    }

    if (!foco) {
      // El consumo con tarjeta no sale de la caja hoy: se informa aparte para
      // que el día no parezca más barato de lo que fue.
      if (vaAlResumen(c, idsTarjeta)) {
        conTarjeta.push(c)
        const t = tocarCuenta(c.cuenta_origen_id)
        if (t) { t.credito = redondear(t.credito + monto); t.cantidad += 1 }
        return
      }
      // Mover plata entre cuentas propias no es ni ingreso ni gasto
      if (esInterna(c) && !c.recarga_id && !esRendimiento(c)) {
        internas.push(c)
        const o = tocarCuenta(c.cuenta_origen_id)
        const d2 = tocarCuenta(c.cuenta_destino_id)
        if (o)  { o.internas  = redondear(o.internas - monto); o.cantidad += 1 }
        if (d2) { d2.internas = redondear(d2.internas + monto); d2.cantidad += 1 }
        return
      }
      if (ajusteEsCorreccion(c)) return  // un ajuste de saldo no es un movimiento real
    }

    const v = foco ? foco.impacto(c) : contribucionSobrante(c)
    if (v > 0) {
      entra += v
      ingresos.push(c)
      // v2.296.0: a qué cuenta entró
      const ce = tocarCuenta(c.cuenta_destino_id)
      if (ce) { ce.entra = redondear(ce.entra + v); ce.cantidad += 1 }
      const fuente = String(c.emisor || '').trim() || 'Sin origen'
      porFuente[fuente] = (porFuente[fuente] || 0) + v
      const clase = esRendimiento(c) ? 'Rendimiento'
        : c.clase_ingreso === 'reintegro' ? 'Reintegro'
        : c.tipo === 'transferencia_recibida' ? 'Transferencia'
        : 'Otro ingreso'
      porClase[clase] = (porClase[clase] || 0) + v
      return
    }
    if (v < 0) {
      salidasCaja.push({ c, v: -v })
      // v2.296.0: de qué cuenta salió
      const cs = tocarCuenta(c.cuenta_origen_id)
      if (cs) { cs.sale = redondear(cs.sale + -v); cs.cantidad += 1 }
    }
  })

  // Los dos baldes de salidas, cada uno con su desglose completo
  const caja = armarDesglose(salidasCaja, labelCategoria, { rotularInternas: !!foco })
  const credito = armarDesglose(conTarjeta.map(c => ({ c, v: num(c.monto) })), labelCategoria)
  const todo = armarDesglose(
    [...salidasCaja, ...conTarjeta.map(c => ({ c, v: num(c.monto) }))],
    labelCategoria, { rotularInternas: !!foco })
  // v2.288.0: las pasadas a otras cuentas, con su propio desglose. No suman al
  // gasto del día, pero se pueden mirar: son las que explican el saldo.
  const entreCuentas = armarDesglose(salidasInternas, labelCategoria, { rotularInternas: true })

  // v2.224.0: de dónde vino la plata que entró
  const fuentes = Object.entries(porFuente)
    .map(([nombre, total]) => ({
      clave: nombre, label: nombre, total: redondear(total),
      pct: entra > 0 ? Math.round((total / entra) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total - a.total)
  const clasesIngreso = Object.entries(porClase)
    .map(([label, total]) => ({ label, total: redondear(total) }))
    .sort((a, b) => b.total - a.total)

  return {
    fecha: iso,
    cuentaId,
    cuentaIds: foco ? [...foco.ids] : null,
    cantidad: delDia.length,
    entra: redondear(entra),
    sale: caja.total,
    neto: redondear(entra - caja.total),
    gastos: caja.items,
    ingresos,
    // El desglose de la caja queda también arriba de todo: es lo que se mira
    // por defecto y lo que consumen el texto y la imagen sin elegir balde.
    categorias: caja.categorias,
    medios: caja.medios,
    lugares: caja.lugares,
    mayor: caja.mayor,
    fuentes,
    clasesIngreso,
    // v2.226.0: los tres baldes, para el filtro caja / crédito / todo
    // v2.288.0: + entreCuentas, que no es gasto pero mueve el saldo
    salidas: { caja, credito, todo, entreCuentas },
    // Los que caen en crédito por la CUENTA y no por el tipo: están cargados
    // como QR o débito pero salen de una tarjeta. Se avisan para poder
    // corregirlos, porque en el resto de la app (resumen de la tarjeta, cuotas)
    // el tipo sí manda y ahí no aparecen.
    creditoPorCuenta: conTarjeta.filter(c => !esTarjeta(c.tipo)),
    // Lo que no toca la caja hoy, pero pasó.
    // v2.288.0: mirando una cuenta, el total es lo que se movió de verdad
    // (el impacto en el saldo), no el monto del comprobante.
    internas,
    totalInternas: redondear(foco
      ? internasEntra + internasSale
      : internas.reduce((s, c) => s + num(c.monto), 0)),
    internasEntra: redondear(internasEntra),
    internasSale: redondear(internasSale),
    // v2.296.0: de qué cuenta salió y a cuál entró, para el día
    porCuenta: Object.values(porCuenta)
      .map(x => ({ ...x, movido: redondear(x.entra + x.sale + x.credito) }))
      .filter(x => x.movido > 0 || x.internas !== 0)
      .sort((a, b) => b.movido - a.movido),
    conTarjeta,
    totalTarjeta: credito.total,
    vacio: delDia.length === 0,
    hasta: opciones.hasta || null,   // v2.320.0: si vino, el resumen es de un rango
  }
}

/**
 * v2.227.0: los días que tuvieron movimientos, con su total, para la barrita
 * que deja saltar de un día a otro sin cerrar el resumen.
 *
 * Se resuelve en UNA pasada sobre los comprobantes (llamar `resumenDelDia` por
 * cada día sería recorrer la lista entera N veces). Usa el mismo criterio que
 * el resumen: la caja del hogar, o el saldo de la cuenta si se pasa `cuentaId`.
 *
 * @returns [{ iso, entra, sale, cantidad }] de más viejo a más nuevo
 */
export function diasConMovimientos(comprobantes, opciones = {}) {
  const foco = focoDeCuentas(opciones)
  const idsTarjeta = new Set(
    (opciones.cuentas || []).filter(x => x?.tipo === 'tarjeta_credito').map(x => x.id))
  const porDia = {}

  ;(comprobantes || []).forEach(c => {
    const f = fechaReal(c)
    if (!f || c.moneda === 'USD') return
    if (foco && !foco.toca(c)) return

    const d = porDia[f] || (porDia[f] = { iso: f, entra: 0, sale: 0, cantidad: 0 })
    d.cantidad += 1

    // v2.288.0: mismo criterio que el resumen — pasar plata a otra cuenta tuya
    // no es gasto, así que tampoco pinta la barrita del día
    if (foco && esEntreCuentas(c)) return

    if (!foco) {
      // El crédito no salió de la caja: el día se mide por la caja, igual que
      // el número grande del resumen
      if (vaAlResumen(c, idsTarjeta)) return
      if (esInterna(c) && !c.recarga_id && !esRendimiento(c)) return
      if (ajusteEsCorreccion(c)) return
    }
    const v = foco ? foco.impacto(c) : contribucionSobrante(c)
    if (v > 0) d.entra += v
    else if (v < 0) d.sale += -v
  })

  const dias = Object.values(porDia)
    .map(d => ({ ...d, entra: redondear(d.entra), sale: redondear(d.sale) }))
    .sort((a, b) => a.iso.localeCompare(b.iso))
  const limite = opciones.limite || 0
  return limite > 0 ? dias.slice(-limite) : dias
}

/** Compara el día con el promedio de gasto de los últimos N días con movimientos. */
export function contraElPromedio(comprobantes, iso, dias = 30, cuentaId = null, cuentas = null) {
  // v2.267.0: `cuentaId` acepta una lista, para mirar varias cuentas juntas
  const foco = focoDeCuentas(Array.isArray(cuentaId) ? { cuentaIds: cuentaId } : { cuentaId })
  const hasta = iso
  const desde = (() => {
    const [y, m, d] = String(iso).split('-').map(Number)
    if (!y) return ''
    const dt = new Date(y, m - 1, d - dias)
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  })()
  if (!desde) return null

  const idsTarjeta = new Set(
    (cuentas || []).filter(x => x?.tipo === 'tarjeta_credito').map(x => x.id))
  const porDia = {}
  ;(comprobantes || []).forEach(c => {
    const f = fechaReal(c)
    if (!f || f < desde || f >= hasta) return
    if (c.moneda === 'USD') return
    if (foco) {
      // El mismo criterio que arriba: para una cuenta, lo que le salió —
      // v2.288.0: sin contar lo que se pasó a otra cuenta tuya
      if (esEntreCuentas(c)) return
      const v = foco.impacto(c)
      if (v < 0) porDia[f] = (porDia[f] || 0) + -v
      return
    }
    if (vaAlResumen(c, idsTarjeta)) return
    if (esInterna(c) && !c.recarga_id) return
    const v = contribucionSobrante(c)
    if (v < 0) porDia[f] = (porDia[f] || 0) + -v
  })
  const valores = Object.values(porDia)
  if (valores.length === 0) return null
  const promedio = valores.reduce((s, v) => s + v, 0) / valores.length
  return { promedio: redondear(promedio), dias: valores.length }
}

/** El resumen en texto, para compartirlo por WhatsApp. */
export function textoResumenDia(r, etiquetaDia, fmt) {
  const L = []
  L.push(`📅 *${etiquetaDia}*`)
  L.push('')
  if (r.entra > 0) L.push(`🟢 Entró: ${fmt(r.entra)}`)
  L.push(`🔴 Gastado: ${fmt(r.sale)}`)
  if (r.entra > 0) L.push(`${r.neto >= 0 ? '📈' : '📉'} Neto del día: ${fmt(r.neto)}`)
  if (r.totalTarjeta > 0) L.push(`▭ Con tarjeta (va al resumen): ${fmt(r.totalTarjeta)}`)

  if (r.categorias.length > 0) {
    L.push('')
    L.push('*En qué se fue:*')
    r.categorias.forEach(c => L.push(`· ${c.label}: ${fmt(c.total)} (${c.pct}%)`))
  }
  if (r.lugares.length > 0) {
    L.push('')
    L.push('*Dónde:*')
    r.lugares.slice(0, 6).forEach(l => L.push(`· ${l.nombre}: ${fmt(l.total)}`))
  }
  L.push('')
  L.push(`${r.cantidad} ${r.cantidad === 1 ? 'movimiento' : 'movimientos'} · ${APP_NOMBRE}`)
  return L.join('\n')
}
