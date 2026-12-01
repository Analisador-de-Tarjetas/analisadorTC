// src/utils/recargas.js
//
// v2.676.0: QUÉ ES UNA RECARGA CON TARJETA, EN UN SOLO LUGAR.
//
// "Quiero que cuando vea una recarga entienda inmediatamente: esta plata está
// disponible ahora, pero no es plata que gané."
//
// Una recarga (AstroPay, Mercado Pago) es un PRÉSTAMO CORTO de la tarjeta. Sus
// movimientos ya existen y están atados por `recarga_id` (v2.53.2, ver
// `recargaTarjeta.js`); lo que faltaba era que todas las pantallas contaran
// lo mismo sobre ellos. Una recarga de $100.000 al 4,5% son TRES números
// distintos y ninguno se suma con otro:
//
//   💰 $100.000  liquidez    → sube la CAJA, no los INGRESOS
//   💳 $104.500  deuda       → la tarjeta, en 1 pago, próximo resumen
//   💸   $4.500  comisión    → el ÚNICO gasto de la operación (costo financiero)
//
// ⚠️ La recarga NO es ingreso genuino: si lo fuera, el mes en que más te
// endeudaste parecería el mes en que mejor te fue. Y NO es gasto de consumo:
// el gasto aparece después, cuando usás esa plata para comprar algo.
import { claseDeIngreso } from './claseIngreso'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

export const CATEGORIA_RECARGA = 'recarga_tarjeta'
export const CATEGORIA_COSTO_FINANCIERO = 'costo_financiero'

/** La pata que la tarjeta te cobra (neto + comisión, en 1 pago). */
export const esCargoDeRecarga = (c) =>
  !!c?.recarga_id && (c.recarga_rol === 'cargo_tarjeta' || (!c.recarga_rol && c.tipo === 'pago_tarjeta'))

/**
 * ¿Esta ENTRADA de plata es una recarga?
 *
 * Las que se cargaron con el botón 💳 Recargar traen `recarga_id`. Las viejas,
 * o las que se cargaron a mano como una transferencia recibida, se reconocen
 * porque alguien les puso el tipo "Recarga" en ¿Qué tipo de ingreso es?.
 */
export function esEntradaDeRecarga(c, dicc = null) {
  if (c?.tipo !== 'transferencia_recibida') return false
  if (c.recarga_id) return c.recarga_rol ? c.recarga_rol === 'ingreso_cuenta' : true
  return claseDeIngreso(c, dicc) === 'recarga'
}

/**
 * La comisión de una recarga, mirando la pata del cargo.
 *
 * ⚠️ Sale de los MONTOS guardados (cargo − lo que entró) cuando se tienen las
 * dos patas — la regla de `armarRecarga` (v2.533.0): si alguien editó una pata,
 * hay que ver lo que quedó, no recalcular el %. Sin la otra pata, se deduce del
 * % guardado: cargo × pct / (100 + pct).
 */
export function comisionDeRecarga(cargo, comprobantes = null) {
  if (!esCargoDeRecarga(cargo)) return 0
  const total = num(cargo.monto)
  if (Array.isArray(comprobantes)) {
    const entrada = comprobantes.find(c => c?.recarga_id === cargo.recarga_id
      && (c.recarga_rol === 'ingreso_cuenta' || (!c.recarga_rol && c.tipo === 'transferencia_recibida')))
    if (entrada) return r2(Math.max(0, total - num(entrada.monto)))
  }
  const pct = num(cargo.recarga_pct)
  return pct > 0 ? r2(total * pct / (100 + pct)) : 0
}

/**
 * 💳 EL FINANCIAMIENTO DE UNA LISTA DE MOVIMIENTOS: cuánta plata se consiguió
 * con recargas y cuánto costó conseguirla.
 *
 * Recibe los movimientos del período YA filtrados —así el número es el mismo
 * que el de la pantalla que los filtró— y, aparte, todos, para encontrar la
 * pata del cargo aunque haya quedado en otro mes.
 *
 * Cada recarga se cuenta UNA vez (por `recarga_id`), aunque tenga tres patas.
 * Solo pesos: sumar dólares con pesos daría un número que no existe.
 *
 * @returns { liquidez, costo, deuda, recargas, items: [{ id, fecha, neto, comision, total, via }] }
 */
