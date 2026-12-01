// src/utils/topesTarjeta.js
// v2.253.0: topes de consumo por tarjeta.
//
// El límite que te da el banco dice cuánto PODÉS gastar. El tope dice cuánto
// QUERÉS gastar, que es otra cosa. Se pueden poner tres clases:
//
//   · ciclo   → cuánto comprás en el período que está abierto (precio completo)
//   · resumen → cuánto va a venir a pagar en el próximo resumen (las cuotas)
//   · planes  → cuánto de eso podés poner en 1 pago, en 3, en 12…
//
// Los dos primeros miran cosas distintas a propósito: podés comprar $500.000 en
// 12 cuotas y que al resumen le caigan $41.666. El tope de ciclo te frena de
// comprometerte; el de resumen te frena de que la cuota mensual se vaya al
// techo. Ninguno se puede deducir del otro.

const num = (v) => Number(v) || 0
const r2  = (n) => Math.round(n * 100) / 100

/** Los planes que se pueden topear, en el orden en que se muestran. */
export const PLANES_TOPEABLES = [1, 3, 6, 9, 12, 18]

/** Cuánto del tope hay que gastar para que empiece a avisar. */
export const UMBRAL_AVISO = 0.8

/** Los topes guardados en la tarjeta, siempre con la misma forma. */
export function topesDe(tarjeta) {
  const t = tarjeta?.topes || {}
  const planes = {}
  PLANES_TOPEABLES.forEach(n => {
    const v = num(t.planes?.[n])
    if (v > 0) planes[n] = v
  })
  return {
    ciclo:   num(t.ciclo)   > 0 ? num(t.ciclo)   : 0,
    resumen: num(t.resumen) > 0 ? num(t.resumen) : 0,
    planes,
  }
}

/** ¿Esta tarjeta tiene algún tope puesto? */
export function tieneTopes(tarjeta) {
  const t = topesDe(tarjeta)
  return t.ciclo > 0 || t.resumen > 0 || Object.keys(t.planes).length > 0
}

/**
 * Cómo venís contra un tope.
 *   estado: 'ok' | 'cerca' | 'pasado'
 *   pct:    0..100 (recortado, para la barra)
 *   pctReal: sin recortar — 130 si te pasaste un 30%
 */
export function progresoDeTope(usado, tope) {
  const u = r2(num(usado))
  const t = r2(num(tope))
  if (t <= 0) return null
  const pctReal = Math.round((u / t) * 100)
  return {
    usado: u,
    tope: t,
    resta: r2(Math.max(0, t - u)),
    exceso: r2(Math.max(0, u - t)),
    pct: Math.min(100, Math.max(0, pctReal)),
    pctReal,
    estado: u > t ? 'pasado' : u >= t * UMBRAL_AVISO ? 'cerca' : 'ok',
  }
}

/**
 * Todos los topes de una tarjeta contra lo que llevás gastado.
 *
 *   consumos = { ciclo, resumen, planes: { 1: n, 3: n, ... } }
 *
 * Devuelve solo los topes que están puestos — los que no, no molestan.
 */
export function evaluarTopes(tarjeta, consumos = {}) {
  const topes = topesDe(tarjeta)
  const filas = []

  if (topes.ciclo > 0) {
    filas.push({ clave: 'ciclo', label: '🛒 Compras del período', plan: null,
                 ...progresoDeTope(consumos.ciclo, topes.ciclo) })
  }
  if (topes.resumen > 0) {
    filas.push({ clave: 'resumen', label: '⏭️ Próximo resumen', plan: null,
                 ...progresoDeTope(consumos.resumen, topes.resumen) })
  }
  PLANES_TOPEABLES.forEach(n => {
    if (!topes.planes[n]) return
    filas.push({
      clave: `plan_${n}`, plan: n,
      label: n === 1 ? '🧾 1 pago' : `💳 ${n} cuotas`,
      ...progresoDeTope(consumos.planes?.[n], topes.planes[n]),
    })
  })

  const pasados = filas.filter(f => f.estado === 'pasado')
  const cerca   = filas.filter(f => f.estado === 'cerca')
  return {
    filas,
    hay: filas.length > 0,
    pasados, cerca,
    // El peor estado de todos, para el chip resumen de la tarjeta
    estado: pasados.length ? 'pasado' : cerca.length ? 'cerca' : filas.length ? 'ok' : null,
  }
}

/**
 * ¿Entra esta compra dentro de los topes? Sirve para avisar ANTES de cargarla.
 * `cuotas` es el plan elegido; `monto` el precio completo.
 *
 * ⚠️ v2.639.0: ESTA FUNCIÓN EXISTÍA DESDE LA v2.253.0 Y NO LA LLAMABA NADIE.
 *
 * Es la historia de los topes de categoría repitiéndose entera. La solapa 🎯
 * Presupuesto se sacó en la v2.297.0 "porque nunca se usó", y el diagnóstico
 * estaba incompleto: el problema no era el tope, era DÓNDE aparecía. La
 * v2.523.0 lo arregló llevándolo al momento de cargar el gasto. Acá pasaba lo
 * mismo: `evaluarTopes` se muestra en la card de la tarjeta —después de
 * comprar— y esta, que es la del momento de la compra, estaba escrita y sin
 * conectar. El comentario de arriba lo dice desde hace 386 versiones: "sirve
 * para avisar ANTES de cargarla".
 *
 * ⚠️ v2.639.0: ahora también avisa cuando estás CERCA (`UMBRAL_AVISO`), que es
 * para lo que esa constante existía —también sin usar—. Un tope que solo habla
 * cuando ya te pasaste no sirve para decidir: cuando avisa, la compra ya está
 * hecha. El vocabulario es el mismo de `evaluarTopes`: 'cerca' | 'pasado'.
 *
 * Igual que los topes de categoría: AVISA, NO BLOQUEA. No existe "no podés
 * cargar esta compra".
 */
export function avisosDeCompra(tarjeta, consumos = {}, { monto = 0, cuotas = 1 } = {}) {
  const m = num(monto)
  if (m <= 0) return []
  const n = Math.max(num(cuotas), 1)
  const topes = topesDe(tarjeta)
  const avisos = []

  const chequear = (label, usadoAntes, tope, suma) => {
    if (!(tope > 0)) return
    const despues = num(usadoAntes) + suma
    const estado = despues > tope ? 'pasado'
      : despues >= tope * UMBRAL_AVISO ? 'cerca' : 'ok'
    if (estado === 'ok') return
    avisos.push({
      label, estado, tope: r2(tope), antes: r2(num(usadoAntes)),
      despues: r2(despues), suma: r2(suma),
      // Lo que sobra del tope, o lo que se pasa. Nunca los dos.
      exceso: estado === 'pasado' ? r2(despues - tope) : 0,
      queda:  estado === 'pasado' ? 0 : r2(tope - despues),
      pct: Math.round((despues / tope) * 100),
      yaEstaba: num(usadoAntes) > tope,
    })
  }

  chequear('🛒 Compras del período', consumos.ciclo, topes.ciclo, m)
  // Al próximo resumen solo le cae UNA cuota
  chequear('⏭️ Próximo resumen', consumos.resumen, topes.resumen, r2(m / n))
  chequear(n === 1 ? '🧾 1 pago' : `💳 ${n} cuotas`, consumos.planes?.[n], topes.planes[n], m)

  return avisos
}
