// v2.503.0: contra qué número del resumen hay que comparar.
//
// El caso que lo destapó, con los números de verdad: se pagaron $51.900,10 de
// más en agosto; en septiembre el banco descontó ese saldo a favor y el total a
// pagar quedó en $748.504,82, con consumos del período por $800.404,92. La app
// tenía cargados exactamente esos $800.404,92 —bien— y el importador igual
// decía "te estarías pasando".
import { describe, it, expect } from 'vitest'
import { conciliarResumen, arrastreQueNoCierra, arrastreDelResumen, textoArrastre,
         arrastreDeLoPagado, arrastreSugerido, conSigno, esAFavor,
         pendienteDeImputar, estadoDelImportador } from '../conciliacionResumen'

describe('el arrastre del resumen anterior', () => {
  it('pagar de más deja saldo A FAVOR: arrastre negativo', () => {
    expect(arrastreDelResumen({ saldo_anterior: 696604.72, pagos_del_periodo: 748504.82 }))
      .toBe(-51900.1)
  })

  it('pagar de menos deja deuda: arrastre positivo', () => {
    expect(arrastreDelResumen({ saldo_anterior: 500000, pagos_del_periodo: 100000 }))
      .toBe(400000)
  })

  it('pagar justo no deja nada', () => {
    expect(arrastreDelResumen({ saldo_anterior: 300000, pagos_del_periodo: 300000 })).toBe(0)
  })

  it('si el resumen no trae los datos, se dice que NO SE SABE, no que es cero', () => {
    // Es la diferencia entre "no hay arrastre" y "no lo pude leer". Con cero se
    // volvería a comparar mal sin que nadie se entere.
    expect(arrastreDelResumen({})).toBeNull()
    expect(arrastreDelResumen(null)).toBeNull()
  })
})

describe('conciliar lo cargado contra el resumen', () => {
  const CASO = { totalBanco: 748504.82, yaCargado: 800404.92, porImportar: 0 }

  it('EL CASO REAL: con el saldo a favor, cierra', () => {
    const r = conciliarResumen({ ...CASO, arrastre: -51900.10 })
    expect(r.base).toBe(800404.92)     // los consumos del período
    expect(r.cierra).toBe(true)
    expect(r.faltaria).toBe(0)
    expect(r.explicado).toBe(true)
  })

  it('sin el dato del arrastre se comporta como antes, no rompe', () => {
    // Los análisis guardados de antes no traen saldo_anterior: tienen que
    // seguir andando igual que siempre.
    const r = conciliarResumen({ ...CASO, arrastre: null })
    expect(r.base).toBe(748504.82)
    expect(r.cierra).toBe(false)
    expect(r.faltaria).toBe(-51900.1)
    expect(r.explicado).toBe(false)
  })

  it('el caso al revés: pagaste el mínimo y el banco arrastra deuda', () => {
    // Acá el total a pagar es MÁS alto que los consumos, y antes el importador
    // decía "te falta" — empujando a cargar dos veces el mismo gasto.
    const r = conciliarResumen({
      totalBanco: 900000, arrastre: 400000, yaCargado: 500000, porImportar: 0,
    })
    expect(r.base).toBe(500000)
    expect(r.cierra).toBe(true)
  })

  it('con arrastre cero el aviso sigue siendo real', () => {
    const r = conciliarResumen({
      totalBanco: 100000, arrastre: 0, yaCargado: 80000, porImportar: 0,
    })
    expect(r.faltaria).toBe(20000)
    expect(r.cierra).toBe(false)
    expect(r.explicado).toBe(false)   // no hay arrastre que culpar
  })

  it('lo tildado suma a lo ya cargado', () => {
    const r = conciliarResumen({
      totalBanco: 100000, arrastre: 0, yaCargado: 60000, porImportar: 40000,
    })
    expect(r.quedaria).toBe(100000)
    expect(r.cierra).toBe(true)
  })

  it('una diferencia de centavos se considera cerrada', () => {
    const r = conciliarResumen({
      totalBanco: 100000, arrastre: 0, yaCargado: 99999.55, porImportar: 0,
    })
    expect(r.cierra).toBe(true)
  })

  it('sin datos no explota', () => {
    expect(conciliarResumen()).toMatchObject({ base: 0, quedaria: 0, cierra: true })
  })
})

