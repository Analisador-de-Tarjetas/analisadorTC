// src/components/Analisis/tarjetas/DetalleTarjeta.jsx
//
// v2.457.0: el detalle de UNA tarjeta — por resumen, compras del mes, próximos
// y todos. Salió de TarjetasSuite.jsx, que tenía las 4.155 líneas de la suite
// entera en un solo archivo.
import { tipoDelRenglon } from '../../../utils/composicionTarjeta' // v2.725.0
import { mesesEntreKeys } from '../../../utils/fechasMes' // v2.702.0
import { useEffect, useMemo, useState } from 'react'
import { ModalCorregirPlan } from '../ModalDeuda'   // v2.392.0
import { useHogar }      from '../../../context/HogarContext'
import { gruposDelHogar, agruparCuotasPorGrupo, agruparEnFamilias } from '../../../utils/gruposTarjeta'
import {
  fechasResumen,
  ESTILOS_PLAN,
  colorDePlan,
  nombreEfectivo,
  grupoDeCuota,
  colorDeGrupo,
  coloresPlanDelHogar,
  labelDeGrupo,
  ordenDeGrupo,
  BLOQUES_RESUMEN,
  bloqueDeCuota,
  desgloseResumen,
  cuotasDelGasto,
  creditosDelResumen,
  hoyMes,
  sumarMeses,
  mesLabel,
  isoADDMM,
  ddmmAIso,
  fmtDia,
  dateAIso, // v2.768.0: la usaba sin importarla
  opcionesDeResumen, // v2.769.0
} from '../../../utils/tarjetas'
import { avisar, confirmar } from '../../UI/Dialogos' // v2.456.0 · v2.857.0: confirmar
import ComprobanteModal from '../../History/ComprobanteModal' // v2.525.0
import ModalEditarComprobante from '../../History/ModalEditarComprobante' // v2.532.0
import ModalBase from '../../UI/ModalBase' // v2.769.0: elegir el resumen
import { ComparacionDeFila } from '../../History/ComparacionCategorias' // v2.773.0
import { categoriasPorMes } from '../../../utils/informes/bloquesMes'   // v2.773.0
import ListaResumen from './ListaResumen'   // v2.540.0: la lista con la forma del papel del banco
import { claveFila, punteoDelMes, moverFila } from '../../../utils/punteoResumen' // v2.857.0
import BarraMeses from '../../UI/BarraMeses' // v2.531.0: la misma barra que la card
// v2.653.0: las compras que hiciste PARA OTRO. Acá suman igual —el banco te las
// cobra a vos— pero hay que poder VER cuáles son y cuánto de esto es tuyo.
import { esDeTercero, labelTercero, terceroDe,
         repartoDeTerceros, partirPorTercero } from '../../../utils/terceros'

/**
 * v2.525.0: LA BOTONERA DE CADA GASTO DEL RESUMEN.
 *
 * Vivía adentro de `DetalleTarjeta` y se recreaba en cada render (React la veía
 * como un componente nuevo y remontaba los botones). Acá afuera, además, se
 * puede medir sola: son CINCO botones al lado del importe, y el renglón entero
 * tiene que entrar en un teléfono de 412px — lo controla `scripts/humo/anchos.mjs`.
 */
const BOTON = 'text-aux px-1.5 py-2 rounded-md border transition-colors'
const APAGADO = 'bg-white/80 border-gray-200 text-gray-500'

/**
 * v2.527.1: LAS DE PUNTEAR, al lado del nombre.
 *
 * Los cinco botones juntos a la derecha del importe quedaron sobrecargados —dos
 * renglones de botones al lado de un número— y encima mezclaban dos cosas que
 * no se usan en el mismo momento:
 *
 *   · punteando contra el papel del banco se toca 🔍 ✅ ⏭️, muchas veces
 *     seguidas y mirando el NOMBRE del comercio;
 *   · corregir o borrar (⚙️ 🗑️) pasa de vez en cuando, y mira el IMPORTE.
 *
 * Así que van separadas: estas tres abajo del nombre, esas dos al lado del
 * importe. De paso desaparecen dos duplicados — el chip verde "✅" y el chip
 * "⏭️ corrido" que iban al lado del nombre decían lo mismo que estos botones,
 * que ya se pintan cuando están activos.
 */
export function AccionesDeControl({
  comp, guardandoControl, onControlar, guardandoCorrimiento, onCorrer, onVer,
  onCorrerAtras = null,   // v2.716.0: ⏮️ al resumen anterior
}) {
  const stop = (fn) => (e) => { e.stopPropagation(); fn?.(comp) }
  return (
    <div className="flex gap-1 mt-1.5">
      {/* v2.525.0: EL MOVIMIENTO ORIGINAL, sin ir a buscarlo.
          Este renglón es UNA CUOTA: dice $10.340,86 de un total de $93.067,74
          comprado el 25/05. Para ver de dónde sale ese importe —con qué cuenta,
          qué categoría, qué comprobante— había que anotarse la fecha, irse a
          Movimientos y buscar el día. La lupa abre el movimiento entero acá. */}
      <button onClick={stop(onVer)}
              className={`${BOTON} ${APAGADO} hover:text-brand-600 hover:border-brand-400`}
              title="Ver el movimiento original de esta compra">🔍</button>
      <button onClick={stop(onControlar)}
              disabled={guardandoControl === comp.id}
              className={`${BOTON} ${comp.controlado
                ? 'bg-emerald-600 border-emerald-600 text-white'
                : `${APAGADO} hover:text-emerald-600 hover:border-emerald-400`}`}
              title={comp.controlado ? 'Controlado contra el resumen — tocá para desmarcar' : 'Marcar como controlado contra el resumen'}>
        {guardandoControl === comp.id ? '…' : '✅'}
      </button>
      {/* v2.716.0: ⏮️ para atrás, al lado del ⏭️. Un movimiento cargado con
          fecha posterior al cierre que el banco facturó en el resumen anterior. */}
      {onCorrerAtras && (
        <button onClick={stop(onCorrerAtras)}
                disabled={guardandoCorrimiento === comp.id}
                className={`${BOTON} ${comp.vuelve_al_anterior
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : `${APAGADO} hover:text-blue-600 hover:border-blue-400`}`}
                title={comp.vuelve_al_anterior
                  ? 'Está en el resumen anterior — tocá para elegir en cuál va'
                  : 'Elegir en qué resumen va (por ejemplo, el anterior)'}>
          {guardandoCorrimiento === comp.id ? '…' : '⏮️'}
        </button>
      )}
      <button onClick={stop(onCorrer)}
              disabled={guardandoCorrimiento === comp.id}
              className={`${BOTON} ${comp.pasa_al_siguiente
                ? 'bg-blue-600 border-blue-600 text-white'
                : `${APAGADO} hover:text-blue-600 hover:border-blue-400`}`}
              title={comp.pasa_al_siguiente
                ? 'Está en el resumen siguiente — tocá para elegir en cuál va'
                : 'Elegir en qué resumen va (por ejemplo, el siguiente)'}>
        {guardandoCorrimiento === comp.id ? '…' : '⏭️'}
      </button>
    </div>
  )
}

/** v2.527.1: las de CORREGIR, al lado del importe. Son las que no se repiten. */
export function AccionesDeEdicion({ comp, onEditar, onEliminar }) {
  const stop = (fn) => (e) => { e.stopPropagation(); fn?.(comp) }
  return (
    <div className="flex gap-1 justify-end flex-shrink-0">
      <button onClick={stop(onEditar)}
              className={`${BOTON} ${APAGADO} hover:text-gray-800`}
              title="Editar monto, cuotas, fecha o comercio">⚙️</button>
      <button onClick={stop(onEliminar)}
              className={`${BOTON} bg-white/80 border-gray-200 text-rose-400 hover:text-rose-600`}
              title="Eliminar este gasto">🗑️</button>
    </div>
  )
}

/**
 * v2.538.0: el techo de una FAMILIA de grupos ("1 pago - OCIO", "1 pago - …").
 * Va en gris a propósito: es un nivel ARRIBA de los grupos, y cada grupo de
 * adentro se sigue leyendo por su color. Si el techo tuviera color propio,
 * competiría con lo que contiene.
 */
const EST_FAMILIA = { cabecera: 'bg-gray-100 border-gray-200 text-gray-900 hover:bg-gray-200/70' }

/**
 * v2.536.0 · v2.537.0: el ENCABEZADO DE UN PLAN, que además lo pliega.
 *
 * Es un botón del ancho de los renglones y pintado ENTERO del color del plan
 * (`est.cabecera`), no un chip de color flotando sobre blanco: un grupo de
 * cuotas se lee como un bloque de un color, con su techo y su cuerpo.
 *
 * Plegado sigue mostrando el total y cuántos faltan controlar — esconder los
 * renglones no puede esconder el número.
 *
 * Vive acá afuera para que el humo de anchos lo mida con las etiquetas de
 * verdad (`scripts/humo/anchos.mjs`): a 412px conviven un rótulo largo, el
 * contador y un importe de siete cifras.
 */
export function CabeceraPlan({ est, label, faltanControl, total, cerrado, onToggle }) {
  return (
    <button onClick={onToggle}
            title={cerrado ? 'Mostrar las cuotas de este plan' : 'Ocultar las cuotas de este plan'}
            className={`w-full flex items-center justify-between gap-1.5 mb-1 px-2.5 py-2
                        rounded-lg border transition-colors text-left ${est.cabecera}`}>
      {/* v2.724.0: el estado de control va DEBAJO del rótulo, no al lado:
          en 360px los tres en fila dejaban "Interes…" y "Pago …". */}
      <span className="flex items-center gap-1.5 min-w-0">
        <span className="text-aux opacity-70 w-3 shrink-0">{cerrado ? '▸' : '▾'}</span>
        <span className="min-w-0">
          <span className="block text-cuerpo font-semibold leading-tight break-words">{label}</span>
          {faltanControl === 0
            ? <span className="block text-nota opacity-75" title="Todo este plan está controlado contra el resumen">✅ controlado</span>
            : <span className="block text-nota opacity-75" title="Movimientos sin controlar en este plan">{faltanControl} sin ✅</span>}
        </span>
      </span>
      <span className="text-aux font-semibold tabular-nums shrink-0">{total}</span>
    </button>
  )
}

const TIPOS_EXCLUSIVOS = ['unpago', 'cuotas', 'flex', 'cargo']

/**
 * v2.769.0: ¿EN QUÉ RESUMEN VA ESTE GASTO? Tres opciones con su mes y su
 * vencimiento: el de antes, el que le toca por la fecha y el siguiente.
 * La que está puesta ahora se marca; las cuentas salen de `opcionesDeResumen`.
 */
