// src/utils/topes.js
//
// v2.519.0: EL TOPE DE UNA CATEGORÍA (Y DE UN BLOQUE).
//
// Ya hubo un intento de esto y se sacó: la v2.297.0 eliminó la solapa 🎯
// Presupuesto porque "los topes por categoría nunca se usaron y quedaba una
// solapa entera pidiendo que le cargues números a mano para decirte algo que
// el Dashboard ya te muestra".
//
// El diagnóstico de entonces era correcto pero incompleto. El problema no era
// el tope: era DÓNDE aparecía. Un número que solo se ve entrando a una pantalla
// aparte, después de gastar, no cambia ninguna decisión. El mismo número
// mostrado EN EL MOMENTO DE CARGAR EL GASTO —"con este vas 92% de lo que te
// pusiste en Antojos"— sí, porque ahí todavía se puede no hacerlo.
//
// Por eso este archivo calcula dos cosas y no una:
//
//   dónde vas         gastado ÷ tope
//   dónde vas CON ESTE   (gastado + lo que estás por cargar) ÷ tope
//
// El segundo es el que sirve al cargar, y es el que decide el color.
//
// ⚠️ NO define qué es "gastado": eso lo contesta `gastoRealPorCategoria`
// (utils/gastoReal.js), la misma función que usa la pantalla de Categorías.
// Un tope que contara distinto que la pantalla sería un tope en el que nadie
// puede confiar. En particular, una compra con tarjeta cuenta el día que la
// hacés y por el precio COMPLETO, no de a cuotas: si te comiste $90.000 de
// restaurantes, ese tope está gastado hoy aunque lo pagues en seis veces.
//
// ⚠️ v2.523.0: ESTE ARCHIVO NO SABE QUÉ ES UN BLOQUE NI QUÉ ES UNA FINALIDAD.
// Calcula "un tope" y nada más. Quién afecta a qué presupuesto lo arma
// `utils/impacto.js`, que es la única función central que las pantallas llaman.

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** A partir de acá el tope "está cerca". Antes de eso no hace falta avisar nada. */
export const UMBRAL_CERCA = 80

/**
 * EL SEMÁFORO, v2.523.0: CUATRO BANDAS, LAS MISMAS EN TODAS LAS PANTALLAS.
 *
 *   🟢  0–79 %   vas bien
 *   🟡 80–99 %   cerca del límite
 *   🟠 100–109 % te pasaste
 *   🔴 110 % +   te pasaste bastante
 *
 * Hasta la v2.522.0 eran tres bandas y "pasado" empezaba en 100: pasarse por
 * $500 se veía igual de rojo que pasarse por $80.000, y no es lo mismo ni de
 * lejos. La cuarta banda es la que separa "corregí el mes que viene" de "esto
 * ya se fue de las manos".
 *
 * El color NUNCA va solo: cada banda tiene su ícono y su texto, porque un
 * informe impreso o alguien que no distingue rojo de verde tienen que leer lo
 * mismo.
 *
 * ⚠️ Excepción a propósito a "un rol, un color" (ver CLAUDE.md): esto es una
 * escala de CUATRO pasos y necesita cuatro tonos distinguibles entre sí, igual
 * que `ESTILOS_PLAN` en tarjetas. `orange` vive acá y en ningún otro lado.
 */
export const ESTADOS = {
  ok:       { id: 'ok',       tono: 'emerald', icono: '🟢', label: 'Vas bien',
              desde: 0,   hasta: UMBRAL_CERCA },
  cerca:    { id: 'cerca',    tono: 'amber',   icono: '🟡', label: 'Cerca del límite',
              desde: UMBRAL_CERCA, hasta: 100 },
  excedido: { id: 'excedido', tono: 'orange',  icono: '🟠', label: 'Te pasaste del tope',
              desde: 100, hasta: 110 },
  pasado:   { id: 'pasado',   tono: 'rose',    icono: '🔴', label: 'Muy por encima del tope',
              desde: 110, hasta: Infinity },
}

