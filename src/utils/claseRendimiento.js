// src/utils/claseRendimiento.js
//
// v2.964.0: 📈 RENDIMIENTO o 🎁 CASHBACK. Los dos se guardan igual (suman al
// saldo, `rendimiento: true`, interna, categoría rendimientos); solo cambian
// los nombres, así la lista dice lo que dice el banco (AstroPay paga
// "cashback"). Pasar uno al otro escribe SOLO los nombres: nunca el importe,
// la fecha ni la cuenta.

export const CLASES_RENDIMIENTO = [
  { id: 'rendimiento', icono: '📈', label: 'Rendimiento', receptor: 'Rendimiento diario', tipo: 'Rendimiento' },
  { id: 'cashback',    icono: '🎁', label: 'Cashback',    receptor: 'Cashback',           tipo: 'Cashback' },
]
const DE = Object.fromEntries(CLASES_RENDIMIENTO.map(k => [k.id, k]))

/** 'cashback' | 'rendimiento' (los viejos, sin marca, se leen por el nombre). */
export function claseDeRendimiento(c) {
  if (c?.rendimiento_clase === 'cashback') return 'cashback'
  if (c?.rendimiento_clase === 'rendimiento') return 'rendimiento'
  return /cashback/i.test(`${c?.receptor || ''} ${c?.tipo_personalizado || ''}`) ? 'cashback' : 'rendimiento'
}

/** La clase con que arranca la carga: la del último que se cargó en esta cuenta. */
export function claseHabitual(cuenta, comprobantes = []) {
  const ult = (comprobantes || [])
    .filter(c => c?.rendimiento && c.cuenta_destino_id === cuenta?.id)
    .sort((a, b) => `${b.fecha || ''} ${b.hora || ''}`.localeCompare(`${a.fecha || ''} ${a.hora || ''}`))[0]
  return ult ? claseDeRendimiento(ult) : 'rendimiento'
}

const NOMBRES_DE_FABRICA = new Set(['', 'rendimiento diario', 'cashback', 'rendimiento'])
const CONCEPTO_AUTOMATICO = /^(Rendimiento|Cashback) de /

/**
 * Lo que hay que escribir para pasar un rendimiento a la otra clase. Un
 * receptor o un concepto escritos a mano no se tocan. null si ya es esa clase
 * o no es un rendimiento.
 */
export function cambiosDeClaseRendimiento(c, clase) {
  const k = DE[clase]
  if (!c?.rendimiento || !k || claseDeRendimiento(c) === clase) return null
  const out = { rendimiento_clase: clase }
  if (NOMBRES_DE_FABRICA.has(String(c.receptor || '').trim().toLowerCase())) out.receptor = k.receptor
  if (NOMBRES_DE_FABRICA.has(String(c.tipo_personalizado || '').trim().toLowerCase())) out.tipo_personalizado = k.tipo
  if (CONCEPTO_AUTOMATICO.test(String(c.concepto || ''))) out.concepto = String(c.concepto).replace(CONCEPTO_AUTOMATICO, `${k.label} de `)
  return out
}
