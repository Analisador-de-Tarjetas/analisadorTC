// src/utils/informes/alcance.js
//
// v2.515.0: EL PERÍODO DEL INFORME.
//
// Todo lo demás cuelga de acá: qué movimientos entran, contra qué se compara,
// qué dice la portada. Por eso el período no es un par de fechas sueltas sino
// un objeto con nombre: el informe tiene que poder decir "Septiembre 2026" y
// "del 01/09 al 30/09" sin que nadie los vuelva a calcular.
//
// ⚠️ Fechas como strings 'YYYY-MM-DD' y comparadas como strings. Pasarlas por
// `new Date()` para restarlas es el bug de UTC que ya nos costó dos versiones:
// `new Date('2026-09-01') < new Date('2026-09-01T00:00-03:00')` da true en
// Buenos Aires y el primer día del mes se caía del informe.
import { hoyISO, sumarDias, sumarMeses, diasEntre, labelMes, fechaAR } from '../fechas'

const iso = (v) => String(v || '')
const finDeMes = (mesKey) => {
  const [y, m] = mesKey.split('-').map(Number)
  return `${mesKey}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}
const inicioDeMes = (mesKey) => `${mesKey}-01`

/**
 * El lunes de la semana de `fecha`. La semana argentina arranca el lunes: con
 * el domingo como primer día, "esta semana" un lunes a la mañana devolvía el
 * día anterior y el informe salía con un día de datos.
 */
export function lunesDe(fecha) {
  const f = iso(fecha)
  const [y, m, d] = f.split('-').map(Number)
  const dow = new Date(y, m - 1, d).getDay()   // 0 domingo … 6 sábado
  return sumarDias(f, -((dow + 6) % 7))
}

// v2.515.0: los períodos que ofrece la pantalla. `dias`/`meses` es lo que
// mide el período hacia atrás; `id` es lo que se guarda.
export const PERIODOS = [
  { id: 'hoy',           label: 'Hoy' },
  { id: 'ayer',          label: 'Ayer' },
  { id: 'semana',        label: 'Esta semana' },
  { id: 'semana_pasada', label: 'Semana pasada' },
  { id: 'mes',           label: 'Este mes' },
  { id: 'mes_anterior',  label: 'Mes anterior' },
  { id: 'tres_meses',    label: 'Últimos 3 meses' },
  { id: 'seis_meses',    label: 'Últimos 6 meses' },
  { id: 'anio',          label: 'Este año' },
  { id: 'personalizado', label: 'Personalizado' },
]

const PERIODO_POR_DEFECTO = 'mes'
// Cuántos meses mide cada período de meses: lo que se corre para compararlo
const MESES_DEL_PERIODO = { tres_meses: 3, seis_meses: 6, anio: 12 }

/**
 * Arma el alcance de un informe.
 *
 * @param id     uno de PERIODOS
 * @param o.desde / o.hasta   solo para 'personalizado'
 * @param o.hoy  'YYYY-MM-DD' — se pasa siempre en los tests; en la app, hoy
 * @returns { id, label, desde, hasta, dias, mesKey|null, detalle,
 *            corte, enCurso, diasCorte }
 *
 * v2.937.0: `corte` es hasta dónde llegan los datos (hoy, si el período no
 * terminó). `enCurso` dice que el período sigue abierto: ahí la comparación es
 * contra el MISMO TRAMO del anterior (`alcanceAnterior`), y el gasto por día se
 * divide por los días que pasaron (`diasCorte`), no por los del mes entero.
 */
export function alcanceDe(id = PERIODO_POR_DEFECTO, { desde = '', hasta = '', hoy = null } = {}) {
  const h = iso(hoy) || hoyISO()
  const mes = h.slice(0, 7)
  const armar = (d, x, label, mesKey = null) => {
    const enCurso = d <= h && x > h
    const corte = enCurso ? h : x
    return {
      id, label, desde: d, hasta: x, mesKey,
      dias: diasEntre(d, x) + 1,
      detalle: d === x ? fechaAR(d) : `del ${fechaAR(d)} al ${fechaAR(x)}`,
      corte, enCurso, diasCorte: diasEntre(d, corte) + 1,
      ...(MESES_DEL_PERIODO[id] ? { meses: MESES_DEL_PERIODO[id] } : {}),
    }
  }

  switch (id) {
    case 'hoy':   return armar(h, h, 'Hoy')
    case 'ayer': {
      const a = sumarDias(h, -1)
      return armar(a, a, 'Ayer')
    }
    case 'semana':
      // v2.937.0: hasta el domingo, con corte hoy: así la semana sabe que sigue
      // abierta y se compara contra el mismo tramo de la anterior.
      return armar(lunesDe(h), sumarDias(lunesDe(h), 6), 'Esta semana')
    case 'semana_pasada': {
      const lun = sumarDias(lunesDe(h), -7)
      return armar(lun, sumarDias(lun, 6), 'Semana pasada')
    }
    case 'mes':
      return armar(inicioDeMes(mes), finDeMes(mes), labelMes(mes), mes)
    case 'mes_anterior': {
      const m = sumarMeses(mes, -1)
      return armar(inicioDeMes(m), finDeMes(m), labelMes(m), m)
    }
    case 'tres_meses': {
      const m = sumarMeses(mes, -2)
      return armar(inicioDeMes(m), finDeMes(mes), 'Últimos 3 meses')
    }
    case 'seis_meses': {
      const m = sumarMeses(mes, -5)
      return armar(inicioDeMes(m), finDeMes(mes), 'Últimos 6 meses')
    }
    case 'anio':
      return armar(`${h.slice(0, 4)}-01-01`, finDeMes(mes), h.slice(0, 4))
    case 'personalizado': {
      // Al revés se ordenan solos: pedirle al usuario que se acuerde de cuál va
      // primero es pedirle que haga de validador.
      const d = iso(desde) || h, x = iso(hasta) || h
      const [a, b] = d <= x ? [d, x] : [x, d]
      return armar(a, b, 'Personalizado')
    }
    default:
      return alcanceDe(PERIODO_POR_DEFECTO, { hoy: h })
  }
}

/**
 * El período INMEDIATAMENTE ANTERIOR, del mismo tamaño. Es contra el que se
 * comparan los aumentos y las bajas.
 *
 * Los meses se corren por MES, no por cantidad de días: comparar septiembre
 * (30 días) contra "los 30 días anteriores" mete el 31 de agosto adentro y
 * saca el 1º, y el número deja de ser "el mes pasado".
 *
 * ⚠️ v2.937.0: un período EN CURSO se compara contra el MISMO TRAMO del
 * anterior (1–24 de octubre contra 1–24 de septiembre), la regla de toda la app
 * (`avanceDelMes`). Contra el mes anterior entero, el día 10 todo "bajaba
 * 60%". El período anterior entero viaja aparte en `entero`, como dato
 * secundario.
 */
export function alcanceAnterior(alcance) {
  if (!alcance?.desde) return null
  const entero = anteriorEntero(alcance)
  if (!alcance.enCurso || !alcance.corte) return entero
  const tramo = (d, x) => {
    const a = alcanceDe('personalizado', { desde: d, hasta: x, hoy: x })
    return { ...a, parcial: true, entero,
             label: `${entero.label}, ${a.detalle}`, ...(entero.mesKey ? { mesKey: entero.mesKey } : {}) }
  }
  const { desde, corte } = alcance
  if (alcance.mesKey) return tramo(sumarMeses(desde, -1), sumarMeses(corte, -1))
  if (alcance.id === 'semana') return tramo(sumarDias(desde, -7), sumarDias(corte, -7))
  if (alcance.meses) {
    return tramo(sumarMeses(desde, -alcance.meses), sumarMeses(corte, -alcance.meses))
  }
  const dias = diasEntre(desde, corte) + 1
  const hasta = sumarDias(desde, -1)
  return tramo(sumarDias(hasta, -(dias - 1)), hasta)
}

/** El período anterior completo, sin cortar. */
function anteriorEntero(alcance) {
  if (alcance.mesKey) {
    const m = sumarMeses(alcance.mesKey, -1)
    // v2.516.0: con su NOMBRE. Sin esto la columna de comparación del informe
    // decía "Personalizado" —el label que trae el período a medida— en vez de
    // "Agosto 2026". Se vio mirando el PDF: la tabla comparaba contra algo que
    // no decía qué era.
    return { ...alcanceDe('personalizado', { desde: inicioDeMes(m), hasta: finDeMes(m) }),
             label: labelMes(m), mesKey: m }
  }
  if (alcance.id === 'anio') {
    const y = Number(alcance.desde.slice(0, 4)) - 1
    return { ...alcanceDe('personalizado', { desde: `${y}-01-01`, hasta: sumarMeses(alcance.hasta, -12) }),
             label: String(y) }
  }
  if (alcance.meses) {
    return { ...alcanceDe('personalizado', {
      desde: sumarMeses(alcance.desde, -alcance.meses), hasta: sumarDias(alcance.desde, -1) }),
             label: `Los ${alcance.meses} meses anteriores` }
  }
  const dias = alcance.dias || (diasEntre(alcance.desde, alcance.hasta) + 1)
  const hasta = sumarDias(alcance.desde, -1)
  return { ...alcanceDe('personalizado', { desde: sumarDias(hasta, -(dias - 1)), hasta }),
           label: alcance.id === 'semana' || alcance.id === 'semana_pasada' ? 'Semana anterior' : 'Período anterior' }
}

/** El mismo período, un año antes. Para "septiembre contra septiembre pasado". */
export function alcanceHaceUnAnio(alcance) {
  if (!alcance?.desde) return null
  const correr = (f) => `${Number(f.slice(0, 4)) - 1}${f.slice(4)}`
  return { ...alcanceDe('personalizado', { desde: correr(alcance.desde), hasta: correr(alcance.hasta) }),
           label: 'Un año antes' }
}

/** ¿Esta fecha cae adentro? Comparación de strings: ver el aviso de arriba. */
export const enAlcance = (fecha, alcance) => {
  const f = iso(fecha).slice(0, 10)
  return !!f && !!alcance && f >= alcance.desde && f <= alcance.hasta
}
