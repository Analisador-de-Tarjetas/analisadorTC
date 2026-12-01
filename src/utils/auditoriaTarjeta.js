// src/utils/auditoriaTarjeta.js
// v2.383.0: POR QUÉ LA DEUDA DE LA APP NO ES LA DEL BANCO.
//
// La deuda de una tarjeta se calcula como cualquier saldo: todo lo que
// compraste menos todo lo que pagaste. Es correcto mientras cada compra esté
// UNA vez. Cuando no coincide con la del banco —y puede no coincidir por mucho—
// hay dos causas conocidas, las dos de carga y no de cuenta:
//
//  1. COMPRAS DUPLICADAS POR EL IMPORTADOR. El resumen del banco vuelve a traer
//     cada cuota mes a mes ("GOMEZ PARDO 2/3"). El importador registra la compra
//     ENTERA la primera vez y después la reconoce para no repetirla, pero el
//     reconocimiento se apoya en el nombre y en la fecha deducida: si la IA leyó
//     el comercio un poco distinto, o el cierre corrió la cuota de mes, la misma
//     compra entra de nuevo. Cada duplicado suma su TOTAL a la deuda.
//
//  2. REFINANCIACIONES SIN SU CRÉDITO. Refinanciar mueve la deuda, no la
//     agranda: el capital deja de deberse como resumen y vuelve como plan. Si el
//     plan entró por el importador y nadie acreditó ese capital, conviven las
//     compras viejas y el plan que las reemplazó.
//
// Este módulo no corrige nada solo —no puede: dos compras iguales el mismo mes
// en el mismo comercio existen de verdad—. Lo que hace es juntar la evidencia y
// ponerle número, para decidir en dos minutos en vez de revisar 300 renglones.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Nombre comparable: sin acentos, sin símbolos, sin dobles espacios. */
const claveNombre = (s) => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9 ]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

const mesDe = (c) => String(c?.fecha || '').slice(0, 7)
const distanciaMeses = (a, b) => {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  if (!ay || !by) return 999
  return Math.abs((by * 12 + bm) - (ay * 12 + am))
}

/**
 * Compras que parecen ser la MISMA cargada más de una vez.
 *
 * La huella del duplicado del importador es muy precisa: mismo comercio, mismo
 * plan, misma cuota al peso (los dos montos salen de la misma multiplicación) y
 * fechas separadas por menos meses que la cantidad de cuotas — o sea, los dos
 * planes se pisan, que es imposible si fueran compras distintas del mismo
 * importe exacto... pero no imposible del todo. Por eso son CANDIDATOS.
 */
function comprasDuplicadas(gastos = []) {
  const grupos = new Map()
  ;(gastos || []).forEach(c => {
    if (!c || !mesDe(c)) return
    const n = Math.max(Math.round(num(c.cuotas)) || 1, 1)
    const nombre = claveNombre(c.nombre_real || c.receptor || '')
    if (!nombre) return
    // La cuota redondeada al peso: dos cargas del mismo plan dan idéntico
    const cuota = Math.round(num(c.monto) / n)
    const clave = `${nombre}|${n}|${cuota}`
    if (!grupos.has(clave)) grupos.set(clave, [])
    grupos.get(clave).push(c)
  })

  const out = []
  grupos.forEach((lista, clave) => {
    if (lista.length < 2) return
    const orden = [...lista].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
    const n = Math.max(Math.round(num(orden[0].cuotas)) || 1, 1)

    // Se agrupa por RACIMOS de compras que se pisan entre sí, no por la clave
    // entera: el mismo comercio puede tener una compra igual medio año después,
    // y esa no tiene nada de sospechosa. Solo cuentan las que conviven.
    let racimo = [orden[0]]
    const racimos = []
    for (let i = 1; i < orden.length; i++) {
      if (distanciaMeses(mesDe(orden[i - 1]), mesDe(orden[i])) < n) racimo.push(orden[i])
      else { racimos.push(racimo); racimo = [orden[i]] }
    }
    racimos.push(racimo)

    racimos.filter(r => r.length >= 2).forEach((items, i) => {
      out.push({
        clave: `${clave}#${i}`,
        nombre: items[0].nombre_real || items[0].receptor || 'Consumo',
        cuotas: n,
        cantidad: items.length,
        montoUnitario: r2(num(items[0].monto)),
        // Lo que se recuperaría dejando UNA sola
        sobrante: r2(num(items[0].monto) * (items.length - 1)),
        items,
      })
    })
  })
  return out.sort((a, b) => b.sobrante - a.sobrante)
}

/**
 * Refinanciaciones que todavía no tienen su crédito de capital.
 *
 * Sin el capital declarado no se sabe cuánto de ese plan es deuda vieja
 * reempaquetada, así que el total del plan es la COTA MÁXIMA de lo que puede
 * estar contado dos veces. Se dice así, como cota, y no como si fuera exacto.
 */
function refisSinCredito(gastos = [], comprobantes = [], esRefi = () => false) {
  const conCredito = new Set(
    (comprobantes || []).map(c => c?.credito_de_plan).filter(Boolean))
  const items = (gastos || []).filter(c => esRefi(c) && !conCredito.has(c.id))
  return {
    items,
    cantidad: items.length,
    // El capital declarado si lo hay; si no, el total del plan como cota
    tope: r2(items.reduce((s, c) =>
      s + (num(c.capital_refinanciado) || num(c.monto)), 0)),
    declarados: items.filter(c => num(c.capital_refinanciado) > 0).length,
  }
}