/** Las bandas en orden, de mejor a peor. Para pintar leyendas sin repetirlas. */
export const BANDAS = [ESTADOS.ok, ESTADOS.cerca, ESTADOS.excedido, ESTADOS.pasado]

/** En qué banda cae un porcentaje. Es LA función del semáforo: no hay otra. */
export function bandaDe(pct) {
  const p = num(pct)
  if (p >= ESTADOS.pasado.desde) return ESTADOS.pasado
  if (p >= ESTADOS.excedido.desde) return ESTADOS.excedido
  if (p >= ESTADOS.cerca.desde) return ESTADOS.cerca
  return ESTADOS.ok
}

/**
 * @param o.tope    el tope mensual. 0, null o negativo = no hay tope puesto
 * @param o.gastado lo que ya se gastó en el período
 * @param o.sumando lo que se está por cargar AHORA (0 si solo se está mirando)
 */
export function estadoDeTope({ tope = 0, gastado = 0, sumando = 0 } = {}) {
  const t = num(tope)
  const g = r2(gastado)
  const s = r2(sumando)
  if (!(t > 0)) {
    // Sin tope no hay estado. Devolver 0% sería decir "vas bárbaro" sobre algo
    // que nadie limitó.
    return { hay: false, tope: 0, gastado: g, sumando: s, restante: null, disponible: null,
             pct: null, pctConEste: null, proyectado: r2(g + s),
             estado: ESTADOS.ok, seExcedeConEste: false, dejaJusto: false, exceso: 0 }
  }
  const proyectado = r2(g + s)
  const pct = Math.round((g / t) * 1000) / 10
  const pctConEste = Math.round((proyectado / t) * 1000) / 10
  const exceso = proyectado > t ? r2(proyectado - t) : 0

  return {
    hay: true, tope: r2(t), gastado: g, sumando: s,
    // Lo que queda DESPUÉS de este gasto (negativo si se pasó)…
    restante: r2(t - proyectado),
    // …y lo que quedaba ANTES, que es el "te quedan $X" de las pantallas que
    // solo miran cómo viene el mes.
    // ⚠️ Lo que queda ANTES de este gasto. El de DESPUÉS ya existe y se llama
    // `restante` (`tope − proyectado`): agregar un `disponibleDespues` habría
    // sido un segundo nombre para el mismo número.
    disponible: r2(t - g),
    pct, pctConEste, proyectado,
    // El color lo decide dónde quedás CON este gasto, no dónde venías: es la
    // pregunta que se está haciendo el que está cargando.
    estado: bandaDe(pctConEste),
    // Se pasa POR ESTE gasto: venía bien y este lo cruza. Es distinto de
    // "ya estaba pasado", y la frase que hay que decir no es la misma.
    seExcedeConEste: s > 0 && proyectado > t && g <= t,
    // "Este te deja justo": todavía no te pasaste, pero este gasto se come lo
    // que quedaba. v2.523.0 dejó de ser un color propio —el semáforo tiene
    // cuatro bandas y ninguna es esta— y pasó a ser lo que es: un matiz del
    // texto, que solo aplica si es ESTE gasto el que te lleva ahí.
    dejaJusto: s > 0 && pctConEste >= UMBRAL_CERCA && pctConEste < 100 && pct < UMBRAL_CERCA,
    exceso,
  }
}

