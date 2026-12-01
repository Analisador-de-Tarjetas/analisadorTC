// src/utils/conciliacionResumen.js
//
// v2.503.0: CONTRA QUÉ NÚMERO DEL RESUMEN HAY QUE COMPARAR.
//
// El importador comparaba lo cargado en la app contra el TOTAL A PAGAR que
// imprime el banco. Son dos cosas distintas, y confundirlas hace saltar una
// alarma falsa cada vez que hay arrastre.
//
// Un resumen de tarjeta se arma así:
//
//     total a pagar = saldo anterior − tus pagos + consumos del período + cargos
//                     └──────── el arrastre ────┘   └──── lo que la app carga ───┘
//
// La app carga CONSUMOS: cada compra, cada cuota que vence, cada interés. No
// carga el arrastre, porque el arrastre no es un gasto nuevo — es el resultado
// de lo que pasó el mes pasado.
//
// El caso real que lo destapó: el usuario pagó $51.900,10 de MÁS en agosto. En
// septiembre el banco le descontó ese saldo a favor, así que el total a pagar
// quedó en $748.504,82 mientras que los consumos del período eran $800.404,92.
// La app tenía cargados exactamente esos $800.404,92 —todo bien— y sin embargo
// el importador decía "⚠️ Te estarías pasando $51.900,10" y lo mandaba a
// destildar renglones correctos y a desconfiar de la carga.
//
// Lo mismo pasa al revés y es peor: si un mes pagás el mínimo, el saldo
// financiado se arrastra y el total a pagar queda MÁS ALTO que los consumos.
// Ahí el importador decía "te falta" y empujaba a cargar dos veces.

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(n * 100) / 100

/**
 * El arrastre del resumen anterior: lo que el banco trae de antes.
 *
 * Positivo = deuda que quedó (pagaste de menos o financiaste).
 * Negativo = saldo a favor (pagaste de más).
 *
 * @param analisis  lo que devolvió la IA del resumen
 * @returns número, o null si el resumen no dio los datos para saberlo
 */
export function arrastreDelResumen(analisis) {
  const saldo = analisis?.saldo_anterior
  const pagos = analisis?.pagos_del_periodo
  if (saldo == null && pagos == null) return null
  return r2(num(saldo) - num(pagos))
}

/**
 * v2.505.0: EL ARRASTRE, CALCULADO CON LO QUE LA APP YA SABE.
 *
 * Pedirle el número al usuario era pedirle algo que la app tiene: sabe cuánto
 * venía el resumen anterior y sabe cuánto se pagó de ese resumen —cada pago
 * queda anclado a su mes—. La resta ES el arrastre, y con signo:
 *
 *     pagaste de MENOS  →  positivo  →  deuda que el banco te suma al siguiente
 *     pagaste de MÁS    →  negativo  →  saldo a favor que te descuenta
 *
 * `pagadoAnterior` tiene que venir con lo refinanciado por un Pago FLEX
 * incluido (`saldadoEsteMes` y no `pagadoEsteMes`): un resumen cerrado con un
 * FLEX quedó saldado aunque no haya salido plata de la cuenta, y contarlo como
 * impago inventaría un arrastre que no existe.
 *
 * @returns número, o null si del mes anterior no hay nada cargado — ahí no se
 *          sabe, que es distinto de que el arrastre sea cero.
 */
export function arrastreDeLoPagado({ totalAnterior = 0, pagadoAnterior = 0 } = {}) {
  const t = num(totalAnterior)
  const p = num(pagadoAnterior)
  if (t <= 0 && p <= 0) return null
  return r2(t - p)
}

/**
 * De dónde salió el arrastre que se está usando.
 *
 * El del banco gana: es SU número y es contra su resumen que estamos
 * comparando. El calculado entra cuando el resumen no lo trae —o cuando el
 * análisis es viejo y se guardó antes de que la IA lo leyera—, que es el caso
 * de todo lo ya analizado.
 */
export function arrastreSugerido({ delBanco = null, imputado = null, calculado = null } = {}) {
  if (delBanco != null)  return { valor: delBanco,  origen: 'banco' }
  // v2.514.0: lo que YA se imputó le gana al calculado. Es una decisión que el
  // usuario ya tomó y que quedó registrada como crédito del resumen; el
  // calculado es una deducción a partir de datos que pueden estar incompletos
  // (un pago del mes anterior sin cargar y el número sale mal). Entre un dato
  // guardado y una deducción, gana el dato.
  if (imputado != null)  return { valor: imputado,  origen: 'imputado' }
  if (calculado != null) return { valor: calculado, origen: 'calculado' }
  return { valor: null, origen: 'ninguno' }
}

