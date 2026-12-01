// src/utils/finalidad.js
//
// v2.481.0: EL ASISTENTE QUE SUGIERE LA FINALIDAD (y no decide).
//
// Hasta acá esto era una lista de palabras sueltas: la primera que enganchaba
// ganaba. Eso alcanza para "REGALO CUMPLEAÑOS" y falla en todo lo demás,
// porque una palabra no dice para qué fue la plata:
//
//   "regalo para la maestra del colegio"  → decía Necesario (vio "colegio")
//   "juego para comprar en el colegio"    → decía Necesario (vio "colegio")
//   "hamburguesas Mostaza"                → no decía nada
//   "carne para la semana"                → decía Necesario, y está bien
//
// La diferencia entre un buscador de palabras y un asistente es que el
// asistente lee el CONJUNTO. Acá eso se resuelve con una idea sola: cada
// palabra pesa distinto según lo que sea.
//
//   · OBJETO   — qué se compró: regalo, heladera, cine, remedio. Manda.
//   · BLANDO   — qué se compró, pero admite que el contexto lo cambie:
//                golosinas, alfajores, factura. "Golosinas" solo es un antojo;
//                "golosinas para el colegio" ya no.
//   · CONTEXTO — para quién, para qué, dónde: colegio, trabajo, la semana.
//                No alcanza para decidir solo, pero recontextualiza lo blando.
//
// Con eso, "regalo para la maestra del colegio" da Extra/Ocio (el objeto manda
// sobre el contexto) y "golosinas para el colegio" da Necesario (el contexto
// manda sobre lo blando). Son dos casos que a un buscador de palabras le
// salen los dos mal, y le salen mal por la misma razón.
//
// Tres reglas más que vienen del pedido y que valen la pena escribir:
//
// 1. NUNCA se aplica sola. Esto devuelve una propuesta con su motivo; quien
//    carga elige. Por eso devuelve `motivo`: una sugerencia sin el porqué no
//    se puede corregir, solo obedecer.
// 2. SI NO SABE, LO DICE. "Eko Market — compras varias" no es Necesario: es
//    que no sabemos. Inventar ahí es peor que callarse, porque el número de
//    "se podría haber evitado" se construye con esto.
// 3. EL IMPORTE NO DECIDE. Una compra grande no es Extra/Ocio ni
//    Extraordinario por ser grande. El monto solo confirma algo que el
//    concepto ya dijo.
import { FINALIDADES, labelFinalidad } from '../data/finalidades'
import { recordarDelComercio } from './recurrencia'   // v2.546.0: lo que ya decidiste
import { memoriaDelPatron, comprobantesVigentes, memoriaDelTema, textoDelHistorial } from './memoriaFinalidad' // v2.827.0 · v2.830.0
import { plano } from './textoPlano' // v2.832.0

/** Sin acentos y en minúscula, para no escribir cada regla dos veces. */

// Un importe alto NO decide nada por sí solo (regla 3). Solo sube la confianza
// de un Extraordinario que el concepto ya sugirió: "heladera $650.000" es más
// claramente una compra puntual que "heladera $8.000", que suena a un imán.
// El número es a propósito redondo y grande; no es un umbral que clasifique.
const MONTO_COMPRA_GRANDE = 150000

// Textos que no dicen nada. No es que no encontramos la palabra: es que el
// concepto está vacío de información. Se listan para poder decir "revisá el
// concepto" en vez de "no sé".
const SIN_INFORMACION = /^(compras?|gastos?|varios|compras? varias|gastos? varios|pago|consumo|debito|credito|movimiento|-+|\.*)$/i

/**
 * Las reglas. Cada una dice qué finalidad propone, con qué fuerza y POR QUÉ.
 *
 * `fuerza`:
 *   'objeto'   → qué se compró. Gana contra el contexto.
 *   'blando'   → qué se compró, pero el contexto lo puede dar vuelta.
 *   'contexto' → para qué / para quién. Solo gana contra 'blando'.
 *
 * El orden importa dentro de cada fuerza: la primera que engancha, gana.
 * Las palabras cortas van con \b — sin eso "bar" engancha "Bariloche" y un
 * pasaje a la montaña queda clasificado como salida a tomar algo.
 */
