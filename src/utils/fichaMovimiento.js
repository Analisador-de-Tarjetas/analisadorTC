// src/utils/fichaMovimiento.js
//
// v2.836.0: 🧾 LA FICHA DE UN MOVIMIENTO — lo que el detalle (ComprobanteModal)
// DICE, sacado de la pantalla para que se pueda probar sin montarla.
//
// ⚠️ LA AGENDA ES LA FUENTE DE VERDAD DE QUIÉN ES Y QUÉ ROL TIENE. El detalle
// decía "👤 Contacto: FERIA" porque era una transferencia, con FERIA guardada
// como 🏪 Comercio en la agenda: dos pantallas, dos respuestas para la misma
// identidad. Acá el rol sale SOLO de la identidad resuelta; sin identidad no
// se adivina ("no está en tu agenda").
//
// Nada de este archivo escribe ni cambia un dato: describe.
import { esPagoResumen, ajusteEsReal, ajusteEsCorreccion } from './flujo'
import { destinoDeLaCompra, mesLabel } from './tarjetas'
import { determinarRol, ROLES } from './identidad'
import { iconoDeCuenta } from '../services/cuentasService'
import { memoriaDelPatron, memoriaDelTema, clavePatron, nombreDe } from './memoriaFinalidad'
import { labelFinalidad, pideFinalidad } from '../data/finalidades'
import { topeDelMes } from './topes'
import { ROTULO_FUENTE } from './ingesta/fuente'

/** El rol que muestra la ficha para una identidad de la agenda. */
export function rolesDeLaIdentidad(registro, { servicios = [] } = {}) {
  if (!registro?.item) return []
  return determinarRol(registro.item, registro.tipo, { servicios }).map(id => ROLES[id]).filter(Boolean)
}

/** "🏪 Comercio · Agenda" — cómo se presenta la contraparte, sin adivinar. */
export function rolDeContraparte(registro, { servicios = [], posible = null, nombre = '' } = {}) {
  if (registro) {
    const roles = rolesDeLaIdentidad(registro, { servicios })
    const principal = ROLES[registro.tipo === 'comercio' ? 'comercio' : 'contacto']
    return { emoji: principal.emoji, roles, nombre: registro.nombre, enAgenda: true,
             texto: `${roles.map(r => `${r.emoji} ${r.label}`).join(' · ')} · Agenda` }
  }
  if (posible) return { emoji: '🟡', roles: [], nombre, enAgenda: false, texto: `¿Es ${posible.nombre}? · Agenda` }
  if (!String(nombre || '').trim()) return null
  return { emoji: '❔', roles: [], nombre, enAgenda: false, texto: 'No está en tu agenda' }
}

/**
 * 🧭 "Aparece en": las pantallas donde figura este movimiento.
 * La contraparte va con el rol que dice la AGENDA, nunca con el del tipo.
 */
export function ubicacionesMovimiento(c, { cuentaOrigen, cuentaDestino, servicio, registro = null, nombreContraparte = '' } = {}) {
  const u = []
  u.push({ icon: '📁', label: 'Movimientos', sub: 'el listado general' })
  if (servicio) {
    u.push({ icon: servicio.icono || '🔧', label: `Servicio: ${servicio.nombre}`, sub: 'vinculado por servicio' })
  }
  if (registro) {
    const esComercio = registro.tipo === 'comercio'
    u.push({ icon: esComercio ? '🏪' : '👤', label: `${esComercio ? 'Comercio' : 'Contacto'}: ${registro.nombre}`,
             sub: 'Agenda' })
  } else if (!servicio && !c.interna && String(nombreContraparte || '').trim()) {
    u.push({ icon: '❔', label: nombreContraparte, sub: 'no está en tu agenda' })
  }
  if (cuentaOrigen) u.push({ icon: iconoDeCuenta(cuentaOrigen), label: `Cuenta: ${cuentaOrigen.nombre}`, sub: 'sale de acá' })
  if (cuentaDestino && c.cuenta_destino_id !== c.cuenta_origen_id) {
    u.push({ icon: iconoDeCuenta(cuentaDestino), label: `Cuenta: ${cuentaDestino.nombre}`, sub: 'entra acá' })
  }
  if (c.tipo === 'pago_tarjeta' || esPagoResumen(c)) {
    // En QUÉ resumen cae: cambiar de tarjeta cambia de resumen. Con el
    // COMPROBANTE entero (pasa_al_siguiente, cuotas_pagas), no con la fecha.
    const enTarjeta = cuentaOrigen?.tipo === 'tarjeta_credito'
    const destino = enTarjeta && !esPagoResumen(c) ? destinoDeLaCompra(c, cuentaOrigen) : null
    u.push({ icon: '💳', label: 'Tarjeta',
             sub: esPagoResumen(c) ? 'pago de resumen'
                : !destino ? 'compra con tarjeta'
                : destino.enNinguno ? '⚠️ sin cuotas por vencer'
                : `resumen de ${mesLabel(destino.mes)}${destino.corrido ? ' · corrido a mano' : ''}` })
  }
  if (c.super_lista_id) u.push({ icon: '🛒', label: 'Súper', sub: 'compra del súper' })
  return u
}

