// src/utils/impacto.js
//
// v2.523.0: LA ÚNICA FUNCIÓN QUE CALCULA TOPES.
//
// Un movimiento cae en DOS controles distintos al mismo tiempo, y son
// independientes:
//
//   🥳 el BLOQUE     ¿en qué área estoy gastando?   (Ocio, Casa, Auto…)
//   🎯 la FINALIDAD  ¿para qué hice ese gasto?      (Necesario, Extra/Ocio…)
//
// Un choripán de $20.000 suma $20.000 al bloque Ocio Y $20.000 a la finalidad
// Extra/Ocio. NO son dos gastos: son dos formas de mirar el mismo. Por eso:
//
//   ⚠️ NUNCA se suman ni se mezclan los dos topes. Bloque $60.799 de $200.000 y
//      finalidad $114.399 de $200.000 no son $400.000 de presupuesto, ni uno
//      reemplaza al otro. Este archivo no devuelve —en ningún lado— un total
//      combinado, justamente para que ninguna pantalla pueda inventarlo.
//
//   ⚠️ NUNCA se cambia la finalidad ni la categoría para que los números
//      cierren. Acá no se escribe nada: entra un movimiento y salen números.
//
//   ⚠️ NUNCA se bloquea la carga. El tope es una herramienta de control, no un
//      candado. Lo peor que puede pasar es que avise fuerte.
//
// Y una sola vez: antes de esto, `SelectCategoria` calculaba lo suyo,
// `SelectorFinalidad` lo suyo, la vista de bloques lo suyo y la de finalidades
// lo suyo. Cuatro lugares sumando lo mismo son cuatro números que tarde o
// temprano dejan de coincidir. Ahora todos llaman acá.
//
// ⚠️ Lo que NO se define acá: qué es "gastado". Lo contestan
// `gastoRealPorCategoria` y `finalidadesConCategorias`, las mismas funciones
// que arman las pantallas de Categorías y de Finalidad. En particular, una
// compra con tarjeta en 6 cuotas cuenta ENTERA el día que la hiciste, con su
// bloque y su finalidad; pagar las cuotas no crea gasto nuevo ni reclasifica
// nada (lo de las cuotas es el compromiso, que se mira en Tarjeta).

import { estadoDeTope, topeDelMes, topeDeSemana, semanaDe, gastadoPorBloque } from './topes' // v2.552.0 · v2.638.0
import { gastoRealPorCategoria } from './gastoReal'
import { finalidadesConCategorias } from './analisisCategoria'
import { bloquesDelHogar, grupoVisibleDeCategoria } from '../data/gruposCategoria'
import { finalidadInfo, topesDeFinalidad } from '../data/finalidades'
import { iconoDeCuenta } from '../services/cuentasService' // v2.630.0

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/**
 * Qué se está midiendo. Va SIEMPRE arriba del "$60.799 de $200.000": sin esto,
 * dos barras iguales con números distintos parecen un error de la app.
 */
export const MEDIDAS = {
  categoria: 'TOPE DE LA CATEGORÍA',
  bloque:    'TOPE DEL BLOQUE',
  finalidad: 'TOPE DE FINALIDAD',
  // v2.582.0: el cuarto control. Los tres de arriba miran EL GASTO —en qué,
  // en qué bloque, para qué—; este mira POR DÓNDE SALE la plata.
  cuenta:    'TOPE DE LA CUENTA',
  // v2.585.0: el quinto. La cuenta mira UN canal; la persona mira todos los
  // suyos juntos — "cuánta plata se le va a esta persona en el mes".
  miembro:   'TOPE DE LA PERSONA',
}

/** La explicación de por qué bloque y finalidad dan distinto. Una sola redacción. */
export const POR_QUE_DISTINTOS = {
  titulo: '💡 ¿Por qué estos números son diferentes?',
  cuerpo: 'El bloque mide DÓNDE gastaste. La finalidad mide PARA QUÉ gastaste. '
        + 'Un mismo movimiento puede contar en los dos controles: no son dos gastos, '
        + 'son dos formas de mirar el mismo.',
}

