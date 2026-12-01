// src/data/clasesIngreso.js
//
// ─── v2.655.0: LOS TIPOS DE INGRESO, COMO DATO DEL HOGAR ───
//
// "Me gustaría poder gestionar de otra manera las distintas opciones de
// clasificación de los ingresos; hoy solo puedo ver esa pantalla y agregar uno
// que otro, pero sin poner ícono ni nada."
//
// ⚠️ EL DEFECTO DE FONDO: VIVÍAN EN `localStorage`.
//
// Desde la v2.65.0 los tipos que creabas se guardaban con
// `localStorage.setItem('clasesIngresoCustom', ...)` — o sea, EN ESE TELÉFONO.
// Abriendo la app en la compu no existían, y no había forma de editarlos ni de
// borrarlos desde ningún lado. Es la misma historia que el módulo Colegio, que
// venía de una app que guardaba en localStorage: se porta el dominio, no el
// almacenamiento.
//
// Y el ícono era `🏷️` fijo, escrito a mano en `agregarClaseIngreso`: por eso
// los propios se veían todos iguales al lado de los de fábrica, que sí tienen
// el suyo.
//
// Ahora viven en `hogar.clasesIngreso`, como `bloquesCategoria` y
// `topesFinalidad`: un campo del hogar, que viaja, se comparte entre los dos
// miembros y se puede editar.
//
// ⚠️ LAS DE FÁBRICA NO SE BORRAN, PERO SE PUEDEN VESTIR. Son parte del
// cálculo: 'genuino' es el que la app usa como tu ingreso real, 'recarga' lo
// reconoce `claseDeIngreso` sola, 'encargo' abre la bolsa (v2.643.0). Borrar
// una rompería esos números. Lo que sí se puede es cambiarle el nombre y el
// ícono, igual que a una categoría default con su override.

/** Las de fábrica. La `key` es la que usa el cálculo y NO cambia nunca. */
export const CLASES_FIJAS = [
  { key: 'genuino',   icono: '💼', nombre: 'Genuino',
    desc: 'Ingreso propio (sueldo, honorarios, ventas)' },
  // v2.132.0: sueldo cobrado por adelantado — es plata tuya y real, pero
  // corresponde a un mes que todavía no llegó (el mes que viene cobrás menos)
  { key: 'adelanto',  icono: '⏩', nombre: 'Adelanto de sueldo',
    desc: 'Cobro adelantado: es tuyo, pero el mes que viene cobrás menos' },
  // ⚠️ v2.676.0: NO es un ingreso. Está en esta lista para poder marcar una
  // recarga cargada a mano como transferencia recibida, pero no suma en
  // Ingresos: suma en Caja y en 💳 Financiamiento utilizado.
  { key: 'recarga',   icono: '💳', nombre: 'Recarga con tarjeta',
    desc: 'No es plata ganada. Es liquidez que obtuviste usando la tarjeta: cuenta en Caja, no como Ingreso' },
  { key: 'ayuda',     icono: '🤝', nombre: 'Ayuda',
    desc: 'Aporte o ayuda de un tercero' },
  { key: 'reintegro', icono: '↩️', nombre: 'Reintegro',
    desc: 'Devolución o reintegro' },
  // ⚠️ v2.643.0: plata que te dieron PARA una compra puntual. No es ingreso
  // propio ni ayuda: es un gasto prefinanciado por otro, y el patrimonio no se
  // mueve (tenés la plata Y la deuda). Misma forma que un reintegro, al revés
  // en el tiempo: el reintegro vuelve después de pagar, esto llega antes.
  { key: 'encargo',   icono: '🧾', nombre: 'Para una compra',
    desc: 'Te dieron plata para comprar algo puntual: no es tuya, ya tiene destino' },
  { key: 'otro',      icono: '📦', nombre: 'Otro',
    desc: 'Otro ingreso de terceros' },
]

/** Las que el cálculo conoce por su nombre: no se pueden borrar. */
export const CLAVES_FIJAS = CLASES_FIJAS.map(c => c.key)
export const esClaseFija = (key) => CLAVES_FIJAS.includes(key)

/** El ícono de una clase propia a la que todavía nadie le eligió uno. */
export const ICONO_SIN_CONFIGURAR = '🏷️'

/**
 * La `key` a partir del nombre. Se escribe UNA vez, al crear: después el
 * nombre se puede cambiar libremente sin tocar un solo movimiento, porque lo
 * que quedó guardado en el comprobante es la key.
 */
export const slugClase = (s) => 'c_' + String(s || '')
  .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

/** Cómo se lee una key que nadie configuró: "c_asignacion_familiar" → "asignacion familiar". */
export const nombreDesdeKey = (key) => String(key || '')
  .replace(/^c_/, '').replace(/_/g, ' ').trim()
