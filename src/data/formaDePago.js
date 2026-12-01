// src/data/formaDePago.js
//
// v2.574.0: LAS DOS PREGUNTAS DE UN MOVIMIENTO, EN UN SOLO LUGAR.
//
// "Empecemos a homogeneizar los formatos."
//
// La carga manual pregunta en dos pasos —primero si la plata SALE o ENTRA,
// después POR DÓNDE— y el editor preguntaba las dos cosas mezcladas en una fila
// de seis botones: Débito · Crédito · QR · Efectivo · Envié · Recibí.
//
// ⚠️ Esa fila no es solo más fea: mezcla dos preguntas distintas. Los primeros
// cuatro son INSTRUMENTOS y los últimos dos son DIRECCIONES, y quedan uno al
// lado del otro como si fueran lo mismo. Por eso "Envié" y "Débito" parecían
// alternativas cuando en realidad un débito también sale.
//
// Acá viven las listas y la traducción entre tipo y dirección. Las usan la carga
// manual y el editor: una sola lista, no dos parecidas que se separan con el
// tiempo.
import { TIPOS_QUE_RESTAN } from '../utils/tiposComprobante'

// ─────────────────────────────────────────────────────────────────────────────
// ⚠️ v2.641.0: EL CATÁLOGO DE MEDIOS, UNO SOLO.
//
// La revisión de la v2.636.0 salió a buscar solapes entre los 23 utils de
// tarjetas y no encontró ninguno —`planPago` y `planTarjetas` no tienen nada
// que ver, son la deuda de un servicio y el plan de acción de las tarjetas—.
// Lo que encontró fue esto, que es peor porque SE VE:
//
// "¿Con qué se pagó?" estaba escrito CUATRO veces, en cuatro archivos, con
// cuatro formas distintas:
//
//   · `data/formaDePago.js`        → clave `value`, ícono `icon`
//   · `utils/planPago.js`          → clave `id`,    ícono `icon`
//   · `UI/SelectorCuentaPago.jsx`  → clave `id`,    ícono `icono`
//   · `FormManual.MEDIOS_SERVICIO` → clave `value`, el emoji pegado al label
//
// Y no coincidían: la transferencia era 💸 en tres pantallas y 🏦 en la cuarta,
// la tarjeta 🏷️ en una y ▭ en otra. El mismo medio de pago, otro dibujo según
// dónde estuvieras parado — que es exactamente lo que pasa cuando el mismo dato
// se escribe en cuatro lugares.
//
// Acá está una vez. Cada pantalla pide el SUBCONJUNTO que ofrece, que sí cambia
// con razón: `SelectorCuentaPago` pregunta "¿de qué CUENTA salió?" y por eso no
// ofrece efectivo ni crédito —esos los decide el tipo de cuenta (v2.633.0)—,
// mientras que el plan de pago de una deuda los ofrece todos.
export const MEDIOS = [
  { id: 'efectivo',      tipo: 'pago_efectivo',         label: 'Efectivo',      icono: '💵' },
  { id: 'transferencia', tipo: 'transferencia_enviada', label: 'Transferencia', icono: '💸' },
  { id: 'qr',            tipo: 'pago_qr',               label: 'Pago QR',       icono: '📲' },
  { id: 'debito',        tipo: 'pago_debito',           label: 'Débito',        icono: '💳' },
  { id: 'credito',       tipo: 'pago_tarjeta',          label: 'Crédito',       icono: '🏷️' },
]

export const medioDe      = (id)   => MEDIOS.find(m => m.id === id) || null
export const medioDeTipo  = (tipo) => MEDIOS.find(m => m.tipo === tipo) || null

/** El subconjunto que ofrece una pantalla, en el orden que lo pide. */
export const mediosPara = (...ids) => ids.map(medioDe).filter(Boolean)

// ─────────────────────────────────────────────────────────────────────────────
// v2.868.0: ¿CON QUÉ PUDISTE PAGAR, SALIENDO DE ESTA CUENTA?
//
// La foto a veces lee "efectivo" y la cuenta elegida es Brubank: un billete no
// sale de un banco. El medio de un egreso depende del TIPO DE CUENTA (la regla
// de la v2.527.0): una tarjeta paga con crédito o con QR-con-la-tarjeta
// (`pago_tarjeta` + `via_qr`), una caja paga en efectivo y un banco o billetera
// por transferencia, QR o débito. Cada opción trae los campos que escribe.
const QR_CREDITO = { id: 'qr_credito', tipo: 'pago_tarjeta', label: 'QR con la tarjeta', icono: '📲' }
const conCampos = (m) => ({ ...m, campos: { tipo: m.tipo, via_qr: m.id === 'qr_credito', medio_pago: null } })