// v2.736.0: el MES de un gasto imputado es el imputado (plata de un adelanto
// del mes que viene → cuenta contra los topes de ESE mes, igual que en
// Categorías). La SEMANA sigue siendo la del día en que se gastó: es la
// ventana en la que la plata salió de verdad.
const mesDe = (c) => String(c?.imputado_a_mes || c?.fecha_real || c?.fecha || '').slice(0, 7)
const fechaDe = (c) => String(c?.fecha_real || c?.fecha || '').slice(0, 10)

/** Los movimientos de ese mes. `excluirId` saca el que se está editando. */
export function movimientosDelMes(comprobantes = [], mes = '', excluirId = '') {
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  return lista.filter(c => (!mes || mesDe(c) === mes) && (!excluirId || c?.id !== excluirId))
}

/**
 * Los de una SEMANA. El mismo filtro con otra ventana — y con la misma fecha
 * (`fechaDe`), que es la que decide dónde cae un gasto imputado a otro mes.
 * v2.583.0: lo necesita el tope semanal de la cuenta.
 */
export function movimientosDeLaSemana(comprobantes = [], semana = '', excluirId = '') {
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  return lista.filter(c =>
    (!semana || semanaDe(fechaDe(c)) === semana) && (!excluirId || c?.id !== excluirId))
}

/**
 * ⚠️ v2.638.0: LOS TRES MAPAS, UNA SOLA VEZ.
 *
 * `gastadoDelMes` y `gastadoDeLaSemana` tenían estas quince líneas COPIADAS,
 * palabra por palabra — en el archivo cuyo encabezado dice que existe
 * justamente para que nadie calcule un tope dos veces, y abajo de un comentario
 * que decía "es la MISMA cuenta con otro filtro: si contara distinto, la barra
 * de la semana y la del mes serían dos verdades". Lo decía y lo copiaba.
 *
 * Lo único que cambia entre las dos es QUÉ movimientos entran. Eso se decide
 * antes; de acá para adelante la cuenta es una.
 *
 * El reparto por bloque sale de `gastadoPorBloque` (`topes.js`), que ya existía
 * y era una TERCERA copia de la misma suma.
 */
function tresMapas(movs, categorias, bloquesCategoria) {
  const porCat = gastoRealPorCategoria(movs)
  const porCategoria = Object.fromEntries(
    Object.entries(porCat).map(([k, v]) => [k, r2(v?.total)]))

  // El bloque es la SUMA de sus categorías; el tope del bloque, en cambio, no
  // es la suma de los topes de adentro (son dos números independientes).
  const bloques = bloquesDelHogar(bloquesCategoria)
  const porBloque = gastadoPorBloque({
    categorias, porCategoria,
    bloqueDe: (cat) => grupoVisibleDeCategoria(cat, bloques),
  })

  const porFinalidad = {}
  const f = finalidadesConCategorias(movs)
  f.filas.forEach(fila => { porFinalidad[fila.id] = r2(fila.total) })
  if (f.sinClasificar) porFinalidad.sin = r2(f.sinClasificar.total)

  return { movimientos: movs, porCategoria, porBloque, porFinalidad, bloques }
}

/**
 * v2.938.0: los tres mapas de UNA lista de movimientos ya elegida (el período
 * de un informe). La misma cuenta que `gastadoDelMes`, sin filtrar por mes.
 */
export function gastadoDeMovimientos({ movimientos = [], categorias = [], bloquesCategoria = null } = {}) {
  return tresMapas(Array.isArray(movimientos) ? movimientos : [], categorias, bloquesCategoria)
}

/**
 * CUÁNTO SE LLEVA GASTADO EN EL MES, en las tres dimensiones a la vez.
 *
 * Se recorre la lista UNA vez y salen los tres mapas. Las pantallas que ya
 * tienen sus totales calculados igual pueden llamar esto: es el mismo cálculo.
 */
