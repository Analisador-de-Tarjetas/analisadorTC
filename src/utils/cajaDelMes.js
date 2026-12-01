// src/utils/cajaDelMes.js
//
// v2.692.0: 💰 LA CAJA DEL MES — "¿CUÁNTA PLATA TENGO REALMENTE PARA DECIDIR?"
//
// El Sobrante era una resta de planes: ingresos − servicios − tarjetas − día a
// día − ahorro. Eso contesta "¿me alcanza el plan?", pero mezcla lo que ya pasó
// con lo que va a pasar, y no dice cuánta plata tenés HOY ni cuánto podés
// gastar sin comprometer lo que falta pagar.
//
// ─── LAS CUATRO PALABRAS QUE NO SON LO MISMO ───
//
//   DEUDA       lo que debés en total (la tarjeta entera, cuotas futuras
//               incluidas). Es información patrimonial: NO entra en la caja.
//   COMPROMISO  lo que tenés que pagar ESTE mes (el resumen que vence, la
//               boleta del mes).
//   PAGO        lo que efectivamente ya salió este mes.
//   GASTO       el consumo (el día a día).
//
// ⚠️ NADA SE CUENTA DOS VECES. Cada número sale de UN lugar:
//
//   ya salió      → los movimientos reales del mes (`realPorSobre`)
//   falta pagar   → por renglón: lo del mes − lo ya pagado de ESE renglón
//                   (`deudaDelRenglon`, la misma regla de la pantalla). Lo
//                   pagado está en "ya salió" y no vuelve a restar.
//   tarjetas      → lo que vence ESTE mes, nunca la deuda total: una cuota de
//                   diciembre no sale de la plata de septiembre.
//   una compra con tarjeta de este mes → no sale de la caja de este mes: la
//                   paga el resumen en el que cae (que ya está en su renglón).
//   ahorro        → lo apartado (aportes a cuentas de ahorro, la regla del
//                   informe) y lo que falta apartar del objetivo.
//
// Todo es cálculo puro: la pantalla junta los datos y esto los cruza.

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100
const lista = (v) => (Array.isArray(v) ? v : [])
const norm = (s) => String(s || '').trim().toLowerCase()

/** Margen de seguridad por defecto: el 10% de lo que entra. */
export const MARGEN_POR_DEFECTO = { modo: 'pct', valor: 10 }

/**
 * Los estados, con su regla escrita. Se miden sobre lo que queda libre a fin
 * de mes como % de los ingresos proyectados: un número, no un color.
 */
export const ESTADOS_CAJA = {
  sano:         { icono: '🟢', label: 'Sano',         regla: 'queda libre el 15% o más de lo que entra' },
  ajustado:     { icono: '🟡', label: 'Ajustado',     regla: 'queda libre entre el 5% y el 15% de lo que entra' },
  comprometido: { icono: '🔴', label: 'Comprometido', regla: 'queda libre menos del 5% de lo que entra' },
  deficit:      { icono: '⚫', label: 'Déficit',      regla: 'no alcanza para cubrir todo lo previsto' },
}
export const UMBRALES_CAJA = { sano: 15, ajustado: 5 }

/**
 * Los ingresos: lo que ENTRÓ y lo que FALTA ENTRAR.
 *
 * Se cruzan por fuente (el nombre de quien te paga, como los carga el plan):
 * de cada fuente planeada, lo que falta es lo planeado menos lo que ya entró
 * de ella. Lo que entró sin estar en el plan cuenta como entrado (plata que ya
 * está), y lo que entró de más en una fuente no inventa un faltante negativo.
 */
export function ingresosDelMes({ plan = [], porFuente = {}, total = 0 }) {
  const entroDe = {}
  Object.entries(porFuente || {}).forEach(([k, v]) => { entroDe[norm(k)] = (entroDe[norm(k)] || 0) + num(v) })
  const filas = lista(plan).filter(p => num(p.monto) > 0).map(p => {
    const entro = r2(entroDe[norm(p.nombre)] || 0)
    return { nombre: p.nombre || 'Ingreso', plan: r2(p.monto), entro, falta: r2(Math.max(0, num(p.monto) - entro)) }
  })
  const faltaEntrar = r2(filas.reduce((s, f) => s + f.falta, 0))
  const entro = r2(total)
  return {
    entro, faltaEntrar, proyectado: r2(entro + faltaEntrar),
    planeado: r2(filas.reduce((s, f) => s + f.plan, 0)),
    filas,
    // sin plan cargado, lo proyectado es solo lo que entró: se dice
    sinPlan: filas.length === 0,
  }
}

/**
 * Un grupo de renglones (servicios o tarjetas): total del mes, pagado y lo
 * que falta. `aPagar` es lo del renglón en el plan; `pagado`, lo ya pagado DE
 * ESE renglón este mes.
 */
export function renglonesDelMes(renglones = []) {
  const filas = lista(renglones).map(x => {
    const falta = r2(Math.max(0, num(x.aPagar) - num(x.pagado)))
    return { ...x, aPagar: r2(x.aPagar), pagado: r2(x.pagado), falta }
  })
  return {
    filas,
    pagado: r2(filas.reduce((s, f) => s + f.pagado, 0)),
    falta: r2(filas.reduce((s, f) => s + f.falta, 0)),
  }
}