/**
 * La conciliación del importador.
 *
 * @param o.totalBanco    el "total a pagar" que imprime el resumen
 * @param o.arrastre      saldo anterior − pagos. `null` = no se sabe
 * @param o.yaCargado     lo que la app ya tiene venciendo en ese resumen
 * @param o.porImportar   lo tildado para importar, medido en cuotas
 * @returns {
 *   base       contra qué hay que comparar (los consumos del período)
 *   quedaria   lo cargado + lo tildado
 *   faltaria   base − quedaria: positivo falta, negativo sobra
 *   cierra     ¿coinciden (menos de $1 de diferencia)?
 *   arrastre   el que se usó, ya normalizado
 *   explicado  true cuando el arrastre es el que hace la diferencia
 * }
 */
export function conciliarResumen({
  totalBanco = 0, arrastre = null, yaCargado = 0, porImportar = 0,
} = {}) {
  const banco = num(totalBanco)
  // Sin el dato, la base es el total a pagar: es exactamente lo que hacía antes,
  // así que un análisis viejo —guardado cuando la IA no leía el arrastre— se
  // sigue comportando igual en vez de romperse.
  const arr = arrastre == null ? null : num(arrastre)
  const base = r2(arr == null ? banco : banco - arr)
  const quedaria = r2(num(yaCargado) + num(porImportar))
  const faltaria = r2(base - quedaria)
  return {
    base, quedaria, faltaria,
    cierra: Math.abs(faltaria) < 1,
    arrastre: arr,
    // Con arrastre 0 no hay nada que explicar: el aviso, si aparece, es real.
    explicado: arr != null && Math.abs(arr) >= 1,
  }
}

/**
 * v2.506.0: EL SIGNO NO LO PONE EL USUARIO.
 *
 * El arrastre se guarda con signo —negativo a favor, positivo deuda— porque
 * así entra derecho en la resta. Pero pedírselo firmado a quien lo carga es
 * pedirle que se acuerde de una convención: el usuario pagó $51.900 de MÁS,
 * escribió "51900" (el número que tenía en la cabeza), la app lo tomó como
 * deuda y le movió el total para el lado contrario.
 *
 * Así que la pantalla pregunta lo que uno sí sabe —¿me quedó a favor o quedé
 * debiendo?— con el importe siempre en positivo, y el signo lo pone acá.
 */
export function conSigno(importe, aFavor) {
  const abs = Math.abs(num(importe))
  return r2(aFavor ? -abs : abs)
}

/** ¿Este arrastre es saldo a favor? Cero cuenta como a favor: no se debe nada. */
export const esAFavor = (arrastre) => arrastre == null || num(arrastre) <= 0

/** Cómo se lee un arrastre, en castellano. */
export function textoArrastre(arrastre) {
  if (arrastre == null || Math.abs(arrastre) < 1) return ''
  return arrastre < 0
    ? 'saldo a favor del resumen anterior (pagaste de más)'
    : 'saldo que quedó del resumen anterior (pagaste de menos o financiaste)'
}

// ─────────────────────────────────────────────────────────────────────────────
// v2.514.0: EL IMPORTADOR VOLVÍA A PEDIR UN SALDO QUE YA ESTABA IMPUTADO.
//
// El usuario imputó los $51.900 de saldo a favor y el resumen cerró. Al volver
// a abrir el importador el campo aparecía en cero y el aviso reaparecía:
// "⚠️ Te estarías pasando $51.900". Con el saldo bien cargado, bien imputado y
// todo cerrado.
//
// LA CAUSA
//
// La v2.509.0 le restaba al arrastre lo ya imputado, para que la app no
// ofreciera imputar dos veces lo mismo. Pero eso mezcló dos preguntas que se
// contestan con números distintos:
//
//   ¿Cuánto trae el banco del resumen anterior?  → el ARRASTRE. Es un hecho del
//     resumen del banco. Lo que nosotros imputemos no lo cambia.
//   ¿Cuánto de eso falta registrar en la app?    → lo PENDIENTE DE IMPUTAR, que
//     sí es el arrastre menos lo ya imputado.
//
// La conciliación compara CONSUMOS contra CONSUMOS: lo cargado son
// `pago_tarjeta` de la tarjeta, y el crédito imputado no es uno de esos — no
// entra en `yaCargado`. Al achicar el arrastre se achicaba la base de la
// comparación sin achicar la otra punta, y volvía a aparecer la diferencia
// entera. Cada vez que se abría el importador.
//
// LA REGLA, EN UNA LÍNEA
//
//   El arrastre de la conciliación NUNCA se achica por lo que ya imputamos.
//   Lo que se achica es lo que queda POR imputar.

/**
 * Cuánto del saldo a favor todavía no quedó registrado en la app.
 *
 * Solo el saldo A FAVOR se imputa: la deuda que queda ya la arrastra la app
 * sola al resumen siguiente.
 *
 * @returns número >= 0. Cero significa "no hay nada que imputar".
 */