export function gastadoDelMes({
  comprobantes = [], mes = '', categorias = [], bloquesCategoria = null, excluirId = '',
} = {}) {
  const movs = movimientosDelMes(comprobantes, mes, excluirId)

  return tresMapas(movs, categorias, bloquesCategoria)
}

/**
 * v2.552.0: LO MISMO, PERO DE LA SEMANA.
 *
 * "Cuando cargue el gasto me tiene que ir diciendo qué me queda de esta
 * semana." El mes contesta cómo venís; la semana es la que todavía se puede
 * decidir — quedan tres días y $12.000, o no quedan.
 *
 * Es la MISMA cuenta que `gastadoDelMes` con otro filtro: si contara distinto,
 * la barra de la semana y la del mes serían dos verdades.
 */
export function gastadoDeLaSemana({
  comprobantes = [], semana = '', categorias = [], bloquesCategoria = null, excluirId = '',
} = {}) {
  const lista = Array.isArray(comprobantes) ? comprobantes : []
  const movs = lista.filter(c =>
    (!semana || semanaDe(fechaDe(c)) === semana) && (!excluirId || c?.id !== excluirId))

  return { ...tresMapas(movs, categorias, bloquesCategoria), semana }
}

/** Un control listo para mostrar: qué mide, de qué es, y cómo va. */
function control({ tipo, id, nombre, emoji, ref, tope, gastado, sumando,
                   topeSemana = 0, gastadoSemana = 0, semana = '' }) {
  return {
    tipo, id, ref,
    nombre, emoji,
    etiqueta: `${emoji ? `${emoji} ` : ''}${nombre}`.trim(),
    medida: MEDIDAS[tipo],
    ...estadoDeTope({ tope, gastado, sumando }),
    // v2.552.0: el mismo control, medido contra la semana. Va aparte y no
    // reemplaza al del mes: son dos ventanas de la misma plata, y la del mes
    // es la que manda para el presupuesto.
    // ⚠️ Sin `semana` no hay control semanal aunque haya tope: sin fecha no
    // sabemos qué semana es, el gastado sería 0 y la barra diría "llevás $0
    // de $100.000", que es mentira. Lo cazó una prueba.
    semana: (semana && topeSemana > 0)
      ? { clave: semana, ...estadoDeTope({ tope: topeSemana, gastado: gastadoSemana, sumando }) }
      : null,
  }
}

/**
 * v2.586.0: LOS CONTROLES DE POR DÓNDE SALE LA PLATA: la cuenta y su dueño.
 *
 * Los otros tres miran EL GASTO —en qué, en qué bloque, para qué— y viven
 * abajo de Categoría y Finalidad. Estos dos miran POR DÓNDE SALE, y desde la
 * v2.586.0 viven pegados al selector de cuenta: es el momento en que todavía
 * se puede elegir otra, que es lo único que se puede hacer con esta
 * información. Mostrarlos abajo, cuando ya elegiste todo, llegaba tarde.
 *
 * ⚠️ Salen de ACÁ y no de un cálculo propio de esa pantalla: son los mismos
 * `control()` que devuelve `impactoDeMovimiento` —misma medida, mismo semáforo
 * de cuatro bandas, misma ventana semanal—. Dos armados del mismo control son
 * dos verdades esperando a separarse.
 *
 * ⚠️ Y no se recorre la lista de movimientos acá: lo gastado llega hecho, igual
 * que en `impactoDeMovimiento`. Cada tope lo cuenta distinto (una cuenta mira
 * una, una persona mira todas las suyas) y quien sabe eso es la pantalla.
 */
