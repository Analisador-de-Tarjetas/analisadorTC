// src/utils/ingesta/impactoPrevio.js
// v2.802.0: EL IMPACTO ANTES DE CONFIRMAR (fase 3 de la ingesta).
//
// "¿Qué me hace ESTE movimiento?" — en topes, en el sobrante del mes, en las
// cuotas de los meses que vienen — más si el importe es raro para ese comercio.
//
// ⚠️ ACÁ NO SE CALCULA PLATA. Cada número viene de la función que ya lo
// calcula para otra pantalla, y se recibe hecho:
//   · topes      → `impactoDeMovimiento` (lo trae `resolverComprobante`)
//   · sobrante   → `compraEnCaja` / `compraDeDecidir` sobre `useCajaDelMes`
//   · cuotas     → `analizarCompra` de 🧠 Decidir (compromiso y mes más cargado)
// Lo único propio es decidir QUÉ vale la pena decir y con qué nivel. Lo que
// está en verde no se dice: "Sin impacto relevante" es una sola línea.
import { claveComercio, pideRecurrencia } from '../recurrencia'
import { nombreDeContraparte } from '../nombreMovimiento' // v2.832.0

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/** Los cuatro niveles, los mismos que va a usar el Centinela. */
export const NIVELES = {
  info:       { id: 'info',       icono: '🟢', orden: 0 },
  atencion:   { id: 'atencion',   icono: '🟡', orden: 1 },
  importante: { id: 'importante', icono: '🟠', orden: 2 },
  urgente:    { id: 'urgente',    icono: '🔴', orden: 3 },
}
// La banda del tope (topes.js) → el nivel
const NIVEL_DE_BANDA = { ok: 'info', cerca: 'atencion', excedido: 'importante', pasado: 'urgente' }

const nombreDe = nombreDeContraparte // v2.832.0: la regla común
const esEgreso = (d) => d && !d.interna && d.tipo !== 'transferencia_recibida' && pideRecurrencia({ ...d, tipo: d.tipo || 'otro' })

/**
 * 🟠 ¿Es raro este importe para este comercio? Contra la MEDIANA de lo que ya
 * pagaste ahí (un gasto grande aislado no la mueve). Hacen falta 4 pagos
 * previos, y el nuevo tiene que ser al menos 3 veces la mediana y $5.000 más.
 * ⚠️ No dice que sea un error: sugiere mirarlo.
 */
export function gastoFueraDeLoHabitual(datos, comprobantes = [], { minimoPrevios = 4, factor = 3, diferenciaMinima = 5000 } = {}) {
  if (!esEgreso(datos)) return null
  const monto = num(datos.monto)
  const clave = claveComercio(nombreDe(datos))
  if (!(monto > 0) || !clave) return null
  const previos = comprobantes
    .filter(c => c && c.id !== datos.id && pideRecurrencia(c) && claveComercio(nombreDe(c)) === clave
      && (c.moneda || 'ARS') === (datos.moneda || 'ARS') && num(c.monto) > 0)
    .map(c => num(c.monto))
    .sort((a, b) => a - b)
  if (previos.length < minimoPrevios) return null
  const mitad = Math.floor(previos.length / 2)
  const mediana = previos.length % 2 ? previos[mitad] : r2((previos[mitad - 1] + previos[mitad]) / 2)
  if (!(mediana > 0) || monto < mediana * factor || monto - mediana < diferenciaMinima) return null
  const promedio = r2(previos.reduce((a, b) => a + b, 0) / previos.length)
  // `mediana` es "lo que solés pagar": un gasto grande aislado no la mueve
  return { mediana, promedio, veces: previos.length, factor: Math.round((monto / mediana) * 10) / 10, maximo: previos[previos.length - 1],
           monto, diferencia: r2(monto - mediana), pct: Math.round(((monto - mediana) / mediana) * 100) }
}

