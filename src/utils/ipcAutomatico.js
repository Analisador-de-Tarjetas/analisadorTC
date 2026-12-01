// src/utils/ipcAutomatico.js
//
// v2.878.0: 📈 completar SOLO el IPC que falta, con el que publica el INDEC.
//
// La tabla es la del hogar (`hogar.inflacionIPC`), la MISMA de Servicios /
// alquiler: no hay otra lista de inflación. Reglas:
//   · solo meses CERRADOS (el del mes en curso el INDEC no lo publicó todavía);
//   · nunca se pisa un valor que ya está (lo cargado a mano manda);
//   · se intenta como mucho una vez por día por dispositivo.

const tieneValor = (indices, mk) => Number.isFinite(Number(indices?.[mk])) && indices?.[mk] !== null && indices?.[mk] !== ''

/** Los meses pedidos que ya cerraron y no tienen IPC. */
export function mesesSinIPC(indices = {}, meses = [], mesHoy) {
  return [...new Set(meses)].filter(mk => /^\d{4}-\d{2}$/.test(mk) && mk < mesHoy && !tieneValor(indices, mk)).sort()
}

/** De lo traído, solo lo que completa un hueco pedido. Nunca pisa. */
export function indicesNuevos(indices = {}, traidos = {}, faltan = []) {
  const out = {}
  faltan.forEach(mk => {
    const v = Number(traidos?.[mk])
    if (!tieneValor(indices, mk) && Number.isFinite(v)) out[mk] = v
  })
  return out
}

/** ¿Ya se intentó hoy en este dispositivo? */
export const tocaIntentar = (ultimoIntento, hoy) => ultimoIntento !== hoy
