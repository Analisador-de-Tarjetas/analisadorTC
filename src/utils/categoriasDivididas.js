// src/utils/categoriasDivididas.js
//
// v2.833.0: UNA CATEGORÍA QUE SE PARTIÓ EN DOS, Y QUIÉN DECIDE CUÁL VA.
//
// 🥖 Panadería pasó a ser dos categorías REALES: 🥖 Panadería / Hogar y
// 💼 Panadería / Trabajo, en el mismo bloque. La genérica queda HISTÓRICA:
// existe para leer lo viejo (nombres, informes, topes de antes) pero no se
// ofrece al cargar.
//
// ⚠️ LA DIFERENCIA ES DE CATEGORÍA, NO DE FINALIDAD. Panadería / Trabajo no es
// 🔵 Trabajo: la finalidad sigue diciendo qué papel cumple el gasto. Nada de
// este archivo toca la finalidad.
//
// ⚠️ NINGUNA SEÑAL SOLA ES UNA REGLA. "MPF → Trabajo" no existe: el MPF es una
// pista (tu contexto laboral), y "pan para casa" pagado ahí sigue siendo Hogar.
// El orden de la evidencia:
//
//   1. lo que dice el concepto / los ítems ("para casa", "para el trabajo")  → alta
//   2. tu historial con esa misma contraparte (lo que ya confirmaste)         → media
//   3. la categoría de la ficha / el historial del comercio, si ya es un lado → media
//   4. una pista de contexto laboral en el nombre (MPF, fiscalía)            → media
//   5. nada claro → NO se elige: se pregunta.
//
// Si dos señales del mismo nivel se contradicen, tampoco se elige.
import { plano } from './textoPlano'
import { nombreDeContraparte } from './nombreMovimiento'
import { claveComercio } from './recurrencia'

export const DIVISIONES = {
  panaderia: {
    nombre: 'Panadería',
    pregunta: '🥖 ¿Esta panadería fue para la casa o para el trabajo?',
    lados: {
      hogar: {
        categoria: 'panaderia_hogar', label: '🥖 Panadería / Hogar', corto: 'Hogar',
        re: /para (la )?casa\b|en casa\b|para (la )?familia|\bfamiliar|para los (chicos|nenes|ninos)|para el hogar|del hogar\b|desayuno (en casa|familiar)|merienda (en casa|familiar)/,
      },
      trabajo: {
        categoria: 'panaderia_trabajo', label: '💼 Panadería / Trabajo', corto: 'Trabajo',
        re: /para (el )?(trabajo|laburo)|del (trabajo|laburo)|en el (trabajo|laburo)|(para|de|en) la oficina|companeros de trabajo|reunion de trabajo|(desayuno|merienda) (del|en el|para el) (trabajo|laburo)/,
      },
    },
    // Pistas de contexto laboral en un NOMBRE (contraparte, ficha o concepto).
    // Son señales, nunca una regla: el concepto explícito les gana.
    laboral: /ministerio publico|\bmpf\b|fiscalia/,
  },
}

/** La familia a la que pertenece una categoría (la histórica o uno de sus lados). */
export function familiaDe(categoria) {
  if (!categoria) return null
  if (DIVISIONES[categoria]) return categoria
  for (const [id, d] of Object.entries(DIVISIONES)) {
    if (Object.values(d.lados).some(l => l.categoria === categoria)) return id
  }
  return null
}

const ladoDe = (division, categoria) =>
  Object.entries(division.lados).find(([, l]) => l.categoria === categoria)?.[0] || null

/**
 * EL DECISOR.
 *
 * @param familia    'panaderia'
 * @param mov        el movimiento (concepto, ítems, receptor/emisor, entidad_id, id)
 * @param o.comprobantes  el historial confirmado
 * @param o.base     la categoría que ya venía (ficha, historial, IA): si es un
 *                   LADO, cuenta como señal media; si es la histórica, no dice nada.
 * @param o.nombreIdentidad  el nombre de la ficha de la Agenda, si la hay
 * @returns {{ categoria: string|null, lado, confianza: 'alta'|'media'|'baja',
 *             motivo, pregunta, opciones, señales }}
 */