export function controlesDeLaCuenta({
  monto = 0, mes = '', fecha = '',
  cuenta = null, gastadoCuenta = 0, gastadoCuentaSemana = 0,
  miembro = null, gastadoMiembro = 0, gastadoMiembroSemana = 0,
} = {}) {
  const sumando = Math.max(0, num(monto))
  const semana = fecha ? semanaDe(fecha) : ''

  // ⚠️ El "gastado" de la cuenta NO sale de `gastadoDelMes`: esa función
  // reparte el gasto por categoría y por bloque, y acá la pregunta es cuánta
  // plata salió POR ESTA CUENTA — que incluye gastos de todas las categorías y
  // excluye los traspasos a otra cuenta propia. Lo calcula `gastoDeCuenta`.
  const ctrlCuenta = cuenta ? control({
    tipo: 'cuenta', id: cuenta.id, nombre: cuenta.nombre, emoji: iconoDeCuenta(cuenta),
    ref: cuenta, tope: topeDelMes(cuenta, mes),
    gastado: num(gastadoCuenta), sumando,
    semana, topeSemana: topeDeSemana(cuenta, semana),
    // ⚠️ v2.583.0: llega calculado, como el del mes. En la v2.582.0 esto era
    // un 0 fijo, así que con un tope semanal puesto la barra decía "llevás $0
    // de $50.000" — una barra en cero sobre plata que sí se gastó es peor que
    // no mostrarla.
    gastadoSemana: num(gastadoCuentaSemana),
  }) : null

  // La PERSONA dueña de esa cuenta. Es el tope de la cuenta un escalón más
  // arriba: sus cuentas son varias y la plata que se le va es la suma de todas.
  //
  // ⚠️ NO se suma con el de la cuenta ni lo reemplaza: son dos ventanas del
  // mismo gasto, como el bloque y la finalidad. Un gasto de $10.000 en Brubank
  // consume $10.000 del tope de Brubank Y $10.000 del de su dueño.
  const ctrlMiembro = miembro ? control({
    tipo: 'miembro', id: miembro.uid || miembro.id, nombre: miembro.nombre || 'La persona',
    emoji: miembro.emoji || '👤',
    ref: miembro, tope: topeDelMes(miembro, mes),
    gastado: num(gastadoMiembro), sumando,
    semana, topeSemana: topeDeSemana(miembro, semana),
    gastadoSemana: num(gastadoMiembroSemana),
  }) : null

  const todos = [ctrlCuenta, ctrlMiembro].filter(Boolean)
  return { cuenta: ctrlCuenta, miembro: ctrlMiembro, todos,
           controles: todos.filter(c => c.hay || c.semana) }
}

/**
 * EL IMPACTO DE UN MOVIMIENTO EN SUS TOPES.
 *
 * Recibe el movimiento (categoría, finalidad, monto y mes) y contesta las
 * cuatro preguntas del pedido: qué bloque y qué finalidad afecta, cuánto
 * consume de cada presupuesto, cuánto queda disponible y si genera alerta.
 *
 * `monto` en 0 es válido y quiere decir "mostrame cómo viene el mes", sin
 * gasto nuevo: es lo que usan las vistas de bloques y de finalidades.
 *
 * @param o.excluirId  el id del movimiento que se está EDITANDO. Su monto ya
 *                     está adentro de lo gastado; si no se saca, se contaría
 *                     dos veces.
 */