describe('cómo se lee el arrastre', () => {
  it('distingue el saldo a favor de la deuda arrastrada', () => {
    expect(textoArrastre(-51900.10)).toMatch(/a favor/)
    expect(textoArrastre(400000)).toMatch(/pagaste de menos|financiaste/)
    expect(textoArrastre(0)).toBe('')
    expect(textoArrastre(null)).toBe('')
  })
})

// ─── v2.505.0: EL ARRASTRE SE CALCULA SOLO ───
//
// Pedirle el número al usuario era pedirle algo que la app tiene: sabe cuánto
// venía el resumen anterior y cuánto se pagó de ese resumen.
describe('el arrastre calculado con lo que la app ya sabe', () => {
  it('EL CASO REAL: pagar de más deja saldo a favor, con signo negativo', () => {
    // Agosto venía $696.604,72 y se pagaron $748.504,82: $51.900,10 de más.
    expect(arrastreDeLoPagado({ totalAnterior: 696604.72, pagadoAnterior: 748504.82 }))
      .toBe(-51900.1)
  })

  it('pagar de menos deja deuda, con signo positivo', () => {
    expect(arrastreDeLoPagado({ totalAnterior: 500000, pagadoAnterior: 120000 }))
      .toBe(380000)
  })

  it('pagar justo da cero, que NO es lo mismo que no saber', () => {
    expect(arrastreDeLoPagado({ totalAnterior: 300000, pagadoAnterior: 300000 })).toBe(0)
    expect(arrastreDeLoPagado({ totalAnterior: 0, pagadoAnterior: 0 })).toBeNull()
    expect(arrastreDeLoPagado()).toBeNull()
  })

  it('se enchufa en la conciliación y el caso real cierra sin tocar nada', () => {
    const arrastre = arrastreDeLoPagado({
      totalAnterior: 696604.72, pagadoAnterior: 748504.82,
    })
    const r = conciliarResumen({
      totalBanco: 748504.82, arrastre, yaCargado: 800404.92, porImportar: 0,
    })
    expect(r.cierra).toBe(true)
    expect(r.base).toBe(800404.92)
  })
})

describe('cuál arrastre se usa', () => {
  it('el del banco le gana al calculado: es su número y su resumen', () => {
    expect(arrastreSugerido({ delBanco: -51900.10, calculado: -51000 }))
      .toEqual({ valor: -51900.10, origen: 'banco' })
  })

  it('sin el del banco entra el calculado — que es el caso de todo lo ya analizado', () => {
    expect(arrastreSugerido({ delBanco: null, calculado: -51900.10 }))
      .toEqual({ valor: -51900.10, origen: 'calculado' })
  })

  it('un arrastre calculado de CERO se usa igual: cero es un dato', () => {
    expect(arrastreSugerido({ calculado: 0 })).toEqual({ valor: 0, origen: 'calculado' })
  })

  it('sin ninguno de los dos, se dice que no se sabe', () => {
    expect(arrastreSugerido()).toEqual({ valor: null, origen: 'ninguno' })
  })
})

// ─── v2.506.0: EL SIGNO LO PONE LA APP ───
//
// El defecto: el campo pedía el arrastre CON SIGNO y el significado del signo
// vivía en un tooltip. El usuario había pagado $51.900 de más, escribió
// "51900" —el número que tenía en la cabeza— y la app lo interpretó como deuda,
// movió el total para el lado contrario y encima le afirmó "deuda que venía de
// antes". Ahora se pregunta a favor o debiendo, y el importe va en positivo.
describe('el signo del arrastre', () => {
  it('lo que quedó a favor entra negativo, se escriba como se escriba', () => {
    expect(conSigno(51900.10, true)).toBe(-51900.1)
    expect(conSigno(-51900.10, true)).toBe(-51900.1)   // ya venía con signo
  })

  it('lo que quedó debiendo entra positivo', () => {
    expect(conSigno(51900.10, false)).toBe(51900.1)
    expect(conSigno(-51900.10, false)).toBe(51900.1)
  })

  it('EL CASO DEL USUARIO: 51900 "a favor" cierra el resumen', () => {
    const r = conciliarResumen({
      totalBanco: 748504.82, arrastre: conSigno(51900.10, true),
      yaCargado: 800404.92, porImportar: 0,
    })
    expect(r.cierra).toBe(true)
    // Y con el lado equivocado NO cierra: la app tiene que poder distinguirlos
    const mal = conciliarResumen({
      totalBanco: 748504.82, arrastre: conSigno(51900.10, false),
      yaCargado: 800404.92, porImportar: 0,
    })
    expect(mal.cierra).toBe(false)
  })

  it('sabe de qué lado está un arrastre para marcar el botón correcto', () => {
    expect(esAFavor(-51900.10)).toBe(true)
    expect(esAFavor(51900.10)).toBe(false)
    // Cero y "no sé" arrancan del lado de "a favor": no se debe nada
    expect(esAFavor(0)).toBe(true)
    expect(esAFavor(null)).toBe(true)
  })
})