// ─── EL TOPE ES DE UN MES ────────────────────────────────────────────────────
//
// v2.520.0: no es el mismo número para siempre. Diciembre no es marzo: hay
// meses con vacaciones, con regalos o con el colegio arrancando, y un tope que
// no puede cambiar es un tope que se ignora tres meses al año.
//
// Se guardan DOS cosas y las dos hacen falta:
//
//   `topes: { '2026-09': 200000 }`  el número de ESE mes
//   `tope: 150000`                  el de todos los demás
//
// El de todos los demás no es una comodidad: es lo que hace que el tope siga
// existiendo en octubre sin que nadie se acuerde de cargarlo. Pedir el número
// mes a mes es exactamente lo que hizo fracasar el primer intento (v2.297.0).
//
// Y el orden importa: manda el del mes. Poner $300.000 en diciembre no cambia
// lo que valía en noviembre ni lo que va a valer en enero.
//
// ⚠️ v2.523.0: cambiar el tope a mitad de mes NO toca lo gastado. El gastado
// sale de los movimientos; el tope es solo el número contra el que se compara.
// Subir el límite de $200.000 a $250.000 deja $180.000 gastados de $250.000,
// nunca "$180.000 recalculados".

/** El tope que rige en ese mes: el del mes si lo tiene, si no el de siempre. */
export function topeDelMes(entidad, mes = '') {
  const porMes = entidad?.topes
  if (porMes && typeof porMes === 'object' && mes) {
    const propio = porMes[mes]
    // Un 0 guardado a propósito es "este mes sin tope", y NO cae en el de
    // siempre: es una decisión, no un dato que falta.
    if (propio !== undefined && propio !== null && propio !== '') return num(propio)
  }
  return num(entidad?.tope)
}

/** ¿El tope de este mes es propio, o es el de siempre? Para poder decirlo. */
export const topeEsDelMes = (entidad, mes = '') => {
  const v = entidad?.topes?.[mes]
  return v !== undefined && v !== null && v !== ''
}

/** El mapa de topes por mes con uno cambiado. Vacío = sacar el de ese mes. */
export function conTopeDelMes(entidad, mes, valor) {
  const previos = { ...(entidad?.topes || {}) }
  if (valor === '' || valor === null || valor === undefined) delete previos[mes]
  else previos[mes] = num(valor)
  return previos
}

// ═══════════════════════════════════════════════════════════════════════════
// v2.552.0: EL TOPE DE LA SEMANA
// ═══════════════════════════════════════════════════════════════════════════
//
// "Me gustaría que podamos configurar un tope semanal: yo dispongo de $500.000
// para cuatro semanas, eso se divide, y cuando cargue el gasto me tiene que ir
// diciendo qué me queda de esta semana."
//
// El tope del MES contesta "¿cómo vengo?" y llega tarde: el día 20 ya no se
// puede hacer nada con lo que se gastó el 3. El de la SEMANA es una decisión
// que todavía se puede tomar — quedan tres días y $12.000, o no quedan.
//
// Se guarda igual que el mensual y por las mismas razones:
//
//   semanas: { 'YYYY-Www': n }   la semana puntual
//   topeSemana: n                el de todas las semanas
//
// El de siempre es lo que hace que exista sin que nadie lo cargue cada lunes.
// Un 0 guardado en una semana es "esta semana sin tope" y NO cae en el de
// siempre: es una decisión, no un dato que falta.
//
// ⚠️ LA SEMANA ES LUNES A DOMINGO (norma ISO), no "los últimos 7 días" ni
// "del 1 al 7". Es como se piensa una semana acá: el finde es el final, no el
// principio, y así el gasto del sábado cae en la semana que uno esperaba.
//
// ⚠️ Y una semana puede cruzar dos meses. El gasto del 31 de agosto y el del
// 1 de septiembre pueden ser la misma semana y meses distintos: los dos topes
// miden cosas distintas y no tienen por qué coincidir.

const dosDigitos = (n) => String(n).padStart(2, '0')

/** El lunes de la semana de esa fecha, como Date local. */
function lunesDe(fechaISO) {
  const [a, m, d] = String(fechaISO || '').split('-').map(Number)
  if (!a || !m || !d) return null
  const f = new Date(a, m - 1, d)
  // getDay(): domingo = 0. El lunes es el arranque, así que el domingo
  // pertenece a la semana que EMPEZÓ el lunes anterior.
  const dia = (f.getDay() + 6) % 7
  f.setDate(f.getDate() - dia)
  return f
}