/** Naturaleza especial del movimiento, en lenguaje claro (el sello del "qué es"). */
export function naturalezaMovimiento(c) {
  if (c.fecha_real) {
    return { icon: '⏩', label: 'Gasto de otro mes',
             desc: `salió de la caja el ${c.fecha_real}, pero cuenta en ${String(c.fecha || '').slice(0, 7)}` }
  }
  if (c.fecha_cobro) {
    return { icon: '⏩', label: 'Adelanto de sueldo',
             desc: `cobrado el ${c.fecha_cobro}, imputado a ${String(c.fecha || '').slice(0, 7)}` }
  }
  if (c.rendimiento)          return { icon: '📈', label: 'Rendimiento', desc: 'interés que generó una cuenta' }
  if (c.retencion_iibb)       return { icon: '🧾', label: 'Retención de IIBB', desc: 'te la retuvo el banco por una transferencia entrante — cuenta como gasto (impuesto)' }
  if (c.reintegro_tarjeta)    return { icon: '🎁', label: 'Reintegro de tarjeta', desc: 'plata que te devolvió una promo' }
  if (esPagoResumen(c))       return { icon: '💳', label: 'Pago de resumen', desc: 'salió de tu cuenta hacia la tarjeta' }
  if (ajusteEsReal(c))        return { icon: '⚖️', label: 'Ajuste de saldo (real)', desc: 'plata que existía y no estaba cargada' }
  if (ajusteEsCorreccion(c))  return { icon: '🔧', label: 'Corrección de saldo', desc: 'arregla un error de carga, no es un gasto' }
  if (c.interna)              return { icon: '🔄', label: 'Movimiento interno', desc: 'plata que se movió entre cuentas propias' }
  return null
}

/**
 * 🧠 Qué dice la Memoria de finalidad sobre ESTE movimiento.
 *
 * ⚠️ Solo describe: la finalidad guardada es la que manda. Si la memoria dice
 * otra cosa, se muestra como dato ("solés marcar…"), nunca se cambia.
 * @returns { tipo: 'fijada'|'historial'|'distinta', texto } o null
 */
export function memoriaDelMovimiento(c, comprobantes = [], prefs = {}) {
  if (!c || !pideFinalidad(c)) return null
  const comercio = nombreDe(c)
  const pref = prefs?.[clavePatron(comercio, c.categoria)]
  if (pref?.fijada && pref.finalidad && pref.finalidad === c.finalidad) {
    return { tipo: 'fijada', texto: '📌 Definida por vos' }
  }
  const m = memoriaDelPatron(comprobantes, prefs, { comercio, categoria: c.categoria })
    || memoriaDelTema(comprobantes, prefs, { concepto: c.concepto })
  if (!m?.finalidad || m.origen !== 'aprendida' && m.origen !== 'fijada') return null
  const similares = m.tema ? m.tema.plural : 'movimientos similares'
  if (m.finalidad === c.finalidad) {
    if (m.origen === 'fijada') return { tipo: 'fijada', texto: '📌 Definida por vos' }
    return { tipo: 'historial', texto: `🧠 Por tu historial · ${m.vecesFinalidad} de ${m.total} ${similares}` }
  }
  const donde = m.tema ? `en ${m.tema.plural}` : `en ${m.nombre}`
  return { tipo: 'distinta',
           texto: `🧠 ${donde} solés marcar ${labelFinalidad(m.finalidad)} (${m.vecesFinalidad} de ${m.total}). Esta quedó como la elegiste.` }
}

/** 🗂️ Bloque → categoría, para mostrar de dónde cuelga la categoría. */
export function bloqueDeLaCategoria(categoria, { categorias = [], bloques = [], grupoDe = () => null } = {}) {
  const cat = categorias.find(x => x.value === categoria) || null
  // v2.838.0: grupoDe recibe la CATEGORÍA (objeto): con el value suelto todo caía en "Sin agrupar"
  const b = bloques.find(x => x.id === grupoDe(cat || { value: categoria })) || null
  return { cat, bloque: b ? { id: b.id, nombre: b.nombre, icono: b.icono || '' } : null }
}

// ─── Lo que se dice DESPUÉS de una edición rápida ──────────────────────────

const CONFIRMACIONES = [
  [['fecha', 'hora'], 'Fecha actualizada'],
  [['categoria'], 'Categoría actualizada'],
  [['finalidad'], 'Finalidad actualizada'],
  [['recurrencia'], 'Comportamiento actualizado'],
  [['ocasion'], 'Ocasión actualizada'],   // v2.930.0
  [['cuenta_origen_id', 'cuenta_destino_id'], 'Cuenta actualizada'],
  [['monto'], 'Monto actualizado'],
  [['concepto'], 'Concepto actualizado'],
  [['emisor'], 'Emisor actualizado'],
  [['receptor'], 'Receptor actualizado'],
  [['pasa_al_siguiente', 'vuelve_al_anterior', 'cuotas_pagas'], 'Resumen actualizado'],
]

