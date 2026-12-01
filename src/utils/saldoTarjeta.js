// src/utils/saldoTarjeta.js
// v2.252.0: pagar de más una tarjeta.
//
// El saldo de una tarjeta se CALCULA como cualquier cuenta: los consumos lo
// hacen bajar y los pagos lo hacen subir. Como arranca en negativo (debés),
// el número normalmente es negativo = deuda. Pero si pagás más de lo que
// debías, cruza el cero y queda POSITIVO: eso es plata a favor tuyo, la tarjeta
// te la va a descontar del próximo resumen.
//
// Hasta ahora todo eso se mostraba con `Math.abs(saldoActual)` bajo el rótulo
// "Deuda total": pagar $500 de más se veía igual que deber $500. Este archivo
// separa las dos cosas.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

// Los centavos de diferencia por redondeo no son ni deuda ni saldo a favor
const TOLERANCIA = 1

/**
 * Lee el saldo de una tarjeta.
 *   saldoActual = -45.000 → { deuda: 45000, aFavor: 0 }
 *   saldoActual = +12.000 → { deuda: 0, aFavor: 12000 }  ← pagaste de más
 */
export function saldoDeTarjeta(tarjeta) {
  const s = r2(num(tarjeta?.saldoActual))
  if (s > TOLERANCIA)  return { deuda: 0, aFavor: s, enCero: false }
  if (s < -TOLERANCIA) return { deuda: Math.abs(s), aFavor: 0, enCero: false }
  return { deuda: 0, aFavor: 0, enCero: true }
}

/**
 * Estado del resumen que se paga ahora.
 *
 *   total   = lo que venía en el resumen
 *   pagado  = lo que llevás pagado de ESE resumen
 *   minimo  = el pago mínimo que pide el banco (0 si no lo cargaste)
 *
 * Devuelve qué falta, qué sobró y si el mínimo está cubierto. `resta` y
 * `sobrante` nunca son los dos distintos de cero: o falta o sobra.
 */
export function estadoDelResumen({ total = 0, pagado = 0, minimo = 0 }) {
  const t = r2(num(total))
  const p = r2(num(pagado))
  const m = r2(num(minimo))
  const dif = r2(p - t)

  return {
    total: t,
    pagado: p,
    resta:    dif < -TOLERANCIA ? r2(-dif) : 0,
    sobrante: dif >  TOLERANCIA ? dif : 0,
    // "saldado" es que no falte nada: pagar de más también es haberlo saldado
    saldado:  t > 0 && dif >= -TOLERANCIA,
    hayPagos: p > 0,
    minimo: m,
    cubreMinimo: m > 0 ? p >= m - TOLERANCIA : null,
  }
}

/**
 * Lo que realmente vas a poner en el próximo resumen, descontando la plata que
 * te quedó a favor.
 *
 *   aPagarDelProximo(120000, 15000) → { bruto: 120000, aFavor: 15000, aPagar: 105000 }
 *
 * Si el saldo a favor tapa todo el resumen, `aPagar` da 0 y `sobra` dice cuánto
 * te seguiría quedando a favor para el mes siguiente.
 */
export function aPagarDelProximo(totalProximo, aFavor, arrastre = 0) {
  // v2.302.0: EL ARRASTRE.
  //
  // Lo que no pagaste del resumen en curso no desaparece: el banco te lo suma
  // al siguiente. Sin esto, "Próximo resumen" mostraba solo las cuotas que
  // vencen ese mes y te daba de menos justo cuando venís atrasado, que es
  // cuando más importa el número.
  //
  // Ojo con lo que NO se puede saber: el banco además le carga intereses y
  // punitorios a ese saldo, y esa tasa no está en ningún lado de la app. Así
  // que el arrastre se informa por su valor nominal y se avisa que el real va
  // a ser un poco más alto — mejor quedarse corto y decirlo, que inventar una
  // tasa.
  const arr   = Math.max(r2(num(arrastre)), 0)
  const solo  = r2(num(totalProximo))
  const bruto = r2(solo + arr)
  const cred  = r2(num(aFavor))
  if (cred <= 0) {
    return { bruto, aFavor: 0, aPagar: bruto, sobra: 0, arrastre: arr, proximoSolo: solo }
  }
  const usado = Math.min(cred, bruto)
  return {
    bruto,
    aFavor: usado,
    aPagar: r2(bruto - usado),
    sobra:  r2(cred - usado),
    arrastre: arr,
    proximoSolo: solo,
  }
}