export function impactoDeMovimiento({
  categoria = '', finalidad = '', monto = 0, mes = '',
  // v2.552.0: la fecha del gasto decide en qué SEMANA cae. Sin fecha no hay
  // control semanal, y está bien: no se inventa una semana.
  fecha = '',
  comprobantes = [], categorias = [], bloquesCategoria = null, topesFinalidad = null,
  excluirId = '',
  // v2.582.0: la cuenta de la que sale la plata, con su tope propio. Se pasa
  // entera (es la "entidad" que tiene `.tope`/`.topes`) junto con lo que ya
  // salió de ella este mes — que lo calcula `gastoDeCuenta` en topes.js,
  // porque es OTRA cuenta que la de las categorías: mira el canal, no el gasto.
  cuenta = null, gastadoCuenta = 0, gastadoCuentaSemana = 0,
  // v2.585.0: la PERSONA dueña de esa cuenta, con su tope propio y lo que ya
  // salió por TODAS sus cuentas. Llega hecho por la misma razón que el de la
  // cuenta: quién es dueño de qué lo sabe `CuentasContext`, no este archivo.
  miembro = null, gastadoMiembro = 0, gastadoMiembroSemana = 0,
  // Quien ya tiene los totales del mes calculados los pasa y no se recorre de
  // nuevo la lista (la pantalla de Categorías hace exactamente eso).
  gastado = null,
} = {}) {
  const g = gastado || gastadoDelMes({ comprobantes, mes, categorias, bloquesCategoria, excluirId })
  const sumando = Math.max(0, num(monto))
  // v2.552.0: la semana del gasto (si hay fecha), con su propio gastado
  const semana = fecha ? semanaDe(fecha) : ''
  const gs = semana
    ? gastadoDeLaSemana({ comprobantes, semana, categorias, bloquesCategoria, excluirId })
    : null

  // ── La categoría ──
  const cat = categoria
    ? (categorias.find(c => c.value === categoria) || { value: categoria, nombre: categoria })
    : null
  const ctrlCat = cat ? control({
    tipo: 'categoria', id: cat.value, nombre: cat.nombre || cat.label || cat.value, emoji: '',
    ref: cat, tope: topeDelMes(cat, mes),
    gastado: g.porCategoria[cat.value] || 0, sumando,
    semana, topeSemana: topeDeSemana(cat, semana),
    gastadoSemana: gs?.porCategoria[cat.value] || 0,
  }) : null

  // ── El bloque al que pertenece esa categoría ──
  const idBloque = cat ? grupoVisibleDeCategoria(cat, g.bloques) : ''
  const bloque = idBloque ? g.bloques.find(b => b.id === idBloque) : null
  const ctrlBloque = bloque ? control({
    tipo: 'bloque', id: bloque.id, nombre: bloque.nombre, emoji: bloque.icono,
    ref: bloque, tope: topeDelMes(bloque, mes),
    gastado: g.porBloque[bloque.id] || 0, sumando,
    semana, topeSemana: topeDeSemana(bloque, semana),
    gastadoSemana: gs?.porBloque[bloque.id] || 0,
  }) : null

  // ── La finalidad, que CRUZA los bloques ──
  //
  // Y es la razón por la que los dos números tienen que poder dar distinto:
  // las golosinas del kiosco y una salida son la misma finalidad viviendo en
  // bloques distintos.
  const fin = finalidad ? finalidadInfo(finalidad) : null
  const refFin = fin ? topesDeFinalidad(topesFinalidad, fin.id) : null
  const ctrlFinalidad = fin ? control({
    tipo: 'finalidad', id: fin.id, nombre: fin.label, emoji: fin.emoji,
    ref: fin, tope: topeDelMes(refFin, mes),
    gastado: g.porFinalidad[fin.id] || 0, sumando,
    semana, topeSemana: topeDeSemana(refFin, semana),
    gastadoSemana: gs?.porFinalidad[fin.id] || 0,
  }) : null

  // ── v2.582.0 / v2.585.0: LA CUENTA Y SU DUEÑO ──
  //
  // Los arma `controlesDeLaCuenta`, acá abajo, porque desde la v2.586.0 se
  // muestran en OTRO lugar de la pantalla —pegados al selector de cuenta— y los
  // dos lugares tienen que construir el control igual.
  const { cuenta: ctrlCuenta, miembro: ctrlMiembro } = controlesDeLaCuenta({
    monto, mes, fecha,
    cuenta, gastadoCuenta, gastadoCuentaSemana,
    miembro, gastadoMiembro, gastadoMiembroSemana,
  })

  // Todos los que existen (tengan tope o no): los que no tienen son los que
  // pueden ofrecer "+ Establecer tope" en vez de una barra inventada.
  const todos = [ctrlCat, ctrlBloque, ctrlFinalidad, ctrlCuenta, ctrlMiembro].filter(Boolean)
  const controles = todos.filter(c => c.hay)

  // EL LÍMITE MÁS RESTRICTIVO: el que tiene MENOS margen. No el más grande ni
  // la suma — el que se va a quedar sin aire primero.
  const ordenados = [...controles].sort((a, b) =>
    (a.restante - b.restante) || (b.pctConEste - a.pctConEste))
  const masRestrictivo = ordenados[0] || null
  const peor = controles.reduce((p, c) =>
    (!p || c.pctConEste > p.pctConEste ? c : p), null)

  return {
    mes, monto: sumando,
    categoria: ctrlCat, bloque: ctrlBloque, finalidad: ctrlFinalidad,
    cuenta: ctrlCuenta, miembro: ctrlMiembro,
    todos, controles,
    hayTopes: controles.length > 0,
    masRestrictivo,
    // Los otros, para poder decir "…aunque la finalidad todavía tiene $50.000".
    otros: ordenados.slice(1),
    // v2.552.0: los que además tienen tope semanal, para dibujar esa barra
    semana,
    semanales: todos.filter(c => c.semana),
    // Avisar solo si hay algo que decidir: lo que está en verde no interrumpe.
    alerta: peor && peor.estado.id !== 'ok' ? peor : null,
    // Sí: se pasa igual. El tope avisa, nunca impide guardar.
    bloqueaGuardar: false,
  }
}

