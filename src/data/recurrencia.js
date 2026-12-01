// src/data/recurrencia.js
//
// v2.546.0: ¿ESTE GASTO SE REPITE?
//
// Es la TERCERA dimensión, y es independiente de las dos que ya había:
//
//   CATEGORÍA   qué compré        🛒 Suscripciones → MELI+
//   FINALIDAD   para qué fue      🔴 Extra / Ocio
//   RECURRENCIA cómo se comporta  🔁 Recurrente automático
//
// ⚠️ RECURRENCIA ≠ FINALIDAD, y es el error que esto viene a evitar.
// "Variable" no quiere decir "se repite" ni "el precio cambia": dice qué
// representa el gasto en la economía de la casa. Un gasto puede ser
// Recurrente + Ocio (Netflix), Recurrente + Necesario (internet, colegio),
// Recurrente + Variable (peluquería, nafta), Único + Extraordinario (una
// heladera) o Único + Trabajo (una herramienta). Las dos preguntas se
// contestan por separado porque son dos preguntas.
//
// ⚠️ Y RECURRENTE ≠ COMPROMETIDO. MELI+ son $3.490 todos los meses y no es
// deuda: si dejás de pagarlo, se corta. Una compra en 12 cuotas ya generó una
// obligación que existe aunque no compres nada más. Por eso el compromiso del
// mes las suma aparte (ver `utils/recurrencia.js`).

/**
 * Los cuatro comportamientos. `repite` es lo que usa el análisis; `automatico`
 * marca los que salen solos, que son los que uno se olvida que tiene.
 */
export const RECURRENCIAS = [
  // ⚠️ v2.580.0: LAS TRES DEFINICIONES, CORREGIDAS.
  //
  // Decían otra cosa, y la diferencia importa porque es lo que el usuario lee
  // para elegir:
  //
  //   recurrente  decía "casi siempre todos los meses: internet, Netflix, el
  //               colegio" — pero esos tres son PERIÓDICOS, y recurrente NO
  //               significa mensual.
  //   periodico   decía "no todos los meses: patente, seguro anual" — y el
  //               colegio mensual también es periódico. Lo que lo define es
  //               que el ritmo sea PREVISIBLE, no que sea largo.
  //
  // Lo que separa a los dos es el RITMO, no la frecuencia: el súper vuelve más
  // seguido que el seguro y aun así es el que no tiene ritmo.
  { id: 'unico', emoji: '1️⃣', label: 'Único', corto: 'Único',
    repite: false, automatico: false,
    ayuda: 'Pasó una vez, o no hay con qué decir que se repita: un regalo, una compra puntual, un arreglo' },
  { id: 'recurrente', emoji: '🔄', label: 'Recurrente', corto: 'Recurrente',
    repite: true,
    ayuda: 'Aparece seguido, sin un ritmo fijo: el súper, la peluquería, la fiambrería. Pueden cambiar el importe, la fecha y cada cuánto' },
  { id: 'periodico', emoji: '📅', label: 'Periódico', corto: 'Periódico',
    repite: true, periodico: true,
    ayuda: 'Vuelve en un ciclo previsible: el colegio, el seguro, la patente, una suscripción' },
]

// v2.547.0: "AUTOMÁTICO" YA NO VIVE ACÁ.
//
// Estaba como un cuarto comportamiento y era un error de modelo: automático no
// dice cada cuánto vuelve el gasto, dice CÓMO SE COBRA. Internet y MELI+ son
// los dos recurrentes; uno lo pagás vos y el otro se debita solo. Mezclarlos
// obligaba a elegir una de las dos cosas y perder la otra.
//
// La modalidad de pago ya existía en la app desde la v2.214.0
// (`debito_automatico` del comprobante, ver `<ComoSePaga>`), así que no se
// creó ningún campo nuevo: se sacó el que sobraba.
//
// Los movimientos que quedaron guardados con 'automatico' se leen como
// recurrentes — `normalizarRecurrencia` — y al editarlos se guardan bien.
const VIEJO_AUTOMATICO = 'automatico'
export const normalizarRecurrencia = (id) =>
  id === VIEJO_AUTOMATICO ? 'recurrente' : (id || '')

// ⚠️ Las cuatro se muestran SIEMPRE, sin un "⚙️ Más" como las finalidades.
// Son cuatro chips cortos que entran en dos renglones, y un segundo "⚙️ Más" en
// el mismo formulario —uno para finalidad y otro para esto— es una ambigüedad
// que no compra nada: el nombre largo queda en el `title` y en las listas.

export const recurrenciaInfo = (id) =>
  RECURRENCIAS.find(r => r.id === normalizarRecurrencia(id)) || null

/** "🔁 Recurrente automático", para una lista. */
export const labelRecurrencia = (id) => {
  const r = recurrenciaInfo(id)
  return r ? `${r.emoji} ${r.label}` : ''
}

/** ¿Este gasto vuelve el mes que viene? Lo usan los análisis. */
export const seRepite = (id) => !!recurrenciaInfo(id)?.repite

// ⚠️ v2.547.0: no hay `esAutomatico` acá a propósito. "Sale solo" es una
// propiedad del PAGO (`comprobante.debito_automatico`), no del comportamiento
// en el tiempo. Preguntarlo desde acá volvería a mezclar las dos dimensiones.