export function financiamientoDe(movs = [], todos = movs, dicc = null) {
  const lista = Array.isArray(todos) ? todos : []
  const porId = new Map()
  for (const c of Array.isArray(movs) ? movs : []) {
    if ((c?.moneda || 'ARS') !== 'ARS' || !esEntradaDeRecarga(c, dicc)) continue
    const id = c.recarga_id || `suelta_${c.id}`
    if (!porId.has(id)) porId.set(id, { id, entradaId: c.id, fecha: c.fecha || '', neto: num(c.monto),
      via: c.recarga_via || c.receptor || '',
      // v2.679.0: en qué se fue (lo guarda la pata que ENTRA, la de la liquidez)
      destino: destinoDeLaRecarga(c) })
  }
  for (const it of porId.values()) {
    const cargo = it.id.startsWith('suelta_') ? null : lista.find(c => c.recarga_id === it.id && esCargoDeRecarga(c))
    it.comision = cargo ? comisionDeRecarga(cargo, lista) : 0
    it.total = cargo ? r2(num(cargo.monto)) : it.neto
  }
  const items = [...porId.values()].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
  return {
    liquidez: r2(items.reduce((s, x) => s + x.neto, 0)),
    costo: r2(items.reduce((s, x) => s + x.comision, 0)),
    deuda: r2(items.reduce((s, x) => s + x.total, 0)),
    recargas: items.length,
    items,
  }
}

/**
 * v2.906.0: LAS TRES PLATAS DE CADA RECARGA, como piezas con fecha, para
 * compararlas mes a mes con `compararPor` (desglose.js) igual que el resto de
 * Movimientos (`movs` = los que se miran, `todos` = el hogar, para hallar el
 * cargo de cada recarga): `liquidez` (lo que pediste y entró), `costo` (la comisión) y
 * `total` (lo que cobra la tarjeta = liquidez + costo). Salen de
 * `financiamientoDe`, así cada mes suma lo mismo que el bloque.
 * ⚠️ Son tres claves que NO se suman entre sí: total ya incluye a las otras dos.
 */
export function piezasDeFinanciamiento(movs = [], todos = movs, dicc = null) {
  return financiamientoDe(movs, todos, dicc).items.flatMap(it => [
    { fecha: it.fecha, monto: it.neto, que: 'liquidez' },
    { fecha: it.fecha, monto: it.comision, que: 'costo' },
    { fecha: it.fecha, monto: it.total, que: 'total' },
  ])
}

/** El de un mes (por la fecha del movimiento, como la lista de Movimientos). */
export function financiamientoDelMes(comprobantes = [], mes = '', dicc = null) {
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  return financiamientoDe(lista.filter(c => String(c?.fecha || '').slice(0, 7) === mes), lista, dicc)
}

