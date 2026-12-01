// src/data/changelog.js
// Notas de versión que ve el usuario (modal de novedades). La más nueva va ARRIBA.
// tipo: 'feat' (Nuevo) · 'mejora' (Mejora) · 'fix' (Arreglo) · 'refactor' (Cambio) · 'docs' (Info).
// Español argentino, voseo, emojis: igual que el Gestor.

export const CHANGELOG = [
  {
    version: '0.5.0',
    fecha: '2026-12-01',
    titulo: '🔐 Candado: PIN, huella o Face ID',
    cambios: [
      { tipo: 'feat', texto: '🔐 Arriba a la derecha está ⚙️ Ajustes. Ahí activás el candado: la app te pide la huella, Face ID o un PIN de 4 a 8 números para abrirse, aunque el celular ya esté desbloqueado.' },
      { tipo: 'feat', texto: '⏱️ Elegís cuándo te lo vuelve a pedir: al volver a la app después de un rato, o si la dejás abierta sin tocarla.' },
      { tipo: 'mejora', texto: '🔑 Si te olvidás el PIN, "Olvidé mi PIN" te verifica con tu cuenta de Google y elegís uno nuevo, sin perder nada. Después de 5 intentos mal te hace esperar, y al 10° cierra la sesión.' },
      { tipo: 'mejora', texto: '🚪 "Cerrar sesión" ahora está adentro de ⚙️ Ajustes.' },
    ],
  },
  {
    version: '0.4.0',
    fecha: '2026-12-01',
    titulo: '📋 Número de versión y novedades, como en el Gestor',
    cambios: [
      { tipo: 'feat', texto: '📋 Arriba, al lado del título, está el número de versión. Tocalo y ves todas las novedades de la app.' },
      { tipo: 'feat', texto: '🎉 Cuando sale una versión nueva, la app te muestra sola qué cambió la primera vez que entrás.' },
      { tipo: 'mejora', texto: '➕ El botón de arriba ahora dice "Nueva", así en el teléfono entra entero el título.' },
    ],
  },
  {
    version: '0.3.1',
    fecha: '2026-12-01',
    titulo: '✂️ Cargar una tarjeta es más corto',
    cambios: [
      { tipo: 'mejora', texto: '✂️ El formulario de la tarjeta ya no tiene Resumen, Reconocimiento de comprobantes, Funciones ni Notas. Quedan nombre, banco, límite y las fechas de cierre y vencimiento.' },
    ],
  },
  {
    version: '0.3.0',
    fecha: '2026-12-01',
    titulo: '💳 Llegó la pantalla de Tarjetas',
    cambios: [
      { tipo: 'feat', texto: '💳 La misma pantalla de Tarjetas del Gestor: a pagar ahora, próximo, deuda total, ciclo abierto y plan de cuotas.' },
      { tipo: 'feat', texto: '➕ Nueva tarjeta: nombre, banco, últimos 4 dígitos, límite, día de cierre y de vencimiento.' },
      { tipo: 'feat', texto: '🛒 Cargar compras en 1 pago o en cuotas: en la tarjeta, ··· Más → Cargar un gasto acá.' },
    ],
  },
  {
    version: '0.2.0',
    fecha: '2026-12-01',
    titulo: '🧮 Los cálculos de tarjetas',
    cambios: [
      { tipo: 'refactor', texto: '🧮 Por dentro llegaron los cálculos de tarjetas del Gestor (cuotas, cierres, resúmenes, dólares) con sus 503 pruebas. Todavía no se ven en pantalla.' },
    ],
  },
  {
    version: '0.1.0',
    fecha: '2026-12-01',
    titulo: '🚀 Arranque',
    cambios: [
      { tipo: 'feat', texto: '🔐 Entrar con tu cuenta de Google. Cada uno ve solo sus tarjetas.' },
      { tipo: 'docs', texto: '📄 Páginas de privacidad y condiciones de uso.' },
    ],
  },
]
