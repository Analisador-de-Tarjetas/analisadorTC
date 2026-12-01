// src/utils/limiteTarjeta.js
// v2.369.0: el LÍMITE de una tarjeta y cuánto te queda disponible.
//
// El banco te muestra dos números —"Límite total" y "Disponible para
// compras"— y el segundo se mueve solo: baja con cada compra y sube con cada
// pago. La app puede estimarlo, porque sabe todo lo que compraste y todo lo que
// pagaste; lo que NO puede saber es con qué criterio tu banco libera el límite,
// que cambia de emisor en emisor:
//
//   · algunos te toman la compra ENTERA y la liberan cuota por cuota
//   · otros liberan el límite apenas te facturan y cobran el resumen
//   · otros están en el medio
//
// Por eso acá no hay una única cuenta: hay tres, se muestran las tres con lo
// que da cada una, y elegís la que se parece a lo que dice tu banco. Y si
// además cargás el disponible real de un día, se guarda la diferencia y las
// estimaciones siguientes salen corregidas por ese desfase. La app estima; el
// número fino lo ponés vos.

import { hoyISO } from './fechas' // v2.440.0
import { isoDe } from './fechas' // v2.440.0

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

export const CRITERIOS_LIMITE = [
  {
    id: 'deuda',
    label: 'Toda la deuda',
    corto: 'Todo lo que debés',
    ayuda: 'La compra te toma el límite entero el día que la hacés y se libera cuota por cuota. Es lo más común en la Argentina.',
  },
  {
    id: 'resumenes',
    label: 'Este resumen y el próximo',
    corto: 'Lo cercano',
    ayuda: 'Lo que falta del resumen en curso, más el que viene, más lo que compraste después del último cierre. Para bancos que liberan el límite más rápido.',
  },
  {
    id: 'ciclo',
    label: 'Solo lo no facturado',
    corto: 'Lo no facturado',
    ayuda: 'Lo que falta del resumen en curso más las compras del ciclo abierto. El criterio más suelto: el límite se libera apenas te facturan.',
  },
]

/** El límite guardado en la tarjeta, con los valores por defecto puestos. */
/**
 * ⚠️ v2.708.0: UNA LECTURA DEL BANCO MAYOR QUE EL LÍMITE NO ES UN DISPONIBLE.
 *
 * Nación informa como "disponible en cuotas" $31.273.603 con un límite de
 * $3.450.000: es otra medida (capacidad de financiación), no lo que queda del
 * límite. Tomada como corrección, el ajuste valía +$28 millones, el disponible
 * quedaba clavado en el techo aunque compraras y el modal mostraba "-806%".
 * Una lectura así se guarda y se muestra, pero no corrige el cálculo.
 */
export function lecturaComparable(limite, disponibleLeido) {
  return num(limite) > 0 && num(disponibleLeido) <= num(limite)
}

export function limiteDe(tarjeta) {
  const l = tarjeta?.limite || {}
  const lectura = (x) => x?.fecha ? { fecha: String(x.fecha), disponible: num(x.disponible) } : null
  const leido = lectura(l.leido)
  const leidoCuotas = lectura(l.leidoCuotas)
  // v2.708.0: la corrección de una lectura no comparable no vale (ver arriba)
  const vale = (lim, lec) => !lec || lecturaComparable(lim, lec.disponible)
  return {
    total:    num(l.total),
    criterio: CRITERIOS_LIMITE.some(c => c.id === l.criterio) ? l.criterio : 'deuda',
    ajuste:   vale(l.total, leido) ? num(l.ajuste) : 0,
    leido,
    // v2.371.0: el SUBLÍMITE de cuotas (Nación Visa y Mastercard, entre otras).
    // Es plata del mismo límite, pero con su propio tope y su propio disponible.
    cuotas:       num(l.cuotas),
    ajusteCuotas: vale(l.cuotas, leidoCuotas) ? num(l.ajusteCuotas) : 0,
    leidoCuotas,
  }
}