/** El margen en pesos, según el modo. */
export function margenEnPesos(margen = MARGEN_POR_DEFECTO, ingresosProyectados = 0) {
  const m = margen || MARGEN_POR_DEFECTO
  if (m.modo === 'monto') return r2(Math.max(0, num(m.valor)))
  return r2(Math.max(0, num(ingresosProyectados) * num(m.valor) / 100))
}

/**
 * La caja entera del mes.
 *
 * @param ingresos  { plan: [{nombre, monto}], porFuente: {nombre: monto}, total }
 *                  total = lo que entró de verdad (sin recargas, como Ingresos)
 * @param recargas  liquidez por recargas del mes (0 si no se cuentan)
 * @param salio     lo que ya salió: { servicios, tarjetas, variables } (realPorSobre)
 * @param servicios [{ id, nombre, aPagar, pagado }] los del plan
 * @param tarjetas  [{ id, nombre, aPagar, pagado, deuda }] aPagar = lo que vence este mes
 * @param diaADia   { plan }   el presupuesto del día a día
 * @param ahorro    { objetivo, ahorrado }
 * @param margen    { modo: 'pct'|'monto', valor }
 * @param dias      diasDelMes (para el "por día")
 */
export function cajaDelMes({
  ingresos = {}, recargas = 0, salio = {}, servicios = [], tarjetas = [],
  diaADia = {}, ahorro = {}, margen = MARGEN_POR_DEFECTO, dias = null,
} = {}) {
  const ing = ingresosDelMes(ingresos)
  const sv = renglonesDelMes(servicios)
  const tj = renglonesDelMes(tarjetas)

  // ── Lo que ya pasó ──
  const entro = r2(ing.entro + num(recargas))
  const yaSalio = {
    servicios: r2(salio.servicios), tarjetas: r2(salio.tarjetas), variables: r2(salio.variables),
  }
  const salioTotal = r2(yaSalio.servicios + yaSalio.tarjetas + yaSalio.variables)
  const ahorrado = r2(Math.max(0, num(ahorro.ahorrado)))
  const hoy = r2(entro - salioTotal - ahorrado)

  // ── Lo que falta ──
  const faltaPagar = r2(sv.falta + tj.falta)
  const planDia = r2(Math.max(0, num(diaADia.plan)))
  const faltaGastar = r2(Math.max(0, planDia - yaSalio.variables))
  const objetivoAhorro = r2(Math.max(0, num(ahorro.objetivo)))
  const faltaAhorrar = r2(Math.max(0, objetivoAhorro - ahorrado))

  // ── Las respuestas ──
  // 🟢 LIBRE: con lo que ya entró, después de todo lo que falta
  const libre = r2(hoy - faltaPagar - faltaGastar - faltaAhorrar)
  // 📅 FIN DE MES: si entra lo que falta entrar
  const finDeMes = r2(libre + ing.faltaEntrar)
  const proyectadoIngresos = r2(entro + ing.faltaEntrar)
  const margenPesos = margenEnPesos(margen, proyectadoIngresos)
  // 💸 cuánto se puede gastar sin tocar compromisos ni el margen
  const puedoGastarYa = r2(Math.max(0, libre - margenPesos))
  const puedoGastarMes = r2(Math.max(0, finDeMes - margenPesos))

  // ── Estado: sobre lo que queda a fin de mes ──
  const pctLibre = proyectadoIngresos > 0 ? Math.round((finDeMes / proyectadoIngresos) * 1000) / 10 : null
  const estado = finDeMes < 0 ? 'deficit'
    : pctLibre == null ? (finDeMes > 0 ? 'sano' : 'comprometido')
    : pctLibre >= UMBRALES_CAJA.sano ? 'sano'
    : pctLibre >= UMBRALES_CAJA.ajustado ? 'ajustado' : 'comprometido'

  // ── El mensaje principal (reemplaza al "TE FALTA") ──
  // `texto` lleva {monto} para que la pantalla ponga el número con su formato.
  const mensaje = (() => {
    if (finDeMes < 0) {
      return { id: 'deficit', icono: '🔴', titulo: 'Déficit proyectado',
        texto: `Con los ingresos y gastos actuales faltan {monto} para cubrir todo.`, monto: r2(-finDeMes) }
    }
    if (libre < 0) {
      return { id: 'faltanIngresos', icono: '🔴', titulo: 'Faltan ingresos',
        texto: `Para cubrir todo lo planificado del mes todavía deberían entrar {monto}.`, monto: r2(-libre) }
    }
    if (estado === 'ajustado' || estado === 'comprometido') {
      return { id: 'ajustado', icono: '🟡', titulo: 'Margen ajustado',
        texto: `Te quedan {monto} libres después de cubrir tus compromisos.`, monto: finDeMes }
    }
    return { id: 'disponible', icono: '🟢', titulo: 'Tenés disponible',
      texto: `Después de tus compromisos y gastos previstos te quedan {monto} libres.`, monto: finDeMes }
  })()

  // ── 📊 A dónde se va cada peso (lo que SALE del bolsillo este mes) ──
  const destinos = [
    { id: 'servicios', monto: r2(yaSalio.servicios + sv.falta) },
    { id: 'tarjetas',  monto: r2(yaSalio.tarjetas + tj.falta) },
    { id: 'variables', monto: r2(Math.max(planDia, yaSalio.variables)) },
    { id: 'ahorro',    monto: r2(Math.max(objetivoAhorro, ahorrado)) },
  ]
  const usado = destinos.reduce((s, d) => s + d.monto, 0)
  const base = Math.max(proyectadoIngresos, usado, 1)
  const reparto = [...destinos, { id: 'libre', monto: r2(Math.max(0, finDeMes)) }]
    .map(d => ({ ...d, pct: Math.round((d.monto / base) * 1000) / 10 }))

  return {
    // HOY
    entro, recargas: r2(recargas), yaSalio, salioTotal, ahorrado, hoy,
    // LO QUE FALTA
    faltaEntrar: ing.faltaEntrar, faltaPagar, faltaGastar, faltaAhorrar,
    // LAS RESPUESTAS
    libre, finDeMes, margen: margenPesos, puedoGastarYa, puedoGastarMes,
    porDia: dias?.restantes > 0 ? r2(puedoGastarYa / dias.restantes) : null,
    // el detalle de cada bloque
    ingresos: { ...ing, proyectado: proyectadoIngresos },
    servicios: { ...sv, total: r2(yaSalio.servicios + sv.falta) },
    tarjetas: {
      ...tj, total: r2(yaSalio.tarjetas + tj.falta),
      // informativa: NO entra en la caja
      deudaTotal: r2(lista(tarjetas).reduce((s, t) => s + num(t.deuda), 0)),
    },
    diaADia: { plan: planDia, gastado: yaSalio.variables, restante: faltaGastar,
               excedido: r2(Math.max(0, yaSalio.variables - planDia)) },
    ahorro: { objetivo: objetivoAhorro, ahorrado, falta: faltaAhorrar },
    // cuánto de lo que entra ya tiene destino (sin el libre)
    comprometidoPct: proyectadoIngresos > 0 ? Math.round((Math.min(usado, base) / proyectadoIngresos) * 1000) / 10 : null,
    gastoFijo: r2(yaSalio.servicios + sv.falta + yaSalio.tarjetas + tj.falta),
    necesario: r2(usado),
    estado, pctLibre, mensaje, reparto,
  }
}

