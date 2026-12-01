// src/utils/tiposComprobante.js
// Definiciones centralizadas de los tipos de comprobante.

export const TIPOS = [
  { value: 'transferencia_enviada',  label: 'Transferencia enviada'   },
  { value: 'transferencia_recibida', label: 'Transferencia recibida'  },
  { value: 'pago_qr',                label: 'Pago por QR'             },
  { value: 'pago_debito',            label: 'Pago con débito'         },
  { value: 'pago_tarjeta',           label: 'Pago con tarjeta de crédito' },
  { value: 'pago_efectivo',          label: 'Pago en efectivo'        },
  { value: 'otro',                   label: 'Otro'                    },
]

export const TIPO_LABELS = Object.fromEntries(TIPOS.map(t => [t.value, t.label]))

export const TIPO_COLORS = {
  transferencia_enviada:  'bg-rose-50 text-rose-700',
  transferencia_recibida: 'bg-emerald-50 text-emerald-700',
  pago_qr:                'bg-blue-50 text-blue-700',
  pago_debito:            'bg-cyan-50 text-cyan-700',
  pago_tarjeta:           'bg-purple-50 text-purple-700',
  pago_efectivo:          'bg-emerald-50 text-emerald-700',
  otro:                   'bg-gray-100 text-gray-600',
}

export const TIPO_ICON = {
  transferencia_enviada:  '↑',
  transferencia_recibida: '↓',
  pago_qr:                '◳',
  pago_debito:            '💳',
  pago_tarjeta:           '▭',
  pago_efectivo:          '💵',
  otro:                   '•',
}

// Tipos que restan del saldo de origen (pagos + envíos)
export const TIPOS_QUE_RESTAN = [
  'transferencia_enviada',
  'pago_qr',
  'pago_debito',
  'pago_tarjeta',
  'pago_efectivo',
]

// Tipos donde tiene sentido pedir CBU/banco/CUIT
const TIPOS_CON_DATOS_BANCARIOS = [
  'transferencia_enviada',
  'transferencia_recibida',
  'pago_qr',
  'pago_debito',
  'pago_tarjeta',
]

export function tieneDatosBancarios(tipo) {
  return TIPOS_CON_DATOS_BANCARIOS.includes(tipo)
}

export function esEfectivo(tipo) {
  return tipo === 'pago_efectivo'
}

export function esTarjeta(tipo) {
  return tipo === 'pago_tarjeta'
}
export function esPago(tipo) {
  return ['pago_qr','pago_debito','pago_tarjeta','pago_efectivo'].includes(tipo)
}

/**
 * v2.167.0: un pago tiene DOS ejes que el `tipo` colapsa en uno solo:
 *   - CANAL: por dónde se hizo (QR, tarjeta física, transferencia, efectivo)
 *   - INSTRUMENTO: con qué se cobró (débito / saldo, o crédito)
 * Un QR cobrado con la tarjeta de crédito se guarda como `pago_tarjeta` con
 * `via_qr: true`: cae en el resumen de la tarjeta y admite cuotas (que es lo
 * que importa para la plata), pero no perdemos que se pagó escaneando un QR.
 */
export const CANALES_PAGO = [
  { id: 'qr',            label: 'QR',            icon: '📲', conInstrumento: true  },
  { id: 'tarjeta',       label: 'Tarjeta',       icon: '💳', conInstrumento: true  },
  { id: 'transferencia', label: 'Transferencia', icon: '💸', conInstrumento: false },
  { id: 'efectivo',      label: 'Efectivo',      icon: '💵', conInstrumento: false },
]

export const INSTRUMENTOS_PAGO = [
  { id: 'debito',  label: 'Débito',  icon: '💳', ayuda: 'Sale ya de la cuenta' },
  { id: 'credito', label: 'Crédito', icon: '🏷️', ayuda: 'Cae en el resumen de la tarjeta' },
]

/** Canal de un comprobante ya guardado (o del form). */
export function canalDeComprobante(comp) {
  switch (comp?.tipo) {
    case 'pago_qr':               return 'qr'
    case 'pago_debito':           return 'tarjeta'
    case 'pago_tarjeta':          return comp?.via_qr ? 'qr' : 'tarjeta'
    case 'transferencia_enviada': return 'transferencia'
    case 'pago_efectivo':         return 'efectivo'
    default:                      return null
  }
}

