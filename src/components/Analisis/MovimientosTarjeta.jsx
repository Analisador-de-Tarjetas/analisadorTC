// src/components/Analisis/MovimientosTarjeta.jsx
// v2.120.0: pestaña "Movimientos" dentro de Tarjeta. Es el mismo Movimientos de
// siempre (barra de meses, modal único de filtros, tabla desktop / cards mobile,
// mismo detalle y editor) pero acotado a TODO lo que toca una tarjeta de crédito:
// consumos, pagos de resumen, ajustes/FLEX e importados de resumen.
//
// A diferencia de History/HistoryPage NO hace fetch propio: se cuelga de los
// comprobantes que ya tiene DirectorioContext (igual que TarjetasSuite), así no
// duplicamos la carga ni el estado del hogar (posición de caja, cierres,
// conciliación) que acá no aplica.

import { useState, useMemo, Fragment } from 'react'
// Analisador: sin Link (no hay pantalla de movimientos generales)
import { useHogar }      from '../../context/HogarContext'
import { useAuth }       from '../../context/AuthContext'
import { useCategorias } from '../../context/CategoriasContext'
import { useCuentas }    from '../../context/CuentasContext'
import { useCierres }    from '../../context/CierresContext'
import { useServicios }  from '../../context/ServiciosContext' // v2.524.0
import { useDirectorio } from '../../context/DirectorioContext'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { eliminarComprobante, actualizarComprobante } from '../../services/comprobantesService'
import { formatMonto }   from '../../utils/dinero'
import { calcularCuota, labelTipoComprobante, varianteComprobante } from '../../utils/tiposComprobante'
import { esPagoResumen } from '../../utils/flujo'
import { hoyMesKey, sumarMesesKey, mesLabelKey, MESES_CORTOS } from '../../utils/fechasMes'
import SwipeableRow      from '../UI/SwipeableRow'
import BarraMeses        from '../UI/BarraMeses'
import IconoTipo         from '../UI/IconoTipo'
import ComprobanteModal  from '../History/ComprobanteModal'
import ModalElegirDia    from '../History/ModalElegirDia' // v2.892.0
import ModalEditarComprobante from '../History/ModalEditarComprobante'
import SelectCategoria from '../Categorias/SelectCategoria' // v2.250.0
import { agruparCategorias } from '../../data/gruposCategoria' // v2.266.0
import { ESTILOS_PLAN, colorDePlan, cuotasDelGasto, nombreEfectivo } from '../../utils/tarjetas'
import { composicionDelImpacto } from '../../utils/composicionTarjeta' // v2.712.0
import { revisarMovimiento, movimientosIncoherentes, totalIncoherente,
         arregloDe } from '../../utils/coherencia' // v2.526.0 · v2.527.0
import { ModalGastoTarjeta } from './ModalesGasto' // v2.524.0: cargar lo que faltó
import { avisar, confirmar } from '../UI/Dialogos' // v2.456.0
import { CLASES_TARJETA, CLASE_CREDITO, claseBaseTarjeta, esCreditoTarjeta as esCreditoDeTarjeta } from '../../utils/consumosTarjeta' // v2.862.0
import { cuotasPorPlan, seriesDelImpacto, tablaDelImpacto } from '../../utils/tablaTarjeta' // v2.884.0
import ModalDetallePlan from './tarjetas/ModalDetallePlan' // v2.884.0
import TablaImpactoTarjeta from './tarjetas/TablaImpactoTarjeta' // v2.884.0

// ─── v2.710.0: QUÉ ES CADA MOVIMIENTO — una clase, y una sola ───
// v2.862.0: la definición vive en `utils/consumosTarjeta.js`, la MISMA que lee
// 📊 Evolución de Un Pago para el grupo "1 pago / contado".
const CLASES = CLASES_TARJETA
const claseBase = claseBaseTarjeta

// v2.710.0: "1 pago" a secas se confundía con "pago de tarjeta"
const ESPECIALES = { recarga: '💵 Recargas', flex: '🟣 Pago FLEX', refi: '🔴 Refinanciaciones', cargo: '💸 Intereses y cargos' }
const labelPlan = (n) => ESPECIALES[n] || (n === 1 ? '🛒 1 pago / contado' : `${n} cuotas`)
const estiloPlan = (n) => n === 'recarga' ? ESTILOS_PLAN.blue : n === 'flex' ? ESTILOS_PLAN.fuchsia
  : n === 'refi' ? ESTILOS_PLAN.red
  : n === 'cargo' ? ESTILOS_PLAN.rose : (ESTILOS_PLAN[colorDePlan(n)] || ESTILOS_PLAN.slate)

// v2.710.0: rangos de monto rápidos
const RANGOS_MONTO = [
  { id: 'r1', label: 'Hasta $100.000',          min: null,    max: 100000 },
  { id: 'r2', label: '$100.000 – $500.000',     min: 100000,  max: 500000 },
  { id: 'r3', label: '$500.000 – $1.000.000',   min: 500000,  max: 1000000 },
  { id: 'r4', label: 'Más de $1.000.000',       min: 1000000, max: null },
]

// v2.125.0: encabezado de día para separar los movimientos por jornada.
// v2.128.0: solo día + número (el mes ya está en la barra de arriba); se agrega
// el mes únicamente cuando se ven varios meses juntos.
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const MESES_ABR = MESES_CORTOS
const labelDia = (iso, conMes = false) => {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return 'Sin fecha'
  const dt = new Date(y, m - 1, d)
  return `${DIAS_SEM[dt.getDay()]} ${d}${conMes ? ` de ${MESES_ABR[m - 1]}` : ''}`
}

// v2.368.0 · v2.884.0: el detalle flotante de un tile vive en
// `tarjetas/ModalDetallePlan.jsx` (con sus barritas de mes a mes).