/**
 * 🛡️ ¿Cómo queda la caja con una compra? Sin decidir: dice en qué banda cae.
 *
 * @param caja        lo que devuelve `cajaDelMes`
 * @param deEsteMes   cuánto de la compra sale de la plata de ESTE mes (contado,
 *                    o la cuota que cae en el resumen de este mes)
 * @param porMes      cuánto sale por mes en los meses que vienen (la cuota)
 */
export function compraEnCaja(caja, { deEsteMes = 0, porMes = 0 } = {}) {
  if (!caja) return null
  const ahora = r2(caja.finDeMes - num(deEsteMes))
  // los meses que vienen: si se parecen a este, la cuota sale de lo que sobra
  const proximos = num(porMes) > 0 ? r2(caja.finDeMes - num(porMes)) : null
  const peor = proximos != null ? Math.min(ahora, proximos) : ahora
  const banda = peor < 0 ? 'comprometedora' : peor < caja.margen ? 'ajustada' : 'segura'
  return {
    antes: caja.finDeMes, ahora, proximos, margen: caja.margen, banda,
    ...BANDAS_COMPRA[banda],
  }
}
export const BANDAS_COMPRA = {
  segura:         { icono: '🟢', label: 'Compra dentro del margen',  texto: 'entra en tu dinero libre y deja intacto el margen de seguridad' },
  ajustada:       { icono: '🟡', label: 'Compra ajustada',           texto: 'es posible, pero se come parte del margen de seguridad' },
  comprometedora: { icono: '🔴', label: 'Compra comprometedora',     texto: 'deja el mes proyectado en negativo' },
}

/**
 * La compra de 🧠 Decidir, llevada a la caja: qué parte sale de ESTE mes y
 * cuánto por mes después. Con tarjeta, sale del mes solo la cuota que cae en
 * el resumen de este mes (una compra después del cierre no toca esta caja);
 * de contado o con débito, sale todo ahora.
 *
 * @param a          lo que devuelve `analizarCompra`
 * @param mesActual  'YYYY-MM'
 */
export function compraDeDecidir(caja, a, mesActual) {
  if (!caja || !a?.compra) return null
  const c = a.compra
  if (c.medio !== 'tarjeta') return compraEnCaja(caja, { deEsteMes: num(c.total || c.precio) })
  const cuota = num(c.cuota)
  const caeAhora = a.primerPago === mesActual
  return compraEnCaja(caja, {
    deEsteMes: caeAhora ? cuota : 0,
    // los meses que vienen: la cuota, si hay más de una o si el primer pago es después
    porMes: (!caeAhora || num(c.cuotas) > 1) ? cuota : 0,
  })
}