/** El movimiento como la compra de 🧠 Decidir. Solo tiene sentido con tarjeta. */
export function compraParaDecidir(datos) {
  if (!datos || datos.tipo !== 'pago_tarjeta' || !datos.cuenta_origen_id || !(num(datos.monto) > 0)) return null
  const cuotas = Math.max(1, Math.round(num(datos.cuotas)) || 1)
  const cuota = num(datos.importe_cuota)
  const conInteres = cuotas > 1 && cuota > 0 && cuota * cuotas > num(datos.monto) * 1.005
  return {
    monto: num(datos.monto), medio: 'tarjeta', tarjetaId: datos.cuenta_origen_id, cuotas,
    interes: conInteres ? 'con' : 'sin', totalFinanciado: conInteres ? r2(cuota * cuotas) : 0,
    fecha: datos.fecha, que: nombreDe(datos),
  }
}

/** ¿Cuánto de ESTE mes se lleva un gasto que no es con tarjeta? (con tarjeta lo dice Decidir) */
export function salidaDeEsteMes(datos, mesActual) {
  if (!esEgreso(datos) || datos.tipo === 'pago_tarjeta') return 0
  const mes = String(datos._imputarA || datos.fecha || '').slice(0, 7)
  return mes === mesActual ? num(datos.monto) : 0
}

/**
 * La lista de lo que vale la pena decir, de lo más grave a lo menos.
 *
 * @param impacto       `resuelto.impacto` (impactoDeMovimiento)
 * @param enCaja        lo que devuelve `compraEnCaja` / `compraDeDecidir` (o null)
 * @param analisis      lo que devuelve `analizarCompra` (o null si no es con tarjeta)
 * @param situaciones   ya no se usa: la situación se muestra en su propia tarjeta
 * @param anomalia      `gastoFueraDeLoHabitual(...)`
 * @returns {{ items: [{ id, nivel, icono, texto }], relevante: boolean, peor }}
 */
export function impactoAntesDeConfirmar({ impacto = null, enCaja = null, analisis = null, situaciones = [], anomalia = null,
                                          fmt = (v) => `$${Math.round(num(v)).toLocaleString('es-AR')}`, mesLabel = (m) => m } = {}) {
  const items = []
  const agregar = (id, nivel, texto, filas = null) => items.push({ id, nivel, icono: NIVELES[nivel].icono, texto, filas })

  // v2.804.0: la financiación / refinanciación NO se repite acá: ya la muestra
  // la tarjeta de la situación (fase 2), con su capital y su costo. Decirla dos
  // veces seguidas era ruido.

  // Topes: el más restrictivo (el que se queda sin aire primero)
  const t = impacto?.masRestrictivo
  if (t?.hay) {
    const nivel = NIVEL_DE_BANDA[t.estado?.id] || 'info'
    const usa = t.tope > 0 ? Math.round((num(t.sumando) / t.tope) * 100) : 0
    if (nivel === 'urgente' || nivel === 'importante') {
      const cual = `${String(t.medida || 'el tope').toLowerCase()} ${t.etiqueta}`.trim()
      agregar('tope', nivel, `${t.seExcedeConEste ? 'Con este gasto se pasa' : 'Supera'} el ${cual}: ${fmt(t.proyectado)} de ${fmt(t.tope)} (${t.pctConEste}%).`)
    } else if (nivel === 'atencion') {
      agregar('tope', 'atencion', `${t.etiqueta} queda en el ${t.pctConEste}% de su tope (${fmt(t.restante)} disponibles).`)
    } else if (usa >= 15) {
      agregar('tope', 'atencion', `Utiliza el ${usa}% del tope de ${t.etiqueta}.`)
    }
  }

  // Lo libre a fin de mes (la caja del 🗓️ Plan del mes)
  if (enCaja && num(enCaja.antes) !== num(enCaja.ahora)) {
    if (enCaja.banda === 'comprometedora') {
      agregar('sobrante', 'urgente', `Deja lo libre a fin de mes en ${fmt(enCaja.ahora)} (era ${fmt(enCaja.antes)}): por debajo de cero.`)
    } else if (enCaja.banda === 'ajustada') {
      agregar('sobrante', 'importante', `Baja lo libre a fin de mes de ${fmt(enCaja.antes)} a ${fmt(enCaja.ahora)}: se come parte del margen de seguridad (${fmt(enCaja.margen)}).`)
    } else if (enCaja.antes > 0 && (enCaja.antes - enCaja.ahora) / enCaja.antes >= 0.1) {
      agregar('sobrante', 'atencion', `Baja lo libre a fin de mes de ${fmt(enCaja.antes)} a ${fmt(enCaja.ahora)}.`)
    }
  }

  // Cuotas de los meses que vienen
  const c = analisis?.compromiso
  const cuotas = num(analisis?.compra?.cuotas)
  if (c && cuotas > 1) {
    const usaPico = !(c.aumento > 0) && c.pico
    const mes = usaPico ? c.pico.mes : c.mes
    const antes = usaPico ? c.pico.antes : c.antes
    const despues = usaPico ? c.pico.despues : c.despues
    agregar('cuotas', 'importante', `Agrega ${fmt(analisis.compra.cuota)} mensuales en cuotas durante ${cuotas} meses. En ${mesLabel(mes)}: ${fmt(antes)} → ${fmt(despues)}.`)
  }

  if (anomalia) {
    // v2.804.0: sin "es un error": dice cuánto más es y contra qué
    agregar('anomalia', 'importante',
      'Gasto fuera de lo habitual: este importe es bastante más alto que lo que solés pagar en este comercio. No te frena: revisalo si no lo esperabas.',
      [['Lo que solés pagar', fmt(anomalia.mediana)], ['Este gasto', fmt(anomalia.monto)],
       ['Diferencia', `+${fmt(anomalia.diferencia)} (+${anomalia.pct}%)`]])
  }

  items.sort((a, b) => NIVELES[b.nivel].orden - NIVELES[a.nivel].orden)
  const relevante = items.some(i => i.nivel !== 'info')
  return { items, relevante, peor: items[0]?.nivel || 'info' }
}

