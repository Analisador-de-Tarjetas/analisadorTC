// src/utils/sobrante.js
// v2.271.0: la aritmética del planificador mensual, sacada de la pantalla.
//
// El "sobrante" es una resta simple —lo que entra menos lo que sale menos lo
// que apartás— pero leerlo era un trabajo: seis tarjetas apiladas, todas
// abiertas, todas con inputs, y el número importante compitiendo con treinta
// números más.
//
// Lo que hace falta para que se lea es otra cosa: pensarlo en SOBRES. Lo que
// entra se reparte en cuatro sobres (fijos, tarjetas, día a día, ahorro) y lo
// que sobra es tuyo. Cada sobre tiene un plan y un consumido, así que la
// pregunta "¿cómo vengo?" se contesta mirando cuánto le queda a cada uno.
//
// Acá vive esa cuenta, sin nada de React, para poder verificarla.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Los cuatro sobres en los que se reparte lo que entra, en orden de lectura. */
export const SOBRES = [
  { id: 'servicios', icono: '🧾', nombre: 'Servicios fijos', color: 'blue',
    barra: 'bg-blue-400',   texto: 'text-blue-700',
    ayuda: 'Lo que ya está comprometido: luz, gas, internet, colegio' },
  { id: 'tarjetas',  icono: '💳', nombre: 'Tarjetas', color: 'purple',
    barra: 'bg-purple-400', texto: 'text-purple-700',
    ayuda: 'Los resúmenes que vencen este mes' },
  { id: 'variables', icono: '🛒', nombre: 'Día a día', color: 'amber',
    barra: 'bg-amber-400',  texto: 'text-amber-700',
    ayuda: 'Lo único que se puede regular sobre la marcha: super, comida, nafta' },
  { id: 'ahorro',    icono: '🐷', nombre: 'Ahorro', color: 'teal',
    barra: 'bg-teal-400',   texto: 'text-teal-700',
    ayuda: 'Lo que querés apartar antes de gastarlo' },
]

/**
 * Cuántos días quedan del mes (contando hoy). En un mes que no es el actual
 * son todos los del mes: el plan se mira entero.
 */