/** Instrumento de un comprobante: crédito (va al resumen) o débito (sale ya). */
export function instrumentoDeComprobante(comp) {
  if (comp?.tipo === 'pago_tarjeta') return 'credito'
  if (comp?.tipo === 'pago_debito' || comp?.tipo === 'pago_qr') return 'debito'
  return null
}

/**
 * v2.591.0: CON QUÉ SE PAGÓ, para mostrar.
 *
 * "¿Se podrá agregar el medio de pago por el cual se efectuó el gasto? Sería
 * débito y crédito la división."
 *
 * Vivía adentro de `resumenDia.js` (privado, para agrupar el cierre del día) y
 * ahora lo necesita también la clasificación masiva. Es el mismo dato, así que
 * es la misma función: dos switch sobre `tipo` terminan diciendo cosas
 * distintas el día que aparece un tipo nuevo.
 *
 * ⚠️ La división que pidió el usuario es débito/crédito, y es la que manda
 * (`instrumento`). Pero efectivo y transferencia NO son ninguna de las dos:
 * rotular "Débito" un pago en efectivo sería inventar un dato. Esos dicen lo
 * que son, y `instrumento` queda en null.
 *
 * ⚠️ Un QR cobrado con la tarjeta se guarda como `pago_tarjeta` con `via_qr`
 * (v2.167.0). Decir "Tarjeta de crédito" a secas escondía justamente el caso
 * que más se usa — el QR del banco cobrado con la Visa.
 */
export function medioDePago(comp) {
  if (esTarjeta(comp?.tipo)) {
    return comp?.via_qr
      ? { id: 'qr_credito', label: 'QR con crédito', icono: '📲', instrumento: 'credito' }
      : { id: 'tarjeta', label: 'Tarjeta de crédito', icono: '▭', instrumento: 'credito' }
  }
  switch (comp?.tipo) {
    case 'pago_efectivo':          return { id: 'efectivo', label: 'Efectivo', icono: '💵', instrumento: null }
    case 'pago_debito':            return { id: 'debito', label: 'Débito', icono: '💳', instrumento: 'debito' }
    case 'pago_qr':                return { id: 'qr', label: 'QR', icono: '📲', instrumento: 'debito' }
    case 'transferencia_enviada':  return { id: 'transferencia', label: 'Transferencia', icono: '💸', instrumento: null }
    default:                       return { id: 'otro', label: 'Otro', icono: '•', instrumento: null }
  }
}

/**
 * v2.592.0: LOS GRUPOS CON LOS QUE SE SEPARA UNA PANTALLA POR MEDIO DE PAGO.
 *
 * `medioDePago` tiene siete respuestas (tarjeta, QR con crédito, débito, QR,
 * efectivo, transferencia, otro) y sirven para LEER un movimiento. Para
 * separar una pantalla son demasiadas: el QR aparecería dos veces, una de cada
 * lado, y crédito quedaría partido en dos chips que son lo mismo.
 *
 * Acá se agrupa por lo que de verdad cambia la plata: crédito (cae en el
 * resumen) contra débito (sale ya), y aparte los dos que no son ninguno de los
 * dos. Es la división que pidió el usuario, con el QR donde corresponde.
 */
export const GRUPOS_PAGO = [
  { id: 'credito',       label: 'Crédito',       icono: '▭',
    ayuda: 'Tarjeta de crédito, incluido el QR cobrado con la tarjeta. Cae en el resumen.' },
  { id: 'debito',        label: 'Débito',        icono: '💳',
    ayuda: 'Débito y QR de la cuenta: sale ya del saldo.' },
  { id: 'efectivo',      label: 'Efectivo',      icono: '💵', ayuda: 'Pagado en efectivo.' },
  { id: 'transferencia', label: 'Transferencia', icono: '💸', ayuda: 'Transferencias enviadas.' },
  { id: 'otro',          label: 'Otro',          icono: '•',  ayuda: 'Sin forma de pago reconocible.' },
]

export const grupoPagoInfo = (id) => GRUPOS_PAGO.find(g => g.id === id) || null

/** En qué grupo cae un movimiento: crédito / débito / efectivo / transferencia. */
export function grupoDePago(comp) {
  const m = medioDePago(comp)
  return m.instrumento || m.id
}