export function pendienteDeImputar({ arrastre = null, yaImputado = 0 } = {}) {
  if (arrastre == null || num(arrastre) >= 0) return 0
  const imputado = Math.max(0, num(yaImputado))
  return r2(Math.max(0, Math.abs(num(arrastre)) - imputado))
}

/**
 * v2.946.0: CUANDO LOS RENGLONES YA DAN EL TOTAL, EL ARRASTRE LEÍDO ESTÁ MAL.
 *
 * El arrastre del banco sale de dos números que lee la IA (saldo anterior y
 * pagos), y son los más fáciles de leer mal: un pago contado dos veces, un
 * saldo anterior que no era. Pero el resumen trae otro control, más firme: sus
 * propios renglones. Si los consumos que lista (cuotas + 1 pago + cargos −
 * créditos) ya suman el total a pagar, el arrastre real es CERO, diga lo que
 * diga la resta. Usarlo igual inventaba la diferencia: NACION MASTERCARD con
 * $1.070.713,64 a pagar, los renglones sumando exacto eso, y el importador
 * diciendo "diferencia $1.350.122,56" porque leyó $1.344.703,13 a favor.
 *
 * Solo descarta en ESE caso (renglones = total a 0,5%). Si los renglones no
 * cierran, no se sabe cuál de los dos está mal y el del banco sigue mandando.
 *
 * @returns true si el arrastre del banco hay que dejarlo de lado
 */
export function arrastreQueNoCierra({ arrastreBanco = null, totalBanco = 0, consumosLeidos = null } = {}) {
  const total = num(totalBanco)
  if (arrastreBanco == null || consumosLeidos == null || total <= 0) return false
  const tol = Math.max(1, total * 0.005)
  return Math.abs(total - num(consumosLeidos)) < tol && Math.abs(num(arrastreBanco)) >= tol
}

/**
 * TODO el estado del importador, decidido acá.
 *
 * La pantalla no elige el arrastre, no decide si hay que imputar y no calcula
 * el veredicto: lo dibuja. Esa es la diferencia con las versiones anteriores,
 * donde la regla vivía repartida entre el componente y estas funciones y por
 * eso una corrección en un lado rompía el otro sin que ninguna prueba lo viera.
 *
 * @param o.arrastreBanco      lo que dice el resumen (`arrastreDelResumen`)
 * @param o.arrastreCalculado  lo que deduce la app (`arrastreDeLoPagado`)
 * @param o.yaImputado         créditos de arrastre ya cargados a ESTE resumen
 * @param o.arrastreManual     lo que escribió el usuario; null = automático
 * @param o.totalBanco         el "total a pagar" del resumen
 * @param o.yaCargado          consumos ya cargados que vencen en este resumen
 * @param o.porImportar        lo tildado, medido en cuotas de este resumen
 * @param o.consumosLeidos     Σ renglones del resumen (en cuotas) − créditos
 */
export function estadoDelImportador({
  arrastreBanco = null, arrastreCalculado = null, yaImputado = 0,
  arrastreManual = null, totalBanco = 0, yaCargado = 0, porImportar = 0,
  consumosLeidos = null,
} = {}) {
  const imputado = Math.max(0, num(yaImputado))
  const descartado = arrastreQueNoCierra({ arrastreBanco, totalBanco, consumosLeidos })
  const sugerido = descartado
    ? { valor: 0, origen: 'renglones' }
    : arrastreSugerido({
    delBanco: arrastreBanco,
    // Lo ya imputado ES un arrastre a favor: se guardó porque se pagó de más.
    imputado: imputado > 0 ? r2(-imputado) : null,
    calculado: arrastreCalculado,
  })
  const automatico = arrastreManual == null
  const arrastre = automatico ? sugerido.valor : num(arrastreManual)
  const origen = automatico ? sugerido.origen : 'manual'

  const conc = conciliarResumen({ totalBanco, arrastre, yaCargado, porImportar })
  const faltaImputar = pendienteDeImputar({ arrastre, yaImputado: imputado })

  return {
    ...conc,
    origen,
    automatico,
    // el saldo anterior − pagos que se leyó y NO se usó (los renglones cierran solos)
    arrastreDescartado: descartado ? r2(num(arrastreBanco)) : null,
    aFavor: esAFavor(arrastre),
    yaImputado: r2(imputado),
    faltaImputar,
    // Menos de un peso no se imputa: es la cola decimal de la resta, no plata.
    hayQueImputar: faltaImputar >= 1,
    veredicto: num(totalBanco) <= 0 ? 'sin_resumen'
      : conc.cierra ? 'cierra'
      : conc.faltaria > 0 ? 'falta' : 'sobra',
  }
}
