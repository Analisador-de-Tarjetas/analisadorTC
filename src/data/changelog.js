// src/data/changelog.js
// Notas de versión que ve el usuario (modal de novedades). La más nueva va ARRIBA.
// tipo: 'feat' (Nuevo) · 'mejora' (Mejora) · 'fix' (Arreglo) · 'refactor' (Cambio) · 'docs' (Info).
// Español argentino, voseo, emojis: igual que el Gestor.

export const CHANGELOG = [
  {
    version: '0.19.0',
    fecha: '2026-12-02',
    titulo: '🧹 La tarjeta, más despejada',
    cambios: [
      { tipo: 'mejora', texto: '🗂️ ⋯ Más ahora va en solapas: 🔍 Revisar, ⚙️ Configurar y 🗑️ Borrar. Ves solo lo que buscás.' },
      { tipo: 'mejora', texto: '📋 Las cuotas del resumen quedan detrás de un botón ("📋 Cuotas de enero · 13 · $…"): tocalo y se abre la lista con sus filtros.' },
      { tipo: 'mejora', texto: '🛒 "Ciclo abierto" aparece solo cuando cargaste compras nuevas a mano; con los resúmenes importados no decía nada.' },
    ],
  },
  {
    version: '0.18.0',
    fecha: '2026-12-02',
    titulo: '‹ › Recorré los próximos meses desde el Inicio',
    cambios: [
      { tipo: 'feat', texto: '‹ › El recuadro de arriba del Inicio tiene flechas: pasá al mes que viene y te dice cuánto pagarías ("$X ya comprometido + ~$Y si seguís como venís") y cuándo vence.' },
      { tipo: 'mejora', texto: '🔗 Las flechas, las barras de "Lo que viene" y "En qué se te va" van juntas: elegís un mes en cualquiera y todo muestra ese mes.' },
      { tipo: 'fix', texto: '📅 Al importar un resumen, si a la tarjeta le faltaba el día de cierre o de vencimiento, se completa solo con lo que dice el resumen.' },
      { tipo: 'fix', texto: '🔕 El aviso "No sé qué día cierra esta tarjeta" ya no aparece si ese mes tiene sus fechas cargadas.' },
    ],
  },
  {
    version: '0.17.0',
    fecha: '2026-12-02',
    titulo: '🧠 El Resumen ejecutivo habla de análisis, no de pagos · ⚙️ un botón por compra',
    cambios: [
      { tipo: 'fix', texto: '🧠 El Resumen ejecutivo ya no dice "Pagado", "Falta pagar" ni "del resumen anterior quedaron $X sin pagar": acá no se registran pagos, así que no puede saberlo. Ahora dice cuánto es el resumen, cuándo vence y el pago mínimo.' },
      { tipo: 'fix', texto: '🚦 La situación de la tarjeta se calcula con lo que dice el resumen del banco (intereses, mora, FLEX, límite), no con pagos que no se cargan. Se fue el capítulo "¿Se pagó a tiempo?". Lo mismo en el PDF.' },
      { tipo: 'mejora', texto: '⚙️ Cada compra tiene un solo botón ⚙️ con todo lo que podés hacer: ver, editar, cambiar de resumen, marcar como controlada o eliminar. Si está controlada o cambiada de resumen, lo dice un sello chico.' },
      { tipo: 'mejora', texto: '📊 En Estado, "A pagar este mes: lo que vence este mes, entre todas tus tarjetas".' },
    ],
  },
  {
    version: '0.16.0',
    fecha: '2026-12-02',
    titulo: '🧘 La vista de una tarjeta, tranquila',
    cambios: [
      { tipo: 'mejora', texto: '🧘 Al abrir una tarjeta, las cuotas del resumen ya están abiertas abajo. Una sola barra de meses (la de arriba), sin solapas ni filtros repetidos.' },
      { tipo: 'mejora', texto: '🧩 "De qué está compuesto" es el filtro: tocá 1 pago, En cuotas, FLEX o Intereses y la lista muestra solo eso. Tocalo otra vez (o "✕ Ver todo") para ver todo. Los filtros finos, en 🔍 Más filtros.' },
      { tipo: 'mejora', texto: '📋 El total va en una línea arriba de la lista ("Cuotas de diciembre · 4 · $112.000"). La comparación con meses anteriores quedó plegada en "📊 Comparar con meses anteriores".' },
      { tipo: 'mejora', texto: '🧠 El Resumen ejecutivo va al final, después de las cuotas. Y "Todos los movimientos de la tarjeta" quedó como un botón al pie.' },
    ],
  },
  {
    version: '0.15.1',
    fecha: '2026-12-02',
    titulo: '🎉 Aviso de versión nueva',
    cambios: [
      { tipo: 'feat', texto: '🎉 Cuando sale una versión nueva y tenés la app abierta, aparece abajo "Hay una versión nueva" con un botón grande: 🔄 Actualizar ahora.' },
      { tipo: 'feat', texto: '✅ Si al abrir la app ya hay una versión nueva, se actualiza sola y te avisa "Se actualizó sola".' },
    ],
  },
  {
    version: '0.15.0',
    fecha: '2026-12-02',
    titulo: '➕ Agregar tarjeta · ✏️ Editarla · 🧹 Vaciarla o eliminarla',
    cambios: [
      { tipo: 'mejora', texto: '➕ Arriba, "Agregar tarjeta" con dos opciones: 📥 con el PDF del resumen (la arma sola, con todas sus cuotas) o ✍️ manual.' },
      { tipo: 'feat', texto: '✏️ En cada tarjeta, ⋯ Más → "Editar la tarjeta": nombre, banco, últimos 4 dígitos, límite, día de cierre y de vencimiento.' },
      { tipo: 'feat', texto: '🧹 ⋯ Más → "Vaciar la tarjeta": borra todas sus compras, cuotas e importaciones y la deja lista para importar de cero.' },
      { tipo: 'feat', texto: '🗑️ ⋯ Más → "Eliminar la tarjeta": la borra junto con todo lo que tiene cargado.' },
      { tipo: 'mejora', texto: '📱 El número de versión pasó abajo del título, para que todo entre en el teléfono.' },
    ],
  },
  {
    version: '0.14.2',
    fecha: '2026-12-02',
    titulo: '📥 Importador: el mínimo, las devoluciones y la cuenta al día',
    cambios: [
      { tipo: 'feat', texto: '🏦 Al importar un resumen, el pago mínimo (y las tasas, si el resumen las trae) quedan guardados en la tarjeta.' },
      { tipo: 'fix', texto: '↩️ "Quedaría una diferencia" ya descuenta las devoluciones del resumen, que se cargan al importar. Al pie dice cuánto se descuenta.' },
      { tipo: 'fix', texto: '🔍 Si el lector lee mal el saldo anterior pero los renglones ya dan el total del resumen, toma la cuenta como al día: sin aviso falso ni arrastre inventado.' },
    ],
  },
  {
    version: '0.14.1',
    fecha: '2026-12-02',
    titulo: '✂️ La ficha de una compra, mucho más corta',
    cambios: [
      { tipo: 'mejora', texto: '✂️ Al abrir una compra: Resumen (fecha y categoría), 🏪 Comercio (el nombre y la descripción, los dos se editan ahí mismo) y 💳 Tarjeta (en qué resumen cae). Nada más.' },
      { tipo: 'mejora', texto: '🧹 Se fueron "De dónde / A dónde" (con los botones de agenda), "Moneda del cobro" (salvo que se haya cobrado en otra moneda), "Origen y relaciones", "Datos del comprobante" y los avisos pensados para cuentas de banco.' },
    ],
  },
  {
    version: '0.14.0',
    fecha: '2026-12-02',
    titulo: '📅 Lo que viene: la proyección de tus próximos resúmenes',
    cambios: [
      { tipo: 'feat', texto: '📅 En el Inicio, "Lo que viene": cada mes con lo ya comprometido (cuotas y lo que cargaste) y lo que probablemente vas a gastar si seguís como venís: compras en 1 pago, suscripciones, cuotas de compras nuevas e intereses. Tocá un mes para ver el detalle.' },
      { tipo: 'feat', texto: '🎚️ Elegís con cuántos meses de historia se calcula: 3, 6 o 12. Lo estimado se ajusta por inflación.' },
      { tipo: 'mejora', texto: '🔒 "Solo lo comprometido" muestra lo que ya está cargado, para ver cuándo te liberás de las cuotas.' },
      { tipo: 'fix', texto: '🔁 El súper (o cualquier comercio donde comprás seguido) ya no aparece como suscripción: tiene que cobrar una vez por mes y por un monto parecido.' },
      { tipo: 'fix', texto: '📅 Si a una tarjeta le falta el día de vencimiento, el Inicio te lo pide en lugar de decir que el resumen venció.' },
    ],
  },
  {
    version: '0.13.0',
    fecha: '2026-12-02',
    titulo: '🏷️ Categorías para tarjeta · 🗑️ Borrar tu cuenta · 📲 Instalala en el teléfono',
    cambios: [
      { tipo: 'mejora', texto: '🏷️ Categorías pensadas para un resumen de tarjeta: Delivery, Suscripciones digitales, Viajes, Deportes y gimnasio, Belleza, Mascotas, Regalos, Seguros… Las de "colegio", "panadería del trabajo" o "movimientos internos" ya no se ofrecen (lo cargado con ellas no se toca).' },
      { tipo: 'mejora', texto: '✂️ La ficha de una compra, más simple: sin "¿para qué fue?", ocasión ni "¿se repite?".' },
      { tipo: 'feat', texto: '🗑️ En ⚙️ Ajustes: "Borrar mi cuenta y todos mis datos". Se borra todo de nuestros servidores, para siempre.' },
      { tipo: 'feat', texto: '📲 La podés instalar en el teléfono como una app (desde el menú del navegador: "Agregar a la pantalla de inicio").' },
      { tipo: 'docs', texto: '📄 Nueva política de privacidad y condiciones de uso.' },
    ],
  },
  {
    version: '0.12.0',
    fecha: '2026-12-02',
    titulo: '📈 Tus cuotas contra la inflación · 🔁 Suscripciones y aumentos',
    cambios: [
      { tipo: 'feat', texto: '📈 En el Inicio: cuánto te falta pagar en cuotas y cuánto vale eso en pesos de hoy. "La inflación te ahorra $X". Y cada plan, cuánto vale en pesos del mes en que compraste.' },
      { tipo: 'feat', texto: '📊 Con la inflación del INDEC (se trae sola) y, para los meses que todavía no pasaron, el promedio de los últimos 3 meses publicados: la app te dice cuál usa.' },
      { tipo: 'feat', texto: '🔁 Suscripciones y débitos: lo que te cobran todos los meses (y servicios como Netflix o Spotify), cuánto suman y cuáles subieron, con el porcentaje.' },
    ],
  },
  {
    version: '0.11.1',
    fecha: '2026-12-02',
    titulo: '🔒 Limpieza de datos de ejemplo',
    cambios: [
      { tipo: 'fix', texto: '🔒 Se reemplazaron por datos inventados algunos ejemplos que habían quedado con datos reales en el código.' },
    ],
  },
  {
    version: '0.11.0',
    fecha: '2026-12-02',
    titulo: '📥 Empezá con el PDF de tu resumen · 🍊 Naranja X, leído al centavo',
    cambios: [
      { tipo: 'feat', texto: '📥 "Empezar con el PDF de mi resumen": subís el último resumen y la app arma sola tu tarjeta (banco, día de cierre, de vencimiento y límite) con todas sus cuotas. Si ya tenés esa tarjeta, te ofrece importar ahí.' },
      { tipo: 'feat', texto: '🍊 Lector propio de Naranja X: compras en 1 pago, cuotas, Pagos FLEX ("opción elegida"), Plan Z, intereses, IVA y sellos. Los renglones cierran con el total del resumen.' },
      { tipo: 'fix', texto: '↩️ Las devoluciones del resumen ahora se cargan como crédito del resumen: lo que te dice la app que pagás es lo mismo que dice el banco.' },
      { tipo: 'mejora', texto: '📋 En Tarjetas, abajo: "Agregar o actualizar una tarjeta con el PDF del resumen".' },
    ],
  },
  {
    version: '0.10.0',
    fecha: '2026-12-02',
    titulo: '🏠 Nuevo Inicio: tus tarjetas en 10 segundos',
    cambios: [
      { tipo: 'feat', texto: '💳 Arriba de todo: cuánto pagás este mes entre todas tus tarjetas y en cuántos días vence la próxima.' },
      { tipo: 'feat', texto: '📉 Cuándo te liberás: tus cuotas mes a mes para el próximo año, cuánto debés en total, desde cuándo quedás sin cuotas y qué planes terminan (con cuánto se te libera por mes).' },
      { tipo: 'feat', texto: '🗓️ El mejor día para comprar con cada tarjeta: si comprás hoy, cuándo lo pagás; y si esperás al día después del cierre, cuántos días más ganás.' },
      { tipo: 'feat', texto: '🏷️ En qué se te va: las categorías del resumen del mes, y cuánto subieron o bajaron contra el anterior.' },
      { tipo: 'mejora', texto: '🧭 Tres secciones: 🏠 Inicio, 💳 Tarjetas y 🧾 Movimientos. ¿Me conviene esta compra?, Estado completo y Compras en 1 pago se abren desde el Inicio.' },
      { tipo: 'mejora', texto: '⚡ La app abre mucho más rápido: cada sección se carga recién cuando la abrís.' },
    ],
  },
  {
    version: '0.9.1',
    fecha: '2026-12-01',
    titulo: '⏭️ El "Próximo" ya no suma el resumen de este mes',
    cambios: [
      { tipo: 'fix', texto: '⏭️ Como acá no se registran pagos, la app daba por impago el resumen de este mes y lo sumaba al próximo como "arrastre" (te mostraba el doble). Ahora cada resumen se da por pagado: el Próximo es solo lo que vence el mes que viene.' },
      { tipo: 'fix', texto: '📊 Lo mismo en Estado y en "¿De dónde salen estos números?": todos dicen el mismo número.' },
      { tipo: 'fix', texto: '📥 Al importar un resumen, la app ya no supone que el anterior quedó sin pagar. Si el resumen del banco trae saldo anterior y pagos, se usan esos.' },
    ],
  },
  {
    version: '0.9.0',
    fecha: '2026-12-01',
    titulo: '🔀 Ver la lista como quieras, en una sola fila',
    cambios: [
      { tipo: 'mejora', texto: '🔀 En el detalle del resumen, una sola fila "Ver": ▭ Por plan · 💰 Por monto · 📅 Por fecha · 📄 Como el resumen. Se combina con los chips de Tipo (1 pago, Cuotas, FLEX, Cargos).' },
      { tipo: 'fix', texto: '📅 Ordenar por fecha o por monto ahora se nota: muestra una sola lista corrida. Antes ordenaba adentro de cada plan y parecía que no hacía nada.' },
      { tipo: 'mejora', texto: '✂️ Se fueron "Crear mis grupos" y el "Ver por plan de cuotas" plegado (la lista ya va por plan).' },
      { tipo: 'mejora', texto: '📋 Volvió el total de todas las tarjetas: tocá "Este mes pagás…" arriba de la lista y ves todo junto, mes a mes, por plan y por categoría.' },
    ],
  },
  {
    version: '0.8.1',
    fecha: '2026-12-01',
    titulo: '✂️ La vista de una tarjeta, más liviana',
    cambios: [
      { tipo: 'mejora', texto: '✂️ Al abrir una tarjeta ya no aparecen el Total general ni el Resumen ejecutivo de todas las tarjetas: es la vista de UNA tarjeta. El resumen de todas quedó al pie de la lista.' },
      { tipo: 'mejora', texto: '💳 Arriba de la tarjeta dice el banco y los últimos 4 dígitos (antes, tu mail). Se fueron "Marcar revisado" y la línea de "Cerró solo el…".' },
      { tipo: 'mejora', texto: '💰 Sin botón de Pagar, ni en la lista ni en la tarjeta, ni "Pagar el resumen" en ⋯ Más.' },
    ],
  },
  {
    version: '0.8.0',
    fecha: '2026-12-01',
    titulo: '💳 Tarjetas, más simple',
    cambios: [
      { tipo: 'feat', texto: '💳 Cada tarjeta es ahora una card simple: cuánto pagás este resumen y cuándo vence, el próximo, la deuda total y tres botones: ➕ Cargar, 📥 Importar y 💰 Pagar.' },
      { tipo: 'mejora', texto: '👀 Todas las tarjetas a la vista, una debajo de la otra, aunque sean del mismo banco. Arriba, una línea: "Este mes pagás $… entre N tarjetas".' },
      { tipo: 'mejora', texto: '🔍 Tocando la tarjeta ("Ver todo ›") se abre la vista completa de esa tarjeta, con todo lo de antes: meses, plan de cuotas, de qué está compuesto, resumen ejecutivo… "← Todas las tarjetas" te devuelve a la lista.' },
    ],
  },
  {
    version: '0.7.1',
    fecha: '2026-12-01',
    titulo: '🔧 Importador: la diferencia gigante con el resumen anterior',
    cambios: [
      { tipo: 'fix', texto: '🔧 Si el lector encontraba tu pago del mes pasado pero no el "saldo anterior", el importador lo tomaba como plata a favor y te marcaba una diferencia del tamaño del pago (aunque estuviera todo conciliado). Ahora, sin el saldo anterior, lo que venía del mes pasado se toma de lo que ya tenés cargado.' },
      { tipo: 'mejora', texto: '🔍 El lector reconoce más formas de escribir el saldo anterior: "Saldo del resumen anterior", "Saldo pendiente", "Resumen anterior".' },
    ],
  },
  {
    version: '0.7.0',
    fecha: '2026-12-01',
    titulo: '🧠 Decidir · 🧾 Movimientos · 📊 Estado · 🛒 1 pago',
    cambios: [
      { tipo: 'feat', texto: '🧭 Arriba hay una barra con las secciones de Tarjeta del Gestor: 🧠 Decidir, 💳 Tarjetas, 🧾 Movim., 📊 Estado y 🛒 1 pago. Se acuerda de la última que usaste.' },
      { tipo: 'feat', texto: '🧠 Decidir: simulá una compra antes de hacerla (en cuántas cuotas, con qué tarjeta, cuánto te cambia cada mes). Nada se guarda hasta que la registres.' },
      { tipo: 'feat', texto: '🧾 Movimientos: todos los gastos de tus tarjetas, con filtros, por mes, en tiles o en tabla.' },
      { tipo: 'feat', texto: '📊 Estado: cuánto vence este mes, cuánto debés en cuotas, qué se libera cuando terminan los planes, el consumo y los vencimientos.' },
      { tipo: 'feat', texto: '🛒 1 pago: en qué gastás en un pago, cómo viene mes a mes y los topes.' },
      { tipo: 'mejora', texto: '👁️ "Esconder montos" en Tarjetas, para cuando alguien mira la pantalla.' },
    ],
  },
  {
    version: '0.6.1',
    fecha: '2026-12-01',
    titulo: '✂️ Cargar un gasto, más corto',
    cambios: [
      { tipo: 'mejora', texto: '✂️ Al cargar un gasto quedan solo monto, fecha, hora, cuotas, comercio, categoría y concepto. Se fueron ¿para qué fue?, ¿cómo se comporta?, ¿de quién es?, el pago de un servicio, la ocasión, el evento y dividir en categorías.' },
    ],
  },
  {
    version: '0.6.0',
    fecha: '2026-12-01',
    titulo: '📥 Importar el resumen del banco, sin IA · ➕ Cargar gasto a la vista',
    cambios: [
      { tipo: 'feat', texto: '📥 En cada tarjeta, "Importar resumen": subís el PDF que baja del home banking (o pegás el texto) y la app lo lee EN TU TELÉFONO, sin subirlo a ningún lado. Te muestra cuántas compras en 1 pago, cuotas, impuestos y devoluciones encontró, y si cierran con el total del resumen.' },
      { tipo: 'feat', texto: '🔍 Después pasás a la misma conciliación del Gestor: qué ya estaba cargado, qué falta y qué no coincide. Tildás y se importa.' },
      { tipo: 'mejora', texto: '➕ "Cargar gasto" ahora está a la vista en cada tarjeta, al lado de Importar resumen (antes estaba adentro de ⋯ Más).' },
      { tipo: 'mejora', texto: '✂️ La tarjeta se carga en menos bloques: "Tarjeta" (nombre, banco y últimos 4 dígitos), "Límite, deuda y tope" y "Fechas". Ya no pregunta el tipo de cuenta.' },
      { tipo: 'docs', texto: '📄 Por ahora el lector es genérico: anda con la mayoría de los PDFs digitales. Con un PDF de ejemplo de cada banco se le suma un lector afinado. No lee fotos ni escaneos.' },
    ],
  },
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
