// src/components/Analisis/tarjetas/ModalResumenGlobal.jsx
//
// v2.457.0: todas las tarjetas del hogar juntas, en un solo resumen.
// Salió de TarjetasSuite.jsx.
import { useMemo, useState } from 'react'
import ModalBase from '../../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import BarraMeses from '../../UI/BarraMeses'   // v2.314.0: navegar los meses en Topes
import { useOcultarSaldos } from '../../../hooks/useOcultarSaldos'
import {
  mesDelPago,
  BLOQUES_RESUMEN,
  bloqueDeCuota,             // v2.706.0: qué hay adentro de cada color
  desgloseResumen,
  planesDelResumen,          // v2.543.0: el mismo resumen abierto por plan de cuotas
  repartoDeCuotas,           // v2.544.0: y qué hay adentro de cada plan
  grupoDeCuota,
  nombreEfectivo,
  creditosDelResumen,        // v2.543.0: lo que el banco te devolvió en ESTE resumen
  colorDeGrupo,
  coloresPlanDelHogar,
  ESTILOS_PLAN,
  cuotasDelGasto,
  refinanciadoDelResumen,
  hoyMes,
  sumarMeses,
  mesLabel,
  } from '../../../utils/tarjetas'
import { useHogar } from '../../../context/HogarContext'   // v2.543.0: tus colores de plan
import { useCategorias } from '../../../context/CategoriasContext' // v2.544.0: nombrar la categoría
import { gruposDelHogar, grupoDeGasto } from '../../../utils/gruposTarjeta' // v2.544.0
import { codigoCuota } from './ListaResumen'   // v2.544.0: "C.04/15", como el banco
import EstadisticasMensuales from './EstadisticasMensuales'   // v2.545.0: mes a mes
import { terminanEnElResumen, siguenDespuesDelResumen,
         resumenPorTipoDePlan, CAJONES_DE_PLAN,
         serieDeCajones, compararCajon,
         CAJONES_DEL_CIERRE } from '../../../utils/estadisticasTarjetas' // v2.545.0 / v2.621.0 / v2.622.0 / v2.624.0
import TilesPorTipoDePlan from './TilesPorTipoDePlan'   // v2.622.0
import LenteDeCuotas from './LenteDeCuotas'   // v2.625.0: la lente, adentro de un plan y del cajón entero
import TilesTerminan from './TilesTerminan'   // v2.619.0: los dos tiles del cierre
import ChipSoloMio from './ChipSoloMio' // v2.701.0
import { useRecordado } from '../../../hooks/useRecordado' // v2.703.0

/** v2.703.0: el título de un bloque plegable — se toca para esconderlo o mostrarlo. */
function TituloPlegable({ abierto, onToggle, children, derecha = null, className = '' }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={abierto}
            className={`w-full flex items-center justify-between gap-2 py-2 text-left ${className}`}>
      <span className="flex items-center gap-1.5 min-w-0">
        <span className={`text-gray-500 transition-transform flex-shrink-0 ${abierto ? 'rotate-90' : ''}`}>›</span>
        {children}
      </span>
      {derecha}
    </button>
  )
}
import { repartoDeTerceros, partirPorTercero } from '../../../utils/terceros' // v2.701.0
import ModalDetalleClave from './ModalDetalleClave'   // v2.648.0: la ventanita de una clave
import { unidadDeCajon } from './TilesPorTipoDePlan'   // v2.705.0
import ModalBloqueResumen from './ModalBloqueResumen'   // v2.706.0
import CabeceraJuntas, { ListaJuntas } from './TarjetasJuntas'
import { ComparacionDeFila } from '../../History/ComparacionCategorias' // v2.771.0
import { categoriasPorMes } from '../../../utils/informes/bloquesMes'   // v2.771.0   // v2.726.0 · v2.727.0: la cabecera y la lista de todas juntas

// v2.705.0: una compra en 1 pago no es una "cuota". El renglón del plan dice
// qué cuenta con la misma palabra que su tile de arriba.
const unidadDePlan = (grupo, n) => unidadDeCajon(
  grupo === 1 ? 'unPago' : grupo === 'flex' ? 'flex' : grupo === 'cargo' ? 'cargos' : 'planes', n)