export function ModalElegirResumen({ comp, tarjeta, fmt = (v) => String(v), onElegir, onClose }) {
  const opciones = opcionesDeResumen(comp, tarjeta)
  const RAZON = { anterior: 'el banco lo facturó antes', fecha: 'el que le toca por la fecha', siguiente: 'no entró: va en el próximo' }
  return (
    <ModalBase titulo="📅 ¿En qué resumen va?" color="from-blue-500 to-blue-700" onClose={onClose}
               sub={`${comp.receptor || comp.concepto || 'Gasto'} · ${fmt(Number(comp.monto) || 0)} · ${isoADDMM(comp.fecha)}`}>
      <div className="space-y-2" data-elegir-resumen>
        {opciones.map(o => {
          const f = fechasResumen(o.mes, tarjeta.diaCierre, tarjeta.diaVencimiento, (tarjeta.fechasResumenOverride || {})[o.mes])
          return (
            <button key={o.id} type="button" onClick={() => !o.actual && onElegir(o.campos)} aria-pressed={o.actual}
                    data-opcion-resumen={o.mes}
                    className={`w-full text-left rounded-xl border px-3 py-2.5 ${o.actual
                      ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-200 hover:border-blue-400'}`}>
              <span className="block text-cuerpo font-semibold">
                {o.id === 'fecha' ? '📅 ' : o.id === 'anterior' ? '⏮️ ' : '⏭️ '}Resumen de {mesLabel(o.mes)}
                {o.actual && <span className="text-aux font-normal"> · está acá</span>}
              </span>
              <span className={`block text-aux ${o.actual ? 'text-white/85' : 'text-gray-500'}`}>
                {RAZON[o.id]}{f ? ` · período ${fmtDia(f.desde)} al ${fmtDia(f.hasta)}${f.vence ? ` · vence ${fmtDia(f.vence)}` : ''}` : ''}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-nota text-gray-500 leading-relaxed">
        Mueve el gasto entero (todas sus cuotas). Si el período de un mes está mal, corregilo en 🔒 Cierres y el gasto se ubica solo.
      </p>
      <button type="button" onClick={onClose} className="btn-secondary w-full justify-center">Cancelar</button>
    </ModalBase>
  )
}

// Analisador: el estado de la compra, sin botones (en la vista simple las acciones están en el ⚙️)
function SellosDelRenglon({ comp }) {
  const movida = comp.pasa_al_siguiente || comp.vuelve_al_anterior
  if (!comp.controlado && !movida) return null
  return (
    <div className="flex flex-wrap gap-1 mt-1" data-sellos-renglon>
      {comp.controlado && <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">✅ controlada</span>}
      {movida && <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700">📅 cambiada de resumen</span>}
    </div>
  )
}

// Analisador: UN ⚙️ por renglón; abre `MenuDelRenglon`
function BotonMenuRenglon({ comp, onAbrir, ocupado }) {
  return (
    <div className="flex justify-end flex-shrink-0">
      <button onClick={(e) => { e.stopPropagation(); onAbrir(comp) }} disabled={ocupado} data-menu-renglon
              className={`${BOTON} ${APAGADO} hover:text-gray-800 px-2.5`} title="Qué querés hacer con esta compra" aria-label="Acciones">
        {ocupado ? '…' : '⚙️'}
      </button>
    </div>
  )
}

/** Analisador: lo que antes eran seis botones por renglón, en un menú. */
export function MenuDelRenglon({ comp, onCerrar, onVer, onEditar, onEliminar, onCambiarResumen, onControlar }) {
  const hacer = (fn) => () => { onCerrar(); fn?.(comp) }
  const opciones = [
    { id: 'ver', icono: '🔍', label: 'Ver la compra', ayuda: 'La ficha: fecha, comercio, categoría y en qué resumen cae', fn: onVer },
    { id: 'editar', icono: '✏️', label: 'Editar', ayuda: 'Monto, cuotas, fecha o comercio', fn: onEditar },
    { id: 'resumen', icono: '📅', label: 'Cambiar de resumen', ayuda: 'Si el banco la cobró en el resumen anterior o en el siguiente', fn: onCambiarResumen },
    { id: 'controlar', icono: '✅', label: comp.controlado ? 'Desmarcar "controlada"' : 'Marcar como controlada', ayuda: 'Para ir tildando contra el resumen del banco', fn: onControlar },
    { id: 'eliminar', icono: '🗑️', label: 'Eliminar', ayuda: 'Borra esta compra (con todas sus cuotas)', fn: onEliminar, peligro: true },
  ].filter(o => o.fn)
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={onCerrar}>
      <div className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl shadow-xl p-3 space-y-1" onClick={(e) => e.stopPropagation()} data-opciones-renglon>
        <p className="px-2 pt-1 pb-2 text-aux font-semibold text-gray-900 truncate">{comp.nombre_real || comp.receptor || 'Compra'}</p>
        {opciones.map(o => (
          <button key={o.id} onClick={hacer(o.fn)} data-opcion={o.id}
                  className={`w-full text-left rounded-xl px-3 py-2.5 ${o.peligro ? 'hover:bg-rose-50' : 'hover:bg-gray-50'}`}>
            <span className={`block text-cuerpo font-medium ${o.peligro ? 'text-rose-700' : 'text-gray-900'}`}>{o.icono} {o.label}</span>
            <span className="block text-nota text-gray-500">{o.ayuda}</span>
          </button>
        ))}
        <button onClick={onCerrar} className="w-full py-2.5 text-aux font-semibold text-gray-500">Cancelar</button>
      </div>
    </div>
  )
}

// Analisador: en la vista simple, la caja del total con "de qué está hecho" y la comparación contra los
// meses anteriores queda PLEGADA (es análisis, no algo de todos los días). Fuera de ella, igual que siempre.
function PlegadoSiSimple({ simple, children }) {
  if (!simple) return children
  return (
    <details className="rounded-xl border border-gray-200 bg-white" data-comparar-meses>
      <summary className="cursor-pointer select-none px-3 py-2.5 text-aux font-semibold text-gray-700">
        📊 Comparar con meses anteriores y ver de qué está hecho
      </summary>
      <div className="p-2 pt-0">{children}</div>
    </details>
  )
}

export default function DetalleTarjeta({ tarjeta, comprobantes, fmt, esImportado, onBorrarImportados, onDestildarControlados, onGuardarConcepto, onGuardarCampos, onGuardarFechas, onEditarGasto, onEliminarGasto, onCrearGrupos, onGuardarPunteo, tabInicial = 'mes', mesInicial = 0, filtroInicial = 'todas', verFechas = false, onCerrarFechas, simple = false }) {
  // Analisador: `simple` = la vista tranquila de UNA tarjeta (sin solapas, sin la barra de mes —la de la
  // cabecera manda—, sin los chips de Tipo —filtra la composición de arriba— y el total en una línea).
  // v2.379.0: con qué criterio se corta la lista. 'plan' es lo de siempre (lo
  // que decide el banco: 1 pago, 3×, FLEX, cargos); 'grupo' son tus etiquetas.
  const { hogar: hogarDet } = useHogar()
  const misGrupos = useMemo(() => gruposDelHogar(hogarDet), [hogarDet])
  // v2.538.0: el color de cada plan, si lo cambiaste desde 🏷️ Mis grupos
  const coloresPlan = useMemo(() => coloresPlanDelHogar(hogarDet), [hogarDet])
  const [agruparPor, setAgruparPor] = useState('plan')   // 'plan' | 'grupo'
  // v2.388.0: el gasto cuyo plan se está corrigiendo desde la lista
  const [corrigiendo, setCorrigiendo] = useState(null)
  // v2.525.0: el movimiento original que se está mirando con la 🔍
  const [viendo, setViendo] = useState(null)
  // v2.532.0: y su editor DE MOVIMIENTO, que no es el de la tarjeta
  const [editandoMov, setEditandoMov] = useState(null)
  // v2.58.0: control toggleable como acceso directo, junto a editar/eliminar
  const [guardandoControl, setGuardandoControl] = useState(null) // id del comp guardándose
  const toggleControlado = async (comp) => {
    setGuardandoControl(comp.id)
    try { await onGuardarCampos(comp, { controlado: !comp.controlado }) }
    catch (e) { console.error(e); avisar('No pude guardar el control') }
    finally { setGuardandoControl(null) }
  }

  // v2.233.0 → v2.769.0: MOVER UN GASTO DE RESUMEN, ELIGIENDO EL MES.
  // ⏮️ y ⏭️ eran interruptores relativos al resumen de la fecha y se apagaban
  // entre sí: vuelto a septiembre, tocar ⏭️ lo mandaba a NOVIEMBRE (el de la
  // fecha, octubre, + 1). Ahora los dos abren la misma pregunta —¿en qué
  // resumen va?— con los tres meses posibles por su nombre.
  const [guardandoCorrimiento, setGuardandoCorrimiento] = useState(null)
  const [eligiendoResumen, setEligiendoResumen] = useState(null)
  const moverAResumen = async (comp, campos) => {
    setEligiendoResumen(null)
    setGuardandoCorrimiento(comp.id)
    try { await onGuardarCampos(comp, campos) }
    catch (e) { console.error(e); avisar('No pude mover el gasto de resumen') }
    finally { setGuardandoCorrimiento(null) }
  }

  // v2.525.0: las botoneras viven a nivel de módulo (abajo de los imports).
  // Definidas acá adentro se volvían a crear en cada render del detalle, y
  // React desmontaba y remontaba los botones cada vez.
  // Analisador: en la vista simple, los seis botones del renglón son UN ⚙️ (el menú vive acá, en
  // `menuDe`, para que no se cierre solo cuando la lista se vuelve a dibujar); abajo del nombre queda
  // solo un sello si la compra está controlada o cambiada de resumen.
  const Controles = ({ comp }) => simple ? <SellosDelRenglon comp={comp} /> : (
    <AccionesDeControl comp={comp}
                       guardandoControl={guardandoControl} onControlar={toggleControlado}
                       guardandoCorrimiento={guardandoCorrimiento} onCorrer={setEligiendoResumen}
                       onCorrerAtras={setEligiendoResumen}
                       onVer={setViendo} />
  )
  const Edicion = ({ comp }) => simple ? (
    <BotonMenuRenglon comp={comp} onAbrir={setMenuDe} ocupado={guardandoControl === comp.id || guardandoCorrimiento === comp.id} />
  ) : (
    <AccionesDeEdicion comp={comp} onEditar={onEditarGasto} onEliminar={onEliminarGasto} />
  )
  // v2.50.0: solo 2 vistas — 📅 Resumen (navegable) y 🧾 Movimientos
  const [tab,       setTab      ] = useState(tabInicial) // 'mes' | 'todos'
  const [menuDe, setMenuDe] = useState(null)   // Analisador: el renglón con el menú ⚙️ abierto
  // Analisador: en la vista simple la lista de cuotas arranca plegada (se abre sola si se llegó con un filtro)
  const [cuotasAbiertas, setCuotasAbiertas] = useState(!simple || filtroInicial !== 'todas')
  const [filtroCuotas, setFiltroCuotas] = useState(filtroInicial) // 'todas' | 'cuotas' | 'unpago' | 'ultima'
  const [verPorPlan, setVerPorPlan] = useState(false) // v2.308.0: subdivisión por plan de cuotas
  const [mesOffset, setMesOffset] = useState(mesInicial)
  // v2.258.0: el panel de fechas se abre desde el menú ⋯ de la tarjeta,
  // no desde una solapa acá adentro. `verFechas` llega por prop.
  const [showFiltros, setShowFiltros] = useState(false) // v2.61.0: modal de filtros del resumen
  const [filtroComercio, setFiltroComercio] = useState(null) // v2.61.0: filtrar por comercio
  // v2.535.0: ver SOLO lo que falta controlar. Va aparte de `filtroCuotas` —que
  // es de a uno— para que se pueda combinar: "las de 6 cuotas que me faltan".
  const [soloSinControlar, setSoloSinControlar] = useState(false)
  // v2.536.0: PLANES PLEGADOS, y que se acuerde.
  //
  // Un resumen con 53 gastos en 1 pago es una lista que no termina más, y para
  // llegar a los de 12 cuotas hay que scrollear todo. El encabezado de cada
  // plan pasa a ser un botón que lo pliega — y la decisión se guarda, porque si
  // hay que volver a plegarlo en cada visita no sirve de nada.
  //
  // La clave lleva el modo adelante (`plan:` / `grupo:`) porque las dos formas
  // de agrupar comparten el cajón y un grupo tuyo podría llamarse igual que un
  // plan del banco.
  const [planesCerrados, setPlanesCerrados] = useState(() => {
    try { return JSON.parse(localStorage.getItem('gf_planes_cerrados') || '[]') }
    catch { return [] }
  })
  const togglePlan = (clave) => setPlanesCerrados(prev => {
    const next = prev.includes(clave) ? prev.filter(x => x !== clave) : [...prev, clave]
    try { localStorage.setItem('gf_planes_cerrados', JSON.stringify(next)) } catch { /* sin storage */ }
    return next
  })
  // v2.234.0: cómo se ordenan los gastos dentro de cada plan
  const [orden, setOrden] = useState('monto') // 'monto' | 'fecha'
  // Analisador: true = una sola lista corrida (Por monto / Por fecha), sin cortar por plan
  const [plano, setPlano] = useState(false)
  // v2.540.0: el orden de la vista 📄 Como el resumen. Arranca como el banco:
  // de la compra más vieja a la más nueva.
  const [ordenLista, setOrdenLista] = useState('asc') // 'asc' | 'desc'
  const [editando,  setEditando ] = useState(null) // { id, texto } concepto en edición
  const [guardandoConcepto, setGuardandoConcepto] = useState(false)

  const empezarEdicion = (comp) => setEditando({ id: comp.id, texto: comp.concepto || '' })
  const confirmarEdicion = async (comp) => {
    setGuardandoConcepto(true)
    try { await onGuardarConcepto(comp, editando.texto.trim()) }
    catch (e) { console.error(e); avisar('No pude guardar el concepto') }
    finally { setGuardandoConcepto(false); setEditando(null) }
  }

  // v2.57.0: edición inline de la fecha del movimiento (DD-MM-AAAA)
  const [editFecha, setEditFecha] = useState(null) // { id, valor } fecha en edición
  const [guardandoFecha, setGuardandoFecha] = useState(false)
  const empezarEdicionFecha = (comp) => setEditFecha({ id: comp.id, valor: isoADDMM(comp.fecha) })
  const confirmarFecha = async (comp) => {
    const iso = ddmmAIso(editFecha.valor)
    if (!iso) { avisar('Fecha inválida. Usá el formato DD-MM-AAAA (ej: 05-08-2026)'); return }
    setGuardandoFecha(true)
    try { await onGuardarCampos(comp, { fecha: iso }) }
    catch (e) { console.error(e); avisar('No pude guardar la fecha') }
    finally { setGuardandoFecha(false); setEditFecha(null) }
  }

  // Fecha del movimiento: se muestra DD-MM-AAAA y se edita tocándola
  const FechaEditable = ({ comp }) => {
    if (editFecha?.id === comp.id) {
      return (
        <span className="inline-flex items-center gap-1 align-middle" onClick={e => e.stopPropagation()}>
          <input autoFocus type="text" inputMode="numeric" value={editFecha.valor}
                 onChange={(e) => setEditFecha(ed => ({ ...ed, valor: e.target.value }))}
                 onKeyDown={(e) => { if (e.key === 'Enter') confirmarFecha(comp); if (e.key === 'Escape') setEditFecha(null) }}
                 placeholder="DD-MM-AAAA"
                 className="w-[94px] text-aux px-1.5 py-0.5 border border-brand-300 rounded focus:outline-none focus:ring-1 focus:ring-brand-500" />
          <button onClick={() => confirmarFecha(comp)} disabled={guardandoFecha}
                  className="text-aux px-1 text-brand-600 font-bold">{guardandoFecha ? '…' : '✓'}</button>
          <button onClick={() => setEditFecha(null)} className="text-aux px-0.5 text-gray-500">✕</button>
        </span>
      )
    }
    return (
      <button onClick={(e) => { e.stopPropagation(); empezarEdicionFecha(comp) }}
              className="hover:text-brand-600 transition-colors underline decoration-dotted underline-offset-2 align-middle"
              title="Tocá para editar la fecha (DD-MM-AAAA)">
        {isoADDMM(comp.fecha)} ✏️
      </button>
    )
  }

  // Todos los gastos con esta tarjeta (importados y manuales)
  const gastos = comprobantes
    .filter(c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))

  // Pagos de resumen hechos a esta tarjeta
  const pagos = comprobantes
    .filter(c => c.pago_resumen_tarjeta && c.cuenta_destino_id === tarjeta.id)
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))

  const diaCierre = tarjeta.diaCierre // v2.58.0: corrimiento por fecha de cierre

  // ── Vista por mes ──
  const mesKey = sumarMeses(hoyMes(), mesOffset)
  const cuotasDelMes = gastos
    .flatMap(c => cuotasDelGasto(c, tarjeta))
    .filter(q => q.mesVence === mesKey)
    .sort((a, b) => b.montoCuota - a.montoCuota)
  // ─── v2.773.0: ESTE RESUMEN CONTRA LOS DE ATRÁS ───
  // Lo mismo que "Todo lo que hay que pagar": cada color y cada plan contra el
  // resumen anterior, el promedio y las barritas. Las cuotas de cada mes salen
  // de `cuotasDelGasto` y se suman con `desgloseResumen` / `grupoDeCuota`, las
  // mismas funciones de los números de esta pantalla.
  const cuotasPorMesT = {}
  gastos.forEach(c => cuotasDelGasto(c, tarjeta).forEach(q => {
    if (q?.mesVence) (cuotasPorMesT[q.mesVence] = cuotasPorMesT[q.mesVence] || []).push(q)
  }))
  const comparacionBloquesT = categoriasPorMes({
    porCategoriaDeMes: (mk) => {
      const d = desgloseResumen(cuotasPorMesT[mk] || [])
      return Object.fromEntries(BLOQUES_RESUMEN.map(b => [b.id, d[b.id]?.total || 0]))
    },
    categorias: BLOQUES_RESUMEN.map(b => ({ value: b.id, label: b.label })),
    hasta: mesKey, meses: 6,
  })
  const comparacionPlanesT = (() => {
    const deMes = (mk) => {
      const out = {}
      ;(cuotasPorMesT[mk] || []).forEach(q => {
        const k = String(grupoDeCuota(q.comp, q.n))
        out[k] = (out[k] || 0) + q.montoCuota
      })
      return out
    }
    const claves = new Set()
    for (let i = 0; i < 6; i++) Object.keys(deMes(sumarMeses(mesKey, -i))).forEach(k => claves.add(k))
    return categoriasPorMes({ porCategoriaDeMes: deMes,
      categorias: [...claves].map(k => ({ value: k, label: k })), hasta: mesKey, meses: 6 })
  })()

  // v2.268.0: los reintegros acreditados en ESTE resumen lo abaratan
  const creditos = creditosDelResumen(comprobantes, tarjeta.id, mesKey)
  const totalConsumos = cuotasDelMes.reduce((s, q) => s + q.montoCuota, 0)
  const totalDelMes = Math.max(0, totalConsumos - creditos.total)
  const pagosDelMes = pagos.filter(p => String(p.fecha || '').slice(0, 7) === mesKey)

  // v2.62.0: cuotas ya filtradas (tipo + comercio). El tile del total y la
  // lista usan ESTO, así los valores se ajustan a lo que filtrás.
  // v2.857.0: el punteo de ESTE resumen (vista "Como el resumen"), aparte del
  // ✅ de la compra. Se muestra lo último tocado sin esperar al servidor.
  const [punteoLocal, setPunteoLocal] = useState(null)
  useEffect(() => { setPunteoLocal(null) }, [tarjeta?.punteoResumen])
  const punteo = punteoLocal?.mes === mesKey ? punteoLocal : punteoDelMes(tarjeta, mesKey)
  const tildadosMes = new Set(punteo.tildados)
  const [guardandoPunteo, setGuardandoPunteo] = useState(null)
  const guardarPunteo = async (nuevo, quien) => {
    const antes = punteoLocal
    setPunteoLocal({ mes: mesKey, ...nuevo })
    setGuardandoPunteo(quien)
    try { await onGuardarPunteo?.(tarjeta.id, mesKey, nuevo) }
    catch (e) { console.error(e); setPunteoLocal(antes); avisar('No pude guardar el punteo del resumen') }
    finally { setGuardandoPunteo(null) }
  }
  const tildarFila = (clave) => guardarPunteo({ ...punteo,
    tildados: tildadosMes.has(clave) ? punteo.tildados.filter(k => k !== clave) : [...punteo.tildados, clave] }, clave)

  const cuotasVisibles = cuotasDelMes.filter(q => {
    // v2.231.0: 'cargo' es un grupo más. Y los filtros por plan dejan afuera
    // los cargos, que aunque sean de 1 pago no son un consumo.
    // ⚠️ v2.725.0: los cuatro TIPOS (1 pago · cuotas · FLEX · cargos) salen de
    // UNA clasificación (`tipoDelRenglon`), así que no se pisan: "Cuotas"
    // incluía el FLEX (q.n > 1) y "1 pago" las recargas. Las recargas quedan
    // solo en "Todos": no son consumo, ni ajuste del banco.
    const okTipo = TIPOS_EXCLUSIVOS.includes(filtroCuotas) ? tipoDelRenglon(q) === filtroCuotas
      : filtroCuotas === 'primeras' || filtroCuotas === 'arrastradas'
        ? bloqueDeCuota(q) === (filtroCuotas === 'primeras' ? 'nuevas' : 'arrastradas')
      : typeof filtroCuotas === 'number' ? (q.n === filtroCuotas && grupoDeCuota(q.comp, q.n) === q.n)
      : filtroCuotas === 'ultima' ? (q.n > 1 && q.k === q.n)
      : filtroCuotas === 'nuevas' ? String(q.comp.fecha || '').slice(0, 7) === hoyMes()
      : true
    const okComercio = !filtroComercio || nombreEfectivo(q.comp) === filtroComercio
    // v2.535.0: y lo que falta controlar
    // v2.857.0: en la lista como el resumen, "sin controlar" es sin puntear
    const okControl = !soloSinControlar
      || (agruparPor === 'lista' ? !tildadosMes.has(claveFila(q)) : !q.comp.controlado)
    return okTipo && okComercio && okControl
  })
  const totalVisible = cuotasVisibles.reduce((s, q) => s + q.montoCuota, 0)
  const hayFiltro = (filtroCuotas !== 'todas') || !!filtroComercio || soloSinControlar

  // v2.234.0: el orden de la lista dentro de cada plan.
  //
  // ⚠️ v2.535.0: acá había un tercer orden, "✅ Sin controlar", que dejaba
  // arriba lo que faltaba revisar. Estaba pensado para lo mismo que ahora hace
  // el filtro —ir cruzando el resumen y que la lista se vaya vaciando— pero
  // ORDENAR no vacía nada: en un plan donde ya está todo tildado no se mueve un
  // renglón, y con un chip ✅ prendido y la lista igual parecía roto. Era la
  // aproximación a un filtro; ahora está el filtro y esto vuelve a ser un orden.
  const ORDENES = [
    { id: 'monto',   label: '💰 Monto',       ayuda: 'De mayor a menor' },
    { id: 'fecha',   label: '📅 Fecha',       ayuda: 'De la compra más nueva a la más vieja' },
  ]
  const compararCuotas = (a, b) => {
    if (orden === 'fecha') {
      const cmp = String(b.comp.fecha || '').localeCompare(String(a.comp.fecha || ''))
      if (cmp !== 0) return cmp
      return b.montoCuota - a.montoCuota
    }
    return b.montoCuota - a.montoCuota
  }
  // Los ✅ del resumen que se está mirando (para el destildado en bloque)
  const controladosDelMes = [...new Set(cuotasDelMes.map(q => q.comp))].filter(c => c.controlado)

  const esFinalizado = (comp) => {
    const cuotas = cuotasDelGasto(comp, tarjeta)
    return cuotas.length > 0 && cuotas.every(q => q.mesVence < hoyMes())
  }

  // ── Vista de resúmenes futuros: todos los meses con cuotas comprometidas ──
  const mesesFuturos = (() => {
    const map = {}
    gastos.flatMap(c => cuotasDelGasto(c, tarjeta)).forEach(q => {
      if (q.mesVence < hoyMes()) return
      if (!map[q.mesVence]) map[q.mesVence] = { mes: q.mesVence, total: 0, cant: 0 }
      map[q.mesVence].total += q.montoCuota
      map[q.mesVence].cant  += 1
    })
    return Object.values(map).sort((a, b) => a.mes.localeCompare(b.mes))
  })()
  const totalComprometido = mesesFuturos.reduce((s, m) => s + m.total, 0)

  // Cuántos meses hay entre hoy y un mesKey (para saltar desde la vista futuro)
  const offsetDe = (mesKey) => mesesEntreKeys(hoyMes(), mesKey) ?? 0

  const cantImportados = gastos.filter(esImportado).length

  // v2.45.0: compras hechas ESTE mes (calendario) → caen en el próximo resumen
  const comprasDelMes = gastos.filter(c => String(c.fecha || '').slice(0, 7) === hoyMes())
  const totalComprasDelMes = comprasDelMes.reduce((s2, c) => s2 + (Number(c.monto) || 0), 0)

  // Componente de concepto editable (✏️) reutilizado en las listas
  const ConceptoEditable = ({ comp }) => {
    if (editando?.id === comp.id) {
      return (
        <div className="flex items-center gap-1.5 mt-1" onClick={e => e.stopPropagation()}>
          <input autoFocus type="text" value={editando.texto}
                 onChange={(e) => setEditando(ed => ({ ...ed, texto: e.target.value }))}
                 onKeyDown={(e) => { if (e.key === 'Enter') confirmarEdicion(comp); if (e.key === 'Escape') setEditando(null) }}
                 placeholder="¿Qué es este gasto? (ej: zapatillas para Juli)"
                 className="flex-1 text-aux px-2 py-1 border border-brand-300 rounded-md focus:outline-none focus:ring-1 focus:ring-brand-500" />
          <button onClick={() => confirmarEdicion(comp)} disabled={guardandoConcepto}
                  className="text-aux px-2 py-2 bg-brand-600 text-white rounded-md">
            {guardandoConcepto ? '...' : '✓'}
          </button>
          <button onClick={() => setEditando(null)} className="text-aux px-1.5 py-2 text-gray-500">✕</button>
        </div>
      )
    }
    return (
      <button onClick={(e) => { e.stopPropagation(); empezarEdicion(comp) }}
              className="text-aux text-gray-500 hover:text-brand-600 transition-colors mt-0.5 text-left"
              title="Tocá para escribir qué es este gasto">
        {comp.concepto ? `💬 ${comp.concepto} ✏️` : '✏️ Agregar descripción'}
      </button>
    )
  }

  return (
    <div className="px-4 pb-4 space-y-3">
      {/* Selector de vista */}
      {simple && tab === 'todos' && (
        <button onClick={() => setTab('mes')} className="py-2 text-aux font-semibold text-brand-700" data-volver-cuotas>
          ← Volver a las cuotas del resumen
        </button>
      )}
      <div className={`${simple ? 'hidden' : 'flex'} gap-1 p-1 bg-gray-100 rounded-lg w-fit flex-wrap`}>
        <button onClick={() => setTab('mes')}
                className={`px-3 py-2 rounded-md text-aux font-medium transition-all ${
                  tab === 'mes' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>📅 Resumen</button>
        <button onClick={() => setTab('todos')}
                className={`px-3 py-2 rounded-md text-aux font-medium transition-all ${
                  tab === 'todos' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                }`}>🧾 Movimientos ({gastos.length + pagos.length})</button>
        {/* v2.258.0: 📅 Fechas se mudó al menú ⋯ Más de la tarjeta */}
      </div>

      {tab === 'mes' && (
        <div className="space-y-2">
          {/* v2.332.0: sin día de cierre no hay corrimiento posible — todo lo que
              comprás entra en el resumen del mes, aunque ese resumen ya haya cerrado */}
          {/* Analisador: si ESTE mes ya tiene sus fechas (Cierres y fechas), no se dice que no se sabe */}
          {!(Number(tarjeta.diaCierre) >= 1) && !tarjeta.fechasResumenOverride?.[mesKey]?.cierre && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-aux font-semibold text-amber-900">📅 No sé qué día cierra esta tarjeta</p>
              <p className="text-aux text-amber-700 leading-relaxed mt-0.5">
                Sin el día de cierre, lo que comprás hoy entra en el resumen de este mes aunque
                el resumen ya haya cerrado. Cargalo en ⋯ Más → ✏️ Editar la tarjeta (o poné las fechas
                exactas del mes en ⋯ Más → 🔒 Cierres y fechas) y cada compra se acomoda sola.
              </p>
            </div>
          )}
          {/* Analisador: en la vista simple, las cuotas del resumen detrás de un botón */}
          {simple && (
            <button onClick={() => setCuotasAbiertas(v => !v)} data-plegar-cuotas aria-expanded={cuotasAbiertas}
                    className="w-full flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl border border-gray-200 bg-white text-left hover:border-brand-300">
              <span className="min-w-0">
                <span className="block text-cuerpo font-semibold text-gray-900">📋 Cuotas de {mesLabel(mesKey)}</span>
                <span className="block text-aux text-gray-500">{cuotasDelMes.length} · {fmt(totalDelMes, tarjeta.moneda)}</span>
              </span>
              <span className="text-aux font-semibold text-brand-700 whitespace-nowrap">{cuotasAbiertas ? '▲ Ocultar' : '▼ Ver'}</span>
            </button>
          )}
        </div>
      )}
      {tab === 'mes' && (!simple || cuotasAbiertas) && (
        <div className="space-y-2">
          {/* v2.58.0: panel de fechas clave del resumen — editables por mes (v2.59.0) */}
          {verFechas && (() => {
            const ov = tarjeta.fechasResumenOverride?.[mesKey]
            const f = fechasResumen(mesKey, tarjeta.diaCierre, tarjeta.diaVencimiento, ov)
            const sinBase = !(Number(tarjeta.diaCierre) >= 1) && !ov?.cierre
            return (
              <div className="p-3 bg-slate-800 text-white rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-aux uppercase tracking-wide opacity-70">📅 Fechas del resumen de {mesLabel(mesKey).split(' de ')[0]}</p>
                  <div className="flex items-center gap-2">
                    {f?.esOverride && <span className="text-nota bg-amber-400/30 text-amber-100 px-1.5 py-0.5 rounded-full">ajustado este mes</span>}
                    {/* v2.258.0: se abre desde el menú ⋯, así que necesita su propio cerrar */}
                    <button onClick={onCerrarFechas} className="text-white/60 hover:text-white text-titulo leading-none">✕</button>
                  </div>
                </div>
                {sinBase && (
                  <p className="text-aux text-amber-200/90">
                    💡 Cargá el día de cierre en ⋯ Más → ✏️ Editar la tarjeta para el cálculo automático, o poné las fechas exactas acá abajo.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white/10 rounded-lg p-2">
                    <p className="text-aux opacity-70 mb-1">🔒 Cerró</p>
                    <input type="date" value={f ? dateAIso(f.cierre) : (ov?.cierre || '')}
                           onChange={(e) => onGuardarFechas?.(tarjeta.id, mesKey, 'cierre', e.target.value)}
                           className="w-full bg-white/90 text-gray-800 text-aux rounded px-1.5 py-1 font-semibold" />
                  </div>
                  <div className="bg-white/10 rounded-lg p-2">
                    <p className="text-aux opacity-70 mb-1">💸 Vence</p>
                    <input type="date" value={f?.vence ? dateAIso(f.vence) : (ov?.vence || '')}
                           onChange={(e) => onGuardarFechas?.(tarjeta.id, mesKey, 'vence', e.target.value)}
                           className="w-full bg-white/90 text-gray-800 text-aux rounded px-1.5 py-1 font-semibold" />
                  </div>
                </div>
                {f && (
                  <div className="bg-white/10 rounded-lg p-2">
                    <p className="text-aux opacity-70">🛒 Compras incluidas</p>
                    <p className="text-cuerpo font-bold">{fmtDia(f.desde)} al {fmtDia(f.hasta)}</p>
                  </div>
                )}
                <p className="text-aux opacity-60">
                  Editá una fecha si este mes cambió. El cálculo base usa el día de cierre de la tarjeta; acá lo ajustás solo para este resumen.
                </p>
              </div>
            )
          })()}

          {/* v2.531.0: LA MISMA BARRA QUE TODO EL RESTO.
              Acá había una copia a mano del navegador de meses: mismo widget,
              markup propio, otro tamaño de flecha y —lo que se notaba de
              verdad— sin nombre accesible, así que un lector de pantalla leía
              "‹" y nada más. Es `<BarraMeses>`, la misma de la card. */}
          {!simple && <BarraMeses offset={mesOffset}
                      onOffset={setMesOffset}
                      onCentro={() => setMesOffset(0)}
                      label={<span className="capitalize">{mesLabel(mesKey)}</span>}
                      subLabel={`${mesOffset === 0 ? 'resumen actual'
                                  : mesOffset > 0 ? 'resumen futuro' : 'resumen pasado'}`
                                + ` · ${cuotasDelMes.length} ${cuotasDelMes.length === 1 ? 'cuota' : 'cuotas'}`} />}

          {/* v2.50.0: el próximo resumen incluye lo que compraste este mes */}
          {mesKey === sumarMeses(hoyMes(), 1) && comprasDelMes.length > 0 && (
            <div className="flex items-center justify-between p-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-lg">
              <div>
                <p className="text-aux opacity-90">🛒 Incluye tus compras de {mesLabel(hoyMes())}</p>
                <p className="text-aux opacity-75">{comprasDelMes.length} {comprasDelMes.length === 1 ? 'compra nueva' : 'compras nuevas'} este mes</p>
              </div>
              <p className="text-cuerpo font-bold">{fmt(totalComprasDelMes, tarjeta.moneda)}</p>
            </div>
          )}

          {/* v2.723.0: el TIPO, a la vista. Es el mismo filtro que ya movían
              las líneas del desglose y los tiles por plan (un solo estado,
              `filtroCuotas`): tocar cualquiera de los tres se ve acá. */}
          {!simple && (<div className="flex items-center gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5"
               role="group" aria-label="Filtrar por tipo">
            <span className="text-nota uppercase tracking-wide text-gray-500 flex-shrink-0">Tipo</span>
            {[['todas', 'Todos'], ['unpago', '🧾 1 pago'], ['cuotas', '💳 Cuotas'], ['flex', '🍊 FLEX'], ['cargo', '🏦 Cargos']].map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filtroCuotas === id}
                      onClick={() => setFiltroCuotas(id)}
                      className={`flex-shrink-0 px-2.5 py-2 rounded-full text-aux font-medium border transition-colors ${
                        filtroCuotas === id ? 'bg-slate-800 text-white border-slate-800'
                                            : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}`}>
                {label}
              </button>
            ))}
          </div>)}

          {/* Analisador: en la vista simple, el filtro activo, "ver todo" y "más filtros" en UNA línea,
              y el total como título de la lista */}
          {simple && (
            <div className="space-y-1.5" data-filtro-simple>
              <div className="flex items-center justify-between gap-2">
                <p className="text-aux text-gray-500 min-w-0">
                  {hayFiltro
                    ? `Mostrando ${cuotasVisibles.length} de ${cuotasDelMes.length} · ${fmt(totalVisible, tarjeta.moneda)}`
                    : creditos.total > 0 ? `Con −${fmt(creditos.total, tarjeta.moneda)} de reintegros` : ''}
                </p>
                <button onClick={() => setShowFiltros(true)} className="text-aux font-semibold text-brand-700 py-2 whitespace-nowrap">🔍 Más filtros</button>
              </div>
              {hayFiltro && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    (typeof filtroCuotas === 'number'
                      ? (filtroCuotas === 1 ? '🧾 Solo 1 pago' : `Solo ${filtroCuotas} cuotas`)
                      : (filtroCuotas !== 'todas' ? { cuotas: '💳 Solo en cuotas', unpago: '🧾 Solo 1 pago', ultima: '🔚 Última cuota', nuevas: '🛒 Compras de este mes', flex: '🍊 Solo FLEX', cargo: '🏦 Intereses y cargos' }[filtroCuotas] || filtroCuotas : null)),
                    filtroComercio && `🏪 ${filtroComercio}`,
                    soloSinControlar && '☐ Sin controlar',
                  ].filter(Boolean).map((a, i) => (
                    <span key={i} className="px-2.5 py-1.5 rounded-full text-aux font-medium bg-brand-50 text-brand-700">{a}</span>
                  ))}
                  <button onClick={() => { setFiltroCuotas('todas'); setFiltroComercio(null); setSoloSinControlar(false) }}
                          className="px-2.5 py-1.5 rounded-full text-aux font-medium text-gray-600 border border-gray-200" data-ver-todo>✕ Ver todo</button>
                </div>
              )}
            </div>
          )}

          {/* v2.62.0: botón Filtros arriba a la derecha del tile del total */}
          <div className={`${simple ? 'hidden' : 'flex'} items-center justify-between gap-2`}>
            <div className="flex flex-wrap gap-1.5 min-w-0">
              {!hayFiltro
                ? <span className="text-aux text-gray-500">Sin filtros</span>
                : [
                    (typeof filtroCuotas === 'number'
                      ? (filtroCuotas === 1 ? 'Solo 1 pago' : `Solo ${filtroCuotas} cuotas`)
                      : (filtroCuotas !== 'todas' ? { cuotas: '💳 Solo en cuotas', unpago: '🧾 Solo 1 pago', ultima: '🔚 Última cuota', nuevas: '🛒 Compras de este mes' }[filtroCuotas] : null)),
                    filtroComercio && `🏪 ${filtroComercio}`,
                  ].filter(Boolean).map((a, i) => (
                    <span key={i} className="px-2 py-1 rounded-full text-aux font-medium bg-brand-50 text-brand-700 truncate max-w-[150px]">{a}</span>
                  ))}
            </div>
            <div className="flex gap-1.5 flex-shrink-0">
              {hayFiltro && (
                <button onClick={() => { setFiltroCuotas('todas'); setFiltroComercio(null) }}
                        className="px-2.5 py-2 rounded-lg text-aux font-medium text-gray-500 border border-gray-200 hover:text-gray-700">✕ Limpiar</button>
              )}
              <button onClick={() => setShowFiltros(true)}
                      className={`px-3 py-2 rounded-lg text-aux font-semibold transition-colors ${hayFiltro ? 'bg-brand-600 text-white' : 'bg-slate-800 text-white'}`}>
                🔍 Filtros{hayFiltro ? ` (${[typeof filtroCuotas === 'number' || filtroCuotas !== 'todas' ? 1 : 0, filtroComercio ? 1 : 0].reduce((a, b) => a + b, 0)})` : ''}
              </button>
            </div>
          </div>

          {/* v2.53.1: tile del total — v2.62.0: refleja los filtros aplicados */}
          {(() => {
            // v2.307.0: el desglose sale del MES COMPLETO, no de lo filtrado
            const desglose = desgloseResumen(cuotasDelMes)
            return (
          <PlegadoSiSimple simple={simple}>
          <div className="p-3.5 sm:p-4 bg-brand-50/60 border border-brand-100 text-gray-900 rounded-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-aux uppercase tracking-wide text-gray-500">💳 {hayFiltro ? 'Total filtrado' : 'Total a pagar'} · {mesLabel(mesKey)}</p>
                {/* v2.268.0: sin filtros, el número grande es lo que se paga DE
                    VERDAD: los consumos menos lo que el banco te devolvió en
                    este mismo resumen. Con filtros sigue siendo el subtotal de
                    lo filtrado, que es lo que se está mirando. */}
                <p className="text-2xl font-bold mt-0.5 tabular-nums">{fmt(hayFiltro ? totalVisible : totalDelMes, tarjeta.moneda)}</p>
                {hayFiltro && <p className="text-aux text-gray-600">de {fmt(totalDelMes, tarjeta.moneda)} del resumen completo</p>}
              </div>
              <span className="text-nota text-gray-500 text-right flex-shrink-0">{cuotasVisibles.length} {cuotasVisibles.length === 1 ? 'ítem' : 'ítems'}<br />{hayFiltro ? 'filtrados' : 'vencen'}</span>
            </div>
            {/* v2.268.0: los reintegros que el banco acredita en este mismo resumen */}
            {!hayFiltro && creditos.total > 0 && (
              <div className="mt-2 pt-2 border-t border-brand-100 space-y-0.5 text-aux">
                <div className="flex justify-between text-gray-600">
                  <span>🧾 Consumos del resumen</span>
                  <span className="font-semibold">{fmt(totalConsumos, tarjeta.moneda)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>🎁 Reintegros acreditados ({creditos.items.length})</span>
                  <span className="font-semibold">−{fmt(creditos.total, tarjeta.moneda)}</span>
                </div>
              </div>
            )}

            {/* v2.307.0: los cuatro pedazos que explican el total.
                Salen del resumen COMPLETO, no de lo filtrado: son el mapa de
                por qué da ese número, y si cambiaran al filtrar dejarían de
                servir justo para eso. */}
            {desglose.total > 0 && (
              <div className="mt-3 pt-3 border-t border-brand-100">
                <p className="text-nota font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
                  De qué está hecho el resumen
                </p>
                {/* v2.308.0: UNA barra apilada en vez de cuatro cajas. Es una
                    partición que suma 100%, y así es como se lee de un golpe:
                    las proporciones se comparan solas, sin hacer la cuenta. */}
                <div className="flex gap-px h-1.5 rounded-full overflow-hidden bg-white">
                  {BLOQUES_RESUMEN.map(b => {
                    const d = desglose[b.id]
                    if (!d.cant) return null
                    return (
                      <div key={b.id} className={`${b.barra} transition-opacity ${
                              filtroCuotas !== 'todas' && filtroCuotas !== b.filtro ? 'opacity-30' : ''
                            }`}
                           title={`${b.label}: ${fmt(d.total, tarjeta.moneda)}`}
                           // Piso de 3px: un bloque del 1% queda como una astilla
                           // que parece un error de dibujo. El % exacto está en
                           // su línea, así que el piso no dice nada falso.
                           style={{ width: `${(d.total / desglose.total) * 100}%`, minWidth: '3px' }} />
                    )
                  })}
                </div>

                {/* Y las cuatro líneas, que son la leyenda y el filtro a la vez */}
                <div className="mt-1.5">
                  {BLOQUES_RESUMEN.map(b => {
                    const d = desglose[b.id]
                    if (!d.cant) return null
                    const activo = filtroCuotas === b.filtro
                    return (
                      <button key={b.id} title={b.ayuda}
                              onClick={() => setFiltroCuotas(f => f === b.filtro ? 'todas' : b.filtro)}
                              className={`w-full block px-1.5 py-2 rounded-lg transition-colors ${
                                activo ? 'bg-brand-100' : 'hover:bg-white'
                              }`}>
                        <span className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${b.barra}`} />
                        <span className="text-aux text-gray-600 text-left flex-1 min-w-0 leading-tight">
                          {b.label}<span className="text-gray-500"> · {d.cant}</span>{activo ? ' ✓' : ''}
                        </span>
                        <span className="text-aux font-bold whitespace-nowrap">{fmt(d.total, tarjeta.moneda)}</span>
                        <span className="text-aux text-gray-500 w-8 text-right tabular-nums">
                          {Math.round((d.total / desglose.total) * 100)}%
                        </span>
                        </span>
                        {/* v2.773.0: contra los resúmenes de atrás de esta tarjeta */}
                        {(() => {
                          const fila = comparacionBloquesT?.anterior ? comparacionBloquesT.filas.find(x => x.id === b.id) : null
                          return fila ? (
                            <span className="block pl-4 text-left" data-comparacion-resumen={b.id}>
                              <ComparacionDeFila anterior={comparacionBloquesT.anterior} fila={fila}
                                                 titulo={`${b.label} · ${tarjeta.nombre}`} />
                            </span>
                          ) : null
                        })()}
                      </button>
                    )
                  })}
                </div>
                {/* La lectura del mes en una línea, que es lo que uno quiere saber */}
                <p className="text-aux text-gray-600 mt-1.5 leading-relaxed">
                  {(() => {
                    const viejo = desglose.arrastradas.total + desglose.flex.total + desglose.cargos.total
                    const pctViejo = Math.round((viejo / desglose.total) * 100)
                    const pctFlex  = Math.round((desglose.flex.total / desglose.total) * 100)
                    return desglose.flex.total > 0
                      ? `${pctViejo}% de este resumen ya estaba comprometido antes de que empezara el mes, y ${pctFlex}% es solo refinanciar.`
                      : `${pctViejo}% de este resumen ya estaba comprometido antes de que empezara el mes.`
                  })()}
                </p>
              </div>
            )}
            {/* v2.308.0: el detalle POR PLAN de cuotas es una subdivisión de las
                dos primeras líneas de arriba — no merece el mismo peso, y con
                los tiles a la vista el FLEX y los cargos salían dos veces con
                el número idéntico. Queda plegado, y solo con los planes de
                compras: el FLEX y los cargos ya tienen su línea. */}
            {(() => {
              const planes = [...new Set(cuotasVisibles.map(q => grupoDeCuota(q.comp, q.n)))]
                .filter(g => g !== 'flex' && g !== 'cargo')
                .sort(ordenDeGrupo)
              if (planes.length === 0 || true) return null   // Analisador: la lista de abajo ya va por plan
              return (
                <div className="mt-2.5 pt-2.5 border-t border-brand-100">
                  <button onClick={() => setVerPorPlan(v => !v)}
                          className="text-aux text-gray-600 hover:text-gray-900 transition-opacity">
                    {verPorPlan ? '▴ Ocultar' : '▾ Ver'} por plan de cuotas ({planes.length})
                  </button>
                  {verPorPlan && (
                    <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {planes.map(plan => {
                        const delPlan = cuotasVisibles.filter(q => grupoDeCuota(q.comp, q.n) === plan)
                        const subtotal = delPlan.reduce((s2, q) => s2 + q.montoCuota, 0)
                        const pct = totalVisible ? (subtotal / totalVisible) * 100 : 0
                        const activo = filtroCuotas === plan
                        return (
                          <button key={plan} onClick={() => setFiltroCuotas(f => f === plan ? 'todas' : plan)}
                                  className={`text-left rounded-lg px-2 py-2 border transition-colors ${
                                    activo ? 'bg-brand-100 border-brand-300' : 'bg-white border-brand-100 hover:border-brand-300'
                                  }`}
                                  title="Tocá para ver solo este plan en la lista">
                            <p className="text-aux text-gray-600 truncate">{labelDeGrupo(plan, delPlan.length)}{activo ? ' ✓' : ''}</p>
                            <p className="text-aux font-bold mt-0.5">{fmt(subtotal, tarjeta.moneda)}</p>
                            <p className="text-nota text-gray-500">{pct.toFixed(0)}% del total</p>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
          </PlegadoSiSimple>
            )
          })()}

          {/* v2.49.4: planes que TERMINAN en este resumen (última cuota) */}
          {(() => {
            const ultimas = cuotasDelMes.filter(q => q.n > 1 && q.k === q.n)
            if (ultimas.length === 0) return null
            const liberado = ultimas.reduce((s2, q) => s2 + q.montoCuota, 0)
            return (
              // v2.723.0: secundario — todavía está comprometido, se libera DESPUÉS.
              // Con el degradé verde competía con el total a pagar.
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-emerald-50 border border-emerald-100 rounded-lg">
                <div className="min-w-0">
                  <p className="text-aux text-gray-700">🔚 {ultimas.length} {ultimas.length === 1 ? 'plan termina' : 'planes terminan'} en este resumen</p>
                  <p className="text-nota text-gray-500">Se libera por mes desde el próximo</p>
                </div>
                <p className="text-aux font-bold text-emerald-700 whitespace-nowrap">+{fmt(liberado, tarjeta.moneda)}<span className="font-normal text-gray-500">/mes</span></p>
              </div>
            )
          })()}

          {/* v2.44.0: cuotas del mes agrupadas por plan — v2.62.0: usa cuotasVisibles */}
          {(() => {
            const faltanControlar = agruparPor === 'lista'
              ? cuotasDelMes.filter(q => !tildadosMes.has(claveFila(q))).length
              : cuotasDelMes.filter(q => !q.comp.controlado).length
            // v2.857.0: los punteados de este resumen que siguen en la lista
            const punteadosMes = cuotasDelMes.filter(q => tildadosMes.has(claveFila(q))).length
            const destildarPunteo = async () => {
              if (!await confirmar(`¿Destildar los ${punteadosMes} renglones punteados del resumen de ${mesLabel(mesKey)}?\n\nLos ✅ controlados de la vista por plan NO se tocan.`)) return
              guardarPunteo({ ...punteo, tildados: [] }, 'todos')
            }
            return (
            <div className="space-y-3">
              {/* v2.234.0: cómo ordenar la lista + destildar los ✅ en bloque
                  v2.535.0: y el filtro de lo que falta controlar. Esta fila se
                  dibuja SIEMPRE —aunque el filtro deje la lista vacía— porque
                  si no, apagarlo sería imposible: el botón se iría con la lista. */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 flex-wrap">
                  {/* Analisador: UNA fila para cómo se ve la lista (antes: Ordenar + tres solapas).
                      Por monto / Por fecha = lista corrida, sin cortar por plan: así el orden se nota. */}
                  <span className="text-aux text-gray-500">Ver</span>
                  {[
                    { id: 'plan',  label: '▭ Por plan',        activo: agruparPor !== 'lista' && !plano, ir: () => { setAgruparPor('plan'); setPlano(false) } },
                    { id: 'monto', label: '💰 Por monto',      activo: agruparPor !== 'lista' && plano && orden === 'monto', ir: () => { setAgruparPor('plan'); setPlano(true); setOrden('monto') } },
                    { id: 'fecha', label: '📅 Por fecha',      activo: agruparPor !== 'lista' && plano && orden === 'fecha', ir: () => { setAgruparPor('plan'); setPlano(true); setOrden('fecha') } },
                    { id: 'lista', label: '📄 Como el resumen', activo: agruparPor === 'lista', ir: () => { setAgruparPor('lista'); setPlano(false) } },
                  ].map(o => (
                    <button key={o.id} onClick={o.ir} aria-pressed={o.activo} data-ver-lista={o.id}
                            className={`text-aux px-2 py-1.5 rounded-full border transition-colors ${
                              o.activo ? 'bg-slate-700 border-slate-700 text-white'
                                       : 'bg-white border-gray-200 text-gray-500 hover:border-gray-400'}`}>
                      {o.label}
                    </button>
                  ))}
                  {/* v2.535.0: FILTRA, no ordena. Punteando contra el papel del
                      banco lo que se quiere es que la lista se vaya vaciando. */}
                  <button onClick={() => setSoloSinControlar(v => !v)}
                          title={soloSinControlar
                            ? 'Ver todos los del resumen'
                            : 'Ver solo lo que todavía no controlaste contra el resumen'}
                          className={`text-aux px-2 py-1.5 rounded-full border transition-colors ml-1 ${
                            soloSinControlar ? 'bg-emerald-600 border-emerald-600 text-white'
                                             : 'bg-white border-gray-200 text-gray-500 hover:border-emerald-400'}`}>
                    ☐ Solo sin controlar{faltanControlar > 0 ? ` (${faltanControlar})` : ''}
                  </button>
                </div>
                {agruparPor === 'lista' ? (punteadosMes > 0 && (
                  <button onClick={destildarPunteo} data-destildar-punteo
                          className="text-aux px-2 py-1.5 rounded-full border border-gray-200 text-gray-500 hover:text-rose-600 hover:border-rose-300 transition-colors"
                          title="Limpia el punteo de este resumen para volver a cruzarlo de cero. Los ✅ de la vista por plan no se tocan.">
                    ☐ Destildar los {punteadosMes} punteados
                  </button>
                )) : controladosDelMes.length > 0 && (
                  <button onClick={() => onDestildarControlados?.(controladosDelMes,
                            `el resumen de ${mesLabel(mesKey)}`)}
                          className="text-aux px-2 py-1.5 rounded-full border border-gray-200 text-gray-500 hover:text-rose-600 hover:border-rose-300 transition-colors"
                          title="Limpia las marcas de control de este resumen para volver a cruzarlo de cero. No borra ni modifica ningún gasto.">
                    ☐ Destildar los {controladosDelMes.length} ✅
                  </button>
                )}
              </div>
              {/* v2.379.0: con qué criterio se corta la lista. El plan de cuotas
                  lo decide el banco; los grupos los armás vos.
                  v2.380.0: se muestra SIEMPRE. Escondido hasta tener grupos, la
                  función existía pero no había forma de enterarse de que existía
                  salvo entrando a ⋯ Más a buscarla. Sin grupos, el botón lleva
                  a crearlos, que es lo que hace falta en ese momento. */}
              {/* v2.535.0: la lista vacía, con la puerta de salida puesta */}
              {cuotasVisibles.length === 0 && (
                soloSinControlar ? (
                  <div className="text-center py-4">
                    <p className="text-cuerpo font-semibold text-emerald-700">
                      🎉 No queda nada sin controlar en este resumen
                    </p>
                    <button onClick={() => setSoloSinControlar(false)}
                            className="text-aux text-brand-600 hover:text-brand-700 font-semibold mt-1 py-2">
                      Ver todos los {cuotasDelMes.length} igual →
                    </button>
                  </div>
                ) : (
                  <p className="text-center text-aux text-gray-500 py-4">Nada que mostrar con este filtro</p>
                )
              )}

              {/* Analisador: sin solapas Por plan / Mis grupos / Como el resumen: están en la fila "Ver" */}

              {agruparPor === 'grupo' && misGrupos.length > 0 && (
                <p className="text-aux text-gray-500 leading-relaxed">
                  Para ponerle un grupo a un gasto: el ⚙️ del movimiento → 🏷️ Mi grupo.
                  {onCrearGrupos && (
                    <button onClick={onCrearGrupos} className="ml-1 underline text-brand-600 hover:text-brand-700">
                      Administrar mis grupos
                    </button>
                  )}
                </p>
              )}

              {/* v2.540.0: la lista con la forma del resumen del banco. Es la
                  MISMA `cuotasVisibles` —mismos filtros— mostrada de otra
                  manera: para puntear renglón contra renglón, agrupar estorba. */}
              {agruparPor === 'lista' && (
                <>
                  <p className="text-aux text-gray-500 leading-relaxed">
                    Ordenada como el papel del banco. Tocá el ☐ de la izquierda para ir punteando
                    (es aparte del ✅ de la vista por plan) y ▲▼ para acomodar un renglón como lo
                    lista el banco. Tocá el nombre para ver el movimiento.
                  </p>
                  <ListaResumen cuotas={cuotasVisibles} fmt={fmt} moneda={tarjeta.moneda}
                                orden={ordenLista} onOrden={setOrdenLista} onVer={setViendo}
                                tildados={punteo.tildados} ordenManual={punteo.orden}
                                guardando={guardandoPunteo} onTildar={tildarFila}
                                onMover={(clave, delta) => {
                                  // El orden se arma sobre TODO el mes, no solo lo filtrado
                                  const nuevo = moverFila(cuotasDelMes, punteo.orden, clave, delta)
                                  if (nuevo) guardarPunteo({ ...punteo, orden: nuevo }, clave)
                                }} />
                </>
              )}

              {/* v2.231.0: los cargos financieros van a su propio grupo (rosa),
                  al final: no son un consumo de 1 pago */}
              {agruparPor !== 'lista' && (() => {
                // Las secciones salen del criterio elegido, pero se dibujan igual:
                // clave, etiqueta, estilo y las cuotas que caen adentro.
                const usarGrupos = agruparPor === 'grupo' && misGrupos.length > 0
                const seccionesDePlan = () => plano
                  ? [{ clave: 'todo', label: `🧾 ${orden === 'fecha' ? 'Por fecha' : 'Por monto'} · ${cuotasVisibles.length}`,
                       color: 'slate', cuotas: cuotasVisibles }]
                  : [...new Set(cuotasVisibles.map(q => grupoDeCuota(q.comp, q.n)))]
                    .sort(ordenDeGrupo)
                    .map(plan => {
                      const delPlan = cuotasVisibles.filter(q => grupoDeCuota(q.comp, q.n) === plan)
                      return {
                        clave: String(plan),
                        label: labelDeGrupo(plan, delPlan.length),
                        color: colorDeGrupo(plan, coloresPlan),
                        cuotas: delPlan,
                      }
                    })
                const seccionDeGrupo = (g, dentroDeFamilia) => ({
                  clave: g.clave,
                  // v2.538.0: adentro de una familia se muestra SOLO lo que
                  // cambia ("OCIO"), porque el techo ya dice el resto.
                  label: `${g.icono} ${dentroDeFamilia ? g.corto : g.nombre} · ${g.cantidad}`,
                  color: g.color,
                  cuotas: g.cuotas,
                })
                const dibujar = (sec) => {
                const est = ESTILOS_PLAN[sec.color] || ESTILOS_PLAN.slate
                const delPlan = [...sec.cuotas].sort(compararCuotas)
                const subtotal = delPlan.reduce((s2, q) => s2 + q.montoCuota, 0)
                const faltanControl = delPlan.filter(q => !q.comp.controlado).length
                const claveCerrado = `${agruparPor === 'grupo' && misGrupos.length > 0 ? 'grupo' : 'plan'}:${sec.clave}`
                const cerrado = planesCerrados.includes(claveCerrado)
                return (
                  <div key={sec.clave}>
                    {/* v2.536.0: el encabezado del plan es un BOTÓN de ancho
                        completo — el mismo que los renglones de abajo— y lo
                        pliega entero. Con 53 gastos en "1 pago", llegar a los de
                        12 cuotas era scrollear la lista completa. */}
                    <CabeceraPlan est={est} label={sec.label} faltanControl={faltanControl}
                                  total={fmt(subtotal, tarjeta.moneda)} cerrado={cerrado}
                                  onToggle={() => togglePlan(claveCerrado)} />
                    {/* v2.773.0: el plan contra los resúmenes de atrás. Solo
                        por plan y sin filtros: con un filtro el subtotal es de
                        una parte y la comparación sería del plan entero. */}
                    {!simple && !usarGrupos && cuotasVisibles.length === cuotasDelMes.length && comparacionPlanesT?.anterior && (() => {
                      const fila = comparacionPlanesT.filas.find(x => x.id === sec.clave)
                      return fila ? (
                        <div className="px-2.5 -mt-0.5 mb-1.5" data-comparacion-plan={sec.clave}>
                          <ComparacionDeFila anterior={comparacionPlanesT.anterior} fila={fila}
                                             titulo={`${sec.label} · ${tarjeta.nombre}`} />
                        </div>
                      ) : null
                    })()}
                    {/* ⚠️ v2.653.0: CUÁNTO DE ESTE SUBTOTAL ES TUYO.
                        El número del encabezado es el del BANCO y no se toca —es
                        lo que te va a cobrar—, pero si adentro hay compras que
                        hiciste para otro, solo no contesta "¿cuánto me duele a
                        mí?". Es la misma línea que ya está en la card de la
                        tarjeta desde la v2.556.0; faltaba justo acá, que es
                        donde uno mira las compras una por una.
                        Va AFUERA del botón a propósito: `CabeceraPlan` la mide
                        el humo de anchos a 412px con sus tres piezas. */}
                    {(() => {
                      const ter = repartoDeTerceros(delPlan, (q) => q.montoCuota)
                      if (!(ter.total > 0)) return null
                      const p2 = partirPorTercero(subtotal, ter.total)
                      return (
                        <p className="text-nota text-indigo-700 bg-indigo-50 border border-indigo-100
                                      rounded-lg px-2.5 py-1.5 mb-1.5 leading-tight"
                           title={ter.porPersona.map(x => `${x.nombre}: ${fmt(x.total, tarjeta.moneda)}`).join(' · ')}>
                          👤 {fmt(p2.terceros, tarjeta.moneda)} de esto son de otros
                          {ter.porPersona.length === 1 && ter.porPersona[0].nombre !== 'Sin nombre'
                            && ` (${ter.porPersona[0].nombre})`}
                          {' '}· tuyo <strong>{fmt(p2.tuyo, tarjeta.moneda)}</strong>
                        </p>
                      )
                    })()}
                    {/* Plegado NO se dibuja: con `hidden` los 53 renglones
                        seguirían armándose en cada render, que es justo el
                        costo que uno quiere sacarse de encima. */}
                    {/* v2.724.0: los renglones, suaves (el -50 del plan) y sin
                        caja propia: el color fuerte queda para el encabezado,
                        que es el índice. Cada compra no es una card. */}
                    <div className={`rounded-lg overflow-hidden divide-y divide-white ${cerrado ? '' : 'mb-1'}`}>
                      {(cerrado ? [] : delPlan).map((q) => (
                        <div key={`${q.comp.id}-${q.k}`} className={`px-2.5 py-2 ${(est.sel || '').split(' ')[0]}`}>
                          <div className="flex items-center gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="text-aux font-medium text-gray-800 truncate">{nombreEfectivo(q.comp)}</p>
                                {/* v2.388.0: el chip del plan se toca para CORREGIRLO.
                                    El resumen del banco a veces trae un renglón
                                    mal leído —una cuota que entró como 1 pago, o
                                    un consumo que se clasificó como interés— y
                                    hasta ahora había que abrir el ⚙️ y buscar. */}
                                <button onClick={(e) => { e.stopPropagation(); setCorrigiendo(q.comp) }}
                                        title="Tocá para corregir el plan de cuotas"
                                        className={`text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ${est.chip} hover:ring-2 hover:ring-gray-400 transition-all`}>
                                  {q.n === 1 ? '1 pago' : `${q.k}/${q.n}`} ✏️
                                </button>
                                {/* ⚠️ v2.653.0: LA MARCA DE "NO ES MÍA" SE TIENE QUE VER ACÁ.
                                    "Puse que no era mío pero igual me lo suma."
                                    Suma a propósito (el banco te lo cobra a vos,
                                    v2.556.0), pero en esta lista la marca no se
                                    dibujaba en ningún lado: no había forma de
                                    saber si había quedado puesta. Un dato que no
                                    se ve es un dato que no se puede confiar. */}
                                {esDeTercero(q.comp) && (
                                  <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 bg-indigo-100 text-indigo-700"
                                        title={terceroDe(q.comp)
                                          ? `Lo pagaste vos pero es de ${terceroDe(q.comp)}: te lo devuelve. Suma en la tarjeta porque el banco te lo cobra igual, pero NO cuenta como gasto tuyo.`
                                          : 'Lo pagaste vos pero es de otra persona: te lo devuelve. Suma en la tarjeta porque el banco te lo cobra igual, pero NO cuenta como gasto tuyo.'}>
                                    👤 {labelTercero(q.comp)}
                                  </span>
                                )}
                                {q.n > 1 && q.k === q.n && (
                                  <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 bg-emerald-600 text-white">
                                    🔚 última
                                  </span>
                                )}
                                {/* v2.534.0: por qué la cuota 2 aparece recién
                                    acá — el banco no la cobró en su mes y se
                                    fue al final del plan. */}
                                {q.salteada && (
                                  <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 bg-amber-500 text-white"
                                        data-chip-salteada
                                        title={q.reubicada
                                          ? `No te la cobraron en ${mesLabel(q.mesOriginal)}: te la cobraron en ${mesLabel(q.mesVence)}`
                                          : 'No te la cobraron en su mes: pasó al final del plan'}>
                                    {q.reubicada ? `↪️ era de ${mesLabel(q.mesOriginal).replace(/ de \d{4}$/, '')}` : '🚫 corrida al final'}
                                  </span>
                                )}
                                {/* v2.856.0: el banco corrió el plan por una cuota no cobrada */}
                                {q.corrida && !q.salteada && (
                                  <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 bg-amber-100 text-amber-800"
                                        title="El banco corrió el plan por una cuota que no te cobró en su mes">
                                    ↪️ plan corrido
                                  </span>
                                )}
                                {/* v2.527.1: acá había un chip "✅" y otro
                                    "⏭️ corrido" que decían lo mismo que los
                                    botones de abajo —que ya se pintan cuando
                                    están activos—. El estado se dice una vez. */}
                              </div>
                              {q.comp.nombre_real && q.comp.receptor && q.comp.nombre_real !== q.comp.receptor && (
                                <p className="text-nota text-gray-500 truncate">🧾 {q.comp.receptor}</p>
                              )}
                              <p className="text-nota text-gray-500">
                                {isoADDMM(q.comp.fecha)}{q.n > 1 ? ` · total ${fmt(q.comp.monto, tarjeta.moneda)}` : ''}
                              </p>
                              {/* v2.233.0: comprado justo el día del cierre. El banco lo
                                  manda a un resumen o al otro según cuándo lo procese, así
                                  que hay que decidirlo a mano. */}
                              {!q.comp.pasa_al_siguiente && Number(diaCierre) >= 1
                               && Number(String(q.comp.fecha || '').slice(8, 10)) === Number(diaCierre) && (
                                <p className="text-nota text-amber-600">
                                  📅 Comprado el día del cierre — si no figura en este resumen, tocá ⏭️
                                </p>
                              )}
                              <ConceptoEditable comp={q.comp} />
                              {q.n > 1 && (
                                <div className="h-1 bg-white/80 rounded-full overflow-hidden mt-1 max-w-[120px]">
                                  <div className="h-full bg-slate-500 rounded-full" style={{ width: `${(q.k / q.n) * 100}%` }} />
                                </div>
                              )}
                              {/* v2.527.1: las de puntear, del lado del nombre */}
                              <Controles comp={q.comp} />
                            </div>
                            <div className="text-right flex-shrink-0 space-y-1">
                              <p className="text-aux font-bold text-gray-900 tabular-nums">{fmt(q.montoCuota, tarjeta.moneda)}</p>
                              <Edicion comp={q.comp} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
                }
                if (!usarGrupos) return <div className="space-y-3">{seccionesDePlan().map(dibujar)}</div>
                // v2.538.0: en "Por mis grupos", los que comparten el prefijo
                // ("1 pago - OCIO", "1 pago - Supermercado") van abajo de UN
                // techo plegable. Una familia de uno se dibuja como estaba.
                return <div className="space-y-3">{agruparEnFamilias(agruparCuotasPorGrupo(cuotasVisibles, misGrupos)).map(fam => {
                  if (fam.sola) return dibujar(seccionDeGrupo(fam.grupos[0], false))
                  const claveFam = `familia:${fam.clave}`
                  const cerradaFam = planesCerrados.includes(claveFam)
                  const cuotasFam = fam.grupos.flatMap(g => g.cuotas)
                  return (
                    <div key={fam.clave}>
                      <CabeceraPlan est={EST_FAMILIA} label={`🗂️ ${fam.familia} · ${fam.grupos.length} grupos`}
                                    faltanControl={cuotasFam.filter(q => !q.comp.controlado).length}
                                    total={fmt(cuotasFam.reduce((s2, q) => s2 + q.montoCuota, 0), tarjeta.moneda)}
                                    cerrado={cerradaFam} onToggle={() => togglePlan(claveFam)} />
                      {!cerradaFam && (
                        <div className="pl-2 border-l-2 border-gray-200 space-y-2">
                          {fam.grupos.map(g => dibujar(seccionDeGrupo(g, true)))}
                        </div>
                      )}
                    </div>
                  )
                })}</div>
              })()}
            </div>
          )})()}

          {/* Pagos de resumen hechos ese mes */}
          {pagosDelMes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-aux text-gray-500 uppercase">💰 Pagos de resumen este mes</p>
              {pagosDelMes.map(p => (
                <div key={p.id} className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-100 rounded-lg">
                  <p className="text-aux text-emerald-800">{p.fecha} · {p.concepto || 'Pago de resumen'}</p>
                  <p className="text-aux font-bold text-emerald-700">-{fmt(p.monto, tarjeta.moneda)}</p>
                </div>
              ))}
            </div>
          )}

          {/* v2.61.0: modal de filtros del resumen (tipo + comercio) */}
          {showFiltros && (() => {
            const comercios = [...new Set(cuotasDelMes.map(q => nombreEfectivo(q.comp)))].sort((a, b) => a.localeCompare(b))
            const tipos = [
              { id: 'todas',  label: 'Todas' },
              { id: 'cuotas', label: '💳 Solo en cuotas' },
              { id: 'unpago', label: '🧾 Solo 1 pago' },
              { id: 'ultima', label: '🔚 Última cuota' },
              ...(mesKey === sumarMeses(hoyMes(), 1) ? [{ id: 'nuevas', label: '🛒 Compras de este mes' }] : []),
            ]
            return (
              <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
                   style={{ background: 'rgba(0,0,0,0.5)' }}
                   onClick={(e) => e.target === e.currentTarget && setShowFiltros(false)}>
                <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto p-5 space-y-4" style={{ maxHeight: '85dvh' }}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-titulo font-semibold text-gray-900">🔍 Filtrar resumen</h3>
                    <button onClick={() => setShowFiltros(false)} className="text-gray-500 hover:text-gray-600 text-xl leading-none">✕</button>
                  </div>

                  <div>
                    <p className="text-aux text-gray-500 uppercase mb-1.5">Tipo</p>
                    <div className="flex flex-wrap gap-1.5">
                      {tipos.map(f => (
                        <button key={f.id} onClick={() => setFiltroCuotas(f.id)}
                                className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                                  filtroCuotas === f.id ? 'bg-slate-800 text-white' : 'bg-white text-gray-600 border border-gray-200'
                                }`}>{f.label}</button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-aux text-gray-500 uppercase mb-1.5">Comercio / nombre</p>
                    {comercios.length === 0 ? (
                      <p className="text-aux text-gray-500">Sin ítems en este resumen</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                        <button onClick={() => setFiltroComercio(null)}
                                className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors ${
                                  !filtroComercio ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                                }`}>Todos</button>
                        {comercios.map(nom => (
                          <button key={nom} onClick={() => setFiltroComercio(f => f === nom ? null : nom)}
                                  className={`px-2.5 py-2 rounded-full text-aux font-medium transition-colors truncate max-w-[200px] ${
                                    filtroComercio === nom ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                                  }`}>🏪 {nom}</button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button onClick={() => { setFiltroCuotas('todas'); setFiltroComercio(null) }}
                            className="btn-secondary flex-1 justify-center text-aux">Limpiar</button>
                    <button onClick={() => setShowFiltros(false)}
                            className="btn-primary flex-1 justify-center text-aux">Ver resultados</button>
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {/* v2.49.0: resumen cronológico completo — gastos y pagos mezclados,
          ordenados por fecha y hora, con plan, valor de cuota, total y descripción */}
      {menuDe && (
        <MenuDelRenglon comp={(comprobantes || []).find(c => c.id === menuDe.id) || menuDe} onCerrar={() => setMenuDe(null)}
                        onVer={setViendo} onEditar={onEditarGasto} onEliminar={onEliminarGasto}
                        onCambiarResumen={setEligiendoResumen} onControlar={toggleControlado} />
      )}
      {simple && tab === 'mes' && (
        <button onClick={() => setTab('todos')} data-todos-los-movimientos
                className="w-full py-2 rounded-xl border border-gray-200 bg-white text-aux font-semibold text-gray-700 hover:border-brand-300">
          🧾 Todos los movimientos de la tarjeta ({gastos.length + pagos.length})
        </button>
      )}
      {tab === 'todos' && (() => {
        // v2.50.0: cronológico puro — lo del mes en curso o del resumen vive en 📅 Resumen
        // v2.57.0: orden cronológico ASCENDENTE (menor a mayor) para cruzar
        // renglón a renglón contra el resumen del banco, que también va así
        const movs = [
          ...gastos.map(g => ({ esPago: false, comp: g })),
          ...pagos.map(p => ({ esPago: true, comp: p })),
        ].sort((a, b) =>
          `${a.comp.fecha || ''} ${a.comp.hora || '00:00'}`.localeCompare(`${b.comp.fecha || ''} ${b.comp.hora || '00:00'}`)
        )
        const controlados = movs.filter(m => m.comp.controlado).length
        return (
          <div className="space-y-1.5">
            {cantImportados > 0 && (
              <button onClick={onBorrarImportados}
                      className="w-full p-2 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600 font-medium hover:bg-rose-100 transition-colors">
                🗑️ Borrar los {cantImportados} gastos importados de resúmenes (para reimportar limpio)
              </button>
            )}
            {movs.length > 0 && (
              <div className="flex items-center justify-between px-1 text-aux text-gray-500">
                <span>📅 Ordenados por fecha ↑ (menor a mayor)</span>
                <span className={controlados === movs.length ? 'text-emerald-600 font-medium' : ''}>
                  {controlados === movs.length ? '✅ todos controlados' : `✅ ${controlados}/${movs.length} controlados`}
                </span>
              </div>
            )}
            {movs.length === 0 && (
              <p className="text-center text-aux text-gray-500 py-4">Sin movimientos en esta tarjeta</p>
            )}
            {movs.map(({ esPago, comp }) => {
              if (esPago) {
                return (
                  <div key={comp.id} className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full bg-emerald-200 text-emerald-800 flex-shrink-0">💰 Pago</span>
                        {comp.controlado && (
                          <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full bg-emerald-600 text-white flex-shrink-0" title="Controlado contra el resumen">✅</span>
                        )}
                        <p className="text-aux font-medium text-emerald-900 truncate">{comp.concepto || 'Pago de resumen'}</p>
                      </div>
                      <p className="text-aux text-emerald-700/70 mt-0.5"><FechaEditable comp={comp} />{comp.hora ? ` · ${comp.hora} hs` : ''}</p>
                    </div>
                    <p className="text-aux font-bold text-emerald-700 flex-shrink-0 ml-2">-{fmt(comp.monto, tarjeta.moneda)}</p>
                  </div>
                )
              }
              const n = Math.max(Number(comp.cuotas) || 1, 1)
              const cuotas = cuotasDelGasto(comp, tarjeta)
              const pagadas = cuotas.filter(q => q.mesVence < hoyMes()).length
              const finalizado = esFinalizado(comp)
              const montoCuota = (Number(comp.monto) || 0) / n
              const est = ESTILOS_PLAN[colorDePlan(n)]
              return (
                <div key={comp.id} className={`p-2.5 rounded-lg ${est.fondo} ${finalizado ? 'opacity-60' : ''}`}>
                  <div className="flex items-center gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-aux font-medium text-gray-800 truncate">{nombreEfectivo(comp)}</p>
                        <span className={`text-nota font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ${est.chip}`}>
                          {n === 1 ? '1 pago' : `${n}×`}
                        </span>
                        {String(comp.fecha || '').slice(0, 7) === hoyMes() && !esImportado(comp) && (
                          <span className="text-nota font-semibold px-1.5 py-0.5 rounded-full bg-amber-500 text-white flex-shrink-0"
                                title="Movimiento nuevo cargado este mes (no vino de un resumen importado)">
                            🆕 del mes
                          </span>
                        )}
                        {/* v2.527.1: el chip "✅" salió — lo dice el botón de
                            abajo, que se pinta de verde cuando está marcado. */}
                        {finalizado && <span className="text-nota text-emerald-700 font-semibold flex-shrink-0">✓ pagado</span>}
                      </div>
                      {comp.nombre_real && comp.receptor && comp.nombre_real !== comp.receptor && (
                        <p className="text-nota text-gray-500 truncate">🧾 {comp.receptor}</p>
                      )}
                      <p className="text-aux text-gray-500 mt-0.5">
                        <FechaEditable comp={comp} />{comp.hora && comp.hora !== '00:00' ? ` · ${comp.hora} hs` : ''}
                        {n > 1 && !finalizado ? ` · va por la cuota ${Math.min(pagadas + 1, n)} de ${n}` : ''}
                        {comp.categoria && comp.categoria !== 'otro' ? ` · ${comp.categoria}` : ''}
                      </p>
                      <ConceptoEditable comp={comp} />
                      {n > 1 && !finalizado && (
                        <div className="h-1 bg-white/80 rounded-full overflow-hidden mt-1 max-w-[140px]">
                          <div className="h-full bg-slate-600 rounded-full" style={{ width: `${(pagadas / n) * 100}%` }} />
                        </div>
                      )}
                      <Controles comp={comp} />
                    </div>
                    <div className="text-right flex-shrink-0 space-y-0.5">
                      {n > 1 ? (
                        <>
                          <p className="text-aux font-bold text-gray-800">{fmt(montoCuota, tarjeta.moneda)}<span className="text-nota font-normal text-gray-500">/cuota</span></p>
                          <p className="text-aux text-gray-500">total {fmt(comp.monto, tarjeta.moneda)}</p>
                        </>
                      ) : (
                        <p className="text-aux font-bold text-gray-800">{fmt(comp.monto, tarjeta.moneda)}</p>
                      )}
                      <Edicion comp={comp} />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )
      })()}

      {/* v2.388.0: corregir el plan de un gasto sin salir de la lista */}
      {corrigiendo && (
        <ModalCorregirPlan comp={corrigiendo} tarjeta={tarjeta}
                           onGuardar={async (cambios) => {
                             await onGuardarCampos?.(corrigiendo, cambios)
                             setCorrigiendo(null)
                           }}
                           onClose={() => setCorrigiendo(null)} />
      )}

      {/* v2.525.0: EL MOVIMIENTO ORIGINAL DE ESTA CUOTA.
          Es el MISMO modal que se abre desde Movimientos —no una copia— así que
          muestra lo de siempre: cuenta, categoría, finalidad, comprobante, en
          qué secciones aparece. Y editar desde acá sigue siendo el ⚙️, que es
          el editor de la tarjeta (monto, cuotas, fecha, comercio). */}
      {eligiendoResumen && (
        <ModalElegirResumen comp={eligiendoResumen} tarjeta={tarjeta} fmt={fmt}
                            onElegir={(campos) => moverAResumen(eligiendoResumen, campos)}
                            onClose={() => setEligiendoResumen(null)} />
      )}
      {viendo && (
        <ComprobanteModal comprobante={viendo}
                          onClose={() => setViendo(null)}
                          onEditar={() => { const c = viendo; setViendo(null); setEditandoMov(c) }}
                          onEliminar={() => { const c = viendo; setViendo(null); onEliminarGasto?.(c) }} />
      )}

      {/* v2.532.0: EL EDITOR DEL MOVIMIENTO, no el de la tarjeta.
          Acá el ✏️ del detalle abría `ModalEditarGasto` —lo mismo que la ⚙️ de
          la fila— así que desde el movimiento no había forma de llegar a su
          categoría, su finalidad, su cuenta o el servicio al que se imputa.
          Son dos editores para dos cosas:
            ⚙️  el de la TARJETA: monto, cuotas, fecha, comercio, controlado
            ✏️  el del MOVIMIENTO: todo lo demás, igual que desde Movimientos */}
      {editandoMov && (
        <ModalEditarComprobante comprobante={editandoMov}
                                onClose={() => setEditandoMov(null)}
                                onSaved={() => setEditandoMov(null)} />
      )}
    </div>
  )
}