function restarMeses(mesKey, n) {
  const [y, m] = String(mesKey).split('-').map(Number)
  const d = new Date(y, (m - 1) - n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * La evolución: mes a mes, cuánto se financió con recargas y cuánto costó.
 * Sirve para ver si la dependencia de las recargas baja.
 *
 * @returns [{ mes, liquidez, costo, recargas }] del más viejo al más nuevo
 */
export function serieDeFinanciamiento(comprobantes = [], hasta = '', meses = 6, dicc = null) {
  if (!hasta) return []
  const out = []
  for (let i = meses - 1; i >= 0; i--) {
    const mes = restarMeses(hasta, i)
    const f = financiamientoDelMes(comprobantes, mes, dicc)
    // v2.679.0: y en qué se fue, mes a mes
    out.push({ mes, liquidez: f.liquidez, costo: f.costo, recargas: f.recargas,
               reparto: repartoDeRecargas(f.items) })
  }
  return out
}

/**
 * ¿Mostrar "🟢 Mes sin recargas"? Solo si el hogar USA recargas: en un hogar
 * que nunca recargó, decir "mes sin recargas" todos los meses es ruido.
 * Es un dato, no una nota: no dice bueno ni malo.
 */
export function mesSinRecargas(serie = []) {
  if (!serie.length) return false
  const ultimo = serie[serie.length - 1]
  return ultimo.recargas === 0 && serie.slice(0, -1).some(m => m.recargas > 0)
}

// ─── v2.677.0: LAS PALABRAS, TAMBIÉN EN UN SOLO LUGAR ───
// El detalle, las ayudas y el panel de Caja dicen lo mismo con las mismas
// palabras: tres textos parecidos terminan diciendo tres cosas distintas.
export const TEXTO_RECARGA =
  'No es plata ganada. Es liquidez que obtuviste usando la tarjeta. Cuenta en Caja porque la podés usar hoy; no cuenta como Ingreso. Solo la comisión es un gasto real de la operación.'
export const TEXTO_FINANCIAMIENTO =
  'Dinero que obtuviste usando el crédito de tus tarjetas. Está disponible en Caja, pero no es un ingreso ganado.'

/**
 * v2.677.0: DE DÓNDE SALE LA CAJA DEL MES, en piezas que se pueden mostrar.
 *
 * ⚠️ v2.678.0: LAS DOS IDENTIDADES QUE NO PUEDEN CONTRADECIRSE:
 *
 *     SOBRANTE        = ingresos genuinos − egresos
 *     CAJA DISPONIBLE = ingresos genuinos + recargas − egresos = SOBRANTE + recargas
 *     CAJA SIN RECARGAS = CAJA DISPONIBLE − recargas = SOBRANTE
 *
 * Con recargas, caja disponible ≠ sobrante. La v2.677.0 los había igualado.
 *
 * ⚠️ "Liquidez obtenida" y "Financiamiento utilizado" son el MISMO número
 * (`recargas`), mirado de dos lados: nunca se suman entre sí.
 */
export function composicionDeCaja({ ingresos = 0, recargas = 0, egresos = 0 } = {}) {
  const sobrante = r2(num(ingresos) - num(egresos))
  const caja = r2(sobrante + num(recargas))
  return {
    ingresos: r2(ingresos),
    recargas: r2(recargas),
    egresos: r2(egresos),
    sobrante,
    caja,
    sinRecargas: r2(caja - num(recargas)),   // = sobrante, por construcción
  }
}

const fmtP = (v) => '$ ' + Math.round(Math.abs(num(v))).toLocaleString('es-AR')

/**
 * v2.930.0: 🧮 DE QUÉ ESTÁ HECHO EL SOBRANTE — el mismo número del tile,
 * desarmado, y en palabras por qué da lo que da.
 *
 * Caja:    sobrante = ingresos genuinos − egresos (cada medio, con el pago de
 *          resúmenes), y caja disponible = sobrante + recargas.
 * Consumo: sobrante = ingresos − (egresos sin resúmenes + compras con tarjeta).
 * ⚠️ No calcula nada nuevo: entra lo que el panel ya sumó (`egresoPorTipo`,
 * `pagoResumen`, `gastoTarjeta`…) y las partes suman EXACTO el sobrante.
 * La lectura son reglas fijas sobre esos números: dice cuánto, nunca "mal".
 *
 * @param o.egresoPorTipo  { medio: monto } (los de `medioDeEgreso`)
 * @param o.etiquetaMedio  (medio) → texto
 * @param o.deuda          lo que las recargas del mes cobra la tarjeta (con el costo)
 * @param o.enCurso        el mes no terminó
 */
export function composicionDelSobrante({ modo = 'caja', ingresos = 0, egresoPorTipo = {}, recargas = 0,
                                         pagoResumen = 0, gastoTarjeta = 0, deuda = 0, enCurso = false,
                                         etiquetaMedio = (m) => m } = {}) {
  const entradas = Object.entries(egresoPorTipo || {}).filter(([, v]) => num(v) > 0)
  const egresosCaja = r2(entradas.reduce((s, [, v]) => s + num(v), 0))
  let partes
  if (modo === 'consumo') {
    const sinResumen = r2(egresosCaja - num(pagoResumen))
    partes = [
      { id: 'caja', label: 'Lo que salió de tus cuentas (sin pagar resúmenes)', monto: sinResumen },
      { id: 'tarjeta', label: '💳 Compras con tarjeta del mes', monto: r2(gastoTarjeta) },
    ].filter(p => p.monto > 0)
  } else {
    partes = entradas.map(([id, v]) => ({ id, label: etiquetaMedio(id), monto: r2(v) }))
      .sort((a, b) => b.monto - a.monto)
  }
  const egresos = r2(partes.reduce((s, p) => s + p.monto, 0))
  const sobrante = r2(num(ingresos) - egresos)
  const caja = modo === 'caja' ? composicionDeCaja({ ingresos, recargas, egresos }) : null

  const lectura = []
  if (sobrante < 0) {
    lectura.push({ id: 'salioMas', texto: `Salió ${fmtP(sobrante)} más de lo que entró de tus ingresos.` })
    if (modo === 'caja' && num(pagoResumen) > 0) {
      lectura.push({ id: 'resumenes', texto: `De lo que salió, ${fmtP(pagoResumen)} fue pagar resúmenes de tarjeta: compras de meses anteriores (con las recargas que se usaron entonces).` })
    }
    if (modo === 'caja' && num(recargas) > 0) {
      lectura.push(caja.caja >= 0
        ? { id: 'cubrieronRecargas', texto: `Ese hueco lo taparon las recargas con tarjeta (${fmtP(recargas)}): por eso la caja disponible queda en +${fmtP(caja.caja)}.${num(deuda) > 0 ? ` Esa plata vuelve en los resúmenes como ${fmtP(deuda)}, con el costo.` : ''}` }
        : { id: 'noAlcanzaron', texto: `Las recargas con tarjeta (${fmtP(recargas)}) taparon una parte: la caja igual queda en −${fmtP(caja.caja)}.` })
      if (num(pagoResumen) > 0) {
        lectura.push({ id: 'rueda', texto: 'Si cada mes se recarga para pagar el resumen del anterior, el sobrante queda negativo más o menos por lo que se recarga: es deuda que pasa de un mes al otro. Baja cuando lo que entra alcanza sin recargar.' })
      }
    } else if (modo === 'caja') {
      lectura.push({ id: 'saldoAnterior', texto: 'Sin recargas, la diferencia salió de plata que ya estaba en las cuentas.' })
    }
    if (modo === 'consumo') {
      lectura.push({ id: 'consumo', texto: 'Acá las compras con tarjeta cuentan el mes en que las hacés, aunque se paguen después.' })
    }
  } else {
    lectura.push({ id: 'entroMas', texto: `Entró ${fmtP(sobrante)} más de lo que salió.` })
  }
  if (enCurso) lectura.push({ id: 'enCurso', texto: 'El mes no terminó: si faltan cobros o pagos, el número todavía cambia.' })
  return { modo, ingresos: r2(ingresos), partes, egresos, sobrante, caja, recargas: r2(recargas), lectura }
}

// ─── v2.679.0: EN QUÉ SE FUE LA PLATA DE LAS RECARGAS ───
//
// "Que sea un número donde pueda ver en qué se ha ido la recarga: de 3
// millones, un millón y medio se fue a pagar la tarjeta, 500 mil a comida..."
//
// Mientras las recargas existan, la pregunta que importa es PARA QUÉ: recargar
// para pagar la tarjeta es patear la deuda un mes; recargar para comer es que
// lo que entra no alcanza para vivir. Son dos problemas distintos y el total
// solo no los separa.
//
// Se guarda en la pata que ENTRA (`recarga_destino: { tarjeta: 1500000, ... }`)
// y se puede REPARTIR: una recarga de $500.000 puede ser $300.000 para la
// tarjeta y $200.000 para el súper. Lo que no se asignó queda "sin marcar" —
// no se inventa un destino.
//
// ⚠️ Es un dato aparte: NO cambia ingresos, caja, sobrante, comisión ni tarjeta.
// Los de fábrica. v2.681.0: son un PUNTO DE PARTIDA — el hogar los renombra,
// les cambia el ícono, los ordena, los oculta y suma los suyos
// (`hogar.destinosRecarga`, lo arma `armarDestinosRecarga`). El `id` de uno
// de fábrica no cambia nunca: es lo que tienen guardado las recargas.
export const DESTINOS_RECARGA = [
  { id: 'tarjeta',    icono: '💳', label: 'Pagar la tarjeta' },
  { id: 'comida',     icono: '🛒', label: 'Comida y súper' },
  { id: 'servicios',  icono: '🏠', label: 'Servicios y fijos' },
  { id: 'movilidad',  icono: '⛽', label: 'Movilidad y nafta' },
  { id: 'salud',      icono: '💊', label: 'Salud y farmacia' },
  { id: 'colegio',    icono: '🎒', label: 'Colegio y chicos' },
  { id: 'deudas',     icono: '🏦', label: 'Deudas y préstamos' },
  { id: 'extra',      icono: '✨', label: 'Extras y salidas' },
  { id: 'otro',       icono: '📦', label: 'Otro' },
]

/**
 * v2.681.0: LA LISTA DEL HOGAR: la guardada (con su orden, nombres, íconos,
 * ocultos y propios) + los de fábrica que falten al final. Un destino de
 * fábrica no se puede borrar —solo ocultar—: hay recargas que lo usan.
 */
export function armarDestinosRecarga(hogar) {
  const guardados = Array.isArray(hogar?.destinosRecarga) ? hogar.destinosRecarga : []
  const vistos = new Set()
  const out = []
  for (const d of guardados) {
    const id = String(d?.id || '').trim()
    if (!id || vistos.has(id)) continue
    vistos.add(id)
    const base = DESTINOS_RECARGA.find(x => x.id === id)
    out.push({
      id,
      icono: String(d.icono || base?.icono || '📦').trim(),
      label: String(d.label || base?.label || 'Sin nombre').trim(),
      oculto: d.oculto === true,
      propio: !base,
    })
  }
  for (const d of DESTINOS_RECARGA) if (!vistos.has(d.id)) out.push({ ...d, oculto: false, propio: false })
  return out
}

/**
 * Cómo se ve un destino. Con la lista del hogar si se la pasan; un id que ya
 * no está (un destino propio que se borró) se muestra como tal, no se pierde.
 */
export const destinoInfo = (id, lista = DESTINOS_RECARGA) =>
  (lista || DESTINOS_RECARGA).find(d => d.id === id)
  || DESTINOS_RECARGA.find(d => d.id === id)
  || { id, icono: '📦', label: 'Destino borrado' }

/** Un id nuevo para un destino propio. Sin puntos ni barras: es clave de un mapa. */
export const nuevoIdDestino = () => `d_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/**
 * El reparto guardado en una recarga, limpio: solo montos positivos.
 * ⚠️ v2.681.0: el id se RESPETA aunque no sea de fábrica —puede ser uno propio
 * del hogar—. Antes caía en "otro", y con destinos propios eso borraría el
 * dato de quien lo cargó.
 */
export function destinoDeLaRecarga(c) {
  const crudo = c?.recarga_destino
  const out = {}
  if (!crudo || typeof crudo !== 'object') return out
  for (const [k, v] of Object.entries(crudo)) {
    const n = r2(v)
    const id = String(k || '').trim()
    if (!(n > 0) || !id) continue
    out[id] = r2((out[id] || 0) + n)
  }
  return out
}

/** "Todo para X": el reparto de una recarga entera a un solo destino. */
export const todoPara = (destinoId, neto) => (destinoId && neto > 0 ? { [destinoId]: r2(neto) } : {})

/**
 * 📊 EL REPARTO: de toda la liquidez del período, cuánto fue a cada destino.
 *
 * Recibe los `items` de `financiamientoDe` (una vez por recarga). Lo asignado
 * de más en una recarga (repartir $600.000 de una de $500.000) se recorta al
 * neto: el reparto nunca puede sumar más que la plata que entró.
 *
 * @returns { destinos: [{ id, icono, label, monto, recargas }], sinMarcar, total }
 *          destinos ordenados de mayor a menor, solo los que tienen plata
 */
export function repartoDeRecargas(items = [], lista = DESTINOS_RECARGA) {
  const acc = {}
  let sinMarcar = 0, total = 0
  for (const it of Array.isArray(items) ? items : []) {
    const neto = num(it.neto)
    total += neto
    let queda = neto
    for (const [id, monto] of Object.entries(it.destino || {})) {
      const m = Math.min(num(monto), queda)
      if (!(m > 0)) continue
      acc[id] = acc[id] || { monto: 0, recargas: 0 }
      acc[id].monto = r2(acc[id].monto + m)
      acc[id].recargas += 1
      queda = r2(queda - m)
    }
    sinMarcar = r2(sinMarcar + Math.max(0, queda))
  }
  const destinos = Object.entries(acc)
    .map(([id, v]) => ({ ...destinoInfo(id, lista), id, ...v }))
    .sort((a, b) => b.monto - a.monto)
  return { destinos, sinMarcar, total: r2(total) }
}

/**
 * v2.680.0: LAS RECARGAS DE UNA CUENTA en un período.
 *
 * Una recarga toca la cuenta por cualquiera de sus patas: entra ahí (AstroPay),
 * sale de ahí hacia otra (Mercado Pago → Brubank), o es la tarjeta que la
 * cobra. Se juntan los `recarga_id` de los movimientos de la cuenta y se
 * cuenta cada recarga UNA vez, por su pata que entra — la misma cuenta que
 * `financiamientoDe`, así este número y el de Caja del mes no pueden diferir.
 *
 * @param movsDeLaCuenta los movimientos de ESA cuenta, ya filtrados por período
 * @param comprobantes   todos (para encontrar las otras patas)
 */
export function recargasDeCuenta(movsDeLaCuenta = [], comprobantes = [], dicc = null) {
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  const ids = new Set((Array.isArray(movsDeLaCuenta) ? movsDeLaCuenta : [])
    .map(c => c?.recarga_id).filter(Boolean))
  // Las cargadas a mano (sin recarga_id) solo pueden tocar la cuenta como entrada
  const sueltas = (movsDeLaCuenta || []).filter(c => !c?.recarga_id && esEntradaDeRecarga(c, dicc))
  const entradas = [...lista.filter(c => c?.recarga_id && ids.has(c.recarga_id) && esEntradaDeRecarga(c, dicc)), ...sueltas]
  return financiamientoDe(entradas, lista, dicc)
}