const aISO = (f) => `${f.getFullYear()}-${dosDigitos(f.getMonth() + 1)}-${dosDigitos(f.getDate())}`

/**
 * La clave de la semana de una fecha: 'YYYY-Www' (ISO 8601).
 *
 * El año de la clave es el de la semana, no el de la fecha: el 1 de enero de
 * 2027 cae miércoles, así que el 31 de diciembre de 2026 y el 1 de enero de
 * 2027 son la MISMA semana y comparten clave.
 */
export function semanaDe(fechaISO) {
  const lunes = lunesDe(fechaISO)
  if (!lunes) return ''
  // El jueves de esa semana define el año ISO
  const jueves = new Date(lunes)
  jueves.setDate(lunes.getDate() + 3)
  const primero = new Date(jueves.getFullYear(), 0, 1)
  const semana = Math.ceil((((jueves - primero) / 86400000) + 1) / 7)
  return `${jueves.getFullYear()}-W${dosDigitos(semana)}`
}

/** El lunes y el domingo de una semana, para poder mostrarla. */
export function rangoDeSemana(fechaISO) {
  const lunes = lunesDe(fechaISO)
  if (!lunes) return null
  const domingo = new Date(lunes)
  domingo.setDate(lunes.getDate() + 6)
  return { desde: aISO(lunes), hasta: aISO(domingo), clave: semanaDe(fechaISO) }
}

/** La semana siguiente a una fecha (para armar una serie de semanas). */
export const semanaSiguiente = (fechaISO) => {
  const lunes = lunesDe(fechaISO)
  if (!lunes) return ''
  lunes.setDate(lunes.getDate() + 7)
  return aISO(lunes)
}

/** El tope que rige esa semana: el suyo si lo tiene, si no el de siempre. */
export function topeDeSemana(entidad, semana = '') {
  const porSemana = entidad?.semanas
  if (porSemana && typeof porSemana === 'object' && semana) {
    const propio = porSemana[semana]
    if (propio !== undefined && propio !== null && propio !== '') return num(propio)
  }
  return num(entidad?.topeSemana)
}

/** ¿El tope de esta semana es propio, o es el de siempre? */
export const topeEsDeLaSemana = (entidad, semana = '') => {
  const v = entidad?.semanas?.[semana]
  return v !== undefined && v !== null && v !== ''
}

/**
 * REPARTIR UN MONTO EN N SEMANAS, arrancando en una.
 *
 * "Dispongo de $500.000 para cuatro semanas" → $125.000 por semana, en esas
 * cuatro y no en las demás. Es la cuenta que el usuario haría a mano, hecha
 * por la app para que las cuatro semanas queden cargadas de una.
 *
 * ⚠️ El resto de la división va en la ÚLTIMA semana, no se pierde: con
 * $500.001 en 4, las tres primeras llevan $125.000,25 y la última $125.000,25.
 * Redondeado a centavos, la suma tiene que dar el total exacto.
 */
export function repartirEnSemanas(total, cantidad, desdeFecha) {
  const n = Math.max(Math.round(num(cantidad)), 0)
  const monto = num(total)
  if (!n || monto <= 0 || !desdeFecha) return {}
  const porSemana = r2(monto / n)
  const out = {}
  let fecha = desdeFecha
  let acumulado = 0
  for (let i = 0; i < n; i++) {
    const clave = semanaDe(fecha)
    // La última se lleva el resto para que la suma cierre exacta
    const valor = i === n - 1 ? r2(monto - acumulado) : porSemana
    out[clave] = valor
    acumulado = r2(acumulado + valor)
    fecha = semanaSiguiente(fecha)
  }
  return out
}

/** El mapa de semanas con una cambiada. Vacío = sacar el de esa semana. */
export function conTopeDeSemana(entidad, semana, valor) {
  const previos = { ...(entidad?.semanas || {}) }
  if (valor === '' || valor === null || valor === undefined) delete previos[semana]
  else previos[semana] = num(valor)
  return previos
}