const REGLAS = [
  // ── ⚠️ v2.825.0: LA REGLA MADRE — EL CONTEXTO MANDA ─────────────────────
  // Un mismo producto cambia de finalidad según para qué fue: "helado para
  // mirar una película" es Ocio, "helado para la comida familiar" es Variable,
  // "helado para un evento familiar excepcional" es Extraordinario. Estos
  // contextos van PRIMERO porque, cuando hay más de uno, gana el primero:
  // excepcional > personal/recreativo > obligatorio > trabajo > familiar.
  // Ninguno decide solo un producto fuerte (un remedio sigue siendo salud).
  { id: 'extraordinario', fuerza: 'contexto',
    re: /excepcional|casamiento|\bboda\b|bautismo|bautizo|comunion|confirmacion de|\b15 anos\b|fiesta de (15|quince)|cumpleanos de 15|graduacion|una vez en la vida|fuera de lo comun/,
    porque: 'El concepto dice que fue para algo excepcional, fuera de la dinámica habitual de la casa.' },
  { id: 'ocio', fuerza: 'contexto',
    re: /para (mirar|ver) (una |la )?(peli|pelicula|serie|partido)|para la peli|consumo personal|para mi(?=\s*$|\s*[,.;:)!-]| solo\b| sola\b| mism[oa]\b)|me di el gusto|darme un gusto|para picar|por gusto|de antojo|antojo/,
    porque: 'El concepto dice que fue un gusto personal o recreativo.' },
  { id: 'necesario', fuerza: 'contexto',
    re: /(lo |la |los |las )?(exige|exigen|exigio|pide|piden|pidieron|pidio) (el |la )?(colegio|escuela|maestra|seño|jardin|docente)|(?<!no (es|era|eran|son) )obligatori|requisito|lista de (utiles|materiales)|la pidieron|lo pidieron/,
    porque: 'El concepto dice que era obligatorio o que lo pidieron: cubre una obligación concreta.' },
  // v2.830.0: EL REGALO DE CUMPLEAÑOS / SOCIAL HABITUAL. Es un gasto social
  // esperado de la vida del hogar, con margen para decidir cuánto: Variable.
  // No es "regalo = Variable" (un regalo para uno mismo o uno excepcional es
  // otra cosa: esos contextos van arriba y ganan); es el regalo de un cumple
  // o para alguien del círculo de siempre. "Compañero" no lo vuelve Ocio.
  { id: 'variable', fuerza: 'contexto', social: true,
    re: /(regalo|obsequio)s? (de |del |para (el |la |un |una )?)?(cumple|cumpleanos)|\bcumple de\b|cumpleanos infantil|(regalo|obsequio)s? (para|a) (el |la |los |las |un |una |mi |mis |su |sus |nuestr[oa]s? )?(companer|compa\b|amig|familiar|sobrin|ahijad|abuel|prim[oa]s?\b|ti[oa]s?\b|herman|cunad|suegr|mama|papa|maestr|seno)/,
    porque: 'Es un regalo de cumpleaños o para alguien de tu círculo: un gasto social esperado, con margen para decidir cuánto.' },
  // v2.830.0: si el concepto dice que era OPCIONAL, no hay obligación que cubrir.
  { id: 'variable', fuerza: 'contexto',
    re: /opcional|no (es|era|eran|son) obligatori|voluntari/,
    porque: 'El concepto dice que era opcional: parte de la vida del hogar, ajustable.' },
  // v2.830.0: "actuación" o "acto" solos NO deciden: puede haber sido
  // obligatorio (🟢) u opcional (🟡). Orienta a Variable pero pregunta.
  { id: 'variable', fuerza: 'contexto', duda: 'Si lo pidió o lo exige el colegio es 🟢 Necesario; si fue opcional, 🟡 Variable.',
    re: /actuacion|\bacto\b/,
    porque: 'Es para una actividad del colegio.' },
  // ── FINANCIERO ──────────────────────────────────────────────────────────
  // Va primero: "cuota del préstamo" tiene que ser financiero y no colegio.
  { id: 'financiero', fuerza: 'objeto',
    re: /refinanc|financiaci|pago del resumen|cuota de la tarjeta|prestamo|\bintere|punitorio|deuda|adelanto de efectivo|\bflex\b|rescate|plazo fijo/,
    porque: 'Es un movimiento de deuda o financiación, no el consumo de algo.' },
  // ⚠️ v2.649.0: los impuestos y cargos POR MOVER O TENER PLATA. Es la red
  // para los que no traen la marca en el dato (uno cargado a mano, uno
  // importado de un resumen). No están acá el monotributo ni la patente: esos
  // SÍ son un para qué distinto —trabajar y tener el auto— y los clasifican las
  // reglas de abajo.
  { id: 'financiero', fuerza: 'objeto',
    re: /retencion|percepcion|\biibb\b|ingresos brutos|impuesto al cheque|impuesto de sellos|ley 25413|comision (bancaria|por transferencia)|mantenimiento de cuenta|gastos administrativos/,
    porque: 'Es un impuesto o cargo por mover la plata, no por comprar algo.' },

  // ── EXTRAORDINARIO ──────────────────────────────────────────────────────
  // Antes que necesario a propósito: una heladera es necesaria Y es una compra
  // puntual. Si cayera en Necesario, el "cuánto cuesta vivir por mes" se
  // llenaría de compras que pasan una vez cada cinco años.
  // v2.825.0: blando — "notebook para trabajo" es Trabajo, no Extraordinario.
  { id: 'extraordinario', fuerza: 'blando',
    re: /heladera|lavarropa|secarropa|lavavajilla|microondas|televisor|\btv\b|smart tv|aire acondicionado|estufa|termotanque|electrodomestico|notebook|computadora|\bpc\b|monitor|celular|telefono nuevo|colchon|sommier|mueble|sillon|placard|escritorio|bicicleta|herramienta electrica/,
    porque: 'Es una compra importante que no se repite todos los meses. Puede haber sido necesaria, pero no es parte del gasto habitual.' },
  { id: 'extraordinario', fuerza: 'objeto',
    re: /mudanza|reforma|refaccion|albanil|plomer|electricista|pintar la casa|arreglo (grande|importante)|reparacion (grande|importante)/,
    porque: 'Es un arreglo puntual, no un gasto de todos los meses.' },
  { id: 'extraordinario', fuerza: 'blando',
    re: /zapatilla|zapato|campera|abrigo|uniforme|guardapolvo|sabana|acolchado|toalla|juego de cama|cortina|vajilla|olla/,
    porque: 'Suena a una compra puntual de reposición: necesaria, pero no mensual.' },

  // ── EL AUTO ─────────────────────────────────────────────────────────────
  //
  // Va antes que la comida a propósito: sin esto "cambio de aceite" enganchaba
  // el `aceite` de la lista del súper y el foquito decía "es comida para la
  // casa" arriba de un arreglo del taller. Una sugerencia que explica mal es
  // peor que ninguna, porque enseña a no leer el motivo.
  { id: 'necesario', fuerza: 'objeto',
    re: /cambio de aceite|aceite (del|de) (motor|auto)|filtro de (aceite|aire|combustible|habitaculo)|pastilla[s]? de freno|bujia|correa|alineacion|balanceo|amortiguador|\bservice\b|taller mecanico|mecanico|gomeria|\bvtv\b|verificacion tecnica|optica[s]?\b|\bfoco[s]?\b|limpiaparabrisas|refrigerante|liquido de freno/,
    porque: 'Es mantenimiento del auto: hace falta para poder usarlo.' },
  { id: 'extraordinario', fuerza: 'blando',
    re: /cubierta[s]?\b|neumatico|bateria del auto|embrague|caja de cambios|chapa y pintura|arreglo del motor|distribucion/,
    porque: 'Es un arreglo grande del auto: necesario, pero no de todos los meses.' },

  // ── TRABAJO ─────────────────────────────────────────────────────────────
  { id: 'trabajo', fuerza: 'objeto',
    re: /monotributo|matricula profesional|factura(r|cion) a cliente|\bcliente\b|insumo|material(es)? (de|para) (trabajo|laburo|obra)|herramienta de trabajo|flete|reparto/,
    porque: 'Es un gasto hecho para trabajar o para generar ingresos.' },
  { id: 'trabajo', fuerza: 'contexto',
    re: /para (el )?(trabajo|laburo)|del (trabajo|laburo)|de la oficina|para trabajar|uso laboral/,
    porque: 'El concepto dice que fue para trabajar.' },

  // ── EXTRA / OCIO (duro) ─────────────────────────────────────────────────
  // Estos ganan aunque el concepto nombre el colegio o la casa: un videojuego
  // es un juego aunque se compre en el colegio.
  { id: 'ocio', fuerza: 'objeto',
    re: /figurita|album de figuritas|playstation|videojuego/,
    porque: 'Es un juego: principalmente recreativo.' },
  // v2.830.0: un juguete es recreativo, pero un juguete para el regalo de un
  // cumple es un gasto social: blando, el contexto lo da vuelta.
  { id: 'ocio', fuerza: 'blando',
    re: /juguete|\bjuego\b|jueguito|peluche|muneca/,
    porque: 'Es un juguete: principalmente recreativo.' },
  // v2.825.0: un REGALO no es Ocio por ser regalo. Un regalo de cumpleaños es
  // un gasto habitual de la vida del hogar, ajustable en cuánto: Variable. Si
  // fue un gusto propio, el contexto lo da vuelta.
  { id: 'variable', fuerza: 'blando',
    re: /regalo|obsequio|agasajo|souvenir/,
    porque: 'Es un regalo: un gasto habitual de la vida del hogar, con margen para ajustar cuánto.' },
  // v2.825.0: ropa — según para qué, necesaria (la exige el colegio) o ajustable.
  { id: 'variable', fuerza: 'blando',
    re: /remera|pantalon|\bropa\b|vestido|disfraz|vestuario|camisa|\bbuzo\b|calza|pollera|medias/,
    porque: 'Es ropa: un gasto habitual con margen para ajustar cuánto y cuándo.' },
  { id: 'ocio', fuerza: 'objeto',
    re: /\bcine\b|teatro|recital|concierto|boliche|\bbar\b|birra|cerveza|\bvino\b|fernet|trago|salida|juntada|previa|joda|cancha|entrada[s]? (para|de)|parque de diversiones|pelotero/,
    porque: 'Es una salida o un consumo recreativo.' },
  { id: 'ocio', fuerza: 'objeto',
    re: /mcdonald|burger king|mostaza|wendy|subway|kentucky|\bkfc\b|delivery|pedidosya|pedidos ya|rappi|\bresto\b|restaurante|parrilla|sushi|heladeria|starbucks|cafeteria/,
    porque: 'Es una salida a comer: comida de local, por gusto.' },
  { id: 'ocio', fuerza: 'objeto',
    re: /vacacion|veraneo|turismo|escapada|finde en/,
    porque: 'Son vacaciones: un gasto recreativo.' },
  { id: 'extraordinario', fuerza: 'blando',
    re: /pasaje|\bviaje\b|\bhotel\b|alojamiento|excursion|paquete turistico/,
    porque: 'Un viaje es un gasto puntual, no parte del mes. Si fue de vacaciones, marcalo como Extra / Ocio.' },
  { id: 'ocio', fuerza: 'objeto',
    re: /netflix|spotify|disney|\bhbo\b|\bmax\b|prime video|paramount|streaming|twitch|onlyfans|apuesta|casino|loteria|quiniela/,
    porque: 'Es entretenimiento.' },
  { id: 'ocio', fuerza: 'objeto',
    re: /antojo|porque pinto|me di el gusto|de gusto|capricho|chuncheri|chucheria|boludez/,
    porque: 'El concepto dice que fue un gusto.' },

  // ── EXTRA / OCIO (blando) ───────────────────────────────────────────────
  // Un antojo por defecto, PERO "golosinas para el colegio" no es un antojo.
  { id: 'ocio', fuerza: 'blando',
    re: /golosina|caramelo|chupetin|alfajor|chocolate|galletita dulce|gaseosa|coca cola|papas fritas|snack|criollito|factura[s]?\b|churro|torta|budin|\bhelado/,
    porque: 'Suele ser un gusto.' },

  // ⚠️ v2.576.0: COMIDA COMPRADA HECHA — Variable, no Ocio.
  //
  // El pedido, textual: "No pude llegar a casa → tuve que comprar un sánguche
  // para almorzar → 🟡 Variable". Un sánguche, una milanesa o una empanada
  // pueden ser una salida o pueden ser que no llegaste a cocinar, y el alimento
  // no distingue una cosa de la otra — el CONTEXTO sí. Por eso van como
  // `blando`: ceden ante lo que diga el concepto.
  //
  // Antes `pizza`, `empanada` y `hamburgues` vivían en la regla dura de Ocio, y
  // con eso "empanadas para la cena" salía Extra/Ocio sin apelación.
  //
  // ⚠️ Y VA DESPUÉS DE LA REGLA BLANDA DE OCIO, a propósito: entre dos pistas
  // blandas gana la primera de la lista, y "facturas para la merienda" tiene
  // que seguir siendo un gusto. Las facturas son un antojo a cualquier hora;
  // "merienda" solo dice cuándo.
  { id: 'variable', fuerza: 'blando',
    re: /sanguche|sandwich|pancho\b|hamburgues|pizza|empanada|milanesa|lomito|choripan|rotiseri|comida hecha|comida preparada|\btarta\b|desayuno|almuerzo/,
    porque: 'Es comida comprada hecha: puede haber sido una salida, o que no llegaras a cocinar.' },
  { id: 'variable', fuerza: 'contexto',
    re: /para (el )?almuerzo|para almorzar|para cenar|no llegue|no llegamos|entre horas|al paso|de paso|apurad|no me dio el tiempo/,
    porque: 'El concepto dice que fue para resolver una comida, no una salida por gusto.' },

  // ── NECESARIO ───────────────────────────────────────────────────────────
  { id: 'necesario', fuerza: 'objeto',
    re: /remedio|medicamento|farmaci|receta|obra social|prepaga|medico|dentista|odontolog|analisis clinico|vacuna|panal|leche|formula infantil/,
    porque: 'Es salud o cuidado: forma parte de lo necesario.' },
  { id: 'necesario', fuerza: 'objeto',
    re: /alquiler|expensa|\bluz\b|edenor|edesur|\bgas\b|metrogas|\bagua\b|aysa|internet|wifi|telefonia|abl|rentas|patente|seguro|impuesto|municipal/,
    porque: 'Es un servicio o una obligación de la casa.' },
  // v2.825.0: blando — "carne para la semana" es Necesario, "carne para asado
  // familiar" es Variable. El alimento no distingue; el para qué sí.
  { id: 'necesario', fuerza: 'blando',
    re: /carne|pollo|verdura|fruta|almacen|fideo|arroz|aceite|harina|huevo|yerba|pan\b|leche|queso|carniceria|verduleria|panaderia|\bfiambres?\b|mercaderia/,
    porque: 'Es comida para la casa.' },
  { id: 'necesario', fuerza: 'objeto',
    re: /pasta dental|dentifrico|cepillo de dientes|jabon|shampoo|papel higienico|desodorante|toallita|higiene|lavandina|detergente/,
    porque: 'Es higiene o limpieza: parte de lo básico de la casa.' },
  { id: 'necesario', fuerza: 'objeto',
    re: /util(es)? escolar|cuaderno|carpeta|lapiz|lapicera|mochila|libro de texto|fotocopia|libreria escolar|porcelana|material(es)? (escolar|para (el |la )?(colegio|escuela|clase))|cartulina|tempera|plasticola/,
    porque: 'Son útiles o materiales que pide el colegio.' },
  { id: 'necesario', fuerza: 'objeto',
    re: /nafta|combustible|gasoil|\bgnc\b|\bypf\b|shell|axion/,
    porque: 'Es combustible: se usa para moverse todos los días.' },

  // ── NECESARIO (contexto) ────────────────────────────────────────────────
  // No alcanzan solas para clasificar, pero dan vuelta lo blando: es lo que
  // convierte "golosinas" en "golosinas para el colegio".
  { id: 'necesario', fuerza: 'contexto',
    re: /para la semana|para la casa|de la semana|para el mes|del mes\b/,
    porque: 'El concepto dice que es para abastecer la casa: cubre una necesidad real.' },
  // ⚠️ v2.825.0: "colegio" NO es Necesario por sí solo, ni "festejo" es Ocio, ni
  // "cumpleaños" es Extraordinario. Una actividad concreta del colegio o de la
  // familia es parte de la vida del hogar, con margen para ajustar: Variable.
  // Lo obligatorio (lo pidió el colegio) lo decide el contexto de arriba.
  { id: 'variable', fuerza: 'contexto',
    re: /(para|al?|a la|de la|del) ?(el |la )?(colegio|escuela|jardin|secundaria|primaria)|escolar|para la maestra|festejo|cumple|cumpleanos|familiar|en familia|la familia|\basado\b|reunion|para compartir|juntada familiar/,
    porque: 'El concepto dice que fue para una actividad concreta de la familia o del colegio: parte de la vida del hogar, ajustable.' },
  { id: 'necesario', fuerza: 'objeto',
    re: /cuota (del |de la )?(colegio|escuela|jardin)|matricula|arancel|guarderia/,
    porque: 'Es la cuota del colegio.' },

  // ── VARIABLE ────────────────────────────────────────────────────────────
  // Ojo: "variable" NO es "no sé". Es un gasto habitual con margen para
  // ajustar cuánto. Por eso son pocas reglas y ninguna es un cajón de sastre.
  { id: 'variable', fuerza: 'objeto',
    re: /peluquer|barberia|manicur|cosmetic|perfume|maquillaje/,
    porque: 'Es un gasto habitual que se puede espaciar o ajustar.' },
  { id: 'variable', fuerza: 'blando',
    re: /\buber\b|cabify|\bdidi\b|remis|\btaxi\b|\bsube\b|colectivo|subte|estacionamiento|peaje/,
    porque: 'Es transporte: según para qué haya sido, puede ser necesario o evitable.' },
  { id: 'variable', fuerza: 'blando',
    re: /suscripcion|abono mensual|membresia|\bgimnasio\b|\bgym\b|club/,
    porque: 'Es un abono habitual que se puede dar de baja o cambiar.' },
]

