// src/utils/tableroTarjetas.js
//
// v2.489.0: LAS ALERTAS DEL TABLERO DE TARJETAS.
//
// El Panorama tiene que poder leerse en treinta segundos, y para eso la regla
// no es "mostrar todo lo que sabemos" sino AL MÁXIMO TRES avisos, ordenados
// por lo que más aprieta. Diez alertas juntas es lo mismo que ninguna: se
// dejan de leer.
//
// Por qué el orden vive acá y no en la pantalla: elegir cuáles son las tres
// más importantes es una decisión de cálculo, se puede probar, y si mañana
// hay una alerta nueva el criterio sigue estando en un solo lugar.
//
// Las tres clases, en orden:
//   'critica' → plata que ya se fue y se sigue pagando (ocio financiado)
//   'aviso'   → el mes que viene ya está comprometido por arriba del techo
//   'alivio'  → cuándo se libera plata, si no se agregan cuotas nuevas
//
// ⚠️ Ninguna alerta juzga. Dicen qué pasa y cuánto; no dicen que esté mal.
// Una TV en cuotas puede ser 🟣 Extraordinario y estar perfectamente
// justificada — por eso el ocio financiado se mide SOLO sobre 🔴 Extra/Ocio.
const r2 = (n) => Math.round(n * 100) / 100
const num = (v) => Number(v) || 0

const ORDEN = { critica: 0, aviso: 1, alivio: 2 }

/**
 * @param compromiso  lo que devuelve `compromisoPorCuotas`
 * @param serie       los meses de `planDeAccion` ([{ mes, total, terminan }])
 * @param techo       el objetivo mensual del usuario (0 = no configurado)
 * @param mesLabel    cómo se escribe un mes ('2026-11' → 'noviembre')
 * @returns hasta 3 alertas { id, nivel, titulo, detalle, monto }
 */
/** Cuántas alertas admite el tablero. Es la REGLA, no un detalle de la
 *  pantalla — por eso está acá y no como un número suelto. (Los 5 indicadores
 *  son tiles fijos de `TableroTarjetas`: no hay lista que recortar.) */
export const TOPE_ALERTAS = 3

export function alertasDeTarjetas({
  compromiso = null, serie = [], techo = 0, mesLabel = (m) => m,
} = {}) {
  const out = []

  // 1. Ocio que se sigue pagando. Es el más fuerte porque es plata que ya se
  //    gastó y sigue ocupando los meses que vienen.
  if (num(compromiso?.ocio?.total) > 0) {
    out.push({
      id: 'ocio', nivel: 'critica',
      monto: r2(compromiso.ocio.total),
      titulo: `Tenés ${compromiso.ocio.total} de Extra / Ocio todavía en cuotas`,
      detalle: num(compromiso.ocio.proximoMes) > 0
        ? `Pagás ${compromiso.ocio.proximoMes} por mes por gastos de antes.`
        : '',
      valores: { total: r2(compromiso.ocio.total), porMes: r2(compromiso.ocio.proximoMes) },
    })
  }

  // 2. El mes que viene, ya comprometido. Solo se avisa si hay techo: sin un
  //    objetivo cargado, "tenés $3.000.000 comprometidos" no es una alerta,
  //    es un dato — y ya está arriba en el tablero.
  const proximo = serie.find(m => m.mes === compromiso?.mesProximo)
  if (techo > 0 && proximo && num(proximo.total) > techo) {
    out.push({
      id: 'proximo', nivel: 'aviso',
      monto: r2(proximo.total - techo),
      titulo: `${mesLabel(proximo.mes)} ya está ${r2(proximo.total - techo)} por encima de tu techo`,
      detalle: 'Y eso es antes de agregar compras nuevas.',
      valores: { comprometido: r2(proximo.total), techo: r2(techo) },
    })
  }

  // 3. El alivio: el primer mes en que se libera plata porque terminan planes.
  //    Es la única alerta buena, y por eso va: un tablero que solo reta no se
  //    mira dos veces.
  const conFin = serie.find(m => (m.terminan || []).length > 0)
  if (conFin) {
    const libera = r2((conFin.terminan || []).reduce((s, t) => s + num(t.cuota), 0))
    if (libera > 0) {
      out.push({
        id: 'alivio', nivel: 'alivio',
        monto: libera,
        titulo: `En ${mesLabel(conFin.mes)} liberás ${libera} por mes`,
        detalle: 'Si no agregás cuotas nuevas.',
        valores: { porMes: libera, planes: (conFin.terminan || []).length },
      })
    }
  }

  return out
    .sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel])
    .slice(0, TOPE_ALERTAS)   // ⚠️ v2.638.0: la CONSTANTE, no un 3 pelado — el
                              // comentario decía "el tope es la regla, no un detalle
                              // de la pantalla" y abajo había un literal
}