/** El tope de una categoría en ese mes. Vive en el doc (propia) o en el override. */
export const topeDeCategoria = (cat, mes = '') => topeDelMes(cat, mes)

/** El tope de un bloque en ese mes. */
export const topeDeBloque = (bloque, mes = '') => topeDelMes(bloque, mes)

/**
 * ¿Qué le pasa al TOPE DEL BLOQUE si cargo este gasto en esta categoría?
 *
 * El bloque tiene su propio tope y no es la suma de los de adentro: podés
 * ponerle $300.000 a "Ocio" sin ponerle nada a ninguna de sus seis categorías.
 * Por eso se calculan por separado y los dos se muestran — pasarse del tope de
 * una categoría chica no es lo mismo que pasarse del bloque entero.
 *
 * ⚠️ Quedó como pieza interna: lo que llaman las pantallas es
 * `impactoDeMovimiento` (utils/impacto.js), que además trae la finalidad.
 */
export function topesDelGasto({
  categoria = null, bloque = null, gastadoCategoria = 0, gastadoBloque = 0, monto = 0,
  mes = '',
} = {}) {
  return {
    categoria: { ref: categoria, ...estadoDeTope({
      tope: topeDeCategoria(categoria, mes), gastado: gastadoCategoria, sumando: monto }) },
    bloque: { ref: bloque, ...estadoDeTope({
      tope: topeDeBloque(bloque, mes), gastado: gastadoBloque, sumando: monto }) },
  }
}

/** ¿Hay algo que valga la pena avisar? Lo que está en verde no interrumpe. */
export const hayQueAvisar = (t) =>
  !!(t?.categoria?.hay && t.categoria.estado.id !== 'ok')
  || !!(t?.bloque?.hay && t.bloque.estado.id !== 'ok')

/**
 * Lo que se lee arriba de la barra, en castellano.
 * Se arma acá para que la pantalla, el modal de la categoría y el informe
 * digan lo mismo.
 */
export function textoDeTope(t, fmt = (v) => String(v)) {
  if (!t?.hay) return ''
  if (t.sumando > 0 && t.seExcedeConEste) {
    return `Con este te pasás ${fmt(t.exceso)} del tope de ${fmt(t.tope)}`
  }
  if (t.proyectado > t.tope) {
    return `Ya te pasaste ${fmt(r2(t.proyectado - t.tope))} del tope de ${fmt(t.tope)}`
  }
  if (t.dejaJusto) {
    return `Este te deja justo: vas ${t.pctConEste}% de ${fmt(t.tope)} · te quedan ${fmt(t.restante)}`
  }
  if (t.sumando > 0) {
    return `Con este vas ${t.pctConEste}% de ${fmt(t.tope)} · te quedan ${fmt(t.restante)}`
  }
  return `Vas ${t.pct}% de ${fmt(t.tope)} · te quedan ${fmt(t.restante)}`
}

// ─────────────────────────────────────────────────────────────────────────────
// CUÁNTO SE LLEVA GASTADO, POR CATEGORÍA Y POR BLOQUE.
//
// El gasto sale de `gastoRealPorCategoria` —la misma función que usa la
// pantalla de Categorías— y el del bloque es la SUMA de sus categorías. No hay
// una segunda definición de "gastado" para los topes: si el tope contara
// distinto que la pantalla, sería un tope en el que nadie puede confiar.

/**
 * @param o.comprobantes  los del MES que se está mirando, ya filtrados
 * @param o.categorias    la lista de categorías del hogar
 * @param o.bloqueDe      (cat) => id del bloque visible. Lo inyecta la pantalla
 *                        (`grupoVisibleDeCategoria` necesita los bloques del hogar)
 * @param o.porCategoria  el gasto por categoría, ya calculado por quien llama
 *                        (`gastoRealPorCategoria`): así no se recalcula ni se
 *                        arrastra `gastoReal` a este archivo
 */
