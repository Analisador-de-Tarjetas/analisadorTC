// src/utils/coherencia.js
//
// v2.526.0: ¿ESTE MOVIMIENTO IMPACTÓ DEL OTRO LADO?
//
// El caso que lo originó: dos compras en BENEDETTO, pagadas por QR con MODO
// usando la NACION VISA, cargadas como `pago_qr` con la tarjeta de origen.
// Están en Movimientos, están en la lista de la tarjeta, y **restan del saldo
// de la tarjeta**. Pero NO están en el resumen: catorce funciones de la capa de
// tarjetas filtran con `tipo === 'pago_tarjeta'` y ninguna las ve. Ni cuotas,
// ni compromiso futuro, ni resumen. Punteando contra el papel del banco
// faltaban $29.000 y no había forma de darse cuenta de por qué.
//
// La app ya sabe cómo tiene que guardarse eso: desde la v2.167.0, un QR cobrado
// con crédito va como `pago_tarjeta` con `via_qr: true` —el canal es el QR, el
// instrumento es el crédito— y así cae en el resumen sin perder que se escaneó.
// El mecanismo estaba; lo que faltaba era el CONTROL de que se haya usado.
//
// ⚠️ Esto no adivina la intención. Un `pago_qr` que sale de una tarjeta de
// crédito puede ser dos errores distintos —el tipo mal, o la cuenta mal— y solo
// el que lo cargó sabe cuál. Acá se detecta y se explica; la corrección es una
// decisión, y se pide explícita.
//
// Tampoco corrige solo nada: un movimiento mal cargado que se "arregla" solo es
// peor que uno mal cargado a la vista.

import { esPagoResumen } from './flujo'
// v2.575.0: el impacto real, para no volver a derivarlo acá
import { impactoEnCuenta, camposAlDarVueltaLaDireccion } from './tiposComprobante'

/** Tipos cuyo instrumento es DÉBITO: la plata sale ya, no cae en un resumen. */
const TIPOS_DEBITO = ['pago_qr', 'pago_debito', 'pago_efectivo']

const esTarjeta = (cuenta) => cuenta?.tipo === 'tarjeta_credito'
const cuentaDe = (cuentas, id) => (Array.isArray(cuentas) ? cuentas : []).find(c => c?.id === id) || null
const nCuotas = (c) => Math.max(Math.round(Number(c?.cuotas) || 0), 0)

/**
 * Los problemas que se saben detectar. Cada uno dice QUÉ pasa y QUÉ se pierde,
 * porque "movimiento inconsistente" no le sirve a nadie.
 */
export const PROBLEMAS = {
  fueraDelResumen: {
    id: 'fueraDelResumen',
    icono: '💳',
    titulo: 'No está impactado en la tarjeta',
    // El texto se arma con el nombre de la cuenta en `revisarMovimiento`.
    que: 'sale de una tarjeta de crédito pero está cargado como pago de débito',
    pierde: 'No entra en ningún resumen, no genera cuotas y no suma al compromiso '
          + 'futuro. Sí resta del saldo de la tarjeta, así que la deuda te puede '
          + 'cerrar igual mientras el resumen no.',
    arreglable: true,
  },
  resumenSinTarjeta: {
    id: 'resumenSinTarjeta',
    icono: '🏦',
    titulo: 'Cargado como compra con tarjeta, pero no sale de una tarjeta',
    que: 'está como compra con tarjeta de crédito y la cuenta de origen no es una tarjeta',
    pierde: 'Sus cuotas se cuentan como compromiso futuro de una tarjeta que no '
          + 'existe, y no aparecen en el resumen de ninguna.',
    arreglable: false,
  },
  cuotasSinTarjeta: {
    id: 'cuotasSinTarjeta',
    icono: '🔢',
    titulo: 'Tiene cuotas pero no es una compra con tarjeta',
    que: 'quedó con un plan de cuotas cargado en un movimiento que no va a ningún resumen',
    pierde: 'Las cuotas no las lee nadie: el gasto cuenta entero el día que lo hiciste.',
    arreglable: false,
  },
  // ⚠️ v2.575.0: EL CASO DE LOS $310.000.
  //
  // Una transferencia enviada desde Brubank se pasó a "entró plata". El tipo
  // quedó `transferencia_recibida` y Brubank siguió en el ORIGEN — que para una
  // recibida es el lado que `impactoEnCuenta` no lee. El movimiento se ve en
  // Movimientos diciendo +$310.000 y para la cuenta vale CERO: no está en su
  // lista y no movió el saldo.
  //
  // Es el peor de esta familia, porque no falta nada a la vista: el movimiento
  // está, tiene su monto y su fecha, y el saldo igual no cierra.
  ladoEquivocado: {
    id: 'ladoEquivocado',
    icono: '↔️',
    titulo: 'La cuenta quedó del lado que no mueve el saldo',
    que: 'nombra una cuenta tuya, pero del lado que este tipo de movimiento no toca',
    pierde: 'No aparece en los movimientos de esa cuenta y no mueve su saldo, '
          + 'aunque sí se vea en la lista general con su monto. El saldo de la '
          + 'cuenta va a cerrar mal sin nada visible que lo explique.',
    arreglable: true,
  },
  pagoSinTarjeta: {
    id: 'pagoSinTarjeta',
    icono: '💸',
    titulo: 'Pago de resumen que no llega a ninguna tarjeta',
    que: 'está marcado como pago de resumen y la cuenta de destino no es una tarjeta',
    pierde: 'No descuenta de ningún resumen: la tarjeta te va a seguir figurando impaga.',
    arreglable: false,
  },
}

