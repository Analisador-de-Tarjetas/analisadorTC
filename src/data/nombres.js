// src/data/nombres.js
//
// v2.896.0: LOS NOMBRES QUE SE PRESTABAN A CONFUSIÓN, en un solo lugar.
//
// "🧮 Sobrante" nombraba dos números: el tile de Movimientos (lo que entró
// menos lo que salió, de lo que YA pasó) y la solapa de Resumen (lo que va a
// quedar libre a fin de mes si se cumple el plan: una PROYECCIÓN). Y
// "Panorama" eran la sección de Tarjeta y el resumen del hogar en Resumen.
// Mismo nombre para dos cosas = "andá a Sobrante" no dice a cuál.
//
// Cada uno tiene ahora su nombre y la frase que lo explica. Las pantallas los
// leen de acá, así no vuelven a divergir. Solo cambian los NOMBRES: ninguna
// cuenta se tocó. `scripts/check-nombres.mjs` vigila que no vuelvan los viejos.
export const NOMBRES = {
  // Movimientos: ingresos − egresos del mes (flujo real)
  sobrante: {
    icono: '🧮', nombre: 'Sobrante',
    que: 'Lo que entró menos lo que salió de tus cuentas, de lo que ya pasó.',
  },
  // Resumen → la solapa del plan y la caja del mes (proyección)
  planDelMes: {
    icono: '🗓️', nombre: 'Plan del mes',
    que: 'Cuánto te va a quedar libre a fin de mes si entra lo que falta y pagás lo previsto.',
  },
  // El número principal del plan (`cajaDelMes().finDeMes`)
  libreFinDeMes: {
    icono: '💰', nombre: 'Libre a fin de mes',
    que: 'Lo que te queda después de cubrir lo que falta pagar, gastar y ahorrar este mes. Es una proyección.',
  },
  // Tarjeta → la sección con Hoy / Consumo / Evolución / Vencimientos / Plan
  estadoTarjetas: {
    icono: '📊', nombre: 'Estado',
    que: 'Cómo están tus tarjetas: cuánto vence este mes, cuánto debés en cuotas y cómo viene.',
  },
  // Resumen → arriba de todo
  panoramaHogar: {
    icono: '🧠', nombre: 'Panorama del hogar',
    que: 'El mes de toda la casa en siete números. Tocá uno para ver el detalle.',
  },
}

/** "🗓️ Plan del mes" */
export const conIcono = (clave) => `${NOMBRES[clave].icono} ${NOMBRES[clave].nombre}`