export function mediosDeLaCuenta(cuenta) {
  if (!cuenta) return mediosPara('efectivo', 'transferencia', 'qr', 'debito', 'credito').map(conCampos)
  if (cuenta.tipo === 'tarjeta_credito') return [...mediosPara('credito'), QR_CREDITO].map(conCampos)
  if (cuenta.tipo === 'efectivo') return mediosPara('efectivo').map(conCampos)
  return mediosPara('transferencia', 'qr', 'debito').map(conCampos)
}

/** El id del medio de un movimiento (`qr_credito` si es crédito por QR). */
export const medioActualDe = (m = {}) =>
  m.tipo === 'pago_tarjeta' && m.via_qr ? 'qr_credito' : (medioDeTipo(m.tipo)?.id || null)

// `<SelectorMedio>` dibuja por `value`; el catálogo manda por `tipo`.
const conValue = (m) => ({ ...m, value: m.tipo })
// ─────────────────────────────────────────────────────────────────────────────

export const DIRECCIONES = [
  { id: 'egreso',  label: 'Salió plata', icon: '💸', desc: 'un gasto, un pago, una transferencia' },
  { id: 'ingreso', label: 'Entró plata', icon: '💰', desc: 'un cobro, un sueldo, un préstamo' },
]

// Tailwind necesita las clases completas escritas, no armadas al vuelo
export const TONOS = {
  emerald: { fondo: 'bg-emerald-50/60', texto: 'text-emerald-700',
             activo: 'bg-emerald-600 text-white border-emerald-600 shadow-md', hover: 'hover:border-emerald-300' },
  brand:   { fondo: 'bg-brand-50/60',   texto: 'text-brand-700',
             activo: 'bg-brand-600 text-white border-brand-600 shadow-md',     hover: 'hover:border-brand-300' },
  rose:    { fondo: 'bg-rose-50/70',    texto: 'text-rose-700',
             activo: 'bg-rose-600 text-white border-rose-600 shadow-md',       hover: 'hover:border-rose-300' },
}

/**
 * ⚠️ LA DIRECCIÓN DE UN TIPO — no se adivina, se lee de `TIPOS_QUE_RESTAN`.
 *
 * Esa lista ya existe y es la que decide si un movimiento resta del saldo de
 * origen. Derivar la dirección de ahí es lo que impide que la pantalla diga
 * "entró plata" mientras el cálculo la resta.
 *
 * `otro` no tiene dirección propia: un tipo personalizado puede ir para
 * cualquier lado y lo resuelve su propia configuración. Devuelve null, y quien
 * llame decide qué hacer — en el editor, dejar los dos botones apagados.
 */
export function direccionDelTipo(tipo) {
  if (!tipo || tipo === 'otro') return null
  if (TIPOS_QUE_RESTAN.includes(tipo)) return 'egreso'
  if (tipo === 'transferencia_recibida') return 'ingreso'
  return null
}

/**
 * LOS MEDIOS DE CADA DIRECCIÓN, para el editor.
 *
 * ⚠️ Es la misma pregunta que hace la carga manual en su paso 2, pero acá no se
 * reusan sus GRUPOS_PAGO: esos abren sub-pasos y modales (interna, préstamo,
 * servicio) que en el EDITOR no aplican —un movimiento ya existe, no se está
 * creando—. Lo que sí se comparte es la forma de preguntar y los rótulos.
 */
export const MEDIOS_POR_DIRECCION = {
  // v2.641.0: sale del catálogo, no de una copia.
  egreso: MEDIOS.map(conValue),
  // ⚠️ El ingreso NO es el mismo catálogo dado vuelta: una transferencia que
  // ENTRA es otro tipo (`transferencia_recibida`), y de los cinco medios solo
  // dos tienen sentido para plata que entra. Nadie te "cobra por QR" a vos.
  ingreso: [
    { ...medioDe('efectivo'), value: 'pago_efectivo' },
    { ...medioDe('transferencia'), value: 'transferencia_recibida', icono: '📥' },
  ],
}

/**
 * El tipo por defecto al cambiar de dirección.
 *
 * ⚠️ Cambiar la dirección de un movimiento cargado es una edición fuerte —da
 * vuelta el signo— así que se elige el tipo más común de ese lado y el usuario
 * ajusta el medio abajo, a la vista. No se intenta "traducir" el tipo viejo:
 * un pago con tarjeta no tiene equivalente del lado de los ingresos, y
 * inventarle uno sería peor que pedirlo.
 */
export const TIPO_POR_DEFECTO = {
  egreso:  'transferencia_enviada',
  ingreso: 'transferencia_recibida',
}