/** Canal + instrumento → { tipo, via_qr } para guardar. */
export function tipoDesdeCanal(canal, instrumento = 'debito') {
  switch (canal) {
    case 'qr':
      return instrumento === 'credito'
        ? { tipo: 'pago_tarjeta', via_qr: true }
        : { tipo: 'pago_qr',      via_qr: false }
    case 'tarjeta':
      return instrumento === 'credito'
        ? { tipo: 'pago_tarjeta', via_qr: false }
        : { tipo: 'pago_debito',  via_qr: false }
    case 'transferencia': return { tipo: 'transferencia_enviada', via_qr: false }
    case 'efectivo':      return { tipo: 'pago_efectivo',         via_qr: false }
    default:              return { tipo: 'otro',                  via_qr: false }
  }
}

export function calcularCuota(monto, cuotas) {
  const c = Number(cuotas)
  const m = Number(monto)
  if (!c || c <= 1 || !m) return null
  return {
    cuotas: c,
    montoTotal: m,
    montoPorCuota: m / c,
  }
}

/**
 * Devuelve qué tipos de cuenta son "compatibles" con un tipo de comprobante.
 * Se usa para filtrar el selector de cuenta.
 *
 *  - Efectivo → cuentas tipo "efectivo"
 *  - Débito / QR / Transferencia → banco o billetera
 *  - Tarjeta de crédito → cuentas tipo "tarjeta_credito"
 *  - Otro → todas
 */
export function tiposCuentaCompatibles(tipoComprobante) {
  switch (tipoComprobante) {
    case 'pago_efectivo':
      return ['efectivo']
    case 'pago_tarjeta':
      return ['tarjeta_credito']
    case 'pago_debito':
    case 'pago_qr':
    case 'transferencia_enviada':
    case 'transferencia_recibida':
      return ['banco', 'billetera']
    default:
      return null // null = todas
  }
}

/**
 * Label del selector de cuenta según el tipo de comprobante.
 * v2.167.0: `opts.viaQr` aclara que la tarjeta se usó escaneando un QR.
 */
export function labelCuentaOrigen(tipoComprobante, opts = {}) {
  switch (tipoComprobante) {
    case 'pago_efectivo':          return '¿De qué cuenta sacaste el efectivo?'
    case 'pago_debito':            return 'Pagué con débito de'
    case 'pago_tarjeta':           return opts.viaQr
                                     ? '¿Con qué tarjeta de crédito se cobró el QR?'
                                     : 'Pagué con tarjeta de crédito'
    case 'pago_qr':                return 'Pagué desde'
    case 'transferencia_enviada':  return 'Envié desde'
    case 'transferencia_recibida': return 'Recibí en'
    default:                       return 'Cuenta origen'
  }
}

/**
 * v2.529.0: LO QUE ARRASTRA CAMBIARLE LA CUENTA A UN MOVIMIENTO.
 *
 * El caso: una compra cargada en la tarjeta equivocada. Se le cambia la cuenta
 * desde el detalle… y el movimiento queda diciendo "NACION VISA" arriba y
 * "NARANJA COMUN" abajo, porque `cuenta_origen_id` cambió pero `banco_origen` y
 * `emisor` —que se llenaron solos con los datos de la tarjeta vieja— se
 * quedaron como estaban. El movimiento pasa a ser de una tarjeta y sigue
 * firmado por la otra.
 *
 * La cuenta y sus datos derivados son UNA cosa: si se cambia la cuenta, se
 * cambian juntos.
 *
 * ⚠️ Lo único que NO se pisa es un nombre escrito a mano. Si el `emisor` no
 * coincide con la cuenta vieja, es texto del usuario y se respeta: no podemos
 * saber por qué lo puso, y borrarlo sería peor que dejarlo.
 *
 * @param lado 'origen' (quien paga) | 'destino' (quien cobra)
 * @returns los campos a guardar, listos para `actualizarComprobante`
 */
