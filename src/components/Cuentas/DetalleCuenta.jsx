// src/components/Cuentas/DetalleCuenta.jsx
// Vista de detalle de una cuenta: saldo, stats y todos sus movimientos.

import { useState, useMemo, useEffect, useRef, useCallback, Suspense } from 'react'
import { pantalla } from '../../utils/pantallaLazy' // v2.915.0
import { useAuth }       from '../../context/AuthContext'
import { useHogar }      from '../../context/HogarContext'
import { gruposDelHogar } from '../../utils/gruposTarjeta'   // v2.380.0
import { ESTILOS_PLAN, deudaPorCuotas } from '../../utils/tarjetas'  // v2.380.0 · v2.387.0
import { useCuentas }    from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { formatMonto }   from '../../utils/dinero'
import { saldoDeTarjeta } from '../../utils/saldoTarjeta' // v2.252.0
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { useMonedaVista } from '../../hooks/useMonedaVista' // v2.734.0: la misma lente de Cuentas
import { aLaVista } from '../../utils/monedaVista'
import { esBimonetaria, monedaEnCuenta, bolsilloDe, monedasDe } from '../../utils/bimonetaria' // v2.730.0
import { calcularCuota, impactoEnCuenta, labelTipoComprobante } from '../../utils/tiposComprobante'
import { fechaReal as fechaRealDe } from '../../utils/flujo'

// v3.17.0: el renglón va en el día al que está IMPUTADO, pero se ordena (y
// suma el saldo) por el día REAL. Si son distintos, la hora sola confunde: un
// 18:35 del 24/11 queda debajo de un 15:00 del 25/11 dentro del "1/12". Con el
// día real a la vista, el orden se entiende.
const horaConDiaReal = (c) => {
  const real = fechaRealDe(c)
  if (!real || !c?.fecha || real.slice(0, 10) === String(c.fecha).slice(0, 10)) return c?.hora || ''
  const [, m, d] = real.slice(0, 10).split('-')
  return `📅 ${d}/${m}${c.hora ? ` ${c.hora}` : ''}`
}
// v2.398.0: los criterios de "qué es un gasto real" y "qué es plata que solo
// cambió de bolsillo" viven en un solo archivo, compartidos con las otras
// pantallas que contestan lo mismo.
import { estadisticasDeMovimientos, esGastoRealDeCuenta,
         esMovimientoInterno } from '../../utils/estadisticasCuenta'
// v2.398.0: el rendimiento contra la inflación — la misma cuenta que usa
// Admin → Ahorro desde la v2.257.0, que acá faltaba.
// v2.410.0: qué te sale tener esta cuenta (IIBB, recargas, comisiones)
import { costoDeCuenta } from '../../utils/costoCuenta'
import ModalCostoCuenta from './ModalCostoCuenta'
import FilaMovimiento from '../UI/FilaMovimiento' // v2.411.0: el renglón compartido
import TicketPartes from '../History/TicketPartes' // v2.871.0
import { filasConTickets } from '../../utils/divisionCategorias' // v2.871.0
import { saldosDeLaCuenta, ordenTraza } from '../../utils/trazabilidad' // v2.949.0 · v2.981.0
import { eliminarComprobante } from '../../services/comprobantesService'
import { recalcularDesdeInicio } from '../../services/cuentasService'
import ComprobanteModal       from '../History/ComprobanteModal'
import ModalEditarComprobante from '../History/ModalEditarComprobante'
import ModalTransferir from './ModalTransferir'
import ModalRegistrarMovimiento from './ModalRegistrarMovimiento'
import ModalRegistrarRendimiento from './ModalRegistrarRendimiento'
import RendimientosCuenta from './RendimientosCuenta'
import SeccionCuenta from './SeccionCuenta' // v2.953.0
import TilesFlujo from './TilesFlujo' // v2.956.0: compartidos con los movimientos de la persona
import BloqueGastoReal from './BloqueGastoReal'
import { usePreferenciasCuenta } from '../../hooks/usePreferenciasCuenta' // v2.953.0
import ModalResumenDia from '../History/ModalResumenDia'   // v2.225.0
import ModalAnalizarCuenta from './ModalAnalizarCuenta'    // v2.247.0
import ModalTopeCuenta from './ModalTopeCuenta'            // v2.583.0
import ModalDetalleFlujo from './ModalDetalleFlujo'        // v2.667.0: vivía acá adentro
import ModalRecargasDeCuenta from './ModalRecargasDeCuenta' // v2.680.0
import BarraPorMedio from '../UI/BarraPorMedio'            // v2.671.0
import { ElegirDestino } from '../UI/DestinoRecarga'        // v2.679.0
import { todoPara } from '../../utils/recargas'             // v2.679.0
import { medioDeEgreso, egresosPorMedio, tilesPorMedio } from '../../utils/porMedio' // v2.671.0
import { useCategorias } from '../../context/CategoriasContext'
import { guardarComprobante, actualizarComprobante } from '../../services/comprobantesService'
import BarraMeses from '../UI/BarraMeses'
import IconoTipo  from '../UI/IconoTipo'
import { hoyMesKey, sumarMesesKey, mesLabelKey, mesesEntreKeys, mesCortoKey } from '../../utils/fechasMes'
import { compararTilesDeCuenta } from '../../utils/desglose' // v2.844.0
import LineaVsTile from '../UI/LineaVsTile' // v2.844.0
// v2.289.0: el mes de la cuenta en calendario, con el criterio del resumen del día
import { armarMesCalendario, montoCorto, claseCalor } from '../../utils/calendarioMes'
// v2.590.0: el ritmo del mes y la comparación contra los meses de antes — las
// mismas funciones y el mismo bloque que el calendario de una finalidad.
import { compararFlujosAlDia } from '../../utils/ritmoDelGasto'
import ComparacionDeDias from '../UI/ComparacionDeDias'
import { esEntreCuentas } from '../../utils/resumenDia'
import {                                                   // v2.282.0
  SERVICIOS_RECARGA, servicioDeRecarga, pctSugerido, modoSugerido,
  calcularRecarga, cuentasDestino,
} from '../../utils/recargaTarjeta'
import { hoyISO } from '../../utils/fechas' // v2.440.0
import { avisar, confirmar } from '../UI/Dialogos' // v2.456.0
import { iconoDeCuenta } from '../../services/cuentasService' // v2.630.0
import { laOtraCuenta, rotuloDeLaOtra, colorDeCuenta } from '../../utils/laOtraCuenta' // v2.660.0 · v2.662.0
import { nombreDeContraparte } from '../../utils/nombreMovimiento' // v2.972.0
import { plano } from '../../utils/textoPlano' // v2.972.0
import BotonPDF from '../UI/BotonPDF' // v2.974.0
import { informeBusquedaCuenta } from '../../utils/pdf/informes/busquedaCuenta' // v2.975.0
import { totalDeBusqueda, diasDeBusqueda, rangoDeBusqueda, dentroDelRango, textoDelRango } from '../../utils/busquedaCuenta' // v2.975.0 · v2.976.0
import { otraParteDe } from '../UI/FilaMovimiento' // v2.975.0
import { detalleDeChequeo, pasaBusquedaChequeo, chequeoDelMes, conTilde } from '../../utils/chequeoBanco' // v2.965.0 · v2.971.0
import { guardarChequeoBanco } from '../../services/cuentasService' // v2.993.0
import { claveDeRenglon, tildadosDeLaCuenta, tildesEnOtrasCuentas } from '../../utils/controlRevision' // v2.993.0 · v3.19.0
import { estadoDelControl } from '../../utils/controlRevision' // v2.980.0
import ModalControlRevision, { ResumenControl, LineaControl, BotonMarcarRevisado, ModalMarcarRevisado } from './ControlRevision' // v2.980.0
// v2.915.0: 🔎 seguir la plata (lazy: es una pantalla aparte)
const ModalTrazabilidad = pantalla(() => import('../History/ModalTrazabilidad'))
const ModalChequeoBanco = pantalla(() => import('./ModalChequeoBanco')) // v2.960.0
const ModalRetencionesIIBB = pantalla(() => import('./ModalRetencionesIIBB')) // v2.982.0

// v2.134.0: banda separadora por día, igual que en Movimientos. La lista de la
// cuenta siempre muestra un mes solo, así que alcanza con el día y el número.
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
// v2.971.0: `conMes` cuando la lista mezcla meses (búsqueda, todos los meses)
const labelDia = (iso, conMes = false) => {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  if (!y || !m || !d) return 'Sin fecha'
  const dia = `${DIAS_SEM[new Date(y, m - 1, d).getDay()]} ${d}`
  return conMes ? `${dia} ${mesCortoKey(String(iso).slice(0, 7), { anio: true })}` : dia
}

// v2.824.0: la moneda que se puede vender desde la cuenta: la suya si no es
// pesos, o la extra de una bimonetaria (pesos + euros). null = solo pesos.
// v2.923.0: el ícono de cada moneda extranjera (el euro tenía el del dólar o ninguno)
const ICONO_MONEDA = { USD: '💵', EUR: '💶' }
const NOMBRE_MONEDA = { USD: 'dólares', EUR: 'euros' }
const monedaVendible = (cuenta) => (cuenta?.moneda && cuenta.moneda !== 'ARS') ? cuenta.moneda
  : monedasDe(cuenta || {}).find(m => m !== 'ARS') || null

