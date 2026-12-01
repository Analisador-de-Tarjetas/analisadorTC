// src/data/iconosUI.js
// v2.345.0: el diccionario de íconos DE LA INTERFAZ.
//
// Ojo con la diferencia, que es la que me hizo pisar el archivo equivocado:
// `iconos.js` es el catálogo de ~200 íconos que elegís vos para tus CATEGORÍAS
// (con buscador: "peluqueria" encuentra ✂️). Esto es otra cosa: son los íconos
// que dibuja la app para sus propios conceptos, y no se eligen, se respetan.
//
// Por qué existe: la app usa 2.076 emojis de 323 tipos distintos. Eso no es un
// sistema de íconos. Un sistema funciona cuando son veinte o treinta y cada
// uno significa SIEMPRE lo mismo; con 323, el ojo deja de leerlos como íconos
// y los lee como decoración.
//
// No se pueden migrar los 2.076 de una: la mayoría están pegados a un texto
// puntual ("🍊 Pago FLEX", "🏦 el pago mínimo") y ahí el emoji es parte de la
// frase, no un ícono de interfaz. Lo que sí se puede es frenar la deriva:
//
//   1. Los conceptos que se repiten por toda la app viven acá, con un solo
//      dibujo. Si mañana el ingreso pasa a ser otro emoji, se cambia acá y
//      cambia en todos lados.
//   2. `scripts/check-iconos.mjs` rechaza en el build los casos donde el mismo
//      concepto ya se estaba dibujando de dos formas distintas.
//
// Regla para lo que viene: si el ícono representa un CONCEPTO del dominio
// (una cuenta, un ingreso, una alerta), va acá. Si es parte de una frase
// suelta, puede quedar en el texto.

export const ICONOS = {
  // Plata
  ingreso:      '💰',
  egreso:       '💸',
  efectivo:     '💵',
  ahorro:       '🐷',

  // Dónde vive la plata
  cuenta:       '🏦',
  tarjeta:      '💳',
  qr:           '📲',
  comercio:     '🏪',
  hogar:        '🏠',

  // Documentos y tiempo
  comprobante:  '🧾',
  resumen:      '📄',
  lista:        '📋',
  calendario:   '📅',
  reloj:        '🕐',
  pendiente:    '⏳',

  // Estados
  ok:           '✅',
  alerta:       '⚠️',
  info:         '💡',
  cerrado:      '🔒',
  interno:      '🔁',      // recargas, ajustes, refinanciaciones
  actualizar:   '🔄',      // recargar datos, regenerar

  // Acciones
  agregar:      '➕',
  editar:       '✏️',
  borrar:       '🗑️',
  buscar:       '🔍',
  descargar:    '⬇️',
  deshacer:     '↩️',
  correr:       '⏭️',      // pasar al resumen siguiente

  // Análisis
  estadistica:  '📊',
  tendencia:    '📈',
  categoria:    '🏷️',
  persona:      '👤',
}

export default ICONOS