export function camposAlCambiarCuenta(comp, cuentaNueva, cuentaVieja, lado = 'origen',
                                      { duenoViejo = '', duenoNuevo = '' } = {}) {
  const esOrigen = lado !== 'destino'
  const campoNombre = esOrigen ? 'emisor' : 'receptor'
  const campoAlias  = esOrigen ? 'alias_emisor' : 'alias_receptor'
  const campoBanco  = esOrigen ? 'banco_origen' : 'banco_destino'
  const campoId     = esOrigen ? 'cuenta_origen_id' : 'cuenta_destino_id'

  const cambios = {
    [campoId]: cuentaNueva?.id || null,
    // El banco sale SIEMPRE de la cuenta: no es un dato que se escriba aparte.
    [campoBanco]: cuentaNueva?.banco || '',
  }

  // ¿El nombre que hay era el que puso la app al elegir la cuenta vieja?
  const actual = String(comp?.[campoNombre] || '').trim()
  const dv = String(duenoViejo || '').trim()
  // ⚠️ v2.661.0: TAMBIÉN CUENTA EL NOMBRE DEL DUEÑO.
  //
  // "Transferí desde el efectivo a ASTROPAY, pero iba al de Romina. Lo
  // modifico, el saldo se modifica, pero lo que graba no: sigue diciendo que
  // fue transferido a Alvaro."
  //
  // En una transferencia interna `ModalTransferir` NO escribe el nombre de la
  // cuenta: escribe el del TITULAR (`propietarioDestino.nombre`). Así que al
  // cambiar la cuenta, esta comparación —que solo miraba nombre, banco y
  // alias— daba false y el receptor se quedaba con la persona de antes. El
  // movimiento cambiaba de cuenta y de saldo pero seguía firmado por el dueño
  // equivocado, que es justo el defecto que la v2.529.0 vino a arreglar para
  // el otro caso.
  const eraDeLaVieja = !actual
    || actual === String(cuentaVieja?.nombre || '').trim()
    || actual === String(cuentaVieja?.banco || '').trim()
    || actual === String(cuentaVieja?.alias || '').trim()
    || (!!dv && actual === dv)
  if (eraDeLaVieja && cuentaNueva) {
    // ⚠️ Se reemplaza LO MISMO POR LO MISMO: si lo que había era el nombre de
    // la persona, va el de la persona nueva; si era el de la cuenta, el de la
    // cuenta nueva. Poner siempre el de la cuenta convertiría una transferencia
    // entre personas en una que parece entre cuentas sueltas.
    const eraElDueno = !!dv && actual === dv
    const nuevoDueno = String(duenoNuevo || '').trim()
    cambios[campoNombre] = (eraElDueno && nuevoDueno) ? nuevoDueno : (cuentaNueva.nombre || '')
    cambios[campoAlias]  = cuentaNueva.alias || ''
  }
  return cambios
}

/**
 * ⚠️ v2.661.0: EL CONCEPTO QUE ESCRIBIÓ LA APP TAMBIÉN SE QUEDA VIEJO.
 *
 * `ModalTransferir` genera "Transferencia a {titular}" o "Movimiento entre
 * cuentas propias". Al cambiar la cuenta de destino, ese texto seguía nombrando
 * al dueño de antes — y es el renglón que se lee en la lista, así que el
 * movimiento se veía bien en el saldo y mal en la pantalla.
 *
 * ⚠️ SOLO SE TOCA EL TEXTO QUE ESCRIBIÓ LA APP. Si escribiste cualquier otra
 * cosa, es tuya y no se pisa: el concepto es donde uno anota lo que no entra en
 * ningún campo.
 *
 * @returns el concepto nuevo, o null si no hay nada que cambiar
 */
export function conceptoAlCambiarCuenta(comp, { duenoViejo = '', duenoNuevo = '' } = {}) {
  const actual = String(comp?.concepto || '').trim()
  if (!actual) return null
  const dv = String(duenoViejo || '').trim()
  const dn = String(duenoNuevo || '').trim()
  if (dv === dn) return null

  const ENTRE_PROPIAS = 'Movimiento entre cuentas propias'
  if (dv && actual === `Transferencia a ${dv}`) {
    return dn ? `Transferencia a ${dn}` : ENTRE_PROPIAS
  }
  // Y al revés: era entre cuentas de la misma persona y ahora va a la de otra.
  if (actual === ENTRE_PROPIAS && dn) return `Transferencia a ${dn}`
  return null
}