export default function DetalleCuenta({ cuenta: cuentaProp, onClose, onEditarCuenta, foco = null }) {
  const { user }    = useAuth()
  const { hogar }   = useHogar()
  const { revertirComprobante, recargar, cuentas: cuentasCtx, editar } = useCuentas()
  // Usar siempre la versión VIVA de la cuenta (con el saldo recalculado):
  // si usáramos la prop, el saldo quedaría congelado al momento de abrir
  // el detalle (ej: al registrar un rendimiento no se veía reflejado).
  const cuenta = cuentasCtx.find(c => c.id === cuentaProp.id) || cuentaProp
  // v2.953.0: 🗂️ las secciones plegables, recordadas por usuario + cuenta en este teléfono
  const [prefs, alternarSeccion] = usePreferenciasCuenta(user?.uid, cuenta?.id)
  const verComparacion = !!prefs.comparacion // v2.954.0
  const [verMasHerramientas, setVerMasHerramientas] = useState(false)
  const { oculto: ocultoGlobal, toggle: toggleOculto, ocultaParte, togglePart } = useOcultarSaldos()
  // v2.977.0: DOS cosas que se esconden por separado. El SALDO de la cuenta es
  // la misma clave del ojito de la cuenta en la lista (`cuenta:<id>`: ahí
  // también tapa el saldo); los MONTOS de los movimientos son `montos:<id>`.
  // El global y el de la persona (`miembro:`) siguen tapando todo.
  const [verMenuOcultar, setVerMenuOcultar] = useState(false)
  const ocultoTodo = ocultoGlobal || ocultaParte(cuenta?.propietario ? `miembro:${cuenta.propietario}` : null)
  const ocultoSaldo = ocultoTodo || ocultaParte(`cuenta:${cuenta?.id}`)
  const oculto = ocultoTodo || ocultaParte(`montos:${cuenta?.id}`)
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)
  const fmtSaldo = (m, mo) => ocultoSaldo ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)
  // v2.923.0: en una cuenta con dos monedas cada movimiento se dice en la de SU
  // bolsillo (EUR 110, no $ 110). Los tiles del mes son de la principal; lo de
  // la otra moneda va aparte (`flujoExtra`).
  const principalCuenta = cuenta?.moneda || 'ARS'
  const monedaDeFila = (c) => (esBimonetaria(cuenta) ? bolsilloDe(cuenta, monedaEnCuenta(c, cuenta.id)) : principalCuenta)
  const enPrincipal = (c) => monedaDeFila(c) === principalCuenta
  const dir = useDirectorio()
  const { vista: monedaVista, cotizacion } = useMonedaVista(dir?.comprobantes)
  const comprobantes = dir?.comprobantes || []
  const { categorias } = useCategorias()   // v2.225.0: rótulos del resumen del día

  const [mesOffset,      setMesOffset     ] = useState(0)    // v2.88.0: barra de meses
  const [verTodos,       setVerTodos      ] = useState(false)
  const [filtroFlujo,    setFiltroFlujo   ] = useState(null) // null | 'ingresos' | 'egresos'
  const [detalleFlujo,   setDetalleFlujo  ] = useState(null) // v2.348.0: el panel con el desglose
  const [viendoRecargas, setViendoRecargas] = useState(false) // v2.680.0
  const [siguiendoPlata, setSiguiendoPlata] = useState(false) // v2.915.0
  const [chequeando, setChequeando] = useState(false) // v2.960.0: ✅ chequeo con el banco
  const [viendoRetenciones, setViendoRetenciones] = useState(false) // v2.982.0: 🧾 anexo de IIBB
  // v2.980.0: ✅ revisado hasta acá — el detalle del control y el movimiento que se está por marcar
  const [verControl, setVerControl] = useState(false)
  const [marcando, setMarcando] = useState(null)
  const [selectedComp,   setSelectedComp  ] = useState(null)
  // v2.993.0: ✓ revisado de a uno, en la lista. Es el MISMO tilde del ✅ chequeo
  // con el banco (`cuenta.chequeoBanco[mes]`, por renglón): se ve al toque y,
  // si el servidor lo rechaza, vuelve atrás.
  const [tildesLocal, setTildesLocal] = useState({})
  const [errorTilde, setErrorTilde] = useState(null)
  const firmaChequeo = JSON.stringify(cuenta?.chequeoBanco || {})
  useEffect(() => { setTildesLocal({}) }, [firmaChequeo])
  const tildesDelMes = (m) => tildesLocal[m] ?? chequeoDelMes(cuenta, m)
  // v3.19.0: ↔️ lo tildado en la OTRA cuenta de una transferencia entre cuentas
  // tuyas también cuenta acá (es el mismo movimiento). Se deduce, no se copia.
  const tildesDeOtras = useMemo(
    () => tildadosDeLaCuenta(null, (cuentasCtx || []).filter(c => c.id !== cuenta.id)), [cuentasCtx, cuenta.id])
  const tildadoDelOtroLado = (comp) => !!comp.cuenta_origen_id && !!comp.cuenta_destino_id && tildesDeOtras.has(claveDeRenglon(comp))
  const estaTildado = (comp) => tildesDelMes(String(comp.fecha || '').slice(0, 7)).includes(claveDeRenglon(comp)) || tildadoDelOtroLado(comp)
  const alternarTilde = (comp) => {
    const m = String(comp.fecha || '').slice(0, 7)
    const clave = claveDeRenglon(comp)
    const antes = tildesDelMes(m)
    const marcar = !estaTildado(comp)
    const nueva = conTilde(antes, clave, marcar)
    setErrorTilde(null)
    setTildesLocal(t => ({ ...t, [m]: nueva }))
    guardarChequeoBanco(cuenta.id, m, nueva).catch(e => { setTildesLocal(t => ({ ...t, [m]: antes })); setErrorTilde(e) })
    // Destildar: también del otro lado, o el tilde de allá lo seguiría mostrando.
    // (Tildar escribe solo acá: el otro lado lo deduce.)
    if (!marcar) {
      for (const o of tildesEnOtrasCuentas(comp, cuenta.id, cuentasCtx)) {
        guardarChequeoBanco(o.cuenta.id, o.mes, o.lista.filter(k => k !== clave)).catch(e => setErrorTilde(e))
      }
    }
  }
  // v2.225.0: el día cuyo cierre estás mirando, acotado a esta cuenta
  const [resumenDia,     setResumenDia    ] = useState(null)
  // v2.292.0: el desglose del saldo arranca plegado (se abre desde la barrita
  // que está pegada al saldo, arriba)
  const [verConciliacion, setVerConciliacion] = useState(false)
  const [editingComp,    setEditingComp   ] = useState(null)
  const [registrandoRend, setRegistrandoRend] = useState(false)
  const [comprandoUsd,    setComprandoUsd   ] = useState(false)
  const [vendiendoUsd,    setVendiendoUsd   ] = useState(false) // v2.319.0
  const [registrandoMov,  setRegistrandoMov ] = useState(false)
  const [recargando,      setRecargando     ] = useState(false) // v2.52.0: recarga desde tarjeta
  const [editandoRecarga, setEditandoRecarga] = useState(null)  // v2.53.2: editar una recarga enlazada
  const [transfiriendo,   setTransfiriendo   ] = useState(false) // v2.63.0: transferencia interna
  const [analizandoIA,    setAnalizandoIA    ] = useState(false) // v2.247.0
  const [editandoTopes,   setEditandoTopes   ] = useState(false) // v2.583.0
  const [verCosto,        setVerCosto        ] = useState(false) // v2.410.0

  const esCredito  = cuenta.tipo === 'tarjeta_credito'
  // v2.949.0: 🧮 el saldo que quedó después de cada movimiento (la misma cuenta
  // del saldo de arriba, en el orden de la lista). Si no termina en el saldo de
  // la app no se muestra ninguno.
  const saldosCorridos = useMemo(() => saldosDeLaCuenta(cuenta, comprobantes), [cuenta, comprobantes])
  const saldoTrasFila = (f) => {
    if (!saldosCorridos.cuadra) return null
    const ids = f._ticket ? f._ticket.partes.map(p => p.id) : [f.id]
    const s = ids.map(i => saldosCorridos.porId.get(i)).filter(Boolean).sort((a, b) => b.orden - a.orden)[0]
    return s ? { ...s, dudoso: ids.some(i => saldosCorridos.ordenIncierto.has(i)) } : null
  }
  const esCuentaAjena = cuenta.propietario !== user.uid

  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []
  const propietarioInfo = miembros.find(m => m.uid === cuenta.propietario)

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !selectedComp && !editingComp) onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose, selectedComp, editingComp])

  // Fix mobile: bloquear el scroll del fondo mientras el detalle está abierto.
  // Sin esto, la página de atrás scrollea/salta y la pantalla cambia de tamaño.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  // ── Movimientos vinculados a esta cuenta ──
  const todosMovimientos = useMemo(() => {
    const corte = cuenta.fechaCorte ? Date.parse(cuenta.fechaCorte) : 0
    return comprobantes
      .filter(c => c.cuenta_origen_id === cuenta.id || c.cuenta_destino_id === cuenta.id)
      .map(c => {
        const impacto = impactoEnCuenta(c, cuenta.id)
        // ¿Este movimiento cuenta para el saldo, o ya estaba incluido en el punto de partida?
        const esNuevo = !c.creadoEn?.seconds || (c.creadoEn.seconds * 1000 > corte)
        return { ...c, _signo: Math.sign(impacto), _impacto: impacto, _cuentaParaSaldo: esNuevo }
      })
      .filter(c => c._signo !== 0)
      // v2.195.0: por la fecha REAL — con `fecha` a secas, un gasto del 31
      // imputado a agosto quedaba arriba de uno del 1° de agosto.
      // v2.981.0: el MISMO orden del saldo (`ordenTraza`, dado vuelta): con
      // misma fecha, hora y carga desempata por id, así el saldo de cada
      // renglón y la línea de ✅ Revisado hasta acá no cambian de lugar.
      .sort((a, b) => ordenTraza(b, a))
  }, [comprobantes, cuenta])

  // v2.980.0: ✅ el punto de control (null en tarjetas: no tienen saldo propio).
  // La línea va arriba del renglón más nuevo de lo revisado, en el orden de la
  // lista: aparece UNA vez, en el mes o la búsqueda donde esté ese renglón.
  const estadoControl = useMemo(
    () => (esCredito ? null : estadoDelControl(cuenta, comprobantes, undefined, { cuentas: cuentasCtx })), [esCredito, cuenta, comprobantes, cuentasCtx])
  const idLineaControl = useMemo(() => {
    if (!estadoControl || estadoControl.estado === 'sinControl') return null
    return todosMovimientos.find(c => estadoControl.enTramo(c))?.id || null
  }, [estadoControl, todosMovimientos])
  // v2.997.0: ✓ lo de antes de "Revisado hasta acá" ya está revisado: se ve
  // tildado sin escribir nada (se deduce de la marca). Lo que cambió después
  // del control (afectado) no: eso es justo lo que hay que mirar.
  const porLaMarca = useMemo(() => {
    if (!estadoControl || estadoControl.estado === 'sinControl') return null
    const cambiados = new Set((estadoControl.cambios || []).map(x => x?.mov?.id).filter(Boolean))
    return (comp) => {
      const partes = comp?._ticket?.partes || [comp]
      return partes.length > 0 && partes.every(p => estadoControl.enTramo(p) && !cambiados.has(p.id))
    }
  }, [estadoControl])

  // ── Filtrado por período (v2.88.0: por mes con la barra) ──
  const mesKey = sumarMesesKey(hoyMesKey(), mesOffset)


  // ─── v2.289.0: EL MES DE ESTA CUENTA, EN CALENDARIO ───
  // La lista dice qué pasó; el calendario dice CUÁNDO. Se arma con el mismo
  // criterio que el resumen del día de la cuenta (v2.288.0): lo que movió su
  // saldo, sin contar las pasadas a otra cuenta tuya —que no son gasto—.
  // Tocás un día y se abre ese mismo resumen.
  const [verCalendario, setVerCalendario] = useState(() => {
    try { return localStorage.getItem('gf_cuenta_calendario') === '1' } catch { return false }
  })
  const cajaRef = useRef(null) // v2.955.0: el scroll del modal
  const cambiarCalendario = (v) => {
    setVerCalendario(v)
    try { localStorage.setItem('gf_cuenta_calendario', v ? '1' : '0') } catch {}
  }
  const iconoCategoria = useMemo(() => {
    const map = Object.fromEntries((categorias || []).map(c => [c.value, c.icono || '📌']))
    return (v) => map[v] || '📌'
  }, [categorias])
  // ⚠️ Cuánto movió esta cuenta ese movimiento. UNA definición, usada por la
  // grilla y por la comparación: si cada una decidiera por su lado, la celda y
  // el renglón de abajo podrían decir números distintos del mismo día.
  const signoDelMov = useMemo(
    () => (c) => (esEntreCuentas(c) ? 0 : impactoEnCuenta(c, cuenta.id)),
    [cuenta.id])
  const calendario = useMemo(
    () => armarMesCalendario(todosMovimientos, mesKey, { signoDe: signoDelMov, iconoCategoria }),
    [todosMovimientos, mesKey, iconoCategoria, signoDelMov])

  // ─── v2.590.0: EL DÍA QUE SE ESTÁ MIRANDO ───
  //
  // "Me gustaría el formato que yo voy apretando y voy viendo la evolución.
  // La diferencia con las cuentas es que ahí también hay ingresos y egresos."
  //
  // Tocar un día ahora lo ELIGE y abre abajo cómo venías a esa altura. El
  // cierre del día sigue estando, a un toque más: es otra pregunta —qué pasó
  // ese día— y taparla con un modal hacía que la evolución no se pudiera ver.
  const [diaElegido, setDiaElegido] = useState(null)
  const [diaFlotante, setDiaFlotante] = useState(null) // v2.967.0: 🗓️ los movimientos del día, en una ventana
  const [compararDias, setCompararDias] = useState(false)

  // ─── v2.698.0: 🔍 ABRIR LA CUENTA EN UN MOVIMIENTO ───
  // "La lupa está bien, pero faltaría que me lleve al día exacto del
  // movimiento." Viniendo de un movimiento (`foco`), la cuenta abre en SU mes,
  // con su día elegido, y el renglón se busca y se marca un momento.
  const [resaltado, setResaltado] = useState(null)
  useEffect(() => {
    const mes = String(foco?.fecha || '').slice(0, 7)
    if (!foco?.id || !mes) return
    setVerTodos(false)
    setMesOffset(mesesEntreKeys(hoyMesKey(), mes) ?? 0)
    setDiaElegido(foco.fecha)
    setResaltado(foco.id)
    const t = setTimeout(() => setResaltado(null), 4000)
    return () => clearTimeout(t)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco?.id])
  useEffect(() => {
    if (!resaltado) return
    // después de pintar el mes nuevo: el renglón recién existe en el próximo cuadro.
    // v2.968.0: se vuelve a centrar un par de veces — lo de arriba (tiles,
    // comparaciones) termina de dibujarse después y empujaba el renglón fuera
    // de la vista. Primero la lista (tiene su propio scroll), después la ventana.
    // v2.969.0: se busca ADENTRO de esta cuenta. Una transferencia es UN
    // documento y su renglón está en las dos cuentas: con `document`, la
    // cuenta abierta desde la ficha encontraba el de la cuenta de ATRÁS y
    // nunca bajaba hasta el día.
    const centrar = () => {
      const el = (cajaRef.current || document).querySelector(`[data-mov="${resaltado}"]`)
      if (!el) return
      const lista = el.closest('.scroll-lista')
      if (lista) lista.scrollTop += el.getBoundingClientRect().top - lista.getBoundingClientRect().top - lista.clientHeight / 2 + el.offsetHeight / 2
      el.scrollIntoView?.({ block: 'center' })
    }
    const ts = [150, 500, 1100].map(ms => setTimeout(centrar, ms))
    return () => ts.forEach(clearTimeout)
  }, [resaltado, mesOffset])
  // v2.980.0: ➡️ ir al renglón de un movimiento (el del control): su mes, sin búsqueda
  // v2.981.0: ▶ Continuar revisión — el pendiente MÁS VIEJO (en la lista, el
  // que queda justo arriba de la línea). No marca ni cambia nada: solo lleva ahí.
  const primerPendiente = useMemo(() => {
    if (!estadoControl || estadoControl.estado !== 'pendiente') return null
    const i = idLineaControl ? todosMovimientos.findIndex(c => c.id === idLineaControl) : todosMovimientos.length
    return todosMovimientos.slice(0, i < 0 ? todosMovimientos.length : i).filter(c => !estadoControl.enTramo(c) && !estadoControl.tildado?.(c)).at(-1) || null
  }, [estadoControl, idLineaControl, todosMovimientos])
  // ⚠️ v3.6.2: DÓNDE VA LA LÍNEA cuando el movimiento marcado no está en la
  // lista (es de otro mes): debajo del primero que quedó DESPUÉS de la marca,
  // esté tildado o no. Se usaba `primerPendiente`, que saltea lo tildado, y la
  // línea subía con cada ✓: lo tildado quedaba "debajo de Revisado hasta…" con
  // un saldo que nadie validó. Tildar es "este lo vi"; la línea y el saldo
  // validado se mueven SOLO con "✅ hasta acá".
  const primeroTrasLaMarca = useMemo(() => {
    if (!estadoControl || estadoControl.estado === 'sinControl') return null
    return todosMovimientos.filter(c => !estadoControl.enTramo(c)).at(-1) || null
  }, [estadoControl, todosMovimientos])
  // v3.7.0: el último movimiento que suma al saldo — donde se valida cuando ya está todo tildado
  const ultimoQueCuenta = useMemo(
    () => (estadoControl?.todoTildado ? todosMovimientos.find(c => c._cuentaParaSaldo !== false && !estadoControl.enTramo(c)) || null : null),
    [estadoControl, todosMovimientos])
  const irAlMovimiento = (c) => {
    if (!c) return
    const partes = c.division_id ? todosMovimientos.filter(x => x.division_id === c.division_id) : []
    const id = partes.length > 1
      ? [...partes].sort((a, b) => (Number(a.division_parte) || 0) - (Number(b.division_parte) || 0))[0].id
      : c.id
    setBuscando(false); setTextoBuscar(''); setDesdeBuscar(''); setHastaBuscar(''); setFiltroFlujo(null)
    setVerTodos(false)
    setMesOffset(mesesEntreKeys(hoyMesKey(), String(c.fecha || '').slice(0, 7)) ?? 0)
    setResaltado(id)
    setTimeout(() => setResaltado(r => (r === id ? null : r)), 4000)
  }
  const diaDelMes = diaElegido ? Number(diaElegido.slice(8, 10)) : 0
  const ritmo = useMemo(() => (diaDelMes
    ? compararFlujosAlDia(todosMovimientos, {
        mes: mesKey, dia: diaDelMes,
        // ⚠️ Dos flujos, NUNCA sumados: que haya entrado más que el promedio
        // es una buena noticia y que haya salido más no lo es.
        salidaDe: (c) => Math.max(0, -signoDelMov(c)),
        entradaDe: (c) => Math.max(0, signoDelMov(c)),
      })
    : null), [todosMovimientos, mesKey, diaDelMes, signoDelMov])
  // v2.410.0: lo que cuesta tener esta cuenta en el período que estás mirando.
  // Va como un chip al lado del de internas: no agrega un bloque a la pantalla
  // que acabamos de despejar, y aparece solo si hay algo que cobrar.
  const periodoCosto = useMemo(() => verTodos
    ? {}
    : { desde: `${mesKey}-01`, hasta: `${mesKey}-31` }, [verTodos, mesKey])
  const costo = useMemo(
    () => costoDeCuenta(cuenta, comprobantes, periodoCosto),
    [cuenta, comprobantes, periodoCosto])

  // v2.680.0: ¿esta cuenta tuvo alguna recarga? (por cualquier pata)
  const tuvoRecargas = useMemo(() => todosMovimientos.some(c => c.recarga_id), [todosMovimientos])

  const movimientosFiltrados = useMemo(() => {
    if (verTodos) return todosMovimientos
    return todosMovimientos.filter(c => String(c.fecha || '').slice(0, 7) === mesKey)
  }, [todosMovimientos, verTodos, mesKey])

  // ── Filtro por flujo (tocando los tiles) ──
  const movimientosMostrados = useMemo(() => {
    if (filtroFlujo === 'ingresos') return movimientosFiltrados.filter(c => c._signo > 0)
    if (filtroFlujo === 'egresos')  return movimientosFiltrados.filter(c => c._signo < 0)
    // v2.105.0: solo los egresos que son gasto real (sin movimientos internos)
    if (filtroFlujo === 'gasto')    return movimientosFiltrados.filter(c => c._signo < 0 && esGastoRealDeCuenta(c))
    // v2.106.0: solo la plata que se movió entre cuentas propias
    if (filtroFlujo === 'internas') return movimientosFiltrados.filter(esMovimientoInterno)
    // v2.671.0: un medio de la barra (QR, transferencias…): lo que SALIÓ de
    // esta cuenta por ese medio
    if (String(filtroFlujo || '').startsWith('medio:')) {
      const medio = filtroFlujo.slice(6)
      return movimientosFiltrados.filter(c => c._signo < 0 && medioDeEgreso(c) === medio)
    }
    return movimientosFiltrados
  }, [movimientosFiltrados, filtroFlujo])

  // v2.871.0: 🧾 un pago dividido en categorías es UN renglón (el ticket), como
  // en Movimientos. El monto del renglón es lo que el ticket movió en ESTA
  // cuenta (la suma de los `_impacto` de sus partes); los totales del día y
  // de la cuenta siguen saliendo de `movimientosMostrados`.
  const filasCuenta = useMemo(() => filasConTickets(movimientosMostrados).map(f => f._ticket
    ? { ...f, _impacto: f._ticket.partes.reduce((s, p) => s + (Number(p._impacto) || 0), 0) }
    : f), [movimientosMostrados])

  // v2.971.0: 🔍 buscar un movimiento por nombre o por monto, en TODOS los meses
  // de la cuenta (lo que se busca casi nunca está en el mes que estás mirando).
  // La misma regla del buscador del chequeo (`pasaBusquedaChequeo`): solo
  // números → el monto; si no, el nombre, el tipo, el concepto y la otra cuenta.
  // Solo filtra la vista: no escribe nada.
  const [buscando, setBuscando] = useState(false)
  const [textoBuscar, setTextoBuscar] = useState('')
  const qBuscar = buscando ? textoBuscar.trim() : ''
  // v2.973.0: dónde se busca. Escribir busca en todos los meses; elegir un
  // comercio de la lista (que es la del mes mirado) busca en ESE mes. Un chip
  // en el renglón de resultados lo cambia.
  const [buscarEnTodos, setBuscarEnTodos] = useState(true)
  // v2.976.0: 📅 desde / hasta. Con fechas, el rango manda sobre el mes: se
  // busca en todos los meses y solo lo que cae entre esas dos fechas.
  const [desdeBuscar, setDesdeBuscar] = useState('')
  const [hastaBuscar, setHastaBuscar] = useState('')
  const rangoBuscar = useMemo(() => buscando ? rangoDeBusqueda(desdeBuscar, hastaBuscar) : rangoDeBusqueda('', ''),
    [buscando, desdeBuscar, hastaBuscar])
  const textoRango = textoDelRango(rangoBuscar)
  const filasBusqueda = useMemo(() => {
    if (!qBuscar && !rangoBuscar.activo) return null
    return filasConTickets(rangoBuscar.activo || buscarEnTodos ? todosMovimientos : movimientosFiltrados)
      .map(f => f._ticket ? { ...f, _impacto: f._ticket.partes.reduce((s, p) => s + (Number(p._impacto) || 0), 0) } : f)
      .filter(f => !rangoBuscar.activo || dentroDelRango(f.fecha, rangoBuscar))
      .filter(f => {
        if (!qBuscar) return true
        const opciones = {
          nombre: laOtraCuenta(f, cuenta.id, cuentasCtx)?.cuenta?.nombre || '',
          tipo: labelTipoComprobante(f, cuentasCtx, { cuentaId: cuenta.id }),
        }
        if (pasaBusquedaChequeo(f, qBuscar, opciones)) return true
        // un ticket: también lo que dice cada parte (concepto, comercio); el monto es el del ticket
        return !/^[\d.,\s$-]+$/.test(qBuscar) && (f._ticket?.partes || []).some(p => pasaBusquedaChequeo(p, qBuscar))
      })
  }, [qBuscar, rangoBuscar, buscarEnTodos, todosMovimientos, movimientosFiltrados, cuenta.id, cuentasCtx])
  const filasLista = filasBusqueda || filasCuenta
  // v2.981.0: si el renglón marcado no está en lo que se ve (otro mes), la línea
  // va debajo del primer pendiente: igual se ve dónde empieza lo que falta revisar
  const tieneId = (f, id) => !!id && (f._ticket ? f._ticket.partes.some(p => p.id === id) : f.id === id)
  const lineaEnLista = !!idLineaControl && filasLista.some(f => tieneId(f, idLineaControl))

  // v2.972.0: 🏪 con quién hubo movimientos en esta cuenta, para buscar
  // tocando en vez de escribir. v2.973.0: los del período mirado (el mes, o
  // todos si está en "todos los meses"), no los de siempre. Los traspasos entre cuentas propias
  // no son un comercio: quedan afuera. Se agrupa por el nombre sin acentos ni
  // mayúsculas y se muestra el más usado de cómo está escrito.
  const [verComercios, setVerComercios] = useState(false)
  // v2.975.0: lo que suma la búsqueda, en UN número (con signo, en ESTA
  // cuenta). Las bandas de cada día suman también solo lo encontrado.
  const [exportarBusqueda, setExportarBusqueda] = useState(false)
  const [pdfConSaldo, setPdfConSaldo] = useState(false) // v2.978.0
  // v2.979.0: la hoja de celular es angosta (los montos se leen sin hacer zoom);
  // arranca en esa en el teléfono y en A4 en la compu.
  const [pdfFormato, setPdfFormato] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth >= 640 ? 'a4' : 'celular')
  const opcionesBusqueda = { impacto: (f) => f._impacto, moneda: (f) => monedaDeFila(f), principal: principalCuenta }
  const totalBusqueda = useMemo(() => filasBusqueda?.length ? totalDeBusqueda(filasBusqueda, opcionesBusqueda) : null,
    [filasBusqueda])
  const bandasBusqueda = useMemo(() => {
    if (!filasBusqueda) return null
    const acc = {}
    for (const d of diasDeBusqueda(filasBusqueda, opcionesBusqueda)) {
      const r = acc[d.fecha] = { entra: 0, sale: 0, extra: {} }
      for (const t of Object.values(d.porMoneda)) {
        if (t.moneda === principalCuenta) { r.entra = t.entra; r.sale = t.sale }
        else r.extra[t.moneda] = { entra: t.entra, sale: t.sale }
      }
    }
    return acc
  }, [filasBusqueda])
  const conSigno = (n, mo) => (n < 0 ? '−' : n > 0 ? '+' : '') + fmt(Math.abs(n), mo)
  const exportarLoFiltrado = () => informeBusquedaCuenta({
    cuenta: cuenta.nombre, busqueda: qBuscar,
    periodo: textoRango || (buscarEnTodos ? 'Todos los meses' : mesLabelKey(mesKey)),
    filas: filasBusqueda || [], opciones: opcionesBusqueda,
    etiquetas: {
      dia: (fecha) => labelDia(fecha, true),
      nombre: (c) => { const otra = laOtraCuenta(c, cuenta.id, cuentasCtx)
        // sin flechas: la fuente del PDF no las tiene
        return otra ? `${otra.sentido === 'sale' ? 'A' : 'De'} ${otra.cuenta?.nombre || 'otra cuenta'}` : otraParteDe(c, c._signo > 0) },
      linea: (c) => { const cc = calcularCuota(c.monto, c.cuotas)
        return [horaConDiaReal(c), labelTipoComprobante(c, cuentasCtx, { cuentaId: cuenta.id }), cc ? `${cc.cuotas}× cuotas` : null].filter(Boolean).join(' · ') },
      concepto: (c) => c._ticket
        ? c._ticket.partes.map(p => `${categorias.find(x => x.value === p.categoria)?.label || p.categoria || 'Sin categoría'} ${formatMonto(Math.abs(Number(p._impacto) || 0), monedaDeFila(p))}`).join(' · ')
        : (c.concepto || ''),
      // v2.978.0: el saldo de la cuenta va al papel solo si lo pedís
      saldo: (c) => { if (!pdfConSaldo) return null
        const sd = saldoTrasFila(c)
        return sd ? { texto: `saldo ${sd.dudoso ? '≈ ' : ''}${formatMonto(sd.saldo, monedaDeFila(c))}`, negativo: sd.saldo < 0 } : null },
    },
    hoy: hoyISO(),
  })
  const comerciosDeLaCuenta = useMemo(() => {
    if (!verComercios) return []
    const grupos = new Map()
    for (const c of movimientosFiltrados) {
      if (laOtraCuenta(c, cuenta.id, cuentasCtx)) continue
      const nombre = nombreDeContraparte(c)
      const clave = plano(nombre)
      if (!clave) continue
      const g = grupos.get(clave) || { clave, nombres: new Map(), cantidad: 0, total: 0, ultima: '' }
      g.nombres.set(nombre, (g.nombres.get(nombre) || 0) + 1)
      g.cantidad += 1
      g.total += Math.abs(Number(c._impacto) || 0)
      if (String(c.fecha || '') > g.ultima) g.ultima = String(c.fecha || '')
      grupos.set(clave, g)
    }
    return [...grupos.values()]
      .map(g => ({ ...g, nombre: [...g.nombres.entries()].sort((a, b) => b[1] - a[1])[0][0] }))
      .sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre))
  }, [verComercios, movimientosFiltrados, cuenta.id, cuentasCtx])
  const comerciosVisibles = useMemo(() => {
    const q = plano(textoBuscar)
    return q && !/^[\d.,\s$-]+$/.test(q) ? comerciosDeLaCuenta.filter(g => g.clave.includes(q)) : comerciosDeLaCuenta
  }, [comerciosDeLaCuenta, textoBuscar])

  // v2.960.0: ✅ los renglones de un mes para el chequeo con el banco: los MISMOS
  // de la lista (un ticket dividido es uno, con lo que movió en esta cuenta), de
  // la moneda principal y sin el filtro de los tiles.
  const filasDelMesParaChequeo = useCallback((m) => filasConTickets(
    todosMovimientos.filter(c => String(c.fecha || '').slice(0, 7) === m && enPrincipal(c)))
    .map(f => f._ticket ? { ...f, _impacto: f._ticket.partes.reduce((s, p) => s + (Number(p._impacto) || 0), 0) } : f),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [todosMovimientos])

  // v2.671.0: POR DÓNDE SALIÓ LA PLATA DE ESTA CUENTA, la misma barra de
  // Movimientos. Solo lo que resta de ESTA cuenta (`_signo < 0`): una
  // transferencia que entró no es un egreso de acá aunque su tipo sea "enviada".
  const tilesMedio = useMemo(() => esCredito ? [] : tilesPorMedio(
    egresosPorMedio(movimientosFiltrados.filter(c => c._signo < 0))),
  [movimientosFiltrados, esCredito])

  // v2.844.0: los tiles de la cuenta contra el mes anterior (al mismo día si
  // es el mes en curso). En una tarjeta no: su "egreso" es deuda, no salida.
  const compTilesCuenta = useMemo(() => {
    if (verTodos || esCredito) return null
    const alDia = mesKey === hoyMesKey() ? new Date().getDate() : null
    return compararTilesDeCuenta({ movimientos: todosMovimientos.filter(enPrincipal), hasta: mesKey, cortarAlDia: alDia,
                                   montoMedio: (c) => Number(c.monto) || 0, esGasto: esGastoRealDeCuenta })
  }, [todosMovimientos, mesKey, verTodos, esCredito])

  // v2.134.0: cuánto entró y salió DE ESTA CUENTA cada día, para la banda
  // separadora. Se usa el impacto ya calculado sobre la cuenta.
  // v2.923.0: el día suma por moneda (monedaDeFila): nunca se mezclan.
  const resumenPorDia = useMemo(() => {
    const acc = {}
    movimientosMostrados.forEach(c => {
      const k = c.fecha || ''
      const r = acc[k] || (acc[k] = { entra: 0, sale: 0, extra: {} })
      const monto = Math.abs(c._impacto) || Number(c.monto) || 0
      const mo = monedaDeFila(c)
      const destino = mo === (cuenta.moneda || 'ARS') ? r : (r.extra[mo] || (r.extra[mo] = { entra: 0, sale: 0 }))
      if (c._signo > 0) destino.entra += monto
      else destino.sale += monto
    })
    return acc
  }, [movimientosMostrados, cuenta])

  // ── Stats del período ──
  // v2.398.0: la cuenta la hace utils/estadisticasCuenta, que es el mismo
  // criterio que usan el 📊 de la card y el listado por persona. Vivía acá
  // adentro y las otras dos pantallas tenían su propia versión — que contaba
  // `monto` en vez del impacto y no separaba las internas, así que el mismo mes
  // daba números distintos según por dónde entraras.
  const stats = useMemo(() => estadisticasDeMovimientos(movimientosFiltrados.filter(enPrincipal)),
    [movimientosFiltrados, cuenta])
  const flujoExtra = useMemo(() => {
    const out = {}
    movimientosFiltrados.forEach(c => {
      if (enPrincipal(c)) return
      const r = out[monedaDeFila(c)] || (out[monedaDeFila(c)] = { entra: 0, sale: 0 })
      const monto = Math.abs(c._impacto) || Number(c.monto) || 0
      if (c._signo > 0) r.entra += monto
      else r.sale += monto
    })
    return out
  }, [movimientosFiltrados, cuenta])

  /**
   * v2.203.0: de dónde sale el saldo — el arrastre del mes anterior.
   *
   * El panel de arriba muestra lo que entró y salió EN EL MES, pero el saldo de
   * la cuenta viene de antes: si arrancaste agosto con $5.661 y el neto del mes
   * fue +$97.500, el saldo tiene que dar $103.161. Sin ese arrastre a la vista,
   * los números "no cierran" aunque estén bien.
   *
   * El arrastre se calcula desde el PUNTO DE PARTIDA hacia adelante (no restando
   * del saldo actual): así la suma reconstruye el saldo de forma independiente y
   * si algo no cuadra, se nota.
   */
  const conciliacion = useMemo(() => {
    if (verTodos) return null
    const base = Number(cuenta.saldoBase ?? cuenta.saldoInicial) || 0
    // Solo los que mueven el saldo (los anteriores a la fecha de corte ya están
    // adentro del punto de partida)
    // v2.730.0: en una cuenta con pesos y dólares, esta cuenta es la de la
    // moneda PRINCIPAL: los dólares tienen su propio saldo y no entran acá.
    const principal = cuenta.moneda || 'ARS'
    const cuentan = todosMovimientos.filter(c => c._cuentaParaSaldo
      && (!esBimonetaria(cuenta) || bolsilloDe(cuenta, monedaEnCuenta(c, cuenta.id)) === principal))
    const mesDe = (c) => String(c.fecha || '').slice(0, 7)
    const sum = (arr) => arr.reduce((s, c) => s + (Number(c._impacto) || 0), 0)

    const inicio      = base + sum(cuentan.filter(c => mesDe(c) < mesKey))
    const netoMes     = sum(cuentan.filter(c => mesDe(c) === mesKey))
    const posteriores = sum(cuentan.filter(c => mesDe(c) > mesKey))
    const cierre      = inicio + netoMes
    const saldoApp    = Number(cuenta.saldoActual) || 0
    const dif         = saldoApp - (cierre + posteriores)
    return {
      inicio, netoMes, cierre, posteriores, saldoApp, dif,
      cuadra: Math.abs(dif) < 0.01,
      // el neto de arriba suma `monto`; este suma el impacto real en la cuenta.
      // Difieren, por ejemplo, en transferencias que cambiaron de moneda.
      difNeto: Math.abs(netoMes - stats.neto) > 0.01,
    }
  }, [todosMovimientos, cuenta, mesKey, verTodos, stats.neto])

  const handleEliminar = async (comp) => {
    // v2.53.2: las recargas con tarjeta son 2 movimientos enlazados — se borran juntos
    // v2.871.0: 🧾 una parte de un ticket tampoco se borra suelta: el ticket es UNO
    const vinculados = comp.recarga_id
      ? comprobantes.filter(c => c.recarga_id === comp.recarga_id && c.id !== comp.id)
      : comp.division_id
      ? comprobantes.filter(c => c.division_id === comp.division_id && c.id !== comp.id)
      : []
    const total = [comp, ...vinculados].reduce((s, c) => s + (Number(c.monto) || 0), 0)
    const msg = vinculados.length > 0 && comp.division_id
      ? `Es un ticket de ${formatMonto(total, comp.moneda)} en ${vinculados.length + 1} partes. ¿Lo eliminás entero?`
      : vinculados.length > 0
      ? `Este movimiento es parte de una RECARGA CON TARJETA: se borra también su par (${vinculados.length === 1 ? 'el otro lado' : 'los otros lados'}). ¿Eliminás ambos?`
      : `¿Eliminás el comprobante de ${formatMonto(comp.monto, comp.moneda)}?`
    if (!await confirmar(msg)) return
    try {
      await eliminarComprobante(comp.id)
      for (const v of vinculados) await eliminarComprobante(v.id)
      await revertirComprobante(comp)
      setSelectedComp(null)
    } catch (err) {
      avisar('Error al eliminar.')
    }
  }

  const handleEditSaved = async () => {
    // Recargar el directorio para que los cambios (hora, fecha, monto...)
    // se reflejen al instante en la lista de movimientos de esta cuenta
    try { if (dir?.recargar) await dir.recargar() } catch (e) { console.warn(e) }
    setEditingComp(null)
  }

  // v2.252.0: una tarjeta con saldo POSITIVO no debe plata: te la deben a vos
  // (pagaste de más). Mostrarla con Math.abs decía justo lo contrario.
  const saldoTarj = esCredito ? saldoDeTarjeta(cuenta) : null
  const aFavorTarjeta = saldoTarj?.aFavor || 0
  // v2.387.0: mismo criterio que la card de Tarjetas — lo que todavía no venció
  const faltaTarjeta = esCredito ? deudaPorCuotas(cuenta, comprobantes).total : 0
  const valorMostrado = esCredito
    ? (aFavorTarjeta > 0 ? aFavorTarjeta : faltaTarjeta)
    : Number(cuenta.saldoActual) || 0

  // v2.966.0: el renglón de la lista (con la banda del día), una sola vez: lo
  // usan la lista de abajo y el día elegido en el calendario.
  const renderFila = (comp, idx, lista, { enCalendario = false } = {}) => {
                const tk = comp._ticket // v2.871.0: 🧾 ticket con varias partes
                const esIngreso = comp._signo > 0
                const cuotaCalc = calcularCuota(comp.monto, comp.cuotas)
                // v2.660.0: la otra punta, si este movimiento va de una cuenta del
                // hogar a otra. `null` en todo lo demás: un gasto no tiene otra punta.
                const otra = laOtraCuenta(comp, cuenta.id, cuentasCtx)
                const otraParte = esIngreso
                  ? (comp.emisor || comp.receptor || 'Sin detalle')
                  : (comp.receptor || comp.emisor || 'Sin detalle')
                // v2.134.0: banda gris al empezar cada día
                const nuevoDia = idx === 0 || comp.fecha !== lista[idx - 1].fecha
                const resDia = (bandasBusqueda || resumenPorDia)[comp.fecha || ''] || { entra: 0, sale: 0 }
                // v2.980.0: ✅ la línea del control, arriba del renglón más nuevo de lo revisado
                const conLinea = !enCalendario && tieneId(comp, idLineaControl)
                const lineaDebajo = !enCalendario && !lineaEnLista && tieneId(comp, primeroTrasLaMarca?.id)

                return (
                  <div key={`${enCalendario ? 'cal:' : ''}${comp.id}`} {...{ [enCalendario ? 'data-mov-dia' : 'data-mov']: tk ? tk.primera.id : comp.id }}
                       className={(resaltado === comp.id || tk?.partes.some(p => p.id === resaltado))
                         ? 'rounded-xl ring-2 ring-brand-400 ring-offset-1 transition-shadow' : ''}>
                  {conLinea && (
                    <LineaControl control={cuenta.controlRevision} estado={estadoControl} fmtSaldo={fmtSaldo}
                                  onAbrir={() => setVerControl(true)} />
                  )}
                  {nuevoDia && (
                    <div className={`${enCalendario ? '' : 'sticky top-0 z-10 '}flex items-center justify-between gap-2 rounded-lg bg-gray-200 px-2.5 py-1.5 mb-1.5 ${idx > 0 ? 'mt-3' : ''}`}>
                      <span className="text-aux font-semibold text-gray-600 uppercase tracking-wide">
                        {labelDia(comp.fecha, verTodos || !!filasBusqueda)}
                      </span>
                      <span className="text-aux font-semibold flex items-center gap-2">
                        {resDia.entra > 0 && <span className="text-emerald-700">+{fmt(resDia.entra, cuenta.moneda)}</span>}
                        {resDia.sale  > 0 && <span className="text-rose-700">−{fmt(resDia.sale, cuenta.moneda)}</span>}
                        {Object.entries(resDia.extra || {}).map(([m, r]) => (
                          <span key={m} className="flex items-center gap-2" data-dia-moneda={m}>
                            {r.entra > 0 && <span className="text-emerald-700">+{fmt(r.entra, m)}</span>}
                            {r.sale  > 0 && <span className="text-rose-700">−{fmt(r.sale, m)}</span>}
                          </span>
                        ))}
                        {/* v2.290.0: cargar un movimiento EN ESE DÍA. El atajo
                            para lo que te olvidaste del martes: abre el mismo
                            "Nuevo mov." pero con la fecha ya puesta. */}
                        <button onClick={(e) => { e.stopPropagation(); setRegistrandoMov(comp.fecha) }}
                                title={`Cargar un movimiento del ${labelDia(comp.fecha)}`}
                                className="px-1.5 py-1.5 rounded-md bg-white/70 hover:bg-white text-gray-500 hover:text-brand-600 border border-gray-300/70 transition-colors leading-none font-bold">
                          ＋
                        </button>
                        {/* v2.920.0: una transferencia entre tus cuentas EN ESE DÍA,
                            para lo interno que faltaba cargar sin volver arriba */}
                        {cuenta.tipo !== 'tarjeta_credito' && (
                          <button onClick={(e) => { e.stopPropagation(); setTransfiriendo(comp.fecha) }}
                                  title={`Transferencia interna del ${labelDia(comp.fecha)}`} data-transferir-dia={comp.fecha}
                                  className="px-1.5 py-1.5 rounded-md bg-white/70 hover:bg-white text-gray-500 hover:text-blue-600 border border-gray-300/70 transition-colors leading-none">
                            🔄
                          </button>
                        )}
                        {/* v2.291.0: el rendimiento de ESE día. Solo en las
                            cuentas que generan: en el resto no querría decir
                            nada y ensuciaría la banda. */}
                        {cuenta.generaRendimientos && (
                          <button onClick={(e) => { e.stopPropagation(); setRegistrandoRend(comp.fecha) }}
                                  title={`Cargar el rendimiento del ${labelDia(comp.fecha)}`}
                                  className="px-1.5 py-1.5 rounded-md bg-white/70 hover:bg-white text-gray-500 hover:text-emerald-600 border border-gray-300/70 transition-colors leading-none">
                            💰
                          </button>
                        )}
                        {/* v2.225.0: el cierre del día, pero de ESTA cuenta */}
                        <button onClick={(e) => { e.stopPropagation(); setResumenDia(comp.fecha) }}
                                title="Ver el resumen de este día en esta cuenta"
                                className="px-1.5 py-1.5 rounded-md bg-white/70 hover:bg-white text-gray-500 hover:text-brand-600 border border-gray-300/70 transition-colors leading-none">
                          📋
                        </button>
                      </span>
                    </div>
                  )}
                  {/* v2.411.0: el renglón compartido. Esta era la mejor de las
                      cuatro versiones —el cuadrado de color dice entra o sale
                      antes de que leas el número— así que es la que quedó de
                      base para todas. Acá la ranura va VACÍA: la cuenta es
                      obvia, estás adentro de ella. */}
                  {/* ─── ⚠️ v2.660.0: A QUÉ CUENTA FUE ───
                      "Estaría bueno que se sepa a qué cuenta se mandó plata, y
                      también cuando recibamos plata internamente que esté bien
                      detallado."
                      El título salía de `otraParteDe`, que en una interna
                      devuelve el TITULAR: parado en ASTROPAY se leían tres
                      renglones seguidos diciendo "Ana Pérez". Las tres
                      cuentas son tuyas, sí — pero la pregunta de esta pantalla
                      no es de QUIÉN es, es A DÓNDE FUE, y no se contestaba sin
                      abrir el movimiento. */}
                  <div className="flex items-stretch gap-1.5">
                  {!esCredito && (() => {
                    const marca = !!porLaMarca?.(comp)
                    const hecho = marca || estaTildado(comp)
                    return (
                      <button type="button" role="checkbox" aria-checked={hecho} aria-disabled={marca || undefined}
                              onClick={(e) => { e.stopPropagation(); if (!marca) alternarTilde(comp) }}
                              data-tilde-renglon={claveDeRenglon(comp)} data-tildado={hecho || undefined} data-por-la-marca={marca || undefined}
                              title={marca ? 'Revisado: está antes de la marca "Revisado hasta acá"' : hecho ? 'Revisado contra el banco · tocá para destildar' : 'Marcar como revisado contra el banco'}
                              aria-label={hecho ? 'Destildar como revisado' : 'Marcar como revisado'}
                              className={`flex-shrink-0 w-8 rounded-lg flex items-center justify-center text-aux font-bold border transition-colors ${
                                hecho ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white border-gray-300 text-transparent hover:border-emerald-400'}`}>
                        ✓
                      </button>
                    )
                  })()}
                  <div className="flex-1 min-w-0">
                  <FilaMovimiento
                    comp={comp} fmt={(m) => fmt(m, monedaDeFila(comp))} cuentas={cuentasCtx}
                    monto={Math.abs(comp._impacto) || Number(comp.monto) || 0}
                    titulo={otra
                      ? <span className="flex items-center gap-1.5 min-w-0">
                          {/* El color de la OTRA cuenta, que es de lo que se
                              trata el renglón. Un punto y no un fondo: la fila
                              ya tiene su tinte de interna y dos colores
                              peleando no dicen ninguna de las dos cosas. */}
                          {colorDeCuenta(otra.cuenta) && (
                            <span className="w-2 h-2 rounded-full flex-shrink-0"
                                  style={{ background: colorDeCuenta(otra.cuenta) }} />
                          )}
                          <span className="truncate">
                            {rotuloDeLaOtra(otra, (c) => `${iconoDeCuenta(c)} ${c.nombre}`)}
                          </span>
                        </span>
                      : null}
                    subtitulo={[horaConDiaReal(comp), labelTipoComprobante(comp, cuentasCtx, { cuentaId: cuenta.id }),
                                cuotaCalc ? `${cuotaCalc.cuotas}× cuotas` : null]
                                .filter(Boolean).join(' · ')}
                    // ⚠️ El tinte va en TODA la fila, no en un sello: una
                    // interna no es un gasto, y verlo antes de leer el renglón
                    // es la mitad de por qué se abría cada una.
                    // ⚠️ v2.662.0: "que todo el renglón de la interna tenga color".
                    // El tinte de la v2.660.0 iba por `className` y perdía contra el
                    // `bg-gray-50` de la fila: no se veía. Ahora REEMPLAZA el fondo, y
                    // la franja de la izquierda lleva el color de LA OTRA cuenta —
                    // así se sabe que es interna Y a cuál fue, sin leer nada.
                    // ⚠️ v2.663.0: "que esté determinado por el color del banco al
                    // que va — podría usar el punto que ya está ahí". La fila entera
                    // toma el color de LA OTRA cuenta, el mismo del punto. El azul
                    // queda solo para la interna sin color (o sin otra punta: un
                    // ajuste, un rendimiento), que igual tiene que verse distinta.
                    tinte={comp.interna ? colorDeCuenta(otra?.cuenta) : null}
                    fondo={comp.interna ? 'bg-blue-50 hover:bg-blue-100 ring-1 ring-blue-200' : null}
                    badges={[
                      comp.interna && { texto: '🔄', clase: 'bg-blue-50 text-blue-700' },
                      // v2.871.0: 🧾 el ticket, o la parte suelta que dejó ver un filtro
                      tk && { texto: `🧾 ${tk.partes.length} partes`, clase: 'bg-blue-50 text-blue-700' },
                      !tk && comp.division_id && { texto: `🧾 parte ${comp.division_parte || '?'} de ${comp.division_partes || '?'}`,
                                                   clase: 'bg-blue-50 text-blue-700' },
                      !comp._cuentaParaSaldo && {
                        texto: 'en pto. de partida', clase: 'bg-gray-100 text-gray-500',
                        title: 'Este movimiento es anterior al punto de partida de la cuenta: su plata ya está incluida en ese saldo, no se suma de nuevo' },
                    ].filter(Boolean)}
                    pie={tk
                      ? <span className="block mt-1"><TicketPartes ticket={tk} fmt={(m) => fmt(m, cuenta.moneda)}
                          labelCategoria={(v) => categorias.find(c => c.value === v)?.label || v} /></span>
                      : comp.concepto
                      ? <span className="block text-aux text-gray-500 italic truncate mt-0.5">💬 {comp.concepto}</span>
                      : null}
                    saldo={(() => {
                      const sd = saldoTrasFila(comp)
                      // v3.6.0: ✅ marcar "revisado hasta acá" sin abrir la ficha. Solo en lo
                      // que todavía no cubre la marca; abre la MISMA confirmación de la ficha.
                      const sePuedeMarcar = !!sd && !!estadoControl && !enCalendario && !porLaMarca?.(comp)
                      const marcar = (ev) => { ev.stopPropagation(); ev.preventDefault(); setMarcando(tk ? tk.primera : comp) }
                      return sd ? (
                        <span className="flex flex-col items-end gap-1">
                        <span data-saldo-tras-mov data-saldo-negativo={sd.saldo < 0 || undefined}
                              // v2.951.0: una cuenta (que no es tarjeta) no puede quedar en negativo:
                              // si el saldo corrido baja de cero, falta cargar algo ANTES de acá.
                              className={sd.saldo < 0 ? 'inline-block px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-700 font-semibold ring-1 ring-rose-300' : undefined}
                              title={sd.saldo < 0 ? 'El saldo quedó en negativo después de este movimiento: probablemente falta cargar un ingreso (o sobra un gasto) antes de acá.'
                                : sd.dudoso ? 'Hay movimientos de ese día sin hora: el orden entre ellos puede no ser el real, así que este saldo intermedio es aproximado. El del final del día no cambia.'
                                : 'Cómo quedó el saldo de la cuenta después de este movimiento'}>
                          {sd.saldo < 0 ? '⚠️ ' : ''}{sd.dudoso ? '≈ ' : ''}saldo {fmtSaldo(sd.saldo, sd.moneda)}
                        </span>
                        {sePuedeMarcar && (
                          // span y no <button>: el renglón entero ya es un botón
                          <span role="button" tabIndex={0} data-marcar-hasta-aca={tk ? tk.primera.id : comp.id}
                                title="Marcar como revisado hasta acá: todo lo anterior de esta cuenta queda controlado y este saldo, validado"
                                onClick={marcar}
                                onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') marcar(ev) }}
                                className="px-2 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-nota font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap">
                            ✅ hasta acá
                          </span>
                        )}
                        </span>
                      ) : null
                    })()}
                    onAbrir={(f) => setSelectedComp(f?._ticket ? f._ticket.primera : f)} />
                  </div>
                  </div>
                  {lineaDebajo && (
                    <LineaControl control={cuenta.controlRevision} estado={estadoControl} fmtSaldo={fmtSaldo}
                                  onAbrir={() => setVerControl(true)} />
                  )}
                  </div>
                )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.55)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={cajaRef} className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up overflow-y-auto"
           style={{ maxHeight: '92dvh', height: 'auto', overscrollBehavior: 'contain' }}>

        {/* Header sticky */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100">
          {/* Card de la cuenta */}
          <div className="p-4 sm:p-5 text-white" style={{ background: cuenta.color || '#7c3aed' }}>
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-2xl">{cuenta.icono || '💳'}</span>
                <div className="min-w-0">
                  <p className="text-cuerpo font-semibold truncate">{cuenta.nombre}</p>
                  <p className="text-aux opacity-80">
                    {esCredito && cuenta.ultimosDigitos
                      ? `•••• ${cuenta.ultimosDigitos}`
                      : cuenta.banco}
                    {esCuentaAjena && propietarioInfo && ` · ${propietarioInfo.nombre.split(' ')[0]}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {/* v2.977.0: el ojito abre qué esconder: el saldo, los montos o todo */}
                <span className="relative">
                <button onClick={() => setVerMenuOcultar(v => !v)} data-abrir-menu-ocultar aria-expanded={verMenuOcultar}
                        className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                        title="Ocultar el saldo o los montos">
                  {(oculto || ocultoSaldo) ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
                {verMenuOcultar && (
                  <div className="absolute right-0 top-full mt-1 z-30 w-64 rounded-xl bg-white text-gray-800 shadow-xl ring-1 ring-gray-200 p-1.5" data-menu-ocultar>
                    {[
                      { id: 'saldo', icono: '💰', texto: 'Saldo de la cuenta', nota: 'el saldo actual y el que queda tras cada movimiento',
                        activo: ocultoSaldo, bloqueado: ocultoTodo, accion: () => togglePart(`cuenta:${cuenta.id}`) },
                      { id: 'montos', icono: '🧾', texto: 'Montos de los movimientos', nota: 'importes y totales del día y del mes',
                        activo: oculto, bloqueado: ocultoTodo, accion: () => togglePart(`montos:${cuenta.id}`) },
                      { id: 'todo', icono: '🌐', texto: 'Todo, en toda la app', nota: 'el ojito de siempre',
                        activo: ocultoGlobal, bloqueado: false, accion: toggleOculto },
                    ].map(o => (
                      <button key={o.id} type="button" data-ocultar={o.id} aria-pressed={o.activo}
                              disabled={o.bloqueado} onClick={o.accion}
                              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                                o.activo ? 'bg-brand-50' : 'hover:bg-gray-50'} disabled:opacity-60`}>
                        <span aria-hidden className="text-cuerpo">{o.icono}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-aux font-semibold">{o.texto}</span>
                          <span className="block text-nota text-gray-500">{o.bloqueado ? 'tapado para toda la app o la persona' : o.nota}</span>
                        </span>
                        <span className={`text-nota font-bold ${o.activo ? 'text-brand-700' : 'text-gray-500'}`}>{o.activo ? 'Oculto' : 'Visible'}</span>
                      </button>
                    ))}
                  </div>
                )}
                </span>
                {/* v2.684.0: abierto desde la 🔍 de Movimientos no hay de dónde
                    editar la cuenta; sin el handler, el botón no se dibuja en
                    vez de romper al tocarlo. */}
                {onEditarCuenta && (
                <button onClick={() => onEditarCuenta(cuenta)}
                        className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
                        title="Editar cuenta">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                )}
                <button onClick={onClose}
                        className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="mt-3">
              <p className="text-aux uppercase tracking-wide opacity-80">
                {esCredito ? (aFavorTarjeta > 0 ? 'Saldo a favor' : 'Deuda actual') : 'Saldo actual'}
              </p>
              <p className="text-3xl font-bold">
                {esCredito && (aFavorTarjeta > 0 ? '+' : valorMostrado > 0 ? '-' : '')}
                {fmtSaldo(valorMostrado, cuenta.moneda)}
              </p>
              {/* v2.734.0: con la vista en US$, los pesos convertidos van aparte y con
                  "≈": el saldo de arriba sigue en su moneda porque es el que se concilia. */}
              {!esCredito && (() => {
                const v = aLaVista(valorMostrado, cuenta.moneda, monedaVista, cotizacion?.valor)
                return v.convertido && (
                  <p className="text-aux opacity-90 mt-0.5" data-saldo-convertido>
                    ≈ {fmtSaldo(v.monto, 'USD')} al blue
                  </p>
                )
              })()}
              {/* v2.730.0: el otro saldo de una cuenta con pesos y dólares.
                  v2.734.0: un US$ 0,00 no dice nada — se esconde. */}
              {Object.entries(cuenta.saldosExtra || {}).filter(([, v]) => Math.abs(Number(v) || 0) >= 0.005).map(([m, v]) => (
                <p key={m} className="text-titulo font-bold opacity-95 mt-0.5" data-saldo-extra>
                  {ICONO_MONEDA[m] ? `${ICONO_MONEDA[m]} ` : ''}{fmtSaldo(v, m)}
                </p>
              ))}
              {/* v2.252.0: pagaste de más — esa plata vuelve en el próximo resumen */}
              {aFavorTarjeta > 0 && (
                <p className="text-aux opacity-90 mt-1">
                  💚 Pagaste de más. Se descuenta solo del próximo resumen.
                </p>
              )}
              {esCredito && aFavorTarjeta === 0 && cuenta.limite > 0 && (
                <p className="text-aux opacity-80 mt-1">
                  Disponible: {fmtSaldo(Math.max(0, cuenta.limite - valorMostrado), cuenta.moneda)} de {fmtSaldo(cuenta.limite, cuenta.moneda)}
                </p>
              )}

              {/* ─── v2.292.0: "de dónde sale el saldo", acá arriba y plegado ───
                  El desglose ocupaba media pantalla para decir, casi siempre,
                  "cuadra". Lo que importa a la vista es ESO —si cuadra o no—;
                  el detalle se abre cuando algo no cierra. */}
              {conciliacion && (
                <button onClick={() => setVerConciliacion(v => !v)}
                        title="Ver de dónde sale el saldo"
                        className={`mt-2 w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg transition-colors ${
                          conciliacion.cuadra
                            ? 'bg-white/15 hover:bg-white/25'
                            : 'bg-amber-400/90 text-amber-950 hover:bg-amber-300'
                        }`}>
                  <span className="text-aux font-semibold">
                    {conciliacion.cuadra
                      ? '🧮 ✅ El saldo cuadra'
                      : `🧮 ⚠️ Hay ${fmtSaldo(Math.abs(conciliacion.dif), cuenta.moneda)} sin explicar`}
                  </span>
                  <span className={`text-aux flex items-center gap-1 ${conciliacion.cuadra ? 'opacity-75' : ''}`}>
                    de dónde sale
                    <span className={`inline-block transition-transform ${verConciliacion ? '' : '-rotate-90'}`}>▾</span>
                  </span>
                </button>
              )}
              {/* v2.980.0: ✅ hasta dónde está revisada la cuenta (chico: el saldo manda) */}
              {estadoControl && (
                <ResumenControl estado={estadoControl} control={cuenta.controlRevision} fmtSaldo={fmtSaldo}
                                onAbrir={() => setVerControl(true)}
                                onContinuar={primerPendiente ? () => irAlMovimiento(primerPendiente) : null}
                                onValidar={ultimoQueCuenta ? () => setMarcando(ultimoQueCuenta) : null} />
              )}
              {errorTilde && (
                <p className="mt-1.5 rounded-lg bg-rose-100 text-rose-800 px-2.5 py-2 text-aux font-semibold" data-error-tilde role="alert">
                  ⚠️ No pude guardar el ✓. Probá de nuevo{errorTilde?.code === 'permission-denied' ? ' (faltan permisos)' : ''}.
                </p>
              )}
            </div>
          </div>
          {/* v2.954.0: la barra de meses va DENTRO de lo fijo, pegada abajo de la
              parte de color: bajando hasta los movimientos se perdía de vista y
              no se sabía qué mes se estaba mirando. El calendario sigue abajo. */}
          <div className="px-3 py-1.5 bg-white" data-periodo-cuenta>
            <BarraMeses
              offset={mesOffset}
              onOffset={(o) => { setMesOffset(o); setVerTodos(false) }}
              onCentro={() => setVerTodos(v => !v)}
              label={verTodos ? '📅 Todos los meses' : mesLabelKey(mesKey)}
              subLabel={verTodos ? 'tocá para volver al mes' : mesOffset === 0 ? 'mes actual · tocá: ver todo'
                : mesOffset < 0 ? 'mes pasado · tocá: ver todo' : 'mes que viene · tocá: ver todo'}
              extraIzquierda={verTodos ? null : (
                <button type="button" data-abrir-calendario-cuenta aria-pressed={verCalendario}
                        aria-label={`${verCalendario ? 'Ocultar' : 'Ver'} el calendario del mes`}
                        title={`${verCalendario ? 'Ocultar' : 'Ver'} el calendario del mes${calendario.stats.diasConGasto > 0
                          ? ` · ${calendario.stats.diasConGasto} ${calendario.stats.diasConGasto === 1 ? 'día con salidas' : 'días con salidas'}` : ''}`}
                        onClick={() => {
                          const abrir = !verCalendario
                          cambiarCalendario(abrir)
                          // queda justo debajo de lo fijo: si bajaste, se sube para verlo
                          if (abrir) cajaRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' })
                        }}
                        className={`w-8 h-8 flex items-center justify-center rounded-lg flex-shrink-0 border transition-colors ${
                          verCalendario ? 'bg-brand-600 border-brand-600' : 'bg-white border-gray-200 hover:bg-gray-100'}`}>
                  <span aria-hidden className="text-aux leading-none">🗓️</span>
                </button>
              )}
              extra={<>
                <button type="button" data-abrir-buscar-cuenta aria-pressed={buscando}
                        aria-label={buscando ? 'Cerrar la búsqueda' : 'Buscar un movimiento'}
                        title="Buscar un movimiento por nombre o monto, en todos los meses"
                        onClick={() => { setBuscando(b => !b); setTextoBuscar(''); setDesdeBuscar(''); setHastaBuscar(''); setVerComercios(false) }}
                        className={`w-8 h-8 flex items-center justify-center rounded-lg flex-shrink-0 border transition-colors ${
                          buscando ? 'bg-brand-600 border-brand-600' : 'bg-white border-gray-200 hover:bg-gray-100'}`}>
                  <span aria-hidden className="text-aux leading-none">🔍</span>
                </button>
              </>}
            />
            {buscando && (
              <div className="mt-1.5 flex items-center gap-2" data-buscar-cuenta>
                <input type="search" autoFocus className="input flex-1" value={textoBuscar}
                       data-input-buscar-cuenta
                       onChange={(e) => { setTextoBuscar(e.target.value); setBuscarEnTodos(true) }}
                       placeholder="Nombre o monto (ej: Zulim, 19500)" />
                {textoBuscar && (
                  <button type="button" onClick={() => setTextoBuscar('')}
                          className="toque px-2 py-2 text-aux text-gray-500 hover:text-gray-700">✕</button>
                )}
                <button type="button" data-ver-comercios-cuenta aria-pressed={verComercios}
                        title="Ver los comercios y personas con movimientos en esta cuenta"
                        onClick={() => setVerComercios(v => !v)}
                        className={`flex-shrink-0 px-3 py-2 rounded-lg border text-aux font-medium transition-colors ${
                          verComercios ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}>
                  🏪 Comercios
                </button>
              </div>
            )}
            {buscando && (
              <div className="mt-1.5 flex items-end gap-2" data-fechas-busqueda>
                <label className="flex-1 min-w-0">
                  <span className="block text-nota font-semibold text-gray-500 uppercase tracking-wide">📅 Desde</span>
                  <input type="date" className="input w-full" value={desdeBuscar} data-buscar-desde
                         max={hastaBuscar || undefined} onChange={(e) => setDesdeBuscar(e.target.value)} />
                </label>
                <label className="flex-1 min-w-0">
                  <span className="block text-nota font-semibold text-gray-500 uppercase tracking-wide">Hasta</span>
                  <input type="date" className="input w-full" value={hastaBuscar} data-buscar-hasta
                         min={desdeBuscar || undefined} onChange={(e) => setHastaBuscar(e.target.value)} />
                </label>
                {(desdeBuscar || hastaBuscar) && (
                  <button type="button" data-quitar-fechas title="Sacar las fechas"
                          onClick={() => { setDesdeBuscar(''); setHastaBuscar('') }}
                          className="toque flex-shrink-0 px-2 py-2 text-aux text-gray-500 hover:text-gray-700">✕</button>
                )}
              </div>
            )}
            {buscando && verComercios && (
              <div className="mt-1.5 max-h-[40vh] overflow-y-auto rounded-lg border border-gray-200 bg-white divide-y divide-gray-100"
                   data-lista-comercios-cuenta={comerciosVisibles.length}>
                <p className="sticky top-0 bg-gray-50 px-3 py-1.5 text-nota font-semibold text-gray-600 uppercase tracking-wide" data-periodo-comercios>
                  {verTodos ? 'Todos los meses' : `En ${mesLabelKey(mesKey)}`}
                </p>
                {comerciosVisibles.length === 0 ? (
                  <p className="px-3 py-3 text-aux text-gray-500">
                    {comerciosDeLaCuenta.length === 0
                      ? `No hubo movimientos con comercios ${verTodos ? 'en esta cuenta' : `en ${mesLabelKey(mesKey)}`}`
                      : 'No hay comercios con ese nombre'}
                  </p>
                ) : comerciosVisibles.map(g => (
                  <button key={g.clave} type="button" data-comercio-cuenta={g.clave}
                          onClick={() => { setTextoBuscar(g.nombre); setBuscarEnTodos(verTodos); setVerComercios(false) }}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-brand-50">
                    <span className="min-w-0">
                      <span className="block text-cuerpo text-gray-800 truncate">{g.nombre}</span>
                      <span className="block text-nota text-gray-500">
                        {g.cantidad} {g.cantidad === 1 ? 'movimiento' : 'movimientos'}{g.ultima ? ` · último ${g.ultima.slice(8, 10)}/${g.ultima.slice(5, 7)}/${g.ultima.slice(2, 4)}` : ''}
                      </span>
                    </span>
                    <span className="flex-shrink-0 text-aux font-semibold text-gray-700">{fmt(g.total, cuenta.moneda)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ─── v2.289.0: EL MES EN CALENDARIO ───
            v2.955.0: se abre con el 🗓️ de la barra de meses (antes era un
            renglón entero) y va justo debajo de lo fijo: la barra elige el mes,
            el calendario lo abre día por día. */}
        {!verTodos && verCalendario && (
        <div className="px-4 pb-1 border-b border-gray-100" data-calendario-cuenta>
          {!verTodos && verCalendario && (
            <div className="mt-2">
              <div className="grid grid-cols-7 gap-0.5 mb-1">
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => (
                  <div key={i} className="text-center text-nota font-semibold text-gray-500">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {calendario.grilla.map((d, i) => {
                  if (!d) return <div key={`v${i}`} />
                  const hayAlgo = d.cantidad > 0
                  const esHoy = d.fecha === hoyISO()
                  const elegido = diaElegido === d.fecha
                  return (
                    <button key={d.fecha}
                            onClick={() => { setDiaElegido(d.fecha); if (filasCuenta.some(f => f.fecha === d.fecha)) setDiaFlotante(d.fecha) }}
                            title={`Ver los movimientos del ${d.dia}`} data-dia-calendario={d.fecha}
                            className={`aspect-square rounded-md p-0.5 flex flex-col border transition-all
                              ${claseCalor(d.gasto, d.ingreso, calendario.maxGasto)}
                              ${elegido ? 'border-brand-500 ring-2 ring-brand-400'
                                : esHoy ? 'border-brand-400 ring-1 ring-brand-300' : 'border-gray-100'}
                              ${hayAlgo ? 'hover:ring-2 hover:ring-brand-300' : 'opacity-40'} cursor-pointer`}>
                      <span className={`text-nota leading-none text-left ${
                        esHoy ? 'font-bold text-brand-600' : d.finDeSemana ? 'text-gray-500' : 'text-gray-500'
                      }`}>{d.dia}</span>
                      <span className="flex-1 flex flex-col justify-center leading-none">
                        {d.gasto > 0 && (
                          <span className="text-nota font-bold text-rose-700">−{montoCorto(d.gasto)}</span>
                        )}
                        {d.ingreso > 0 && (
                          <span className="text-nota font-semibold text-emerald-600">+{montoCorto(d.ingreso)}</span>
                        )}
                      </span>
                      {hayAlgo && (
                        <span className="text-nota leading-none truncate text-left">
                          {d.categorias.slice(0, 2).map(c => c.icono).join('')}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
              <p className="text-nota text-gray-500 mt-1.5 leading-relaxed text-center">
                🔥 Más rojo = más salió de {cuenta.nombre} · 🟢 verde = entró más de lo que salió.
                Tocá un día para ver sus movimientos y cómo venías a esa altura. Las pasadas a otra cuenta tuya no
                cuentan como gasto.
              </p>
              {calendario.stats.pico && (
                <p className="text-nota text-gray-500 leading-relaxed text-center">
                  Día más caro: {calendario.stats.pico.dia} · {fmt(calendario.stats.pico.gasto, cuenta.moneda)}
                  {calendario.stats.promedioDiario > 0 && <> · promedio {fmt(calendario.stats.promedioDiario, cuenta.moneda)}/día</>}
                </p>
              )}

              {/* ─── v2.590.0: EL DÍA ELEGIDO, Y CÓMO VENÍAS A ESA ALTURA ─── */}
              {diaElegido && ritmo && (() => {
                const d = calendario.grilla.find(x => x && x.fecha === diaElegido)
                return (
                  <div className="mt-2 space-y-2">
                    <div className="rounded-xl bg-gray-50 p-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-aux font-semibold text-gray-800">
                          Al día {diaDelMes}
                          {diaElegido === hoyISO() && <span className="text-gray-500 font-normal"> (hoy)</span>}
                        </p>
                        <p className="text-aux text-gray-600">
                          <span className="text-emerald-600 font-semibold">
                            +{fmt(ritmo.ingreso.actual.acumulado, cuenta.moneda)}
                          </span>
                          {' / '}
                          <span className="text-rose-600 font-semibold">
                            −{fmt(ritmo.egreso.actual.acumulado, cuenta.moneda)}
                          </span>
                        </p>
                      </div>
                      {/* ⚠️ Lo de ARRIBA es el acumulado del mes hasta ese día;
                          esto es lo de ESE día. Son dos números distintos y sin
                          decirlo parecen el mismo mal calculado. */}
                      <p className="text-nota text-gray-500 leading-relaxed mt-0.5">
                        {d && d.cantidad > 0
                          ? `Ese día: entró ${fmt(d.ingreso, cuenta.moneda)} y salió ${fmt(d.gasto, cuenta.moneda)} en ${d.cantidad} ${d.cantidad === 1 ? 'movimiento' : 'movimientos'}.`
                          : 'Ese día no se movió nada en esta cuenta.'}
                      </p>
                      {d && d.cantidad > 0 && (
                        <button onClick={() => setResumenDia(diaElegido)}
                                className="text-aux font-semibold text-brand-600 hover:text-brand-700 py-2">
                          Ver el cierre del día →
                        </button>
                      )}
                    </div>

                    <button onClick={() => setCompararDias(v => !v)}
                            className="w-full py-2 text-aux font-semibold text-brand-600 hover:text-brand-700">
                      {compararDias ? 'Ocultar la comparación' : '📊 Comparar con meses anteriores'}
                    </button>

                    {compararDias && (
                      <ComparacionDeDias dia={diaDelMes}
                                         fmt={(v) => fmt(v, cuenta.moneda)}
                                         flujos={[
                                           { id: 'entro', etiqueta: '🟢 Lo que entró',
                                             comp: ritmo.ingreso, tono: 'emerald', flujo: 'ingreso' },
                                           { id: 'salio', etiqueta: '🔴 Lo que salió',
                                             comp: ritmo.egreso, tono: 'rose', flujo: 'egreso' },
                                         ]} />
                    )}
                  </div>
                )
              })()}
            </div>
          )}
        </div>
        )}

        {/* ─── v2.203.0: de dónde sale el saldo ───
            El neto es del mes; el saldo arrastra lo de antes. Acá se ve la
            cuenta completa, y si no cierra te avisa. */}
        {/* v2.292.0: se abre desde la barrita del saldo, arriba. Si no cuadra,
            se despliega solo: eso hay que verlo sí o sí. */}
        {conciliacion && (verConciliacion || !conciliacion.cuadra) && (
          <div className={`px-4 py-3 border-b animate-slide-up ${
            conciliacion.cuadra ? 'border-gray-100 bg-gray-50/60' : 'border-amber-200 bg-amber-50'
          }`}>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
                🧮 De dónde sale el saldo
              </p>
              <button onClick={() => setVerConciliacion(false)}
                      className="text-aux text-gray-500 hover:text-gray-600">✕</button>
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-aux">
                <span className="text-gray-500">
                  Venías con <span className="text-gray-500">(1 de {mesLabelKey(mesKey).split(' ')[0]})</span>
                </span>
                <span className="font-semibold text-gray-700">{fmtSaldo(conciliacion.inicio, cuenta.moneda)}</span>
              </div>
              <div className="flex items-center justify-between text-aux">
                <span className="text-gray-500">
                  {conciliacion.netoMes >= 0 ? '+ Entró neto este mes' : '− Salió neto este mes'}
                </span>
                <span className={`font-semibold ${conciliacion.netoMes >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {conciliacion.netoMes >= 0 ? '+' : ''}{fmtSaldo(conciliacion.netoMes, cuenta.moneda)}
                </span>
              </div>
              {Math.abs(conciliacion.posteriores) > 0.01 && (
                <div className="flex items-center justify-between text-aux">
                  <span className="text-gray-500">+ Movimientos de meses posteriores</span>
                  <span className="font-semibold text-gray-700">
                    {conciliacion.posteriores >= 0 ? '+' : ''}{fmtSaldo(conciliacion.posteriores, cuenta.moneda)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-aux pt-1 mt-1 border-t border-gray-200">
                <span className="font-semibold text-gray-700">
                  {Math.abs(conciliacion.posteriores) > 0.01
                    ? `= Saldo al cierre de ${mesLabelKey(mesKey).split(' ')[0]}`
                    : '= Saldo actual'}
                </span>
                <span className="font-bold text-gray-900">{fmtSaldo(conciliacion.cierre, cuenta.moneda)}</span>
              </div>
            </div>

            {conciliacion.cuadra ? (
              <p className="text-aux text-emerald-700 mt-1.5">
                ✅ Coincide con el saldo de la cuenta ({fmtSaldo(conciliacion.saldoApp, cuenta.moneda)})
              </p>
            ) : (
              <p className="text-aux text-amber-800 mt-1.5 leading-relaxed">
                ⚠️ El saldo de la cuenta dice <strong>{fmtSaldo(conciliacion.saldoApp, cuenta.moneda)}</strong>:
                hay {fmtSaldo(Math.abs(conciliacion.dif), cuenta.moneda)} de diferencia.
                Suele ser un movimiento sin fecha o un ajuste de saldo. Revisá con
                "Recalcular desde el inicio".
              </p>
            )}
            {conciliacion.difNeto && (
              <p className="text-aux text-gray-500 mt-1">
                💡 El neto de arriba ({fmt(stats.neto, cuenta.moneda)}) suma los montos tal como se
                cargaron; acá se usa lo que realmente entró o salió de esta cuenta.
              </p>
            )}

            {/* ─── v2.409.0: el punto de partida vive acá ───
                Estaba abajo de todo, arriba de la lista, como un bloque fijo más
                entre el header y el primer movimiento. Pero es configuración:
                se toca cuando el saldo NO cuadra — y este panel es literalmente
                "de dónde sale el saldo", al punto de que el aviso de acá arriba
                ya te manda a "Recalcular desde el inicio". El botón estaba
                separado del cartel que te mandaba a usarlo. */}
            <div className="mt-2 pt-2 border-t border-gray-300/40 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-nota text-gray-500 uppercase">Punto de partida</p>
                <p className="text-aux font-semibold text-gray-600">
                  {fmtSaldo(Number(cuenta.saldoBase ?? cuenta.saldoInicial) || 0, cuenta.moneda)}
                  {cuenta.fechaCorte && Date.parse(cuenta.fechaCorte) > 0 && (
                    <span className="text-gray-500 font-normal"> · desde {new Date(cuenta.fechaCorte).toLocaleDateString('es-AR') /* fecha-ok: fechaCorte es un timestamp completo */}</span>
                  )}
                </p>
              </div>
              {cuenta.fechaCorte && Date.parse(cuenta.fechaCorte) > 0 && (
                <button
                  onClick={async () => {
                    if (!await confirmar(`¿Recalcular "${cuenta.nombre}" desde el inicio?\n\nEl saldo pasa a ser: saldo inicial (${fmt(Number(cuenta.saldoInicial) || 0, cuenta.moneda)}) + TODOS los movimientos del historial.\n\nUsalo solo si el historial de esta cuenta está completo en la app.`)) return
                    await recalcularDesdeInicio(cuenta)
                    await recargar()
                  }}
                  className="text-aux text-brand-600 hover:text-brand-700 font-medium whitespace-nowrap flex-shrink-0"
                  title="El saldo pasa a calcularse con todos los movimientos del historial"
                >
                  🔄 Recalcular
                </button>
              )}
            </div>
            {/* v2.952.0: 🧭 lo PRIMERO que mueve el saldo, en el orden en que lo
                suma la app. Si el primer renglón de la lista ya arranca con
                un saldo raro, lo que falta está acá: un año mal tipeado, una
                fecha imputada a otro mes o un movimiento sin fecha. */}
            {saldosCorridos.enOrden.length > 0 && (
              <div className="mt-2 pt-2 border-t border-gray-300/40" data-primeros-del-saldo>
                <p className="text-nota text-gray-500 uppercase">🧭 Los primeros movimientos que suma el saldo</p>
                <ul className="mt-1 space-y-1">
                  {saldosCorridos.enOrden.slice(0, 5).map(c => {
                    const sd = saldosCorridos.porId.get(c.id)
                    const imp = impactoEnCuenta(c, cuenta.id)
                    const real = fechaRealDe(c)
                    const raro = !c.fecha || (real && String(c.fecha).slice(0, 7) !== real.slice(0, 7))
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setSelectedComp(c)} data-primero-saldo={c.id}
                                className="w-full text-left rounded-lg px-2 py-2 bg-white/70 hover:bg-white border border-gray-200 flex items-baseline justify-between gap-2">
                          <span className="min-w-0 text-aux text-gray-700">
                            <span className="tabular-nums">{real ? real.split('-').reverse().join('/') : 'sin fecha'}</span>
                            {' · '}<span className="break-words">{c.receptor || c.emisor || c.concepto || 'Sin detalle'}</span>
                            {raro && <span className="block text-nota text-amber-800" data-fecha-rara>
                              ⚠️ {c.fecha ? `figura en ${mesLabelKey(String(c.fecha).slice(0, 7))}` : 'no tiene fecha: no aparece en ningún mes'}
                            </span>}
                          </span>
                          <span className="text-right shrink-0">
                            <span className={`block text-aux font-semibold tabular-nums ${imp >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {imp >= 0 ? '+' : '−'}{fmt(Math.abs(imp), sd?.moneda || cuenta.moneda)}
                            </span>
                            {sd && <span className={`block text-nota tabular-nums ${sd.saldo < 0 ? 'text-rose-700 font-semibold' : 'text-gray-500'}`}>
                              saldo {fmtSaldo(sd.saldo, sd.moneda)}
                            </span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <p className="text-nota text-gray-500 mt-1">Tocá uno para abrirlo y corregirle la fecha o la cuenta.</p>
              </div>
            )}
          </div>
        )}

        {/* ─── v2.87.0: acciones en tiles compactos (antes eran 4 filas de botones) ───
            v2.409.0: se fue 💰 Rendim. —era un interruptor de vista entre cuatro
            botones que abren formularios— y los tiles pasan a salir de una lista
            en vez de estar escritos a mano uno atrás del otro.
            El motivo no es prolijidad: son CONDICIONALES. En una caja de ahorro
            común quedan cuatro y entran justo, pero en una cuenta que permite
            comprar dólares son cinco y el quinto caía solo en una segunda fila
            con un hueco al lado. Con la lista se sabe cuántos hay antes de
            dibujarlos, y el que quede solo se estira al ancho que le sobra. */}
        {(() => {
          // v2.953.0: arriba, lo que se OPERA seguido (cargar, pasar, recargar,
          // comprar/vender moneda); lo que se CONSULTA va en ⚙️ Más herramientas.
          // Cada botón hace lo mismo que antes: solo cambió dónde está.
          const principales = [
            { id: 'mov', icono: '📝', label: 'Nuevo mov.', clase: 'bg-brand-50 hover:bg-brand-100 border-brand-100 text-brand-700',
              onClick: () => setRegistrandoMov(true) },
            !esCredito && { id: 'interna', icono: '🔄', label: 'Interna', clase: 'bg-blue-50 hover:bg-blue-100 border-blue-100 text-blue-700',
              onClick: () => setTransfiriendo(true) },
            !esCredito && cuentasCtx.some(c => c.tipo === 'tarjeta_credito') && {
              id: 'recarga', icono: '💳', label: 'Recargar', clase: 'bg-orange-50 hover:bg-orange-100 border-orange-100 text-orange-700',
              onClick: () => setRecargando(true) },
            cuenta.permiteCompraDolares && { id: 'usd', icono: '💵', label: 'Comprar USD', clase: 'bg-teal-50 hover:bg-teal-100 border-teal-100 text-teal-700',
              onClick: () => setComprandoUsd(true) },
            // v2.824.0: cualquier moneda extranjera (EUR también), no solo dólares.
            monedaVendible(cuenta) && !esCredito && {
              id: 'vender', icono: '💸', label: `Vender ${monedaVendible(cuenta)}`, clase: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-700',
              onClick: () => setVendiendoUsd(true) },
          ].filter(Boolean)
          const herramientas = [
            // v2.583.0: los límites de la cuenta, a un toque de los números.
            { id: 'topes', icono: '🎯', label: 'Límites', clase: 'bg-amber-50 hover:bg-amber-100 border-amber-100 text-amber-700',
              onClick: () => setEditandoTopes(true) },
            // v2.247.0: analizar con IA los movimientos de ESTA cuenta.
            !esCredito && { id: 'ia', icono: '🤖', label: 'Analizar', clase: 'bg-purple-50 hover:bg-purple-100 border-purple-100 text-purple-700',
              onClick: () => setAnalizandoIA(true) },
            // v2.915.0: 🔎 elegir un ingreso de esta cuenta y ver qué pasó después
            !esCredito && { id: 'seguir', icono: '🔎', label: 'Seguir la plata', clase: 'bg-blue-50 hover:bg-blue-100 border-blue-100 text-blue-700',
              onClick: () => setSiguiendoPlata(true) },
            // v2.960.0: ✅ tildar los movimientos del mes mirando la app del banco
            !esCredito && { id: 'chequeo', icono: '✅', label: 'Chequeo', clase: 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800',
              onClick: () => setChequeando(true) },
            // v2.982.0: 🧾 el anexo de retenciones de IIBB (F.611/A), en las cuentas que retienen
            !esCredito && (cuenta.retieneIngresosBrutos || comprobantes.some(c => c.retencion_iibb && c.cuenta_origen_id === cuenta.id)) && {
              id: 'retenciones', icono: '🧾', label: 'Retenciones IIBB', clase: 'bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-800',
              onClick: () => setViendoRetenciones(true) },
            // v2.680.0: las recargas de esta cuenta, solo si tuvo alguna.
            tuvoRecargas && { id: 'recargas', icono: '📊', label: 'Recargas', clase: 'bg-orange-50 hover:bg-orange-100 border-orange-200 text-orange-800',
              onClick: () => setViendoRecargas(true) },
          ].filter(Boolean)
          const fila = [...principales, herramientas.length > 0 && {
            id: 'mas', icono: '⚙️', label: verMasHerramientas ? 'Menos' : 'Más herramientas',
            clase: verMasHerramientas ? 'bg-gray-200 border-gray-300 text-gray-800' : 'bg-gray-50 hover:bg-gray-100 border-gray-200 text-gray-700',
            onClick: () => setVerMasHerramientas(v => !v), mas: true,
          }].filter(Boolean)
          const cols = fila.length <= 4 ? fila.length : 3
          // una función y no un componente: definido acá adentro, React lo
          // desmontaba en cada render y un toque podía caer en el botón viejo
          const boton = (a, ancho = null) => (
            <button key={a.id} onClick={a.onClick} title={a.label} data-accion-cuenta={a.id}
                    {...(a.mas ? { 'aria-expanded': verMasHerramientas, 'data-mas-herramientas': '' } : {})}
                    className={`rounded-xl px-2 py-2 text-center border transition-colors ${a.clase}`}
                    style={ancho ? { gridColumn: `span ${ancho} / span ${ancho}` } : undefined}>
              <div className="text-titulo leading-none">{a.icono}</div>
              <p className="text-nota font-semibold leading-tight mt-1">{a.label}</p>
            </button>
          )
          const sobra = fila.length % cols
          return (
            <div className="px-3 py-2.5 border-b border-gray-100" data-acciones-cuenta>
              <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                {fila.map((a, i) => boton(a, sobra === 1 && i === fila.length - 1 ? cols : null))}
              </div>
              {herramientas.length > 0 && (
                <div className={verMasHerramientas ? 'mt-1.5 grid gap-1.5' : 'hidden'} data-herramientas-cuenta
                     style={{ gridTemplateColumns: `repeat(${Math.min(herramientas.length, 4)}, minmax(0, 1fr))` }}>
                  {herramientas.map(a => boton(a))}
                </div>
              )}
            </div>
          )
        })()}

        {/* Stats del período — tocá Ingresos o Egresos para filtrar */}
        {/* v2.954.0: en el teléfono Ingresos y Egresos de a dos y el Neto abajo, a lo
            ancho: de a tres, un importe de siete cifras no entraba a 360px */}
        <div className="p-4 border-b border-gray-100">
          <TilesFlujo ingresos={stats.ingresos} egresos={stats.egresos} neto={stats.neto}
                      fmt={(v) => fmt(v, cuenta.moneda)} activo={filtroFlujo}
                      onTocar={(id) => {
                        // v2.348.0: filtra la lista Y abre el desglose; tocarlo de
                        // nuevo saca el filtro.
                        const yaEsta = filtroFlujo === id
                        setFiltroFlujo(yaEsta ? null : id)
                        setDetalleFlujo(yaEsta ? null : id)
                      }}
                      comp={compTilesCuenta} verComparacion={verComparacion}
                      onAlternarComparacion={() => alternarSeccion('comparacion')}
                      notaIngresos={stats.recargas > 0 && (
                        // v2.676.0: entró, sí — pero no es plata ganada
                        <span className="block text-nota text-amber-700 mt-0.5 underline decoration-dotted"
                              onClick={(e) => { e.stopPropagation(); setViendoRecargas(true) }}>
                          💳 incluye {fmt(stats.recargas, cuenta.moneda)} de recargas
                        </span>
                      )}>
            {/* v2.923.0: lo de la otra moneda, aparte: no se suma a los pesos */}
            {Object.entries(flujoExtra).map(([m, r]) => (
              <p key={m} className="col-span-2 sm:col-span-3 text-center text-aux text-gray-600" data-flujo-moneda={m}>
                {ICONO_MONEDA[m] || ''} En {NOMBRE_MONEDA[m] || m}:
                {r.entra > 0 && <span className="font-semibold text-emerald-700"> +{fmt(r.entra, m)}</span>}
                {r.sale  > 0 && <span className="font-semibold text-rose-700"> −{fmt(r.sale, m)}</span>}
                <span className="text-gray-500"> · aparte, no suma a los pesos</span>
              </p>
            ))}
          </TilesFlujo>
        </div>


        {/* ─── v2.409.0: EL BLOQUE DEL GASTO ───
            Eran tres renglones apilados —🛒 Gasto real, 🔄 Transferencias
            internas y "79 MOVIMIENTOS"— que cuentan lo mismo desde tres
            ángulos: de lo que salió, cuánto se gastó de verdad, cuánto solo
            cambió de bolsillo, y cuántos movimientos son. Juntos ocupan uno.
            El gasto real sigue siendo el número grande —es EL número de la
            cuenta— y las internas quedan como un chip al lado, que es el peso
            que les corresponde: son plata que no se fue. */}
        {/* v2.954.0: gasto, desglose y rendimientos son tarjetas separadas, con
            aire entre una y otra: apiladas pegadas se leían como un solo bloque */}
        {((stats.egresos > 0 || stats.internosCount > 0) || tilesMedio.length > 0 || cuenta.generaRendimientos) && (
        <div className="px-3 py-3 space-y-3 border-b border-gray-100" data-secciones-cuenta>
        <BloqueGastoReal stats={stats} fmt={(v) => fmt(v, cuenta.moneda)} filtro={filtroFlujo}
                         onGasto={() => {
                           // Mismo gesto que Ingresos y Egresos: filtra la lista Y
                           // abre el desglose (v2.406.0).
                           const yaEsta = filtroFlujo === 'gasto'
                           setFiltroFlujo(yaEsta ? null : 'gasto')
                           setDetalleFlujo(yaEsta ? null : 'gasto')
                         }}
                         onInternas={() => setFiltroFlujo(f => f === 'internas' ? null : 'internas')}
                         comp={compTilesCuenta} cantidad={movimientosMostrados.length}
                         etiquetaFiltro={filtroFlujo && (
                           { ingresos: 'ingresos', egresos: 'egresos', gasto: 'gasto real', internas: 'internas' }[filtroFlujo]
                             || tilesMedio.find(t => `medio:${t.tipo}` === filtroFlujo)?.label || filtroFlujo)}
                         onQuitarFiltro={() => { setFiltroFlujo(null); setDetalleFlujo(null) }}
                         costo={costo} onVerCosto={() => setVerCosto(true)}
                         abierto={prefs.exclusiones} onAlternar={() => alternarSeccion('exclusiones')}
                         abiertoGasto={!!prefs.gasto} onAlternarGasto={(v) => alternarSeccion('gasto', v)} />

        {/* ─── v2.671.0: POR DÓNDE SALIÓ ───
            "La barrita de QR, transferencia… dentro de cada cuenta." La misma
            de Movimientos, con los egresos de ESTA cuenta en el mes que estás
            mirando. Tocar un medio filtra la lista, como los tiles de arriba. */}
        {tilesMedio.length > 0 && (
          <SeccionCuenta id="desglose" icono="💸" titulo="Desglose por tipo de movimiento" tono="blue"
                         abierta={prefs.desglose} onAlternar={(v) => alternarSeccion('desglose', v)}
                         resumen={`${tilesMedio.map(t => t.label).join(' · ')}${String(filtroFlujo || '').startsWith('medio:') ? ' · filtrando ✓' : ''}`}>
            <BarraPorMedio tiles={tilesMedio}
                           activo={String(filtroFlujo || '').startsWith('medio:') ? filtroFlujo.slice(6) : null}
                           fmt={(m) => fmt(m, cuenta.moneda)}
                           comparar={compTilesCuenta ? (t) => <LineaVsTile v={compTilesCuenta.medio[t.tipo]} anterior={compTilesCuenta.anterior} alDia={compTilesCuenta.alDia} entero={compTilesCuenta.entero?.medio?.[t.tipo]} claro apilado /> : null}
                           onElegir={(t) => { setFiltroFlujo(t ? `medio:${t}` : null); setDetalleFlujo(null) }} />
          </SeccionCuenta>
        )}

        {/* v2.877.0: 💰 los rendimientos, en su propio componente. Una tira
            después del gasto porque es un número DEL MES que estás mirando;
            cada número sale de utils/rendimientoReal (la misma cuenta que
            Admin → Ahorro). */}
        {cuenta.generaRendimientos && (
          <RendimientosCuenta
            cuenta={cuenta} comprobantes={comprobantes} mesKey={mesKey} verTodos={verTodos}
            indices={hogar?.inflacionIPC || {}} fmt={fmt}
            abierto={prefs.rendimientos} onAlternar={(v) => alternarSeccion('rendimientos', v)}
            onRegistrar={() => setRegistrandoRend(true)}
            onAbrirMovimiento={setSelectedComp}
            onIrAlMes={(m) => { setMesOffset(mesesEntreKeys(hoyMesKey(), m) ?? 0); setVerTodos(false) }}
          />
        )}
        </div>
        )}

        {/* Lista de movimientos */}
        <div className="px-4 py-3">
          {/* v2.409.0: el conteo y el filtro puesto ya se dicen arriba, en el
              bloque del gasto. Acá era el mismo renglón por segunda vez. */}
          {filasBusqueda && (
            <p className="text-aux text-gray-600 mb-2" data-resultados-busqueda={filasBusqueda.length}>
              🔍 {filasBusqueda.length === 0 ? 'Nada' : `${filasBusqueda.length} ${filasBusqueda.length === 1 ? 'movimiento' : 'movimientos'}`}
              {qBuscar && <> con «{qBuscar}»</>}{' '}
              <span className="text-gray-500" data-rango-busqueda={textoRango || undefined}>
                · {textoRango ? textoRango.charAt(0).toLowerCase() + textoRango.slice(1) : buscarEnTodos ? 'en todos los meses' : `en ${mesLabelKey(mesKey)}`}
              </span>
              {!verTodos && !rangoBuscar.activo && (
                <button type="button" data-alcance-busqueda={buscarEnTodos ? 'todos' : 'mes'}
                        onClick={() => setBuscarEnTodos(v => !v)}
                        className="ml-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white text-nota font-medium text-brand-700 hover:bg-brand-50">
                  {buscarEnTodos ? `Solo ${mesLabelKey(mesKey)}` : 'Ver en todos los meses'}
                </button>
              )}
            </p>
          )}
          {totalBusqueda && (() => {
            const t = totalBusqueda.principal
            return (
              <div className="mb-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5" data-total-busqueda>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-nota font-semibold text-gray-500 uppercase tracking-wide">Total de lo filtrado</p>
                    <p className={`text-2xl font-bold ${t.total > 0 ? 'text-emerald-700' : t.total < 0 ? 'text-rose-700' : 'text-gray-700'}`}
                       data-total-filtrado>{conSigno(t.total, t.moneda)}</p>
                  </div>
                  <button type="button" data-exportar-busqueda aria-pressed={exportarBusqueda}
                          onClick={() => setExportarBusqueda(v => !v)}
                          className="flex-shrink-0 px-2.5 py-2 rounded-lg border border-gray-200 bg-white text-aux font-medium text-brand-700 hover:bg-brand-50">
                    📄 Exportar
                  </button>
                </div>
                {t.mixto && (
                  <p className="text-aux text-gray-600" data-total-partes>
                    entró <span className="text-emerald-700 font-semibold">{conSigno(t.entra, t.moneda)}</span>
                    {' · '}salió <span className="text-rose-700 font-semibold">{conSigno(-t.sale, t.moneda)}</span>
                  </p>
                )}
                {totalBusqueda.otras.map(o => (
                  <p key={o.moneda} className="text-aux text-gray-600" data-total-busqueda-moneda={o.moneda}>
                    En {o.moneda}: <b className={o.total < 0 ? 'text-rose-700' : 'text-emerald-700'}>{conSigno(o.total, o.moneda)}</b>
                  </p>
                ))}
                {exportarBusqueda && (
                  <div className="mt-2" data-pdf-busqueda>
                    <label className="flex items-center gap-2 py-2 text-aux text-gray-700 cursor-pointer">
                      <input type="checkbox" className="w-4 h-4 accent-brand-600" data-pdf-con-saldo
                             checked={pdfConSaldo} onChange={(e) => setPdfConSaldo(e.target.checked)} />
                      Incluir el saldo de la cuenta tras cada movimiento
                    </label>
                    <div className="flex gap-1.5 mb-1" role="radiogroup" aria-label="Tamaño de la hoja" data-pdf-formato-busqueda={pdfFormato}>
                      {[['celular', '📱 Celular'], ['a4', '🖨️ A4']].map(([f, label]) => (
                        <button key={f} type="button" role="radio" aria-checked={pdfFormato === f} data-pdf-formato={f}
                                onClick={() => setPdfFormato(f)}
                                className={`flex-1 px-3 py-2 rounded-lg border text-aux font-medium transition-colors ${
                                  pdfFormato === f ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                    <BotonPDF armar={exportarLoFiltrado} formato={pdfFormato} />
                  </div>
                )}
              </div>
            )
          })()}
          {filasBusqueda && filasBusqueda.length === 0 ? (
            <div className="py-8 text-center" data-sin-resultados-cuenta>
              <p className="text-cuerpo text-gray-500">No encontré movimientos con eso en esta cuenta</p>
            </div>
          ) : !filasBusqueda && movimientosMostrados.length === 0 ? (
            <div className="py-12 text-center">
              <div className="text-3xl mb-2">📭</div>
              <p className="text-cuerpo text-gray-500">No hay movimientos en este período</p>
            </div>
          ) : (
            /* v2.135.0: la lista tiene su propio scroll (con barra visible), así
               el header de la cuenta y los tiles quedan siempre a la vista */
            <div className="space-y-1.5 overflow-y-auto scroll-lista pr-1" style={{ maxHeight: '55vh' }}>
              {filasLista.map((comp, idx) => renderFila(comp, idx, filasLista))}
            </div>
          )}
        </div>
      </div>

      {/* v2.348.0: el desglose de lo que entró o salió, agrupado */}
      {detalleFlujo && (
        <ModalDetalleFlujo
          modo={detalleFlujo}
          movimientos={movimientosFiltrados.filter(c =>
            detalleFlujo === 'ingresos' ? c._signo > 0
              : detalleFlujo === 'gasto' ? (c._signo < 0 && esGastoRealDeCuenta(c))
              : c._signo < 0)}
          moneda={cuenta.moneda}
          fmt={fmt}
          iconoDe={iconoCategoria}
          /* v2.407.0: `nombre`, no `label`: el label de una categoría ya viene
             armado como "🥩 Carnicería", y como acá el ícono se dibuja aparte,
             salía dos veces en cada renglón. */
          labelDe={(v) => categorias.find(c => c.value === v)?.nombre || v}
          /* v2.408.0: el panel está por encima del modal de movimiento
             (z-75 contra z-50), así que se cierra al abrirlo. Cerrarlo además
             es lo correcto: si vas a tocar un movimiento, el desglose que lo
             contaba va a cambiar. */
          onVerMovimiento={(c) => { setDetalleFlujo(null); setSelectedComp(c) }}
          onClose={() => setDetalleFlujo(null)}
        />
      )}

      {/* v2.967.0: 🗓️ el día tocado en el calendario, en una ventana flotante
          con el mismo renglón de la lista. Va ANTES de los demás modales (mismo
          z-50 o más): lo que se abre desde acá (ficha, ＋, 🔄, 💰, 📋) queda encima. */}
      {diaFlotante && (() => {
        const delDia = filasCuenta.filter(f => f.fecha === diaFlotante)
        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
               style={{ background: 'rgba(0,0,0,0.45)' }} data-dia-flotante={diaFlotante}
               onClick={(e) => e.target === e.currentTarget && setDiaFlotante(null)}>
            <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col animate-slide-up"
                 style={{ maxHeight: '85dvh' }}>
              <div className="flex-none flex items-start justify-between gap-2 px-4 pt-3 pb-2 border-b border-gray-100">
                <div className="min-w-0">
                  <p className="text-titulo font-semibold text-gray-900">🗓️ Movimientos del día</p>
                  <p className="text-aux text-gray-500 break-words">
                    {cuenta.nombre} · {delDia.length} {delDia.length === 1 ? 'movimiento' : 'movimientos'}
                  </p>
                </div>
                <button type="button" onClick={() => setDiaFlotante(null)} aria-label="Cerrar el día" data-cerrar-dia-flotante
                        className="px-3 py-2 rounded-lg text-aux font-medium text-gray-500 hover:bg-gray-100">✕</button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5">
                {delDia.length === 0
                  ? <p className="text-cuerpo text-gray-500 text-center py-6">Ese día no hay movimientos en esta cuenta.</p>
                  : delDia.map((f, i) => renderFila(f, i, delDia, { enCalendario: true }))}
              </div>
            </div>
          </div>
        )
      })()}
      {/* v2.225.0: el cierre del día de esta cuenta */}
      {resumenDia && (
        <ModalResumenDia
          comprobantes={comprobantes}
          fecha={resumenDia}
          cuenta={cuenta}
          labelCategoria={(v) => categorias.find(c => c.value === v)?.label || v}
          onClose={() => setResumenDia(null)}
        />
      )}

      {/* v2.247.0: análisis con IA de esta cuenta */}
      {analizandoIA && (
        <ModalAnalizarCuenta cuentaInicial={cuenta} onClose={() => setAnalizandoIA(false)} />
      )}

      {/* v2.583.0: los límites de esta cuenta, mensual y semanal */}
      {editandoTopes && (
        <ModalTopeCuenta cuenta={cuenta} comprobantes={comprobantes}
                         onGuardar={(campos) => editar(cuenta.id, campos)}
                         onClose={() => setEditandoTopes(false)} />
      )}

      {/* v2.680.0: se dibuja ANTES del detalle del movimiento, así tocar una
          recarga abre su detalle encima y al cerrarlo volvés a la lista */}
      {siguiendoPlata && (
        <Suspense fallback={null}>
          <ModalTrazabilidad cuentaId={cuenta.id} onClose={() => setSiguiendoPlata(false)} />
        </Suspense>
      )}
      {/* v2.960.0: antes del detalle del movimiento, así el 🔎 lo abre encima */}
      {chequeando && (
        <Suspense fallback={null}>
          <ModalChequeoBanco cuenta={cuenta} filasDelMes={filasDelMesParaChequeo} porLaMarca={porLaMarca}
                             mesInicial={verTodos ? hoyMesKey() : mesKey}
                             saldoApp={Number(cuenta.saldoActual) || 0}
                             fmt={(m) => fmt(m, cuenta.moneda)} saldoTrasFila={saldoTrasFila}
                             etiquetaTipo={(c) => labelTipoComprobante(c, cuentasCtx, { cuentaId: cuenta.id })}
                             detalleDe={(f) => detalleDeChequeo(f, { cuentaId: cuenta.id, cuentas: cuentasCtx, categorias, miembrosInfo: hogar?.miembrosInfo })}
                             onVer={setSelectedComp} onNuevoMovimiento={(fecha) => setRegistrandoMov(fecha || true)}
                             onNuevoRendimiento={(fecha) => setRegistrandoRend(fecha || true)}
                             onClose={() => setChequeando(false)} />
        </Suspense>
      )}
      {/* v2.982.0: también antes del detalle del movimiento (tocar un renglón lo abre encima) */}
      {viendoRetenciones && (
        <Suspense fallback={null}>
          <ModalRetencionesIIBB cuenta={cuenta} comprobantes={comprobantes}
                                onAbrirMovimiento={setSelectedComp} onClose={() => setViendoRetenciones(false)} />
        </Suspense>
      )}
      {viendoRecargas && (
        <ModalRecargasDeCuenta cuenta={cuenta} movimientos={movimientosFiltrados} comprobantes={comprobantes}
                               periodoLabel={verTodos ? 'todo el historial' : mesLabelKey(mesKey)}
                               onClose={() => setViendoRecargas(false)}
                               onVerMovimiento={setSelectedComp} />
      )}

      {verCosto && (
        <ModalCostoCuenta cuenta={cuenta} comprobantes={comprobantes}
                          periodo={periodoCosto}
                          periodoLabel={verTodos ? 'todo el historial' : mesLabelKey(mesKey)}
                          onClose={() => setVerCosto(false)} />
      )}

      {selectedComp && (
        <ComprobanteModal
          comprobante={selectedComp}
          onClose={() => setSelectedComp(null)}
          onEliminar={handleEliminar}
          onEditar={() => {
            // v2.53.2: las recargas se editan con su editor propio (neto + interés)
            if (selectedComp.recarga_id) setEditandoRecarga(selectedComp)
            else setEditingComp(selectedComp)
            setSelectedComp(null)
          }}
          // v2.980.0: ✅ marcar el control desde la ficha del movimiento (no en tarjetas)
          extra={estadoControl ? (
            <BotonMarcarRevisado
              esLaMarca={!!cuenta.controlRevision && (cuenta.controlRevision.movId === selectedComp.id
                || (!!selectedComp.division_id && comprobantes.some(c => c.id === cuenta.controlRevision.movId && c.division_id === selectedComp.division_id)))}
              onMarcar={() => { setMarcando(selectedComp); setSelectedComp(null) }} />
          ) : null}
        />
      )}
      {/* v2.980.0: ✅ revisado hasta acá */}
      {marcando && (
        <ModalMarcarRevisado cuenta={cuenta} comprobantes={comprobantes} comp={marcando}
                             fmt={fmt} fmtSaldo={fmtSaldo} onClose={() => setMarcando(null)} />
      )}
      {verControl && estadoControl && (
        <ModalControlRevision cuenta={cuenta} estado={estadoControl} comprobantes={comprobantes}
                              fmt={fmt} fmtSaldo={fmtSaldo} onClose={() => setVerControl(false)}
                              onAbrirMovimiento={(c) => { setVerControl(false); setSelectedComp(c) }}
                              onIrAlMovimiento={(c) => { setVerControl(false); irAlMovimiento(c) }}
                              onRevalidar={(c) => { setVerControl(false); setMarcando(c) }}
                              onChequear={() => { setVerControl(false); setChequeando(true) }}
                              onContinuar={primerPendiente ? () => { setVerControl(false); irAlMovimiento(primerPendiente) } : null} />
      )}
      {registrandoRend && (
        // v2.291.0: igual que el "+": si vino del 💰 de una banda, arranca en
        // ese día en vez de en hoy
        <ModalRegistrarRendimiento
          cuenta={cuenta}
          fechaInicial={typeof registrandoRend === 'string' ? registrandoRend : ''}
          onClose={() => setRegistrandoRend(false)}
        />
      )}
      {comprandoUsd && (
        <ModalTransferir
          modoCompraDolares
          cuentaOrigenDefault={cuenta.id}
          onClose={() => setComprandoUsd(false)}
        />
      )}
      {vendiendoUsd && (
        <ModalTransferir
          modoVentaDolares
          monedaVenta={monedaVendible(cuenta) || 'USD'}
          cuentaOrigenDefault={cuenta.id}
          onClose={() => setVendiendoUsd(false)}
        />
      )}
      {transfiriendo && (
        <ModalTransferir
          cuentaOrigenDefault={cuenta.id}
          fechaInicial={typeof transfiriendo === 'string' ? transfiriendo : ''}
          onClose={() => setTransfiriendo(false)}
        />
      )}
      {registrandoMov && (
        // v2.290.0: si vino del "+" de una banda de día, `registrandoMov` es esa
        // fecha y el modal arranca puesto en ese día
        <ModalRegistrarMovimiento cuenta={cuenta}
                                  fechaInicial={typeof registrandoMov === 'string' ? registrandoMov : ''}
                                  onClose={() => setRegistrandoMov(false)} />
      )}
      {recargando && (
        <ModalRecargaTarjeta cuenta={cuenta} onClose={() => setRecargando(false)} />
      )}
      {editandoRecarga && (
        <ModalEditarRecarga comp={editandoRecarga} onClose={() => setEditandoRecarga(null)} />
      )}
      {editingComp && (
        <ModalEditarComprobante
          comprobante={editingComp}
          onClose={() => setEditingComp(null)}
          onSaved={handleEditSaved}
        />
      )}
    </div>
  )
}

// ═══ Modal: recarga de saldo cargada a una tarjeta de crédito (v2.52.0) ═══
// Caso AstroPay: entra plata a esta cuenta y el cargo aparece como compra
// en 1 pago de la tarjeta (cae en el próximo resumen). Genera 2 movimientos
// internos: no infla los ingresos ni egresos del hogar.
//
// v2.282.0: no todos los servicios dejan la plata donde estás parado. Mercado
// Pago cobra 6,99% y SIEMPRE la manda como transferencia a una cuenta, así que
// ahora se puede elegir a dónde va. El interés siempre va a la tarjeta.
export function ModalRecargaTarjeta({ cuenta, onClose }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const { cuentas, aplicarComprobante, recargar } = useCuentas()
  const dir = useDirectorio()

  const tarjetas = cuentas.filter(c => c.tipo === 'tarjeta_credito')
  const servicio = servicioDeRecarga(cuenta)
  const destinos = cuentasDestino(cuentas, cuenta.id)
  const [tarjetaId, setTarjetaId] = useState(tarjetas.length === 1 ? tarjetas[0].id : '')
  const [monto,     setMonto    ] = useState('')
  // v2.282.0: 'misma' = la plata queda en esta cuenta · 'transferencia' = va a
  // otra. Mercado Pago arranca en transferencia porque no hace otra cosa.
  const [modo,      setModo     ] = useState(() => modoSugerido(cuenta))
  const [destinoId, setDestinoId] = useState(() => destinos.length === 1 ? destinos[0].id : '')
  // v2.52.1: interés del servicio de recarga (AstroPay ~4,5%, Mercado Pago 6,99%).
  // A la cuenta entra el NETO; a la tarjeta va neto + interés.
  const [pctInteres, setPctInteres] = useState(() => String(pctSugerido(cuenta)))
  const [fecha,     setFecha    ] = useState(() => {
    const h = new Date()
    return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`
  })
  // v2.122.0: la hora real de la recarga no siempre es la de la carga del movimiento
  const [hora,      setHora     ] = useState(() => new Date().toTimeString().slice(0, 5))
  const [concepto,  setConcepto ] = useState('')
  const [paraQue,   setParaQue  ] = useState('')   // v2.679.0: en qué se va la plata
  const [saving,    setSaving   ] = useState(false)
  const [error,     setError    ] = useState(null)

  const { neto, interes, total: totalTarjeta } = calcularRecarga(monto, pctInteres)
  // A dónde entra la plata: la misma cuenta, o la que hayas elegido
  const destino = modo === 'transferencia'
    ? destinos.find(c => c.id === destinoId) || null
    : cuenta

  const guardar = async () => {
    setError(null)
    if (!tarjetaId) { setError('Elegí con qué tarjeta recargás'); return }
    if (!neto) { setError('Ingresá el monto'); return }
    if (!destino) { setError('Elegí a qué cuenta va la plata'); return }
    const tarjeta = tarjetas.find(t => t.id === tarjetaId)
    setSaving(true)
    try {
      // v2.53.2: ambos movimientos comparten recarga_id — editar o borrar uno
      // afecta al otro (están enlazados)
      const recargaId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      // 1. Cargo en la tarjeta (neto + interés): compra en 1 pago → próximo resumen
      await guardarComprobante({
        tipo:             'pago_tarjeta',
        monto:            totalTarjeta,
        moneda:           tarjeta.moneda || 'ARS',
        fecha,
        hora,
        emisor:           tarjeta.nombre,
        receptor:         `Recarga ${destino.nombre}`
                          + (destino.id !== cuenta.id ? ` vía ${servicio?.nombre || cuenta.nombre}` : ''),
        categoria:        'otro',
        cuotas:           1,
        cuenta_origen_id: tarjeta.id,
        banco_origen:     tarjeta.banco || '',
        interna:          true, // es un movimiento de plata, no un gasto del hogar
        recarga_id:       recargaId,
        recarga_rol:      'cargo_tarjeta',
        recarga_pct:      Number(pctInteres) || 0,
        // v2.282.0: por dónde entró (Mercado Pago, AstroPay...), aunque la
        // plata haya terminado en otra cuenta
        recarga_via_id:   cuenta.id,
        recarga_via:      servicio?.nombre || cuenta.nombre,
        // v2.92.0: el concepto es "para qué fue" — ya no repite el título de arriba
        concepto:         (concepto.trim() || '')
                          + (interes > 0 ? `${concepto.trim() ? ' · ' : ''}incluye ${formatMonto(interes, tarjeta.moneda)} de interés (${pctInteres}%)` : ''),
      }, hogar.id, user)
      // 2. Ingreso NETO en la cuenta desde la que se hace la recarga (interno:
      // no es ingreso del hogar). Es la plata que el servicio te adelanta con
      // la tarjeta, y entra SIEMPRE acá — aunque después se transfiera.
      await guardarComprobante({
        tipo:              'transferencia_recibida',
        monto:             neto,
        moneda:            cuenta.moneda || 'ARS',
        fecha,
        hora,
        emisor:            `Recarga con ${tarjeta.nombre}`,
        receptor:          cuenta.nombre,
        categoria:         'otro',
        cuenta_destino_id: cuenta.id,
        interna:           true,
        recarga_id:        recargaId,
        recarga_rol:       'ingreso_cuenta',
        recarga_pct:       Number(pctInteres) || 0,
        recarga_via_id:    cuenta.id,
        recarga_via:       servicio?.nombre || cuenta.nombre,
        concepto:          concepto.trim() || '',
        // v2.679.0: va en la pata que ENTRA — es la plata que se usa
        ...(paraQue ? { recarga_destino: todoPara(paraQue, neto) } : {}),
      }, hogar.id, user)
      // 3. v2.283.0: si el servicio TRANSFIERE (Mercado Pago siempre lo hace),
      // la salida hacia la cuenta destino. Son las dos patas: entra la plata
      // que adelantó la tarjeta y sale hacia donde va. En esta cuenta el neto
      // queda en CERO, pero con la constancia de lo que pasó — que es lo que
      // muestra la app del servicio. Un renglón de salida solo, sin la entrada,
      // dejaría el saldo de acá abajo de lo real: la plata nunca fue saldo de
      // esta cuenta, la puso la tarjeta.
      if (destino.id !== cuenta.id) {
        await guardarComprobante({
          tipo:              'transferencia_enviada',
          monto:             neto,
          moneda:            cuenta.moneda || 'ARS',
          fecha,
          hora,
          emisor:            cuenta.nombre,
          receptor:          destino.nombre,
          categoria:         'otro',
          cuenta_origen_id:  cuenta.id,
          cuenta_destino_id: destino.id,
          interna:           true,
          recarga_id:        recargaId,
          recarga_rol:       'traspaso',
          recarga_pct:       Number(pctInteres) || 0,
          recarga_via_id:    cuenta.id,
          recarga_via:       servicio?.nombre || cuenta.nombre,
          concepto:          `Recarga con ${tarjeta.nombre}`
                             + (concepto.trim() ? ` · ${concepto.trim()}` : ''),
        }, hogar.id, user)
      }
      try {
        if (dir?.recargar) await dir.recargar()
        await aplicarComprobante(); await recargar()
      } catch (e) { console.warn(e) }
      onClose()
    } catch (e) { console.error(e); setError('Error al registrar la recarga') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '92dvh' }}>
        <div className="p-5 text-white bg-gradient-to-br from-orange-500 to-orange-700">
          <h3 className="text-titulo font-semibold">
            {servicio ? `${servicio.icono} Recargar con ${servicio.nombre}` : `💳 Recargar ${cuenta.nombre} con tarjeta`}
          </h3>
          <p className="text-aux opacity-90 mt-0.5">
            {servicio?.nota || 'Entra plata ahora y el cargo cae en el próximo resumen de la tarjeta'}
          </p>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="label">¿Con qué tarjeta?</label>
            <select className="input" value={tarjetaId} onChange={(e) => setTarjetaId(e.target.value)}>
              <option value="">— Elegí la tarjeta —</option>
              {tarjetas.map(t => (
                <option key={t.id} value={t.id}>{t.icono || '💳'} {t.nombre}{t.banco ? ` (${t.banco})` : ''}</option>
              ))}
            </select>
          </div>

          {/* v2.282.0: a dónde entra la plata. Mercado Pago no la deja en la
              billetera: la manda como transferencia a la cuenta que le digas. */}
          <div>
            <label className="label">¿Dónde entra la plata?</label>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setModo('misma')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        modo === 'misma' ? 'border-orange-400 bg-orange-50' : 'border-gray-200 hover:bg-gray-50'
                      }`}>
                <p className="text-aux font-semibold text-gray-800 truncate">📥 Queda acá</p>
                <p className="text-aux text-gray-500 truncate">{cuenta.nombre}</p>
              </button>
              <button onClick={() => setModo('transferencia')} disabled={destinos.length === 0}
                      className={`p-2.5 rounded-xl border text-left transition-colors disabled:opacity-40 ${
                        modo === 'transferencia' ? 'border-orange-400 bg-orange-50' : 'border-gray-200 hover:bg-gray-50'
                      }`}>
                <p className="text-aux font-semibold text-gray-800 truncate">🔀 Transferencia</p>
                <p className="text-aux text-gray-500 truncate">A otra cuenta</p>
              </button>
            </div>
            {modo === 'transferencia' && (
              <select className="input mt-2" value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
                <option value="">— ¿A qué cuenta va? —</option>
                {destinos.map(c => (
                  <option key={c.id} value={c.id}>{iconoDeCuenta(c)} {c.nombre}{c.banco ? ` (${c.banco})` : ''}</option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Monto que entra (neto)</label>
              <input type="number" step="0.01" className="input font-semibold" value={monto}
                     onChange={(e) => setMonto(e.target.value)} placeholder="0.00" inputMode="decimal" />
            </div>
            <div>
              <label className="label">Interés del servicio (%)</label>
              <input type="number" step="0.01" className="input" value={pctInteres}
                     onChange={(e) => setPctInteres(e.target.value)} placeholder="4.5" inputMode="decimal" />
              {/* v2.282.0: los porcentajes que cobra cada uno, a un toque */}
              <div className="flex flex-wrap gap-1 mt-1">
                {SERVICIOS_RECARGA.map(s => (
                  <button key={s.id} onClick={() => setPctInteres(String(s.pct))}
                          title={`${s.nombre} cobra ${s.pct}%`}
                          className={`px-1.5 py-1.5 rounded-full text-nota font-semibold transition-colors ${
                            Number(pctInteres) === s.pct
                              ? 'bg-orange-500 text-white'
                              : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                          }`}>{s.icono} {String(s.pct).replace('.', ',')}%</button>
                ))}
                <button onClick={() => setPctInteres('0')}
                        className={`px-1.5 py-1.5 rounded-full text-nota font-semibold transition-colors ${
                          Number(pctInteres) === 0 ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                        }`}>sin interés</button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Fecha</label>
              <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div>
              <label className="label">Hora</label>
              <input type="time" className="input" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>

          {/* v2.679.0: en qué se va la plata. Es un NÚMERO después: "de 3
              millones, 1,5 fue a pagar la tarjeta". Se puede repartir en
              varios desde el detalle de la recarga. */}
          <div>
            <label className="label">¿Para qué es esta recarga? <span className="text-gray-500 font-normal">(opcional)</span></label>
            <ElegirDestino value={paraQue} onChange={setParaQue} />
            <input type="text" className="input mt-2" value={concepto} onChange={(e) => setConcepto(e.target.value)}
                   placeholder="Una nota, si querés: viaje, cuotas del alquiler..." />
          </div>

          {neto > 0 && tarjetaId && (
            <div className="p-3 bg-orange-50 border border-orange-100 rounded-xl text-aux space-y-1">
              {/* v2.283.0: cuando transfiere, las dos patas quedan a la vista */}
              {!destino ? (
                <p className="text-gray-700">⚠️ Falta elegir a qué cuenta va la plata</p>
              ) : destino.id === cuenta.id ? (
                <p className="text-gray-700">✅ Entra <strong>{formatMonto(neto, destino.moneda)}</strong> (neto) a {cuenta.nombre} hoy</p>
              ) : (
                <>
                  <p className="text-gray-700">✅ Entra <strong>{formatMonto(neto, cuenta.moneda)}</strong> (neto) a {cuenta.nombre}…</p>
                  <p className="text-gray-700">🔀 …y sale hacia <strong>{destino.nombre}</strong>, que es donde queda</p>
                  <p className="text-aux text-gray-500">
                    En {cuenta.nombre} el neto es cero, pero quedan las dos constancias: la plata nunca fue saldo de ahí, la puso la tarjeta
                  </p>
                </>
              )}
              {interes > 0 && (
                <p className="text-orange-700">➕ Interés del servicio ({pctInteres}%): <strong>{formatMonto(interes, cuenta.moneda)}</strong></p>
              )}
              <p className="text-gray-700">💳 A {tarjetas.find(t => t.id === tarjetaId)?.nombre} va <strong>{formatMonto(totalTarjeta, cuenta.moneda)}</strong> como compra en 1 pago → próximo resumen</p>
              <p className="text-aux text-gray-500">Movimiento interno: no infla los ingresos ni egresos del hogar</p>
            </div>
          )}

          {error && <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>}

          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
            <button onClick={guardar} disabled={saving}
                    className="flex-1 justify-center py-2 px-4 rounded-lg text-cuerpo font-semibold text-white bg-orange-500 hover:bg-orange-600 transition-colors">
              {saving ? 'Guardando...' : '💳 Recargar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ═══ Modal: editar una recarga enlazada (v2.53.2) ═══
// Edita los DOS movimientos de la recarga a la vez: el neto que entró a la
// cuenta y el cargo (neto + interés) de la tarjeta, recalculando en vivo.
export function ModalEditarRecarga({ comp, onClose }) {
  const { aplicarComprobante, recargar, cuentas } = useCuentas()
  const { hogar: hogarRec } = useHogar()
  const dir = useDirectorio()
  const comprobantes = dir?.comprobantes || []

  // Los dos lados de la recarga
  const par = comprobantes.filter(c => c.recarga_id === comp.recarga_id)
  const cargo   = par.find(c => c.recarga_rol === 'cargo_tarjeta')   || (comp.tipo === 'pago_tarjeta' ? comp : null)
  const ingreso = par.find(c => c.recarga_rol === 'ingreso_cuenta')  || (comp.tipo === 'transferencia_recibida' ? comp : null)
  // v2.283.0: la tercera pata, cuando el servicio transfirió a otra cuenta.
  // Si existe, el destino se cambia acá (el ingreso queda en el servicio).
  const traspaso = par.find(c => c.recarga_rol === 'traspaso')       || null

  const [neto, setNeto] = useState(String(ingreso?.monto ?? ''))
  const [pct,  setPct ] = useState(String(comp.recarga_pct ?? cargo?.recarga_pct ?? 4.5))
  // v2.282.0: a qué cuenta entró la plata — se puede corregir. Los saldos se
  // calculan, así que mover el destino los reacomoda solo.
  // v2.283.0: con traspaso, la cuenta que se elige es la del OTRO extremo: la
  // de origen es el servicio y no puede ser también el destino.
  const destinos = cuentasDestino(cuentas, traspaso?.cuenta_origen_id || null)
  const [destinoId, setDestinoId] = useState(
    traspaso?.cuenta_destino_id || ingreso?.cuenta_destino_id || '')
  const [fecha, setFecha] = useState(comp.fecha || '')
  // v2.122.0: hora real de la recarga, editable por separado de la de carga
  const [hora,  setHora ] = useState(comp.hora || ingreso?.hora || cargo?.hora || '')
  // v2.92.0: "para qué" — separado del texto de interés, que se recalcula solo
  const [concepto, setConcepto] = useState((ingreso?.concepto || cargo?.concepto || '').split(' · incluye ')[0])
  // v2.380.0: la recarga también entra en un grupo tuyo. El ⚙️ de una recarga
  // abre ESTE modal y no el de un gasto común, así que sin esto el selector de
  // grupo no aparecía nunca para las recargas — que en la tarjeta son varias.
  const gruposRec = gruposDelHogar(hogarRec)
  const [grupoSel, setGrupoSel] = useState(cargo?.grupo_tarjeta || comp.grupo_tarjeta || '')
  const [saving, setSaving] = useState(false)
  const [error,  setError ] = useState(null)

  const { neto: netoN, interes, total } = calcularRecarga(neto, pct)
  const destino = destinos.find(c => c.id === destinoId) || null

  const guardar = async () => {
    setError(null)
    if (!netoN) { setError('Ingresá el monto neto'); return }
    if (!destinoId) { setError('Elegí a qué cuenta entró la plata'); return }
    if (!cargo || !ingreso) { setError('No encuentro los dos lados de esta recarga (puede ser una recarga vieja sin enlazar): editá cada movimiento por separado'); return }
    setSaving(true)
    try {
      await actualizarComprobante(cargo.id, {
        monto: total,
        fecha,
        hora,
        grupo_tarjeta: grupoSel || null,   // v2.380.0
        recarga_pct: Number(pct) || 0,
        concepto: concepto.trim()
                  + (interes > 0 ? `${concepto.trim() ? ' · ' : ''}incluye ${formatMonto(interes, cargo.moneda)} de interés (${pct}%)` : ''),
      })
      await actualizarComprobante(ingreso.id, {
        monto: netoN,
        fecha,
        hora,
        recarga_pct: Number(pct) || 0,
        // v2.282.0: si cambiaste la cuenta, se mueve el ingreso —y el receptor,
        // que si no seguía nombrando a la vieja—.
        // v2.283.0: con traspaso el ingreso NO se toca: entró en el servicio y
        // ahí queda; lo que se mueve es la salida (abajo).
        ...(traspaso ? {} : {
          cuenta_destino_id: destinoId,
          ...(destino && destino.id !== ingreso.cuenta_destino_id
            ? { receptor: destino.nombre, moneda: destino.moneda || ingreso.moneda || 'ARS' }
            : {}),
        }),
        concepto: concepto.trim(),
      })
      // v2.283.0: la salida hacia la cuenta destino, si el servicio transfirió
      if (traspaso) {
        await actualizarComprobante(traspaso.id, {
          monto: netoN,
          fecha,
          hora,
          recarga_pct: Number(pct) || 0,
          cuenta_destino_id: destinoId,
          ...(destino && destino.id !== traspaso.cuenta_destino_id ? { receptor: destino.nombre } : {}),
        })
      }
      try {
        if (dir?.recargar) await dir.recargar()
        await aplicarComprobante(); await recargar()
      } catch (e) { console.warn(e) }
      onClose()
    } catch (e) { console.error(e); setError('Error al guardar los cambios') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '92dvh' }}>
        <div className="p-5 text-white bg-gradient-to-br from-orange-500 to-orange-700">
          <h3 className="text-titulo font-semibold">⚙️ Editar recarga con tarjeta</h3>
          <p className="text-aux opacity-90 mt-0.5">Actualiza los dos lados a la vez: la cuenta y la tarjeta</p>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Monto neto (a la cuenta)</label>
              <input type="number" step="0.01" className="input font-semibold" value={neto}
                     onChange={(e) => setNeto(e.target.value)} inputMode="decimal" />
            </div>
            <div>
              <label className="label">Interés (%)</label>
              <input type="number" step="0.01" className="input" value={pct}
                     onChange={(e) => setPct(e.target.value)} inputMode="decimal" />
              <div className="flex flex-wrap gap-1 mt-1">
                {SERVICIOS_RECARGA.map(s => (
                  <button key={s.id} onClick={() => setPct(String(s.pct))}
                          title={`${s.nombre} cobra ${s.pct}%`}
                          className={`px-1.5 py-1.5 rounded-full text-nota font-semibold transition-colors ${
                            Number(pct) === s.pct ? 'bg-orange-500 text-white' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                          }`}>{s.icono} {String(s.pct).replace('.', ',')}%</button>
                ))}
              </div>
            </div>
          </div>

          {/* v2.282.0: la cuenta a la que entró la plata, por si la recarga la
              hizo Mercado Pago y la mandó a otro lado */}
          <div>
            <label className="label">
              {traspaso ? '¿A qué cuenta se transfirió?' : '¿A qué cuenta entró la plata?'}
            </label>
            <select className="input" value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
              <option value="">— Elegí la cuenta —</option>
              {destinos.map(c => (
                <option key={c.id} value={c.id}>{iconoDeCuenta(c)} {c.nombre}{c.banco ? ` (${c.banco})` : ''}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Fecha</label>
              <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div>
              <label className="label">Hora</label>
              <input type="time" className="input" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="label">¿Para qué es esta recarga? <span className="text-gray-500 font-normal">(opcional)</span></label>
            <input type="text" className="input" value={concepto} onChange={(e) => setConcepto(e.target.value)}
                   placeholder="Ej: para el súper, viaje, cuotas del alquiler..." />
          </div>

          {/* v2.380.0: el grupo va en el CARGO de la tarjeta, que es el lado que
              se ve en el detalle de la tarjeta agrupado. */}
          {gruposRec.length > 0 && (
            <div>
              <label className="label">🏷️ Mi grupo</label>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setGrupoSel('')}
                        className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                          !grupoSel ? 'bg-slate-700 text-white' : 'bg-gray-100 text-gray-600'
                        }`}>➖ Sin grupo</button>
                {gruposRec.map(g => {
                  const est = ESTILOS_PLAN[g.color] || ESTILOS_PLAN.slate
                  return (
                    <button key={g.id} type="button" onClick={() => setGrupoSel(g.id)}
                            className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                              grupoSel === g.id ? est.chip + ' ring-2 ring-offset-1 ring-gray-400' : 'bg-gray-100 text-gray-600'
                            }`}>{g.icono} {g.nombre}</button>
                  )
                })}
              </div>
            </div>
          )}

          {netoN > 0 && (
            <div className="p-3 bg-orange-50 border border-orange-100 rounded-xl text-aux space-y-1">
              <p className="text-gray-700">
                ✅ {destino?.nombre || 'Cuenta'}: <strong>{formatMonto(netoN, destino?.moneda || ingreso?.moneda)}</strong> (neto)
                {destino && destino.id !== (traspaso?.cuenta_destino_id ?? ingreso?.cuenta_destino_id) && (
                  <span className="text-orange-600"> · se mueve desde {cuentas.find(c => c.id === (traspaso?.cuenta_destino_id ?? ingreso?.cuenta_destino_id))?.nombre || 'la cuenta anterior'}</span>
                )}
              </p>
              {/* v2.283.0: la pasada por el servicio, que queda en neto cero */}
              {traspaso && (
                <p className="text-gray-500">
                  🔀 Pasa por {cuentas.find(c => c.id === traspaso.cuenta_origen_id)?.nombre || 'el servicio'}: entra y sale, neto cero
                </p>
              )}
              {interes > 0 && <p className="text-orange-700">➕ Interés ({pct}%): <strong>{formatMonto(interes, cargo?.moneda)}</strong></p>}
              <p className="text-gray-700">💳 Tarjeta: <strong>{formatMonto(total, cargo?.moneda)}</strong> en 1 pago</p>
            </div>
          )}

          {error && <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>}

          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
            <button onClick={guardar} disabled={saving}
                    className="flex-1 justify-center py-2 px-4 rounded-lg text-cuerpo font-semibold text-white bg-orange-500 hover:bg-orange-600 transition-colors">
              {saving ? 'Guardando...' : '💾 Guardar ambos'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
