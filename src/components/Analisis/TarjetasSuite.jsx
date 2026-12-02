// src/components/Analisis/TarjetasSuite.jsx
// Suite de tarjetas de crédito:
// - Una card por cada cuenta tipo tarjeta_credito
// - Deuda actual, resumen de ESTE mes (cuotas que vencen ahora) y PRÓXIMO resumen
// - Registrar gastos en 1 pago o cuotas (van al resumen del mes siguiente)
// - Pagar el resumen desde una cuenta real (transferencia interna: no toca el
//   balance neto del hogar, solo mueve plata de la cuenta a la tarjeta)

import { conPunteo } from '../../utils/punteoResumen' // v2.857.0
import { useMemo, useState, useEffect, useRef } from 'react'
import { useRecordado } from '../../hooks/useRecordado' // v2.701.0
import ChipSoloMio from './tarjetas/ChipSoloMio' // v2.701.0
import { ModalDetalleDeuda, ModalAuditarDeuda } from './ModalDeuda'   // v2.392.0
import { ModalLimite, ModalTopes } from './ModalTopes'   // v2.392.0
import DolaresDeLaTarjeta from './tarjetas/DolaresDeLaTarjeta' // v3.20.0
import { ModalEditarGasto, ModalGastoTarjeta, ModalPagarResumen,
         ModalPagosTarjeta, ModalPagarBanco, ModalMinimo } from './ModalesGasto'   // v2.392.0 · v2.394.0
import ModalFlex from './ModalFlex'   // v2.392.0: las refinanciaciones, en su archivo
import ModalBase from '../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import BarraMeses from '../UI/BarraMeses'   // v2.314.0: navegar los meses en Topes
import { useAuth }       from '../../context/AuthContext'
import { useHogar }      from '../../context/HogarContext'
import { useCuentas }    from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCategorias } from '../../context/CategoriasContext'
import { saldoDeTarjeta, estadoDelResumen, aPagarDelProximo, impagoQuePasaAlProximo } from '../../utils/saldoTarjeta' // v2.252.0
// v2.610.0: el total del banco en cualquier mes, sin recalcular cuotas acá
import { bancoEnMes } from '../../utils/bancoPorMes'
import { evaluarTopes } from '../../utils/topesTarjeta' // v2.253.0
// v2.376.0: el ingreso del hogar sale de un solo lado. La barra de "cuota
// comprometida" usaba `ingresoMensualPromedio` y las recomendaciones
// `diagnostico()`: dos promedios casi iguales, que en un mes con gastos y sin
// ingresos daban distinto y hacían dudar de los dos porcentajes.
import { diagnostico } from '../../utils/recomendaciones'
import { contribucionSobrante } from '../../utils/flujo'
import { porcentajeComprometido } from '../../utils/compromisoTarjetas' // v2.494.0 // v2.254.0
import { pendientesDelBanco, admitePagoJunto, totalDelBanco } from '../../utils/pagoBanco' // v2.258.0
import { useServicios }  from '../../context/ServiciosContext' // v2.211.0
import { eliminarComprobante, actualizarComprobante } from '../../services/comprobantesService'
import { buscarComercioPorNombre, crearComercio, actualizarComercio } from '../../services/comerciosService'
import { obtenerAnalisisDelHogar, eliminarAnalisis } from '../../services/analisisService'
import { formatMonto }   from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { estadoLimite, estadoLimiteCuotas } from '../../utils/limiteTarjeta' // v2.369.0 · v2.371.0
import { repartoDeTerceros, partirPorTercero } from '../../utils/terceros' // v2.556.0
import { ModalEditarRecarga } from '../Cuentas/DetalleCuenta'
import { fetchIA } from '../../utils/apiIA' // v2.333.0: la llamada a la IA va firmada
// v2.379.0: los grupos propios para separar los gastos de la tarjeta
import {
  fechasResumen,
  resumenesCerradosDe,
  resumenCerrado,
  mesDelPago,
  pagoMinimoDe,
  cuantosDetectados,
  esCargoFinanciero,
  grupoDeCuotaCrudo,
  esRefiPlan,
  BLOQUES_RESUMEN,
  porPlanDeCuotas,
  desgloseResumen,
  datosDeMes,
  cuotasDelGasto,
  creditosDelResumen,
  refinanciadoDelResumen,
  deudaPorCuotas,
  hoyMes,
  sumarMeses,
  mesLabel,
  fmtDia,
  deTercerosEnTarjeta,   // v2.556.0
} from '../../utils/tarjetas'
import { avisar, confirmar } from '../UI/Dialogos' // v2.456.0
import BarraEndeudamiento from './tarjetas/BarraEndeudamiento' // v2.457.0
import ModalExplicarNumeros from './tarjetas/ModalExplicarNumeros' // v2.457.0
import ModalHistorico from './tarjetas/ModalHistorico' // v2.457.0
import ModalGruposTarjeta from './tarjetas/ModalGruposTarjeta' // v2.457.0
import ModalResumenGlobal from './tarjetas/ModalResumenGlobal' // v2.457.0
import ResumenEjecutivoTarjeta from './tarjetas/ResumenEjecutivoTarjeta' // v3.25.0
import ModalCierres from './tarjetas/ModalCierres' // v2.457.0
import ModalImportarCuotas from './tarjetas/ModalImportarCuotas' // v2.457.0
import ModalLeerResumen from './tarjetas/ModalLeerResumen' // Analisador: lector sin IA
import ModalEditarCuenta from '../Cuentas/ModalEditarCuenta' // Analisador: editar la tarjeta desde ⋯ Más
import DetalleTarjeta from './tarjetas/DetalleTarjeta' // v2.457.0
import CuerpoTarjeta from './tarjetas/CuerpoTarjeta' // v2.723.0
export { ModalImportarCuotas }
export { ModalCierres }