/**
 * v2.572.0: ¿DE QUÉ LADO ESTÁ LA CONTRAPARTE DE UNA TRANSFERENCIA?
 *
 * En una ENVIADA la plata sale de una cuenta mía y la contraparte es el
 * DESTINO. En una RECIBIDA es al revés: entra a una cuenta mía y la contraparte
 * es el ORIGEN. Es la única asimetría del asunto y se escribe una sola vez.
 */
export const ladoDeLaContraparte = (tipo) =>
  tipo === 'transferencia_recibida' ? 'origen' : 'destino'

/**
 * ⚠️ v2.572.0: SACAR UNA TRANSFERENCIA DE "ENTRE MIS CUENTAS".
 *
 * `interna` NO es un campo que se escriba a mano: lo DEDUCE `esInterno()` de si
 * las dos puntas son cuentas del hogar. Así que convertir un movimiento interno
 * en un egreso (o un ingreso) real es una sola cosa: soltar la cuenta de la
 * contraparte. No hay ninguna bandera que tocar, y que no la haya es lo que
 * impide que el flag y las cuentas digan cosas distintas.
 *
 * Lo que sí hay que limpiar es el NOMBRE que la app había puesto sola desde esa
 * cuenta: un movimiento que salió para Mamá no puede quedar con "Brubank
 * (ALVARO)" de receptor. Un nombre escrito a mano se respeta — misma convención
 * que `camposAlCambiarCuenta`.
 *
 * @param cuentaQueSeSaca  la cuenta que estaba de contraparte (para saber si el
 *                         nombre venía de ella)
 */
export function camposAlSalirDelHogar(comp, cuentaQueSeSaca) {
  const lado = ladoDeLaContraparte(comp?.tipo)
  const esOrigen = lado === 'origen'
  const campoNombre = esOrigen ? 'emisor' : 'receptor'
  const campoAlias  = esOrigen ? 'alias_emisor' : 'alias_receptor'
  const campoBanco  = esOrigen ? 'banco_origen' : 'banco_destino'
  const campoId     = esOrigen ? 'cuenta_origen_id' : 'cuenta_destino_id'

  const cambios = { [campoId]: null, [campoBanco]: '' }

  const actual = String(comp?.[campoNombre] || '').trim()
  const eraDeLaCuenta = !!actual && (
    actual === String(cuentaQueSeSaca?.nombre || '').trim()
    || actual === String(cuentaQueSeSaca?.banco  || '').trim()
    || actual === String(cuentaQueSeSaca?.alias  || '').trim()
  )
  if (eraDeLaCuenta) { cambios[campoNombre] = ''; cambios[campoAlias] = '' }
  return cambios
}

/**
 * ⚠️ v2.575.0: DAR VUELTA LA DIRECCIÓN MUEVE LA CUENTA DE LADO.
 *
 * EL BUG QUE ARREGLA, con números: una transferencia enviada de $310.000 desde
 * Brubank se pasó a "entró plata". El tipo quedó `transferencia_recibida`, pero
 * Brubank siguió en el ORIGEN — y para una recibida `impactoEnCuenta` solo mira
 * el DESTINO:
 *
 *     if (tipo === 'transferencia_recibida') return esDestino ? +monto : 0
 *
 * O sea: el movimiento existe, se ve en Movimientos, dice +$310.000… y para la
 * cuenta vale CERO. No aparece en su lista y no mueve el saldo. Un movimiento
 * invisible en la cuenta que lo generó es peor que uno que falta: el saldo
 * cierra mal y no hay nada que mirar para entender por qué.
 *
 * En un EGRESO la cuenta del hogar es el ORIGEN; en un INGRESO es el DESTINO.
 * Cambiar la dirección sin mover la cuenta deja el movimiento colgado del lado
 * que no se lee. Por eso esto no es una comodidad: es parte de cambiar la
 * dirección, y va junto con ella.
 *
 * Se mueve TODO lo derivado —la cuenta, el banco, el nombre y el alias—, que es
 * la misma regla de `camposAlCambiarCuenta`: la cuenta y sus datos son una cosa.
 */