const ORDEN_FUERZA = { objeto: 3, blando: 2, contexto: 1 }

/** Todas las reglas que enganchan en un texto, con su fuerza. */
function coincidencias(texto) {
  if (!texto) return []
  return REGLAS.filter(r => r.re.test(texto))
}

/** ¿El texto enumera cosas? ("figuritas + vaso + pasta dental") */
const pareceLista = (t) => /\+|\by\b|,|\//.test(t)

/**
 * Analiza un movimiento y PROPONE una finalidad, con su nivel de confianza y
 * el motivo. Nunca decide: devolver esto no cambia nada del comprobante.
 *
 * @param d.concepto  lo que se escribió. Es lo que más pesa, y por lejos.
 * @param d.comercio  dónde se compró. Solo se mira si el concepto no dijo nada.
 * @param d.categoria la categoría elegida. Ídem.
 * @param d.monto     el importe. NO decide: solo confirma un Extraordinario.
 *
 * @returns {{id: string|null, confianza: 'alta'|'media'|'baja',
 *            motivo: string, mixto: string[]|null}}
 */
export function sugerirFinalidad(d = {}) {
  // ─── ⚠️ v2.649.0: LO QUE LA APP YA SABE NO SE ADIVINA CON PALABRAS ───
  //
  // "Con respecto a los impuestos, ¿dónde los tendría que ubicar?"
  //
  // Esas dos retenciones de IIBB llegaban acá como dos textos cualquiera, a
  // que un `re` enganchara alguna palabra — y quedaban SIN CLASIFICAR, a mano,
  // repitiéndose todos los meses. Pero el movimiento trae `retencion_iibb`
  // puesto: la app sabe con CERTEZA lo que es, no tiene que deducirlo.
  //
  // Una marca del dato le gana a cualquier regla de palabras, así que va
  // primero y con confianza alta.
  //
  // ⚠️ Acá NO va el pago del resumen de una tarjeta, aunque también sea una
  // marca y también sea financiero: ese movimiento ni siquiera PIDE finalidad
  // —lo decide `pideFinalidadPorNaturaleza` un escalón más arriba— así que la
  // regla nunca se ejecutaría. Era código muerto escrito para un momento que
  // no existe, justo lo que la revisión de la v2.636.0 puso en el checklist.
  if (d.retencion_iibb) {
    return { id: 'financiero', confianza: 'alta', mixto: null,
             motivo: 'Es una retención de Ingresos Brutos: plata que se va por mover plata, no por comprar algo.' }
  }
  const concepto = plano(d.concepto)
  const resto = plano(`${d.comercio || ''} ${d.categoria || ''}`)
  const monto = Number(d.monto) || 0

  // Un concepto que no dice nada ("compras varias") no es lo mismo que un
  // concepto que no conocemos: se puede pedir que lo completen.
  if (concepto && SIN_INFORMACION.test(concepto)) {
    // ⚠️ v2.576.0: se marca `sinInformacion` para distinguirlo de "no conozco
    // estas palabras". Son dos "no sé" distintos: a este se le puede pedir al
    // usuario que complete el concepto, y sobre todo NO se puede tapar con el
    // promedio del comercio — "compras varias" en la fiambrería no es Ocio
    // porque el local venga marcado Ocio.
    return { ...sinIdea('El concepto no dice qué se compró. Revisalo antes de clasificar.'),
             sinInformacion: true }
  }

  const enConcepto = coincidencias(concepto)
  const hallazgos = enConcepto.length ? enConcepto : coincidencias(resto)
  const desdeElConcepto = enConcepto.length > 0

  if (!hallazgos.length) {
    return sinIdea(concepto
      ? 'No hay suficiente información para saber para qué fue.'
      : 'Sin concepto no se puede saber para qué fue. Escribí qué compraste.')
  }

  // Compras mixtas: el movimiento enumera cosas de finalidades distintas. No se
  // puede partir todavía, así que se avisa en vez de elegir por el usuario.
  const idsObjeto = [...new Set(hallazgos
    .filter(h => h.fuerza !== 'contexto').map(h => h.id))]
  const mixto = desdeElConcepto && idsObjeto.length > 1 && pareceLista(concepto)
    ? idsObjeto
    : null

  // El ganador: primero por fuerza, y a igual fuerza el primero de la lista
  // (que está ordenada por prioridad).
  const porFuerza = [...hallazgos].sort(
    (a, b) => ORDEN_FUERZA[b.fuerza] - ORDEN_FUERZA[a.fuerza]
      || REGLAS.indexOf(a) - REGLAS.indexOf(b))

  let ganador = porFuerza[0]
  let motivo = ganador.porque
  let confianza = desdeElConcepto ? 'alta' : 'media'

  // ⚠️ v2.576.0: si la pista salió del COMERCIO y no del concepto, se dice.
  // "Es comida para la casa" arriba de un movimiento sin concepto suena a que
  // el sistema leyó algo; en realidad leyó el nombre del local, que es la peor
  // evidencia que hay — un mismo comercio tiene usos distintos.
  if (!desdeElConcepto) {
    motivo += concepto
      ? ' (Lo deduje del comercio y la categoría, no de lo que escribiste.)'
      : ' (Lo deduje del nombre del comercio. Escribí qué compraste y te lo digo mejor.)'
  }

  // El contexto da vuelta lo blando. Es "golosinas para el colegio": lo que se
  // compró suena a antojo, pero el concepto dice que no lo fue.
  let pedirContexto = false
  if (ganador.fuerza === 'blando') {
    const ctx = porFuerza.find(h => h.fuerza === 'contexto' && h.id !== ganador.id)
    const mismo = porFuerza.find(h => h.fuerza === 'contexto' && h.id === ganador.id)
    if (ctx) {
      motivo = `${ctx.porque} El producto solo no decide: "${recorte(concepto)}" se lee con su para qué.`
      ganador = ctx
      // v2.830.0: "juguete, regalo de cumple": otro producto del concepto ya
      // dice lo mismo que el contexto (el regalo) → hay certeza.
      const apoyo = porFuerza.find(h => h.fuerza === 'blando' && h.id === ctx.id)
      confianza = apoyo && desdeElConcepto && !ctx.duda ? 'alta' : 'media'
    } else if (mismo && desdeElConcepto && mismo.duda) {
      // v2.830.0: el contexto apunta pero no alcanza ("remera para la actuación"):
      // se sugiere sin certeza y se pregunta lo que falta.
      motivo = `${ganador.porque} ${mismo.porque} 💡 ¿Era obligatorio? ${mismo.duda}`
      confianza = 'media'
      pedirContexto = true
    } else if (mismo && desdeElConcepto) {
      // v2.825.0: producto + contexto que dicen lo mismo ("carne para la
      // semana", "helado para mirar una película"): ahí sí hay certeza.
      motivo = `${ganador.porque} ${mismo.porque}`
      confianza = 'alta'
    } else {
      // ⚠️ v2.825.0: SIN CONTEXTO NO SE ADIVINA. "Helado" a secas puede ser
      // un gusto o el postre de la familia: se sugiere con confianza menor y
      // se pregunta para qué fue.
      confianza = desdeElConcepto ? 'media' : 'baja'
      pedirContexto = desdeElConcepto
      if (pedirContexto) motivo += ' 💡 ¿Para qué fue? Si lo agregás al concepto ("para la familia", "para mí", "lo pidió el colegio") te sugiero mejor.'
    }
  } else if (ganador.fuerza === 'contexto') {
    // Solo el para qué, sin qué se compró: orienta, no alcanza para aplicarlo solo.
    confianza = 'media'
  } else if (ganador.fuerza === 'objeto') {
    // Un objeto fuerte gana aunque haya contexto en contra, y conviene decirlo:
    // es la parte que el usuario más va a querer discutir.
    const ctx = porFuerza.find(h => h.fuerza === 'contexto' && h.id !== ganador.id)
    if (ctx) motivo = `${ganador.porque} El contexto dice otra cosa, pero pesa más qué se compró.`
  }

  // El importe confirma, no decide (regla 3).
  if (ganador.id === 'extraordinario' && monto > 0) {
    if (monto >= MONTO_COMPRA_GRANDE) {
      motivo += ` El importe (${Math.round(monto).toLocaleString('es-AR')}) acompaña: es una compra grande.`
      if (confianza === 'media') confianza = 'alta'
    } else if (ganador.fuerza === 'blando') {
      // "zapatillas $8.000" puede ser cualquier cosa; no se afirma.
      confianza = 'baja'
    }
  }

  if (confianza === 'baja') {
    return { id: null, confianza: 'baja', mixto,
             motivo: `Podría ser ${etiqueta(ganador.id)}, pero no hay con qué asegurarlo. ${motivo}` }
  }

  return { id: ganador.id, confianza, motivo, mixto, ...(pedirContexto ? { pedirContexto: true } : {}) }
}