export function gastadoPorBloque({ categorias = [], bloqueDe = () => '', porCategoria = {} } = {}) {
  const acc = {}
  ;(Array.isArray(categorias) ? categorias : []).forEach(cat => {
    const id = bloqueDe(cat)
    if (!id) return
    acc[id] = r2((acc[id] || 0) + num(porCategoria[cat.value]))
  })
  return acc
}


// ─────────────────────────────────────────────────────────────────────────────
// v2.582.0: EL TOPE DE UNA CUENTA.
//
// "Tope de gasto a las cuentas en particular, para poder controlar la plata que
// se va."
//
// ⚠️ CONTESTA OTRA PREGUNTA QUE LOS DE CATEGORÍA Y FINALIDAD, y por eso vale
// como tope propio en vez de ser una vista más de los que ya hay:
//
//   tope de categoría  "no más de $X en supermercado"     → EN QUÉ gasto
//   tope de finalidad  "no más de $X en cosas evitables"  → PARA QUÉ gasto
//   tope de cuenta     "que no salgan más de $X por acá"  → POR DÓNDE sale
//
// Los dos primeros miran el gasto; este mira el CANAL. Sirve para lo que ningún
// otro contesta: cuánto se está yendo por la tarjeta este mes, que es lo que
// llena el resumen del mes que viene.
//
// ⚠️ Y ES **UNO** POR CUENTA, NO UNO POR CUENTA Y FINALIDAD.
//
// Un tope por cada cruce serían 16 cuentas × 7 finalidades = 112 números para
// cargar a mano. Ese es exactamente el error que ya se cometió una vez: la
// solapa 🎯 Presupuesto se sacó en la v2.297.0 "porque nunca se usó", y el
// diagnóstico de entonces —anotado en CLAUDE.md— es que el problema no era el
// tope sino cuánto pedía cargar y dónde aparecía.
//
// El desglose por finalidad existe igual, pero como LECTURA: al mirar el tope
// de la cuenta se ve en qué se fue esa plata. Eso da el control sin pedir que
// nadie cargue 112 números.

// v2.585.0: una cuenta o varias. El tope de una PERSONA mira todas sus cuentas
// a la vez, y es la misma cuenta con más ids — no una función aparte.
const comoIds = (x) => (Array.isArray(x) ? x.filter(Boolean) : (x ? [x] : []))

/** Cuánto SALIÓ de ese conjunto de cuentas en un movimiento (siempre positivo). */
function salidaDe(comp, ids, impactoDe) {
  let sale = 0
  ids.forEach(id => { const v = impactoDe(comp, id); if (v < 0) sale += -v })
  return r2(sale)
}

/**
 * LO QUE SALIÓ DE UNA CUENTA Y FUE GASTO, en el período que se le pase.
 *
 * @param cuentaId  el id de una cuenta, o la LISTA de ids (el tope de una
 *                  persona son todas sus cuentas juntas).
 *
 * ⚠️ No es "todo lo que bajó el saldo". Un traspaso a otra cuenta propia baja
 * el saldo y no es plata que se fue del hogar: contarlo haría que mover plata
 * entre cuentas consuma el tope, y el tope dejaría de medir lo que promete.
 *
 * Quién decide qué es un gasto se INYECTA (`esGasto`), para que sea la misma
 * respuesta que da `naturaleza.js` y no una segunda definición acá.
 *
 * @param o.impactoDe  (comp, cuentaId) => número con signo. Es `impactoEnCuenta`.
 * @param o.esGasto    (comp) => bool. Es `naturalezaDelMovimiento(c).esGasto`.
 */
export function gastoDeCuenta(comprobantes = [], cuentaId, { impactoDe, esGasto } = {}) {
  const ids = comoIds(cuentaId)
  if (!ids.length || typeof impactoDe !== 'function') return 0
  let total = 0
  ;(comprobantes || []).forEach(c => {
    if (typeof esGasto === 'function' && !esGasto(c)) return
    const v = salidaDe(c, ids, impactoDe)
    if (v > 0) total = r2(total + v)
  })
  return total
}