/**
 * La auditoría completa de una tarjeta.
 *
 * @param gastos   los `pago_tarjeta` de la tarjeta
 * @param deuda    la deuda que hoy muestra la app
 * @param segunBanco  lo que dice el banco (0 si no lo cargaste)
 */
export function auditarDeuda({
  gastos = [], comprobantes = [], deuda = 0, segunBanco = 0, esRefi = () => false,
} = {}) {
  const dup = comprasDuplicadas(gastos)
  const refis = refisSinCredito(gastos, comprobantes, esRefi)
  const sobranteDup = r2(dup.reduce((s, d) => s + d.sobrante, 0))
  const explicado = r2(sobranteDup + refis.tope)
  const diferencia = segunBanco > 0 ? r2(num(deuda) - num(segunBanco)) : 0
  return {
    deuda: r2(num(deuda)),
    segunBanco: r2(num(segunBanco)),
    diferencia,
    duplicados: dup,
    sobranteDup,
    refis,
    explicado,
    // Cuánto de la diferencia queda sin explicar por estas dos causas
    sinExplicar: segunBanco > 0 ? r2(Math.max(diferencia - explicado, 0)) : 0,
    // Cómo quedaría la deuda si se corrigieran las dos cosas
    quedaria: r2(Math.max(num(deuda) - explicado, 0)),
    totalGastos: gastos.length,
  }
}

/**
 * v2.384.0: DE DÓNDE SALE LA DEUDA, renglón por renglón.
 *
 * El saldo de una tarjeta se arma exactamente así:
 *
 *     saldoActual = saldoBase + Σ impacto de los movimientos posteriores a la
 *                               fecha de corte de la cuenta
 *
 * y la deuda es ese saldo en negativo. Cuando el número no cierra con el del
 * banco, la única forma de saber por qué es abrirlo: cuánto suma cada clase de
 * movimiento y cuánto resta. Esto arma esa cuenta con los mismos criterios que
 * usa `impactoEnCuenta`, así los renglones tienen que dar el saldo exacto — si
 * no dieran, el propio desglose lo dice en vez de disimularlo.
 *
 * @param movimientos  los comprobantes que TOCAN la tarjeta (los que el saldo cuenta)
 * @param tarjeta      para el saldoBase
 * @param impacto      la misma `impactoEnCuenta` de la app, inyectada
 */
export function composicionDeuda({
  movimientos = [], tarjeta = {}, impacto = () => 0,
  esRefi = () => false, esCargo = () => false,
} = {}) {
  const base = num(tarjeta.saldoBase)
  const filas = {
    compras:  { id: 'compras',  icono: '🛒', label: 'Compras tuyas',        signo: -1, total: 0, cant: 0, items: [] },
    refis:    { id: 'refis',    icono: '🍊', label: 'Refinanciaciones',     signo: -1, total: 0, cant: 0, items: [] },
    cargos:   { id: 'cargos',   icono: '🏦', label: 'Intereses y cargos',   signo: -1, total: 0, cant: 0, items: [] },
    recargas: { id: 'recargas', icono: '🔁', label: 'Recargas',             signo: -1, total: 0, cant: 0, items: [] },
    pagos:    { id: 'pagos',    icono: '💰', label: 'Pagos de resumen',     signo: +1, total: 0, cant: 0, items: [] },
    creditos: { id: 'creditos', icono: '🎁', label: 'Créditos y ajustes',   signo: +1, total: 0, cant: 0, items: [] },
    otros:    { id: 'otros',    icono: '❓', label: 'Otros movimientos',    signo: 0,  total: 0, cant: 0, items: [] },
  }

  let suma = 0
  ;(movimientos || []).forEach(c => {
    const imp = num(impacto(c, tarjeta.id))
    if (!imp) return
    suma += imp
    let fila
    if (imp < 0) {
      // Todo lo que AGRANDA la deuda
      fila = c.recarga_id ? filas.recargas
           : esCargo(c)   ? filas.cargos
           : esRefi(c)    ? filas.refis
           : c.tipo === 'pago_tarjeta' ? filas.compras
           : filas.otros
    } else {
      // Todo lo que la BAJA
      fila = (c.pago_resumen_tarjeta || c.pago_tarjeta_credito) ? filas.pagos
           : (c.ajuste_saldo || c.credito_resumen || c.tipo === 'transferencia_recibida') ? filas.creditos
           : filas.otros
    }
    fila.total += Math.abs(imp)
    fila.cant  += 1
    fila.items.push({ comp: c, monto: Math.abs(imp) })
  })

  const lista = Object.values(filas)
    .filter(f => f.cant > 0)
    .map(f => ({ ...f, total: r2(f.total), items: f.items.sort((a, b) => b.monto - a.monto) }))

  const debe   = r2(lista.filter(f => f.signo < 0).reduce((s, f) => s + f.total, 0))
  const resta  = r2(lista.filter(f => f.signo > 0).reduce((s, f) => s + f.total, 0))
  const saldo  = r2(base + suma)

  return {
    base: r2(base),
    filas: lista,
    debe, resta,
    saldo,
    deuda: saldo < 0 ? r2(Math.abs(saldo)) : 0,
    aFavor: saldo > 0 ? r2(saldo) : 0,
    cantidad: (movimientos || []).length,
  }
}