/**
 * v2.371.0: EL SUBLÍMITE DE COMPRAS EN CUOTAS.
 *
 * Nación (Visa y Mastercard) muestra dos disponibles: uno para comprar en 1
 * pago y otro para comprar en cuotas. Salen del MISMO límite —lo que gastás en
 * cuotas también te baja el de compras— pero el de cuotas tiene su propio techo,
 * más bajo, y por eso los dos números nunca coinciden.
 *
 * Acá la cuenta es una sola y directa: lo que te queda por pagar de todo lo que
 * compraste en cuotas. Ese es el criterio con el que el banco libera este tope —
 * cuota que pagás, cuota que se te libera— y por eso no hace falta elegir entre
 * varios como en el límite general.
 *
 * @param pendienteEnCuotas suma de las cuotas que todavía no vencieron (o vencen
 *                          este mes) de los gastos en más de una cuota
 */
export function estadoLimiteCuotas(tarjeta, pendienteEnCuotas = 0) {
  const l = limiteDe(tarjeta)
  if (!(l.cuotas > 0)) return { hay: false }
  const usadoCrudo = r2(num(pendienteEnCuotas))
  const dispCrudo  = l.cuotas - usadoCrudo
  const disponible = Math.min(Math.max(dispCrudo + l.ajusteCuotas, 0), l.cuotas)
  const usado      = r2(l.cuotas - disponible)
  return {
    hay: true,
    total: l.cuotas,
    usadoCrudo, disponibleCrudo: r2(dispCrudo),
    ajuste: l.ajusteCuotas,
    leido: l.leidoCuotas,
    usado, disponible: r2(disponible),
    pct: Math.min(100, Math.round((usado / l.cuotas) * 100)),
    excedido: dispCrudo + l.ajusteCuotas < 0 ? r2(Math.abs(dispCrudo + l.ajusteCuotas)) : 0,
  }
}

/**
 * Cuánto límite estás usando según cada criterio.
 *
 * @param d      la fila de `dataPorTarjeta` (totales del mes, ciclo y próximo)
 * @param deuda  la deuda total de la tarjeta (saldoDeTarjeta().deuda)
 */
export function usadoPorCriterio(d = {}, deuda = 0) {
  const impagoDelMes = Math.max(num(d.totalEsteMes) - num(d.saldadoEsteMes ?? d.pagadoEsteMes), 0)
  const ciclo   = num(d.comprasCicloTotal)
  const proximo = num(d.totalProxMes)
  return {
    deuda:     r2(num(deuda)),
    resumenes: r2(impagoDelMes + proximo + ciclo),
    ciclo:     r2(impagoDelMes + ciclo),
  }
}

/**
 * El estado del límite para mostrar: total, usado, disponible y el % gastado.
 * `disponible` ya sale corregido por el desfase que dejó tu última lectura.
 */
export function estadoLimite(tarjeta, d = {}, deuda = 0) {
  const l = limiteDe(tarjeta)
  const usados = usadoPorCriterio(d, deuda)
  const usadoCrudo = usados[l.criterio] ?? usados.deuda
  // El ajuste corrige el DISPONIBLE (que es el número que leés en el banco)
  const dispCrudo  = l.total > 0 ? l.total - usadoCrudo : 0
  const disponible = l.total > 0 ? Math.min(Math.max(dispCrudo + l.ajuste, 0), l.total) : 0
  const usado      = l.total > 0 ? r2(l.total - disponible) : r2(usadoCrudo)
  return {
    ...l,
    hayLimite: l.total > 0,
    usados,
    usadoCrudo: r2(usadoCrudo),
    disponibleCrudo: r2(dispCrudo),
    usado, disponible: r2(disponible),
    pct: l.total > 0 ? Math.min(100, Math.round((usado / l.total) * 100)) : 0,
    // Ojo: si la cuenta se pasa del límite, el banco no te deja comprar y acá
    // el disponible queda en 0. Se avisa aparte en vez de mostrar un negativo.
    excedido: l.total > 0 && dispCrudo + l.ajuste < 0 ? r2(Math.abs(dispCrudo + l.ajuste)) : 0,
  }
}

/**
 * El desfase a guardar cuando cargás el disponible REAL que muestra el banco:
 * lo que le falta a mi cuenta para dar tu número.
 */
export function ajustePorLectura(total, usadoCrudo, disponibleReal) {
  return r2(num(disponibleReal) - (num(total) - num(usadoCrudo)))
}