export default function ModalResumenGlobal({ tarjetas, fmt, comprobantes = [], onClose, soloMio = false, onSoloMio = null }) {
  // v2.372.0: se navega mes a mes, como las cards. Antes eran dos pestañas fijas
  // ("este mes" y "el próximo") y para mirar octubre no había por dónde.
  // v2.377.0: y se fue la solapa 🔓, así que este modal contesta UNA cosa —qué
  // hay que pagar en el mes que estés mirando— y no necesita solapas.
  const [off, setOff] = useState(0)
  // ─── v2.703.0: LOS TRES BLOQUES DE ABAJO, PLEGABLES ───
  // "Que se escondan y que recuerden la última opción usada." Es una forma de
  // mirar, no un dato: vive en este teléfono. Arrancan abiertos, como antes.
  const [verTermina, setVerTermina] = useRecordado('gf_resumen_global_termina', true)
  const [verPorPlan, setVerPorPlan] = useRecordado('gf_resumen_global_por_plan', true)
  const [verPorTarjeta, setVerPorTarjeta] = useRecordado('gf_resumen_global_por_tarjeta', true)
  // v2.396.0: qué tarjetas están desplegadas en el detalle de abajo
  const [abiertas, setAbiertas] = useState(() => new Set())
  const mesVer = sumarMeses(hoyMes(), off)
  const { oculto, toggle: toggleOculto } = useOcultarSaldos()
  // v2.543.0: el mismo plan, del mismo color que en el detalle de la tarjeta
  const hogar = useHogar()?.hogar
  const coloresPlan = coloresPlanDelHogar(hogar)
  // v2.544.0: qué plan está abierto y con qué lente se lo mira
  const [planAbierto, setPlanAbierto] = useState(null)
  const [lente, setLente] = useState('categoria')  // 'categoria' | 'grupo' | 'tarjeta'
  const [verMovs, setVerMovs] = useState(false)
  // v2.625.0: los movimientos del CAJÓN filtrado, aparte de los de un plan
  const [verMovsCajon, setVerMovsCajon] = useState(false)
  // v2.626.0: el renglón de la lente elegido (una categoría, un grupo, una tarjeta)
  const [claveFiltro, setClaveFiltro] = useState(null)
  // ⚠️ v2.646.0: el renglón elegido ADENTRO de un plan abierto. Es otro estado
  // que `claveFiltro` a propósito: aquel recorta la lista ENTERA de planes;
  // este recorta las cuotas de UN plan. Compartirlos haría que abrir un plan y
  // tocar una categoría vaciara la lista de arriba sin que se entienda.
  const [claveDentro, setClaveDentro] = useState(null)
  // v2.648.0: la clave abierta en la ventanita, y con qué lente se la eligió.
  // La lente va guardada: cambiarla atrás mientras la ventana está abierta
  // dejaría un detalle de "🛒 Supermercado" mirado como si fuera una tarjeta.
  const [detalle, setDetalle] = useState(null)
  // v2.628.0: el otro eje — se salda / termina / sigue
  const [cierreFiltro, setCierreFiltro] = useState(null)
  // v2.706.0: el color del resumen abierto en su ventana: { id, tarjeta }
  const [bloqueAbierto, setBloqueAbierto] = useState(null)
  // v2.545.0: dos preguntas distintas — qué hay que pagar AHORA y cómo vengo
  // MES A MES. Mezcladas en una sola pantalla, la segunda no entraba.
  const [tab, setTab] = useState('mes')      // 'mes' | 'stats'
  // v2.727.0: la lista de todos los consumos, con la tarjeta de cada uno
  const [verConsumos, setVerConsumos] = useRecordado('gf_resumen_global_consumos', false)
  const [verDeDonde, setVerDeDonde] = useRecordado('gf_resumen_global_de_donde', true)
  const [filtroLista, setFiltroLista] = useState('todas')
  const [verTerminan, setVerTerminan] = useState(false)
  // v2.624.0: el cajón elegido en los tiles filtra la lista de planes
  const [cajonFiltro, setCajonFiltro] = useState(null)
  const { categorias } = useCategorias() || {}
  const misGrupos = useMemo(() => gruposDelHogar(hogar), [hogar])
  const nombreCat = (v) =>
    categorias?.find(c => c.value === v)?.label
    || categorias?.find(c => c.value === v)?.nombre
    || v || 'Sin categoría'

  // Todas las cuotas de todas las tarjetas, indexadas por mes y por tarjeta. Se
  // arma una sola vez: navegar los meses después es solo leer del índice.
  const cuotasPorMes = useMemo(() => {
    const map = {}
    ;(tarjetas || []).forEach(t => {
      ;(comprobantes || []).forEach(c => {
        if (c?.tipo !== 'pago_tarjeta' || c.cuenta_origen_id !== t.id) return
        cuotasDelGasto(c, t).forEach(q => {
          if (!q?.mesVence) return
          const porT = map[q.mesVence] || (map[q.mesVence] = {})
          ;(porT[t.id] || (porT[t.id] = [])).push(q)
        })
      })
    })
    return map
  }, [tarjetas, comprobantes])

  const filas = useMemo(() => {
    const delMes = cuotasPorMes[mesVer] || {}
    return (tarjetas || []).map(t => {
      // Lo pagado del mes que estás mirando, y lo que saldaste refinanciando
      const pagos = (comprobantes || []).filter(
        c => (c.pago_resumen_tarjeta || c.pago_tarjeta_credito)
          && c.cuenta_destino_id === t.id && mesDelPago(c) === mesVer)
        .reduce((s, c) => s + (Number(c.monto) || 0), 0)
      const refi = refinanciadoDelResumen(comprobantes, t.id, mesVer).total
      // v2.543.0: LOS CRÉDITOS DEL RESUMEN, que acá faltaban.
      //
      // "Si te ponés a ver, el resumen de las tarjetas en particular contra el
      // resumen total, hay números que no cuadran."
      //
      // Y no cuadraban: la card de la tarjeta descuenta los reintegros y saldos
      // a favor del resumen (`creditosDelResumen`) y este modal sumaba las
      // cuotas peladas. Eran $22.499,75 de diferencia en la Visa y $51.900 en la
      // Mastercard — justo los créditos. Misma función que la card, así los dos
      // números salen del mismo lado.
      const cuotas = delMes[t.id] || []
      const d = desgloseResumen(cuotas)
      const credito = creditosDelResumen(comprobantes, t.id, mesVer).total
      const neto = Math.max(0, Math.round((d.total - credito) * 100) / 100)
      // v2.701.0: 👤 lo de otros en este resumen, con la misma cuenta que la card
      const partes = partirPorTercero(neto, repartoDeTerceros(cuotas, (q) => q.montoCuota).total)
      return {
        t, d, cuotas, credito, neto, terceros: partes.terceros, tuyo: partes.tuyo,
        pagado: pagos, refinanciado: refi, saldado: pagos + refi,
      }
    }).filter(f => f.d.total > 0 || f.saldado > 0)
  }, [tarjetas, comprobantes, cuotasPorMes, mesVer])

  // Los totales de la columna, que son el número que se busca al entrar
  const tot = useMemo(() => {
    const z = () => ({ total: 0, cant: 0 })
    const acc = { nuevas: z(), arrastradas: z(), flex: z(), cargos: z(),
                  bruto: 0, credito: 0, total: 0 }
    filas.forEach(f => {
      BLOQUES_RESUMEN.forEach(b => { acc[b.id].total += f.d[b.id].total; acc[b.id].cant += f.d[b.id].cant })
      acc.bruto += f.d.total
      acc.credito += f.credito
    })
    // v2.543.0: `total` es el NETO —lo que hay que pagar—, que es el número que
    // muestra cada card. El bruto queda al lado para poder explicar la resta.
    acc.bruto = Math.round(acc.bruto * 100) / 100
    acc.credito = Math.round(acc.credito * 100) / 100
    acc.total = Math.max(0, Math.round((acc.bruto - acc.credito) * 100) / 100)
    acc.terceros = Math.round(filas.reduce((s, f) => s + f.terceros, 0) * 100) / 100
    acc.tuyo = Math.max(0, Math.round((acc.total - acc.terceros) * 100) / 100)
    return acc
  }, [filas])

  // ─── v2.771.0: CADA COLOR CONTRA LOS RESÚMENES DE ATRÁS ───
  // La misma comparación de Movimientos, Categorías y Finalidad: contra el
  // resumen anterior, contra el promedio de los previos y las barritas. Cada
  // resumen se arma con `desgloseResumen`, la MISMA función de los números de
  // arriba, así el renglón y su comparación no pueden decir dos cosas.
  // Sin corte al día: un resumen es una unidad entera (sus cuotas ya están).
  // v2.772.0: `tarjetaId` = la de UNA tarjeta (para "Tarjeta por tarjeta");
  // sin él, todas juntas. Las dos salen de la misma cuenta.
  const compararBloques = (tarjetaId = null) => {
    const deMes = (mk) => {
      const out = {}
      const delMes = cuotasPorMes[mk] || {}
      Object.entries(delMes).forEach(([tid, cuotas]) => {
        if (tarjetaId && tid !== tarjetaId) return
        const d = desgloseResumen(cuotas)
        BLOQUES_RESUMEN.forEach(b => { out[b.id] = (out[b.id] || 0) + (d[b.id]?.total || 0) })
      })
      return out
    }
    return categoriasPorMes({
      porCategoriaDeMes: deMes,
      categorias: BLOQUES_RESUMEN.map(b => ({ value: b.id, label: b.label })),
      hasta: mesVer, meses: 6,
    })
  }
  const comparacionBloques = useMemo(() => compararBloques(null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cuotasPorMes, mesVer])
  // v2.774.0: y cada PLAN (1 pago, 3 cuotas, FLEX…) de todas las tarjetas
  const comparacionPlanes = useMemo(() => {
    const deMes = (mk) => {
      const out = {}
      Object.values(cuotasPorMes[mk] || {}).forEach(cuotas => cuotas.forEach(q => {
        const k = String(grupoDeCuota(q.comp, q.n))
        out[k] = (out[k] || 0) + (Number(q.montoCuota) || 0)
      }))
      return out
    }
    const claves = new Set()
    for (let i = 0; i < 6; i++) Object.keys(deMes(sumarMeses(mesVer, -i))).forEach(k => claves.add(k))
    return categoriasPorMes({ porCategoriaDeMes: deMes,
      categorias: [...claves].map(k => ({ value: k, label: k })), hasta: mesVer, meses: 6 })
  }, [cuotasPorMes, mesVer])
  const comparacionPorTarjeta = useMemo(() => Object.fromEntries((tarjetas || []).map(t => [t.id, compararBloques(t.id)])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cuotasPorMes, mesVer, tarjetas])

  // v2.543.0: TODAS las cuotas del mes, de todas las tarjetas, abiertas por
  // plan. Es el "número global" que faltaba: cuánto se va en 1 pago, cuánto en
  // 3, cuánto en 12 — sin tener que sumar tarjeta por tarjeta a mano.
  // v2.544.0: cada cuota se lleva su tarjeta puesta (`_t`), que es lo único que
  // no se puede deducir de la cuota sola.
  const todasLasCuotas = useMemo(
    () => filas.flatMap(f => f.cuotas.map(q => ({ ...q, _t: f.t }))), [filas])
  const planes = useMemo(() => planesDelResumen(todasLasCuotas), [todasLasCuotas])
  // ⚠️ v2.624.0: la lista recortada al cajón elegido. El predicado sale de
  // `CAJONES_DE_PLAN`, el MISMO que contó el tile: si el filtro tuviera su
  // propia regla, la lista podría no sumar el número que dice el tile.
  // ─── ⚠️ v2.628.0: LOS FILTROS SE ENCADENAN ───
  //
  // Cada uno recorta lo que le pasa al siguiente, y todo lo que está más abajo
  // en la pantalla refleja lo que quedó:
  //
  //   todas  →  [cierre: termina/sigue]  →  [tipo de plan]  →  [lente]
  //
  // Son tres preguntas distintas sobre la misma plata y se pueden apilar:
  // "planes de cuotas que terminan, de supermercado" es una pregunta legítima
  // que hasta ahora no se podía hacer.
  const cuotasTrasCierre = useMemo(() => {
    const c = CAJONES_DEL_CIERRE.find(x => x.id === cierreFiltro)
    return c ? todasLasCuotas.filter(q => c.de(q)) : todasLasCuotas
  }, [todasLasCuotas, cierreFiltro])

  // Los tiles de "por tipo de plan" se arman sobre lo que quedó del cierre: si
  // mostraran el mes entero, sus números no coincidirían con la lista de abajo.
  const porTipo = useMemo(() => resumenPorTipoDePlan(cuotasTrasCierre), [cuotasTrasCierre])

  // ─── ⚠️ v2.647.0: CÓMO VIENE CADA CAJÓN CONTRA LOS MESES ANTERIORES ───
  //
  // "Que pueda hacer una comparación con la cuota de meses pasados, para ver si
  // ha bajado o ha subido."
  //
  // ⚠️ La serie se arma sobre el MES QUE SE ESTÁ MIRANDO (`mesVer`), no sobre
  // hoy: navegando a octubre, la flecha tiene que comparar octubre con
  // septiembre. Con `hoyMes()` fijo, el tile mostraría el mes de octubre y la
  // flecha el de septiembre — dos números de meses distintos en el mismo tile.
  //
  // ⚠️ Y NO se recorta por el filtro del cierre: comparar "lo que termina en
  // octubre" contra "todo septiembre" serían dos conjuntos distintos, y la
  // flecha diría cualquier cosa. La comparación es siempre resumen contra
  // resumen entero.
  const serie = useMemo(
    () => serieDeCajones(tarjetas, comprobantes, { meses: 6, hasta: mesVer }),
    [tarjetas, comprobantes, mesVer])
  const comparar = useMemo(() => (id) => compararCajon(serie, id), [serie])

  const cuotasDelCajon = useMemo(() => {
    const cajon = CAJONES_DE_PLAN.find(c => c.id === cajonFiltro)
    return cajon ? cuotasTrasCierre.filter(q => cajon.de(grupoDeCuota(q.comp, q.n))) : cuotasTrasCierre
  }, [cuotasTrasCierre, cajonFiltro])
  const totalDelCajon = useMemo(
    () => cuotasDelCajon.reduce((s, q) => s + (Number(q.montoCuota) || 0), 0), [cuotasDelCajon])

  // ─── v2.706.0: LA VENTANA DE UN COLOR ───
  // Las cuotas se eligen con `bloqueDeCuota`, la misma regla de
  // `desgloseResumen`: el total de la ventana es el del renglón que se tocó.
  // La serie suma el mismo índice mes a mes, sin recortar por tarjeta salvo
  // que se haya abierto desde una.
  const ventanaBloque = useMemo(() => {
    if (!bloqueAbierto) return null
    const bloque = BLOQUES_RESUMEN.find(b => b.id === bloqueAbierto.id)
    if (!bloque) return null
    const deLaTarjeta = (tid) => !bloqueAbierto.tarjeta || tid === bloqueAbierto.tarjeta
    const cuotas = todasLasCuotas.filter(q => bloqueDeCuota(q) === bloque.id && deLaTarjeta(q._t?.id))
    // v2.707.0: la serie se pide con un filtro, el mismo de la ventana
    const tarjetaPorId = Object.fromEntries((tarjetas || []).map(t => [t.id, t]))
    const serieDe = (pred) => {
      const out = []
      for (let i = 5; i >= 0; i--) {
        const m = sumarMeses(mesVer, -i)
        let t = 0
        Object.entries(cuotasPorMes[m] || {}).forEach(([tid, qs]) => {
          if (!deLaTarjeta(tid)) return
          qs.forEach(q => {
            if (bloqueDeCuota(q) === bloque.id && pred({ ...q, _t: tarjetaPorId[tid] })) t += Number(q.montoCuota) || 0
          })
        })
        out.push({ mes: m, total: Math.round(t * 100) / 100 })
      }
      return out
    }
    const fila = bloqueAbierto.tarjeta ? filas.find(f => f.t.id === bloqueAbierto.tarjeta) : null
    return { bloque, cuotas, serieDe,
             totalResumen: fila ? fila.d.total : tot.bruto,
             deQue: fila ? `${fila.t.icono || '💳'} ${fila.t.nombre}` : '' }
  }, [bloqueAbierto, todasLasCuotas, cuotasPorMes, mesVer, filas, tot.bruto, tarjetas])


  // v2.544.0: las tres lentes para abrir un plan. La clave la da la lente y el
  // reparto lo hace `repartoDeCuotas`, que no sabe qué es ninguna de las tres.
  const LENTES = [
    { id: 'categoria', label: '🧩 Categoría', clave: (q) => nombreCat(q.comp?.categoria) },
    { id: 'grupo',     label: '🏷️ Mi grupo',
      clave: (q) => { const g = grupoDeGasto(q.comp, misGrupos); return g ? `${g.icono} ${g.nombre}` : '➖ Sin grupo' } },
    { id: 'tarjeta',   label: '💳 Tarjeta',   clave: (q) => `${q._t?.icono || '💳'} ${q._t?.nombre || 'Tarjeta'}` },
  ].filter(l => l.id !== 'grupo' || misGrupos.length > 0)

  // ─── ⚠️ v2.626.0: LAS CUOTAS QUE SE ESTÁN MIRANDO ───
  //
  // Los dos filtros se apilan: el cajón (tipo de plan) y el renglón de la lente
  // (una categoría, un grupo, una tarjeta).
  //
  // Y los renglones de abajo se RECALCULAN con estas cuotas, no se recortan de
  // los ya armados: tocando "🛒 Supermercado · $576.816,97" los planes tienen que
  // sumar esos $576.816,97, no sus totales enteros. Dos números que no cierran
  // entre sí en la misma pantalla es exactamente lo que se viene arreglando acá.
  const lenteActual = LENTES.find(l => l.id === lente) || LENTES[0]
  const cuotasVista = useMemo(() => {
    if (!claveFiltro || !lenteActual) return cuotasDelCajon
    return cuotasDelCajon.filter(q => lenteActual.clave(q) === claveFiltro)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cuotasDelCajon, claveFiltro, lente])
  const planesVista = useMemo(() => planesDelResumen(cuotasVista), [cuotasVista])

  const pagado = filas.reduce((s, f) => s + f.saldado, 0)
  const falta  = Math.max(tot.total - pagado, 0)
  // Con una sola moneda el total suma; con varias, sumar pesos y dólares sería
  // inventar un número. En ese caso se muestran las filas y no el total.
  const monedas = [...new Set(filas.map(f => f.t.moneda || 'ARS'))]
  const unaMoneda = monedas.length === 1 ? monedas[0] : null
  const todasAbiertas = filas.length > 0 && filas.every(f => abiertas.has(f.t.id))

  return (
    <ModalBase titulo="📋 Todo lo que hay que pagar"
               color="from-brand-600 to-purple-700"
               ancho="sm:max-w-2xl lg:max-w-4xl" alto="88dvh" grande
               sub={`${filas.length} ${filas.length === 1 ? 'tarjeta' : 'tarjetas'} juntas, con el detalle de cada una`}
               onClose={onClose}>

      {/* v2.545.0: dos preguntas distintas. "Qué pago este mes" es la de
          siempre; "cómo vengo" necesita todos los meses juntos y no entraba
          abajo de todo. */}
      <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
        {[
          { id: 'mes',   label: '📋 Este resumen' },
          { id: 'stats', label: '📈 Mes a mes' },
        ].map(o => (
          <button key={o.id} type="button" onClick={() => setTab(o.id)}
                  className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                    tab === o.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                  }`}>{o.label}</button>
        ))}
      </div>

      {tab === 'stats' && (
        <EstadisticasMensuales tarjetas={tarjetas} comprobantes={comprobantes}
                               fmt={fmt} moneda={unaMoneda || 'ARS'} />
      )}

      {tab === 'mes' && (
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <BarraMeses offset={off} onOffset={setOff} onCentro={() => setOff(0)}
                      label={<span className="capitalize">{mesLabel(mesVer)}</span>}
                      subLabel={off === 0
                        ? 'el resumen de ahora'
                        : off < 0
                          ? `${-off} ${off === -1 ? 'mes' : 'meses'} atrás · tocá para volver`
                          : `${off} ${off === 1 ? 'mes' : 'meses'} adelante · tocá para volver`} />
        </div>
        {/* v2.372.0: el ojito de siempre — es el mismo interruptor global que el
            de Cuentas, así que apagar acá apaga en toda la app */}
        <button type="button" onClick={toggleOculto}
                title={oculto ? 'Mostrar los montos' : 'Ocultar los montos'}
                className="px-2.5 py-2 rounded-xl bg-gray-100 text-titulo leading-none flex-shrink-0 hover:bg-gray-200 transition-colors">
          {oculto ? '🙈' : '👁️'}
        </button>
      </div>
      )}

      {tab === 'mes' && (<>

      {/* ─── v2.727.0: UNA CABECERA — la de "Todas juntas" ───
          "Este resumen" y "Todas juntas" mostraban lo mismo de dos maneras.
          Queda la card de todas las tarjetas (a pagar, qué viene, de qué está
          compuesto) con lo que solo tenía el cuadro negro: pagado,
          refinanciado, lo que falta y "Solo lo mío". Abajo, cada vista es una
          sección desplegable. El cuadro negro queda para varias monedas, donde
          no hay un total que sumar. */}
      {unaMoneda && (
        <CabeceraJuntas filas={filas} tot={tot} cuotas={todasLasCuotas} comprobantes={comprobantes}
                        mes={mesVer} off={off} fmt={fmt} moneda={unaMoneda}
                        soloMio={soloMio} onSoloMio={onSoloMio}
                        onVerConsumos={(f) => {
                          setFiltroLista(f); setVerConsumos(true)
                          setTimeout(() => document.getElementById('resumen-todos-los-consumos')
                            ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 50)
                        }} />
      )}

      {/* El número grande, y si ya pagaste algo, cuánto falta de verdad */}
      {!unaMoneda && (
      <div className="p-3 rounded-xl bg-gray-900 text-white">
        <p className="text-aux uppercase tracking-wide opacity-70">
          {off === 0 ? 'A pagar este mes' : <>A pagar en <span className="capitalize">{mesLabel(mesVer)}</span></>}
        </p>
        <p className="text-2xl font-bold mt-0.5">
          {unaMoneda ? fmt(soloMio && tot.terceros > 0 ? tot.tuyo : tot.total, unaMoneda) : 'varias monedas'}
          {soloMio && tot.terceros > 0 && unaMoneda && <span className="text-nota font-semibold opacity-80 align-middle"> 👤 tuyo</span>}
        </p>
        {/* v2.701.0: lo de otros, dicho — y el interruptor, también acá */}
        {tot.terceros > 0 && unaMoneda && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <p className="text-nota opacity-80 flex-1 min-w-0">
              {soloMio
                ? <>🏦 al banco {fmt(tot.total, unaMoneda)} · incluye {fmt(tot.terceros, unaMoneda)} de compras de otros</>
                : <>👤 {fmt(tot.terceros, unaMoneda)} son de otros · tuyo {fmt(tot.tuyo, unaMoneda)}</>}
            </p>
            {onSoloMio && (
              <ChipSoloMio activo={soloMio} onToggle={onSoloMio} terceros={tot.terceros} fmt={fmt} moneda={unaMoneda} />
            )}
          </div>
        )}
        {/* v2.543.0: de dónde sale el neto. La card de cada tarjeta ya lo decía
            así ("$X de cuotas − $Y de créditos"); acá el número salía bruto y
            por eso no cerraba contra las cards. */}
        {tot.credito > 0 && unaMoneda && (
          <p className="text-aux text-emerald-300 mt-0.5 leading-relaxed">
            💚 {fmt(tot.bruto, unaMoneda)} de cuotas − {fmt(tot.credito, unaMoneda)} de créditos del
            resumen (saldo a favor o reintegros)
          </p>
        )}
        {/* v2.396.0: la plata puesta, lo refinanciado y lo que falta venían en un
            solo renglón corrido de tres colores. Son tres cosas distintas —una
            es plata tuya, otra es deuda que moviste de lugar, la tercera es lo
            que todavía te van a cobrar— y ahora cada una tiene su casillero. */}
        {pagado > 0 && unaMoneda && (() => {
          const plata = filas.reduce((s, f) => s + f.pagado, 0)
          const refi  = filas.reduce((s, f) => s + f.refinanciado, 0)
          const pctPago = tot.total > 0 ? Math.min(100, (pagado / tot.total) * 100) : 0
          return (
            <>
              <div className="mt-2 h-1.5 rounded-full bg-black/40 overflow-hidden flex">
                <div className="h-full bg-emerald-400" style={{ width: `${(plata / tot.total) * 100}%` }} />
                <div className="h-full bg-orange-400"  style={{ width: `${(refi / tot.total) * 100}%` }} />
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2">
                <div>
                  {/* v2.705.0: "Pusiste" no decía de dónde salía: son los pagos del resumen cargados en la app */}
                  <p className="text-nota uppercase opacity-60">✅ Pagado / registrado</p>
                  <p className="text-aux font-bold text-emerald-300">{fmt(plata, unaMoneda)}</p>
                </div>
                <div>
                  <p className="text-nota uppercase opacity-60">🍊 Refinanciado</p>
                  <p className={`text-aux font-bold ${refi > 0 ? 'text-orange-300' : 'opacity-50'}`}>
                    {refi > 0 ? fmt(refi, unaMoneda) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-nota uppercase opacity-60">⏳ Falta pagar</p>
                  <p className={`text-aux font-bold ${falta > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {falta > 0 ? fmt(falta, unaMoneda) : '✓ Saldado'}
                  </p>
                </div>
              </div>
              <p className="text-nota opacity-60 mt-1">
                {Math.round(pctPago)}% del resumen ya está saldado (pagos registrados en la app
                {refi > 0 ? ' + lo refinanciado, que salda pero no es plata que pusiste' : ''})
              </p>
            </>
          )
        })()}
        {/* La composición, en la barra de siempre */}
        {tot.total > 0 && (
          <>
            <div className="mt-2 flex gap-0.5 h-2 rounded-full overflow-hidden bg-black/30">
              {BLOQUES_RESUMEN.map(b => tot[b.id].total > 0 ? (
                <div key={b.id} className={b.barra}
                     style={{ width: `${(tot[b.id].total / tot.total) * 100}%`, minWidth: '3px' }} />
              ) : null)}
            </div>
            <div className="mt-1.5">
              {/* v2.706.0: cada color se toca y abre qué hay adentro */}
              {BLOQUES_RESUMEN.map(b => tot[b.id].total > 0 ? (
                <button key={b.id} type="button" title={`Ver el detalle de ${b.label}`}
                        onClick={() => setBloqueAbierto({ id: b.id, tarjeta: null })}
                        className="w-full flex items-center gap-2 py-2 -my-0.5 text-left rounded-lg hover:bg-white/10 transition-colors">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${b.barra}`} />
                  <span className="text-aux opacity-90 flex-1 min-w-0 truncate">
                    {b.label}<span className="opacity-60"> · {tot[b.id].cant}</span>
                  </span>
                  <span className="text-aux font-bold whitespace-nowrap">
                    {unaMoneda ? fmt(tot[b.id].total, unaMoneda) : '—'}
                  </span>
                  <span className="text-aux opacity-55 w-8 text-right tabular-nums">
                    {Math.round((tot[b.id].total / tot.total) * 100)}%
                  </span>
                  <span className="opacity-50 flex-shrink-0">›</span>
                </button>
              ) : null)}
            </div>
            {/* ⚠️ v2.705.0: qué es cada color, UNA vez y acá, donde aparecen por
                primera vez. Cada tarjeta abierta ya no lo repite. */}
            <p className="text-nota opacity-60 mt-1 leading-relaxed">
              {BLOQUES_RESUMEN.filter(b => tot[b.id].total > 0)
                .map(b => `${b.label}: ${b.ayuda.charAt(0).toLowerCase()}${b.ayuda.slice(1)}`).join(' · ')}.
              {' '}Tocá uno para ver qué hay adentro.
            </p>
          </>
        )}
      </div>
      )}

      {/* ─── v2.727.0: DE DÓNDE VIENE CADA PESO — los cuatro colores del cuadro
          negro, ahora su propia sección: lo nuevo, lo arrastrado, el FLEX y los
          cargos. Cada uno sigue abriendo su ventana. ─── */}
      {unaMoneda && tot.total > 0 && (
        <div className="space-y-2">
          <TituloPlegable abierto={verDeDonde} onToggle={() => setVerDeDonde(v => !v)}>
            <span className="text-aux font-semibold text-gray-500 uppercase tracking-wide">🎨 De dónde viene cada peso</span>
          </TituloPlegable>
          {verDeDonde && (
            <div className="rounded-xl border border-gray-200 px-3 py-2">
              <div className="flex gap-px h-1.5 rounded-full overflow-hidden bg-gray-100 mb-1" aria-hidden>
                {BLOQUES_RESUMEN.map(b => tot[b.id].total > 0 ? (
                  <div key={b.id} className={b.barra}
                       style={{ width: `${(tot[b.id].total / tot.bruto) * 100}%`, minWidth: '3px' }} />
                ) : null)}
              </div>
              {BLOQUES_RESUMEN.map(b => tot[b.id].total > 0 ? (
                <button key={b.id} type="button" title={`Ver el detalle de ${b.label}`}
                        onClick={() => setBloqueAbierto({ id: b.id, tarjeta: null })}
                        className="w-full block py-2 text-left rounded-lg hover:bg-gray-50 transition-colors">
                  <span className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${b.barra}`} />
                  <span className="text-aux text-gray-700 flex-1 min-w-0 leading-tight">
                    {b.label}<span className="text-gray-500"> · {tot[b.id].cant}</span>
                  </span>
                  <span className="text-aux font-semibold text-gray-900 tabular-nums whitespace-nowrap">{fmt(tot[b.id].total, unaMoneda)}</span>
                  <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
                    {Math.round((tot[b.id].total / tot.bruto) * 100)}%
                  </span>
                  <span className="text-gray-400 flex-shrink-0">›</span>
                  </span>
                  {/* v2.771.0: contra el resumen anterior y el promedio, con sus barritas */}
                  {comparacionBloques?.anterior && (() => {
                    const fila = comparacionBloques.filas.find(x => x.id === b.id)
                    return fila ? (
                      <span className="block pl-4" data-comparacion-bloque={b.id}>
                        <ComparacionDeFila anterior={comparacionBloques.anterior} fila={fila}
                                           titulo={`${b.label} · resumen a resumen`} />
                      </span>
                    ) : null
                  })()}
                </button>
              ) : null)}
              <p className="text-nota text-gray-500 mt-1 leading-relaxed">
                {BLOQUES_RESUMEN.filter(b => tot[b.id].total > 0)
                  .map(b => `${b.label}: ${b.ayuda.charAt(0).toLowerCase()}${b.ayuda.slice(1)}`).join(' · ')}.
                {' '}Tocá uno para ver qué hay adentro.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ─── v2.704.0: DE QUÉ TARJETA SALE EL TOTAL — un solo bloque ───
          Arriba había "💳 Por tarjeta" (v2.675.0) y abajo "Tarjeta por
          tarjeta" (v2.396.0): el mismo número dos veces. Quedó este, más
          completo, pegado al total negro y de mayor a menor.
          ─── v2.396.0: el mismo reparto, tarjeta por tarjeta ───
          Acá había una tabla de seis columnas con min-width 520px: en el
          teléfono se salía de la pantalla, el total quedaba cortado contra el
          borde y había que arrastrar de costado para leer una fila. Una tabla
          sirve cuando querés recorrer una columna con el ojo, y con tres
          tarjetas eso no pasa: lo que se busca es el número de cada una y de
          qué está hecho.

          Así que ahora es una card por tarjeta, plegable, como el resto de la
          app: cerrada muestra el total, la barrita de composición y si está
          saldada; abierta, los cuatro bloques con su cantidad y su porcentaje. */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <TituloPlegable abierto={verPorTarjeta} onToggle={() => setVerPorTarjeta(v => !v)}>
            <span className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
              Tarjeta por tarjeta
            </span>
            {!verPorTarjeta && <span className="text-nota text-gray-500">· {filas.length} {filas.length === 1 ? 'tarjeta' : 'tarjetas'}</span>}
          </TituloPlegable>
          {verPorTarjeta && filas.length > 1 && (
            <button type="button"
                    onClick={() => setAbiertas(todasAbiertas ? new Set() : new Set(filas.map(f => f.t.id)))}
                    className="text-aux font-medium text-brand-600 hover:text-brand-700">
              {todasAbiertas ? '▴ Plegar todas' : '▾ Abrir todas'}
            </button>
          )}
        </div>

        {verPorTarjeta && [...filas].sort((a, b) => b.neto - a.neto).map(f => {
          const d = f.d
          const mo = f.t.moneda || 'ARS'
          const abierta = abiertas.has(f.t.id)
          // v2.543.0: lo que se muestra es el NETO, igual que en la card de la
          // tarjeta. Con el bruto, "faltan" daba de más justo por los créditos.
          const pctTotal = tot.bruto > 0 && unaMoneda ? Math.round((d.total / tot.bruto) * 100) : null
          const restaT = Math.max(f.neto - f.saldado, 0)
          const saldadaT = f.neto > 0 && restaT < 1
          const planesT = planesDelResumen(f.cuotas)
          return (
            <div key={f.t.id} id={`resumen-tarjeta-${f.t.id}`} className="rounded-xl border border-gray-200 overflow-hidden">
              <button type="button"
                      onClick={() => setAbiertas(prev => {
                        const n = new Set(prev)
                        n.has(f.t.id) ? n.delete(f.t.id) : n.add(f.t.id)
                        return n
                      })}
                      className="w-full text-left px-3 py-2.5 bg-white hover:bg-gray-50 transition-colors">
                <div className="flex items-center gap-2">
                  <span className={`text-gray-400 transition-transform ${abierta ? 'rotate-90' : ''}`}>›</span>
                  {/* el color de la tarjeta, el de su card */}
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: f.t.color || '#7c3aed' }} />
                  <p className="text-cuerpo font-semibold text-gray-800 flex-1 min-w-0 truncate">
                    {f.t.icono || '💳'} {f.t.nombre}
                  </p>
                  <p className="text-cuerpo font-bold text-gray-900 whitespace-nowrap text-right">
                    {fmt(soloMio && f.terceros > 0 ? f.tuyo : f.neto, mo)}
                    {soloMio && f.terceros > 0 && <span className="block text-nota font-normal text-indigo-600">👤 −{fmt(f.terceros, mo)} de otros</span>}
                  </p>
                </div>
                {f.credito > 0 && (
                  <p className="text-nota text-emerald-700 mt-0.5 ml-5">
                    💚 {fmt(d.total, mo)} de cuotas − {fmt(f.credito, mo)} de créditos
                  </p>
                )}

                {/* La composición de ESTA tarjeta, con los mismos colores del total */}
                {d.total > 0 && (
                  <div className="flex gap-0.5 h-1.5 rounded-full overflow-hidden bg-gray-100 mt-1.5 ml-5">
                    {BLOQUES_RESUMEN.map(b => d[b.id].total > 0 ? (
                      <div key={b.id} className={b.barra}
                           style={{ width: `${(d[b.id].total / d.total) * 100}%`, minWidth: '3px' }} />
                    ) : null)}
                  </div>
                )}

                <div className="flex items-center gap-2 mt-1 ml-5">
                  {/* ⚠️ v2.705.0: Saldada = lo pagado + refinanciado cubre el neto;
                      Pendiente = lo que falta. "Revisado" es otra cosa (tu marca
                      en la card) y acá no aparece. */}
                  {saldadaT ? (
                    <span className="text-nota font-semibold text-emerald-600">✓ Saldada</span>
                  ) : restaT > 0 ? (
                    <span className="text-nota font-semibold text-amber-600">
                      ⚠ Pendiente: {fmt(restaT, mo)}
                    </span>
                  ) : null}
                  {pctTotal !== null && (
                    <span className="text-nota text-gray-500">{pctTotal}% del total</span>
                  )}
                </div>
              </button>

              {abierta && (
                <div className="px-3 pb-3 pt-1 bg-gray-50/70 border-t border-gray-100 space-y-1">
                  {BLOQUES_RESUMEN.map(b => d[b.id].cant > 0 ? (
                    <button key={b.id} type="button" title={`Ver el detalle de ${b.label} en ${f.t.nombre}`}
                            onClick={() => setBloqueAbierto({ id: b.id, tarjeta: f.t.id })}
                            className="w-full block py-2 -my-1 text-left rounded-lg hover:bg-gray-100 transition-colors">
                      <span className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${b.barra}`} />
                      <span className="text-aux text-gray-700 flex-1 min-w-0 truncate">
                        {b.label}
                        <span className="text-gray-500"> · {d[b.id].cant}</span>
                      </span>
                      <span className="text-aux font-semibold text-gray-800 whitespace-nowrap">
                        {fmt(d[b.id].total, mo)}
                      </span>
                      <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
                        {Math.round((d[b.id].total / d.total) * 100)}%
                      </span>
                      <span className="text-gray-400 flex-shrink-0">›</span>
                      </span>
                      {/* v2.772.0: la misma comparación que la general, de ESTA tarjeta */}
                      {(() => {
                        const comp = comparacionPorTarjeta[f.t.id]
                        const fila = comp?.anterior ? comp.filas.find(x => x.id === b.id) : null
                        return fila ? (
                          <span className="block pl-4" data-comparacion-bloque-tarjeta={`${f.t.id}|${b.id}`}>
                            <ComparacionDeFila anterior={comp.anterior} fila={fila}
                                               titulo={`${b.label} · ${f.t.nombre}`} />
                          </span>
                        ) : null
                      })()}
                    </button>
                  ) : null)}
                  {/* v2.543.0: y la misma tarjeta abierta por plan, con los
                      colores de siempre. Es la pregunta que uno se hace
                      enseguida: "¿esto de cuántas cuotas es?". */}
                  {planesT.length > 0 && (
                    <div className="pt-1.5 mt-1 border-t border-gray-200 flex flex-wrap gap-1.5">
                      {planesT.map(pl => {
                        const e2 = ESTILOS_PLAN[colorDeGrupo(pl.grupo, coloresPlan)] || ESTILOS_PLAN.slate
                        return (
                          <span key={String(pl.grupo)}
                                className={`text-nota font-semibold px-2 py-1 rounded-full ${e2.chip}`}>
                            {pl.nombre} · {pl.cant} · {fmt(pl.total, mo)}
                          </span>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>


      {/* ─── v2.545.0: LO QUE TERMINA EN ESTE RESUMEN ───
          "Tenemos todos los planes y todo a pagar, pero no tenemos nada de lo
          que se vence."

          Es la otra mitad de la película: además de cuánto pagás, cuántas de
          esas cuotas son la ÚLTIMA de su plan y cuánta cuota mensual se te
          libera a partir del mes que viene. Mismas definiciones que 📅 Vencim.
          (`vencimientos.js`), así los dos números coinciden. */}
      {(() => {
        const fin = terminanEnElResumen(todasLasCuotas)
        if (fin.cantidad === 0 || !unaMoneda) return null
        const ultimas = todasLasCuotas
          .filter(q => q.k === q.n && q.n > 1)
          .sort((a, b) => b.montoCuota - a.montoCuota)
        return (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
            <TituloPlegable abierto={verTermina} onToggle={() => setVerTermina(v => !v)} className="-my-1"
                            derecha={<span className="text-cuerpo font-bold text-emerald-900 whitespace-nowrap">{fmt(fin.total, unaMoneda)}</span>}>
              <span className="text-aux font-semibold text-emerald-900 uppercase tracking-wide">🔚 Qué termina y qué se libera</span>
            </TituloPlegable>
            {verTermina && (<>
            {/* ⚠️ v2.619.0: los dos números en TILES, no adentro del párrafo.
                Eran los mismos, pero había que pescarlos de una frase de tres
                renglones — y son justo los dos que uno viene a comparar. */}
            <TilesTerminan fin={fin} siguen={siguenDespuesDelResumen(todasLasCuotas)}
                           fmt={fmt} moneda={unaMoneda}
                           mesQueViene={mesLabel(sumarMeses(mesVer, 1)).toLowerCase()}
                           activo={cierreFiltro}
                           /* Cambiar de cajón suelta lo de más abajo: una
                              categoría o un plan que estaban en lo anterior
                              pueden no existir en lo nuevo. */
                           onFiltro={(c) => { setClaveFiltro(null); setCajonFiltro(null); setCierreFiltro(c) }} />
            {/* Lo que los tiles NO pueden decir: qué pasa a partir del mes que
                viene. El número ya está arriba, así que acá va la consecuencia. */}
            {/* ⚠️ v2.705.0: termina ≠ libera. El total del título es lo que se
                salda con este resumen; lo que deja de salir cada mes es otro número. */}
            <p className="text-aux text-emerald-800 leading-relaxed">
              <strong>Importante:</strong> el {fmt(fin.total, unaMoneda)} no es lo que se libera por
              mes. La liberación mensual real es <strong>{fmt(fin.libera, unaMoneda)}</strong>.
            </p>
            {ultimas.length > 0 && (
              <>
                <button type="button" onClick={() => setVerTerminan(v => !v)}
                        className="text-aux text-emerald-800 font-semibold py-2 text-left underline">
                  {verTerminan ? '▾ Ocultar' : '▸ Ver'} cuáles son
                </button>
                {verTerminan && (
                  <div className="rounded-lg bg-white border border-emerald-100 divide-y divide-emerald-50">
                    {ultimas.map(q => (
                      <div key={`${q.comp.id}-${q.k}`} className="flex items-center gap-2 px-2.5 py-2">
                        <span className="text-aux text-gray-800 flex-1 min-w-0 truncate">
                          {nombreEfectivo(q.comp)}
                          <span className="text-nota text-gray-500"> · {codigoCuota(q.k, q.n)} (la última)</span>
                          <span className="block text-nota text-gray-500 truncate">
                            {q._t?.icono || '💳'} {q._t?.nombre}
                          </span>
                        </span>
                        <span className="text-aux font-semibold text-emerald-700 whitespace-nowrap">
                          {fmt(q.montoCuota, q._t?.moneda || unaMoneda)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            </>)}
          </div>
        )
      })()}

      {/* ─── v2.543.0: EN QUÉ PLAN ESTÁ LA PLATA, sumando las tarjetas ───
          "Me gustaría que haya un lugar donde pueda ver la cantidad de cuotas
          en uno, la cantidad en tres, en total — un número global, más allá de
          que esté separado por las tres tarjetas."

          Los cuatro bloques de arriba contestan de DÓNDE viene (nueva,
          arrastrada, refinanciada, cargo). Esto contesta EN QUÉ PLAN: cuánto se
          te va este mes en compras de 1 pago, cuánto en las de 12. Mismos
          colores y mismos nombres que el detalle de cada tarjeta, incluidos los
          que hayas cambiado vos. */}
      {planes.length > 0 && unaMoneda && (
        <div className="space-y-2">
          {/* ⚠️ v2.627.0: "de este mes" en el título. Todo lo de esta sección son
              las cuotas que vencen en ESTE resumen, no lo que valen las compras
              — y a esta altura de la pantalla el "A pagar este mes" de arriba ya
              quedó lejos. */}
          <TituloPlegable abierto={verPorPlan} onToggle={() => setVerPorPlan(v => !v)}
                          derecha={!verPorPlan ? <span className="text-aux font-semibold text-gray-700 whitespace-nowrap">{fmt(tot.bruto, unaMoneda)}</span> : null}>
            <span className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
              Cómo se compone este resumen
            </span>
          </TituloPlegable>
          {verPorPlan && (<>
          <p className="text-nota text-gray-500 -mt-1">
            Qué estás pagando en este resumen, separado por tipo de obligación.
          </p>
          {/* ⚠️ v2.622.0: EL SUBTOTAL, ANTES DE LAS DIEZ FILAS.
              "Cuánta plata me están costando todos esos planes de cuotas" no se
              podía contestar sin sumar ocho renglones a mano. Y el Pago FLEX va
              en su propio cajón: no es consumo nuevo, es deuda reacomodada. */}
          <TilesPorTipoDePlan datos={porTipo}
                              deQue={cierreFiltro
                                ? `de ${CAJONES_DEL_CIERRE.find(c => c.id === cierreFiltro)?.nombre}`
                                : 'del resumen'}
                              moneda={unaMoneda} fmt={fmt}
                              activo={cajonFiltro}
                              comparar={cierreFiltro ? null : comparar}
                              onFiltro={(c) => { setClaveFiltro(null); setCajonFiltro(c) }} />
          {/* ─── v2.625.0: LA MISMA LENTE, PARA TODO EL CAJÓN ───
              "Para poder ver bien en qué se está yendo la plata en tema cuotas."
              Con el filtro puesto, la pregunta ya no es por un plan sino por
              todos juntos — y contestarla abriendo los ocho y sumando de memoria
              no es contestarla. */}
          {(cajonFiltro || cierreFiltro) && cuotasDelCajon.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 px-3 pb-3 space-y-2">
              <LenteDeCuotas cuotas={cuotasDelCajon} total={totalDelCajon}
                             lentes={LENTES} lente={lente} onLente={setLente}
                             claveActiva={claveFiltro} onClave={setClaveFiltro}
                             onDetalle={(k) => setDetalle({ clave: k, lente, cuotas: cuotasVista,
                                                            deQue: cajonFiltro
                                                              ? CAJONES_DE_PLAN.find(c => c.id === cajonFiltro)?.nombre
                                                              : '' })}
                             verMovs={verMovsCajon} onVerMovs={setVerMovsCajon}
                             moneda={unaMoneda} fmt={fmt} />
            </div>
          )}
          <div className="rounded-xl border border-gray-200 overflow-hidden divide-y divide-gray-100">
            {planesVista.map(pl => {
              const est = ESTILOS_PLAN[colorDeGrupo(pl.grupo, coloresPlan)] || ESTILOS_PLAN.slate
              const clave = String(pl.grupo)
              const abierto = planAbierto === clave
              // v2.544.0: las cuotas de ESTE plan, con su tarjeta puesta
              // v2.626.0: sale de `cuotasVista`, así lo que se abre adentro de un
              // plan es lo mismo que suma su renglón — y no el plan entero.
              const dentro = cuotasVista.filter(q => String(grupoDeCuota(q.comp, q.n)) === clave)
              // ⚠️ v2.646.0: y el renglón elegido adentro de ESTE plan.
              //
              // La v2.625.0 dejó esto sin conectar con un comentario que decía
              // "adentro de UN plan los renglones no se tocan: filtrar la lista
              // de abajo desde adentro de una de sus filas no querría decir
              // nada". Estaba mal. Lo que filtra no es la lista de planes: son
              // las CUOTAS DE ESE PLAN, que es justo lo que se viene a buscar
              // —"de las 63 de 1 pago, mostrame las 13 de Comidas"—.
              const dentroVista = (abierto && claveDentro && lenteActual)
                ? dentro.filter(q => lenteActual.clave(q) === claveDentro)
                : dentro
              const totalDentro = dentroVista.reduce((s2, q) => s2 + (Number(q.montoCuota) || 0), 0)
              return (
                <div key={clave}>
                  {/* v2.544.0: el renglón del plan se abre. Un plan de 61 cuotas
                      y $2.167.633 dice cuánto, pero no en qué se fue. */}
                  <button type="button"
                          onClick={() => { setPlanAbierto(abierto ? null : clave); setVerMovs(false); setClaveDentro(null) }}
                          title={abierto ? 'Cerrar este plan' : 'Ver qué hay adentro de este plan'}
                          className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-gray-50 transition-colors">
                    <span className="text-aux text-gray-400 w-3 shrink-0">{abierto ? '▾' : '▸'}</span>
                    <span className={`text-aux font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${est.chip}`}>
                      {pl.nombre}
                    </span>
                    <span className="text-aux text-gray-500 flex-1 min-w-0">
                      {unidadDePlan(pl.grupo, pl.cant)}
                    </span>
                    <span className="text-aux font-bold text-gray-800 whitespace-nowrap">
                      {fmt(pl.total, unaMoneda)}
                    </span>
                    <span className="text-nota text-gray-500 w-8 text-right tabular-nums">
                      {tot.bruto > 0 ? Math.round((pl.total / tot.bruto) * 100) : 0}%
                    </span>
                  </button>
                  {/* v2.774.0: el plan contra los resúmenes de atrás. Solo sin
                      filtros: con uno puesto el renglón suma una parte y la
                      comparación sería del plan entero. "Solo lo mío" no la tapa: los
                      montos de estos renglones son del banco y no cambian con él. */}
                  {!cajonFiltro && !claveFiltro && !cierreFiltro && comparacionPlanes?.anterior && (() => {
                    const fila = comparacionPlanes.filas.find(x => x.id === clave)
                    return fila ? (
                      <div className="px-3 pl-8 -mt-1 pb-2" data-comparacion-plan-global={clave}>
                        <ComparacionDeFila anterior={comparacionPlanes.anterior} fila={fila}
                                           titulo={`${pl.nombre} · todas las tarjetas`} />
                      </div>
                    ) : null
                  })()}

                  {abierto && (
                    <div className="px-3 pb-3 bg-gray-50/70 border-t border-gray-100 space-y-2 animate-slide-up">
                      <LenteDeCuotas cuotas={dentroVista} total={totalDentro}
                                     lentes={LENTES} lente={lente} onLente={setLente}
                                     claveActiva={claveDentro} onClave={setClaveDentro}
                                     onDetalle={(k) => setDetalle({ clave: k, lente,
                                                                    cuotas: dentroVista,
                                                                    deQue: pl.nombre })}
                                     verMovs={verMovs} onVerMovs={setVerMovs}
                                     moneda={unaMoneda} fmt={fmt} />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {/* ⚠️ v2.624.0: con un filtro puesto esta frase sería falsa —lo que se
              ve ya NO suma el resumen entero—, así que se calla. Lo que se está
              mirando lo dice el propio bloque de tiles, arriba. */}
          {!cajonFiltro && !claveFiltro && !cierreFiltro && (
            <p className="text-nota text-gray-500 leading-relaxed">
              Es el mismo resumen con otro corte: los colores de arriba dicen de dónde viene cada
              peso; esto, qué tipo de obligación es. Los dos suman {fmt(tot.bruto, unaMoneda)}.
            </p>
          )}
          </>)}
        </div>
      )}

      {/* ─── v2.727.0: TODOS LOS CONSUMOS, con la tarjeta de cada uno ─── */}
      {unaMoneda && todasLasCuotas.length > 0 && (
        <div className="space-y-2 scroll-mt-4" id="resumen-todos-los-consumos">
          <TituloPlegable abierto={verConsumos} onToggle={() => setVerConsumos(v => !v)}
                          derecha={!verConsumos ? <span className="text-nota text-gray-500 whitespace-nowrap">{todasLasCuotas.length} consumos</span> : null}>
            <span className="text-aux font-semibold text-gray-500 uppercase tracking-wide">🧾 Todos los consumos, con su tarjeta</span>
          </TituloPlegable>
          {verConsumos && (
            <ListaJuntas cuotas={todasLasCuotas} filtro={filtroLista} onFiltro={setFiltroLista}
                         fmt={fmt} moneda={unaMoneda} coloresPlan={coloresPlan} />
          )}
        </div>
      )}

      <p className="text-aux text-gray-500 leading-relaxed">
        {off === 0
          ? 'Es lo que vence en el resumen que estás pagando ahora (compras en 1 pago, cuotas y cargos), de todas las tarjetas.'
          : off < 0
            ? 'Es lo que venció en ese resumen (compras en 1 pago, cuotas y cargos), de todas las tarjetas.'
            : 'Es lo ya cargado que cae en ese resumen. Lo que compres de acá al cierre se va a sumar arriba de esto.'}
      </p>

      {/* v2.377.0: dónde está lo que este cuadro NO contesta */}
      <p className="text-aux text-gray-500 leading-relaxed">
        🔓 ¿Cuándo se te libera la plata? Eso lo contesta{' '}
        <strong className="text-gray-700">📊 Estado → 📅 Vencim.</strong>: qué plan termina en
        cada mes, en qué fecha vence cada resumen y cuánta cuota mensual te sacás de encima.
      </p>

      </>)}

      <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>

      {/* ⚠️ v2.648.0: la ventanita va ADENTRO de este modal, sobre él (z-[60] de
          `ModalBase`). Montarla afuera la dejaría detrás del resumen. */}
      {ventanaBloque && (
        <ModalBloqueResumen bloque={ventanaBloque.bloque} cuotas={ventanaBloque.cuotas}
                            totalResumen={ventanaBloque.totalResumen} serieDe={ventanaBloque.serieDe}
                            deQue={ventanaBloque.deQue} mes={mesVer}
                            moneda={unaMoneda || 'ARS'} fmt={fmt} nombreCat={nombreCat}
                            coloresPlan={coloresPlan}
                            onClose={() => setBloqueAbierto(null)} />
      )}
      {detalle && (
        <ModalDetalleClave clave={detalle.clave} cuotas={detalle.cuotas}
                           lente={detalle.lente} lentes={LENTES}
                           tarjetas={tarjetas} comprobantes={comprobantes}
                           mes={mesVer} moneda={unaMoneda} fmt={fmt}
                           deQue={detalle.deQue}
                           onClose={() => setDetalle(null)} />
      )}
    </ModalBase>
  )
}

// v2.310.0: EL HISTÓRICO, mes contra mes.
//
// Una barra por mes, del mismo alto y con el largo proporcional al total: así
// se comparan las DOS cosas a la vez, cuánto fue el resumen y de qué estaba
// hecho. Normalizar todas al 100% escondería que un mes fue la mitad que otro.