// ─── v2.507.0: EL SOBRANTE DE UN RESUMEN BAJA EL SIGUIENTE ───────────────────
//
// Faltaba la mitad del circuito. La app ya sabía decir "pagaste de más, eso
// queda a favor" (v2.252.0), pero después nadie lo usaba para bajar el resumen
// que viene: "A pagar ahora" seguía mostrando la suma cruda de las cuotas.
//
// El caso real: se pagaron $51.900,10 de más en agosto. El banco los descontó
// y el resumen de septiembre pedía $748.504,82, mientras la app decía
// $800.404,92 — y mandaba a pagar $51.900 que ya estaban pagados.
//
// Ojo con el encadenado: el sobrante de agosto se calcula contra el total de
// agosto, que a su vez pudo estar bajado por un sobrante de julio. Por eso se
// camina para atrás en vez de mirar UN mes; se corta solo, porque en cuanto un
// mes no tiene sobrante no hay nada más que arrastrar.

/**
 * Lo que quedó a favor del resumen anterior y baja el de `mesKey`.
 *
 * @param datosDe(mes)  los datos CRUDOS de ese mes: { total, saldado }
 * @param mesAnterior(mes)  cómo se llama el mes de antes
 * @param profundidad   tope de meses hacia atrás, por las dudas
 */
export function aFavorArrastrado(mesKey, { datosDe, mesAnterior, profundidad = 12 } = {}) {
  if (!mesKey || typeof datosDe !== 'function' || typeof mesAnterior !== 'function') return 0
  // El neto de cada mes: lo que se puso, más lo que venía a favor, menos lo que
  // venía en el resumen. Positivo = queda a favor; negativo = quedó debiendo.
  //
  // DOS DETALLES QUE COSTARON UN INTENTO CADA UNO:
  //
  // 1. El crédito que sobra NO se puede recortar contra el resumen del mes. La
  //    primera versión hacía `max(0, total - previo)` y ahí se perdía: con
  //    $800.000 a favor y un resumen de $100.000, el sobrante volvía a arrancar
  //    desde el pago de ese mes en lugar de seguir siendo $800.000.
  //
  // 2. Un mes que cierra DEBIENDO corta la cadena en cero, no arrastra su deuda
  //    hacia adelante. Esta función contesta UNA pregunta —cuánto quedó a
  //    favor— y la deuda atrasada tiene su propio camino en la app
  //    (`aPagarDelProximo` la recibe aparte). Sin el corte, mirar un mes con
  //    tres resúmenes viejos impagos atrás daba un neto muy negativo y el saldo
  //    a favor real, que era del mes anterior, desaparecía.
  const netoDe = (mes, quedan) => {
    if (quedan <= 0) return 0
    const d = datosDe(mes) || {}
    const total = r2(num(d.total))
    const saldado = r2(num(d.saldado))
    const previo = netoDe(mesAnterior(mes), quedan - 1)
    // Un mes sin nada cargado no corta la cadena: deja pasar lo de atrás.
    if (total <= 0 && saldado <= 0) return previo
    const neto = r2(saldado + previo - total)
    return neto > 0 ? neto : 0
  }
  const neto = netoDe(mesAnterior(mesKey), profundidad)
  return neto > TOLERANCIA ? neto : 0
}

/**
 * Lo que HAY QUE PONER por un resumen, que no es la suma de sus cuotas.
 *
 *   bruto   la suma de las cuotas que vencen ese mes
 *   aFavor  lo que sobró del resumen anterior y el banco ya descontó
 *   aPagar  lo que el banco realmente pide (nunca menos que cero)
 *   sobra   si lo a favor tapa todo el resumen, lo que sigue quedando a favor
 */
export function aPagarDelResumen({ bruto = 0, aFavor = 0, pagado = 0 } = {}) {
  const b = r2(num(bruto))
  const cred = Math.max(0, r2(num(aFavor)))
  const usado = Math.min(cred, b)
  const aPagar = r2(b - usado)
  const p = r2(num(pagado))
  return {
    bruto: b,
    aFavor: usado,
    aPagar,
    sobra: r2(cred - usado),
    pagado: p,
    resta: aPagar - p > TOLERANCIA ? r2(aPagar - p) : 0,
    saldado: b > 0 && p >= aPagar - TOLERANCIA,
  }
}

// ─── Analisador: SIN PAGOS, SIN ARRASTRE ───
// Acá no se registran pagos: la app es para analizar con lo que se carga. Cada resumen se da por
// pagado entero, así que lo "impago" del resumen en curso NO pasa al próximo. Es la ÚNICA puerta:
// la card simple, la card completa, ¿De dónde salen estos números? y unionDeTarjetas (📊 Estado)
// le preguntan acá en vez de calcular `totalEsteMes − pagado`.
export function impagoQuePasaAlProximo(/* d, saldado */) {
  return 0
}