export default function TarjetasSuite({ onVerAnalisis, importarPendiente = null, onImportarIniciado, onEmpezarConPdf }) {
  const { user }  = useAuth()
  const { hogar, setHogar } = useHogar()   // v2.379.0: setHogar para los grupos
  const { cuentas, aplicarComprobante, recargar, editar: editarCuenta } = useCuentas()
  const dir = useDirectorio()
  const { categorias } = useCategorias()
  const { servicios } = useServicios()   // v2.211.0: imputar el gasto a un servicio
  const { oculto } = useOcultarSaldos()
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)

  const tarjetas = cuentas.filter(c => c.tipo === 'tarjeta_credito')
  const comprobantes = dir?.comprobantes || []
  const comercios = dir?.comercios || []
  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []

  const [registrando, setRegistrando] = useState(null) // { tarjeta, inicial? } para registrar gasto
  const [pagando,     setPagando    ] = useState(null) // tarjeta para pagar resumen
  const [minimando,   setMinimando  ] = useState(null) // v2.394.0: cargar el pago mínimo
  const [expandida,   setExpandida  ] = useState(null) // id tarjeta con detalle abierto
  const [explicando,  setExplicando ] = useState(null) // v2.169.0: tarjeta con el modal de ayuda abierto
  const [tabDetalle,  setTabDetalle ] = useState('mes') // tab inicial del detalle al abrirlo
  const [mesDetalle,  setMesDetalle ] = useState(0)     // mes inicial (0 = resumen actual, 1 = próximo)
  const [filtroDetalle, setFiltroDetalle] = useState('todas') // filtro inicial del resumen

  // v2.50.0: los números del header son la navegación — un toque abre su detalle
  const abrirDetalle = (t, tab, mes = 0, filtro = 'todas') => {
    const mismaConfig = expandida === t.id && tabDetalle === tab && mesDetalle === mes && filtroDetalle === filtro
    setTabDetalle(tab)
    setMesDetalle(mes)
    // Analisador: en la vista de una tarjeta el detalle no se cierra: tocar de nuevo el mismo filtro lo saca
    if (detalleDe && mismaConfig) { setFiltroDetalle('todas'); return }
    setFiltroDetalle(filtro)
    setExpandida(mismaConfig && !detalleDe ? null : t.id)
  }
  const [extrayendo,  setExtrayendo ] = useState(null) // id tarjeta leyendo comprobante con IA
  const [cargando,    setCargando   ] = useState(null) // tarjeta con el selector de carga abierto
  const [verPagos,    setVerPagos   ] = useState(null) // v2.60.0: tarjeta con el panel de pagos abierto
  const [verCierres,  setVerCierres ] = useState(null) // v2.235.0: cierres de todos los resúmenes
  const [menuTarjeta, setMenuTarjeta] = useState(null)
  const [solapaMas, setSolapaMas] = useState('revisar')   // Analisador: ⋯ Más con solapas
  const [verFlex, setVerFlex] = useState(null)   // v2.303.0: refinanciaciones
  const [verHistorico, setVerHistorico] = useState(null) // v2.310.0
  const [verResumenGlobal, setVerResumenGlobal] = useState(false) // v2.313.0
  // v3.25.0: 🧠 el resumen ejecutivo de una tarjeta (o de todas: [ids])
  const [ejecutivoDe, setEjecutivoDe] = useState(null)
  // v2.701.0: 👤 mirar los totales sin las compras de otros (preferencia de este teléfono)
  const [soloMio, setSoloMio] = useRecordado('gf_tarjetas_solo_lo_mio', false)
  const [topando,    setTopando   ] = useState(null) // v2.253.0: topes de consumo
  const [limitando,  setLimitando ] = useState(null) // v2.369.0: límite de la tarjeta
  const [verGrupos,  setVerGrupos ] = useState(false) // v2.379.0: mis grupos de gasto
  const [auditando,  setAuditando ] = useState(null)  // v2.383.0: revisar la deuda
  const [verDeuda,   setVerDeuda  ] = useState(null)  // v2.386.0: el detalle de lo que falta
  // v2.370.0: la card se navega mes a mes. El offset es por tarjeta: cada una
  // puede estar mirando un mes distinto sin pisarse.
  const [mesCard,    setMesCard   ] = useState({})
  // ─── v2.714.0: 🔗 EL MISMO MES EN EL BANCO Y EN LAS TARJETAS ───
  // "Que los selectores marquen el mismo mes." Es opcional y se recuerda en el
  // teléfono: prendido, la barra del banco y la de cada card mueven UN mes
  // común; apagado, cada una navega sola, como siempre.
  const [mesSincronizado, setMesSincronizado] = useRecordado('gf_tarjetas_mes_sincronizado', false)
  const [mesComun, setMesComun] = useState(0)
  // v2.531.0: LA BARRA DE ARRIBA MUEVE TAMBIÉN LA DE ABAJO.
  //
  // Había dos estados para el mismo mes —`mesCard` (el de la card) y
  // `mesDetalle` (el del detalle)— y la barra de arriba solo tocaba el primero:
  // pasabas la card a agosto y abajo seguía listándose septiembre. Dos números
  // del mismo resumen en la misma pantalla, contando meses distintos.
  //
  // La card manda: si moviste su mes, todo lo que está abajo es de ese mes.
  // (Al revés no: la barra del detalle sigue siendo la fina, y es la que usan
  // los tiles "Próximo" para abrir OTRO resumen sin mover la card.)
  const moverMesCard = (t, o) => {
    if (mesSincronizado) {
      setMesComun(o)
      if (expandida && tabDetalle === 'mes') setMesDetalle(o)
      return
    }
    setMesCard(m => ({ ...m, [t.id]: o }))
    if (expandida === t.id && tabDetalle === 'mes') setMesDetalle(o)
  }
  const offsetCard = (t) => mesSincronizado ? mesComun : (mesCard[t.id] || 0)
  const [pagandoBanco, setPagandoBanco] = useState(null) // v2.258.0: pago único del banco
  const [verFechasDe,  setVerFechasDe ] = useState(null) // v2.258.0: fechas del resumen, desde el menú ⋯

  // v2.54.3: ocultar/mostrar los resúmenes analizados por tarjeta (se recuerda en el dispositivo)
  const [analisisOcultos, setAnalisisOcultos] = useState(() => {
    try { return JSON.parse(localStorage.getItem('tarjetas_analisisOcultos') || '{}') } catch { return {} }
  })
  const toggleAnalisisOcultos = (tid) => {
    setAnalisisOcultos(prev => {
      const next = { ...prev, [tid]: !prev[tid] }
      try { localStorage.setItem('tarjetas_analisisOcultos', JSON.stringify(next)) } catch {}
      return next
    })
  }
  const [editGasto,   setEditGasto  ] = useState(null) // { comp, tarjeta } gasto en edición

  // v2.48.0: eliminar un gasto de tarjeta desde el detalle.
  // v2.53.2: si es parte de una recarga (recarga_id), borra también su par.
  const eliminarGasto = async (comp) => {
    const vinculados = comp.recarga_id
      ? comprobantes.filter(c => c.recarga_id === comp.recarga_id && c.id !== comp.id)
      : []
    const msg = vinculados.length > 0
      ? `Este gasto es una RECARGA CON TARJETA: se borra también el ingreso en la cuenta destino. ¿Eliminás ambos?`
      : `¿Eliminás el gasto de ${formatMonto(comp.monto)} en ${comp.receptor || 'este comercio'}?`
    if (!await confirmar(msg)) return
    try {
      await eliminarComprobante(comp.id)
      for (const v of vinculados) await eliminarComprobante(v.id)
      if (dir?.recargar) await dir.recargar()
      await aplicarComprobante(); await recargar()
    } catch (e) { console.error(e); avisar('Error al eliminar') }
  }

  // v2.45.0: subir un comprobante (foto/PDF) directo a la tarjeta:
  // la IA extrae monto/comercio/fecha/cuotas y abre el modal precargado
  const subirComprobanteTarjeta = async (t, file) => {
    if (!file) return
    setExtrayendo(t.id)
    try {
      const imageBase64 = await new Promise((res, rej) => {
        const r = new FileReader()
        r.onload = () => res(r.result.split(',')[1])
        r.onerror = () => rej(new Error('No pude leer el archivo'))
        r.readAsDataURL(file)
      })
      const resp = await fetchIA({ imageBase64, mediaType: file.type })
      if (!resp.ok) throw new Error(`Error ${resp.status}`)
      const json = await resp.json()
      let d = json.data || {}
      if (typeof d === 'string') d = JSON.parse(d.replace(/```json|```/g, '').trim())
      setRegistrando({
        tarjeta: t,
        inicial: {
          monto:    d.monto || '',
          fecha:    /^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '') ? d.fecha : null,
          comercio: d.receptor || '',
          concepto: d.concepto || '',
          cuotas:   Number(d.cuotas) || 1,
        },
      })
    } catch (e) {
      console.error(e)
      avisar('No pude leer el comprobante. Se abre el formulario para cargarlo a mano.')
      setRegistrando({ tarjeta: t })
    } finally {
      setExtrayendo(null)
    }
  }

  // v2.45.0: editar el concepto de un gasto desde el detalle de la tarjeta.
  // v2.46.0: además APRENDE — guarda el concepto en la agenda de comercios
  // (campo concepto_tarjeta); la próxima importación del mismo comercio ya
  // viene con el concepto puesto.
  const guardarConcepto = async (comp, texto) => {
    await actualizarComprobante(comp.id, { concepto: texto })
    try {
      if (texto && comp.receptor?.trim()) {
        const existente = await buscarComercioPorNombre(hogar.id, comp.receptor)
        if (existente) {
          await actualizarComercio(existente.id, { concepto_tarjeta: texto })
        } else {
          const id = await crearComercio({ nombre: comp.receptor.trim(), categoria: comp.categoria || 'otro' }, hogar.id, user)
          await actualizarComercio(id, { concepto_tarjeta: texto })
        }
      }
    } catch (e) { console.warn('No pude aprender el concepto:', e) }
    try {
      if (dir?.recargar) await dir.recargar()
      await aplicarComprobante(); await recargar()
    } catch (e) { console.warn(e) }
  }

  // v2.57.0: guardar cambios puntuales de un gasto desde el detalle
  // (fecha editada inline en Movs, o el check de "controlado")
  const guardarCamposGasto = async (comp, cambios) => {
    await actualizarComprobante(comp.id, cambios)
    try {
      if (dir?.recargar) await dir.recargar()
      await aplicarComprobante(); await recargar()
    } catch (e) { console.warn(e) }
  }

  // v2.234.0: destildar en bloque los ✅ para volver a controlar un resumen de
  // cero. Recibe los comprobantes ya filtrados por quien llama (así se puede
  // destildar solo el resumen que estás mirando y no toda la tarjeta).
  const destildarControlados = async (comps, queDice) => {
    const controlados = comps.filter(c => c.controlado)
    if (controlados.length === 0) { avisar('No hay movimientos controlados para destildar.'); return }
    if (!await confirmar(`¿Destildar los ${controlados.length} ✅ de ${queDice}?\n\nNo se borra ni se modifica ningún gasto: solo se limpian las marcas de control para que puedas volver a cruzarlo contra el resumen.`)) return
    for (const c of controlados) await actualizarComprobante(c.id, { controlado: false })
    try {
      if (dir?.recargar) await dir.recargar()
      await aplicarComprobante(); await recargar()
    } catch (e) { console.warn(e) }
  }

  // v2.59.0: override manual de las fechas de un resumen puntual (cierre/vence)
  const guardarFechasResumen = async (tarjetaId, mesKey, campo, valorIso) => {
    const t = tarjetas.find(x => x.id === tarjetaId)
    const overrides = { ...(t?.fechasResumenOverride || {}) }
    overrides[mesKey] = { ...(overrides[mesKey] || {}), [campo]: valorIso || null }
    await editarCuenta(tarjetaId, { fechasResumenOverride: overrides })
  }

  // v2.857.0: el punteo de la vista "Como el resumen" (tildes + orden del
  // papel), en la tarjeta y por mes. No toca el ✅ `controlado` de las compras.
  const guardarPunteoResumen = async (tarjetaId, mesKey, punteo) => {
    const t = tarjetas.find(x => x.id === tarjetaId)
    await editarCuenta(tarjetaId, { punteoResumen: conPunteo(t?.punteoResumen, mesKey, punteo) })
  }

  // v2.239.0: el pago mínimo de un resumen puntual, guardado en la tarjeta
  const guardarPagoMinimo = async (t, mesKey, monto) => {
    const actual = { ...(t?.pagoMinimoPorMes || {}) }
    actual[mesKey] = Number(monto) || 0
    await editarCuenta(t.id, { pagoMinimoPorMes: actual })
  }

  // v2.394.0: el mínimo más las tasas, desde su propia pantalla. Las tasas se
  // mezclan con las que haya dejado el analizador de resúmenes en vez de
  // pisarlas: la IA sabe leer la TEM y la punitoria, que acá no se piden.
  const guardarMinimoYTasas = async (t, mesKey, { minimo, tna, cft }) => {
    const mins = { ...(t?.pagoMinimoPorMes || {}) }
    mins[mesKey] = Number(minimo) || 0
    const fins = { ...(t?.financiacionPorMes || {}) }
    fins[mesKey] = { ...(fins[mesKey] || {}),
                     minimo: Number(minimo) || 0,
                     tna: Number(tna) || 0,
                     cft: Number(cft) || 0 }
    await editarCuenta(t.id, { pagoMinimoPorMes: mins, financiacionPorMes: fins })
  }

  // v2.253.0: los topes viven en la tarjeta, al lado del límite del banco
  const guardarTopes = async (t, topes) => {
    await editarCuenta(t.id, { topes })
  }

  // v2.369.0: el límite de la tarjeta y con qué criterio se calcula el disponible
  const guardarLimite = async (t, limite) => {
    await editarCuenta(t.id, { limite })
  }

  // v2.152.0: cerrar / reabrir el resumen de un mes de una tarjeta
  const toggleResumenCerrado = async (t, mesKey) => {
    const actuales = resumenesCerradosDe(t)
    const cerrado = actuales.includes(mesKey)
    const nombreMes = mesLabel(mesKey)
    if (cerrado) {
      if (!await confirmar(`¿Reabrir el resumen de ${nombreMes} de ${t.nombre}?\n\nVuelve a quedar como pendiente de revisar.`)) return
    } else {
      if (!await confirmar(`¿Cerrar el resumen de ${nombreMes} de ${t.nombre}?\n\nEs un recordatorio de que ya lo revisaste e importaste: si después intentás importar ese mismo resumen, te avisa. No bloquea nada.`)) return
    }
    const proximos = cerrado
      ? actuales.filter(m => m !== mesKey)
      : [...actuales, mesKey].sort()
    // editarCuenta ya recarga las cuentas
    try {
      await editarCuenta(t.id, { resumenesCerrados: proximos })
    } catch (e) { console.error(e); avisar('No pude guardar el estado del resumen.') }
  }

  // Grupos plegados (por defecto abiertos): se guarda el estado en el dispositivo
  const [gruposCerrados, setGruposCerrados] = useState(() => {
    try { return JSON.parse(localStorage.getItem('gf_grupos_banco_cerrados') || '[]') } catch { return [] }
  })
  const toggleGrupo = (banco) => {
    setGruposCerrados(prev => {
      const next = prev.includes(banco) ? prev.filter(b => b !== banco) : [...prev, banco]
      try { localStorage.setItem('gf_grupos_banco_cerrados', JSON.stringify(next)) } catch {}
      return next
    })
  }

  // v2.237.0: ir a una tarjeta desde la fila de la ficha del banco.
  //
  // Tocar la fila solo hacía `setExpandida`, y el detalle se abre DENTRO de la
  // card, que está más abajo en la página —o ni siquiera existe, si el banco
  // estaba plegado—. Desde arriba parecía que el botón no andaba. Así que hay
  // que asegurarse de tres cosas: que el grupo esté abierto, que la tarjeta
  // quede expandida, y que la pantalla baje hasta ella.
  const cardRefs = useRef({})
  const [scrollA, setScrollA] = useState(null)
  useEffect(() => {
    if (!scrollA) return
    const el = cardRefs.current[scrollA]
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setScrollA(null)
  }, [scrollA])

  // v2.238.0: en un banco con varias tarjetas se muestra ENTERA solo la que
  // elegís en la ficha. Antes se dibujaban todas una abajo de la otra y había
  // que scrollear un montón para llegar a la segunda.
  const [tarjetaSel, setTarjetaSel] = useState(null)
  // v2.610.0: en qué mes está parada la ficha de cada banco. Va en un mapa
  // {banco: offset} y no en un estado suelto porque los bancos se dibujan en un
  // .map(): un hook por banco no se puede, y un offset compartido movería la
  // ficha de Naranja al tocar la de Nación.
  const [mesBanco, setMesBanco] = useState({})
  // La ficha del banco no mira atrás (min 0): sincronizado, si la card está
  // en un mes pasado la ficha queda en el de ahora.
  const offsetBanco = (banco) => mesSincronizado ? Math.max(0, mesComun) : (mesBanco[banco] || 0)
  const moverBanco = (banco, off) => {
    if (mesSincronizado) {
      setMesComun(off)
      if (expandida && tabDetalle === 'mes') setMesDetalle(off)
      return
    }
    setMesBanco(m => ({ ...m, [banco]: off }))
  }

  const irATarjeta = (banco, t) => {
    const cerrar = tarjetaSel === t.id
    setGruposCerrados(prev => {
      if (cerrar || !prev.includes(banco)) return prev
      const next = prev.filter(b => b !== banco)
      try { localStorage.setItem('gf_grupos_banco_cerrados', JSON.stringify(next)) } catch {}
      return next
    })
    setTarjetaSel(cerrar ? null : t.id)
    if (cerrar) { setExpandida(null); return }
    setTabDetalle('mes')
    setMesDetalle(0)
    setFiltroDetalle('todas')
    setExpandida(null)   // se abre la tarjeta, no su detalle: eso lo elegís vos
    setScrollA(t.id)
  }

  // v2.40.0: análisis de resúmenes guardados por tarjeta
  const [analisisGuardados, setAnalisisGuardados] = useState([])
  const [importando, setImportando] = useState(null) // { analisis, tarjeta }
  const [leyendoResumen, setLeyendoResumen] = useState(null) // Analisador: lector sin IA
  // Analisador: null = la lista de cards simples; un id = la vista completa del Gestor de esa tarjeta
  const [detalleDe, setDetalleDe] = useState(null)
  const [editandoTarjeta, setEditandoTarjeta] = useState(null)
  // Analisador: 🧹 vaciar / 🗑️ eliminar una tarjeta (services/vaciarTarjeta.js), con doble confirmación
  const borrarDatosDe = async (t, eliminar) => {
    if (!t || !hogar?.id) return
    setMenuTarjeta(null)
    const msg = eliminar
      ? `¿Eliminar "${t.nombre}" y TODO lo que tiene cargado?\n\nSe borran la tarjeta, sus compras, cuotas, devoluciones e importaciones. No se puede deshacer.`
      : `¿Vaciar "${t.nombre}"?\n\nSe borran todas sus compras, cuotas, devoluciones e importaciones. La tarjeta queda (con su nombre, cierre, vencimiento y límite) para importar de cero. No se puede deshacer.`
    if (!await confirmar(msg, { peligroso: true })) return
    if (!await confirmar('🛑 Última confirmación: ¿borrar todo?', { peligroso: true })) return
    try {
      const { vaciarTarjeta, eliminarTarjeta } = await import('../../services/vaciarTarjeta')
      const n = await (eliminar ? eliminarTarjeta(t.id, hogar.id) : vaciarTarjeta(t.id, hogar.id))
      if (eliminar) setDetalleDe(null)
      avisar(eliminar ? `Listo: se eliminó "${t.nombre}" con ${n} movimientos.` : `Listo: "${t.nombre}" quedó vacía (${n} movimientos borrados).`)
    } catch (e) {
      console.error(e)
      avisar('No pude terminar de borrar. Revisá la conexión y probá de nuevo (lo que se borró, quedó borrado).')
    }
  }
  // Analisador: 📥 empezar con el PDF — apenas la tarjeta (recién creada o elegida) está en la lista,
  // se abre la conciliación del Gestor con el resumen leído.
  useEffect(() => {
    if (!importarPendiente) return
    const t = tarjetas.find(x => x.id === importarPendiente.tarjetaId)
    if (!t) return
    setImportando({ analisis: importarPendiente.analisis, tarjeta: t })
    onImportarIniciado?.()
  }, [importarPendiente, tarjetas])   // eslint-disable-line react-hooks/exhaustive-deps

  const cargarAnalisis = () => {
    if (!hogar?.id) return
    obtenerAnalisisDelHogar(hogar.id).then(setAnalisisGuardados).catch(console.error)
  }
  // ⚠️ v2.895.0: el ID, no el objeto — el hogar escucha en vivo y cada ajuste
  // que cambie el otro releería todos los análisis.
  useEffect(() => { cargarAnalisis() }, [hogar?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleEliminarAnalisis = async (a) => {
    if (!await confirmar(`¿Eliminás el análisis de ${a.entidad || 'tarjeta'} ${a.periodo || ''}?`)) return
    try {
      await eliminarAnalisis(a.id)
      setAnalisisGuardados(prev => prev.filter(x => x.id !== a.id))
    } catch (e) { console.error(e); avisar('Error al eliminar') }
  }

  // v2.42.0: borrar en bloque los gastos que vinieron de resúmenes importados.
  // v2.46.0: los nuevos llevan el flag importado_resumen (así el concepto queda
  // libre para el usuario); los viejos se reconocen por el concepto.
  const esImportado = (c) => c.importado_resumen === true || String(c.concepto || '').startsWith('Importado del resumen')
  const borrarImportados = async (t) => {
    const importados = comprobantes.filter(c =>
      c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === t.id && esImportado(c)
    )
    if (importados.length === 0) { avisar('Esta tarjeta no tiene gastos importados de resúmenes.'); return }
    if (!await confirmar(`¿Borrás los ${importados.length} gastos importados de ${t.nombre}?\n\nLos gastos cargados a mano NO se tocan. Después podés reimportar desde el análisis.`)) return
    try {
      for (const c of importados) await eliminarComprobante(c.id)
      if (dir?.recargar) await dir.recargar()
      await aplicarComprobante(); await recargar()
    } catch (e) { console.error(e); avisar('Error al borrar. Puede que algunos sí se hayan borrado — recargá la página.') }
  }

  // ── Datos por tarjeta ──
  const dataPorTarjeta = useMemo(() => {
    const mesActual = hoyMes()
    const mesProximo = sumarMeses(mesActual, 1)
    const map = {}
    tarjetas.forEach(t => {
      map[t.id] = {
        cuotasEsteMes: [], cuotasProxMes: [], activas: [],
        totalEsteMes: 0, totalProxMes: 0, comprometidoFuturo: 0,
        comprasMesTotal: 0, comprasMesCant: 0,
        // v2.165.0: compras del CICLO en curso (las que van a caer en el próximo
        // resumen). Antes solo se contaba el mes calendario, que mezcla dos
        // ciclos cuando el cierre no es a fin de mes.
        comprasCicloTotal: 0, comprasCicloCant: 0, comprasCicloEnCuotas: 0,
        // v2.253.0: las compras del ciclo abiertas por plan de cuotas — es
        // contra esto que se miden los topes por plan.
        comprasCicloPorPlan: {},
        // v2.166.0: pagos de resumen hechos en el mes en curso, para saber si el
        // resumen que se paga ahora ya está cubierto
        pagadoEsteMes: 0, pagosEsteMes: 0,
        // v2.371.0: lo que falta pagar de las compras EN CUOTAS. Es contra esto
        // que Nación mide su sublímite de cuotas, que es aparte del general.
        pendienteEnCuotas: 0,
      }
    })
    const cierrePorTarjeta = Object.fromEntries(tarjetas.map(t => [t.id, t.diaCierre]))
    // v2.332.0: cuotasDelGasto ahora quiere la tarjeta entera (cierres exactos + resúmenes cerrados)
    const tarjetaPorId = Object.fromEntries(tarjetas.map(t => [t.id, t]))
    // v2.166.0: pagos de resumen del mes en curso, por tarjeta
    comprobantes.forEach(c => {
      if (!c.pago_resumen_tarjeta && !c.pago_tarjeta_credito) return
      const t = map[c.cuenta_destino_id]
      if (!t) return
      if (mesDelPago(c) !== mesActual) return   // v2.239.0: por resumen, no por fecha
      t.pagadoEsteMes += Number(c.monto) || 0
      t.pagosEsteMes  += 1
    })
    comprobantes.forEach(c => {
      if (c.tipo !== 'pago_tarjeta') return
      const t = map[c.cuenta_origen_id]
      if (!t) return
      const diaCierre = cierrePorTarjeta[c.cuenta_origen_id]
      // v2.50.2: compras hechas en el mes calendario en curso
      if (String(c.fecha || '').slice(0, 7) === mesActual) {
        t.comprasMesTotal += Number(c.monto) || 0
        t.comprasMesCant  += 1
      }
      // v2.165.0: ¿esta compra entra en el ciclo que todavía está abierto? Ese
      // ciclo es el que se va a facturar en el PRÓXIMO resumen. La cuota 1 de una
      // compra del ciclo actual vence el mes que viene.
      const cuotasDeC = cuotasDelGasto(c, tarjetaPorId[c.cuenta_origen_id] || diaCierre)
      if (cuotasDeC[0]?.mesVence === mesProximo) {
        t.comprasCicloTotal += Number(c.monto) || 0
        t.comprasCicloCant  += 1
        t.comprasCicloEnCuotas += cuotasDeC[0].montoCuota // lo que de eso cae al próximo
        // v2.253.0: los intereses y cargos NO son un consumo de 1 pago — no los
        // elegiste vos, así que no cuentan contra el tope de 1 pago.
        const gr = grupoDeCuotaCrudo(c, cuotasDeC.length) // v2.305.0: los topes son por plan de cuotas
        if (gr !== 'cargo') {
          t.comprasCicloPorPlan[gr] = (t.comprasCicloPorPlan[gr] || 0) + (Number(c.monto) || 0)
        }
      }
      cuotasDeC.forEach(q => {
        if (q.mesVence === mesActual) { t.cuotasEsteMes.push(q); t.totalEsteMes += q.montoCuota }
        if (q.mesVence === mesProximo) { t.cuotasProxMes.push(q); t.totalProxMes += q.montoCuota }
        if (q.mesVence > mesActual) t.comprometidoFuturo += q.montoCuota
        // v2.371.0: el sublímite de cuotas se libera cuota a cuota
        if (q.n > 1 && q.mesVence >= mesActual) t.pendienteEnCuotas += q.montoCuota
      })
      // Cuotas activas: gastos con cuotas que aún no terminaron
      const cuotas = cuotasDelGasto(c, tarjetaPorId[c.cuenta_origen_id] || diaCierre)
      const pendientes = cuotas.filter(q => q.mesVence >= mesActual)
      if (pendientes.length > 0) {
        // v2.265.0: el plan puede tener cuotas ya pagadas de entrada (FLEX), así
        // que el total sale de `q.n` y no de cuántas quedaron en la lista.
        const nTotal = cuotas[0].n
        map[c.cuenta_origen_id].activas.push({
          comp: c,
          n: nTotal,
          pagadas: nTotal - pendientes.length,
          montoCuota: cuotas[0].montoCuota,
          restante: pendientes.reduce((s, q) => s + q.montoCuota, 0),
        })
      }
    })
    // v2.268.0: los reintegros que el banco acredita en el propio resumen lo
    // hacen más barato. No son un consumo negativo (eso ensuciaría los totales
    // por plan y los topes): se restan acá, al final, y se muestran aparte.
    Object.entries(map).forEach(([tid, t]) => {
      t.creditoEsteMes = creditosDelResumen(comprobantes, tid, mesActual).total
      t.creditoProxMes = creditosDelResumen(comprobantes, tid, mesProximo).total
      t.totalEsteMes = Math.max(0, t.totalEsteMes - t.creditoEsteMes)
      t.totalProxMes = Math.max(0, t.totalProxMes - t.creditoProxMes)
      t.comprometidoFuturo = Math.max(0, t.comprometidoFuturo - t.creditoProxMes)
      // v2.365.0: el capital que refinanciaste con un FLEX no lo pagaste, pero
      // SALDA el resumen igual: para el banco ese resumen está cerrado. Se
      // guarda aparte de `pagadoEsteMes` para no decir que pagaste plata que no
      // saliste de tu cuenta, y `saldadoEsteMes` es el que hace las cuentas.
      t.refinanciadoEsteMes = refinanciadoDelResumen(comprobantes, tid, mesActual).total
      t.refinanciadoProxMes = refinanciadoDelResumen(comprobantes, tid, mesProximo).total
      t.saldadoEsteMes = Math.round((t.pagadoEsteMes + t.refinanciadoEsteMes) * 100) / 100
    })
    return map
  }, [comprobantes, tarjetas])

  // v2.153.0: las tarjetas se agrupan por BANCO EMISOR. Un banco puede tener
  // varias tarjetas (titular/adicional, Visa y Mastercard...) y lo que se paga
  // sigue siendo un resumen por tarjeta, pero ver el total del banco junto es
  // lo natural. Va DESPUÉS de dataPorTarjeta porque depende de sus totales.
  const gruposPorBanco = useMemo(() => {
    const map = new Map()
    tarjetas.forEach(t => {
      const nombreBanco = (t.banco || '').trim() || 'Sin banco'
      const clave = nombreBanco.toUpperCase()
      if (!map.has(clave)) map.set(clave, { banco: nombreBanco, tarjetas: [] })
      map.get(clave).tarjetas.push(t)
    })
    const mesRes = hoyMes()
    return [...map.values()].map(g => {
      // Los totales se acumulan por MONEDA: no se pueden sumar pesos con dólares
      const porMoneda = {}
      g.tarjetas.forEach(t => {
        const mo = t.moneda || 'ARS'
        const d = dataPorTarjeta[t.id] || {}
        const acc = porMoneda[mo] || (porMoneda[mo] = {
          deuda: 0, esteMes: 0, proxMes: 0, comprometido: 0, pagado: 0, aFavor: 0,
        })
        // v2.252.0: una tarjeta pagada de más no suma deuda al banco — suma a favor
        // v2.387.0: la deuda es lo que falta pagar, igual que en la card
        const st = saldoDeTarjeta(t)
        acc.deuda        += deudaPorCuotas(t, comprobantes, hoyMes()).total
        acc.aFavor       += st.aFavor
        acc.esteMes      += d.totalEsteMes || 0
        acc.proxMes      += d.totalProxMes || 0
        acc.comprometido += d.comprometidoFuturo || 0
        acc.pagado       += d.pagadoEsteMes || 0   // v2.236.0: para el ✅ del banco
      })
      return {
        ...g,
        porMoneda,
        // color del grupo: el de la primera tarjeta que tenga uno propio
        color: g.tarjetas.find(t => t.color)?.color || '#334155',
        cerrados: g.tarjetas.filter(t => resumenCerrado(t, mesRes)).length,
      }
    }).sort((a, b) => {
      // primero el banco con más deuda en pesos
      const da = a.porMoneda.ARS?.deuda || 0
      const db = b.porMoneda.ARS?.deuda || 0
      return db - da || a.banco.localeCompare(b.banco)
    })
  }, [tarjetas, dataPorTarjeta])

  // ⚠️ Estos hooks van ARRIBA del `return` de "no tenés tarjetas". Un hook del
  // otro lado de un return temprano hace que el componente corra 12 hooks en un
  // render y 13 en el siguiente, y React revienta con el error #310. Pasaba al
  // entrar con las cuentas todavía cargando: primero 0 tarjetas, después las reales.
  // v2.254.0: el número que mira un banco antes de prestarte — qué parte de lo
  // que entra por mes ya está comprometida en cuotas. Se toma la cuota del
  // PRÓXIMO resumen (la que todavía podés mover con lo que comprás hoy) contra
  // el ingreso mensual promedio de los últimos 3 meses cerrados.
  // v2.258.0: lo que falta pagar de cada tarjeta en el resumen en curso
  const pendienteDeTarjeta = (t) => {
    const d = dataPorTarjeta[t.id] || {}
    // v2.365.0: lo refinanciado con un FLEX ya no se debe ahora
    return Math.max(0, (d.totalEsteMes || 0) - (d.saldadoEsteMes ?? d.pagadoEsteMes ?? 0))
  }

  const endeudamiento = useMemo(() => {
    // v2.494.0: la cuota sale de `porcentajeComprometido`, la misma función que
    // usa 📊 Panorama. Antes cada pantalla sumaba por su cuenta —acá sobre
    // `totalProxMes`, allá sobre el mes en curso— y la app mostraba dos
    // porcentajes distintos de la misma plata.
    const ars = tarjetas.filter(t => (t.moneda || 'ARS') === 'ARS')
    // v2.391.0: de esa cuota, cuánto es refinanciar y cuánto son compras en
    // cuotas. No pesan igual: una cuota sin interés con inflación no aprieta lo
    // mismo que una opción elegida al 165% de CFT, y el número solo no lo dice.
    const refi = ars.reduce((s, t) =>
      s + (dataPorTarjeta[t.id]?.cuotasProxMes || [])
        .filter(q => esRefiPlan(q.comp) || esCargoFinanciero(q.comp))
        .reduce((s2, q) => s2 + (Number(q.montoCuota) || 0), 0), 0)
    const ing = diagnostico(comprobantes, { contribucion: contribucionSobrante, mesActual: hoyMes() })
    const { cuota, ...ratio } = porcentajeComprometido(tarjetas, comprobantes,
      { ingresoMensual: ing.entra, mesActual: hoyMes() })
    return { ...ratio, cuota,
             refi: Math.round(refi * 100) / 100,
             financiacion: Math.round((cuota - refi) * 100) / 100,
             mesesConDatos: ing.meses }
  }, [tarjetas, dataPorTarjeta, comprobantes])

  // v2.701.0: 👤 lo de otros en el resumen de AHORA de una tarjeta
  const tercerosAhora = (t) => partirPorTercero(dataPorTarjeta[t.id]?.totalEsteMes || 0,
    repartoDeTerceros(dataPorTarjeta[t.id]?.cuotasEsteMes || [], (q) => q.montoCuota).total).terceros

  if (tarjetas.length === 0) {
    return (
      <div className="card p-8 text-center">
        <div className="text-4xl mb-3">💳</div>
        <p className="text-cuerpo font-semibold text-gray-700 mb-1">Todavía no tenés tarjetas de crédito</p>
        <p className="text-aux text-gray-500">
          Tocá ➕ Agregar tarjeta, arriba: con el PDF del resumen o a mano.
          Después vas a ver toda la suite: deuda, resúmenes, cuotas y pagos.
        </p>
      </div>
    )
  }

  // ─── Analisador: LA CARD SIMPLE ───
  // Los números son los MISMOS que la card completa en el mes de hoy (offCard = 0): mismas
  // funciones y mismas cuentas que el bloque de abajo (dHoy, saldadoMonto, estRes, prox, deuda).
  const numerosDeCard = (t) => {
    const d = dataPorTarjeta[t.id] || { cuotasEsteMes: [], totalEsteMes: 0, totalProxMes: 0 }
    const mesRes = hoyMes()
    const saldoT = saldoDeTarjeta(t)
    const pend = deudaPorCuotas(t, comprobantes, mesRes)
    const saldadoMonto = d.saldadoEsteMes ?? d.pagadoEsteMes ?? 0
    const estRes = estadoDelResumen({ total: d.totalEsteMes, pagado: saldadoMonto, minimo: pagoMinimoDe(t, mesRes) })
    const prox = aPagarDelProximo(d.totalProxMes, saldoT.aFavor, impagoQuePasaAlProximo(d, saldadoMonto))
    const fRes = fechasResumen(mesRes, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesRes])
    return { d, mesRes, saldoT, pend, deuda: pend.total, estRes, prox, fRes, mesProx: sumarMeses(mesRes, 1) }
  }
  const mesConMayuscula = (k) => { const x = mesLabel(k) || ''; return x.charAt(0).toUpperCase() + x.slice(1) }
  // la vista de una tarjeta abre su detalle de entrada, en el resumen de ahora y sin filtros
  const verDetalle = (t) => {
    setDetalleDe(t.id); setExpandida(t.id); setTabDetalle('mes'); setMesDetalle(0); setFiltroDetalle('todas')
    window.scrollTo?.({ top: 0 })
  }
  const listaSimple = (() => {
    const totales = {}
    tarjetas.forEach(t => {
      const mo = t.moneda || 'ARS'
      totales[mo] = (totales[mo] || 0) + (dataPorTarjeta[t.id]?.totalEsteMes || 0)
    })
    return (
      <div className="space-y-3" data-lista-simple>
        {/* el "Total general" del Gestor, en una línea: tocándola se abre todo lo que hay que pagar,
            de todas las tarjetas juntas (con el desglose por categoría) */}
        <button type="button" onClick={() => setVerResumenGlobal(true)} data-total-simple
                className="w-full text-left rounded-xl bg-white border border-gray-200 px-3 py-2.5 hover:border-brand-300 transition-colors">
          <span className="block text-aux text-gray-600">
            Este mes pagás{' '}
            {Object.entries(totales).map(([mo, v], i) => (
              <span key={mo}>{i > 0 ? ' + ' : ''}<strong className="text-gray-900">{fmt(v, mo)}</strong></span>
            ))}
            {' '}entre {tarjetas.length} {tarjetas.length === 1 ? 'tarjeta' : 'tarjetas'}.
          </span>
          <span className="block text-nota font-semibold text-brand-700 mt-0.5">📋 Ver todo junto: mes a mes, por plan y por categoría ›</span>
        </button>
        {/* el resumen ejecutivo de TODAS va acá, en la lista; la vista de una tarjeta trae el suyo */}
        {tarjetas.map(t => {
          const n = numerosDeCard(t)
          const mo = t.moneda
          return (
            <div key={t.id} className="card overflow-hidden shadow-sm ring-1 ring-gray-200" data-card-simple={t.id}>
              <button type="button" onClick={() => verDetalle(t)} className="w-full text-left p-4 text-white"
                      style={{ background: `linear-gradient(135deg, ${t.color || '#334155'} 0%, #0f172a 130%)` }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-titulo font-bold truncate">{t.icono || '💳'} {t.nombre}</p>
                    <p className="text-aux opacity-70 truncate">
                      {[t.banco, t.ultimosDigitos ? `•••• ${t.ultimosDigitos}` : null].filter(Boolean).join(' · ') || 'Tarjeta de crédito'}
                    </p>
                  </div>
                  <span className="text-aux opacity-80 whitespace-nowrap">Ver todo ›</span>
                </div>
                <p className="text-aux opacity-75 mt-3">
                  {n.estRes.saldado ? '✅ Ya pagaste' : '📅 A pagar'} · {mesConMayuscula(n.mesRes)}
                  {n.fRes?.vence ? ` · vence ${fmtDia(n.fRes.vence)}` : ''}
                </p>
                <p className={`text-2xl font-bold leading-none mt-1 tabular-nums ${n.estRes.saldado ? 'line-through opacity-70' : ''}`}>
                  {fmt(n.d.totalEsteMes || 0, mo)}
                </p>
              </button>
              <div className="grid grid-cols-2 divide-x divide-gray-100 px-4 pt-3">
                <div className="pr-3">
                  <p className="text-nota uppercase tracking-wide text-gray-500">Próximo</p>
                  <p className="text-cuerpo font-bold text-gray-900 tabular-nums truncate">{fmt(n.prox.aPagar, mo)}</p>
                  <p className="text-nota text-gray-500 truncate">{mesConMayuscula(n.mesProx)}</p>
                </div>
                <div className="pl-3">
                  <p className="text-nota uppercase tracking-wide text-gray-500">{n.saldoT.aFavor > 0 ? '💚 A favor' : 'Deuda total'}</p>
                  <p className={`text-cuerpo font-bold tabular-nums truncate ${n.saldoT.aFavor > 0 ? 'text-emerald-700' : 'text-gray-900'}`}>
                    {n.saldoT.aFavor > 0 ? `+${fmt(n.saldoT.aFavor, mo)}` : fmt(n.deuda, mo)}
                  </p>
                  <p className="text-nota text-gray-500 truncate">
                    {n.saldoT.aFavor > 0 ? 'pagaste de más' : `${n.pend.cuotas} ${n.pend.cuotas === 1 ? 'cuota' : 'cuotas'} por vencer`}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 p-4" data-acciones-simple>
                <button onClick={() => setRegistrando({ tarjeta: t })} data-cargar-gasto
                        className="py-2 rounded-xl bg-brand-50 text-brand-700 text-aux font-semibold hover:bg-brand-100">➕ Cargar</button>
                <button onClick={() => setLeyendoResumen(t)} data-importar-resumen
                        className="py-2 rounded-xl bg-gray-100 text-gray-700 text-aux font-semibold hover:bg-gray-200">📥 Importar</button>
              </div>
            </div>
          )
        })}
        {onEmpezarConPdf && (
          <button type="button" onClick={onEmpezarConPdf} data-empezar-pdf
                  className="w-full py-2 rounded-xl text-aux font-semibold bg-white border border-dashed border-gray-300 text-gray-700 hover:border-brand-300">
            📥 Agregar o actualizar una tarjeta con el PDF del resumen
          </button>
        )}
        {tarjetas.length > 1 && (
          <button type="button" onClick={() => setEjecutivoDe(tarjetas.map(t => t.id))} data-abrir-ejecutivo-tarjetas
                  className="w-full py-2 rounded-xl text-aux font-semibold bg-white border border-brand-200 text-brand-700 hover:bg-brand-50">
            🧠 Resumen ejecutivo de todas las tarjetas
          </button>
        )}
      </div>
    )
  })()

  return (
    // v2.50.0: más aire entre tarjetas para que cada una se lea como un bloque
    // v2.153.0: agrupadas por banco emisor, con el total del banco arriba
    <div className="space-y-8">
      {/* Analisador: de entrada, la lista simple; la vista del Gestor, de una tarjeta por vez */}
      {!detalleDe && listaSimple}
      {detalleDe && (
        <button onClick={() => { setDetalleDe(null); setExpandida(null) }} data-volver-simple
                className="py-2 text-aux font-semibold text-brand-700 hover:text-brand-800">← Todas las tarjetas</button>
      )}
      {/* v2.254.0: salud del endeudamiento, arriba de todo */}
      {false && endeudamiento.pct !== undefined && (   // Analisador: fuera, con el Total general
        <BarraEndeudamiento datos={endeudamiento} fmt={fmt} />
      )}

      {/* v2.701.0: cuánto de lo que vence ahora en cada tarjeta es de otros. UNA
          cuenta —la de la card— que usan la ficha del banco, sus renglones y el
          total de todas: si cada bloque restara por su lado, no cerrarían. */}
      {/* v2.313.0: el total de TODAS las tarjetas, antes de bajar a cada una.
          Con más de una tarjeta el número que importa —cuánto hay que poner
          este mes— no estaba en ninguna pantalla: había que sumar de cabeza. */}
      {(() => {
        const conDatos = tarjetas.filter(t => (dataPorTarjeta[t.id]?.totalEsteMes || 0) > 0
                                           || (dataPorTarjeta[t.id]?.totalProxMes || 0) > 0)
        if (conDatos.length === 0 || true) return null   // Analisador: el Total general no va (la lista simple ya dice cuánto pagás)
        const monedas = [...new Set(conDatos.map(t => t.moneda || 'ARS'))]
        const totalMes = conDatos.reduce((s, t) => s + (dataPorTarjeta[t.id]?.totalEsteMes || 0), 0)
        const dg = desgloseResumen(conDatos.flatMap(t => dataPorTarjeta[t.id]?.cuotasEsteMes || []))
        // v2.701.0: lo de otros, tarjeta por tarjeta, con la misma cuenta que la card
        const tercerosMes = conDatos.reduce((s, t) => s + tercerosAhora(t), 0)
        const verMio = soloMio && tercerosMes > 0 && monedas.length === 1
        return (
          <div className="space-y-2">
          {tercerosMes > 0 && monedas.length === 1 && (
            <div className="flex justify-end">
              <ChipSoloMio activo={soloMio} onToggle={() => setSoloMio(v => !v)} terceros={tercerosMes}
                           fmt={fmt} moneda={monedas[0]} claro />
            </div>
          )}
          <button onClick={() => setVerResumenGlobal(true)}
                  className="w-full text-left rounded-2xl p-3.5 text-white shadow-lg transition-transform hover:scale-[1.01]"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #0f172a 140%)' }}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 sm:gap-3">
              <div className="min-w-0">
                <p className="text-aux uppercase tracking-widest opacity-70">📋 Total general · todas las tarjetas</p>
                <p className="text-2xl sm:text-3xl font-bold leading-none mt-1 tabular-nums">
                  {monedas.length === 1 ? fmt(verMio ? totalMes - tercerosMes : totalMes, monedas[0]) : `${conDatos.length} tarjetas`}
                </p>
                {verMio && (
                  <p className="text-nota opacity-80 mt-1">👤 solo lo tuyo · al banco {fmt(totalMes, monedas[0])} (incluye {fmt(tercerosMes, monedas[0])} de otros)</p>
                )}
              </div>
              <p className="text-aux opacity-70 sm:text-right leading-tight flex-shrink-0">
                {conDatos.length} {conDatos.length === 1 ? 'tarjeta' : 'tarjetas'}
                <br className="hidden sm:block" /><span className="sm:hidden"> · </span>ver detalle ›
              </p>
            </div>
            {/* v2.723.0: la barra, con su leyenda. Sola, de 3px, no se podía
                leer sin saber cómo estaba hecha. */}
            {dg.total > 0 && (
              <div className="mt-3" data-composicion-global>
                <div className="flex gap-0.5 h-1.5 rounded-full overflow-hidden bg-black/25" aria-hidden>
                  {BLOQUES_RESUMEN.map(b => dg[b.id].cant ? (
                    <div key={b.id} className={b.barra}
                         style={{ width: `${(dg[b.id].total / dg.total) * 100}%`, minWidth: '3px' }} />
                  ) : null)}
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1.5">
                  {BLOQUES_RESUMEN.map(b => dg[b.id].cant ? (
                    <span key={b.id} className="text-nota opacity-85 inline-flex items-center gap-1">
                      <span className={`w-2 h-2 rounded-full ${b.barra}`} aria-hidden />
                      {b.label} {Math.round((dg[b.id].total / dg.total) * 100)}%
                    </span>
                  ) : null)}
                </div>
              </div>
            )}
          </button>
          {/* v3.25.0: 🧠 todas las tarjetas, cada una con su cierre */}
          {monedas.length === 1 && (
            <button type="button" onClick={() => setEjecutivoDe(conDatos.map(t => t.id))} data-abrir-ejecutivo-tarjetas
                    className="w-full py-2 rounded-xl text-aux font-semibold bg-white border border-brand-200 text-brand-700 hover:bg-brand-50">
              🧠 Resumen ejecutivo de todas las tarjetas
            </button>
          )}
          </div>
        )
      })()}

      {gruposPorBanco.filter(g => detalleDe && g.tarjetas.some(t => t.id === detalleDe)).map(g => {
      // v2.310.0: con UNA sola tarjeta la ficha del banco es la misma tarjeta
      // otra vez — el mismo "a pagar ahora", la misma deuda total — y encima
      // obliga a un toque de más para llegar al detalle. Agrupar tiene sentido
      // cuando hay algo que agrupar; con una, se va directo a la tarjeta.
      const soloUna = g.tarjetas.length === 1 || !!detalleDe   // Analisador: de a una tarjeta, sin la ficha del banco
      const plegado = !soloUna && gruposCerrados.includes(g.banco)
      // ─── v2.610.0: LA FICHA DEL BANCO SE PUEDE MOVER DE MES ───
      //
      // "Me gustaría tener la barra de los meses para ver el total de ambas
      // tarjetas en base a los meses siguientes."
      //
      // ⚠️ En el mes 0 NO cambia nada: siguen los mismos números de siempre, con
      // lo pagado y el ✅. Recién al moverse aparece el total de ese resumen,
      // que es otra pregunta —"¿cómo viene noviembre?"— y no puede pisar a la
      // de ahora, que es la única accionable hoy.
      const offBanco = offsetBanco(g.banco)
      const mesDelBanco = sumarMeses(hoyMes(), offBanco)
      const futuro = offBanco !== 0 ? bancoEnMes(g.tarjetas, comprobantes, mesDelBanco) : null
      const monedas = futuro
        ? Object.entries(futuro.porMoneda).map(([mo, v]) => [mo, {
            ...(g.porMoneda[mo] || {}), esteMes: v.total, cuotas: v.cuotas, futuro: true,
          }])
        : Object.entries(g.porMoneda)
      return (
      <div key={g.banco} className="space-y-4">
        {/* ─── v2.236.0: la ficha del banco.
            Antes eran cuatro números del mismo tamaño (deuda, a pagar, próximo,
            comprometido) peleando por la atención, y adentro se repetían las
            tarjetas enteras: dos niveles de cards casi iguales.
            Ahora manda UN número —lo que hay que pagar ahora, que es lo único
            accionable— y abajo va una fila por tarjeta, que sirve para comparar
            de un vistazo Y para entrar a cada una. ─── */}
        {!soloUna && (
        // v2.725.0: el banco es un SUBTOTAL, un nivel abajo de cada tarjeta:
        // fondo neutro y su color solo en el borde, para que no parezca otra tarjeta.
        <div className="rounded-2xl p-4 text-white shadow-md"
             style={{ background: 'linear-gradient(135deg, #334155 0%, #0f172a 100%)', borderLeft: `4px solid ${g.color}` }}>
          <button onClick={() => toggleGrupo(g.banco)} className="w-full text-left">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {/* v2.723.0: nivel 2 — un SUBTOTAL del total general de arriba */}
                <p className="text-aux uppercase tracking-widest opacity-70">🏦 Subtotal del banco</p>
                <p className="text-titulo font-bold truncate">{g.banco}</p>
                <p className="text-aux opacity-70 mt-0.5">
                  {g.tarjetas.length} {g.tarjetas.length === 1 ? 'tarjeta' : 'tarjetas'}
                  {g.cerrados > 0 && ` · 🔒 ${g.cerrados}/${g.tarjetas.length} revisado${g.cerrados === 1 ? '' : 's'}`}
                </p>
              </div>
              <svg className={`w-4 h-4 opacity-70 flex-shrink-0 mt-1 transition-transform ${plegado ? '' : 'rotate-180'}`}
                   fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>

            {/* El número que importa, y abajo el resto en letra chica */}
            {monedas.map(([mo, v]) => {
              const saldado = v.esteMes > 0 && v.pagado >= v.esteMes - 1
              return (
                <div key={mo} className="mt-3 pt-3 border-t border-white/15">
                  <p className="text-aux uppercase tracking-wide opacity-70">
                    {v.futuro ? `🧾 Resumen de ${mesLabel(mesDelBanco)}`
                      : saldado ? '✅ Ya pagaste este mes' : '📅 A pagar ahora'}
                    {monedas.length > 1 && <span className="opacity-70"> · {mo}</span>}
                  </p>
                  {(() => {
                    const ter = !v.futuro && soloMio
                      ? g.tarjetas.filter(t => (t.moneda || 'ARS') === mo).reduce((a, t) => a + tercerosAhora(t), 0) : 0
                    return (<>
                      <p className={`text-xl font-bold leading-none mt-1 tabular-nums ${saldado && !v.futuro ? 'line-through opacity-60' : ''}`}>
                        {fmt(ter > 0 ? v.esteMes - ter : v.esteMes, mo)}
                        {ter > 0 && <span className="text-nota font-semibold opacity-80 align-middle"> 👤 tuyo</span>}
                      </p>
                      {ter > 0 && <p className="text-nota opacity-80 mt-1">🏦 al banco {fmt(v.esteMes, mo)} · incluye {fmt(ter, mo)} de otros</p>}
                    </>)
                  })()}
                  {/* ⚠️ En un mes futuro, "deuda total" y "comprometido" son de
                      HOY, no de ese mes: mostrarlos ahí los haría leer como si
                      fueran de noviembre. Se cambian por lo que sí es de ese
                      resumen — cuántas cuotas lo componen. */}
                  {v.futuro ? (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-2 text-aux opacity-70">
                      <span>{v.cuotas} {v.cuotas === 1 ? 'cuota' : 'cuotas'} de {g.tarjetas.length} {g.tarjetas.length === 1 ? 'tarjeta' : 'tarjetas'}</span>
                      <span className="opacity-80">todavía no vence</span>
                    </div>
                  ) : (
                    // v2.724.0: una sola línea chica — el banco es un SUBTOTAL, no
                    // una tercera tarjeta. "Comprometido" baja a la nota del pie.
                    <p className="mt-2 text-aux opacity-75">
                      Deuda total {fmt(v.deuda, mo)} · Próximo {fmt(v.proxMes, mo)} · {g.tarjetas.length} tarjetas
                    </p>
                  )}
                </div>
              )
            })}
          </button>

          {/* v2.610.0: la barra de meses del banco. Va DESPUÉS del número
              grande —no antes— para que lo primero que se lea siga siendo lo
              que hay que pagar ahora. */}
          {!plegado && g.tarjetas.length > 1 && (
            <div className="mt-3" onClick={(e) => e.stopPropagation()}>
              <BarraMeses tema="oscuro"
                          offset={offBanco}
                          onOffset={(o) => moverBanco(g.banco, Math.max(0, o))}
                          min={0}
                          label={offBanco === 0 ? '📅 Este mes' : mesLabel(mesDelBanco)}
                          subLabel={offBanco === 0
                            ? 'tocá › para ver los resúmenes que vienen'
                            : `el total de las ${g.tarjetas.length} tarjetas · tocá para volver`}
                          onCentro={() => moverBanco(g.banco, 0)} />
              {/* v2.714.0: 🔗 atar este mes al de las cards */}
              <button type="button" aria-pressed={mesSincronizado}
                      onClick={() => {
                        const v = !mesSincronizado
                        if (v) setMesComun(offBanco)
                        setMesSincronizado(v)
                      }}
                      title="Que la ficha del banco y cada tarjeta muestren el mismo mes"
                      className={`mt-2 px-2.5 py-2 rounded-full text-nota font-semibold transition-colors ${
                        mesSincronizado ? 'bg-white text-gray-900' : 'bg-white/10 text-white/85 hover:bg-white/20'}`}>
                🔗 {mesSincronizado ? 'Mismo mes en banco y tarjetas' : 'Mover banco y tarjetas juntos'}
              </button>
            </div>
          )}

          {/* v2.258.0: bancos que se pagan de un saque (Naranja) vs uno por
              tarjeta (Nación). El botón aparece solo si hay 2+ que deban. */}
          {admitePagoJunto(g.tarjetas, pendienteDeTarjeta) && (
            <button onClick={(e) => { e.stopPropagation(); setPagandoBanco(g) }}
                    className="mt-3 w-full py-2 rounded-lg bg-emerald-500/90 hover:bg-emerald-500 text-aux font-semibold transition-colors">
              {/* v2.725.0: el importe solo si NO es el de arriba (pagaste una parte):
                  repetido con el mismo peso parecía otro dato */}
              💰 Pagar todo {g.banco}
              {(() => {
                const falta = totalDelBanco(g.tarjetas, pendienteDeTarjeta)
                const vs = Object.values(g.porMoneda || {})
                return vs.length === 1 && Math.abs(falta - (vs[0].esteMes || 0)) < 1
                  ? null : ` · falta ${fmt(falta, g.tarjetas[0]?.moneda)}`
              })()}
            </button>
          )}

          {/* Una fila por tarjeta: comparar y entrar, sin repetir la card entera */}
          {g.tarjetas.length > 1 && (
            <div className="mt-3 pt-3 border-t border-white/15 space-y-1">
              {/* v2.723.0: nivel 3 — lo que suma cada tarjeta a ese subtotal */}
              <p className="text-nota uppercase tracking-widest opacity-70">Detalle por tarjeta</p>
              {g.tarjetas.map(t => {
                const dt = dataPorTarjeta[t.id] || {}
                // v2.610.0: con la barra movida, cada fila muestra SU parte de
                // ese resumen. Si las filas se quedaran en el mes actual, el
                // total de arriba no cerraría con la suma de abajo.
                const delMes = futuro?.porTarjeta.find(x => x.id === t.id) || null
                const terFila = !delMes && soloMio ? tercerosAhora(t) : 0
                const totalFila = delMes ? delMes.total : (dt.totalEsteMes || 0) - terFila
                const resta = Math.max(0, (dt.totalEsteMes || 0) - (dt.saldadoEsteMes ?? dt.pagadoEsteMes ?? 0))
                const pago = !delMes && (dt.totalEsteMes || 0) > 0 && resta <= 1
                const cerr = !delMes && resumenCerrado(t, hoyMes())
                const f = fechasResumen(mesDelBanco, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesDelBanco])
                return (
                  <button key={t.id} onClick={() => irATarjeta(g.banco, t)}
                          title={tarjetaSel === t.id ? 'Tocá para cerrarla' : 'Abrir esta tarjeta'}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 border transition-colors ${
                            tarjetaSel === t.id ? 'bg-white/25 border-white/60' : 'bg-white/10 border-white/15 hover:bg-white/20'
                          }`}>
                    <span className="min-w-0 text-left">
                      <span className="block text-aux font-semibold truncate">{t.icono || '💳'} {t.nombre}</span>
                      <span className="block text-nota opacity-60">
                        {f?.vence ? `vence ${fmtDia(f.vence)}` : 'sin vencimiento'}
                        {cerr && ' · 🔒 revisado'}
                      </span>
                    </span>
                    <span className="text-right flex-shrink-0 flex items-center gap-1.5">
                      <span>
                        <span className={`block text-aux font-bold ${pago ? 'line-through opacity-60' : ''}`}>
                          {fmt(totalFila, t.moneda)}{terFila > 0 && ' 👤'}
                        </span>
                        <span className={`block text-nota font-semibold ${
                          delMes ? 'opacity-60'
                            : pago ? 'text-emerald-300' : 'text-amber-200'}`}>
                          {delMes
                            ? `${delMes.cuotas} ${delMes.cuotas === 1 ? 'cuota' : 'cuotas'}`
                            : pago ? '✅ saldado'
                            : (dt.saldadoEsteMes || 0) > 0 ? `faltan ${fmt(resta, t.moneda)}` : '⏳ pendiente'}
                        </span>
                      </span>
                      {/* v2.238.0: la flechita dice si esta tarjeta está abierta */}
                      <span className={`text-aux opacity-70 transition-transform inline-block ${
                        tarjetaSel === t.id ? 'rotate-90' : ''}`}>›</span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          {!futuro && monedas.map(([mo, v]) => v.comprometido > 0 && (
            <p key={mo} className="text-nota opacity-60 mt-2">🔮 Comprometido en cuotas futuras: {fmt(v.comprometido, mo)}</p>
          ))}
          <p className="text-aux opacity-60 mt-1">
            {plegado ? 'Tocá el banco para ver sus tarjetas'
              : g.tarjetas.length > 1 && !g.tarjetas.some(t => t.id === tarjetaSel)
                ? '👆 Elegí una tarjeta para ver su detalle'
                : 'Tocá el banco para plegar'}
          </p>
        </div>
        )}

        {/* ─── Las tarjetas del banco ───
            v2.238.0: con varias tarjetas se dibuja SOLO la elegida en la ficha.
            Antes se apilaban todas enteras y llegar a la segunda era un scroll
            largo entre dos headers casi iguales. ─── */}
        {/* v2.310.0: la sangría marcaba "estas son del banco de arriba"; sin
            ficha de banco arriba, sería una línea sin dueño */}
        {!plegado && (
        <div className={`space-y-8 ${soloUna ? '' : 'sm:pl-3 sm:border-l-2 sm:border-gray-100'}`}>
      {g.tarjetas.filter(t => detalleDe ? t.id === detalleDe : (g.tarjetas.length === 1 || tarjetaSel === t.id)).map(t => {
        // v2.370.0: qué mes está mirando esta card (0 = el resumen de ahora)
        const offCard = offsetCard(t)
        const dHoy = dataPorTarjeta[t.id] || { cuotasEsteMes: [], cuotasProxMes: [], activas: [], totalEsteMes: 0, totalProxMes: 0, comprometidoFuturo: 0 }
        // Para el mes en curso se usa lo que ya calculó dataPorTarjeta (una vez
        // para todas las tarjetas); para otro mes se recalcula solo esta.
        const mesKeyCard = sumarMeses(hoyMes(), offCard)   // v2.507.0
        const d = offCard === 0 ? dHoy : datosDeMes(t, comprobantes, mesKeyCard)
        // v2.252.0: si pagaste de más, el saldo cruza el cero y queda a FAVOR
        // tuyo. Mostrarlo con Math.abs bajo "Deuda total" era decir que debías
        // esa plata cuando en realidad te la deben a vos.
        const saldoT = saldoDeTarjeta(t)
        // v2.385.0: "Deuda total · todo lo que falta" ahora mide lo que falta de
        // verdad: las cuotas que todavía no vencieron más lo impago de este mes.
        // El saldo de la cuenta servía cuando estaban todos los pagos cargados,
        // pero una tarjeta que se importa por resúmenes tiene un año de consumos
        // y tres meses de pagos: la deuda quedaba inflada por todo lo pagado y no
        // registrado, y las refis viejas seguían pesando su total aunque no les
        // quedara ninguna cuota. El saldo sigue estando, en 🔍 Revisar la deuda.
        const pend = deudaPorCuotas(t, comprobantes, hoyMes())
        const deuda = pend.total
        const dueno = miembros.find(m => m.uid === t.propietario)
        const abierta = expandida === t.id
        // v2.152.0: estado y fechas del resumen que se paga ahora
        const mesRes = sumarMeses(hoyMes(), offCard)
        const cerradoAhora = resumenCerrado(t, mesRes)
        const fRes = fechasResumen(mesRes, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesRes])
        // v2.235.0: el ciclo ABIERTO —el que se va a facturar en el próximo
        // resumen— es de donde salen las "compras del ciclo". Saber entre qué
        // fechas va es la diferencia entre confiar en ese número o no.
        const mesProx = sumarMeses(mesRes, 1)
        const fCiclo = fechasResumen(mesProx, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesProx])
        // v2.700.0: ¿ya pasó el cierre? Se DEDUCE de la fecha, no del botón:
        // dónde cae una compra lo decide su fecha contra el cierre, siempre.
        const hoyCero = new Date(); hoyCero.setHours(0, 0, 0, 0)
        const yaCerro = !!(fRes?.cierre && hoyCero > fRes.cierre)
        // v2.166.0: ¿el resumen que se paga ahora ya está cubierto por los pagos
        // registrados este mes? Con tolerancia de $1 por redondeos.
        const minimoAhora  = pagoMinimoDe(t, mesRes) // v2.239.0
        // v2.252.0: `sobrante` es lo que pagaste de más de ESTE resumen
        // v2.365.0: pagado + refinanciado. Lo que pasaste a cuotas con un FLEX
        // salda el resumen igual que la plata: el banco lo da por cerrado.
        const saldadoMonto = d.saldadoEsteMes ?? d.pagadoEsteMes ?? 0
        const refiAhora    = d.refinanciadoEsteMes || 0
        // ⚠️ v2.509.0: ACÁ NO SE DESCUENTA NADA MÁS.
        //
        // En la v2.507.0 este bloque le restaba al resumen el saldo a favor
        // calculado del mes anterior. Estaba mal: el saldo a favor, cuando se
        // imputa, se guarda como crédito del resumen y `datosDeMes` YA se lo
        // resta a `totalEsteMes`. Restarlo otra vez acá lo contaba dos veces —
        // el bloque del banco decía $748.504,92 y esta card $710.540,68 por el
        // mismo resumen.
        //
        // La regla, de una vez: el saldo a favor se APLICA imputándolo (queda
        // un crédito en los datos, que se puede ver y borrar) y NINGUNA pantalla
        // lo descuenta por su cuenta. Un ajuste invisible que solo conocen
        // algunas pantallas garantiza que tarde o temprano digan cosas
        // distintas.
        const estRes = estadoDelResumen({
          total: d.totalEsteMes, pagado: saldadoMonto, minimo: minimoAhora,
        })
        const restaAhora   = estRes.resta
        const saldadoAhora = estRes.saldado
        // Lo que de verdad vas a poner el mes que viene, ya descontado lo a favor
        // v2.302.0: + lo que quede sin pagar del resumen en curso
        const prox = aPagarDelProximo(d.totalProxMes, saldoT.aFavor,
          impagoQuePasaAlProximo(d, saldadoMonto))   // Analisador: sin arrastre
        // v2.369.0: cuánto te queda para comprar, si cargaste el límite.
        // v2.370.0: sale de los datos de HOY, no del mes que estés mirando: el
        // disponible del banco es uno solo y es el de ahora.
        const lim = estadoLimite(t, dHoy, deuda)
        // v2.371.0: el sublímite de compras en cuotas, si la tarjeta lo tiene
        const limC = estadoLimiteCuotas(t, dHoy.pendienteEnCuotas)
        // v2.253.0: cómo venís contra los topes que vos mismo te pusiste.
        // v2.370.0: también con los datos de hoy — un tope es sobre lo que estás
        // gastando ahora, no sobre el mes que estés mirando.
        const topes = evaluarTopes(t, {
          ciclo:   dHoy.comprasCicloTotal,
          resumen: dHoy.totalProxMes,
          // v2.316.0: los topes por plan miden lo que PAGÁS ese mes en cada
          // plan, no lo que compraste en el ciclo. Tiene que ser el mismo
          // criterio que muestra el modal o el aviso diría otra cosa.
          planes:  porPlanDeCuotas(dHoy.cuotasEsteMes || []),
        })
        return (
          <div key={t.id} ref={el => { cardRefs.current[t.id] = el }}
               className="card overflow-hidden shadow-lg ring-1 ring-gray-200 scroll-mt-4">
            {/* Header de la tarjeta — v2.46.0: respeta el color elegido en Mis cuentas */}
            <div className="p-4 text-white"
                 style={{ background: `linear-gradient(135deg, ${t.color || '#334155'} 0%, #0f172a 130%)` }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {/* v2.236.0: el banco ya lo dice la ficha de arriba — repetirlo
                      en cada tarjeta era ruido */}
                  <p className="text-titulo font-bold truncate">{t.icono || '💳'} {t.nombre}</p>
                  <p className="text-aux opacity-70">
                    {/* Analisador: banco y dígitos (acá el dueño sos siempre vos) */}
                    {[t.banco, t.ultimosDigitos ? `•••• ${t.ultimosDigitos}` : null].filter(Boolean).join(' · ') || 'Tarjeta de crédito'}
                    {t.moneda && t.moneda !== 'ARS' && ` · ${t.moneda}`}
                  </p>
                </div>
                {/* v2.309.0: la deuda total se fue a la tira de horizonte de
                    abajo. Acá arriba, en rojo y más grande que todo, tapaba al
                    único número sobre el que podés hacer algo hoy. */}
                {saldadoAhora && (
                  <span className="text-aux font-semibold text-emerald-300 bg-emerald-400/20 px-2 py-1 rounded-lg flex-shrink-0">
                    ✅ Pagado
                  </span>
                )}
              </div>

              {/* v2.152.0: estado del resumen que se paga ahora — cierre, vencimiento
                  y si ya lo revisaste. Tocá el chip para cerrarlo o reabrirlo. */}
              {/* v2.308.0: era una caja más, apilada arriba de otras cuatro. Es
                  metadata del resumen, no un dato para leer: va como una fila
                  fina, sin fondo ni borde, y deja de competir con el número. */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <p className="text-aux opacity-75 min-w-0 truncate">
                  <span className="capitalize font-semibold opacity-90">{mesLabel(mesRes)}</span>
                  {fRes
                    ? <> · 🔒 {fmtDia(fRes.cierre)}{fRes.vence ? ` · 📅 ${fmtDia(fRes.vence)}` : ''}</>
                    : <span className="opacity-70"> · sin día de cierre</span>}
                  {/* v2.237.0: el listado de todos los meses, al lado del
                      resumen del que habla. Metido en el menú ⋯ no se encontraba. */}
                  <button onClick={() => setVerCierres(t)}
                          className="ml-1.5 underline underline-offset-2 hover:opacity-100 opacity-80"
                          title="Ver el estado de todos los resúmenes, mes por mes">
                    todos los meses
                  </button>
                </p>
                {/* ⚠️ v2.700.0: esto NO cierra el ciclo — el ciclo se cierra solo
                    por la fecha (la línea de abajo lo dice). Es tu nota de
                    "ya lo revisé": por eso ya no dice "Cerrar". */}
                {/* Analisador: card completa más liviana (sin pagos, sin "revisado"): sin ☑️ Marcar revisado */}
              </div>
              {/* v2.700.0: el cierre, automático y dicho en voz alta. "Me puedo
                  olvidar de cerrarlo y cargar un movimiento el día posterior":
                  no hace falta tocar nada — una compra con fecha después del
                  cierre va sola al resumen siguiente. */}
              {false && fRes?.cierre && (   // Analisador: el cierre ya figura en la línea de arriba
                <p className="text-nota opacity-80 mt-1">
                  {yaCerro
                    ? <>✅ Cerró solo el {fmtDia(fRes.cierre)} · lo que cargues con fecha posterior va al resumen de <span className="capitalize">{mesLabel(mesProx)}</span></>
                    : <>⏳ Abierto hasta el {fmtDia(fRes.cierre)} · cierra solo ese día</>}
                </p>
              )}

              {/* v2.54.3: acciones arriba de todo — Carga y Pagar */}

              {/* ─── v2.169.0: UN número protagonista, no tres empatados ───
                  Antes los tres tiles tenían el mismo peso visual y competían,
                  pero no son comparables: "compras del ciclo" es el precio
                  completo de las compras y los otros dos son cuotas que vencen.
                  Ahora manda lo único que hay que pagar ahora, con una barra de
                  pagado/total (se lee de un golpe), y los otros dos quedan
                  abajo en segundo plano. */}
              {/* v2.370.0: la card se navega mes a mes. Los tres tiles de arriba
                  —a pagar, ciclo y próximo— son cuotas de UN resumen, así que se
                  recalculan enteros al cambiar de mes. La deuda total no: es el
                  saldo de la tarjeta hoy y no depende del mes que estés mirando.
                  Lo mismo el disponible del límite y los topes. */}
              <BarraMeses tema="oscuro" className="mt-2.5"
                          offset={offCard}
                          onOffset={(o) => moverMesCard(t, o)}
                          onCentro={() => moverMesCard(t, 0)}
                          label={<span className="capitalize">{mesLabel(mesRes)}</span>}
                          subLabel={offCard === 0
                            ? 'el resumen de ahora'
                            : offCard < 0
                              ? `${-offCard} ${offCard === -1 ? 'mes' : 'meses'} atrás · tocá para volver`
                              : `${offCard} ${offCard === 1 ? 'mes' : 'meses'} adelante · tocá para volver`} />

              <div className="mt-3 pt-3 border-t border-white/15">
                {/* v2.315.0: la acción, al lado del número sobre el que actúa.
                    Pagar ocupaba una fila entera arriba, lejos del monto, y
                    empujaba todo para abajo. Chico y pegado se entiende igual
                    y la tarjeta respira. */}
                <div className="flex gap-2">
                <button onClick={() => abrirDetalle(t, 'mes', offCard)}
                        className={`flex-1 min-w-0 text-left rounded-xl p-2.5 border transition-colors ${
                          saldadoAhora
                            ? (abierta && tabDetalle === 'mes' && mesDetalle === offCard && filtroDetalle === 'todas'
                                ? 'bg-emerald-400/45 border-emerald-200/80' : 'bg-emerald-400/25 border-emerald-300/50 hover:bg-emerald-400/35')
                            : (abierta && tabDetalle === 'mes' && mesDetalle === offCard && filtroDetalle === 'todas'
                                ? 'bg-white/25 border-white/60' : 'bg-white/10 border-white/20 hover:bg-white/20')
                        }`}>
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-aux opacity-75">
                        {saldadoAhora ? '✅ Ya pagaste este resumen'
                          : offCard === 0 ? '📅 A pagar ahora'
                          : offCard < 0   ? '📅 Venció ese mes'
                                          : '📅 Vence ese mes'}
                      </p>
                      {(() => {
                        // v2.701.0: 👤 solo lo mío — el número grande pasa a ser lo tuyo
                        const terC = soloMio ? partirPorTercero(d.totalEsteMes,
                          repartoDeTerceros(d.cuotasEsteMes || [], (q) => q.montoCuota).total) : null
                        return (
                          <p className={`text-2xl sm:text-3xl font-bold leading-none mt-1 tabular-nums ${saldadoAhora ? 'line-through opacity-70' : ''}`}>
                            {fmt(terC?.hay ? terC.tuyo : d.totalEsteMes, t.moneda)}
                            {terC?.hay && <span className="text-nota font-semibold opacity-80 align-middle"> 👤 tuyo</span>}
                          </p>
                        )
                      })()}
                      {/* v2.509.0: si el resumen tiene créditos, hay que decir
                          por qué el número es menor que la suma de las cuotas.
                          Sale de `creditoEsteMes` —el crédito REAL que está en
                          los datos— y no de una cuenta paralela: es el mismo que
                          ya descontó `datosDeMes`. */}
                      {d.creditoEsteMes > 0 && (
                        <p className="text-nota text-emerald-300 mt-1 leading-tight">
                          💚 {fmt(d.totalEsteMes + d.creditoEsteMes, t.moneda)} de cuotas
                          {' '}− {fmt(d.creditoEsteMes, t.moneda)} de créditos del resumen
                          {' '}(saldo a favor o reintegros)
                        </p>
                      )}
                      {/* ─── v2.556.0: CUÁNTO DE ESTE RESUMEN NO ES TUYO ───
                          Al banco le pagás el total —eso no se toca—, pero si
                          una parte son compras que hiciste para otro, el número
                          solo no dice cuánto te va a doler a vos. */}
                      {(() => {
                        const ter = repartoDeTerceros(d.cuotasEsteMes || [], (q) => q.montoCuota)
                        if (!(ter.total > 0)) return null
                        const p = partirPorTercero(d.totalEsteMes, ter.total)
                        return (
                          <p className="text-nota text-indigo-200 mt-1 leading-tight"
                             title={ter.porPersona.map(x => `${x.nombre}: ${fmt(x.total, t.moneda)}`).join(' · ')}>
                            {soloMio ? (
                              <>🏦 al banco <strong>{fmt(p.total, t.moneda)}</strong> · incluye {fmt(p.terceros, t.moneda)} de otros
                                {ter.porPersona.length === 1 && ter.porPersona[0].nombre !== 'Sin nombre'
                                  && ` (${ter.porPersona[0].nombre})`}</>
                            ) : (
                              <>👤 {fmt(p.terceros, t.moneda)} son de otros
                                {ter.porPersona.length === 1 && ter.porPersona[0].nombre !== 'Sin nombre'
                                  && ` (${ter.porPersona[0].nombre})`}
                                {' '}· tuyo <strong>{fmt(p.tuyo, t.moneda)}</strong></>
                            )}
                          </p>
                        )
                      })()}
                    </div>
                    {/* v2.724.0: en el teléfono el número necesita todo el ancho */}
                    <p className="hidden sm:block text-aux opacity-70 text-right leading-tight flex-shrink-0">
                      {d.cuotasEsteMes.length} {d.cuotasEsteMes.length === 1 ? 'cuota' : 'cuotas'}
                      <br />ver detalle ›
                    </p>
                  </div>

                  {/* Barra de progreso del pago: solo si ya pagaste algo */}
                  {saldadoMonto > 0 && (() => {
                    const pct = Math.min(100, Math.round((saldadoMonto / (d.totalEsteMes || 1)) * 100))
                    return (
                      <div className="mt-2">
                        <div className="h-1.5 rounded-full bg-black/25 overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${saldadoAhora ? 'bg-emerald-400' : 'bg-amber-300'}`}
                               style={{ width: `${pct}%` }} />
                        </div>
                        <p className={`text-aux mt-1 font-semibold ${saldadoAhora ? 'text-emerald-300' : 'text-amber-200'}`}>
                          {saldadoAhora
                            ? `✅ ${d.pagadoEsteMes > 0 ? `Pagaste ${fmt(d.pagadoEsteMes, t.moneda)}` : 'Saldado'}`
                            : `Pagaste ${fmt(d.pagadoEsteMes, t.moneda)} · faltan ${fmt(restaAhora, t.moneda)}`}
                        </p>
                        {/* v2.365.0: lo que no pagaste pero dejó de deberse ahora */}
                        {refiAhora > 0 && (
                          <p className="text-aux text-orange-200">
                            🍊 {fmt(refiAhora, t.moneda)} refinanciados con Pago FLEX — el resumen queda
                            saldado y esa plata vuelve en cuotas
                          </p>
                        )}
                        {/* v2.252.0: pagaste de más — la diferencia no se pierde */}
                        {estRes.sobrante > 0 && (
                          <p className="text-aux text-emerald-300">
                            💚 Pagaste {fmt(estRes.sobrante, t.moneda)} de más — te queda a favor para el próximo resumen
                          </p>
                        )}
                        {/* v2.239.0: ¿el pago parcial al menos cubre el mínimo? */}
                        {!saldadoAhora && minimoAhora > 0 && (
                          <p className={`text-aux ${saldadoMonto >= minimoAhora - 1 ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {saldadoMonto >= minimoAhora - 1
                              ? `✅ Cubriste el mínimo (${fmt(minimoAhora, t.moneda)}) — sin punitorios`
                              : `⚠️ El mínimo es ${fmt(minimoAhora, t.moneda)} — te faltan ${fmt(minimoAhora - saldadoMonto, t.moneda)}`}
                          </p>
                        )}
                      </div>
                    )
                  })()}
                </button>
                {/* Pagar y Más, al costado del monto */}
                <div className="flex flex-col gap-1.5 w-[68px] sm:w-24 flex-shrink-0">
                  {/* Analisador: sin 💰 Pagar (los pagos no se registran en esta app) */}
                  {/* v2.236.0: el resto de las acciones vive acá adentro */}
                  <button onClick={() => setMenuTarjeta(t)}
                          className="flex-1 py-2 bg-white/15 hover:bg-white/25 rounded-xl text-aux font-semibold transition-colors"
                          title="Más acciones: histórico, refinanciaciones, cierres y topes">
                    ⋯ Más
                  </button>
                </div>
                </div>

              </div>
            </div>

            {/* Analisador: las dos cargas, a la vista (en el Gestor la carga vivía en ⋯ Más y el
                resumen se importaba desde un análisis de IA guardado). */}
            <div className="grid grid-cols-2 gap-2 px-4 pt-3" data-acciones-carga>
              <button onClick={() => setRegistrando({ tarjeta: t })} data-cargar-gasto
                      className="py-2 rounded-xl bg-brand-50 text-brand-700 text-aux font-semibold hover:bg-brand-100">
                ➕ Cargar gasto
              </button>
              <button onClick={() => setLeyendoResumen(t)} data-importar-resumen
                      className="py-2 rounded-xl bg-gray-100 text-gray-700 text-aux font-semibold hover:bg-gray-200">
                📥 Importar resumen
              </button>
            </div>

            {/* v2.723.0: debajo del número, sobre blanco: qué viene, qué podés
                seguir usando y de qué está hecho. Ver CuerpoTarjeta. */}
            <CuerpoTarjeta t={t} sinDetalle={!!detalleDe} d={d} offCard={offCard} mesRes={mesRes} mesProx={mesProx} fCiclo={fCiclo}
                           prox={prox} saldoT={saldoT} deuda={deuda} pend={pend} lim={lim} limC={limC} topes={topes}
                           tercerosLimite={lim.hayLimite ? deTercerosEnTarjeta(t, comprobantes).total : 0}
                           fmt={fmt} abierta={abierta} tabDetalle={tabDetalle} mesDetalle={mesDetalle}
                           filtroDetalle={filtroDetalle}
                           plegado={!detalleDe && abierta && tabDetalle === 'mes' && mesDetalle === offCard && filtroDetalle === 'todas'}
                           onDetalle={abrirDetalle} onDeuda={setVerDeuda} onLimite={setLimitando}
                           onTopes={setTopando} onExplicar={setExplicando} />

            {/* v3.20.0: 💵 los dólares de la tarjeta (no se mezclan con el resumen en pesos) */}
            <DolaresDeLaTarjeta tarjeta={t} comprobantes={comprobantes} />

            {/* v3.25.0: 🧠 la lectura ejecutiva de ESTA tarjeta, por su cierre
                (Analisador: en la vista de una tarjeta va al final, después de las cuotas) */}
            {!detalleDe && <div className="mx-3 mb-3">
              <button type="button" onClick={() => setEjecutivoDe([t.id])} data-abrir-ejecutivo-tarjeta={t.id}
                      className="w-full py-2 rounded-xl text-aux font-semibold bg-brand-50 text-brand-700 hover:bg-brand-100">
                🧠 Resumen ejecutivo de {t.nombre}
              </button>
            </div>}

            {abierta && (
              <DetalleTarjeta key={`${t.id}-${tabDetalle}-${mesDetalle}-${filtroDetalle}`}
                              tabInicial={tabDetalle} mesInicial={mesDetalle} filtroInicial={filtroDetalle}
                              verFechas={verFechasDe === t.id}
                              onCerrarFechas={() => setVerFechasDe(null)}
                              tarjeta={t} comprobantes={comprobantes} fmt={fmt}
                              esImportado={esImportado}
                              onGuardarConcepto={guardarConcepto}
                              onGuardarCampos={guardarCamposGasto}
                              onGuardarFechas={guardarFechasResumen}
                              onGuardarPunteo={guardarPunteoResumen}   // v2.857.0
                              onCrearGrupos={() => setVerGrupos(true)}   // v2.380.0
                              onEditarGasto={(comp) => setEditGasto({ comp, tarjeta: t })}
                              onEliminarGasto={eliminarGasto}
                              onBorrarImportados={() => borrarImportados(t)}
                              onDestildarControlados={destildarControlados}
                              simple={!!detalleDe} />
            )}
            {detalleDe && (
              <div className="mx-4 mb-4" data-ejecutivo-al-final>
                <button type="button" onClick={() => setEjecutivoDe([t.id])} data-abrir-ejecutivo-tarjeta={t.id}
                        className="w-full py-2.5 rounded-xl text-aux font-semibold bg-brand-50 text-brand-700 hover:bg-brand-100">
                  🧠 Resumen ejecutivo de {t.nombre}
                </button>
              </div>
            )}

            {/* v2.40.0: resúmenes analizados con IA guardados en esta tarjeta */}
            {analisisGuardados.filter(a => a.tarjetaId === t.id).length > 0 && (
              <div className="px-4 pb-4 pt-2 border-t border-gray-100">
                <button onClick={() => toggleAnalisisOcultos(t.id)}
                        className="w-full flex items-center justify-between mb-2 text-left"
                        title="Mostrar u ocultar los resúmenes analizados">
                  <p className="text-aux text-gray-500 uppercase tracking-wide">
                    📈 Resúmenes analizados ({analisisGuardados.filter(a => a.tarjetaId === t.id).length})
                  </p>
                  <span className="text-aux text-gray-500">{analisisOcultos[t.id] ? '▼ mostrar' : '▲ ocultar'}</span>
                </button>
                {!analisisOcultos[t.id] && (
                <div className="space-y-1.5">
                  {analisisGuardados.filter(a => a.tarjetaId === t.id).map(a => (
                    <div key={a.id} className="flex items-center gap-2 p-2.5 bg-gray-50 rounded-lg">
                      <div className="min-w-0 flex-1">
                        <p className="text-aux font-medium text-gray-800 truncate">
                          {/* v2.246.0: distingue un resumen subido de un análisis
                              armado con los movimientos que ya estaban cargados */}
                          {a.origen === 'periodo' ? '📊' : (a.entidad || 'Resumen')}{a.origen === 'periodo' && a.entidad ? ` ${a.entidad}` : ''}
                          {a.periodo ? ` · ${a.periodo}` : ''}
                        </p>
                        <p className="text-aux text-gray-500">
                          {fmt(a.total_resumen || 0, t.moneda)}
                          {a.vencimiento ? ` · vence ${a.vencimiento}` : ''}
                          {a.origen === 'periodo' ? ' · por movimientos ya cargados'
                            : cuantosDetectados(a) ? ` · ${cuantosDetectados(a)} gastos detectados` : ''}
                        </p>
                      </div>
                      <div className="flex gap-1 flex-shrink-0">
                        <button onClick={() => onVerAnalisis?.(a)}
                                className="text-aux px-2 py-2 bg-white border border-gray-200 rounded-md text-gray-600 hover:bg-gray-100 transition-colors"
                                title="Ver el análisis completo">👁️ Ver</button>
                        {/* v2.246.0: un análisis 'periodo' sale de movimientos YA
                            cargados — jamás se ofrece importar, se duplicaría todo */}
                        {a.origen !== 'periodo' && cuantosDetectados(a) > 0 && (
                          <button onClick={() => setImportando({ analisis: a, tarjeta: t })}
                                  className="text-aux px-2 py-2 bg-brand-600 text-white rounded-md hover:bg-brand-700 transition-colors"
                                  title="Importar los gastos detectados (cuotas y 1 pago) a la tarjeta">📥 Importar</button>
                        )}
                        <button onClick={() => handleEliminarAnalisis(a)}
                                className="text-aux px-2 py-2 bg-white border border-gray-200 rounded-md text-rose-500 hover:bg-rose-50 transition-colors"
                                title="Eliminar este análisis">🗑️</button>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </div>
            )}
          </div>
        )
      })}
        </div>
        )}
      </div>
      )
      })}

      {/* v2.54.0: selector de carga — a mano o con comprobante (IA) */}
      {cargando && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
             style={{ background: 'rgba(0,0,0,0.5)' }}
             onClick={(e) => e.target === e.currentTarget && setCargando(null)}>
          <div className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-5 space-y-3">
            <h3 className="text-cuerpo font-semibold text-gray-900">➕ Carga en {cargando.nombre}</h3>
            <button onClick={() => { const t2 = cargando; setCargando(null); setRegistrando({ tarjeta: t2 }) }}
                    className="w-full flex items-center gap-3 p-3.5 bg-gray-50 hover:bg-gray-100 rounded-xl text-left transition-colors">
              <span className="text-xl">✍️</span>
              <div>
                <p className="text-cuerpo font-medium text-gray-800">Cargar a mano</p>
                <p className="text-aux text-gray-500">Monto, cuotas, comercio y categoría</p>
              </div>
            </button>
            {/* Analisador: sin IA paga, no hay "Subir comprobante" (ver docs/modulos/arranque.md). */}
            <button onClick={() => setCargando(null)} className="btn-secondary w-full justify-center text-aux">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {registrando && (
        <ModalGastoTarjeta tarjeta={registrando.tarjeta} inicial={registrando.inicial}
                           comercios={comercios} categorias={categorias}
                           onClose={() => setRegistrando(null)}
                           ctx={{ user, hogar, dir, aplicarComprobante, recargar, servicios }} />
      )}
      {pagando && (
        <ModalPagarResumen tarjeta={{ ...(tarjetas.find(t => t.id === pagando.id) || pagando),
                                      mesInicial: pagando.mesInicial }}
                           deudaSugerida={dataPorTarjeta[pagando.id]?.totalEsteMes || 0}
                           deudaTotal={Math.abs(Number(pagando.saldoActual) || 0)}
                           comprobantes={comprobantes}
                           onGuardarMinimo={guardarPagoMinimo}
                           onClose={() => setPagando(null)}
                           ctx={{ user, hogar, dir, aplicarComprobante, recargar }} />
      )}
      {verPagos && (
        <ModalPagosTarjeta tarjeta={verPagos} comprobantes={comprobantes} fmt={fmt}
                           onClose={() => setVerPagos(null)} />
      )}
      {pagandoBanco && (() => {
        const g = gruposPorBanco.find(x => x.banco === pagandoBanco.banco) || pagandoBanco
        const partes = pendientesDelBanco(g.tarjetas, pendienteDeTarjeta)
        // Ojo: nada de setState acá — cambiar estado durante el render dispara
        // un re-render en cascada. Si no hay nada que pagar, simplemente no se
        // dibuja; el estado se limpia al cerrar o al volver a tocar el botón.
        if (partes.length === 0) return null
        return (
          <ModalPagarBanco grupo={g} partes={partes}
                           total={totalDelBanco(g.tarjetas, pendienteDeTarjeta)}
                           fmt={fmt} mesResumen={hoyMes()} comprobantes={comprobantes}
                           onClose={() => setPagandoBanco(null)}
                           ctx={{ user, hogar, dir, aplicarComprobante, recargar }} />
        )
      })()}
      {verDeuda && (
        <ModalDetalleDeuda tarjeta={tarjetas.find(t => t.id === verDeuda.id) || verDeuda}
                           comprobantes={comprobantes} fmt={fmt}
                           onCorregir={async (comp, pagas) => {
                             try {
                               await actualizarComprobante(comp.id, { cuotas_pagas: pagas })
                               if (dir?.recargar) await dir.recargar()
                             } catch (e) { console.error(e); avisar('No pude guardar la corrección') }
                           }}
                           onRenombrar={async (comp, nombre) => {
                             try {
                               await actualizarComprobante(comp.id, { nombre_real: nombre })
                               if (dir?.recargar) await dir.recargar()
                             } catch (e) { console.error(e); avisar('No pude guardar el nombre') }
                           }}
                           onClose={() => setVerDeuda(null)} />
      )}
      {auditando && (
        <ModalAuditarDeuda tarjeta={tarjetas.find(t => t.id === auditando.id) || auditando}
                           comprobantes={comprobantes}
                           deuda={saldoDeTarjeta(tarjetas.find(t => t.id === auditando.id) || auditando).deuda}
                           fmt={fmt}
                           onBorrar={async (c) => {
                             try {
                               await eliminarComprobante(c.id)
                               if (dir?.recargar) await dir.recargar()
                               await aplicarComprobante(); await recargar()
                             } catch (e) { console.error(e); avisar('No pude borrar ese movimiento') }
                           }}
                           onGuardarBanco={async (v) => {
                             try { await editarCuenta(auditando.id, { deudaSegunBanco: v || 0 }) }
                             catch (e) { console.error(e) }
                           }}
                           onDeclararRefis={() => { const t = auditando; setAuditando(null); setVerFlex(t) }}
                           onClose={() => setAuditando(null)} />
      )}
      {verGrupos && (
        <ModalGruposTarjeta hogar={hogar} setHogar={setHogar}
                            gastos={comprobantes.filter(
                              c => c.tipo === 'pago_tarjeta' && tarjetas.some(t => t.id === c.cuenta_origen_id))}
                            labelCategoria={(v) => categorias.find(c => c.value === v)?.nombre
                                                || categorias.find(c => c.value === v)?.label || v}
                            onClose={() => setVerGrupos(false)} />
      )}
      {limitando && (
        <ModalLimite tarjeta={tarjetas.find(t => t.id === limitando.id) || limitando}
                     d={dataPorTarjeta[limitando.id] || {}}
                     deuda={deudaPorCuotas(tarjetas.find(t => t.id === limitando.id) || limitando, comprobantes, hoyMes()).total}
                     comprobantes={comprobantes}
                     fmt={fmt}
                     onGuardar={(lim) => guardarLimite(limitando, lim)}
                     onClose={() => setLimitando(null)} />
      )}
      {topando && (
        <ModalTopes tarjeta={tarjetas.find(t => t.id === topando.id) || topando}
                    d={dataPorTarjeta[topando.id] || { comprasCicloPorPlan: {} }} fmt={fmt}
                    comprobantes={comprobantes}
                    onGuardar={(topes) => guardarTopes(topando, topes)}
                    onClose={() => setTopando(null)} />
      )}
      {verFlex && (
        <ModalFlex tarjeta={tarjetas.find(t => t.id === verFlex.id) || verFlex}
                   comprobantes={comprobantes} fmt={fmt}
                   ctx={{ hogar, user }}   // v2.382.0: para crear el crédito al declarar
                   // v2.304.0: el refresco va UNA vez al cerrar, no en cada
                   // declaración: recargar desmonta el árbol y cerraría el modal
                   onRefrescar={async () => {
                     try {
                       if (dir?.recargar) await dir.recargar()
                       await aplicarComprobante(); await recargar()
                     } catch (e) { console.warn(e) }
                   }}
                   onClose={() => setVerFlex(null)} />
      )}
      {ejecutivoDe && (
        <ResumenEjecutivoTarjeta tarjetas={tarjetas.filter(t => ejecutivoDe.includes(t.id))}
                                 comprobantes={comprobantes} onClose={() => setEjecutivoDe(null)}
                                 onLimite={(t) => { setEjecutivoDe(null); setLimitando(t) }} />
      )}

      {verResumenGlobal && (
        <ModalResumenGlobal tarjetas={tarjetas} fmt={fmt}
                            comprobantes={comprobantes}
                            soloMio={soloMio} onSoloMio={() => setSoloMio(v => !v)}
                            onClose={() => setVerResumenGlobal(false)} />
      )}

      {verHistorico && (
        <ModalHistorico tarjeta={tarjetas.find(t => t.id === verHistorico.id) || verHistorico}
                        comprobantes={comprobantes} fmt={fmt}
                        onClose={() => setVerHistorico(null)} />
      )}

      {verCierres && (
        <ModalCierres tarjeta={tarjetas.find(t => t.id === verCierres.id) || verCierres}
                      comprobantes={comprobantes} fmt={fmt}
                      onToggle={toggleResumenCerrado}
                      // v2.292.0: corregir las fechas de CUALQUIER mes desde acá
                      onGuardarFechas={guardarFechasResumen}
                      onClose={() => setVerCierres(null)} />
      )}
      {/* v2.236.0: acciones secundarias de la tarjeta */}
      {menuTarjeta && (
        <ModalBase titulo={`${menuTarjeta.icono || '💳'} ${menuTarjeta.nombre}`}
                   sub="Más acciones" color="from-slate-700 to-slate-900" ancho="sm:max-w-lg"
                   onClose={() => setMenuTarjeta(null)}>
          {/* v2.314.0: agrupadas por para qué sirven. Ocho botones iguales en
              fila obligaban a leerlos todos cada vez; separadas en entender /
              registrar / configurar, la vista va sola al grupo que buscás.
              Se fue "Fechas del resumen": 🔒 Cierres ya edita el cierre y el
              vencimiento de cualquier mes desde v2.292.0, así que era el mismo
              trabajo por dos caminos distintos. */}
          {/* v2.724.0: cuatro grupos por intención — pagar, revisar,
              configurar, acciones —, en dos columnas cuando hay ancho. */}
          {/* Analisador: en solapas (Revisar / Configurar / Borrar) en vez de cuatro grupos de botones
              uno abajo del otro. "Cargar un gasto" salió: está a la vista en la tarjeta. */}
          {(() => {
            const solapas = [
              { id: 'revisar', label: '🔍 Revisar', items: [
                { icono: '📊', label: 'Histórico mes a mes',
                  ayuda: 'Cada resumen de qué estuvo hecho, y los que vienen',
                  accion: () => setVerHistorico(menuTarjeta) },
                { icono: '🏦', label: 'Pago mínimo y tasas',
                  ayuda: 'El mínimo que pide el banco y qué te sale financiar el resto',
                  accion: () => setMinimando(menuTarjeta) },
                { icono: '🍊', label: 'Refinanciaciones (FLEX)',
                  ayuda: 'Cada opción elegida con sus cuotas, cuánto llevás pagado y de interés',
                  accion: () => setVerFlex(menuTarjeta) },
                { icono: '🔍', label: 'Revisar la deuda',
                  ayuda: '¿No coincide con la del banco? Acá está por qué, con lo que se puede borrar',
                  accion: () => setAuditando(menuTarjeta) },
                { icono: 'ℹ️', label: '¿De dónde salen estos números?',
                  ayuda: 'Qué mide cada total de la tarjeta',
                  accion: () => setExplicando(menuTarjeta) },
              ]},
              { id: 'configurar', label: '⚙️ Configurar', items: [
                { icono: '✏️', label: 'Editar la tarjeta',
                  ayuda: 'Nombre, banco, últimos 4 dígitos, límite, día de cierre y de vencimiento',
                  accion: () => setEditandoTarjeta(menuTarjeta) },
                { icono: '🔒', label: 'Cierres y fechas',
                  ayuda: 'Qué resúmenes revisaste y las fechas de cada mes',
                  accion: () => setVerCierres(menuTarjeta) },
                { icono: '🎯', label: 'Topes de consumo',
                  ayuda: 'Cuánto querés gastar por período y por plan de cuotas',
                  accion: () => setTopando(menuTarjeta) },
                { icono: '💳', label: 'Límite de la tarjeta',
                  ayuda: 'Cargá el límite total y te calculo cuánto te queda disponible',
                  accion: () => setLimitando(menuTarjeta) },
              ]},
              { id: 'borrar', label: '🗑️ Borrar', items: [
                { icono: '🧹', label: 'Vaciar la tarjeta',
                  ayuda: 'Borra todas sus compras, cuotas e importaciones. La tarjeta queda, lista para importar de cero',
                  accion: () => borrarDatosDe(menuTarjeta, false) },
                { icono: '🗑️', label: 'Eliminar la tarjeta',
                  ayuda: 'Borra la tarjeta y todo lo que tiene cargado',
                  accion: () => borrarDatosDe(menuTarjeta, true) },
              ]},
            ]
            const activa = solapas.find(x => x.id === solapaMas) || solapas[0]
            return (
              <div className="space-y-3" data-menu-mas>
                <div className="grid grid-cols-3 gap-1 p-1 bg-gray-100 rounded-xl" role="tablist">
                  {solapas.map(x => (
                    <button key={x.id} role="tab" aria-selected={x.id === activa.id} data-solapa-mas={x.id}
                            onClick={() => setSolapaMas(x.id)}
                            className={`py-2 rounded-lg text-aux font-semibold transition-colors ${
                              x.id === activa.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
                      {x.label}
                    </button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  {activa.items.map(a => (
                    <button key={a.label}
                            onClick={() => { setMenuTarjeta(null); a.accion() }}
                            className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-colors ${
                              activa.id === 'borrar' ? 'bg-rose-50/50 hover:bg-rose-50 border-rose-100' : 'bg-gray-50 hover:bg-gray-100 border-gray-200'}`}>
                      <span className="text-xl flex-shrink-0">{a.icono}</span>
                      <span className="min-w-0">
                        <span className={`block text-cuerpo font-semibold ${activa.id === 'borrar' ? 'text-rose-700' : 'text-gray-800'}`}>{a.label}</span>
                        <span className="block text-aux text-gray-500">{a.ayuda}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })()}
          <button onClick={() => setMenuTarjeta(null)} className="btn-secondary w-full justify-center">Cerrar</button>
        </ModalBase>
      )}
      {minimando && (
        <ModalMinimo tarjeta={tarjetas.find(t => t.id === minimando.id) || minimando}
                     comprobantes={comprobantes} fmt={fmt}
                     onGuardar={guardarMinimoYTasas}
                     onClose={() => setMinimando(null)} />
      )}
      {editandoTarjeta && (
        <ModalEditarCuenta cuenta={tarjetas.find(x => x.id === editandoTarjeta.id) || editandoTarjeta}
                           onClose={() => setEditandoTarjeta(null)} />
      )}
      {leyendoResumen && (
        <ModalLeerResumen tarjeta={leyendoResumen} onClose={() => setLeyendoResumen(null)}
                          onContinuar={(analisis) => { const t2 = leyendoResumen; setLeyendoResumen(null); setImportando({ analisis, tarjeta: t2 }) }} />
      )}
      {importando && (
        <ModalImportarCuotas analisis={importando.analisis} tarjeta={importando.tarjeta}
                             onClose={() => setImportando(null)}
                             ctx={{ user, hogar, dir, aplicarComprobante, recargar, editarCuenta }} />
      )}
      {/* v2.169.0: la ayuda de los números, en un modal (antes estiraba el
          header de cada tarjeta con 4 bloques de texto sobre fondo oscuro).
          Se recalcula al abrir, así nunca queda desfasada. */}
      {explicando && (() => {
        const t = explicando
        const d = dataPorTarjeta[t.id] || { cuotasEsteMes: [] }
        const mesRes = hoyMes()
        const fRes  = fechasResumen(mesRes, t.diaCierre, t.diaVencimiento, t.fechasResumenOverride?.[mesRes])
        const fProx = fechasResumen(sumarMeses(mesRes, 1), t.diaCierre, t.diaVencimiento)
        return (
          <ModalExplicarNumeros
            tarjeta={t} d={d} fmt={fmt} mesRes={mesRes}
            /* v2.392.0: acá había quedado el saldo de la cuenta — el criterio
               que sacamos en v2.385.0. El texto de abajo ya explicaba la deuda
               nueva pero el número era el viejo, así que este modal mostraba
               millones de más justo donde dice "de dónde sale cada número". */
            deuda={deudaPorCuotas(t, comprobantes, mesRes).total}
            cicloDesde={fRes?.cierre ? fmtDia(fRes.cierre) : '—'}
            cicloHasta={fProx?.cierre ? fmtDia(fProx.cierre) : '—'}
            onClose={() => setExplicando(null)} />
        )
      })()}

      {editGasto && (
        editGasto.comp.recarga_id
          ? <ModalEditarRecarga comp={editGasto.comp} onClose={() => setEditGasto(null)} />
          : <ModalEditarGasto comp={editGasto.comp} tarjeta={editGasto.tarjeta}
                              onClose={() => setEditGasto(null)}
                              ctx={{ dir, aplicarComprobante, recargar, hogar }} />
      )}
    </div>
  )
}

// ═══ Modal: importar cuotas y consumos detectados en un análisis como gastos ═══