/**
 * ¿Este movimiento impactó donde tenía que impactar?
 *
 * @param c        el comprobante
 * @param cuentas  las cuentas del hogar (para saber cuál es tarjeta de crédito)
 * @returns null si está bien, o { problema, comp, cuenta, detalle }
 */
export function revisarMovimiento(c, cuentas = []) {
  if (!c) return null
  const origen  = cuentaDe(cuentas, c.cuenta_origen_id)
  const destino = cuentaDe(cuentas, c.cuenta_destino_id)

  // ── El caso de los BENEDETTO ──
  // Sale de una tarjeta de crédito pero el tipo dice débito.
  if (TIPOS_DEBITO.includes(c.tipo) && esTarjeta(origen)) {
    return armar(PROBLEMAS.fueraDelResumen, c, origen,
      `Sale de ${origen.nombre}, que es una tarjeta de crédito, pero está cargado como `
      + `${c.tipo === 'pago_qr' ? 'pago por QR' : c.tipo === 'pago_debito' ? 'pago con débito' : 'pago en efectivo'}.`)
  }

  // ── El espejo ──
  // Cargado como compra con tarjeta, pero la cuenta de origen no es una.
  // ⚠️ Si la cuenta no está en la lista no se dice nada: puede haberse borrado,
  // y acusar sobre un dato que no tenemos sería inventar.
  if (c.tipo === 'pago_tarjeta' && c.cuenta_origen_id && origen && !esTarjeta(origen)) {
    return armar(PROBLEMAS.resumenSinTarjeta, c, origen,
      `Está como compra con tarjeta de crédito, pero sale de ${origen.nombre}, que es `
      + `${origen.tipo === 'banco' ? 'una cuenta bancaria' : 'una cuenta común'}.`)
  }

  // ── Cuotas que no lee nadie ──
  if (nCuotas(c) > 1 && c.tipo !== 'pago_tarjeta') {
    return armar(PROBLEMAS.cuotasSinTarjeta, c, origen,
      `Tiene ${nCuotas(c)} cuotas cargadas, y solo las compras con tarjeta de crédito las usan.`)
  }

  // ── v2.575.0: la cuenta del hogar, parada del lado que no se lee ──
  //
  // ⚠️ No se re-deduce nada: se le pregunta a `impactoEnCuenta`, que es LA
  // función que decide si un movimiento mueve una cuenta. Si el movimiento
  // nombra una cuenta del hogar y esa función devuelve 0, la cuenta está
  // nombrada y no la toca. Derivarlo con reglas propias acá sería una segunda
  // fuente de verdad del mismo cálculo.
  const monto = Number(c.monto) || 0
  if (monto > 0) {
    const enOrigen  = origen  && impactoEnCuenta(c, origen.id)  === 0 ? origen  : null
    const enDestino = destino && impactoEnCuenta(c, destino.id) === 0 ? destino : null
    const colgada = enOrigen || enDestino
    if (colgada) {
      return armar(PROBLEMAS.ladoEquivocado, c, colgada,
        `Está cargado como ${TEXTO_TIPO[c.tipo] || c.tipo} y nombra a ${colgada.nombre} `
        + `${enOrigen ? 'del lado del que paga' : 'del lado del que cobra'}, que para ese tipo `
        + 'es el lado que no mueve plata.')
    }
  }

  // ── Un pago de resumen que no llega a ninguna tarjeta ──
  if (esPagoResumen(c) && c.cuenta_destino_id && destino && !esTarjeta(destino)) {
    return armar(PROBLEMAS.pagoSinTarjeta, c, destino,
      `Va a ${destino.nombre}, que no es una tarjeta de crédito.`)
  }

  return null
}