/** El detalle de cuotas futuras ("Cuotas actuales → nueva → nuevo compromiso"), o null. */
export function cuotasFuturas(analisis) {
  const c = analisis?.compromiso
  if (!c || !(num(analisis?.compra?.cuotas) > 1)) return null
  const usaPico = !(c.aumento > 0) && c.pico
  return {
    mes: usaPico ? c.pico.mes : c.mes,
    actuales: usaPico ? c.pico.antes : c.antes,
    nueva: num(analisis.compra.cuota),
    nuevo: usaPico ? c.pico.despues : c.despues,
    hasta: analisis.ultimaCuota || null,
  }
}

/**
 * v2.804.0: 🔎 VER IMPACTO — el detalle, renglón por renglón. Cada número es el
 * de su motor (la caja del 🗓️ Plan del mes, el tope de `impactoDeMovimiento`, la
 * cuota de 🧠 Decidir); lo que no se puede saber va en null y la pantalla dice
 * "Sin datos suficientes". Nunca se rellena con una estimación propia.
 * @returns [{ id, label, valor: number|null, signo?, nota? }]
 */
export function desgloseDelImpacto({ datos = null, enCaja = null, analisis = null, impacto = null } = {}) {
  if (!datos) return []
  const conTarjeta = datos.tipo === 'pago_tarjeta'
  const t = impacto?.masRestrictivo
  const filas = [
    { id: 'sobranteActual', label: 'Libre a fin de mes, hoy', valor: enCaja ? r2(enCaja.antes) : null },
    { id: 'nuevoGasto', label: 'Nuevo gasto', valor: num(datos.monto) > 0 ? -r2(datos.monto) : null,
      nota: conTarjeta ? 'Con tarjeta: lo paga el resumen, no sale todo este mes.' : null },
  ]
  if (conTarjeta && num(analisis?.compra?.cuotas) > 1) {
    filas.push({ id: 'cuota', label: 'Nueva cuota mensual', valor: -r2(analisis.compra.cuota) })
  }
  if (t?.hay) {
    filas.push({ id: 'tope', label: `Tope de ${t.etiqueta}`, valor: r2(t.proyectado), tope: r2(t.tope), pct: t.pctConEste })
  }
  filas.push({ id: 'sobranteEstimado', label: 'Libre a fin de mes, con este', valor: enCaja ? r2(enCaja.ahora) : null })
  return filas
}
