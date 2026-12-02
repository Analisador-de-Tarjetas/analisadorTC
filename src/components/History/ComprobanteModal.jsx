// src/components/History/ComprobanteModal.jsx
import { Suspense, useEffect, useMemo, useState } from 'react'
import { pantalla } from '../../utils/pantallaLazy' // v2.915.0
import { formatMonto } from '../../utils/dinero'
import { useCategorias } from '../../context/CategoriasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCuentas }    from '../../context/CuentasContext'
import { useServicios }  from '../../context/ServiciosContext'
import { useCierres }    from '../../context/CierresContext'
import { actualizarComprobante } from '../../services/comprobantesService'
import { calcularCuota, esEfectivo, labelTipoComprobante } from '../../utils/tiposComprobante'
import { esPagoResumen } from '../../utils/flujo'
// v2.609.0: la clase de un ingreso, deducida de lo que ya clasificaste
import { claseDeIngreso, claseSugerida, claseElegida, aprenderClases } from '../../utils/claseIngreso'
import { resolverContraparte } from '../../utils/detectores'
import { agregarVariante, rechazarCoincidencia, asociarIdentidad, normalizarNombreEntidad,
         nombresParaMostrar, cambioNombreMostrado } from '../../utils/identidad' // v2.810.0
import NombreConAlias, { buscarAliasEnAgenda } from '../UI/NombreConAlias'
import SelectCategoria from '../Categorias/SelectCategoria' // v2.250.0
import { avisar, confirmar } from '../UI/Dialogos' // v2.456.0
import { revisarMovimiento, arregloDe } from '../../utils/coherencia' // v2.526.0
import { avisoDeNaturaleza } from '../../utils/naturaleza' // v2.579.0
import { camposAlCambiarCuenta } from '../../utils/tiposComprobante' // v2.529.0
import { destinoDeLaCompra, mesLabel } from '../../utils/tarjetas' // v2.529.0
import { armarRecarga } from '../../utils/recargaTarjeta' // v2.533.0
import { armarPagoDividido } from '../../utils/pagoDividido' // v2.633.0
import { armarBolsa, esBolsa, saleDe, puedeSalirDeBolsa } from '../../utils/encargo' // v2.643.0 · v2.644.0
import SelectorBolsa from '../UI/SelectorBolsa' // v2.645.0: compartido con el formulario de carga
import { finalidadInfo, labelFinalidad, FINALIDADES, pideFinalidad } from '../../data/finalidades' // v2.546.0 / v2.659.0
import { recurrenciaInfo, labelRecurrencia } from '../../data/recurrencia' // v2.546.0
import { iconoDeCuenta } from '../../services/cuentasService' // v2.630.0
import { esDeTercero, labelTercero, terceroDe } from '../../utils/terceros' // v2.653.0
import { CLASES_FIJAS } from '../../data/clasesIngreso' // v2.655.0
import { selloDeInterna } from '../../utils/gastoReal' // v2.670.0
import { TEXTO_RECARGA, esEntradaDeRecarga } from '../../utils/recargas' // v2.677.0 · v2.679.0 · v2.697.0
import { useHogar } from '../../context/HogarContext'
import { bloquesDelHogar, grupoVisibleDeCategoria } from '../../data/gruposCategoria'
import { RECURRENCIAS, normalizarRecurrencia } from '../../data/recurrencia'
import { bolsasAbiertas } from '../../utils/encargo'
// v2.836.0: la ficha del movimiento — lo que se DICE sale de un util probado
import { ubicacionesMovimiento, naturalezaMovimiento, memoriaDelMovimiento, rolDeContraparte,
         bloqueDeLaCategoria, confirmacionDe, consecuenciasDelCambio, procedenciaDe } from '../../utils/fichaMovimiento'
import SeccionFicha from './ficha/SeccionFicha'
import SeccionRecarga from './ficha/SeccionRecarga'
import SeccionPagoDividido from './ficha/SeccionPagoDividido'
import SeccionDivision from './ficha/SeccionDivision' // v2.866.0
import TotalDelTicket from './ficha/TotalDelTicket' // v2.890.0
import { armarDivision } from '../../utils/divisionCategorias' // v2.866.0
import SeccionBolsa from './ficha/SeccionBolsa'
import DatosComprobante from './ficha/DatosComprobante'
import CopiarDesdeLaFicha from './ficha/CopiarDesdeLaFicha' // v2.889.0
import { cuentaParaSeguir } from '../../utils/trazabilidad' // v2.915.0
import { ChipOcasion } from '../UI/ElegirOcasion' // v2.930.0
import SeccionCambio from './ficha/SeccionCambio' // v2.930.0
import SeccionReintegro, { tieneReintegro } from './ficha/SeccionReintegro' // v2.943.0
import SeccionEvento, { llevaSeccionEvento } from '../Eventos/SeccionEvento' // v3.9.0
import SeccionCobroMoneda, { llevaSeccionCobroMoneda } from './ficha/SeccionCobroMoneda' // v3.16.0
import { conversionDelCobro } from '../../utils/cobroEnOtraMoneda'
import { useEventos } from '../../context/EventosContext' // v3.9.0
import SeccionClaseRendimiento from './ficha/SeccionClaseRendimiento' // v2.964.0
import { CuentaAbierta } from './BotonVerCuenta' // v2.966.0
import { createPortal } from 'react-dom'
import { camposAlConfirmar } from '../../utils/ocasionConsumo'
// v2.915.0: lazy — la trazabilidad abre esta misma ficha (sin ciclo de imports)
const ModalTrazabilidad = pantalla(() => import('./ModalTrazabilidad'))

// v2.64.0: clases de ingreso recibido (genuino vs de terceros)
// v2.65.0: + recarga de efectivo y clases personalizables
// ⚠️ v2.655.0: LA LISTA SE MUDÓ A `src/data/clasesIngreso.js`.
//
// Vivía acá adentro, en un componente, y la importaban otras pantallas — la
// misma forma que tenían las funciones de tarjetas antes de la v2.378.0. Y
// ahora hay que juntarla con las del hogar, que es trabajo de una función
// pura (`armarClasesIngreso`), no de un modal.
//
// Se re-exporta con el nombre viejo porque lo usan otros archivos; el `label`
// se arma acá para no cambiarle la forma a quien ya la lee.
export const CLASES_INGRESO = CLASES_FIJAS.map(c => ({
  key: c.key, label: `${c.icono} ${c.nombre}`, desc: c.desc,
}))

// v2.609.0: la regla se mudó a `utils/claseIngreso.js`, que además sabe deducir
// la clase de lo que YA clasificaste ("Papa siempre fue Ayuda"). Acá queda el
// nombre porque lo importan otras pantallas.
// ⚠️ Sin diccionario se comporta como siempre: `clase_ingreso || 'genuino'`.
export const claseIngresoDe = (c, dicc = null) => claseDeIngreso(c, dicc)
export const labelClaseIngreso = (key, clases = CLASES_INGRESO) => clases.find(x => x.key === key)?.label || key || '💼 Genuino'

// v2.320.0: un campo de texto que se edita en el lugar.
//
// A nivel de módulo A PROPÓSITO: definido adentro del componente padre, React
// lo trataría como un tipo nuevo en cada render, lo desmontaría y el input
// perdería el foco a la primera tecla.
function TextoEditable({ valor, onGuardar, guardando, placeholder, multilinea = false, autoFocus = true }) {
  const [txt, setTxt] = useState(valor ?? '')
  useEffect(() => { setTxt(valor ?? '') }, [valor])

  const confirmar = () => onGuardar(txt.trim())
  const teclas = (e) => {
    if (e.key === 'Enter' && !multilinea) { e.preventDefault(); confirmar() }
    if (e.key === 'Escape') { e.preventDefault(); onGuardar(null) }  // null = cancelar
  }

  return (
    <div className="flex items-center gap-1.5">
      <input type="text" autoFocus={autoFocus} value={txt} disabled={guardando}
             onChange={(e) => setTxt(e.target.value)}
             onKeyDown={teclas}
             placeholder={placeholder}
             className="input text-cuerpo py-1.5 flex-1 min-w-0" />
      <button onClick={confirmar} disabled={guardando}
              title="Guardar (Enter)"
              className="px-2 py-2 rounded-lg bg-brand-600 text-white text-aux font-semibold disabled:opacity-50">
        {guardando ? '⏳' : '✓'}
      </button>
      <button onClick={() => onGuardar(null)} disabled={guardando}
              title="Cancelar (Esc)"
              className="px-2 py-2 rounded-lg bg-gray-100 text-gray-500 text-aux font-semibold">
        ✕
      </button>
    </div>
  )
}

// v2.330.0: cambiar la CUENTA del movimiento sin abrir el editor completo.
// Es el arreglo más pedido después de cargar algo apurado: elegiste la cuenta
// de al lado y el saldo de las dos queda mal hasta que lo corregís.
function CuentaEditable({ valor, cuentas, onGuardar, guardando, permitirVacio = true }) {
  return (
    <div className="flex items-center gap-1.5">
      <select autoFocus className="input text-cuerpo py-1.5 flex-1 min-w-0"
              value={valor || ''} disabled={guardando}
              onChange={(e) => onGuardar(e.target.value || null)}>
        {permitirVacio && <option value="">— Sin cuenta —</option>}
        {cuentas.map(x => (
          <option key={x.id} value={x.id}>
            {iconoDeCuenta(x)} {x.nombre}{x.moneda && x.moneda !== 'ARS' ? ` · ${x.moneda}` : ''}
          </option>
        ))}
      </select>
      <button onClick={() => onGuardar(undefined)} disabled={guardando}
              title="Cancelar" className="px-2 py-2 rounded-lg bg-gray-100 text-gray-500 text-aux font-semibold">
        ✕
      </button>
    </div>
  )
}

// El lapicito que abre cada campo. Chico y gris para no competir con el dato.
function BotonEditar({ onClick, titulo = 'Editar' }) {
  return (
    <button onClick={onClick} title={titulo}
            className="text-aux text-gray-500 hover:text-brand-600 transition-colors px-1 py-1.5 rounded">
      ✏️
    </button>
  )
}

// v2.968.0: ir al MOVIMIENTO en la otra cuenta (su día, marcado), no solo a la cuenta
// v3.1.0: botón con texto DEBAJO del nombre (al lado del ✏️ no se veía). El de
// la cuenta de origen apunta para atrás: es de donde vino la plata.
function IrAlMovimiento({ cuenta, onIr, atras = false }) {
  if (!cuenta) return null
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onIr(cuenta) }}
            title={`Ir a este movimiento en ${cuenta.nombre}`} aria-label={`Ir al movimiento en ${cuenta.nombre}`}
            data-ir-al-movimiento={cuenta.id} data-direccion-ir={atras ? 'atras' : 'adelante'}
            className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-2.5 py-2
                       text-aux font-semibold text-brand-700 hover:bg-brand-50 transition-colors">
      {atras ? <><span aria-hidden>⬅️</span> Ver en {cuenta.nombre}</>
             : <>Ver en {cuenta.nombre} <span aria-hidden>➡️</span></>}
    </button>
  )
}