export function decidirLado(familia, mov = {}, { comprobantes = [], base = null, nombreIdentidad = '' } = {}) {
  const d = DIVISIONES[familia]
  if (!d) return null
  const opciones = Object.entries(d.lados).map(([id, l]) => ({ lado: id, categoria: l.categoria, label: l.label }))
  const items = Array.isArray(mov.items) ? mov.items.map(i => i?.descripcion || '').join(' ') : ''
  const texto = plano(`${mov.concepto || ''} ${items}`)
  const nombre = nombreDeContraparte(mov)
  const senales = []
  const resultado = (lado, confianza, motivo) => ({
    categoria: lado ? d.lados[lado].categoria : null, lado, confianza, motivo,
    pregunta: lado && confianza !== 'baja' ? null : d.pregunta, opciones, senales,
  })

  // 1. El concepto: lo que escribiste sobre ESTE movimiento.
  const enTexto = Object.entries(d.lados).filter(([, l]) => l.re.test(texto)).map(([id]) => id)
  if (enTexto.length === 1) {
    const l = enTexto[0]
    senales.push({ lado: l, de: 'concepto' })
    return resultado(l, 'alta', `El concepto lo dice: ${d.lados[l].corto.toLowerCase() === 'hogar' ? 'fue para la casa' : 'fue para el trabajo'}.`)
  }
  if (enTexto.length > 1) {
    return resultado(null, 'baja', 'El concepto nombra la casa y el trabajo a la vez: elegí vos.')
  }

  // 2. El historial con la MISMA contraparte (lo que ya confirmaste).
  const clave = claveComercio(nombre)
  const votos = {}
  if (clave || mov.entidad_id) {
    for (const c of comprobantes || []) {
      if (!c || c.id === mov.id) continue
      const lado = ladoDe(d, c.categoria)
      if (!lado) continue
      const mismo = (mov.entidad_id && c.entidad_id === mov.entidad_id)
        || (clave && claveComercio(nombreDeContraparte(c)) === clave)
      if (mismo) votos[lado] = (votos[lado] || 0) + 1
    }
  }
  const total = Object.values(votos).reduce((s, n) => s + n, 0)
  const [ganador, veces] = Object.entries(votos).sort((a, b) => b[1] - a[1])[0] || []
  const porHistorial = ganador && total >= 2 && veces / total >= 0.75 ? ganador : null
  if (porHistorial) senales.push({ lado: porHistorial, de: 'historial', veces, total })

  // 3. La categoría que ya traía (ficha, historial del comercio, IA), si es un lado.
  const porBase = ladoDe(d, base)
  if (porBase) senales.push({ lado: porBase, de: 'base' })

  // 4. Pista de contexto laboral en un nombre.
  const nombres = plano(`${nombre} ${nombreIdentidad || ''} ${mov.concepto || ''}`)
  const porLaboral = d.laboral && d.laboral.test(nombres) ? 'trabajo' : null
  if (porLaboral) senales.push({ lado: 'trabajo', de: 'laboral' })

  const lados = [...new Set(senales.map(s => s.lado))]
  if (lados.length === 1) {
    const l = lados[0]
    const s = senales[0]
    const motivo = s.de === 'historial'
      ? `🧠 Por tu historial: con ${nombre || 'esta contraparte'} la marcaste ${d.lados[l].corto} ${veces} de ${total} veces.`
      : s.de === 'laboral'
        ? 'Está asociado a tu contexto laboral (MPF). Es una pista, no una regla: si fue para la casa, cambialo.'
        : `Así está guardado para ${nombre || 'este comercio'}.`
    return resultado(l, 'media', motivo)
  }
  if (lados.length > 1) {
    return resultado(null, 'baja', 'Las pistas no coinciden (tu historial dice una cosa y el contexto otra): elegí vos.')
  }
  return resultado(null, 'baja', 'No hay con qué saber si fue para la casa o para el trabajo.')
}

/**
 * ¿La categoría que propone alguien (ficha, historial, IA) hay que pasarla por
 * el decisor? Devuelve la categoría final, o null si hay que preguntar.
 * Una categoría que no es de ninguna familia pasa igual.
 */
export function categoriaConContexto(categoria, mov, ctx = {}) {
  const fam = familiaDe(categoria)
  if (!fam) return { categoria, decision: null }
  const decision = decidirLado(fam, mov, { ...ctx, base: categoria })
  return { categoria: decision.categoria, decision }
}

/**
 * 🥖 LA MIGRACIÓN: los movimientos que siguen en la categoría histórica,
 * agrupados por lo que dice la evidencia. NO escribe nada.
 *
 * El historial que se usa es solo lo YA confirmado en los lados nuevos: a
 * medida que movés, los dudosos de la misma contraparte se aclaran.
 */
export function migracionDe(familia, comprobantes = [], { nombreIdentidad = () => '' } = {}) {
  const d = DIVISIONES[familia]
  if (!d) return null
  const pendientes = (comprobantes || []).filter(c => c?.categoria === familia)
  const grupos = { hogar: [], trabajo: [], dudosos: [] }
  for (const c of pendientes) {
    const r = decidirLado(familia, c, { comprobantes, nombreIdentidad: nombreIdentidad(c) })
    const fila = { mov: c, decision: r }
    if (r.categoria && r.lado) grupos[r.lado].push(fila)
    else grupos.dudosos.push(fila)
  }
  const porFecha = (a, b) => String(b.mov.fecha || '').localeCompare(String(a.mov.fecha || ''))
  Object.values(grupos).forEach(g => g.sort(porFecha))
  return { familia, nombre: d.nombre, total: pendientes.length, grupos, lados: d.lados }
}