/** "✓ Fecha actualizada" — por el PRIMER campo que reconoce. */
export function confirmacionDe(cambios = {}) {
  const claves = Object.keys(cambios)
  const hit = CONFIRMACIONES.find(([campos]) => campos.some(k => claves.includes(k)))
  return `✓ ${hit ? hit[1] : 'Guardado'}`
}

/**
 * "¿Qué cambió en el sistema?" — la consecuencia de una edición, para
 * DECIRLA. No cambia nada más que lo que se tocó.
 *
 * @param antes    el movimiento como estaba
 * @param cambios  lo que se guardó
 * @param ctx      { categorias, bloques, grupoDe, cuentas, resumenDespues }
 * @returns lista de frases (puede ser vacía)
 */
export function consecuenciasDelCambio(antes = {}, cambios = {}, ctx = {}) {
  const { categorias = [], bloques = [], grupoDe = () => null, cuentas = [], resumenDespues = null } = ctx
  const despues = { ...antes, ...cambios }
  const mes = String(despues.fecha || '').slice(0, 7)
  const out = []
  if ('categoria' in cambios && cambios.categoria !== antes.categoria) {
    const { cat, bloque } = bloqueDeLaCategoria(cambios.categoria, { categorias, bloques, grupoDe })
    const nombreCat = cat?.label || cambios.categoria
    const conTope = cat && topeDelMes(cat, mes) > 0
    const bloqueConTope = bloque && topeDelMes(bloques.find(b => b.id === bloque.id), mes) > 0
    if (conTope) out.push(`🎯 Ahora cuenta en el tope de ${nombreCat}.`)
    if (bloqueConTope) out.push(`🎯 Y en el tope del bloque ${bloque.icono} ${bloque.nombre}.`)
    if (!conTope && !bloqueConTope && bloque) out.push(`🗂️ Ahora suma en ${bloque.icono} ${bloque.nombre} → ${nombreCat}.`)
    out.push('La finalidad no cambió: son dos cosas distintas.')
  }
  if ('finalidad' in cambios && cambios.finalidad !== antes.finalidad && cambios.finalidad) {
    const nombre = nombreDe(despues)
    out.push(nombre
      ? `🧠 Esta corrección cuenta para la memoria de finalidad de ${nombre}.`
      : '🧠 Esta corrección cuenta para la memoria de finalidad.')
  }
  if (('fecha' in cambios) && String(cambios.fecha || '').slice(0, 7) !== String(antes.fecha || '').slice(0, 7) && mes) {
    out.push(`📅 Ahora cuenta en ${mesLabel(mes)}.`)
  }
  const cuentaCambiada = ['cuenta_origen_id', 'cuenta_destino_id'].find(k => k in cambios && cambios[k] !== antes[k])
  if (cuentaCambiada) {
    const nombres = [antes[cuentaCambiada], cambios[cuentaCambiada]]
      .map(id => cuentas.find(x => x.id === id)?.nombre).filter(Boolean)
    out.push(nombres.length === 2
      ? `🏦 Los saldos de ${nombres[0]} y ${nombres[1]} se recalculan solos.`
      : '🏦 Los saldos se recalculan solos.')
  }
  if ('monto' in cambios && Number(cambios.monto) !== Number(antes.monto)) {
    out.push('Los saldos y los totales se recalculan solos.')
  }
  if (resumenDespues && ['pasa_al_siguiente', 'vuelve_al_anterior', 'cuotas_pagas'].some(k => k in cambios)) {
    out.push(resumenDespues.enNinguno ? '⚠️ Sigue sin caer en ningún resumen.'
      : `💳 Ahora cae en el resumen de ${mesLabel(resumenDespues.mes)}.`)
  }
  return out
}

/** 📥 Cómo entró el movimiento, si está anotado. No se inventa "manual". */
export function procedenciaDe(c = {}) {
  const f = c.fuente
  if (f?.sourceType && ROTULO_FUENTE[f.sourceType]) {
    const app = f.sourceApp ? ` · ${f.sourceApp}` : ''
    const como = f.extractionMethod === 'ia' ? ' · leído por la IA' : f.extractionMethod === 'texto' ? ' · leído del texto' : ''
    return `${ROTULO_FUENTE[f.sourceType]}${app}${como}${f.vinculado ? ' · vinculado a uno ya cargado' : ''}`
  }
  if (c.importado_resumen) return '📄 Importado de un resumen de tarjeta'
  if (c.super_lista_id) return '🛒 Registrado al cerrar una compra del súper'
  if (c.archivoURL || c.nombreArchivo) return '🧾 Cargado con el comprobante'
  return null
}