// Cómo se nombra cada control en una oración. Sin esto salen frases como
// "el límite más cerca es bloque Ocio".
// ⚠️ v2.585.0: cada `tipo` de control TIENE que estar en los dos mapas. La
// v2.582.0 sumó el de la cuenta y no los tocó, así que la frase salía "el
// límite más cerca es undefined 🏦 Brubank". Hay una prueba que recorre
// `MEDIDAS` y falla si aparece un tipo sin nombre en castellano.
const EL = {
  categoria: 'la categoría', bloque: 'el bloque', finalidad: 'la finalidad',
  cuenta: 'la cuenta', miembro: 'la persona',
}
const DE = {
  categoria: 'de la categoría', bloque: 'del bloque', finalidad: 'de la finalidad',
  cuenta: 'de la cuenta', miembro: 'de la persona',
}
const May = (t) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * LA FRASE, en castellano: cuál se pasa y cuál no.
 *
 * Se arma acá y no en la pantalla para que el formulario de carga, el modal de
 * edición y el informe digan exactamente lo mismo.
 */
export function fraseDelImpacto(imp, fmt = (v) => String(v)) {
  const c = imp?.masRestrictivo
  if (!c) return ''

  if (c.exceso > 0) {
    const holgados = imp.otros.filter(o => o.restante > 0)
    const base = imp.monto > 0
      ? `⚠️ Este gasto supera el tope ${DE[c.tipo]} ${c.etiqueta} por ${fmt(c.exceso)}`
      : `⚠️ ${May(EL[c.tipo])} ${c.etiqueta} está ${fmt(c.exceso)} por encima de su tope`
    if (!holgados.length) {
      // Los dos pasados: hay que decirlo, o parece que solo se pasó uno.
      const otro = imp.otros.find(o => o.exceso > 0)
      return otro
        ? `${base}, y también el ${DE[otro.tipo]} ${otro.etiqueta} por ${fmt(otro.exceso)}.`
        : `${base}.`
    }
    const o = holgados[0]
    return `${base}, aunque ${EL[o.tipo]} ${o.etiqueta} todavía tiene `
      + `${fmt(o.restante)} disponibles.`
  }

  const cual = `${EL[c.tipo]} ${c.etiqueta}`
  if (imp.monto > 0) {
    return c.dejaJusto
      ? `Este gasto te deja justo: en ${cual} te quedan ${fmt(c.restante)}.`
      : `Después de este gasto, el límite más cerca es ${cual}: te quedan ${fmt(c.restante)}.`
  }
  return `El límite más cerca es ${cual}: te quedan ${fmt(c.restante)}.`
}