export function diasDelMes(mesKey, hoy = new Date()) {
  const [anio, mes] = String(mesKey || '').split('-').map(Number)
  if (!anio || !mes) return { total: 0, transcurridos: 0, restantes: 0, esActual: false }
  const total = new Date(anio, mes, 0).getDate()
  const esActual = anio === hoy.getFullYear() && mes === hoy.getMonth() + 1
  if (!esActual) {
    const pasado = `${anio}-${String(mes).padStart(2, '0')}` <
                   `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
    return { total, transcurridos: pasado ? total : 0, restantes: pasado ? 0 : total, esActual: false }
  }
  const transcurridos = hoy.getDate()
  return { total, transcurridos, restantes: total - transcurridos + 1, esActual: true }
}

/**
 * Lo que REALMENTE pasó en el mes, repartido en los mismos sobres que el plan.
 * Sin esto, "plan vs real" es un solo número y no dice dónde te fuiste.
 *
 * `esPagoResumen(c)` se inyecta: el criterio vive en utils/flujo.
 */
export function realPorSobre(comprobantes = [], mesKey, esPagoResumen = () => false) {
  // v2.349.0: `recargas` se cuenta aparte a propósito. Una recarga es plata que
  // la TARJETA te adelanta: entra a la cuenta hoy y la devolvés en el resumen.
  // Contarla como ingreso del mes dejaría planificar con plata prestada y
  // taparía el agujero. Pero tampoco puede desaparecer sin decir nada —que es
  // lo que hacía— porque uno ve entrar 850.000 a la cuenta y no los encuentra
  // en el plan. Ahora se muestra en su propio renglón.
  const out = { ingresos: 0, servicios: 0, tarjetas: 0, variables: 0, total: 0, recargas: 0 }
  const TIPOS_SALIDA = ['transferencia_enviada', 'pago_qr', 'pago_debito', 'pago_efectivo']

  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    if (!c || String(c.fecha || '').slice(0, 7) !== mesKey) return
    if (c.rendimiento) return
    const monto = num(c.monto)
    if (!monto) return

    // Un ajuste "real" (plata que se movió y no estaba registrada) cuenta;
    // una "corrección" de saldo no es un movimiento.
    if (c.ajuste_saldo) {
      if (c.ajuste_tipo === 'real') {
        if (c.es_ingreso) out.ingresos = r2(out.ingresos + monto)
        else out.variables = r2(out.variables + monto)
      }
      return
    }
    if (c.tipo === 'transferencia_recibida') {
      if (!c.interna) out.ingresos = r2(out.ingresos + monto)
      else if (c.recarga_id) out.recargas = r2(out.recargas + monto)
      return
    }
    // Pagar el resumen ES el gasto de la tarjeta; la compra ya se contó ahí
    if (esPagoResumen(c)) { out.tarjetas = r2(out.tarjetas + monto); return }
    if (c.interna) return
    if (c.tipo === 'pago_tarjeta') return
    if (!TIPOS_SALIDA.includes(c.tipo) && c.tipo !== 'otro') return
    if (c.servicio_id) { out.servicios = r2(out.servicios + monto); return }
    out.variables = r2(out.variables + monto)
  })

  out.total = r2(out.servicios + out.tarjetas + out.variables)
  return out
}

/**
 * El resumen del mes: la resta, el reparto de cada peso y el ritmo.
 *
 * @param plan  { ingresos, servicios, tarjetas, variables, ahorro }
 * @param real  lo que devuelve realPorSobre (opcional)
 * @param dias  lo que devuelve diasDelMes (opcional)
 */
export function resumenSobrante(plan = {}, real = null, dias = null) {
  const ingresos  = num(plan.ingresos)
  const servicios = num(plan.servicios)
  const tarjetas  = num(plan.tarjetas)
  const variables = num(plan.variables)
  const ahorro    = num(plan.ahorro)

  const gastos    = r2(servicios + tarjetas + variables)
  const disponible = r2(ingresos - gastos)
  const sobrante   = r2(disponible - ahorro)
  const comprometido = r2(gastos + ahorro)

  // El reparto: de cada peso que entra, cuánto va a cada sobre. Cuando el plan
  // se pasa de los ingresos, la base es el plan — si no, las barras se cortan
  // y no se ve POR CUÁNTO te pasaste.
  const base = Math.max(ingresos, comprometido, 1)
  const parte = (v) => Math.round((v / base) * 1000) / 10
  const reparto = [
    { id: 'servicios', monto: servicios, pct: parte(servicios) },
    { id: 'tarjetas',  monto: tarjetas,  pct: parte(tarjetas) },
    { id: 'variables', monto: variables, pct: parte(variables) },
    { id: 'ahorro',    monto: ahorro,    pct: parte(ahorro) },
    { id: 'libre',     monto: Math.max(0, sobrante), pct: parte(Math.max(0, sobrante)) },
  ]

  // Cuánto de lo que entra ya tiene dueño
  const usadoPct = ingresos > 0 ? Math.round((comprometido / ingresos) * 100) : null

  // El ritmo: lo que queda libre repartido en los días que faltan. Es la
  // lectura accionable — "$11.200 por día" se entiende sin pensar.
  const restantes = dias?.restantes ?? 0
  const porDia = restantes > 0 ? r2(Math.max(0, sobrante) / restantes) : null

  // Cómo viene cada sobre contra su plan
  const consumo = real ? {
    ingresos:  progreso(real.ingresos,  ingresos,  true),
    servicios: progreso(real.servicios, servicios),
    tarjetas:  progreso(real.tarjetas,  tarjetas),
    variables: progreso(real.variables, variables),
  } : null

  const sobranteReal = real ? r2(real.ingresos - real.total) : null

  return {
    ingresos, servicios, tarjetas, variables, ahorro,
    gastos, disponible, sobrante, comprometido,
    reparto, usadoPct, porDia, dias, consumo, sobranteReal,
    vaBien: sobrante >= 0,
  }
}

/**
 * Cómo viene un sobre: cuánto usaste de lo planeado y cuánto le queda.
 * En los ingresos, pasarse es BUENO; en los gastos es al revés.
 */
export function progreso(usado, plan, masEsMejor = false) {
  const u = num(usado), p = num(plan)
  const pct = p > 0 ? Math.round((u / p) * 1000) / 10 : null
  const queda = r2(p - u)
  const excedido = p > 0 && u > p
  return {
    usado: r2(u), plan: r2(p), pct, queda,
    excedido,
    // "vaBien" es lo que decide el color, y no es lo mismo para todos:
    // gastar el 120% de lo planeado es malo; cobrar el 120% es una alegría.
    vaBien: p <= 0 ? true : (masEsMejor ? u >= p * 0.95 : u <= p),
  }
}