// Analisador: la ficha sin las preguntas del Gestor que acá no se usan (finalidad, ocasión,
// "¿se repite?") ni la foto de quién lo cargó (acá cargás siempre vos, y la pedía a un servicio
// externo). Lo guardado no se toca: solo no se muestra.
const FICHA_SIMPLE = true

export default function ComprobanteModal({ comprobante, onClose, onEliminar, onEditar, onClasificar, clases = CLASES_INGRESO, onNuevaClase, onActualizado,
  // v2.598.0: una ranura para lo que solo sabe la pantalla que abrió el modal.
  // La usa Colegio → Pagos para decir QUÉ renglón saldó este pago. Va como
  // prop y no leyendo el módulo desde acá: este detalle lo abren ocho
  // pantallas y no tiene por qué saber que existe un colegio.
  extra = null,
  // v2.609.0: el diccionario de clases aprendido de lo ya clasificado. Va como
  // prop —no se arma acá— porque la pantalla que abre el modal ya tiene TODO el
  // historial del hogar y el modal solo tiene este movimiento.
  diccClases: diccDeLaPantalla = null,
  // v2.684.0: 🔍 ir a la cuenta del movimiento. Lo pasa la pantalla que sabe
  // abrir el detalle de una cuenta; sin él, el acceso no aparece.
  onVerCuenta = null,
}) {
  const { categorias } = useCategorias()
  const dir = useDirectorio()
  const { eventos: eventosHogar = [], asignacionDe: asignacionDeEvento } = useEventos() // v3.9.0
  // ─── v2.473.0: EL MOVIMIENTO VIVO, NO LA FOTO QUE LLEGÓ POR PROP ───
  //
  // El bug: desde Categorías se cambiaba la categoría de un movimiento, se
  // guardaba bien… y al toque volvía a la anterior.
  //
  // Pasaba porque `comprobante` es una FOTO del momento en que se abrió el
  // modal. Categorías la saca de su lista filtrada por esa misma categoría:
  // al cambiarla, el movimiento sale de la lista, la pantalla se rehace, el
  // modal se vuelve a montar y el estado optimista se pierde. Lo que queda es
  // la foto vieja, que todavía dice la categoría de antes.
  //
  // Se arregla en la raíz y no en cada pantalla que abre el modal: acá se
  // busca el movimiento en el Directorio, que escucha Firestore en vivo. La
  // foto queda solo como respaldo (para un movimiento que ya se borró, o si
  // el Directorio todavía no cargó).
  const vivo = (dir?.comprobantes || []).find(x => x.id === comprobante?.id)
  const c = vivo || comprobante
  // Analisador: la ficha corta, para las compras con tarjeta (ver FICHA_SIMPLE)
  const fichaCorta = FICHA_SIMPLE && c?.tipo === 'pago_tarjeta'
  // v2.697.0: si la pantalla no pasó el diccionario (el detalle de una CUENTA no
  // lo pasa), se arma acá con el Directorio. Sin él, una recarga cargada a mano
  // que la lista de la cuenta ya contaba como recarga se veía acá como un
  // ingreso cualquiera: la misma plata, dos respuestas según por dónde entrabas.
  const diccPropio = useMemo(
    () => (diccDeLaPantalla ? null : aprenderClases(dir?.comprobantes || [])),
    [diccDeLaPantalla, dir?.comprobantes])
  const diccClases = diccDeLaPantalla || diccPropio
  const { contactos, comercios, crearComercio, crearContacto, eliminarComercio, eliminarContacto, editarComercio } = dir
  const { cuentas } = useCuentas()
  const { servicios } = useServicios()
  const { confirmarEdicion } = useCierres()
  // v2.330.0: este bloque va ACÁ ARRIBA a propósito. `cuentaOrigen` lo lee para
  // pintar la cuenta editada al instante, y `cuentas.find(...)` ejecuta su
  // callback en el momento — no es perezoso como parece por la flecha. Con la
  // declaración más abajo, abrir un movimiento reventaba con "Cannot access
  // 'overrides' before initialization".
  const [overrides, setOverrides] = useState({})
  const [copiando, setCopiando] = useState(false)   // v2.889.0: copiar vive acá, no en cada pantalla
  const [siguiendo, setSiguiendo] = useState(false) // v2.915.0: 🔎 seguir la plata
  // v2.966.0: 🔍 ir a la cuenta de origen / destino, parada en ESTE movimiento
  const [cuentaVista, setCuentaVista] = useState(null)
  const [guardando, setGuardando] = useState(null)   // qué campo se está guardando
  const [editando,  setEditando ] = useState(null)   // qué campo está abierto
  useEffect(() => { setOverrides({}); setEditando(null) }, [c.id])

  const val = (campo, porDefecto = '') => overrides[campo] ?? (c[campo] ?? porDefecto)

  const cuentaOrigen  = cuentas.find(x => x.id === (overrides.cuenta_origen_id  ?? c.cuenta_origen_id))
  const cuentaDestino = cuentas.find(x => x.id === (overrides.cuenta_destino_id ?? c.cuenta_destino_id))
  const servicio      = c.servicio_id ? servicios.find(s => s.id === c.servicio_id) : null
  // v2.526.0: ¿este movimiento impactó del otro lado? Va JUSTO acá porque es la
  // lista de "aparece en" la que estaba mintiendo: decía "Cuenta: NACION VISA ·
  // sale de acá" y no decía Tarjeta, porque en la tarjeta no estaba.
  const incoherencia = revisarMovimiento(c, cuentas)
  const arreglo = arregloDe(incoherencia)
  // v2.579.0: ¿esto es un gasto, o plata que cambió de lugar? Solo aparece
  // cuando es una PISTA que el usuario puede corregir — los hechos (una
  // interna, un pago de resumen) ya se ven en el propio movimiento.
  //
  // ⚠️ Ojo con `naturalezaMovimiento` de acá arriba: se parecen de nombre y
  // contestan cosas distintas. Aquella dice CÓMO NOMBRAR el movimiento (el
  // sello de "Gasto de otro mes", "Rendimiento"); esta dice SI CUENTA COMO
  // GASTO, que es lo que decide si entra en los totales del mes.
  // Una recarga no es "plata que sigue siendo tuya": ya tiene su propia caja.
  const avisoNaturaleza = (c.recarga_id || esEntradaDeRecarga(c, diccClases)) ? null : avisoDeNaturaleza(c)
  // v2.530.0: en qué resumen cae ESTE movimiento, con sus banderas puestas
  const enTarjetaCredito = cuentaOrigen?.tipo === 'tarjeta_credito'
    && c.tipo === 'pago_tarjeta' && !esPagoResumen(c)
  // v2.716.0: con lo recién guardado (optimista), así "Devolverlo" aparece al toque
  const destinoTarjeta = enTarjetaCredito ? destinoDeLaCompra({ ...c, ...overrides }, cuentaOrigen) : null
  // v2.533.0: la recarga entera, vista desde cualquiera de sus patas
  const recarga = armarRecarga(c, dir?.comprobantes || [])
  // v2.697.0: la recarga CARGADA A MANO (una transferencia recibida marcada
  // como recarga, sin `recarga_id`). No está atada al cargo en la tarjeta, así
  // que no se sabe cuánto se debe ni cuánto costó — pero sí cuánto entró y en
  // qué se va, que se guarda en este mismo movimiento (la pata que entra).
  const recargaSuelta = !recarga && esEntradaDeRecarga(c, diccClases)
  // v2.633.0: el gasto que se pagó entre dos cuentas, visto desde cualquier pata
  const dividido = armarPagoDividido(c, dir?.comprobantes || [])
  const division = armarDivision(c, dir?.comprobantes || []) // v2.866.0: ✂️ un pago para dos cosas
  // v2.644.0: la bolsa — plata que entró con destino y los gastos que salieron
  const bolsa = armarBolsa(c, dir?.comprobantes || [])
  // …y del otro lado: de qué bolsa sale ESTE gasto
  const miBolsa = (dir?.comprobantes || []).find(x => x.id === saleDe(c)) || null
  const cuentaDe = (id) => cuentas.find(x => x.id === id) || null

  // ⚠️ v2.644.0: EL VÍNCULO SE ESCRIBE EN EL GASTO, NO EN EL INGRESO.
  //
  // La v2.643.0 lo guardaba al revés (`compra_encargada_id` en el ingreso), y
  // eso solo aguanta una compra por plata. Con el puntero en el gasto, una
  // bolsa puede tener los que haga falta y además se puede marcar desde el
  // gasto — que es donde uno está parado al cargar la tarjeta de la comunión.
  const marcarSalidaDe = async (gastoId, bolsaId) => {
    if (!gastoId) return
    await actualizarComprobante(gastoId, { sale_de_id: bolsaId || null })
  }
  const naturaleza  = naturalezaMovimiento(c)
  const { hogar } = useHogar() || {}
  const bloques = useMemo(() => bloquesDelHogar(hogar?.bloquesCategoria || null), [hogar?.bloquesCategoria])
  // 🧠 lo que dice la memoria de finalidad de ESTE movimiento (solo lo describe)
  const memoria = useMemo(() => memoriaDelMovimiento(c, dir?.comprobantes || [], hogar?.memoriaFinalidad || {}),
    [c, dir?.comprobantes, hogar?.memoriaFinalidad])
  const procedencia = procedenciaDe(c) || (c.plataforma ? `📱 ${c.plataforma}, según el comprobante` : null)
  const hayBolsa = (esBolsa(c) && !!bolsa && c.tipo === 'transferencia_recibida')
    || (c.tipo !== 'transferencia_recibida' && puedeSalirDeBolsa(c)
        && bolsasAbiertas(dir?.comprobantes || [], { incluir: saleDe(c) }).length > 0)
  const cuentasPropias = [...new Set([c.cuenta_origen_id, c.cuenta_destino_id].filter(Boolean))]
    .map(id => cuentas.find(x => x.id === id)).filter(Boolean)
  // ✓ la confirmación chica después de una edición rápida (sin modales)
  const [aviso, setAviso] = useState(null)
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.consecuencias.length ? 7000 : 3000)
    return () => clearTimeout(t)
  }, [aviso])

  // v2.118.0: ¿la contraparte ya está en la agenda? (evita duplicar al registrar)
  const esRecibida = c.tipo === 'transferencia_recibida'
  const contraparte = esRecibida
    ? { nombre: c.emisor,   alias: c.alias_emisor,   cbu: c.cbu_origen,  cuit: c.cuit_cuil_origen  }
    : { nombre: c.receptor, alias: c.alias_receptor, cbu: c.cbu_destino, cuit: c.cuit_cuil_destino }
  const mostrarRegistro = !servicio && !c.interna && !c.rendimiento && !c.ajuste_saldo
    && !!(contraparte.nombre || '').trim()
  // v2.810.0: con la asociación del movimiento (si la tiene). Lo PARCIAL no
  // está "en tu agenda": se pregunta (`posible`).
  const enAgenda = mostrarRegistro
    ? resolverContraparte({ ...contraparte, entidadId: c.entidad_id, entidadTipo: c.entidad_tipo }, { contactos, comercios })
    : null
  const registro = enAgenda?.requiereConfirmacion ? null : enAgenda
  const posible = enAgenda?.requiereConfirmacion ? enAgenda : null
  const nombreDetectado = normalizarNombreEntidad(c.nombre_detectado || contraparte.nombre)
  // Estado actual del registro (derivado de la agenda viva, se recalcula tras cada acción)
  const actual = registro
    ? { tipo: registro.tipo, id: registro.item.id, nombre: registro.nombre,
        variantes: registro.item.variantes || [], matchPor: registro.matchPor }
    : null
  const [busy, setBusy] = useState(false)
  // ─── v2.836.0: QUIÉN ES LO DICE LA AGENDA, NO EL TIPO DEL MOVIMIENTO ───
  // "Aparece en" decía 👤 Contacto: FERIA por ser una transferencia, con FERIA
  // guardada como 🏪 Comercio. El rol sale de la identidad resuelta.
  const ubicaciones = ubicacionesMovimiento(c, { cuentaOrigen, cuentaDestino, servicio, registro,
                                                 nombreContraparte: contraparte.nombre })
  const rol = c.interna ? null : servicio
    ? { emoji: '🔧', texto: `🔧 Servicio: ${servicio.nombre}${registro ? ` · ${rolDeContraparte(registro, { servicios }).texto}` : ''}` }
    : mostrarRegistro ? rolDeContraparte(registro, { servicios, posible, nombre: contraparte.nombre }) : null
  // del lado de la contraparte: quien manda si entra plata, quien cobra si sale
  const ladoContraparte = esRecibida ? 'emisor' : 'receptor'
  // v2.810.0: "SÍ, ES ESTA" / "NO" desde el detalle: el SÍ aprende el nombre y
  // asocia ESTE movimiento (solo la relación); el NO lo anota en la identidad.
  const responderPosible = async (esEsta) => {
    if (!posible) return
    setBusy(true)
    try {
      const editar = posible.tipo === 'comercio' ? dir.editarComercio : dir.editarContacto
      const cambio = esEsta ? agregarVariante(posible.item, nombreDetectado) : rechazarCoincidencia(posible.item, nombreDetectado)
      if (cambio) await editar(posible.item.id, cambio)
      if (esEsta) await actualizarComprobante(c.id, asociarIdentidad(c, { id: posible.item.id, tipo: posible.tipo }))
      setAviso({ texto: esEsta ? `✓ Asociado a ${posible.nombre}` : `✓ Anotado: no es ${posible.nombre}`, consecuencias: [] })
    } catch (e) { console.error(e); avisar('No pude guardarlo. Probá de nuevo.') }
    finally { setBusy(false) }
  }

  // v2.816.0: 🏷️ "Mostrar como" — elegir con qué nombre se ve este movimiento
  // (el de la ficha, uno reconocido o el del comprobante). Solo cambia el nombre.
  const [mostradoAhora, setMostradoAhora] = useState(null)
  const opcionesNombre = registro ? nombresParaMostrar(
    mostradoAhora ? { ...c, ...mostradoAhora } : c, registro.item) : []
  const mostrarComo = async (nombre) => {
    const cambio = cambioNombreMostrado(mostradoAhora ? { ...c, ...mostradoAhora } : c, nombre)
    if (!cambio) return
    setBusy(true)
    try { await actualizarComprobante(c.id, cambio); setMostradoAhora(m => ({ ...(m || {}), ...cambio })) }
    catch (e) { console.error(e); avisar('No pude cambiar el nombre. Probá de nuevo.') }
    finally { setBusy(false) }
  }

  const crearEntidad = async (tipo) => {
    const datos = {
      nombre:    (contraparte.nombre || '').trim(),
      alias:     (contraparte.alias || '').trim(),
      categoria: c.categoria || 'otro',
    }
    if (tipo === 'comercio') return crearComercio({ ...datos, variantes: [] })
    return crearContacto({ ...datos, cbu: contraparte.cbu || '', cuit: contraparte.cuit || '' })
  }
  const borrarActual = async () => {
    if (!actual) return
    if (actual.tipo === 'comercio') await eliminarComercio(actual.id)
    else                            await eliminarContacto(actual.id)
  }

  // Registrar por primera vez
  const registrar = async (tipo) => {
    setBusy(true)
    try { await crearEntidad(tipo); setAviso({ texto: `✓ Guardado en la Agenda como ${tipo}`, consecuencias: [] }) }
    catch (e) { console.error('No pude registrar:', e); avisar('Error al registrar') }
    finally { setBusy(false) }
  }
  // Cambiar comercio ↔️ contacto (borra el actual y crea el otro tipo)
  const cambiarTipo = async (nuevoTipo) => {
    if (!actual || actual.tipo === nuevoTipo) return
    if (actual.variantes.length > 0 &&
        !await confirmar(`"${actual.nombre}" tiene ${actual.variantes.length} nombre(s) alternativo(s) que se van a perder al cambiarlo a ${nuevoTipo}. ¿Continuar?`)) return
    setBusy(true)
    try {
      await borrarActual(); await crearEntidad(nuevoTipo)
      setAviso({ texto: `✓ Ahora es un ${nuevoTipo} en la Agenda`, consecuencias: ['Cambia en todas las pantallas: es la misma ficha.'] })
    }
    catch (e) { console.error('No pude cambiar:', e); avisar('Error al cambiar') }
    finally { setBusy(false) }
  }
  // v2.526.0: mandarlo al resumen de la tarjeta.
  //
  // Es una decisión del usuario, no una deducción nuestra: un QR que sale de una
  // tarjeta de crédito puede ser el tipo mal cargado (fue con la tarjeta) o la
  // cuenta mal elegida (fue de otro lado). Por eso el botón dice exactamente qué
  // asume, y al lado se ofrece la otra lectura.
  const [arreglando, setArreglando] = useState(false)
  const aplicarArreglo = async () => {
    if (!arreglo) return
    setArreglando(true)
    try {
      await actualizarComprobante(c.id, arreglo.campos)
      setAviso({ texto: '✓ Mandado al resumen de la tarjeta', consecuencias: [] })
    } catch (e) {
      console.error('No pude mandarlo al resumen:', e)
      avisar('No pude corregirlo. Probá de nuevo.')
    } finally { setArreglando(false) }
  }

  // Deshacer: quitar de la agenda
  const quitarRegistro = async () => {
    setBusy(true)
    try { await borrarActual() }
    catch (e) { console.error('No pude deshacer:', e); avisar('Error al deshacer') }
    finally { setBusy(false) }
  }
  // Caso variante: el receptor es un nombre alternativo de un comercio. Quitar
  // SOLO esa variante (no borrar el comercio entero).
  const norm = (s) => (s || '').toString().trim().toUpperCase()
  const quitarVariante = async () => {
    if (!actual) return
    setBusy(true)
    try {
      const restantes = (actual.variantes || []).filter(v => norm(v) !== norm(contraparte.nombre))
      await editarComercio(actual.id, { variantes: restantes })
    } catch (e) { console.error('No pude quitar la variante:', e); avisar('Error al quitar') }
    finally { setBusy(false) }
  }
  const esVariante = actual?.matchPor === 'variante'

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])
  // Fix mobile: bloquear el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])


  // v2.171.0: la categoría se cambia acá mismo, sin pasar por el editor.
  // v2.320.0: y con ella el concepto, el emisor, el receptor y la fecha/hora.
  // Todos comparten el mismo mecanismo: se pinta el cambio al instante
  // (`overrides`), se guarda, y si falla se vuelve a lo que había.

  /**
   * Guarda uno o más campos del comprobante desde esta misma pantalla.
   * Devuelve true si guardó, para que el que llama cierre el editor.
   */
  // v2.679.0: el reparto de una recarga va en la pata que ENTRA, que puede no
  // ser la que tenés abierta (entraste por el cargo de la tarjeta).
  const guardarDestinoRecarga = async (destino) => {
    const entrada = recarga?.ingreso || (recargaSuelta ? c : null)
    if (!entrada?.id) return
    setGuardando('recarga_destino')
    try {
      await actualizarComprobante(entrada.id, { recarga_destino: destino || {} })
      setAviso({ texto: '✓ Reparto guardado', consecuencias: [] })
    } catch (e) {
      console.error('No pude guardar en qué se va la recarga:', e)
      avisar('No pude guardar en qué se va la recarga.')
    } finally { setGuardando(null) }
  }

  const guardarCampos = async (cambios, etiqueta = 'el dato') => {
    const claves = Object.keys(cambios)
    // Nada que hacer si no cambió nada de verdad
    if (claves.every(k => String(cambios[k] ?? '') === String(c[k] ?? ''))) return true
    if (!confirmarEdicion(c.fecha)) return false // v2.100.0: aviso si el mes está cerrado
    const previos = Object.fromEntries(claves.map(k => [k, overrides[k]]))
    setOverrides(o => ({ ...o, ...cambios }))   // optimista
    setGuardando(claves[0])
    try {
      await actualizarComprobante(c.id, cambios) // v2.869.0: si es parte de un ticket, lo del pago va a todas
      onActualizado?.({ ...c, ...cambios })
      // v2.836.0: ✓ qué se guardó y, si importa, qué cambió en el resto (solo se DICE)
      const antes = { ...c, ...overrides }
      const resumenDespues = enTarjetaCredito ? destinoDeLaCompra({ ...antes, ...cambios }, cuentaOrigen) : null
      setAviso({ texto: confirmacionDe(cambios),
                 consecuencias: consecuenciasDelCambio(antes, cambios, {
                   categorias, bloques, grupoDe: (cat) => grupoVisibleDeCategoria(cat, bloques), cuentas, resumenDespues }) })
      if (dir?.recargar) await dir.recargar()
      return true
    } catch (e) {
      console.error(`No pude cambiar ${etiqueta}:`, e)
      setOverrides(o => ({ ...o, ...previos }))  // volver atrás
      avisar(`No pude cambiar ${etiqueta}.`)
      return false
    } finally {
      setGuardando(null)
    }
  }

  const categoriaActual = overrides.categoria ?? (c.categoria || 'otro')
  const categLabel = categorias.find(cat => cat.value === categoriaActual)?.label
  // v2.836.0: el bloque SALE de la categoría; se muestra, no se elige aparte
  const bloqueCat = bloqueDeLaCategoria(categoriaActual,
    { categorias, bloques, grupoDe: (cat) => grupoVisibleDeCategoria(cat, bloques) }).bloque
  const guardandoCat = guardando === 'categoria'

  const cambiarCategoria = async (valor) => {
    if (!valor || valor === categoriaActual) return
    await guardarCampos({ categoria: valor }, 'la categoría')
  }

  // v2.659.0: corregir el monto y la finalidad sin abrir el editor completo.
  const [editandoMonto, setEditandoMonto] = useState(false)
  const [pedidoReparto, setPedidoReparto] = useState(0)   // v2.890.0: el ✏️ del monto de un ticket abre el reparto
  const [montoTxt, setMontoTxt] = useState('')

  const aceptarMonto = async () => {
    const n = Number(montoTxt)
    // ⚠️ Un monto vacío, cero o negativo no se guarda: dejaría el movimiento
    // sin plata y los saldos sin poder calcularse. Se cierra sin tocar nada.
    if (!(n > 0)) { setEditandoMonto(false); return }
    const ok = await guardarCampos({ monto: n }, 'el monto')
    if (ok) setEditandoMonto(false)
  }

  const cambiarFinalidad = async (valor) => {
    if (valor === (c.finalidad || '')) return
    await guardarCampos({ finalidad: valor }, 'la finalidad')
  }  // v2.836.0: el comportamiento (único / recurrente / periódico), desde su chip
  const cambiarComportamiento = async (valor) => {
    if (valor === normalizarRecurrencia(c.recurrencia)) return
    await guardarCampos({ recurrencia: valor || null }, 'el comportamiento')
  }


  const cuotaCalc  = calcularCuota(c.monto, c.cuotas)
  const efectivo   = esEfectivo(c.tipo)

  // v2.55.3: fecha de izquierda a derecha (DD/MM/AAAA) y header con color por tipo
  const fechaAr = (str) => {
    const [y, m, d] = String(str || '').split('-')
    return (y && m && d) ? `${d}/${m}/${y}` : str
  }
  const esIngreso = c.tipo === 'transferencia_recibida'
  // v2.609.0: si nadie la eligió, qué dice el diccionario de lo ya clasificado
  const sugerida = claseSugerida(c, diccClases)
  const headerGrad = c.interna
    ? 'from-blue-500 to-blue-600'
    : esIngreso ? 'from-emerald-500 to-emerald-600' : 'from-rose-500 to-rose-600'

  // v2.838.0: comercio o contacto se decide AHÍ, junto al nombre (la Agenda sigue mandando)
  const otroTipo = actual?.tipo === 'comercio' ? 'contacto' : 'comercio'
  const lineaRol = rol ? (
    <div className="mt-1 space-y-1" data-rol-contraparte-caja>
      <p className={`text-nota ${rol.enAgenda === false ? 'text-gray-500' : 'text-gray-600'}`} data-rol-contraparte>
        {rol.texto}
      </p>
      {actual && !esVariante && !servicio && (
        <button type="button" onClick={() => cambiarTipo(otroTipo)} disabled={busy} data-cambiar-tipo
                className="px-2.5 py-2 rounded-full text-nota font-semibold bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 disabled:opacity-50">
          {otroTipo === 'contacto' ? '👤 Es un contacto' : '🏪 Es un comercio'}
        </button>
      )}
      {!actual && !posible && rol.enAgenda === false && (
        <div className="flex flex-wrap gap-1.5" data-registrar-contraparte>
          <button type="button" onClick={() => registrar('comercio')} disabled={busy}
                  className="px-2.5 py-2 rounded-full text-nota font-semibold bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 disabled:opacity-50">🏪 Es un comercio</button>
          <button type="button" onClick={() => registrar('contacto')} disabled={busy}
                  className="px-2.5 py-2 rounded-full text-nota font-semibold bg-white text-gray-700 border border-gray-200 hover:bg-gray-50 disabled:opacity-50">👤 Es un contacto</button>
        </div>
      )}
    </div>
  ) : null

  // v2.889.0: copiar reemplaza la ficha (elegir el día → editar la copia);
  // cancelar vuelve a la ficha, terminar la cierra
  if (copiando) return <CopiarDesdeLaFicha comp={c} onCancelar={() => setCopiando(false)} onListo={onClose} />
  const cuentaSeguir = cuentaParaSeguir(c, cuentas)

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      {/* v2.836.0: LA FICHA DEL MOVIMIENTO, por orden de importancia: qué es y
          cuánto (encabezado) → resumen → de dónde / a dónde → concepto → lo
          que depende del caso → relaciones y datos técnicos, plegados. */}
      <div className="w-full sm:max-w-xl lg:max-w-4xl bg-gray-50 rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto animate-slide-up"
           style={{ maxHeight: '92dvh' }} data-ficha-movimiento>
        {/* v2.55.3: header con color según el tipo — verde ingreso, rojo egreso, azul interno */}
        <div className={`sticky top-0 text-white bg-gradient-to-br ${headerGrad} px-5 py-4 z-10`}>
          <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-aux opacity-80">
              {c.interna && '🔄 '}{labelTipoComprobante(c, cuentas)}
            </p>
            {/* ⚠️ v2.659.0: EL MONTO SE CORRIGE DESDE ACÁ.
                "Estaría bueno que se pueda modificar desde ahí el monto si
                vemos que está mal cargado."
                Un importe mal leído por la IA o mal tipeado obligaba a abrir el
                editor completo — seis campos para tocar uno. Pasa por
                `guardarCampos`, igual que la categoría: mismo guardado
                optimista, mismo aviso si el mes está cerrado, misma vuelta
                atrás si falla. */}
            {/* v2.890.0: en un ticket el TOTAL va abajo, a lo ancho (ver TotalDelTicket) */}
            {division?.cuantas > 1 ? null : editandoMonto ? (
              <div className="flex items-center gap-1.5 mt-0.5">
                <input type="number" step="0.01" min="0" autoFocus
                       className="text-2xl font-bold bg-white/20 rounded-lg px-2 py-1 w-44 outline-none"
                       value={montoTxt}
                       onChange={(e) => setMontoTxt(e.target.value)}
                       onKeyDown={(e) => {
                         if (e.key === 'Enter') aceptarMonto()
                         if (e.key === 'Escape') setEditandoMonto(false)
                       }} />
                <button onClick={aceptarMonto} disabled={guardando === 'monto'}
                        title="Guardar el monto"
                        className="px-2 py-2 rounded-lg bg-white/25 hover:bg-white/40 transition-colors">✓</button>
                <button onClick={() => setEditandoMonto(false)}
                        title="Cancelar"
                        className="px-2 py-2 rounded-lg bg-white/15 hover:bg-white/30 transition-colors">✕</button>
              </div>
            ) : (
              <button onClick={() => { setMontoTxt(String(c.monto ?? '')); setEditandoMonto(true) }}
                      title="Tocá para corregir el monto"
                      className="text-2xl font-bold mt-0.5 flex items-center gap-1.5 hover:bg-white/15 rounded-lg px-1 -mx-1 transition-colors">
                {guardando === 'monto' ? '⏳ Guardando…'
                  : <>{esIngreso ? '+' : '-'}{formatMonto(c.monto, c.moneda)}
                      <span className="text-aux opacity-60">✏️</span></>}
              </button>
            )}
            <p className="text-aux opacity-90 font-medium mt-0.5" data-cuando>
              📅 {fechaAr(val('fecha'))}{val('hora') ? ` · ${val('hora')}` : ''}
            </p>
            {cuotaCalc && (
              <p className="text-aux opacity-90 font-medium mt-0.5">
                ▭ {cuotaCalc.cuotas} cuotas de {formatMonto(cuotaCalc.montoPorCuota, c.moneda)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1">
            {/* v2.532.0: guardados con su handler. Sin
                handler estos botones se dibujaban igual y no hacían NADA: hay
                seis pantallas que abren este modal sin pasar `onEditar` ni
                `onEliminar`. Un botón muerto es peor que un botón que no está. */}
            {onEditar && (
            <button onClick={onEditar} className="p-2.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors" title="Editar">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
            )}
            {/* v2.889.0: copiar va donde se puede editar — la acción es de la ficha */}
            {onEditar && (
              <button onClick={() => setCopiando(true)} className="p-2.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors" title="Copiar en uno nuevo">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
            )}
            {onEliminar && (
            <button onClick={() => onEliminar(c)} className="p-2.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors" title="Eliminar">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
            )}
            <button onClick={onClose} title="Cerrar" className="p-2.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          </div>
          {/* v2.890.0: el total del ticket va a lo ancho, debajo de los botones: al
              lado de los cuatro no entra en un teléfono (lo midió anchos.mjs) */}
          {division?.cuantas > 1 && (
            <div className="mt-2">
              <TotalDelTicket c={c} division={division} categorias={categorias} esIngreso={esIngreso}
                              onEditar={() => setPedidoReparto(n => n + 1)} />
            </div>
          )}
        </div>

        <div className="p-3 sm:p-4 grid gap-3 lg:grid-cols-2 items-start" data-ficha-simple={fichaCorta || undefined}>
          {/* v2.915.0: 🔎 qué pasó en la cuenta después de este ingreso. Es de la
              ficha: toda pantalla que la abre lo tiene. Solo lee. */}
          {cuentaSeguir && (
            <button type="button" onClick={() => setSiguiendo(true)} data-seguir-la-plata
                    className="lg:col-span-2 w-full flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-left">
              <span className="text-aux font-semibold text-blue-900">🔎 Seguir la plata: qué pasó después en {cuentaSeguir.nombre}</span>
              <span className="text-aux text-blue-800" aria-hidden="true">›</span>
            </button>
          )}
          {/* ─── 📌 RESUMEN: lo que más se corrige, con un toque ─── */}
          <SeccionFicha id="resumen" titulo="📌 Resumen">
          <div className="flex flex-wrap gap-2">
            {/* v2.320.0: la fecha y la hora se corrigen desde acá. Es el error
                más común al cargar tarde un movimiento y antes obligaba a
                abrir el editor completo. */}
            <button onClick={() => setEditando(e => e === 'fecha' ? null : 'fecha')}
                    title="Tocá para corregir la fecha y la hora"
                    className={`badge bg-blue-50 text-blue-700 text-aux font-semibold transition-shadow hover:ring-2 hover:ring-blue-300 ${
                      guardando === 'fecha' ? 'opacity-60' : ''
                    }`}>
              {guardando === 'fecha'
                ? '⏳ Guardando…'
                : <>📅 {fechaAr(val('fecha'))} {val('hora') && `· ${val('hora')} hs`}<span className="ml-1 opacity-50">✏️</span></>}
            </button>
            {/* v2.171.0: la categoría es un desplegable, no un cartelito muerto.
                El <select> va transparente encima del chip: se mantiene el
                aspecto y en el celular abre el selector nativo. */}
            <label className={`badge bg-amber-50 text-amber-700 text-aux font-semibold relative cursor-pointer transition-shadow hover:ring-2 hover:ring-amber-300 ${
                     guardandoCat ? 'opacity-60' : ''
                   }`}
                   title="Tocá para cambiar la categoría">
              {guardandoCat ? '⏳ Guardando…' : (categLabel || '🏷️ Sin categoría')}
              <span className="ml-1 opacity-50">▾</span>
              {/* v2.266.0: compacta — va transparente encima del chip, así que
                  tiene que ser un solo control. Las opciones igual vienen
                  agrupadas por bloque. */}
              <SelectCategoria value={categoriaActual} disabled={guardandoCat} compacta
                               onChange={cambiarCategoria}
                               className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                               ariaLabel="Categoría del movimiento" />
            </label>
            {/* ─── v2.546.0: LAS TRES DIMENSIONES, EN TRES SELLOS ───
                "Con pocas etiquetas el usuario tiene que entender rápido qué es
                el gasto y qué impacto tiene."
                La categoría ya está arriba (qué compré); acá van PARA QUÉ fue y
                SI SE REPITE, que son las otras dos preguntas y hasta ahora solo
                se veían abriendo el editor. */}
            {/* ⚠️ v2.659.0: LA FINALIDAD TAMBIÉN SE CAMBIA DESDE ACÁ.
                Era un sello de solo lectura: se veía para qué fue, pero
                corregirlo pedía abrir el editor. Mismo control transparente
                sobre el chip que usa la categoría desde la v2.266.0.
                ⚠️ Solo se ofrece si el movimiento PIDE finalidad: a un pago de
                resumen o a una recarga no se les pregunta para qué fueron
                —no son un gasto— y lo que se eligiera ahí ensuciaría los topes
                y los informes (ver `utils/naturaleza.js`). */}
            {!FICHA_SIMPLE && pideFinalidad(c) && (
              <label className={`badge bg-gray-100 text-gray-700 text-aux font-semibold relative cursor-pointer transition-shadow hover:ring-2 hover:ring-gray-300 ${
                       guardando === 'finalidad' ? 'opacity-60' : ''}`}
                     title={c.finalidad ? finalidadInfo(c.finalidad)?.ayuda : 'Tocá para elegir para qué fue'}>
                {guardando === 'finalidad' ? '⏳ Guardando…'
                  : (c.finalidad && finalidadInfo(c.finalidad)
                      ? labelFinalidad(c.finalidad) : '🎯 Sin finalidad')}
                <span className="ml-1 opacity-50">▾</span>
                <select value={c.finalidad || ''} disabled={guardando === 'finalidad'}
                        onChange={(e) => cambiarFinalidad(e.target.value)}
                        aria-label="Para qué fue este movimiento"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
                  <option value="">— Sin finalidad —</option>
                  {FINALIDADES.map(f => (
                    <option key={f.id} value={f.id}>{f.emoji} {f.label}</option>
                  ))}
                </select>
              </label>
            )}
            {/* v2.930.0: 🍽️ la ocasión, para ponerla o corregirla después de cargar
                (solo en las categorías que la llevan; escribe SOLO la ocasión) */}
            {!FICHA_SIMPLE && pideFinalidad(c) && !c.interna && (
              <ChipOcasion categoria={categoriaActual} valor={overrides.ocasion !== undefined ? overrides.ocasion : c.ocasion}
                           guardando={guardando === 'ocasion'}
                           onCambiar={(v) => guardarCampos(camposAlConfirmar(v), 'la ocasión')} />
            )}
            {/* v2.836.0: el comportamiento también se cambia desde el chip.
                Las opciones van SIN emoji: el sello es el que dice "🔄 Recurrente". */}
            {!FICHA_SIMPLE && (pideFinalidad(c) || recurrenciaInfo(c.recurrencia)) && (
              <label className={`badge bg-gray-100 text-gray-700 text-aux font-semibold relative cursor-pointer transition-shadow hover:ring-2 hover:ring-gray-300 ${
                       guardando === 'recurrencia' ? 'opacity-60' : ''}`}
                     title={recurrenciaInfo(c.recurrencia)?.ayuda || 'Tocá para decir si se repite'}>
                {guardando === 'recurrencia' ? '⏳ Guardando…'
                  : recurrenciaInfo(c.recurrencia) ? labelRecurrencia(c.recurrencia) : '🔁 ¿Se repite?'}
                <span className="ml-1 opacity-50">▾</span>
                <select value={normalizarRecurrencia(c.recurrencia)} disabled={guardando === 'recurrencia'}
                        onChange={(e) => cambiarComportamiento(e.target.value)}
                        aria-label="Comportamiento del movimiento"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
                  <option value="">— Sin definir —</option>
                  {RECURRENCIAS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </label>
            )}
            {c.debito_automatico && (
              <span className="badge bg-teal-50 text-teal-700 text-aux font-semibold"
                    title="Sale solo de la cuenta, sin que nadie lo apruebe">🏦 Débito automático</span>
            )}
            {/* v2.670.0: el sello dice QUÉ es — "Interna" en un pago de tarjeta confundía */}
            {c.interna && <span className="badge bg-blue-50 text-blue-700 text-aux font-semibold"
                                title={selloDeInterna(c).title}>{selloDeInterna(c).texto}</span>}
            {/* ⚠️ v2.653.0: DE QUIÉN ES. Esta es la pantalla del "de dónde sale
                este dato", y la marca de la v2.556.0 no se dibujaba acá: se
                venía a ver si había quedado puesta y no decía nada. */}
            {esDeTercero(c) && (
              <span className="badge bg-indigo-50 text-indigo-700 text-aux font-semibold"
                    title={terceroDe(c)
                      ? `Lo pagaste vos pero es de ${terceroDe(c)}: te lo devuelve. NO cuenta como gasto tuyo (en la tarjeta suma igual, porque el banco te lo cobra a vos).`
                      : 'Lo pagaste vos pero es de otra persona: te lo devuelve. NO cuenta como gasto tuyo (en la tarjeta suma igual, porque el banco te lo cobra a vos).'}>
                👤 {labelTercero(c)}
              </span>
            )}
            {!FICHA_SIMPLE && c.creadoPorInfo && (
              <span className="badge bg-gray-100 text-gray-600 text-aux flex items-center gap-1">
                <img src={c.creadoPorInfo.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(c.creadoPorInfo.nombre)}&background=7c3aed&color=fff`}
                     alt="" className="w-3 h-3 rounded-full" />
                {c.creadoPorInfo.nombre}
              </span>
            )}
          </div>
          {!fichaCorta && bloqueCat && (
            <p className="text-nota text-gray-500" data-bloque-categoria>
              {/* v2.837.0: "Sin agrupar" es el cajón de las categorías sin bloque: se dice así */}
              {bloqueCat.id === 'otros'
                ? <>🗂️ {categLabel || 'Esta categoría'} no está en ningún bloque · se asigna en ⚙️ Admin → 🏷️ Categorías</>
                : <>🗂️ {bloqueCat.icono} {bloqueCat.nombre} → {categLabel || 'Sin categoría'}</>}
            </p>
          )}
          {memoria && (
            <p data-memoria-finalidad={memoria.tipo}
               className={`text-nota ${memoria.tipo === 'distinta' ? 'text-gray-600' : 'text-blue-700'}`}>
              {memoria.texto}
            </p>
          )}

          {/* v2.320.0: panel de fecha/hora, abierto desde el chip de arriba */}
          {editando === 'fecha' && (
            <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
              <p className="text-aux font-semibold text-blue-800 mb-2">📅 Corregir fecha y hora</p>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <div>
                  <label className="text-aux text-gray-500">Fecha</label>
                  <input type="date" className="input text-cuerpo py-1.5" defaultValue={val('fecha')}
                         onChange={(e) => setOverrides(o => ({ ...o, _fechaTmp: e.target.value }))} />
                </div>
                <div>
                  <label className="text-aux text-gray-500">Hora</label>
                  <input type="time" className="input text-cuerpo py-1.5" defaultValue={val('hora')}
                         onChange={(e) => setOverrides(o => ({ ...o, _horaTmp: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-2 mt-2">
                <button onClick={async () => {
                          const f = overrides._fechaTmp ?? val('fecha')
                          const h = overrides._horaTmp  ?? val('hora')
                          if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) { avisar('Poné una fecha válida.'); return }
                          // v2.836.0: solo lo que cambió (la hora sola no reescribe la fecha)
                          const cambios = {}
                          if (f !== val('fecha')) cambios.fecha = f
                          if ((h || '') !== (val('hora') || '')) cambios.hora = h
                          const ok = Object.keys(cambios).length ? await guardarCampos(cambios, 'la fecha') : true
                          setOverrides(o => { const n = { ...o }; delete n._fechaTmp; delete n._horaTmp; return n })
                          if (ok) setEditando(null)
                        }}
                        disabled={guardando === 'fecha'}
                        className="btn-primary text-aux py-2 px-3 disabled:opacity-50">
                  {guardando === 'fecha' ? 'Guardando…' : 'Guardar'}
                </button>
                <button onClick={() => {
                          setOverrides(o => { const n = { ...o }; delete n._fechaTmp; delete n._horaTmp; return n })
                          setEditando(null)
                        }}
                        className="btn-secondary text-aux py-2 px-3">Cancelar</button>
              </div>
              <p className="text-aux text-gray-500 mt-1.5 leading-relaxed">
                Cambiar la fecha mueve el movimiento de día — y de mes, si cruzás el corte.
              </p>
            </div>
          )}

          {/* ¿Cuenta como gasto? La alerta va junto a la categoría que afecta. */}
            {!fichaCorta && avisoNaturaleza && (
              <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-100" data-alerta="naturaleza">
                <p className="text-aux font-semibold text-blue-800">{avisoNaturaleza.titulo}</p>
                <p className="text-aux text-gray-600 leading-relaxed mt-0.5">{avisoNaturaleza.detalle}</p>
                <p className="text-aux text-gray-600 leading-relaxed mt-1">{avisoNaturaleza.pierde}</p>
              </div>
            )}
          </SeccionFicha>

          {/* ─── 👥 DE DÓNDE / A DÓNDE: el sentido de la plata ─── */}
          {fichaCorta && (
            <SeccionFicha id="comercio" titulo="🏪 Comercio">
              {editando === 'receptor' ? (
                <TextoEditable valor={val('receptor')} guardando={guardando === 'receptor'} placeholder="Dónde compraste"
                               onGuardar={async (v) => {
                                 if (v === null) { setEditando(null); return }
                                 if (await guardarCampos({ receptor: v }, 'el comercio')) setEditando(null)
                               }} />
              ) : (
                <p className="text-cuerpo font-semibold text-gray-900 flex items-center gap-1 [overflow-wrap:anywhere]">
                  <span>{val('receptor') || 'Sin nombre'}</span>
                  <BotonEditar onClick={() => setEditando('receptor')} titulo="Editar el comercio" />
                </p>
              )}
              {editando === 'concepto' ? (
                <TextoEditable valor={val('concepto')} guardando={guardando === 'concepto'} placeholder="Qué compraste (opcional)"
                               onGuardar={async (v) => {
                                 if (v === null) { setEditando(null); return }
                                 if (await guardarCampos({ concepto: v }, 'la descripción')) setEditando(null)
                               }} />
              ) : val('concepto') ? (
                <p className="text-aux text-gray-700 flex items-center gap-1">
                  <span>{val('concepto')}</span>
                  <BotonEditar onClick={() => setEditando('concepto')} titulo="Editar la descripción" />
                </p>
              ) : (
                <button onClick={() => setEditando('concepto')} className="text-aux text-brand-700 py-2" data-agregar-descripcion>
                  ✏️ Agregar descripción
                </button>
              )}
            </SeccionFicha>
          )}
          {!fichaCorta && (
          <SeccionFicha id="partes" titulo={c.interna ? '🔄 De qué cuenta a qué cuenta' : '👥 De dónde / A dónde'}>
          <div className={`grid ${efectivo ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'} gap-3 p-3 rounded-xl [overflow-wrap:anywhere] [&_.truncate]:whitespace-normal [&_.truncate]:overflow-visible ${
            c.interna ? 'bg-blue-50/60' : esIngreso ? 'bg-emerald-50/60' : 'bg-rose-50/50'
          }`}>
            {!efectivo && (
              <div>
                <p className="text-aux text-gray-500 mb-0.5 flex items-center gap-1">
                  {c.interna ? 'Cuenta origen' : 'Emisor / Quien paga'}
                  {editando !== 'emisor' && <BotonEditar onClick={() => setEditando('emisor')} titulo="Editar quién paga" />}
                </p>
                {/* v2.330.0: y la CUENTA de la que salió */}
                {editando === 'cuenta_origen' ? (
                  <CuentaEditable valor={val('cuenta_origen_id', null)} cuentas={cuentas}
                                  guardando={guardando === 'cuenta_origen_id'}
                                  onGuardar={async (v) => {
                                    if (v === undefined) { setEditando(null); return }
                                    // v2.529.0: la cuenta y sus datos derivados
                                    // son UNA cosa. Cambiando solo el id, el
                                    // movimiento quedaba diciendo "NACION VISA"
                                    // arriba y "NARANJA COMUN" abajo.
                                    const cambios = camposAlCambiarCuenta(
                                      c, cuentas.find(x => x.id === v) || null, cuentaOrigen)
                                    if (await guardarCampos(cambios, 'la cuenta de origen')) setEditando(null)
                                  }} />
                ) : editando === 'emisor' ? (
                  <TextoEditable valor={val('emisor')} guardando={guardando === 'emisor'}
                                 placeholder="Quién paga"
                                 onGuardar={async (v) => {
                                   if (v === null) { setEditando(null); return }
                                   if (await guardarCampos({ emisor: v }, 'el emisor')) setEditando(null)
                                 }} />
                ) : cuentaOrigen ? (
                  <>
                    <p className="text-cuerpo font-medium text-gray-800 flex items-center gap-1">
                      <span>{iconoDeCuenta(cuentaOrigen)}</span>
                      <span>{cuentaOrigen.nombre}</span>
                      <BotonEditar onClick={() => setEditando('cuenta_origen')} titulo="Cambiar la cuenta de origen" />
                    </p>
                    {val('emisor') && norm(val('emisor')) !== norm(cuentaOrigen.nombre) && (
                      <div className="mt-1">
                        <NombreConAlias
                          nombre={val('emisor')}
                          aliasComprobante={c.alias_emisor}
                          aliasAgenda={buscarAliasEnAgenda(c.emisor, [contactos, comercios])}
                        />
                      </div>
                    )}
                    {c.id && <div><IrAlMovimiento cuenta={cuentaOrigen} onIr={setCuentaVista} atras /></div>}
                  </>
                ) : (
                  <NombreConAlias
                    nombre={val('emisor')}
                    aliasComprobante={c.alias_emisor}
                    aliasAgenda={buscarAliasEnAgenda(c.emisor, [contactos, comercios])}
                  />
                )}
                {ladoContraparte === 'emisor' && lineaRol}
              </div>
            )}
            {!efectivo && <span className="self-center text-titulo text-gray-500" aria-hidden>→</span>}
            <div>
              <p className="text-aux text-gray-500 mb-0.5 flex items-center gap-1">
                {efectivo ? 'Lugar de pago' : c.interna ? 'Cuenta destino' : 'Receptor / Quien cobra'}
                {editando !== 'receptor' && <BotonEditar onClick={() => setEditando('receptor')} titulo="Editar quién cobra" />}
              </p>
              {editando === 'cuenta_destino' ? (
                <CuentaEditable valor={val('cuenta_destino_id', null)} cuentas={cuentas}
                                guardando={guardando === 'cuenta_destino_id'}
                                onGuardar={async (v) => {
                                  if (v === undefined) { setEditando(null); return }
                                  if (await guardarCampos({ cuenta_destino_id: v }, 'la cuenta de destino')) setEditando(null)
                                }} />
              ) : editando === 'receptor' ? (
                <TextoEditable valor={val('receptor')} guardando={guardando === 'receptor'}
                               placeholder={efectivo ? 'Dónde pagaste' : 'Quién cobra'}
                               onGuardar={async (v) => {
                                 if (v === null) { setEditando(null); return }
                                 if (await guardarCampos({ receptor: v }, 'el receptor')) setEditando(null)
                               }} />
              ) : cuentaDestino ? (
                <>
                  <p className="text-cuerpo font-medium text-gray-800 flex items-center gap-1">
                    <span>{iconoDeCuenta(cuentaDestino)}</span>
                    <span>{cuentaDestino.nombre}</span>
                    <BotonEditar onClick={() => setEditando('cuenta_destino')} titulo="Cambiar la cuenta de destino" />
                  </p>
                  {val('receptor') && norm(val('receptor')) !== norm(cuentaDestino.nombre) && (
                    <div className="mt-1">
                      <NombreConAlias
                        nombre={val('receptor')}
                        aliasComprobante={c.alias_receptor}
                        aliasAgenda={buscarAliasEnAgenda(c.receptor, [comercios, contactos])}
                      />
                    </div>
                  )}
                  {c.id && <div><IrAlMovimiento cuenta={cuentaDestino} onIr={setCuentaVista} /></div>}
                </>
              ) : (
                <NombreConAlias
                  nombre={val('receptor')}
                  aliasComprobante={c.alias_receptor}
                  aliasAgenda={buscarAliasEnAgenda(c.receptor, [comercios, contactos])}
                />
              )}
              {ladoContraparte === 'receptor' && lineaRol}
            </div>
          </div>

          {/* v2.810.0: lo parecido se PREGUNTA, nunca se asocia solo */}
          {posible && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5" data-identidad="posible">
              <p className="text-aux text-amber-800">
                🟡 POSIBLE COINCIDENCIA: ¿«{nombreDetectado}» es <strong>{posible.nombre}</strong>?
              </p>
              <div className="flex gap-1.5">
                <button onClick={() => responderPosible(true)} disabled={busy}
                        className="px-3 py-2 rounded-full text-aux font-semibold bg-emerald-600 text-white disabled:opacity-50">SÍ, ES ESTA</button>
                <button onClick={() => responderPosible(false)} disabled={busy}
                        className="px-3 py-2 rounded-full text-aux font-semibold bg-white text-gray-600 border border-gray-200 disabled:opacity-50">NO</button>
              </div>
            </div>
          )}

          {/* La cuenta o la forma de pago no cierran: se avisa junto a la cuenta */}
            {incoherencia && (
              <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200" data-alerta="coherencia">
                <p className="text-aux font-semibold text-amber-800">
                  ⚠️ {incoherencia.problema.icono} {incoherencia.problema.titulo}
                </p>
                <p className="text-aux text-gray-600 leading-relaxed mt-0.5">{incoherencia.detalle}</p>
                <p className="text-aux text-gray-600 leading-relaxed mt-1">{incoherencia.problema.pierde}</p>
                {arreglo ? (
                  <div className="mt-1.5">
                    <button onClick={aplicarArreglo} disabled={arreglando}
                            className="px-2.5 py-2 rounded-full text-aux font-semibold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50">
                      {arreglando ? 'Corrigiendo…' : '💳 Sí, fue con la tarjeta — mandalo al resumen'}
                    </button>
                    <p className="text-nota text-gray-500 leading-relaxed mt-1">
                      {arreglo.texto}. Si en realidad se pagó desde otra cuenta, no toques esto:
                      cambiá la cuenta con el ✏️ de arriba.
                    </p>
                  </div>
                ) : (
                  <p className="text-nota text-gray-500 leading-relaxed mt-1">
                    Esto se corrige a mano con ✏️ Editar: solo vos sabés si lo que está mal es
                    la cuenta o la forma de pago.
                  </p>
                )}
              </div>
            )}

          {/* v2.321.0: en una venta de dólares la plata no se movió sola entre
              tus cuentas: alguien se llevó los dólares y puso los pesos. Sin
              decir quién, el movimiento se lee como "me transferí a mí mismo",
              que es justo lo que no pasó. */}
          {c.contraparte && (
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl">
              <p className="text-aux text-emerald-700 mb-0.5">🤝 Venta de dólares</p>
              <p className="text-cuerpo text-gray-800 font-medium">
                Le vendiste a <strong>{c.contraparte}</strong>
                {c.precio_dolar > 0 && <> a <strong>{formatMonto(c.precio_dolar)}</strong> cada uno</>}
              </p>
              <p className="text-aux text-gray-600 mt-0.5">
                Salieron {formatMonto(c.monto, c.moneda)} de tu cuenta en dólares y entraron{' '}
                {c.monto_destino ? formatMonto(c.monto_destino) : 'los pesos'} de parte de {c.contraparte}.
              </p>
            </div>
          )}
          </SeccionFicha>
          )}

          {/* ─── 📝 CONCEPTO ─── */}
          {!fichaCorta && (
          <SeccionFicha id="concepto" titulo="📝 Concepto" ancho>
          <div>
            <p className="text-aux text-gray-500 mb-0.5 flex items-center gap-1">
              Qué fue
              {editando !== 'concepto' && (
                <BotonEditar onClick={() => setEditando('concepto')}
                             titulo={val('concepto') ? 'Editar el concepto' : 'Agregar un concepto'} />
              )}
            </p>
            {editando === 'concepto' ? (
              <TextoEditable valor={val('concepto')} guardando={guardando === 'concepto'}
                             placeholder="Ej: facturas, regalo de cumple, nafta del auto…"
                             onGuardar={async (v) => {
                               if (v === null) { setEditando(null); return }
                               if (await guardarCampos({ concepto: v }, 'el concepto')) setEditando(null)
                             }} />
            ) : val('concepto') ? (
              <p className="text-cuerpo text-gray-800 font-medium">{val('concepto')}</p>
            ) : (
              <button onClick={() => setEditando('concepto')}
                      className="text-cuerpo text-gray-500 italic hover:text-gray-700 py-2">
                Sin concepto — tocá para agregar uno
              </button>
            )}
          </div>
          {c.notas && (
            <div>
              <p className="text-nota text-gray-500">Notas</p>
              <p className="text-aux text-gray-700 whitespace-pre-line">{c.notas}</p>
            </div>
          )}
          </SeccionFicha>
          )}

          {/* ─── 💼 TIPO DE INGRESO ─── */}
          {esIngreso && !c.interna && !c.recarga_id && onClasificar && (
            <SeccionFicha id="ingreso" titulo="💼 Tipo de ingreso" ancho>
            <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl">
              <p className="text-aux text-emerald-700 font-medium mb-2">¿Qué tipo de ingreso es?</p>
              {/* ⚠️ v2.609.0: el ✓ de "Genuino" era una mentira cuando nadie lo
                  había elegido. `clase_ingreso || 'genuino'` hacía que un
                  movimiento sin clasificar se viera idéntico a uno que vos sí
                  marcaste — y "Genuino" es el número que la app usa como tu
                  ingreso real. Ahora se distingue: elegido, deducido, o nada. */}
              <div className="flex flex-wrap gap-1.5">
                {clases.filter(cl => cl.key !== 'recarga').map(cl => {
                  const activo = claseDeIngreso(c, diccClases) === cl.key
                  return (
                    <button key={cl.key} onClick={() => onClasificar(c, cl.key)}
                            title={cl.desc}
                            className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                              activo ? 'bg-emerald-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-emerald-400'
                            }`}>
                      {activo ? '✓ ' : ''}{cl.label}
                    </button>
                  )
                })}
                {onNuevaClase && (
                  <button onClick={() => onNuevaClase(c)}
                          className="px-2.5 py-2 rounded-full text-aux font-medium bg-white text-brand-600 border border-dashed border-brand-300 hover:bg-brand-50">
                    ➕ Nuevo tipo
                  </button>
                )}
              </div>
              {/* v2.676.0: la recarga va APARTE de los tipos de ingreso: no es uno
                  más, es lo contrario — plata que no ganaste. Sigue pudiendo
                  elegirse para una recarga cargada a mano como transferencia. */}
              {clases.some(cl => cl.key === 'recarga') && (() => {
                const activo = claseDeIngreso(c, diccClases) === 'recarga'
                return (
                  <div className="mt-2 pt-2 border-t border-emerald-100">
                    <p className="text-nota text-gray-500 mb-1">🔄 ¿No es un ingreso?</p>
                    <button onClick={() => onClasificar(c, 'recarga')}
                            title={TEXTO_RECARGA}
                            className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                              activo ? 'bg-amber-600 text-white' : 'bg-white text-amber-800 border border-amber-300 hover:border-amber-500'}`}>
                      {activo ? '✓ ' : ''}💳 Es una recarga con tarjeta
                    </button>
                  </div>
                )
              })()}
              {/* De dónde salió la clase que está marcada. Un dato deducido
                  que no se explica no se puede corregir cuando se equivoca. */}
              {sugerida ? (
                <p className="text-aux text-blue-700 mt-1.5">
                  🧠 Deducido: {sugerida.porque}. Tocá otro para cambiarlo.
                </p>
              ) : !claseElegida(c) && !c.recarga_id ? (
                <p className="text-aux text-amber-700 mt-1.5">
                  ⚠️ Nadie lo clasificó todavía, así que cuenta como <strong>Genuino</strong> —
                  o sea, como ingreso tuyo. Si no lo es, elegí cuál.
                </p>
              ) : (
                <p className="text-aux text-gray-500 mt-1.5">El "Genuino" es tu ingreso real; el resto se separa en el desglose de Recibidos.</p>
              )}
            </div>
            </SeccionFicha>
          )}

          {/* ─── 💳 TARJETA ─── */}
          {enTarjetaCredito && (
            <SeccionFicha id="tarjeta" titulo="💳 Tarjeta" ancho tono={destinoTarjeta?.enNinguno ? 'aviso' : 'neutro'}>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-aux text-gray-700" data-datos-tarjeta>
                <span>{iconoDeCuenta(cuentaOrigen)} <strong>{cuentaOrigen.nombre}</strong></span>
                {destinoTarjeta && !destinoTarjeta.enNinguno && (
                  <span>📅 Resumen de <strong className="capitalize">{mesLabel(destinoTarjeta.mes)}</strong></span>
                )}
                <span>{cuotaCalc ? `▭ ${cuotaCalc.cuotas} cuotas de ${formatMonto(cuotaCalc.montoPorCuota, c.moneda)}` : '1 pago'}</span>
                {Number(cuentaOrigen.limite) > 0 && <span>Límite {formatMonto(Number(cuentaOrigen.limite), cuentaOrigen.moneda || 'ARS')}</span>}
              </div>
            {destinoTarjeta && (
              <div className="mt-2 pt-2 border-t border-gray-200/70">
                {destinoTarjeta.enNinguno && (
                  <>
                    <p className="text-aux font-semibold text-amber-800">
                      ⚠️ No aparece en ningún resumen
                    </p>
                    <p className="text-aux text-gray-600 leading-relaxed mt-0.5">
                      {destinoTarjeta.motivo}
                    </p>
                    <button onClick={() => guardarCampos({ cuotas_pagas: 0 }, 'las cuotas pagas')}
                            disabled={guardando === 'cuotas_pagas'}
                            className="mt-1.5 px-2.5 py-2 rounded-full text-aux font-semibold
                                       bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50">
                      {guardando === 'cuotas_pagas' ? 'Devolviendo…' : '↩️ Devolverlo al resumen'}
                    </button>
                  </>
                )}
                {!destinoTarjeta.enNinguno && (
                  <div className="flex items-center justify-between gap-2">
                    {/* El mes ya está arriba, en la línea de Tarjeta. Acá va el
                        porqué tocarías el botón, que es lo que falta saber. */}
                    <p className="text-aux text-gray-600 min-w-0 leading-relaxed">
                      {destinoTarjeta.corrido
                        ? `Lo corriste un resumen ${destinoTarjeta.corridoAtras ? 'para atrás' : 'para adelante'} a mano.`
                        : '¿No figura en ese resumen del banco?'}
                    </p>
                    {/* v2.716.0: para adelante Y para atrás; las dos marcas se excluyen */}
                    {destinoTarjeta.corrido ? (
                      <button onClick={() => guardarCampos(
                                { pasa_al_siguiente: false, vuelve_al_anterior: false }, 'el resumen')}
                              disabled={!!guardando}
                              className="text-aux font-semibold text-brand-600 hover:text-brand-700
                                         shrink-0 disabled:opacity-50 py-2">
                        ↩️ Devolverlo
                      </button>
                    ) : (
                      <span className="flex gap-2 shrink-0">
                        <button onClick={() => guardarCampos(
                                  { vuelve_al_anterior: true, pasa_al_siguiente: false }, 'el resumen')}
                                disabled={!!guardando}
                                className="text-aux font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50 py-2">
                          ⏮️ Volver al anterior
                        </button>
                        <button onClick={() => guardarCampos(
                                  { pasa_al_siguiente: true, vuelve_al_anterior: false }, 'el resumen')}
                                disabled={!!guardando}
                                className="text-aux font-semibold text-brand-600 hover:text-brand-700 disabled:opacity-50 py-2">
                          ⏭️ Correr al siguiente
                        </button>
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
            </SeccionFicha>
          )}

          {/* ─── 🔄 RECARGA ─── */}
          {(recarga || recargaSuelta || (esIngreso && c.recarga_id)) && (
            <SeccionFicha id="recarga" titulo="🔄 Recarga" ancho>
              <SeccionRecarga c={c} recarga={recarga} recargaSuelta={recargaSuelta} esIngreso={esIngreso}
                              cuentaDe={cuentaDe} cuentaDestino={cuentaDestino} guardando={guardando}
                              guardarDestinoRecarga={guardarDestinoRecarga} onClasificar={onClasificar} />
            </SeccionFicha>
          )}

          {/* ─── 💸 PAGO DIVIDIDO ─── */}
          {division && (
            <SeccionFicha id="division" titulo={`🧾 Ticket en ${division.cuantas} partes`} ancho>
              <SeccionDivision c={c} division={division} categorias={categorias} onCerrarFicha={onClose}
                               pedido={pedidoReparto} />
            </SeccionFicha>
          )}
          {dividido && (
            <SeccionFicha id="dividido" titulo="💸 Pago dividido" ancho>
              <SeccionPagoDividido c={c} dividido={dividido} cuentaDe={cuentaDe} />
            </SeccionFicha>
          )}

          {/* v2.930.0: 💱 un cambio de moneda adentro de la cuenta, con sus dos patas */}
          {c.cambio_id && (
            <SeccionFicha id="cambio" titulo="💱 Cambio en la cuenta" ancho>
              <SeccionCambio c={c} comprobantes={dir?.comprobantes || []} />
            </SeccionFicha>
          )}

          {/* v2.964.0: 📈 rendimiento o 🎁 cashback (se cambia acá) */}
          {c.rendimiento && c.id && (
            <SeccionFicha id="claseRendimiento" titulo="💰 Rendimiento o cashback" ancho>
              <SeccionClaseRendimiento c={c} />
            </SeccionFicha>
          )}

          {/* v2.943.0: 🎁 el reintegro de la compra y dónde se acreditó (cuenta o resumen) */}
          {tieneReintegro(c, dir?.comprobantes || []) && (
            <SeccionFicha id="reintegro" titulo="🎁 Reintegro" ancho>
              <SeccionReintegro c={c} comprobantes={dir?.comprobantes || []} cuentas={cuentas || []} />
            </SeccionFicha>
          )}

          {/* v3.16.0: 💱 te lo cobraron en otra moneda (y cuánto pagaste de más) */}
          {(!fichaCorta || conversionDelCobro(c)) && llevaSeccionCobroMoneda(c, esIngreso) && (
            <SeccionFicha id="cobroMoneda" titulo="💱 Moneda del cobro" ancho plegable abierta={!!conversionDelCobro(c)}
                          resumen={conversionDelCobro(c) ? `${conversionDelCobro(c).moneda} ${conversionDelCobro(c).original}` : 'En la moneda de la cuenta'}>
              <SeccionCobroMoneda c={c} />
            </SeccionFicha>
          )}

          {/* v3.9.0: 🎉 a qué evento o proyecto va (no toca el movimiento) */}
          {llevaSeccionEvento(c, eventosHogar, asignacionDeEvento?.(c.id)) && (
            <SeccionFicha id="evento" titulo="🎉 Evento o proyecto" ancho>
              <SeccionEvento c={c} />
            </SeccionFicha>
          )}

          {/* ─── 🛍️ BOLSA / ENCARGO: de qué plata sale, o en qué se fue ─── */}
          {hayBolsa && (
            <SeccionFicha id="bolsa" titulo="🛍️ Bolsa / encargo" ancho>
              {esIngreso && esBolsa(c) && (
                <SeccionBolsa comp={c} bolsa={bolsa} comprobantes={dir?.comprobantes || []} onMarcar={marcarSalidaDe} />
              )}
              {!esIngreso && puedeSalirDeBolsa(c) && (
                <SelectorBolsa value={saleDe(c)} comprobantes={dir?.comprobantes || []}
                               moneda={c.moneda} onChange={(id) => marcarSalidaDe(c.id, id)} />
              )}
            </SeccionFicha>
          )}

          {/* v2.598.0: la ranura de la pantalla que abrió el modal */}
          {extra && <div className="lg:col-span-2">{extra}</div>}

          {/* ─── 🔎 ORIGEN Y RELACIONES: plegado; la consistencia, a la vista en el resumen ─── */}
          {!fichaCorta && (
          <SeccionFicha id="relaciones" titulo="🔎 Origen y relaciones" plegable abierta={false} ancho
                        resumen={ubicaciones.slice(1).map(u => u.label).join(' · ') || 'Movimientos'}>
            {procedencia && <p className="text-aux text-gray-700" data-procedencia>{procedencia}</p>}
            {naturaleza && (
              <div className="flex items-start gap-2">
                <span className="text-cuerpo">{naturaleza.icon}</span>
                <div className="min-w-0">
                  <p className="text-aux font-medium text-gray-700">{naturaleza.label}</p>
                  <p className="text-aux text-gray-500">{naturaleza.desc}</p>
                </div>
              </div>
            )}
            <div data-aparece-en>
              <p className="text-aux font-semibold text-gray-700 mb-1.5">🧭 De dónde sale este dato</p>
              <p className="text-nota text-gray-500 mb-1">Aparece en:</p>
              <div className="space-y-1">
                {ubicaciones.map((u, i) => (
                  <div key={i} className="flex items-center gap-2 text-aux">
                    <span className="w-5 text-center flex-shrink-0">{u.icon}</span>
                    <span className="font-medium text-gray-700 truncate">{u.label}</span>
                    <span className="text-aux text-gray-500 truncate">· {u.sub}</span>
                  </div>
                ))}
              </div>
            </div>
            {mostrarRegistro && (
              <div className="pt-2 border-t border-gray-200/70" data-agenda-movimiento>
                <p className="text-aux font-semibold text-gray-700 mb-1.5">📇 Agenda</p>
                {/* v2.810.0: el nombre como vino, cuando la identidad se llama distinto */}
                {actual && nombreDetectado && nombreDetectado.toLowerCase() !== String(actual.nombre || '').trim().toLowerCase() && (
                  <p className="text-nota text-gray-500 mb-1 break-words" data-nombre-detectado>🪪 Nombre detectado: {nombreDetectado}</p>
                )}
                {opcionesNombre.length > 1 && (
                  <div className="mb-2" data-mostrar-como>
                    <p className="text-nota text-gray-500 mb-1">🏷️ Mostrar como:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {opcionesNombre.map(o => (
                        <button key={o.nombre} type="button" disabled={busy || o.via === 'actual'}
                                onClick={() => mostrarComo(o.nombre)}
                                className={`px-2.5 py-2 rounded-lg border text-nota font-semibold text-left ${o.via === 'actual'
                                  ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-800 hover:bg-gray-50'}`}>
                          {o.via === 'actual' ? '✓ ' : ''}{o.nombre}
                          <span className={`ml-1 font-normal ${o.via === 'actual' ? 'text-white/80' : 'text-gray-500'}`}>
                            {{ actual: '· se muestra así', ficha: '· la ficha', detectado: '· del comprobante', alias: '· alias', variante: '· reconocido' }[o.via]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {posible ? (
                  <p className="text-aux text-amber-800">
                    🟡 Posible coincidencia con <strong>{posible.nombre}</strong>: respondé arriba, en 👥 De dónde / A dónde.
                  </p>
                ) : actual && esVariante ? (
                  /* El receptor es un nombre alternativo de un comercio existente */
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-aux text-emerald-700 min-w-0">
                      ✓ Aparece como variante de <strong>{actual.nombre}</strong> (comercio)
                    </p>
                    <button onClick={quitarVariante} disabled={busy}
                            className="text-aux text-gray-500 hover:text-rose-500 font-medium flex-shrink-0 disabled:opacity-50">
                      ↩️ Quitar
                    </button>
                  </div>
                ) : actual ? (
                  <>
                    <p className="text-aux text-emerald-700 mb-1.5">
                      ✓ <strong>{actual.nombre}</strong> está en tu agenda
                      {actual.matchPor === 'cbu' && <span className="text-gray-500"> (por CBU)</span>}
                    </p>
                    {/* Toggle comercio / contacto */}
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => cambiarTipo('comercio')} disabled={busy}
                              className={`px-2.5 py-2 rounded-full text-aux font-semibold transition-colors disabled:opacity-50 ${
                                actual.tipo === 'comercio' ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                              }`}>🏪 Comercio{actual.tipo === 'comercio' ? ' ✓' : ''}</button>
                      <button onClick={() => cambiarTipo('contacto')} disabled={busy}
                              className={`px-2.5 py-2 rounded-full text-aux font-semibold transition-colors disabled:opacity-50 ${
                                actual.tipo === 'contacto' ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
                              }`}>👤 Contacto{actual.tipo === 'contacto' ? ' ✓' : ''}</button>
                      <button onClick={quitarRegistro} disabled={busy}
                              className="ml-auto text-aux text-gray-500 hover:text-rose-500 font-medium disabled:opacity-50">
                        ↩️ Deshacer
                      </button>
                    </div>
                  </>
                ) : (
                  <div>
                    <p className="text-aux text-amber-700 mb-1.5">
                      ⚠️ "<strong>{(contraparte.nombre || '').trim()}</strong>" no está en tu agenda todavía.
                    </p>
                    <div className="flex gap-1.5">
                      <button onClick={() => registrar('comercio')} disabled={busy}
                              className="px-2.5 py-2 rounded-full text-aux font-semibold bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50">
                        🏪 Registrar comercio
                      </button>
                      <button onClick={() => registrar('contacto')} disabled={busy}
                              className="px-2.5 py-2 rounded-full text-aux font-semibold bg-white text-gray-600 border border-gray-200 hover:bg-gray-50 disabled:opacity-50">
                        👤 Registrar contacto
                      </button>
                    </div>
                    <p className="text-nota text-gray-500 mt-1">Podés cambiar o deshacer después desde acá mismo.</p>
                  </div>
                )}
              </div>
            )}

            {/* Aviso: pago con tarjeta que quizás debería estar en un servicio */}
            {c.tipo === 'pago_tarjeta' && !c.servicio_id && (
              <p className="text-aux text-gray-500 mt-2 pt-2 border-t border-gray-200/70">
                💡 ¿Era un servicio (luz, internet…)? Editá el movimiento y vinculalo a un servicio para que aparezca ahí también.
              </p>
            )}
          </SeccionFicha>
          )}

          {/* ─── 🧾 DATOS DEL COMPROBANTE: lo técnico, al final y plegado ─── */}
          {!fichaCorta && (
          <SeccionFicha id="comprobante" titulo="🧾 Datos del comprobante" plegable abierta={false} ancho
                        resumen="Alias, banco, CBU/CVU, CUIT, números de operación">
            <DatosComprobante c={c} efectivo={efectivo} />
          </SeccionFicha>
          )}
        </div>

        {/* Pie: lo que no está arriba. Editar / Copiar / Eliminar viven en el encabezado. */}
        <div className="sticky bottom-0 bg-white border-t border-gray-100 px-4 py-3 space-y-2">
          {aviso && (
            <div role="status" data-confirmacion className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2">
              <p className="text-aux font-semibold text-emerald-800">{aviso.texto}</p>
              {aviso.consecuencias.map((t, i) => <p key={i} className="text-nota text-gray-600">{t}</p>)}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {onVerCuenta && cuentasPropias.map(cta => (
              <button key={cta.id} type="button" onClick={() => onVerCuenta(cta)}
                      className="px-3 py-2 rounded-lg text-aux font-semibold bg-brand-50 text-brand-700 hover:bg-brand-100 transition-colors">
                🔍 {cta.nombre} ›
              </button>
            ))}
            <button type="button" onClick={onClose} className="btn-secondary ml-auto justify-center">Cerrar</button>
          </div>
        </div>
      </div>
      {siguiendo && (
        <Suspense fallback={null}>
          <ModalTrazabilidad origen={c} onClose={() => setSiguiendo(false)} />
        </Suspense>
      )}
      {/* v2.966.0: la otra cuenta, encima de la ficha (portal: la ficha se
          anima con transform y un fixed adentro quedaría recortado) */}
      {cuentaVista && createPortal(
        <div className="relative z-[70]" data-cuenta-desde-ficha={cuentaVista.id}>
          <CuentaAbierta cuenta={cuentaVista} foco={c} onClose={() => setCuentaVista(null)} />
        </div>, document.body)}
    </div>
  )
}