// ═══════════════════════════════════════════════════════════════════════════
// v2.395.0: EL HISTORIAL DEL LÍMITE — qué te lo fue comiendo y qué lo liberó
// ═══════════════════════════════════════════════════════════════════════════
//
// El disponible es un número que sube y baja todo el tiempo, y hasta ahora la
// app mostraba solo la foto de hoy. Faltaba la película: en qué se te fue el
// límite, cuándo se liberó, y cuándo el banco te lo cambió.
//
// Dos clases de evento, y conviene tener clara la diferencia:
//
//   · Los CALCULADOS salen de los movimientos que ya están cargados —cada
//     compra te come límite, cada pago te lo libera—. No se guardan en ningún
//     lado: se derivan, como todo lo demás en esta app.
//   · Los DECLARADOS los ponés vos y no se pueden deducir de nada: que el
//     banco te subió el límite, o el disponible real que leíste un día en la
//     app. Esos SÍ se guardan, en `tarjeta.limite.historial`.
//
// Lo que este historial NO es: un extracto con saldo corriente. El disponible
// de arriba se calcula con el criterio que elegiste (`estadoLimite`), y ninguno
// de los tres criterios es "sumá y restá esta lista" — el de 'deuda' libera
// cuota por cuota, el de 'ciclo' libera cuando el banco factura. Poner una
// columna de saldo acá daría un número que no coincide con el de arriba, y de
// los dos el bueno es el de arriba. Así que la lista muestra cada movimiento
// con su monto y su signo, y los subtotales por mes; el disponible se sigue
// leyendo de donde siempre.

/** Un evento declarado, listo para guardar en `limite.historial`. */
function eventoDeLimite(tipo, datos = {}) {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fecha: datos.fecha || hoyISO(),
    tipo,                              // 'limite' | 'sublimite' | 'lectura' | 'lecturaCuotas'
    anterior: num(datos.anterior),
    nuevo:    num(datos.nuevo),
    nota:     String(datos.nota || ''),
  }
}

/**
 * Compara lo que había con lo que se está por guardar y devuelve los eventos
 * declarados que hay que agregar. Devuelve [] si no cambió nada relevante: no
 * queremos una entrada de historial cada vez que se abre y se cierra el modal.
 */
export function eventosDelGuardado(antes, despues) {
  const out = []
  const cambio = (a, b) => num(a) !== num(b)
  if (cambio(antes.total, despues.total)) {
    out.push(eventoDeLimite('limite', { anterior: antes.total, nuevo: despues.total }))
  }
  if (cambio(antes.cuotas, despues.cuotas)) {
    out.push(eventoDeLimite('sublimite', { anterior: antes.cuotas, nuevo: despues.cuotas }))
  }
  // Una lectura cuenta como evento nuevo solo si es de otro día o de otro monto
  const leyo = (a, b) => b?.disponible > 0 && (a?.fecha !== b.fecha || num(a?.disponible) !== num(b.disponible))
  if (leyo(antes.leido, despues.leido)) {
    out.push(eventoDeLimite('lectura', {
      fecha: despues.leido.fecha,
      anterior: num(antes.leido?.disponible), nuevo: num(despues.leido.disponible),
    }))
  }
  if (leyo(antes.leidoCuotas, despues.leidoCuotas)) {
    out.push(eventoDeLimite('lecturaCuotas', {
      fecha: despues.leidoCuotas.fecha,
      anterior: num(antes.leidoCuotas?.disponible), nuevo: num(despues.leidoCuotas.disponible),
    }))
  }
  return out
}

/** El historial guardado, más nuevo primero y recortado para que no crezca al infinito. */
function historialGuardado(tarjeta) {
  const h = tarjeta?.limite?.historial
  return (Array.isArray(h) ? h : []).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
}

export function agregarAlHistorial(historial, eventos, tope = 60) {
  return [...(Array.isArray(eventos) ? eventos : []), ...(Array.isArray(historial) ? historial : [])]
    .slice(0, tope)
}