const sinIdea = (motivo) => ({ id: null, confianza: 'baja', motivo, mixto: null })

const etiqueta = (id) => {
  const f = FINALIDADES.find(x => x.id === id)
  return f ? `${f.emoji} ${f.label}` : id
}

const recorte = (t) => t.length > 28 ? `${t.slice(0, 28)}…` : t

// ─────────────────────────────────────────────────────────────────────────────
// v2.546.0 · ⚠️ REESCRITO EN LA v2.576.0: EL CONTEXTO ACTUAL MANDA.
//
// Cómo estaba, y por qué estaba mal:
//
//     const memoria = recordarDelComercio(...)
//     if (memoria.finalidad && memoria.vecesFinalidad >= 2) {
//       return { id: memoria.finalidad, confianza: 'alta', ... }   // ← salía acá
//     }
//     const porPalabras = sugerirFinalidad(d)   // ← nunca se llegaba
//
// El historial CORTOCIRCUITABA el concepto. Con HERRERA FIAMBRERÍA marcada dos
// veces como Extra/Ocio, cargar "SANGUCHE PARA ALMUERZO" devolvía Ocio con
// confianza ALTA — y el analizador del concepto ni se ejecutaba. O sea: el
// sistema no leía lo que habías escrito.
//
// Y no es un detalle de confianza: un mismo comercio tiene varios usos. En la
// misma fiambrería se compra el sánguche del almuerzo (🟡 Variable), el fiambre
// de la semana (🟢 Necesario) y un chocolate (🔴 Ocio). Aprender "Herrera =
// Ocio" es aprender justo lo que NO se repite.
//
// ⚠️ EL ORDEN AHORA ES EL DE LA REGLA DE ORO:
//
//   1. se lee SIEMPRE el movimiento actual (concepto, comercio, categoría);
//   2. el historial del MISMO USO —conceptos parecidos en ese comercio— vale
//      como evidencia fuerte: es lo que vos decidiste para este caso;
//   3. el historial del comercio entero vale como evidencia débil;
//   4. el historial NUNCA pisa una lectura del concepto con confianza alta.
//      Como mucho la contradice a la vista, para que vos decidas.
//
// El historial ayuda y sube la confianza. No ordena.
export function sugerirFinalidadConHistorial({
  comprobantes: todos = [], excluirId = null, memoriaFinalidad = null, ...d
} = {}) {
  // PASO 1 — siempre se lee el movimiento actual. Sin excepciones.
  const porPalabras = sugerirFinalidad(d)

  // v2.827.0: lo confirmado antes de un 🔄 reinicio ya no vota en ningún lado.
  const comprobantes = comprobantesVigentes(todos, memoriaFinalidad)
  const memoria = recordarDelComercio(comprobantes, d.comercio, {
    excluirId, concepto: d.concepto,
  })
  const ctx = memoria.contexto
  // v2.827.0: la memoria del PATRÓN (comercio + categoría), la misma que se ve
  // y se administra en Categorías → 🧠 Memoria.
  const patron = memoriaDelPatron(comprobantes, memoriaFinalidad || {}, {
    comercio: d.comercio, categoria: d.categoria, excluirId,
  })
  // v2.830.0: y la del TEMA del concepto ("regalos de cumpleaños"), que cruza
  // comercios. El patrón, más específico, va primero.
  const tema = memoriaDelTema(comprobantes, memoriaFinalidad || {}, { concepto: d.concepto, excluirId })
  const dondeDe = (m) => !m ? ''
    : m.tema ? `los ${m.tema.plural.replace(/ similares$/, '')}`
    : `${recorte(m.nombre)}${d.categoria ? ' · esta categoría' : ''}`
  const fijada = [patron, tema].find(m => m?.origen === 'fijada') || null
  const donde = dondeDe(fijada || patron)
  const aprendida = [patron, tema].find(m => m?.origen === 'aprendida') || null
  const porHistorial = !aprendida ? ''
    : aprendida.tema ? textoDelHistorial(aprendida)
    : `🧠 Por tu historial: en ${dondeDe(aprendida)} marcaste ${labelFinalidad(aprendida.finalidad)} `
      + `${aprendida.vecesFinalidad} de ${aprendida.total} veces.`

  // ── El concepto habló con seguridad: manda. ──
  if (porPalabras.id && porPalabras.confianza === 'alta') {
    // ⚠️ v2.827.0: CONTEXTO ACTUAL > MEMORIA, también contra lo que fijaste.
    // La preferencia se dice al lado; no pisa lo que escribiste hoy.
    if (fijada) {
      return fijada.finalidad === porPalabras.id
        ? { ...porPalabras, fuente: 'preferencia', memoria: { clave: fijada.clave },
            motivo: `${porPalabras.motivo} 📌 Coincide con tu preferencia para ${donde}.` }
        : { ...porPalabras, discrepa: fijada.finalidad, memoria: { clave: fijada.clave },
            motivo: `${porPalabras.motivo} (📌 Tu preferencia para ${donde} es `
                  + `${labelFinalidad(fijada.finalidad)}, pero lo que escribiste acá dice otra cosa.)` }
    }
    // El historial del mismo uso que coincide es la mejor confirmación que hay.
    if (ctx?.finalidad === porPalabras.id) {
      return { ...porPalabras, aprendido: true, fuente: 'historial',
               motivo: `${porPalabras.motivo} Y coincide con lo que elegiste `
                     + `${ctx.vecesFinalidad === 1 ? 'la vez' : `las ${ctx.vecesFinalidad} veces`} `
                     + `que compraste algo parecido acá ("${recorte(ctx.ejemplo)}").` }
    }
    // v2.830.0: lo aprendido (patrón o tema) que coincide se muestra: el porqué
    // completo es "lo que escribiste + lo que venís confirmando".
    if (aprendida?.finalidad === porPalabras.id) {
      return { ...porPalabras, aprendido: true, fuente: 'historial', memoria: { clave: aprendida.clave },
               motivo: `${porPalabras.motivo} ${porHistorial}` }
    }
    if (aprendida && !ctx?.finalidad) {
      return { ...porPalabras, discrepa: aprendida.finalidad, memoria: { clave: aprendida.clave },
               motivo: `${porPalabras.motivo} (🧠 En ${dondeDe(aprendida)} venías marcando `
                     + `${labelFinalidad(aprendida.finalidad)}, pero lo que escribiste acá dice otra cosa.)` }
    }
    // ⚠️ Si el historial dice otra cosa, se DICE y no se cambia. Es información
    // para vos, no una orden para el motor: lo que escribiste hoy sobre este
    // movimiento sabe más que un promedio del local.
    const distinto = ctx?.finalidad && ctx.finalidad !== porPalabras.id
      ? ctx.finalidad
      : (memoria.finalidad && memoria.finalidad !== porPalabras.id && memoria.vecesFinalidad >= 2
          ? memoria.finalidad : null)
    if (distinto) {
      return { ...porPalabras,
               discrepa: distinto,
               motivo: `${porPalabras.motivo} (En este comercio venías marcando `
                     + `${labelFinalidad(distinto)}, pero lo que escribiste acá dice otra cosa.)` }
    }
    return porPalabras
  }

  // ── v2.827.0: 📌 LO QUE FIJASTE VOS. Le gana a toda estadística; solo la
  //    lectura clara del concepto (arriba) le gana a ella. Si el concepto
  //    sugiere otra cosa sin seguridad, se aplica igual pero sin certeza. ──
  if (fijada) {
    const contradice = porPalabras.id && porPalabras.id !== fijada.finalidad
    return { id: fijada.finalidad, confianza: contradice ? 'media' : 'alta', mixto: porPalabras.mixto || null,
             fuente: 'preferencia', memoria: { clave: fijada.clave },
             motivo: `📌 Según tu preferencia: para ${donde} elegiste ${labelFinalidad(fijada.finalidad)}.`
                   + (contradice ? ` Lo que escribiste sugiere ${labelFinalidad(porPalabras.id)}: revisalo.` : '') }
  }

  // ── El concepto dijo algo pero sin seguridad: el historial puede confirmarlo. ──
  if (porPalabras.id && ctx?.finalidad === porPalabras.id) {
    // ⚠️ v2.825.0: si el concepto no dijo para qué ("helado" a secas), el
    // historial ayuda pero no lo convierte en certeza: aprender "helado para
    // consumo personal = Ocio" no es aprender "todo helado = Ocio".
    return { ...porPalabras, confianza: porPalabras.pedirContexto ? 'media' : 'alta', aprendido: true, fuente: 'historial',
             motivo: `${porPalabras.motivo} Además, cuando compraste algo parecido acá `
                   + `("${recorte(ctx.ejemplo)}") lo marcaste igual.` }
  }
  // v2.827.0: el patrón (comercio + categoría) también confirma, con la misma
  // reserva: sin el para qué, no hay certeza.
  if (porPalabras.id && aprendida?.finalidad === porPalabras.id) {
    return { ...porPalabras, aprendido: true, fuente: 'historial', memoria: { clave: aprendida.clave },
             confianza: aprendida.confianza === 'alta' && !porPalabras.pedirContexto ? 'alta' : porPalabras.confianza,
             motivo: `${porPalabras.motivo} ${porHistorial}` }
  }

  // ── El concepto no supo: ahí sí decide el historial, y nunca con confianza
  //    alta. Que vos hayas elegido algo dos veces es una buena pista, no un
  //    hecho sobre ESTE movimiento. ──
  if (!porPalabras.id) {
    // ⚠️ Un concepto escrito pero vacío de información ("compras varias") NO se
    // resuelve con el historial del local: escribiste algo, y ese algo no dice
    // qué compraste. Taparlo con el promedio del comercio es exactamente lo que
    // hace que el mismo local clasifique todo igual.
    if (porPalabras.sinInformacion) return porPalabras
    if (ctx?.finalidad) {
      return { id: ctx.finalidad, confianza: 'media', aprendido: true, fuente: 'historial', mixto: null,
               motivo: `No pude leer qué se compró, pero cuando pusiste algo parecido acá `
                     + `("${recorte(ctx.ejemplo)}") elegiste ${labelFinalidad(ctx.finalidad)}.` }
    }
    if (aprendida) {
      return { id: aprendida.finalidad, confianza: 'media', aprendido: true, fuente: 'historial',
               memoria: { clave: aprendida.clave }, mixto: null,
               motivo: `${porHistorial} No dice nada de ESTE movimiento: confirmalo.` }
    }
    if (memoria.finalidad && memoria.vecesFinalidad >= 2) {
      return { id: memoria.finalidad, confianza: 'media', aprendido: true, fuente: 'historial', mixto: null,
               motivo: `No pude leer qué se compró. En este comercio marcaste `
                     + `${labelFinalidad(memoria.finalidad)} ${memoria.vecesFinalidad} veces, pero `
                     + `un mismo comercio puede tener usos distintos: revisalo.` }
    }
  }

  return porPalabras
}

