// src/utils/comparacionTopes.js
//
// v2.885.0: LO GASTADO DE CADA TOPE, MES A MES.
//
// "Que en Topes ponga la misma comparación con los meses anteriores y el
// gráfico de barritas. Y al cargar un gasto, más chiquito: este mes gastaste
// tanto y el mes pasado tanto otro."
//
// ⚠️ No es otra cuenta de "gastado": cada mes sale de `gastadoDelMes`, la
// misma función que dibuja la barra del tope y que usa `<ImpactoDelGasto>`.
// Si la serie sumara distinto, la barra diría $194.000 y su última barrita
// otro número.
//
// ⚠️ El mes en curso se compara AL MISMO DÍA (la regla de toda la app,
// `avanceDelMes`): el 17 de octubre contra el 1–17 de septiembre. El mes
// anterior entero va aparte (`mesEnteroAnterior`), para decirlo al lado.
import { gastadoDelMes } from './impacto'
import { categoriasPorMes } from './informes/bloquesMes'
import { avanceDelMes } from './comparacionMensual'
import { sumarMesesKey } from './fechasMes'

const FAMILIAS = { bloque: 'porBloque', categoria: 'porCategoria', finalidad: 'porFinalidad' }

/** La clave de una fila de la serie: familia + id ('categoria:comida'). */
export const claveDeTope = (familia, id) => `${familia}:${id}`

const diaDe = (c) => Number(String(c?.fecha_real || c?.fecha || '').slice(8, 10)) || 0

/** Los tres mapas de `gastadoDelMes` aplanados en una sola tabla con claves de familia. */
function aplanar(g) {
  const out = {}
  for (const [fam, campo] of Object.entries(FAMILIAS)) {
    for (const [id, v] of Object.entries(g?.[campo] || {})) out[claveDeTope(fam, id)] = Number(v) || 0
  }
  return out
}

/**
 * @param o.hasta      el mes que se mira ('YYYY-MM')
 * @param o.meses      cuántos meses (contando el último)
 * @param o.hoy        para saber si `hasta` está en curso (inyectable en las pruebas)
 * @param o.excluirId  al editar un movimiento, sacarlo (ya está contado)
 * @returns lo de `categoriasPorMes`: `{ filas, anterior, alDia, … }`, una fila
 *          por `claveDeTope`. Solo vienen las que tuvieron gasto en la serie.
 */
export function serieDeTopes({
  comprobantes = [], categorias = [], bloquesCategoria = null,
  hasta = '', meses = 6, hoy = new Date(), excluirId = '',
} = {}) {
  if (!hasta) return null
  const { enCurso, dia } = avanceDelMes(hasta, hoy)
  const alDia = enCurso ? dia : null
  const base = { categorias, bloquesCategoria, excluirId }
  const cortados = alDia ? (comprobantes || []).filter(c => diaDe(c) <= alDia) : comprobantes

  const cache = {}, cacheEntero = {}
  // El mes que se mira va ENTERO (lo cargado con fecha adelante también): así
  // su barrita es exactamente la barra del tope. Los anteriores, al mismo día.
  const deMes = (mk) => {
    if (mk === hasta) return enteroDe(mk)
    if (!cache[mk]) cache[mk] = aplanar(gastadoDelMes({ ...base, comprobantes: cortados, mes: mk }))
    return cache[mk]
  }
  const enteroDe = (mk) => {
    if (!cacheEntero[mk]) cacheEntero[mk] = aplanar(gastadoDelMes({ ...base, comprobantes, mes: mk }))
    return cacheEntero[mk]
  }

  const claves = new Set()
  for (let i = 0; i < meses; i++) Object.keys(deMes(sumarMesesKey(hasta, -i))).forEach(k => claves.add(k))
  return categoriasPorMes({
    porCategoriaDeMes: deMes,
    categorias: [...claves].map(k => ({ value: k, label: k })),
    hasta, meses, alDia,
    completoDeMes: alDia ? enteroDe : null,
  })
}

/** La fila de una entidad, o null si no hay contra qué comparar. */
export function filaDeTope(serie, familia, id) {
  if (!serie?.anterior || !id) return null
  return serie.filas.find(f => f.id === claveDeTope(familia, id)) || null
}

/**
 * Lo que dice la comparación chica al cargar un gasto, para una dimensión:
 * cuánto va este mes (sin el gasto que se carga), cuánto fue el anterior al
 * mismo día, el anterior entero y cuánto queda con este.
 */
export function lineaAlCargar(fila, { importe = 0 } = {}) {
  if (!fila?.porMes?.length) return null
  const ult = fila.porMes[fila.porMes.length - 1]
  const ant = fila.porMes.length > 1 ? fila.porMes[fila.porMes.length - 2] : null
  return {
    actual: ult.gastado,
    conEste: Math.round((ult.gastado + Math.max(0, Number(importe) || 0)) * 100) / 100,
    anterior: ant ? ant.gastado : null,
    anteriorEntero: fila.mesEnteroAnterior ?? null,
    variacion: fila.comparacion,
  }
}
