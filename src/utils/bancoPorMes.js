// src/utils/bancoPorMes.js
//
// v2.610.0: EL TOTAL DE UN BANCO, MES A MES.
//
// "En la tarjeta Nación me gustaría tener la barra lateral de los meses para
// ver el total de ambas tarjetas en base a los meses siguientes."
//
// La ficha del banco mostraba tres números fijos: lo de este mes, "⏭️ Próximo"
// y el comprometido total. Con eso se contesta "¿cuánto pongo ahora?" pero no
// "¿cómo viene noviembre?", que es la pregunta de quien tiene compras en cuotas
// repartidas entre dos tarjetas del mismo banco: el número que importa es la
// suma, y sumar dos resúmenes de cabeza es justo lo que la ficha vino a evitar.
//
// ⚠️ ACÁ NO SE CALCULA NADA NUEVO. Cada mes sale de `datosDeMes`, la misma
// función que ya arma la card de cada tarjeta. Si esto recorriera las cuotas
// por su cuenta, el total del banco y el de sus tarjetas podrían dejar de
// coincidir — y son la misma plata mirada de dos alturas.
//
// ⚠️ Y NO SE SUMAN MONEDAS. Un banco puede tener una tarjeta en pesos y otra en
// dólares; sumarlas daría un número que no existe. Cada moneda va por su lado,
// igual que en el resto de la ficha.
import { datosDeMes, sumarMeses } from './tarjetas'

const num = (v) => Number(v) || 0
const r2 = (n) => Math.round(num(n) * 100) / 100

/**
 * Lo que va a cerrar en el resumen de `mesKey`, para todas las tarjetas del
 * banco juntas y para cada una por separado.
 *
 * @returns { porMoneda: { ARS: { total, cuotas } },
 *            porTarjeta: [{ id, nombre, icono, moneda, total, cuotas }] }
 */
export function bancoEnMes(tarjetas = [], comprobantes = [], mesKey = '') {
  const lista = (Array.isArray(tarjetas) ? tarjetas : []).filter(t => t?.id)
  const porMoneda = {}
  const porTarjeta = lista.map(t => {
    const mo = t.moneda || 'ARS'
    const d = datosDeMes(t, comprobantes, mesKey)
    const total = r2(d.totalEsteMes)
    // ⚠️ La moneda entra aunque ese mes no haya nada: "en enero no pagás nada
    // en pesos" es una respuesta, y es distinta de que el renglón no exista. Si
    // apareciera y desapareciera según el mes, la ficha cambiaría de forma cada
    // vez que movés la barra.
    const acc = porMoneda[mo] || (porMoneda[mo] = { total: 0, cuotas: 0 })
    acc.total = r2(acc.total + total)
    acc.cuotas += (d.cuotasEsteMes || []).length
    return {
      id: t.id, nombre: t.nombre, icono: t.icono || '💳', moneda: mo,
      total, cuotas: (d.cuotasEsteMes || []).length,
    }
  })
  return { porMoneda, porTarjeta }
}

/**
 * La serie de los próximos meses, para saber cuál pesa más antes de entrar.
 *
 * @param desde  'YYYY-MM' del primer mes (normalmente el actual)
 * @param meses  cuántos, contando el primero
 */
export function bancoPorMes(tarjetas = [], comprobantes = [], desde = '', meses = 6) {
  if (!desde) return []
  const n = Math.max(1, Math.min(24, meses))
  const out = []
  for (let i = 0; i < n; i++) {
    const mes = sumarMeses(desde, i)
    out.push({ mes, ...bancoEnMes(tarjetas, comprobantes, mes) })
  }
  return out
}