/**
 * v2.737.0: LA FINALIDAD HABITUAL DE UNA CATEGORÍA, según lo que vos marcaste.
 *
 * Es la última pista, cuando ni el concepto ni el comercio dicen nada: "en
 * Supermercado marcaste Necesario 14 de 15 veces". Vale como SUGERENCIA
 * (confianza media) y nunca se aplica sola — la regla de siempre: un promedio
 * no es un hecho sobre ESTE movimiento.
 *
 * Pide evidencia: al menos 3 movimientos con finalidad y que una gane con el
 * 75%. Una categoría repartida no tiene "habitual".
 * @returns {{ id, veces, de, confianza: 'media', motivo } | null}
 */
export function finalidadHabitualDeCategoria(comprobantes = [], categoria = '') {
  if (!categoria || categoria === 'otro') return null
  const votos = {}
  let total = 0
  for (const c of comprobantes || []) {
    if (c?.categoria !== categoria || !c.finalidad || c.finalidad === 'otro') continue
    votos[c.finalidad] = (votos[c.finalidad] || 0) + 1
    total++
  }
  if (total < 3) return null
  const [id, veces] = Object.entries(votos).sort((a, b) => b[1] - a[1])[0]
  if (veces / total < 0.75) return null
  return { id, veces, de: total, confianza: 'media',
           motivo: `En esta categoría marcaste ${labelFinalidad(id)} ${veces} de ${total} veces.` }
}