const TEXTO_TIPO = {
  transferencia_recibida: 'transferencia recibida',
  transferencia_enviada:  'transferencia enviada',
  pago_qr:                'pago por QR',
  pago_debito:            'pago con débito',
  pago_tarjeta:           'compra con tarjeta',
  pago_efectivo:          'pago en efectivo',
}

const armar = (problema, comp, cuenta, detalle) => ({ problema, comp, cuenta, detalle })

/**
 * Todos los movimientos que no impactaron donde decían.
 *
 * Se ordena por monto de mayor a menor: si vas a corregir tres y dejar el resto
 * para después, que sean los tres que mueven la aguja.
 */
export function movimientosIncoherentes(comprobantes = [], cuentas = []) {
  const out = []
  ;(Array.isArray(comprobantes) ? comprobantes : []).forEach(c => {
    const r = revisarMovimiento(c, cuentas)
    if (r) out.push(r)
  })
  return out.sort((a, b) => (Number(b.comp?.monto) || 0) - (Number(a.comp?.monto) || 0))
}

/** Los de UNA tarjeta: los que salen de ella y no llegaron a su resumen. */
export function incoherentesDeTarjeta(comprobantes = [], cuentas = [], tarjetaId = '') {
  if (!tarjetaId) return []
  return movimientosIncoherentes(comprobantes, cuentas).filter(
    r => r.comp?.cuenta_origen_id === tarjetaId || r.comp?.cuenta_destino_id === tarjetaId)
}

/** Cuánta plata hay en juego. Un aviso sin número no deja decidir si urge. */
export const totalIncoherente = (lista = []) =>
  Math.round(lista.reduce((s, r) => s + (Number(r?.comp?.monto) || 0), 0) * 100) / 100

/**
 * LA CORRECCIÓN, cuando se puede proponer una.
 *
 * Solo para `fueraDelResumen`, y como una decisión EXPLÍCITA: "sí, fue con la
 * tarjeta de crédito". La otra lectura posible —que la cuenta esté mal— no se
 * puede descartar desde acá, así que la pantalla tiene que ofrecer las dos.
 *
 * Guarda la forma de la v2.167.0: `pago_tarjeta` + `via_qr` cuando el canal era
 * un QR, para no perder por dónde se pagó.
 */
export function arregloDe(r) {
  // v2.575.0: acá el arreglo NO es ambiguo. El movimiento dice una dirección y
  // la cuenta está del otro lado: pasarla al lado que corresponde es la única
  // lectura que deja el movimiento como dice ser. (La otra —que el tipo esté
  // mal— se arregla cambiando el tipo, y para eso está el editor.)
  if (r?.problema?.id === PROBLEMAS.ladoEquivocado.id) {
    return {
      campos: camposAlDarVueltaLaDireccion(r.comp),
      texto: 'Pasa la cuenta al lado que corresponde, para que el movimiento mueva su saldo',
    }
  }
  if (r?.problema?.id !== PROBLEMAS.fueraDelResumen.id) return null
  const c = r.comp
  return {
    campos: {
      tipo: 'pago_tarjeta',
      via_qr: c.tipo === 'pago_qr',
      cuotas: Math.max(nCuotas(c), 1),
    },
    texto: c.tipo === 'pago_qr'
      ? 'Lo pasa a compra con tarjeta de crédito, dejando marcado que se pagó escaneando un QR'
      : 'Lo pasa a compra con tarjeta de crédito',
  }
}