// ─────────────────────────────────────────────────────────────────────────────
// v2.514.0: EL IMPORTADOR VOLVÍA A PEDIR UN SALDO YA IMPUTADO.
//
// Los números son los de la captura del usuario: total a pagar $748.504,82,
// consumos cargados $800.404,92, el banco arrastra $51.900,05 a favor y ya se
// imputaron $51.900,00. Al reabrir el importador el aviso volvía entero.
describe('cuánto falta imputar', () => {
  it('sin nada imputado, falta todo el saldo a favor', () => {
    expect(pendienteDeImputar({ arrastre: -51900.05, yaImputado: 0 })).toBe(51900.05)
  })

  it('EL CASO REAL: ya imputado, no falta nada', () => {
    expect(pendienteDeImputar({ arrastre: -51900.05, yaImputado: 51900 })).toBe(0.05)
  })

  it('imputado a medias, falta el resto', () => {
    expect(pendienteDeImputar({ arrastre: -51900, yaImputado: 20000 })).toBe(31900)
  })

  it('la deuda arrastrada no se imputa: la arrastra la app sola', () => {
    expect(pendienteDeImputar({ arrastre: 40000, yaImputado: 0 })).toBe(0)
  })

  it('sin arrastre no hay nada que imputar', () => {
    expect(pendienteDeImputar({ arrastre: null, yaImputado: 0 })).toBe(0)
  })

  it('imputar de más no da negativo', () => {
    expect(pendienteDeImputar({ arrastre: -10000, yaImputado: 25000 })).toBe(0)
  })
})