export default function MovimientosTarjeta() {
  const { hogar } = useHogar()
  const { user }  = useAuth()
  const { categorias } = useCategorias()
  const { cuentas, revertirComprobante, aplicarComprobante } = useCuentas()
  const { confirmarEdicion } = useCierres()
  const { servicios } = useServicios() || {}
  const dir = useDirectorio()
  const { oculto } = useOcultarSaldos()
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)

  const comprobantes = dir?.comprobantes || []
  const recargar     = dir?.recargar
  const tarjetas     = cuentas.filter(c => c.tipo === 'tarjeta_credito')
  const tarjetaIds   = useMemo(() => new Set(tarjetas.map(t => t.id)), [tarjetas])
  const cierrePorTarjeta = useMemo(
    // v2.332.0: la tarjeta entera — cuotasDelGasto usa sus cierres y sus resúmenes cerrados
    () => Object.fromEntries(tarjetas.map(t => [t.id, t])), [tarjetas])
  // v2.266.0: los chips del filtro se muestran agrupados por bloque
  // v2.460.0: con los bloques del hogar, que ahora incluyen los propios
  const bloquesCategoria = useMemo(
    () => agruparCategorias(categorias, undefined, undefined, hogar?.bloquesCategoria),
    [categorias, hogar?.bloquesCategoria])

  // v2.524.0: cargar un movimiento que faltaba, sin salir de acá.
  // `null` = cerrado · un objeto = el modal abierto con esa tarjeta.
  const [cargando, setCargando] = useState(null)
  const [eligiendoTarjeta, setEligiendoTarjeta] = useState(false)
  const [detalleTile, setDetalleTile] = useState(null)   // v2.368.0: el panel flotante del tile
  const [selected,   setSelected  ] = useState(null)
  const [editing,    setEditing   ] = useState(null)
  const [mesOffset,  setMesOffset ] = useState(0)
  const [verTodosMeses, setVerTodosMeses] = useState(false)
  const [filtroDia,  setFiltroDia ] = useState(null)
  const [verDia,     setVerDia    ] = useState(false)   // v2.892.0: el calendario para elegir el día
  const [showFiltros, setShowFiltros] = useState(false)
  const [verCuotas,  setVerCuotas ] = useState(false) // modal de estadísticas de cuotas
  const [chipTarjeta, setChipTarjeta] = useState(null)
  const [chipClase,   setChipClase  ] = useState(null)
  const [chipCategoria, setChipCategoria] = useState(null)
  const [chipPlan,    setChipPlan   ] = useState(null) // n de cuotas
  const [chipGrupo,   setChipGrupo  ] = useState(null) // v2.276.0: 'cargo' | 'pago' | 'credito'
  const [chipEspecial, setChipEspecial] = useState(null) // 'importados' | 'manuales' | 'cuotas' | 'unpago' | 'sinresumen'
  const [busqueda,    setBusqueda   ] = useState('')
  // v2.710.0: monto y rango de fechas
  const [montoMin, setMontoMin] = useState('')
  const [montoMax, setMontoMax] = useState('')
  const [fechaDesde, setFechaDesde] = useState('')
  const [fechaHasta, setFechaHasta] = useState('')
  // ─── v2.711.0: EL TILE ELEGIDO manda sobre la lista ───
  // Un tile cuenta las cuotas que VENCEN este mes, y esas vienen de compras de
  // meses anteriores: filtrar por fecha de compra mostraba otros movimientos
  // que los del tile. Con esto la lista es exactamente lo que suma el tile.
  // { key, label, ids: Set, total, cant }
  const [tile, setTile] = useState(null)

  const mesKey = sumarMesesKey(hoyMesKey(), mesOffset)

  // v2.524.0: CARGAR LO QUE FALTÓ.
  //
  // Uno se da cuenta de que le faltan movimientos JUSTO acá, punteando la lista
  // contra el resumen de papel. Hasta ahora había que irse a la solapa de la
  // tarjeta a buscar el botón, y volver.
  //
  // La fecha arranca dentro del mes que estás mirando, no en hoy: si estás
  // revisando agosto, lo que te falta es de agosto.
  const abrirCarga = (tarjeta) => {
    const hoy = new Date()
    const esteMes = hoyMesKey()
    const fecha = (verTodosMeses || mesKey === esteMes)
      ? `${esteMes}-${String(hoy.getDate()).padStart(2, '0')}`
      : `${mesKey}-01`
    setEligiendoTarjeta(false)
    setCargando({ tarjeta, inicial: { fecha } })
  }
  // Con una sola tarjeta no hay nada que preguntar; con el filtro puesto en una,
  // tampoco. Recién con varias sin filtrar hace falta elegir.
  const tarjetaObvia = tarjetas.length === 1
    ? tarjetas[0]
    : (chipTarjeta ? tarjetas.find(t => t.id === chipTarjeta) : null)

  // ─── Base: todo lo que toca una tarjeta de crédito ───
  const deTarjetas = useMemo(() => comprobantes.filter(c =>
    tarjetaIds.has(c.cuenta_origen_id) || tarjetaIds.has(c.cuenta_destino_id)
  ), [comprobantes, tarjetaIds])

  // La tarjeta "dueña" del movimiento (el consumo sale de la tarjeta; el pago de
  // resumen va hacia la tarjeta).
  const tarjetaDe = (c) => tarjetaIds.has(c.cuenta_origen_id) ? c.cuenta_origen_id : c.cuenta_destino_id

  // v2.276.0: plata que ACREDITA la tarjeta sin ser un pago de resumen: los
  // reintegros que el banco descuenta del resumen y el capital refinanciado de
  // un Pago FLEX. No son consumos ni pagos, y estaban cayendo en "1 pago".
  const esCreditoTarjeta = (c) => esCreditoDeTarjeta(c, tarjetaIds)

  // v2.710.0: una sola clase por movimiento (ver CLASES)
  const claseDe = (c) => {
    if (esPagoResumen(c)) return 'pago'
    if (esCreditoTarjeta(c)) return 'credito'
    return claseBase(c) || 'otro'
  }

  // v2.710.0: con un rango Desde/Hasta manda el rango; si no, el mes de la barra
  const hayRango = !!(fechaDesde || fechaHasta)
  const delMes = useMemo(() => {
    if (hayRango) return deTarjetas.filter(c => {
      const f = String(c.fecha || '')
      return (!fechaDesde || f >= fechaDesde) && (!fechaHasta || f <= fechaHasta)
    })
    return verTodosMeses ? deTarjetas : deTarjetas.filter(c => String(c.fecha || '').slice(0, 7) === mesKey)
  }, [deTarjetas, verTodosMeses, mesKey, hayRango, fechaDesde, fechaHasta])

  // Los filtros que no son "qué es": tarjeta, categoría, monto y búsqueda.
  // Los tiles de planes los respetan; el plan y el tipo son lo que ELIGEN.
  const minN = Number(String(montoMin).replace(/\./g, '').replace(',', '.')) || 0
  const maxN = Number(String(montoMax).replace(/\./g, '').replace(',', '.')) || 0
  const pasaBase = (c) => {
    if (chipTarjeta && tarjetaDe(c) !== chipTarjeta) return false
    if (chipCategoria && (c.categoria || 'otro') !== chipCategoria) return false
    const m = Number(c.monto) || 0
    if (minN > 0 && m < minN) return false
    if (maxN > 0 && m > maxN) return false
    const term = busqueda.trim().toLowerCase()
    if (term) {
      const txt = `${nombreEfectivo(c)} ${c.concepto || ''} ${c.receptor || ''} ${c.notas || ''}`.toLowerCase()
      if (!txt.includes(term)) return false
    }
    return true
  }

  const filtrados = useMemo(() => {
    const base = tile ? deTarjetas.filter(c => tile.ids.has(c.id)) : delMes
    return base.filter(c => {
      if (!tile && filtroDia && c.fecha !== filtroDia) return false
      if (!pasaBase(c)) return false
      if (chipClase && claseDe(c) !== chipClase) return false
      // El plan es de COMPRAS (v2.710.0: tampoco recargas ni FLEX, que tienen su tile)
      if (chipPlan) {
        if (chipPlan === 'flex' || chipPlan === 'refi') { if (claseDe(c) !== chipPlan) return false }
        else if (claseDe(c) !== 'compra' || (Number(c.cuotas) || 1) !== chipPlan) return false
      }
      // Los tiles de lo que no es compra: cargos, recargas, pagos, reintegros
      if (chipGrupo && claseDe(c) !== chipGrupo) return false
      if (chipEspecial === 'importados' && !c.importado_resumen) return false
      if (chipEspecial === 'manuales'   &&  c.importado_resumen) return false
      if (chipEspecial === 'cuotas'     && (Number(c.cuotas) || 1) <= 1) return false
      if (chipEspecial === 'unpago'     && (Number(c.cuotas) || 1) !== 1) return false
      // v2.526.0: los que no impactaron del otro lado
      if (chipEspecial === 'sinresumen' && !revisarMovimiento(c, cuentas)) return false
      return true
    }).sort((a, b) => {
      const fa = `${a.fecha || ''} ${a.hora || '00:00'}`
      const fb = `${b.fecha || ''} ${b.hora || '00:00'}`
      return fb.localeCompare(fa)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delMes, deTarjetas, tile, filtroDia, chipTarjeta, chipClase, chipCategoria, chipPlan, chipGrupo, chipEspecial, busqueda, tarjetaIds, cuentas, minN, maxN])

  // v2.526.0: LOS QUE NO IMPACTARON DEL OTRO LADO.
  //
  // Se cuentan sobre TODO lo de tarjetas, no sobre el mes que estás mirando: el
  // que puntea un resumen necesita saber que hay dos movimientos sueltos aunque
  // sean de julio. Un aviso que solo aparece si estás parado en el mes justo no
  // sirve para lo que se inventó.
  const sinImpactar = useMemo(
    () => movimientosIncoherentes(deTarjetas, cuentas), [deTarjetas, cuentas])

  // v2.527.0: CORREGIRLOS DE UNA.
  //
  // De a uno está bien con dos; con siete es una tarea. Pero sigue siendo una
  // decisión explícita y NO se toma sola: se dice cuántos son, se listan en la
  // confirmación y se aclara qué se asume — que todos se pagaron con la
  // tarjeta. El que se haya pagado desde otra cuenta se arregla aparte.
  const arreglables = useMemo(
    () => sinImpactar.filter(r => r.problema.arreglable), [sinImpactar])
  const [corrigiendoTodos, setCorrigiendoTodos] = useState(false)
  const corregirTodos = async () => {
    const lista = arreglables.slice(0, 8)
      .map(r => `· ${nombreEfectivo(r.comp)} — ${fmt(r.comp.monto, r.comp.moneda)} (${r.comp.fecha})`)
      .join('\n')
    const resto = arreglables.length > 8 ? `\n…y ${arreglables.length - 8} más` : ''
    const ok = await confirmar(
      `Vas a pasar ${arreglables.length} movimiento(s) a "compra con tarjeta de crédito", `
      + `para que entren en el resumen que les corresponde:\n\n${lista}${resto}\n\n`
      + 'Se asume que TODOS se pagaron con la tarjeta. Si alguno salió de otra cuenta, '
      + 'cancelá y corregilo aparte con ✏️.')
    if (!ok) return
    setCorrigiendoTodos(true)
    try {
      for (const r of arreglables) {
        const a = arregloDe(r)
        if (a) await actualizarComprobante(r.comp.id, a.campos)
      }
    } catch (e) {
      console.error('No pude corregirlos:', e)
      avisar('No pude corregir todos. Revisá cuáles quedaron y probá de nuevo.')
    } finally { setCorrigiendoTodos(false) }
  }

  // ─── Estadísticas de cuotas ───
  // Con un mes elegido: las cuotas que VENCEN en ese mes, agrupadas por plan.
  // En "todos los meses": todo lo que queda por vencer de acá en adelante.
  // v2.884.0: la base de los tiles (lo de tarjetas con los filtros que no son
  // "qué es") y los planes de CUALQUIER mes, con la misma cuenta: los tiles, la
  // 📊 Tabla y las barritas de mes a mes leen de acá.
  const baseTiles = useMemo(() => deTarjetas.filter(pasaBase),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deTarjetas, chipTarjeta, chipCategoria, busqueda, minN, maxN, tarjetaIds])
  const opcionesPlan = { claseDe, cierreDe: (c) => cierrePorTarjeta[tarjetaDe(c)] }
  const planesDeMes = useMemo(() => {
    const cache = {}
    return (mk) => {
      if (!cache[mk]) cache[mk] = cuotasPorPlan(baseTiles, { ...opcionesPlan, entra: (q) => q.mesVence === mk })
      return cache[mk]
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseTiles, cierrePorTarjeta])

  const statsCuotas = useMemo(() => {
    const hoyKey = hoyMesKey()
    // v2.710.0: los tiles de planes son SOLO compras. Recargas, intereses y
    // FLEX van a su propio tile: juntos PARTEN el total, no se pisan.
    const planes = verTodosMeses
      ? cuotasPorPlan(baseTiles, { ...opcionesPlan, entra: (q) => q.mesVence >= hoyKey })
      : planesDeMes(mesKey)
    const total = planes.reduce((a, p) => a + p.total, 0)

    // v2.276.0: lo que NO es un consumo, con su propio tile. Antes se colaba en
    // el filtro de "1 pago" porque un pago de resumen no tiene cuotas.
    let pagos = 0, cantPagos = 0, creditos = 0, cantCreditos = 0
    delMes.forEach(c => {
      if (!pasaBase(c)) return
      const m = Number(c.monto) || 0
      if (esPagoResumen(c)) { pagos += m; cantPagos += 1 }
      else if (esCreditoTarjeta(c)) { creditos += m; cantCreditos += 1 }
    })
    // ─── v2.711.0: IMPACTO EN EL RESUMEN = lo que está en los tiles del bloque ───
    // Consumos (compras por plan + FLEX) y costos financieros. La recarga
    // también la cobra el banco, pero es plata que sacaste, no consumo: va con
    // los movimientos de dinero y su monto se dice aparte, para que el total y
    // los tiles sumen exactamente lo mismo.
    // v2.712.0: tres secciones que no se mezclan — compras / financiación / costos
    const consumos = planes.filter(p => typeof p.n === 'number')
    const financiacion = planes.filter(p => p.n === 'flex' || p.n === 'refi')
    const costos   = planes.filter(p => p.n === 'cargo')
    const recarga  = planes.find(p => p.n === 'recarga') || null
    const suma = (l) => Math.round(l.reduce((a, p) => a + p.total, 0) * 100) / 100
    const impacto = suma([...consumos, ...financiacion, ...costos])
    const cantImpacto = [...consumos, ...financiacion, ...costos].reduce((a, p) => a + p.cantidad, 0)
    // La composición sale de la función que va a leer Decidir, con las MISMAS cuotas
    const composicion = composicionDelImpacto(planes.flatMap(p => p.items))
    const idsDe = (l) => new Set(l.map(c => c.id))
    const pagosIds = idsDe(delMes.filter(c => pasaBase(c) && esPagoResumen(c)))
    const creditosIds = idsDe(delMes.filter(c => pasaBase(c) && esCreditoTarjeta(c)))
    return { planes, total, pagos, cantPagos, creditos, cantCreditos,
             consumos, financiacion, costos, recarga, impacto, cantImpacto, composicion, pagosIds, creditosIds }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseTiles, planesDeMes, delMes, cierrePorTarjeta, mesKey, verTodosMeses, chipTarjeta, chipCategoria, busqueda, minN, maxN, tarjetaIds])

  // ─── v2.884.0: 📊 LA TABLA y LA SERIE de cada tile ───
  // Con "todos los meses" no hay un resumen contra el cual comparar.
  const seriesImpacto = useMemo(
    () => (verTodosMeses ? null : seriesDelImpacto(planesDeMes, { hasta: mesKey })),
    [planesDeMes, mesKey, verTodosMeses])
  const tablaImpacto = useMemo(
    () => tablaDelImpacto(statsCuotas.planes, { tarjetaDe, series: seriesImpacto }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [statsCuotas, seriesImpacto, tarjetaIds])
  const [vistaImpacto, setVistaImpacto] = useState(() => {
    try { return localStorage.getItem('tarjeta.movs.vista') === 'tabla' ? 'tabla' : 'tiles' } catch { return 'tiles' }
  })
  const elegirVista = (v) => {
    setVistaImpacto(v)
    try { localStorage.setItem('tarjeta.movs.vista', v) } catch { /* sin almacenamiento */ }
  }
  // Las entradas de un tile en OTRO mes, para las barritas de su detalle
  const deMesDePlan = (n) => (verTodosMeses ? null : (mk) =>
    (planesDeMes(mk).find(p => p.n === n)?.items || []).map(q => ({ comp: q.comp, monto: q.montoCuota })))
  const deMesPorFecha = (cumple) => (verTodosMeses || hayRango ? null : (mk) =>
    baseTiles.filter(c => String(c.fecha || '').slice(0, 7) === mk && cumple(c))
      .map(c => ({ comp: c, monto: Number(c.monto) || 0 })))

  // Totales del listado visible, por clase
  const totales = useMemo(() => {
    const t = {}
    filtrados.forEach(c => {
      const k = claseDe(c)
      if (!t[k]) t[k] = { monto: 0, cant: 0 }
      t[k].monto += Number(c.monto) || 0
      t[k].cant += 1
    })
    return t
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtrados])
  // Orden de lectura: compras primero, después lo que NO es compra
  const CLASES_UI = ['compra', 'recarga', 'pago', 'cargo', 'flex', 'refi', 'ajuste']
    .map(k => CLASES.find(c => c.key === k)).concat(CLASE_CREDITO)
  // v2.710.0: las categorías que aparecen en lo que se está mirando
  const usadas = new Set(delMes.map(c => c.categoria || 'otro'))
  const montoFiltrado = filtrados.reduce((s, c) => s + (Number(c.monto) || 0), 0)

  // v2.125.0: total de cada día, para mostrarlo en la banda separadora
  const totalPorDia = useMemo(() => {
    const acc = {}
    filtrados.forEach(c => {
      const k = c.fecha || ''
      acc[k] = (acc[k] || 0) + (Number(c.monto) || 0)
    })
    return acc
  }, [filtrados])

  // ─── Acciones ───
  const handleEliminar = async (comp) => {
    if (!confirmarEdicion(comp.fecha)) return
    if (!await confirmar(`¿Eliminás el movimiento de ${formatMonto(comp.monto, comp.moneda)}?`)) return
    try {
      await eliminarComprobante(comp.id)
      await revertirComprobante(comp)
      setSelected(null)
      await recargar?.()
    } catch (err) { console.error(err); avisar('Error al eliminar.') }
  }

  const cambiarCategoria = async (comp, categoria) => {
    if (!confirmarEdicion(comp.fecha)) return
    try {
      await actualizarComprobante(comp.id, { categoria })
      await recargar?.()
    } catch (e) { console.error('No pude cambiar la categoría:', e) }
  }

  const labelCategoria = (val) => categorias.find(c => c.value === val)?.label || ''
  const nombreTarjeta  = (id) => {
    const t = tarjetas.find(x => x.id === id)
    return t ? `${t.icono || '💳'} ${t.nombre}` : '—'
  }

  const hayMonto = minN > 0 || maxN > 0
  const cantFiltros = [chipTarjeta, chipClase, chipCategoria, chipPlan, chipGrupo, chipEspecial, filtroDia,
                       busqueda.trim(), hayMonto, hayRango, tile].filter(Boolean).length
  const hayFiltros  = cantFiltros > 0
  const limpiarTodo = () => {
    setChipTarjeta(null); setChipClase(null); setChipCategoria(null)
    setChipPlan(null); setChipGrupo(null); setChipEspecial(null); setFiltroDia(null); setBusqueda('')
    setMontoMin(''); setMontoMax(''); setFechaDesde(''); setFechaHasta(''); setTile(null)
    setShowFiltros(false)
  }
  const nombreClase = (k) => [...CLASES, CLASE_CREDITO].find(c => c.key === k)?.label || k
  const fmtCorto = (n) => `$${Number(n).toLocaleString('es-AR')}`
  const fechaCorta = (iso) => iso ? iso.split('-').reverse().join('/') : '…'

  // v2.710.0: 🔎 lo que está filtrando, cada uno con su ✕
  const activos = [
    chipTarjeta && { id: 'tj', label: nombreTarjeta(chipTarjeta), quitar: () => setChipTarjeta(null) },
    chipClase && { id: 'cl', label: nombreClase(chipClase), quitar: () => setChipClase(null) },
    chipGrupo && { id: 'gr', label: nombreClase(chipGrupo), quitar: () => setChipGrupo(null) },
    chipPlan && { id: 'pl', label: labelPlan(chipPlan), quitar: () => setChipPlan(null) },
    chipCategoria && { id: 'ca', label: labelCategoria(chipCategoria) || chipCategoria, quitar: () => setChipCategoria(null) },
    hayMonto && { id: 'mo', label: minN && maxN ? `${fmtCorto(minN)} – ${fmtCorto(maxN)}` : minN ? `Desde ${fmtCorto(minN)}` : `Hasta ${fmtCorto(maxN)}`,
                  quitar: () => { setMontoMin(''); setMontoMax('') } },
    hayRango && { id: 'fe', label: `📅 ${fechaCorta(fechaDesde)} → ${fechaCorta(fechaHasta)}`,
                  quitar: () => { setFechaDesde(''); setFechaHasta('') } },
    filtroDia && { id: 'di', label: `📅 ${fechaCorta(filtroDia)}`, quitar: () => setFiltroDia(null) },
    chipEspecial && { id: 'es', label: chipEspecial, quitar: () => setChipEspecial(null) },
    busqueda.trim() && { id: 'bu', label: `“${busqueda.trim()}”`, quitar: () => setBusqueda('') },
  ].filter(Boolean)
  // El tile reemplaza los chips de plan/tipo que puso: uno solo, con su nombre
  if (tile) {
    const i = activos.findIndex(f => f.id === 'pl' || f.id === 'gr')
    const chipTile = { id: 'ti', label: tile.label, quitar: () => { setTile(null); setChipPlan(null); setChipGrupo(null) } }
    if (i >= 0) activos.splice(i, 1, chipTile); else activos.unshift(chipTile)
  }

  // v2.710.0: 💡 una frase que dice qué se está mirando
  const claseVista = chipClase || chipGrupo
  const lectura = (() => {
    const n = filtrados.length
    const monto = fmt(montoFiltrado)
    // v2.711.0: con un tile, lo que vale es lo que ese tile impacta en el mes
    if (tile) return `💡 Estás viendo ${n} ${n === 1 ? 'movimiento' : 'movimientos'}${chipTarjeta ? ` de ${nombreTarjeta(chipTarjeta)}` : ''} por ${fmt(tile.total)}${tile.deCuotas ? ' (lo que impacta este mes)' : ''}.`
    const dondeTj = chipTarjeta ? ` de ${nombreTarjeta(chipTarjeta)}` : ''
    if (claseVista === 'recarga') return `💡 ${n} ${n === 1 ? 'recarga' : 'recargas'}${dondeTj} por ${monto}: plata que sacaste con la tarjeta y que vas a pagar en el resumen.`
    if (claseVista === 'pago') return `💡 ${n} ${n === 1 ? 'pago' : 'pagos'} de resumen${dondeTj} por ${monto}: plata que fue a cancelar la tarjeta, no un gasto.`
    if (claseVista === 'cargo') return `💡 ${n} ${n === 1 ? 'cargo' : 'cargos'} del banco${dondeTj} por ${monto}: lo que te cuesta la tarjeta.`
    return `💡 Estás viendo ${n} ${n === 1 ? 'movimiento' : 'movimientos'}${dondeTj} por ${monto}.`
  })()

  // v2.710.0: la cuota que viene de una compra en cuotas (1/12, 2/12…)
  const cuotaActual = (c) => {
    const n = Number(c.cuotas) || 1
    if (n <= 1) return null
    const hoy = hoyMesKey()
    const q = cuotasDelGasto(c, cierrePorTarjeta[tarjetaDe(c)]).find(x => x.mesVence >= hoy)
    return q ? `${q.k}/${q.n}` : 'terminada'
  }

  if (tarjetas.length === 0) {
    return (
      <div className="card p-12 text-center">
        <div className="text-4xl mb-3">💳</div>
        <p className="text-cuerpo text-gray-500">Creá una tarjeta de crédito para ver sus movimientos acá.</p>
      </div>
    )
  }

  return (
    <div className="animate-fade-in space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-titulo font-semibold text-gray-900">🧾 Movimientos de tarjeta</h3>
          <p className="text-aux text-gray-500 mt-0.5">
            {filtrados.length} de {delMes.length} movimiento{delMes.length !== 1 ? 's' : ''}
            {hayFiltros && <span className="ml-1 text-brand-600 font-medium">· filtrado</span>}
            {hayRango && <span className="ml-1 text-gray-500">· por rango de fechas</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Analisador: sin "💰 Generales →": acá no hay movimientos de cuentas del hogar */}
          <button onClick={() => setShowFiltros(true)}
                  className={`btn-secondary text-aux ${hayFiltros ? 'border-brand-300 text-brand-600' : ''}`}>
            🔍 Filtros {cantFiltros > 0 && `(${cantFiltros})`}
          </button>
          {/* v2.524.0: cargar un consumo que faltaba, desde donde te diste cuenta */}
          <button onClick={() => tarjetaObvia ? abrirCarga(tarjetaObvia) : setEligiendoTarjeta(true)}
                  className="btn-primary text-aux whitespace-nowrap"
                  title="Cargar un consumo que faltaba">
            ➕ Agregar
          </button>
        </div>
      </div>

      {/* ─── v2.526.0: LOS QUE NO IMPACTARON DEL OTRO LADO ───
          Estaban cargados, estaban en esta lista y restaban del saldo de la
          tarjeta, pero no entraban en ningún resumen. Punteando contra el papel
          del banco faltaba plata y no había forma de saber por qué. */}
      {sinImpactar.length > 0 && chipEspecial !== 'sinresumen' && (
        <button onClick={() => { setChipEspecial('sinresumen'); setVerTodosMeses(true); setFiltroDia(null) }}
                className="w-full text-left rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5
                           hover:bg-amber-100 transition-colors">
          <p className="text-aux font-semibold text-amber-900">
            ⚠️ {sinImpactar.length} {sinImpactar.length === 1 ? 'movimiento no impactó' : 'movimientos no impactaron'} en la tarjeta
            {' · '}{fmt(totalIncoherente(sinImpactar))}
          </p>
          <p className="text-nota text-amber-800 leading-relaxed mt-0.5">
            Están cargados y restan del saldo, pero no entran en ningún resumen ni generan cuotas.
            Es lo que hace que al puntear contra el papel del banco falte plata.
            <span className="block font-semibold mt-0.5">Tocá para verlos y corregirlos →</span>
          </p>
        </button>
      )}

      {/* v2.527.0: con el filtro puesto, corregirlos de una */}
      {chipEspecial === 'sinresumen' && arreglables.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
          <button onClick={corregirTodos} disabled={corrigiendoTodos}
                  className="px-3 py-2 rounded-full text-aux font-semibold bg-amber-600 text-white
                             hover:bg-amber-700 disabled:opacity-50">
            {corrigiendoTodos
              ? 'Corrigiendo…'
              : `💳 Corregir ${arreglables.length === 1 ? 'el que falta' : `los ${arreglables.length}`} — todos fueron con la tarjeta`}
          </button>
          <p className="text-nota text-amber-800 leading-relaxed mt-1">
            Los pasa a compra con tarjeta de crédito, sin perder que se pagaron por QR.
            Si alguno salió de otra cuenta, no uses esto: abrilo y cambiale la cuenta.
          </p>
        </div>
      )}

      <BarraMeses
        offset={mesOffset}
        onOffset={(o) => { setMesOffset(o); setVerTodosMeses(false); setFiltroDia(null); setTile(null); setChipPlan(null); setChipGrupo(null) }}
        onCentro={() => { setVerTodosMeses(v => !v); setFiltroDia(null); setTile(null); setChipPlan(null); setChipGrupo(null) }}
        label={verTodosMeses ? '📅 Todos los meses' : mesLabelKey(mesKey)}
        subLabel={verTodosMeses ? 'tocá para volver al mes' : mesOffset === 0 ? 'mes actual · tocá para ver todos' : mesOffset > 0 ? 'mes futuro' : 'mes pasado'}
      />

      {/* ─── v2.710.0: 💳 LA TARJETA, a la vista y sin abrir nada ───
          Recorta TODO lo de abajo: los tiles, los totales y la lista. */}
      {tarjetas.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto scroll-lista -mx-1 px-1 pb-0.5" role="group" aria-label="Tarjeta">
          <button onClick={() => setChipTarjeta(null)} aria-pressed={!chipTarjeta}
                  className={`px-3 py-2 rounded-full text-aux font-semibold whitespace-nowrap transition-colors ${
                    !chipTarjeta ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'}`}>
            💳 Todas
          </button>
          {tarjetas.map(t => (
            <button key={t.id} onClick={() => setChipTarjeta(c => c === t.id ? null : t.id)}
                    aria-pressed={chipTarjeta === t.id}
                    className={`px-3 py-2 rounded-full text-aux font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                      chipTarjeta === t.id ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'}`}>
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: t.color || '#7c3aed' }} />
              {t.nombre}
            </button>
          ))}
        </div>
      )}

      {/* ─── v2.711.0: IMPACTO EN EL RESUMEN ───
          Antes: "Cuotas que caen en…", con recargas, pagos y reintegros en la
          misma grilla — y el total no daba la suma de los tiles. Ahora el
          total es EXACTAMENTE la suma de los tiles de este bloque (consumos +
          costos financieros), y lo que es plata que entra o sale va abajo, en
          "Movimientos de dinero". */}
      <div className="card w-full p-4 bg-gradient-to-br from-slate-700 to-slate-900 text-white border-none">
        <button onClick={() => setVerCuotas(true)} className="w-full flex items-start justify-between gap-3 text-left">
          <div>
            <p className="text-aux uppercase tracking-wide opacity-70">
              {verTodosMeses ? 'Impacto pendiente en los resúmenes (de acá en adelante)' : `Impacto en el resumen — ${mesLabelKey(mesKey)}`}
            </p>
            <p className="text-xl font-bold mt-0.5">{fmt(statsCuotas.impacto)}</p>
            <p className="text-aux opacity-80">
              {statsCuotas.cantImpacto} {statsCuotas.cantImpacto === 1 ? 'movimiento que impacta' : 'movimientos que impactan'} en el resumen
            </p>
            {(chipTarjeta || chipCategoria || hayMonto || busqueda.trim()) && (
              <span className="inline-block mt-1 text-nota font-semibold uppercase tracking-wide bg-white/15 rounded-full px-2 py-0.5">
                Filtrado{chipTarjeta ? `: ${tarjetas.find(t => t.id === chipTarjeta)?.nombre}` : ''}
              </span>
            )}
          </div>
          <span className="text-aux opacity-70 whitespace-nowrap mt-1">ver detalle ›</span>
        </button>
        {/* Qué incluye, armado con lo que HAY */}
        <p className="text-nota opacity-70 mt-1 leading-snug" data-incluye>
          Incluye: {[
            statsCuotas.consumos.length > 0 && 'compras',
            statsCuotas.financiacion.length > 0 && 'financiación / refinanciación',
            statsCuotas.costos.length > 0 && 'costos financieros',
          ].filter(Boolean).join(' + ') || 'nada todavía'}. No incluye recargas, pagos de resumen ni reintegros.
        </p>

        {/* v2.884.0: 🔲 Tiles o 📊 Tabla (como en Servicios); se recuerda por dispositivo */}
        <div className="mt-2 flex justify-end">
          <div className="inline-flex gap-1 p-1 rounded-lg bg-white/10" role="radiogroup" aria-label="Vista del impacto">
            {[['tiles', '🔲 Tiles'], ['tabla', '📊 Tabla']].map(([id, l]) => (
              <button key={id} type="button" role="radio" aria-checked={vistaImpacto === id}
                      onClick={() => elegirVista(id)} data-vista-impacto={id}
                      className={`px-3 py-2 rounded-md text-aux font-semibold transition-colors ${
                        vistaImpacto === id ? 'bg-white text-slate-900' : 'text-white/85 hover:bg-white/10'}`}>
                {l}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const TILE = {
            flex:  { icono: '🟣 Pago FLEX', titulo: '🟣 Pago FLEX', estilo: ESTILOS_PLAN.fuchsia, grad: 'from-fuchsia-500 to-fuchsia-700' },
            refi:  { icono: '🔴 Refinanc.', titulo: '🔴 Refinanciaciones', estilo: ESTILOS_PLAN.red, grad: 'from-red-500 to-red-700' },
            cargo: { icono: '💸 Intereses', titulo: '💸 Intereses y cargos', estilo: ESTILOS_PLAN.rose, grad: 'from-rose-500 to-red-600' },
          }
          const nombre = (n) => TILE[n]?.titulo || (n === 1 ? '🛒 1 pago / contado' : `💳 ${n} cuotas`)
          const elegir = (p) => {
            const esp = typeof p.n === 'string'
            const yaEsta = tile?.key === String(p.n)
            if (yaEsta) { setTile(null); setChipPlan(null); setChipGrupo(null); return }
            if (esp && p.n === 'cargo') { setChipGrupo('cargo'); setChipPlan(null) }
            else { setChipPlan(p.n); setChipGrupo(null) }
            setTile({ key: String(p.n), label: nombre(p.n), ids: new Set(p.items.map(q => q.comp.id)),
                      total: p.total, deCuotas: true })
            setDetalleTile({
              titulo: nombre(p.n),
              subtitulo: `${p.cantidad} ${p.cantidad === 1 ? 'movimiento' : 'movimientos'}`,
              gradiente: TILE[p.n]?.grad || 'from-slate-700 to-slate-900',
              entradas: p.items.map(q => ({ comp: q.comp, monto: q.montoCuota })),
              deMes: deMesDePlan(p.n), hasta: verTodosMeses ? null : mesKey,
            })
          }
          const tileBtn = (p, pie = null) => {
            const esp = typeof p.n === 'string'
            const activo = tile?.key === String(p.n)
            const estilo = esp ? TILE[p.n].estilo : ESTILOS_PLAN[colorDePlan(p.n)]
            return (
              <button key={p.n} onClick={() => elegir(p)} aria-pressed={activo}
                      title={`Ver los movimientos de ${nombre(p.n)}`}
                      className={`aspect-square rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 transition-all ${
                        activo ? 'ring-2 ring-white ' + estilo.chip : estilo.chip + ' opacity-90 hover:opacity-100'}`}>
                <span className="text-aux font-bold leading-tight text-center">
                  {esp ? TILE[p.n].icono : p.n === 1 ? '1 pago / contado' : `${p.n} cuotas`}
                </span>
                <span className="text-aux font-semibold leading-none">{fmt(p.total)}</span>
                <span className="text-nota opacity-70 leading-none">{p.cantidad} mov.</span>
                {pie && <span className="text-nota opacity-80 leading-tight text-center">{pie}</span>}
              </button>
            )
          }
          if (statsCuotas.consumos.length + statsCuotas.financiacion.length + statsCuotas.costos.length === 0) {
            return (
              <p className="mt-3 pt-3 border-t border-white/20 text-aux opacity-70">
                No hay consumos ni cargos que impacten en este período.
              </p>
            )
          }
          if (vistaImpacto === 'tabla') {
            return (
              <div className="mt-3 pt-3 border-t border-white/20">
                <TablaImpactoTarjeta tabla={tablaImpacto} fmt={(v) => fmt(v)} onElegir={elegir} activo={tile?.key || null}
                  nombrePlan={(n) => TILE[n]?.titulo || (n === 1 ? '🛒 1 pago / contado' : `💳 ${n} cuotas`)}
                  nombreTarjeta={(id) => tarjetas.find(t => t.id === id)?.nombre || '—'} />
              </div>
            )
          }
          return (
            <div className="mt-3 pt-3 border-t border-white/20 space-y-3">
              {statsCuotas.consumos.length > 0 && (
                <div>
                  <p className="text-nota uppercase tracking-wide opacity-70 mb-1.5">🛒 Consumos · compras reales</p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {statsCuotas.consumos.map(p => tileBtn(p))}
                  </div>
                </div>
              )}
              {statsCuotas.financiacion.length > 0 && (
                <div>
                  <p className="text-nota uppercase tracking-wide opacity-70 mb-1.5">🔄 Financiación / refinanciación</p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {statsCuotas.financiacion.map(p => tileBtn(p, p.n === 'flex' ? 'deuda financiada' : 'deuda anterior en plan nuevo'))}
                  </div>
                </div>
              )}
              {statsCuotas.costos.length > 0 && (
                <div>
                  <p className="text-nota uppercase tracking-wide opacity-70 mb-1.5">💸 Costos financieros</p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {statsCuotas.costos.map(p => tileBtn(p, 'costo de financiar'))}
                  </div>
                </div>
              )}
              {/* ─── v2.712.0: COMPOSICIÓN DEL MES — solo números ─── */}
              <div className="rounded-lg bg-white/10 px-3 py-2 space-y-0.5" data-composicion>
                <p className="text-nota uppercase tracking-wide opacity-70">Composición del mes</p>
                {[
                  ['🛒 Compras reales', statsCuotas.composicion.compras],
                  ['🔄 Financiación / refinanciación', statsCuotas.composicion.financiacion],
                  ['💸 Costos financieros', statsCuotas.composicion.costos],
                ].map(([l, v]) => (
                  <div key={l} className="flex items-baseline justify-between gap-2 text-aux">
                    <span className="opacity-90">{l}</span><span className="font-semibold">{fmt(v)}</span>
                  </div>
                ))}
                <div className="flex items-baseline justify-between gap-2 text-aux pt-1 border-t border-white/20">
                  <span className="font-semibold">Impacto total</span>
                  <span className="font-bold">{fmt(statsCuotas.composicion.impacto)}</span>
                </div>
              </div>
            </div>
          )
        })()}
        <p className="mt-2 text-aux opacity-60 leading-relaxed">
          Los bloques resumen cómo se compone el impacto del mes. Tocá cualquiera para ver sus movimientos.
          Las recargas, pagos de resumen y reintegros van por separado porque no son consumos.
        </p>
      </div>

      {/* ─── v2.711.0: MOVIMIENTOS DE DINERO — no son consumo ─── */}
      {(statsCuotas.recarga || statsCuotas.pagos > 0 || statsCuotas.creditos > 0) && (
        <div className="card p-3 space-y-1">
          <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">💱 Movimientos de dinero</p>
          {[
            statsCuotas.recarga && {
              key: 'recarga', label: '💵 Recargas', total: statsCuotas.recarga.total, cant: statsCuotas.recarga.cantidad,
              nota: 'la cobra el resumen, pero es plata que sacaste',
              ids: new Set(statsCuotas.recarga.items.map(q => q.comp.id)), deCuotas: true,
              entradas: statsCuotas.recarga.items.map(q => ({ comp: q.comp, monto: q.montoCuota })), grad: 'from-blue-500 to-blue-700',
              deMes: deMesDePlan('recarga'),
            },
            statsCuotas.pagos > 0 && {
              key: 'pago', label: '🏦 Pagos de resumen', total: statsCuotas.pagos, cant: statsCuotas.cantPagos,
              nota: 'lo que le pagaste a las tarjetas', ids: statsCuotas.pagosIds, grad: 'from-emerald-500 to-green-600',
              entradas: delMes.filter(c => statsCuotas.pagosIds.has(c.id)).map(c => ({ comp: c, monto: Number(c.monto) || 0 })),
              deMes: deMesPorFecha(esPagoResumen), porFecha: true,
            },
            statsCuotas.creditos > 0 && {
              key: 'credito', label: '🎁 A favor', total: statsCuotas.creditos, cant: statsCuotas.cantCreditos,
              nota: 'reintegros y saldo a favor', ids: statsCuotas.creditosIds, grad: 'from-teal-500 to-teal-700',
              entradas: delMes.filter(c => statsCuotas.creditosIds.has(c.id)).map(c => ({ comp: c, monto: Number(c.monto) || 0 })),
              deMes: deMesPorFecha(esCreditoTarjeta), porFecha: true,
            },
          ].filter(Boolean).map(f => {
            const activo = tile?.key === f.key
            return (
              <button key={f.key} aria-pressed={activo} title={`Ver los movimientos de ${f.label}`}
                      onClick={() => {
                        if (activo) { setTile(null); setChipGrupo(null); return }
                        setChipGrupo(f.key); setChipPlan(null)
                        setTile({ key: f.key, label: f.label, ids: f.ids, total: f.total, deCuotas: !!f.deCuotas })
                        setDetalleTile({ titulo: f.label, subtitulo: f.nota, gradiente: f.grad, entradas: f.entradas,
                                         deMes: f.deMes, hasta: f.deMes ? mesKey : null,
                                         ...(f.porFecha ? { notaEnCurso: 'El mes todavía no terminó: se compara contra el mes anterior entero.' } : {}) })
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg text-left transition-colors ${
                        activo ? 'bg-brand-50 ring-1 ring-brand-300' : 'hover:bg-gray-50'}`}>
                <span className="text-aux text-gray-800 flex-1 min-w-0">
                  {f.label}<span className="text-gray-500"> · {f.cant}</span>
                  <span className="block text-nota text-gray-500">{f.nota}</span>
                </span>
                <span className="text-aux font-bold text-gray-900 whitespace-nowrap">{fmt(f.total)}</span>
                <span className="text-gray-400">›</span>
              </button>
            )
          })}
        </div>
      )}

      {/* Totales del listado + filtro por día */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-aux">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-nota font-semibold uppercase tracking-wide text-gray-500 w-full">
            Resumen del filtro · monto completo de cada movimiento
          </span>
          {/* v2.710.0: cada clase con su total, sobre lo filtrado. No se suman entre sí */}
          {CLASES_UI.map(cl => totales[cl.key]?.monto > 0 && (
            <button key={cl.key} onClick={() => setChipClase(k => k === cl.key ? null : cl.key)}
                    title={cl.ayuda} aria-pressed={chipClase === cl.key}
                    className={`px-2.5 py-2 rounded-full font-medium transition-colors ${
                      chipClase === cl.key ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                    }`}>
              {cl.label} {fmt(totales[cl.key].monto)}
            </button>
          ))}
        </div>
        {/* v2.892.0: el día se elige en el calendario de la app (con lo comprado cada día) */}
        <div className="flex items-center gap-1.5 ml-auto">
          <button type="button" onClick={() => setVerDia(true)} title="Ver un día puntual" data-abrir-un-dia-tarjeta
                  className={`px-2.5 py-2 rounded-full font-medium border ${filtroDia ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>
            📅 {filtroDia ? fechaCorta(filtroDia) : 'Un día'}
          </button>
          {filtroDia && (
            <button onClick={() => setFiltroDia(null)} aria-label="Sacar el día" className="toque px-1 text-brand-600 font-medium hover:text-brand-700">✕</button>
          )}
        </div>
      </div>

      {/* ─── v2.710.0: 🔎 FILTROS ACTIVOS y la lectura en una frase ─── */}
      {activos.length > 0 && (
        <div className="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-nota font-semibold text-brand-800 uppercase tracking-wide">🔎 Filtros activos</span>
            {activos.map(f => (
              <button key={f.id} onClick={f.quitar}
                      className="px-2.5 py-2 rounded-full text-aux font-medium bg-white border border-brand-200 text-brand-800">
                {f.label} ×
              </button>
            ))}
            <button onClick={limpiarTodo} className="text-aux text-brand-600 font-semibold py-2 px-1 underline">
              Limpiar filtros
            </button>
          </div>
          <p className="text-aux text-gray-700 leading-snug" data-lectura>{lectura}</p>
        </div>
      )}

      {/* ─── Listado ─── */}
      {filtrados.length === 0 ? (
        <div className="card p-12 text-center">
          <div className="text-4xl mb-3">📂</div>
          <p className="text-gray-500 text-cuerpo">
            {hayFiltros ? 'No hay movimientos de tarjeta que coincidan con los filtros.'
                        : 'No hay movimientos de tarjeta en este período.'}
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          {/* Desktop — v2.130.0: scroll propio con encabezado fijo */}
          <div className="hidden lg:block overflow-x-auto overflow-y-auto scroll-lista"
               style={{ maxHeight: '70vh' }}>
            <table className="w-full text-cuerpo">
              <thead className="sticky top-0 z-20 shadow-sm">
                <tr className="bg-gray-100">
                  <th className="text-left px-2.5 py-3 text-aux font-medium text-gray-500">Hora</th>
                  <th className="text-left px-2.5 py-3 text-aux font-medium text-gray-500">Tipo</th>
                  <th className="text-left px-2.5 py-3 text-aux font-medium text-gray-500">Tarjeta</th>
                  <th className="text-left px-2.5 py-3 text-aux font-medium text-gray-500">Detalle</th>
                  <th className="text-left px-2.5 py-3 text-aux font-medium text-gray-500">Categoría</th>
                  <th className="text-center px-2.5 py-3 text-aux font-medium text-gray-500">Plan</th>
                  <th className="text-right px-2.5 py-3 text-aux font-medium text-gray-500">Monto</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((comp, idx) => {
                  const n = Number(comp.cuotas) || 1
                  const cuotaCalc = calcularCuota(comp.monto, comp.cuotas)
                  const esConsumo = claseDe(comp) === 'compra'
                  const qAct = esConsumo ? cuotaActual(comp) : null
                  const est = ESTILOS_PLAN[colorDePlan(n)]
                  // v2.125.0: banda gris con el día (antes era una línea finita
                  // que casi no se veía)
                  const nuevoDia = idx === 0 || comp.fecha !== filtrados[idx - 1].fecha
                  return (
                    <Fragment key={comp.id}>
                    {nuevoDia && (
                      <tr className="bg-gray-200/70">
                        <td colSpan={7} className="px-2.5 py-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-aux font-semibold text-gray-600 uppercase tracking-wide">
                              {labelDia(comp.fecha, verTodosMeses)}
                            </span>
                            <span className="text-aux font-semibold text-gray-500">
                              {fmt(totalPorDia[comp.fecha || ''])}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr className={`border-b border-gray-200 hover:bg-brand-50/40 transition-colors cursor-pointer ${
                          idx % 2 === 1 ? 'bg-gray-50/60' : 'bg-white'
                        }`}
                        onClick={() => setSelected(comp)}>
                      {/* v2.128.0: solo la hora — el día ya está en la banda separadora */}
                      <td className="px-2.5 py-3 text-gray-600 whitespace-nowrap">
                        {comp.hora || '—'}
                      </td>
                      <td className="px-2.5 py-3">
                        <span className={`badge text-aux ${varianteComprobante(comp).color}`}>
                          <IconoTipo comprobante={comp} /> {labelTipoComprobante(comp)}
                        </span>
                        {comp.importado_resumen && (
                          <span className="badge bg-blue-50 text-blue-700 text-aux ml-1" title="Importado de un resumen">📄</span>
                        )}
                      </td>
                      <td className="px-2.5 py-3 text-aux text-gray-700 whitespace-nowrap">
                        {nombreTarjeta(tarjetaDe(comp))}
                      </td>
                      <td className="px-2.5 py-3 max-w-[220px]">
                        <p className="text-aux font-medium text-gray-800 truncate">{nombreEfectivo(comp)}</p>
                        {comp.concepto && (
                          <p className="text-aux text-gray-500 truncate" title={comp.concepto}>{comp.concepto}</p>
                        )}
                      </td>
                      <td className="px-2.5 py-3">
                        {/* v2.266.0: compacta — entra en una celda de la tabla */}
                        <SelectCategoria compacta className="input text-aux py-1 px-1.5 max-w-[130px]"
                                         value={comp.categoria || 'otro'}
                                         onClick={(e) => e.stopPropagation()}
                                         onChange={(v) => cambiarCategoria(comp, v)} />
                      </td>
                      <td className="px-2.5 py-3 text-center">
                        {esConsumo && (
                          <span className={`badge text-aux ${est.chip}`}>{labelPlan(n)}{qAct ? ` · ${qAct}` : ''}</span>
                        )}
                      </td>
                      <td className="px-2.5 py-3 text-right font-semibold whitespace-nowrap text-gray-900">
                        <div className="flex flex-col items-end">
                          <span>{fmt(comp.monto, comp.moneda)}</span>
                          {cuotaCalc && (
                            <span className="text-aux text-gray-500 font-normal">
                              {cuotaCalc.cuotas}× {fmt(cuotaCalc.montoPorCuota, comp.moneda)}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile */}
          {/* v2.130.0: en celular la lista también scrollea sola */}
          <div className="lg:hidden space-y-2.5 p-3 overflow-y-auto scroll-lista" style={{ maxHeight: '75vh' }}>
            {filtrados.map((comp, idx) => {
              const n = Number(comp.cuotas) || 1
              const cuotaCalc = calcularCuota(comp.monto, comp.cuotas)
              const est = ESTILOS_PLAN[colorDePlan(n)]
              const catLabel = labelCategoria(comp.categoria)
              // v2.125.0: banda gris con el día (antes era una línea finita)
              const nuevoDia = idx === 0 || comp.fecha !== filtrados[idx - 1].fecha
              return (
                <div key={comp.id}>
                  {nuevoDia && (
                    <div className={`flex items-center justify-between rounded-lg bg-gray-200/70 px-2.5 py-1.5 mb-2 ${idx > 0 ? 'mt-3.5' : ''}`}>
                      <span className="text-aux font-semibold text-gray-600 uppercase tracking-wide">
                        {labelDia(comp.fecha, verTodosMeses)}
                      </span>
                      <span className="text-aux font-semibold text-gray-500">
                        {fmt(totalPorDia[comp.fecha || ''])}
                      </span>
                    </div>
                  )}
                  <SwipeableRow onEdit={() => setEditing(comp)} onDelete={() => handleEliminar(comp)}>
                  <div onClick={() => setSelected(comp)}
                       className="p-4 bg-white border border-gray-200 rounded-xl shadow-sm hover:bg-gray-50 cursor-pointer transition-colors">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`badge ${varianteComprobante(comp).color}`}>
                          <span className="mr-1"><IconoTipo comprobante={comp} /></span>{labelTipoComprobante(comp)}
                        </span>
                        {claseDe(comp) === 'compra' && (
                          <span className={`badge text-aux ${est.chip}`}>
                            {labelPlan(n)}{n > 1 && cuotaActual(comp) ? ` · ${cuotaActual(comp)}` : ''}
                          </span>
                        )}
                        {comp.importado_resumen && (
                          <span className="badge bg-blue-50 text-blue-700 text-aux">📄 Resumen</span>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-titulo font-bold whitespace-nowrap text-gray-900">
                          {fmt(comp.monto, comp.moneda)}
                        </p>
                        {cuotaCalc && (
                          <p className="text-aux text-gray-500 font-mono">
                            {cuotaCalc.cuotas}× {fmt(cuotaCalc.montoPorCuota, comp.moneda)}
                          </p>
                        )}
                      </div>
                    </div>
                    <p className="text-cuerpo font-medium text-gray-800 truncate">{nombreEfectivo(comp)}</p>
                    <div className="flex items-center flex-wrap gap-2 mt-2 pt-2 border-t border-gray-50">
                      {/* v2.128.0: solo la hora — el día ya está en la banda separadora */}
                      {comp.hora && <span className="text-aux text-gray-500">🕐 {comp.hora}</span>}
                      <span className="text-aux text-gray-500">{nombreTarjeta(tarjetaDe(comp))}</span>
                      {catLabel && <span className="text-aux text-gray-500 bg-gray-50 px-1.5 py-0.5 rounded">{catLabel}</span>}
                      {comp.concepto && (
                        <span className="text-aux text-gray-500 truncate max-w-[160px]" title={comp.concepto}>· {comp.concepto}</span>
                      )}
                    </div>
                  </div>
                  </SwipeableRow>
                </div>
              )
            })}
            <div className="px-4 py-2 text-center">
              <p className="text-aux text-gray-400">👈 Deslizá para editar o eliminar</p>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal: estadísticas de cuotas ─── */}
      {verCuotas && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
             onClick={() => setVerCuotas(false)}>
          <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4 animate-slide-up"
               onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-titulo font-semibold text-gray-900">▭ Estadísticas de cuotas</h3>
                <p className="text-aux text-gray-500">
                  {verTodosMeses ? 'Todo lo que queda por vencer' : mesLabelKey(mesKey)}
                  {chipTarjeta && ` · ${nombreTarjeta(chipTarjeta)}`}
                </p>
              </div>
              <button onClick={() => setVerCuotas(false)}
                      className="text-gray-500 hover:text-gray-600 text-xl leading-none">✕</button>
            </div>

            <div className="card p-4 bg-gray-50 text-center">
              <p className="text-aux uppercase text-gray-500 tracking-wide">Impacto en el resumen</p>
              <p className="text-2xl font-bold text-gray-900">{fmt(statsCuotas.impacto)}</p>
              <p className="text-nota text-gray-500">Compras + financiación + costos financieros. Sin recargas.</p>
            </div>

            {statsCuotas.consumos.length + statsCuotas.financiacion.length + statsCuotas.costos.length === 0 ? (
              <p className="text-cuerpo text-gray-500 text-center py-6">No hay consumos ni cargos en este período.</p>
            ) : [...statsCuotas.consumos, ...statsCuotas.financiacion, ...statsCuotas.costos].map(p => {
              const est = estiloPlan(p.n)
              const pct = statsCuotas.impacto ? Math.round((p.total / statsCuotas.impacto) * 100) : 0
              return (
                <div key={p.n} className={`rounded-xl p-3 ${est.fondo}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`badge text-aux ${est.chip}`}>{labelPlan(p.n)}</span>
                    <span className="text-cuerpo font-bold text-gray-800">
                      {fmt(p.total)} <span className="text-aux font-normal text-gray-500">· {pct}%</span>
                    </span>
                  </div>
                  <p className="text-aux text-gray-600 mb-1.5">
                    {p.cantidad} cuota{p.cantidad !== 1 ? 's' : ''} · promedio {fmt(p.total / p.cantidad)}
                  </p>
                  <div className="space-y-0.5">
                    {[...p.items].sort((a, b) => b.montoCuota - a.montoCuota).slice(0, 6).map((q, i) => (
                      <button key={`${q.comp.id}-${q.k}-${i}`}
                              onClick={() => { setVerCuotas(false); setSelected(q.comp) }}
                              className="w-full flex items-center justify-between text-aux hover:bg-white/60 rounded px-1 py-1.5 transition-colors">
                        <span className="truncate text-gray-700">
                          {nombreEfectivo(q.comp)}
                          <span className="text-gray-500"> · {q.k}/{q.n}</span>
                        </span>
                        <span className="font-semibold text-gray-800 ml-2 whitespace-nowrap">{fmt(q.montoCuota)}</span>
                      </button>
                    ))}
                    {p.items.length > 6 && (
                      <p className="text-aux text-gray-500 px-1 pt-0.5">y {p.items.length - 6} más...</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ─── Modal único de filtros ─── */}
      {showFiltros && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
             onClick={() => setShowFiltros(false)}>
          <div className="bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4 animate-slide-up"
               onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-titulo font-semibold text-gray-900">🔍 Filtros</h3>
              <button onClick={() => setShowFiltros(false)}
                      className="text-gray-500 hover:text-gray-600 text-xl leading-none">✕</button>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">Tarjeta</p>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setChipTarjeta(null)}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !chipTarjeta ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                        }`}>Todas</button>
                {tarjetas.map(t => (
                  <button key={t.id} onClick={() => setChipTarjeta(c => c === t.id ? null : t.id)}
                          className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                            chipTarjeta === t.id ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                          }`}>{t.icono || '💳'} {t.nombre}</button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">🏷️ Tipo</p>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setChipClase(null)}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !chipClase ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                        }`}>Todos</button>
                {CLASES_UI.filter(cl => ['compra', 'recarga', 'pago', 'cargo'].includes(cl.key)
                                        || delMes.some(c => claseDe(c) === cl.key)).map(cl => (
                  <button key={cl.key} onClick={() => setChipClase(c => c === cl.key ? null : cl.key)}
                          className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                            chipClase === cl.key ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                          }`}>{cl.label}</button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">💳 Plan (solo compras)</p>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setChipPlan(null)}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !chipPlan ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                        }`}>Todos</button>
                {[...[...new Set(delMes.filter(c => claseDe(c) === 'compra').map(c => Number(c.cuotas) || 1))]
                  .sort((a, b) => a - b), ...['flex', 'refi'].filter(k => delMes.some(c => claseDe(c) === k))].map(n => (
                    <button key={n} onClick={() => setChipPlan(p => p === n ? null : n)}
                            className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                              chipPlan === n ? 'bg-brand-600 text-white' : estiloPlan(n).chip
                            }`}>{labelPlan(n)}</button>
                  ))}
              </div>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">📂 Categoría</p>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => setChipCategoria(null)}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !chipCategoria ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                        }`}>Todas</button>
              </div>
              {/* v2.266.0: agrupadas por bloque, como en el resto de la app */}
              <div className="space-y-2 mt-2">
                {/* v2.710.0: solo las que aparecen en lo que estás mirando */}
                {bloquesCategoria.map(b => ({ ...b, categorias: b.categorias.filter(c => usadas.has(c.value)) }))
                  .filter(b => b.categorias.length > 0).map(b => (
                  <div key={b.id}>
                    <p className="text-nota text-gray-500 mb-1">{b.icono} {b.nombre}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {b.categorias.map(c => (
                        <button key={c.value} onClick={() => setChipCategoria(v => v === c.value ? null : c.value)}
                                className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                                  chipCategoria === c.value ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                                }`}>{c.label}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">💰 Monto</p>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => { setMontoMin(''); setMontoMax('') }}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !hayMonto ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                        }`}>Cualquier monto</button>
                {RANGOS_MONTO.map(r => {
                  const sel = minN === (r.min || 0) && maxN === (r.max || 0)
                  return (
                    <button key={r.id} onClick={() => { setMontoMin(r.min ? String(r.min) : ''); setMontoMax(r.max ? String(r.max) : '') }}
                            className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                              sel ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                            }`}>{r.label}</button>
                  )
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <input type="text" inputMode="decimal" className="input text-aux" aria-label="Monto mínimo"
                       placeholder="Mínimo" value={montoMin} onChange={(e) => setMontoMin(e.target.value)} />
                <input type="text" inputMode="decimal" className="input text-aux" aria-label="Monto máximo"
                       placeholder="Máximo" value={montoMax} onChange={(e) => setMontoMax(e.target.value)} />
              </div>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">📅 Fecha</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-nota text-gray-500">Desde
                  <input type="date" className="input text-aux mt-0.5" value={fechaDesde}
                         onChange={(e) => setFechaDesde(e.target.value)} />
                </label>
                <label className="text-nota text-gray-500">Hasta
                  <input type="date" className="input text-aux mt-0.5" value={fechaHasta}
                         onChange={(e) => setFechaHasta(e.target.value)} />
                </label>
              </div>
              <p className="text-nota text-gray-500 mt-1">Con un rango puesto, manda el rango y no el mes de arriba.</p>
            </div>

            <div>
              <p className="text-aux text-gray-500 uppercase mb-1.5">Especiales</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { val: 'cuotas',     label: '▭ Solo cuotas' },
                  { val: 'unpago',     label: '🛒 Solo 1 pago' },
                  { val: 'importados', label: '📄 Importados de resumen' },
                  { val: 'manuales',   label: '✍️ Cargados a mano' },
                  { val: 'sinresumen', label: '⚠️ Sin impactar en la tarjeta' },
                ].map(e => (
                  <button key={e.val} onClick={() => setChipEspecial(v => v === e.val ? null : e.val)}
                          className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                            chipEspecial === e.val ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                          }`}>{e.label}</button>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-100 pt-3">
              <label className="label text-aux">Buscar</label>
              <input type="text" className="input text-cuerpo" value={busqueda}
                     onChange={(e) => setBusqueda(e.target.value)}
                     placeholder="Comercio, concepto, nota..." />
            </div>

            <div className="flex gap-2 pt-2 sticky bottom-0 bg-white pb-1">
              <button onClick={() => setShowFiltros(false)} className="btn-primary text-aux flex-1">Listo</button>
              <button onClick={limpiarTodo} className="btn-secondary text-aux">Limpiar todo</button>
            </div>
          </div>
        </div>
      )}

      {/* v2.368.0: qué hay adentro del tile que tocaste */}
      {verDia && (
        <ModalElegirDia sub="Lo que compraste con tarjeta cada día" diaActual={filtroDia}
                        aportes={deTarjetas.filter(c => c.tipo === 'pago_tarjeta' && !['pago', 'credito'].includes(claseDe(c)))
                          .map(c => ({ c, monto: Number(c.monto) || 0 }))}
                        mesInicial={(filtroDia || '').slice(0, 7) || mesKey}
                        labelCategoria={(v) => labelCategoria(v) || v}
                        onElegir={(f) => { setFiltroDia(f); setVerDia(false) }} onClose={() => setVerDia(false)} />
      )}
      {detalleTile && (
        <ModalDetallePlan {...detalleTile} fmt={fmt} labelCategoria={labelCategoria}
                          onClose={() => setDetalleTile(null)} />
      )}

      {selected && (
        <ComprobanteModal comprobante={selected} onClose={() => setSelected(null)}
                          onEliminar={handleEliminar}
                          onEditar={() => { setEditing(selected); setSelected(null) }} />
      )}
      {editing && (
        <ModalEditarComprobante comprobante={editing} onClose={() => setEditing(null)}
                                onSaved={() => { setEditing(null); recargar?.() }} />
      )}

      {/* ─── v2.524.0: cargar un movimiento que faltaba ─── */}
      {eligiendoTarjeta && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
             onClick={() => setEligiendoTarjeta(false)}>
          <div className="bg-white w-full sm:max-w-sm sm:rounded-2xl rounded-t-2xl p-5 space-y-3 animate-slide-up"
               onClick={e => e.stopPropagation()}>
            <h3 className="text-titulo font-semibold text-gray-900">➕ ¿En qué tarjeta?</h3>
            <p className="text-aux text-gray-500 leading-relaxed">
              El consumo se carga en la tarjeta que lo pagó. Si te falta más de uno, podés
              repetir: el modal queda con la fecha del mes que estás mirando.
            </p>
            {tarjetas.map(t => (
              <button key={t.id} onClick={() => abrirCarga(t)}
                      className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border border-gray-200
                                 text-left hover:border-brand-400 hover:bg-brand-50 transition-colors">
                <span>{t.icono || '💳'}</span>
                <span className="text-cuerpo font-semibold text-gray-900 min-w-0 truncate">{t.nombre}</span>
                {Number(t.diaCierre) >= 1 && (
                  <span className="text-nota text-gray-500 ml-auto shrink-0">cierra el {t.diaCierre}</span>
                )}
              </button>
            ))}
            <button onClick={() => setEligiendoTarjeta(false)}
                    className="btn-secondary w-full justify-center text-aux">Cancelar</button>
          </div>
        </div>
      )}
      {cargando && (
        <ModalGastoTarjeta tarjeta={cargando.tarjeta} inicial={cargando.inicial}
                           comercios={dir?.comercios || []} categorias={categorias}
                           onClose={() => setCargando(null)}
                           ctx={{ user, hogar, dir, aplicarComprobante, recargar, servicios }} />
      )}
    </div>
  )
}