export function camposAlDarVueltaLaDireccion(comp) {
  const c = comp || {}
  return {
    cuenta_origen_id:  c.cuenta_destino_id || null,
    cuenta_destino_id: c.cuenta_origen_id  || null,
    banco_origen:      c.banco_destino  || '',
    banco_destino:     c.banco_origen   || '',
    emisor:            c.receptor       || '',
    receptor:          c.emisor         || '',
    alias_emisor:      c.alias_receptor || '',
    alias_receptor:    c.alias_emisor   || '',
  }
}

/**
 * Impacto (con signo) de un comprobante sobre una cuenta específica.
 * ÚNICA fuente de verdad para calcular saldos y mostrar movimientos.
 *
 *  +monto → entra plata a la cuenta
 *  -monto → sale plata de la cuenta
 *   0     → no afecta esta cuenta
 */
export function impactoEnCuenta(comprobante, cuentaId) {
  if (!comprobante || !cuentaId) return 0
  const monto = Number(comprobante.monto) || 0
  if (!monto) return 0

  const esOrigen  = comprobante.cuenta_origen_id  === cuentaId
  const esDestino = comprobante.cuenta_destino_id === cuentaId
  if (!esOrigen && !esDestino) return 0

  // Conversión de moneda: si la transferencia cambió de moneda (ej: ARS → USD),
  // el destino recibe monto_destino (en SU moneda), no el monto de origen.
  const montoDestino = Number(comprobante.monto_destino) || monto

  const tipo = comprobante.tipo

  if (tipo === 'transferencia_recibida') {
    return esDestino ? +montoDestino : 0
  }
  if (tipo === 'transferencia_enviada') {
    if (esOrigen)  return -monto
    if (esDestino) return +montoDestino // interna: entra a la otra cuenta
    return 0
  }
  if (TIPOS_QUE_RESTAN.includes(tipo)) {
    // pagos: qr, débito, tarjeta, efectivo
    return esOrigen ? -monto : 0
  }
  if (tipo === 'otro') {
    // ajustes de saldo y otros: destino suma, origen resta
    if (esDestino) return +montoDestino
    if (esOrigen)  return -monto
  }
  return 0
}


/**
 * v2.168.0: VARIANTES DE TIPO — cómo se NOMBRA un movimiento.
 *
 * El campo `tipo` es contable, no descriptivo: elegimos el tipo que hace que la
 * plata impacte bien en los saldos, y por eso a veces no coincide con lo que
 * pasó de verdad:
 *   - un cobro en efectivo se guarda como `transferencia_recibida` (para que
 *     sume al saldo) → mostrarlo como "Transferencia recibida" es mentira:
 *     nadie transfirió nada, te dieron los billetes en la mano
 *   - un QR cobrado con la tarjeta de crédito se guarda como `pago_tarjeta`
 *     (para que caiga en el resumen) → pero se pagó escaneando un QR
 *   - un pago de resumen se guarda como `transferencia_enviada`
 *   - un ajuste de saldo se guarda como `otro`
 *
 * Esta función es la ÚNICA fuente del nombre, el ícono y el color que se ven en
 * la app (Movimientos, detalle, cuentas, contactos, calendario, exportaciones).
 *
 * @param cuentas - opcional: permite reconocer el efectivo por la cuenta
 *                  destino, no solo por la plataforma.
 * @returns { label, icon, color, iconoQR }
 */
export function varianteComprobante(comprobante, cuentas = null, { cuentaId = null, signo = null } = {}) {
  const c = comprobante || {}
  const v = varianteSinPerspectiva(c, cuentas)
  // v2.950.0: ↕️ UNA TRANSFERENCIA SE NOMBRA DESDE DONDE LA MIRÁS. El tipo
  // guardado es el de quien la cargó: un traspaso de Brubank a AstroPay es
  // `transferencia_enviada`, y parado en AstroPay decía "Transferencia
  // enviada" con la plata ENTRANDO. Con una cuenta (o el signo del renglón)
  // se dice para dónde fue la plata en ESA cuenta. No toca el dato.
  const esTransf = c.tipo === 'transferencia_enviada' || c.tipo === 'transferencia_recibida'
  if (!esTransf || v.label !== TIPO_LABELS[c.tipo]) return v
  const dir = signo != null ? Math.sign(Number(signo) || 0)
    : cuentaId ? Math.sign(impactoEnCuenta(c, cuentaId)) : 0
  const tipoVisto = dir > 0 ? 'transferencia_recibida' : dir < 0 ? 'transferencia_enviada' : c.tipo
  if (tipoVisto === c.tipo) return v
  return { ...v, label: TIPO_LABELS[tipoVisto], icon: TIPO_ICON[tipoVisto], color: TIPO_COLORS[tipoVisto] }
}

