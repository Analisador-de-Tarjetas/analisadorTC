// src/utils/servicios/vencimiento.js
//
// v2.870.0: ¿CUÁNDO VENCE ESTE SERVICIO, EL MES QUE ESTÁS MIRANDO?
//
// La tarjeta decía "Sin fecha" con la boleta cargada y su vencimiento puesto
// ("Claro - Octubre 26 · vence 16/10"): la fecha salía SOLO del día fijo del
// servicio (`diaVencimiento`), y la del papel no se miraba.
//
// Manda lo que dice la BOLETA, que es lo que se paga:
//   1. la primera que vence de las de este mes (`_pendMes`);
//   2. si no hay, la primera de las arrastradas (ya vencida: se dice así);
//   3. si no hay boleta con fecha, el día fijo del servicio proyectado al mes.
// Sin ninguna de las tres no se inventa: null ("Sin fecha").

const ISO = /^\d{4}-\d{2}-\d{2}$/

const primeraFecha = (lista = []) =>
  (Array.isArray(lista) ? lista : [])
    .map(p => String(p?.vence || '').slice(0, 10))
    .filter(v => ISO.test(v))
    .sort()[0] || null

const aFechaLocal = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/**
 * @param pendMes    las boletas de este mes (cajón `mes`)
 * @param pendViejos las arrastradas (cajón `viejo`)
 * @param proyectada Date del día fijo del servicio en el mes, o null
 * @returns { fecha: Date, origen: 'boleta' | 'arrastrada' | 'servicio' } | null
 */
export function vencimientoDelServicio({ pendMes = [], pendViejos = [], proyectada = null } = {}) {
  const deEsteMes = primeraFecha(pendMes)
  if (deEsteMes) return { fecha: aFechaLocal(deEsteMes), origen: 'boleta' }
  const vieja = primeraFecha(pendViejos)
  if (vieja) return { fecha: aFechaLocal(vieja), origen: 'arrastrada' }
  return proyectada instanceof Date && !Number.isNaN(proyectada.getTime())
    ? { fecha: proyectada, origen: 'servicio' } : null
}