/**
 * v2.585.0: LO MISMO, PARA UNA PERSONA.
 *
 * El tope de una persona es el de TODAS sus cuentas juntas. No hay una segunda
 * cuenta acá: es `gastoDeCuenta` con la lista de ids de esa persona, que es
 * justamente por qué arriba acepta uno o varios.
 *
 * ⚠️ No hay riesgo de contar dos veces. Un movimiento sale de UNA cuenta, y el
 * traspaso de una cuenta suya a otra suya —el único caso donde dos cuentas de
 * la misma persona se tocan— ya queda afuera por `esGasto`.
 */
export const gastoDeMiembro = (comprobantes, cuentaIds, opciones) =>
  gastoDeCuenta(comprobantes, cuentaIds, opciones)

/**
 * EN QUÉ FINALIDADES se fue lo que salió de esa cuenta.
 *
 * Es la parte del pedido que sí tiene sentido: ver el desglose. Lo que no tiene
 * sentido es pedir un tope para cada uno.
 *
 * @returns [{ finalidad, total, pct }] de mayor a menor. `finalidad` puede ser
 *          null: son los movimientos que nadie clasificó todavía, y se muestran
 *          como tales en vez de repartirlos.
 */
export function porFinalidadDeCuenta(comprobantes = [], cuentaId, { impactoDe, esGasto } = {}) {
  const ids = comoIds(cuentaId)
  if (!ids.length || typeof impactoDe !== 'function') return []
  const acc = {}
  let total = 0
  ;(comprobantes || []).forEach(c => {
    if (typeof esGasto === 'function' && !esGasto(c)) return
    const v = salidaDe(c, ids, impactoDe)
    if (!(v > 0)) return
    const k = c.finalidad || ''
    acc[k] = r2((acc[k] || 0) + v)
    total = r2(total + v)
  })
  return Object.entries(acc)
    .map(([finalidad, monto]) => ({
      finalidad: finalidad || null,
      total: monto,
      pct: total > 0 ? Math.round((monto / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.total - a.total)
}

/**
 * EL ESTADO DEL TOPE DE UNA CUENTA, con la misma función que todos los demás.
 *
 * ⚠️ `estadoDeTope` no sabe qué es una cuenta —ni qué es una categoría ni una
 * finalidad—: recibe tope, gastado y lo que suma este gasto. Que el tope de
 * cuenta pase por ahí es lo que garantiza que el semáforo, el "te deja justo" y
 * las cuatro bandas sean los mismos en las tres pantallas.
 */
export function estadoTopeCuenta(cuenta, { gastado = 0, sumando = 0, mes = '' } = {}) {
  return estadoDeTope({ tope: topeDelMes(cuenta, mes), gastado, sumando })
}

/** v2.585.0: el desglose por finalidad de TODAS las cuentas de una persona. */
export const porFinalidadDeMiembro = (comprobantes, cuentaIds, opciones) =>
  porFinalidadDeCuenta(comprobantes, cuentaIds, opciones)

/**
 * v2.585.0: EL TOPE GUARDADO DE UNA PERSONA.
 *
 * Vive en `hogar.topesMiembro[uid]`, con la misma forma que todos los demás
 * (`tope` / `topes` / `topeSemana` / `semanas`) — así `topeDelMes` y
 * `topeDeSemana` lo leen sin saber que es una persona.
 *
 * ⚠️ Va en el hogar y no en un doc por miembro porque la persona no es una
 * colección: es una entrada de `hogar.miembrosInfo`. Es el mismo lugar donde
 * viven los topes de finalidad, por la misma razón.
 */
export const topesDeMiembro = (mapa, uid) => (mapa && uid && mapa[uid]) || {}