function varianteSinPerspectiva(comprobante, cuentas = null) {
  const c = comprobante || {}
  const base = {
    label:   TIPO_LABELS[c.tipo] || c.tipo || '',
    icon:    TIPO_ICON[c.tipo] || '•',
    color:   TIPO_COLORS[c.tipo] || 'bg-gray-100 text-gray-600',
    iconoQR: c.tipo === 'pago_qr',
  }

  // 1) Tipo personalizado escrito a mano: manda siempre (Rendimiento,
  //    Retención IIBB, "Recibo de sueldo"...)
  if (c.tipo === 'otro' && c.tipo_personalizado?.trim()) {
    return { ...base, label: c.tipo_personalizado.trim() }
  }

  // 2) Movimientos con marca propia, donde el tipo crudo no dice nada
  if (c.ajuste_saldo) {
    return { ...base, label: 'Ajuste de saldo', icon: '⚖️' }
  }
  if (c.pago_resumen_tarjeta || c.pago_tarjeta_credito) {
    return { ...base, label: 'Pago de resumen', icon: '🏷️', color: TIPO_COLORS.pago_tarjeta }
  }

  // v3.17.0: 🏧 ENTRE EL EFECTIVO Y UNA CUENTA TUYA. Llevar billetes a un
  // cajero (de Naranja X, del banco) no es "mandarle plata a alguien": es un
  // DEPÓSITO; sacarlos, una EXTRACCIÓN. Se reconoce por el tipo de las dos
  // cuentas (una efectivo, la otra no), así que vale para lo ya cargado sin
  // tocar el dato. Va antes que "Cobro en efectivo" y, como no es el rótulo
  // crudo del tipo, no se da vuelta según desde qué cuenta lo mires.
  if ((c.tipo === 'transferencia_enviada' || c.tipo === 'transferencia_recibida')
      && c.cuenta_origen_id && c.cuenta_destino_id && Array.isArray(cuentas)) {
    const tipoDe = (id) => cuentas.find(x => x.id === id)?.tipo
    const deEfectivo = tipoDe(c.cuenta_origen_id) === 'efectivo'
    const aEfectivo = tipoDe(c.cuenta_destino_id) === 'efectivo'
    if (deEfectivo && !aEfectivo) return { label: 'Depósito de efectivo', icon: '🏧', color: 'bg-blue-50 text-blue-700', iconoQR: false }
    if (!deEfectivo && aEfectivo) return { label: 'Extracción de efectivo', icon: '🏧', color: 'bg-blue-50 text-blue-700', iconoQR: false }
  }

  // 3) Plata en la mano: entra como transferencia_recibida para sumar al saldo
  if (c.tipo === 'transferencia_recibida' && enEfectivo(c, cuentas, 'destino')) {
    return { label: 'Cobro en efectivo', icon: '💰', color: 'bg-emerald-50 text-emerald-700', iconoQR: false }
  }

  // 4) QR cobrado con la tarjeta de crédito (v2.167.0)
  if (c.tipo === 'pago_tarjeta' && c.via_qr) {
    return { ...base, label: 'QR con crédito', iconoQR: true }
  }

  return base
}

/**
 * ¿El movimiento se hizo con billetes de un lado dado ('origen' | 'destino')?
 * Se reconoce por la plataforma ("Efectivo") o por el tipo de la cuenta.
 */
export function enEfectivo(comprobante, cuentas = null, lado = 'destino') {
  const c = comprobante || {}
  if ((c.plataforma || '').trim().toLowerCase() === 'efectivo') return true
  const id = lado === 'origen' ? c.cuenta_origen_id : c.cuenta_destino_id
  if (!id || !Array.isArray(cuentas)) return false
  return cuentas.find(x => x.id === id)?.tipo === 'efectivo'
}

/**
 * Label del tipo para mostrar. Atajo sobre varianteComprobante.
 */
export function labelTipoComprobante(comprobante, cuentas = null, perspectiva = undefined) {
  return varianteComprobante(comprobante, cuentas, perspectiva).label
}