describe('el estado del importador', () => {
  // La captura, tal cual: el resumen de septiembre de 2026.
  const CAPTURA = {
    arrastreBanco: -51900.05, totalBanco: 748504.82,
    yaCargado: 800404.92, porImportar: 0,
  }

  it('recién analizado: cierra y ofrece imputar el saldo a favor', () => {
    const e = estadoDelImportador({ ...CAPTURA, yaImputado: 0 })
    expect(e.cierra).toBe(true)
    expect(e.veredicto).toBe('cierra')
    expect(e.hayQueImputar).toBe(true)
    expect(e.faltaImputar).toBe(51900.05)
  })

  it('EL BUG: al reabrirlo después de imputar, TIENE que seguir cerrando', () => {
    // Era el reclamo textual: "ya lo imputé, ¿por qué cuando vuelvo a importar
    // me vuelve a decir que me falta 51.900?". La v2.509.0 le restaba lo
    // imputado al arrastre, y como lo imputado NO está en `yaCargado` —que son
    // consumos, `pago_tarjeta`— achicaba una sola punta de la comparación.
    const e = estadoDelImportador({ ...CAPTURA, yaImputado: 51900 })
    expect(e.arrastre).toBe(-51900.05)   // el del banco, entero
    expect(e.base).toBe(800404.87)       // los consumos del período
    expect(e.cierra).toBe(true)
    expect(e.veredicto).toBe('cierra')
  })

  it('y no vuelve a ofrecer imputar lo mismo', () => {
    const e = estadoDelImportador({ ...CAPTURA, yaImputado: 51900 })
    expect(e.hayQueImputar).toBe(false)
    expect(e.yaImputado).toBe(51900)
  })

  it('imputado a medias: sigue cerrando y ofrece SOLO el resto', () => {
    const e = estadoDelImportador({ ...CAPTURA, yaImputado: 20000 })
    expect(e.cierra).toBe(true)
    expect(e.hayQueImputar).toBe(true)
    expect(e.faltaImputar).toBe(31900.05)
  })

  it('sin el dato del banco, lo ya imputado ES el arrastre', () => {
    // Los análisis viejos no traen `saldo_anterior`. Lo que el usuario imputó
    // quedó registrado: es mejor fuente que una deducción sobre datos flojos.
    const e = estadoDelImportador({
      ...CAPTURA, arrastreBanco: null, arrastreCalculado: -37964.24, yaImputado: 51900,
    })
    expect(e.arrastre).toBe(-51900)
    expect(e.origen).toBe('imputado')
    expect(e.cierra).toBe(true)
  })

  it('sin banco y sin imputar, entra el calculado', () => {
    const e = estadoDelImportador({
      ...CAPTURA, arrastreBanco: null, arrastreCalculado: -51900.05, yaImputado: 0,
    })
    expect(e.origen).toBe('calculado')
    expect(e.arrastre).toBe(-51900.05)
  })

  it('lo escrito a mano le gana a todo, y se sabe que es a mano', () => {
    const e = estadoDelImportador({ ...CAPTURA, yaImputado: 51900, arrastreManual: -60000 })
    expect(e.arrastre).toBe(-60000)
    expect(e.origen).toBe('manual')
    expect(e.automatico).toBe(false)
    expect(e.faltaImputar).toBe(8100)   // 60.000 − 51.900 ya imputados
  })

  it('lo tildado suma antes de dar el veredicto', () => {
    const e = estadoDelImportador({
      ...CAPTURA, yaCargado: 700404.92, porImportar: 100000, yaImputado: 51900,
    })
    expect(e.cierra).toBe(true)
  })

  it('sin resumen del banco no hay veredicto que dar', () => {
    expect(estadoDelImportador({ totalBanco: 0 }).veredicto).toBe('sin_resumen')
  })

  it('el caso al revés: pagaste el mínimo y quedó deuda arrastrada', () => {
    const e = estadoDelImportador({
      arrastreBanco: 300000, totalBanco: 900000, yaCargado: 600000, porImportar: 0,
    })
    expect(e.base).toBe(600000)
    expect(e.cierra).toBe(true)
    expect(e.aFavor).toBe(false)
    expect(e.hayQueImputar).toBe(false)   // la deuda la arrastra la app sola
  })

  it('una falta de verdad se sigue avisando', () => {
    const e = estadoDelImportador({ ...CAPTURA, yaCargado: 700000, yaImputado: 51900 })
    expect(e.cierra).toBe(false)
    expect(e.veredicto).toBe('falta')
    expect(e.faltaria).toBe(100404.87)
  })
})

// v2.946.0: NACION MASTERCARD. Los renglones daban EXACTO el total a pagar y el
// saldo anterior − pagos leído daba $1.344.703,13 a favor: el importador
// mostraba una diferencia de $1.350.122,56 que no existía.
describe('arrastreQueNoCierra', () => {
  const caso = { arrastreBanco: -1344703.13, totalBanco: 1070713.64, consumosLeidos: 1070713.64 }
  it('los renglones cierran solos → el arrastre leído no se usa', () => {
    expect(arrastreQueNoCierra(caso)).toBe(true)
    const e = estadoDelImportador({ ...caso, yaCargado: 1065294.21, porImportar: 0 })
    expect(e.origen).toBe('renglones')
    expect(e.arrastre).toBe(0)
    expect(e.base).toBe(1070713.64)
    expect(e.faltaria).toBe(5419.43)
    expect(e.arrastreDescartado).toBe(-1344703.13)
    expect(e.hayQueImputar).toBe(false)
  })
  it('si los renglones no cierran, manda el del banco', () => {
    expect(arrastreQueNoCierra({ ...caso, consumosLeidos: 800404.92, totalBanco: 748504.82, arrastreBanco: -51900.10 })).toBe(false)
    const e = estadoDelImportador({ arrastreBanco: -51900.10, totalBanco: 748504.82, consumosLeidos: 800404.92, yaCargado: 800404.92 })
    expect(e.origen).toBe('banco')
    expect(e.cierra).toBe(true)
    expect(e.arrastreDescartado).toBe(null)
  })
  it('sin renglones o sin arrastre no decide nada', () => {
    expect(arrastreQueNoCierra({ ...caso, consumosLeidos: null })).toBe(false)
    expect(arrastreQueNoCierra({ ...caso, arrastreBanco: 0 })).toBe(false)
  })
  it('lo escrito a mano sigue mandando', () => {
    const e = estadoDelImportador({ ...caso, arrastreManual: -1000, yaCargado: 0 })
    expect(e.origen).toBe('manual')
    expect(e.arrastre).toBe(-1000)
  })
})