const CLASES_EVENTO = {
  compra:    { icono: '🛒', label: 'Compra',            signo: -1, clase: 'text-rose-600' },
  cuotas:    { icono: '💳', label: 'Compra en cuotas',  signo: -1, clase: 'text-rose-600' },
  cargo:     { icono: '🏦', label: 'Cargo del banco',   signo: -1, clase: 'text-rose-600' },
  pago:      { icono: '💰', label: 'Pago del resumen',  signo: +1, clase: 'text-emerald-600' },
  credito:   { icono: '↩️', label: 'Devolución',        signo: +1, clase: 'text-emerald-600' },
  refi:      { icono: '🍊', label: 'Refinanciación',    signo: +1, clase: 'text-emerald-600' },
  limite:    { icono: '📈', label: 'Cambió el límite',  signo: 0,  clase: 'text-blue-700' },
  sublimite: { icono: '📈', label: 'Cambió el sublímite de cuotas', signo: 0, clase: 'text-blue-700' },
  lectura:   { icono: '👀', label: 'Lectura del banco', signo: 0,  clase: 'text-gray-600' },
  lecturaCuotas: { icono: '👀', label: 'Lectura del disponible en cuotas', signo: 0, clase: 'text-gray-600' },
}
export const claseDeEvento = (tipo) => CLASES_EVENTO[tipo] || CLASES_EVENTO.compra

/**
 * La película completa: los eventos calculados de los movimientos, mezclados
 * con los declarados, del más nuevo al más viejo.
 *
 * @param esCargo  para separar los cargos del banco de las compras de verdad.
 *                 Se inyecta (`esCargoFinanciero`) para no atar este archivo a
 *                 la capa de tarjetas.
 */
export function historialDeLimite(tarjeta, comprobantes = [], {
  meses = 6, esCargo = () => false,
} = {}) {
  if (!tarjeta?.id) return { eventos: [], porMes: [], desde: null }

  const hoy = new Date()
  const corte = new Date(hoy.getFullYear(), hoy.getMonth() - meses + 1, 1)
  const desdeIso = isoDe(corte) // v2.440.0: en hora de acá
  const eventos = []

  ;(comprobantes || []).forEach(c => {
    const fecha = String(c?.fecha || '')
    if (fecha < desdeIso) return
    const monto = num(c.monto)
    if (!monto) return

    // Compras: se comen el límite el día que las hacés, por el total
    if (c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id) {
      const cuotas = num(c.cuotas) || 1
      eventos.push({
        id: c.id, fecha, monto,
        tipo: esCargo(c) ? 'cargo' : cuotas > 1 ? 'cuotas' : 'compra',
        detalle: c.nombre_real || c.receptor || 'Consumo',
        extra: cuotas > 1 ? `${cuotas} cuotas` : null,
        calculado: true,
      })
      return
    }
    // Pagos del resumen: liberan
    if ((c.pago_resumen_tarjeta || c.pago_tarjeta_credito) && c.cuenta_destino_id === tarjeta.id) {
      eventos.push({
        id: c.id, fecha, monto, tipo: 'pago',
        detalle: c.concepto || c.receptor || 'Pago del resumen',
        calculado: true,
      })
      return
    }
    // Créditos y refinanciaciones que entran a la tarjeta
    if (c.cuenta_destino_id === tarjeta.id && (c.ajuste_saldo || c.tipo === 'transferencia_recibida')) {
      eventos.push({
        id: c.id, fecha, monto,
        tipo: c.refinancia_resumen || c.credito_de_plan ? 'refi' : 'credito',
        detalle: c.nombre_real || c.receptor || c.concepto || 'Crédito en la tarjeta',
        calculado: true,
      })
    }
  })

  historialGuardado(tarjeta).forEach(e => {
    if (String(e.fecha) < desdeIso) return
    eventos.push({ ...e, monto: num(e.nuevo), calculado: false })
  })

  eventos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.id).localeCompare(String(a.id)))

  // Subtotales por mes: cuánto límite te comió el mes y cuánto te liberó
  const mapa = new Map()
  eventos.forEach(e => {
    const k = String(e.fecha).slice(0, 7)
    if (!mapa.has(k)) mapa.set(k, { mes: k, uso: 0, libera: 0, eventos: [] })
    const m = mapa.get(k)
    const signo = claseDeEvento(e.tipo).signo
    if (signo < 0) m.uso += e.monto
    if (signo > 0) m.libera += e.monto
    m.eventos.push(e)
  })
  const porMes = [...mapa.values()]
    .map(m => ({ ...m, uso: r2(m.uso), libera: r2(m.libera), neto: r2(m.libera - m.uso) }))
    .sort((a, b) => b.mes.localeCompare(a.mes))

  return { eventos, porMes, desde: desdeIso }
}
