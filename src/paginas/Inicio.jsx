import { lazy, Suspense, useEffect, useState } from 'react'
import { APP_VERSION } from '../data/version'
import BotonOcultarMontos from '../components/UI/BotonOcultarMontos'
import LoadingSpinner from '../components/UI/LoadingSpinner'
import { NOMBRES } from '../data/nombres'
import { pantalla } from '../utils/pantallaLazy'
import { useRecordado } from '../hooks/useRecordado'
import ModalEditarCuenta from '../components/Cuentas/ModalEditarCuenta'
import { useCuentas } from '../context/CuentasContext'
import Pie from '../componentes/Pie'
import BloqueoApp from '../components/UI/BloqueoApp'

const ModalNovedades = lazy(() => import('../components/UI/ModalNovedades'))
const ModalAjustes = lazy(() => import('../componentes/ModalAjustes'))
const DecidirTarjetas = pantalla(() => import('../components/Analisis/DecidirTarjetas'))
// Cada sección baja cuando se abre: el Inicio no carga la suite entera.
const TarjetasSuite = pantalla(() => import('../components/Analisis/TarjetasSuite'))
const MovimientosTarjeta = pantalla(() => import('../components/Analisis/MovimientosTarjeta'))
const PanoramaTarjetas = pantalla(() => import('../components/Analisis/PanoramaTarjetas'))
const EvolucionUnPago = pantalla(() => import('../components/Analisis/unPago/EvolucionUnPago'))

const PanelInicio = lazy(() => import('./PanelInicio'))
const ModalLeerResumen = lazy(() => import('../components/Analisis/tarjetas/ModalLeerResumen'))

// Tres secciones. Decidir, Estado y 1 pago (del Gestor) son HERRAMIENTAS: se abren desde el Inicio.
const BOTONES_SECCION = [
  { id: 'inicio',      icono: '🏠', label: 'Inicio',      on: 'bg-gradient-to-br from-brand-600 to-indigo-700 text-white' },
  { id: 'tarjetas',    icono: '💳', label: 'Tarjetas',    on: 'bg-slate-800 text-white' },
  { id: 'movimientos', icono: '🧾', label: 'Movimientos', on: 'bg-blue-600 text-white' },
]
const HERRAMIENTAS = {
  decidir:  '🧠 ¿Me conviene esta compra?',
  panorama: `${NOMBRES.estadoTarjetas.icono} Estado completo`,
  unpago:   '🛒 Compras en 1 pago',
}
const Girando = () => <div className="flex justify-center py-12"><LoadingSpinner /></div>

// Como el Layout del Gestor: la última versión que vio ESTE dispositivo.
const VERSION_VISTA = 'analisador_ultimaVersionVista'

export default function Inicio() {
  const [creando, setCreando] = useState(false)
  const [ajustes, setAjustes] = useState(false)
  const [menuAgregar, setMenuAgregar] = useState(false)
  // 📥 Empezar con el PDF: se lee el resumen, se crea (o elige) la tarjeta y la importación queda
  // pendiente hasta que la suite tenga esa tarjeta; ahí abre la conciliación del Gestor.
  const [empezando, setEmpezando] = useState(false)
  const [importarPendiente, setImportarPendiente] = useState(null)   // { tarjetaId, analisis }
  const { cuentas = [], crear } = useCuentas() || {}
  const tarjetasExistentes = cuentas.filter(c => c.tipo === 'tarjeta_credito')
  const crearEImportar = async ({ config, analisis, destinoId }) => {
    const id = destinoId || await crear({
      tipo: 'tarjeta_credito', nombre: (config.nombre || 'Mi tarjeta').trim(), banco: config.banco || '',
      diaCierre: Number(config.diaCierre) || null, diaVencimiento: Number(config.diaVencimiento) || null,
      limite: Number(config.limite) || 0, moneda: 'ARS',
    })
    if (!id) throw new Error('sin id')
    setImportarPendiente({ tarjetaId: id, analisis })
    setEmpezando(false)
    setSeccion('tarjetas')
  }
  const [seccionGuardada, setSeccion] = useRecordado('analisador_seccion', 'inicio')
  const seccion = seccionGuardada || 'inicio'
  const esHerramienta = seccion in HERRAMIENTAS
  const botonActivo = esHerramienta ? 'inicio' : seccion
  const [novedades, setNovedades] = useState(null) // null | 'nueva' | 'historial'

  // Versión nueva → se muestra sola lo que cambió (una vez por dispositivo).
  useEffect(() => {
    let vista = null
    try { vista = localStorage.getItem(VERSION_VISTA) } catch { /* sin storage: no se muestra */ return }
    if (vista === APP_VERSION) return
    const t = setTimeout(() => setNovedades('nueva'), 800)
    return () => clearTimeout(t)
  }, [])

  const cerrarNovedades = () => {
    setNovedades(null)
    try { localStorage.setItem(VERSION_VISTA, APP_VERSION) } catch { /* nada */ }
  }

  // Como el App del Gestor: el 🔒 candado envuelve todo lo que muestra datos.
  return (
    <BloqueoApp>
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2">
          {/* el número de versión, abajo del título: al lado no entraba con "➕ Agregar tarjeta" a 360 px */}
          <div className="flex min-w-0 flex-col leading-tight">
            <h1 className="whitespace-nowrap text-titulo font-semibold text-gray-900">💳 Mis tarjetas</h1>
            <button onClick={() => setNovedades('historial')} title="Ver notas de versión"
              className="self-start text-nota font-medium text-gray-500 hover:text-brand-600" data-version>
              v{APP_VERSION} · novedades
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <div className="relative">
              <button onClick={() => setMenuAgregar(v => !v)} aria-expanded={menuAgregar} data-agregar-tarjeta
                className="rounded-lg bg-brand-600 px-3 py-2 text-aux font-medium text-white active:bg-brand-700 whitespace-nowrap">
                ➕ Agregar tarjeta
              </button>
              {menuAgregar && (<>
                <div className="fixed inset-0 z-40" onClick={() => setMenuAgregar(false)} aria-hidden />
                <div className="absolute right-0 mt-1.5 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl bg-white shadow-xl ring-1 ring-gray-200 p-1.5" data-menu-agregar>
                  <button onClick={() => { setMenuAgregar(false); setEmpezando(true) }} data-agregar-pdf
                          className="w-full text-left rounded-lg p-3 hover:bg-brand-50">
                    <span className="block text-aux font-semibold text-gray-900">📥 Con el PDF del resumen</span>
                    <span className="block text-nota text-gray-500 mt-0.5">La armamos sola, con todas sus cuotas. El PDF no sale de tu teléfono.</span>
                  </button>
                  <button onClick={() => { setMenuAgregar(false); setCreando(true) }} data-agregar-manual
                          className="w-full text-left rounded-lg p-3 hover:bg-gray-50">
                    <span className="block text-aux font-semibold text-gray-900">✍️ Manual</span>
                    <span className="block text-nota text-gray-500 mt-0.5">Nombre, banco, cierre y vencimiento. Las compras las cargás vos.</span>
                  </button>
                </div>
              </>)}
            </div>
            <button onClick={() => setAjustes(true)} aria-label="Ajustes" title="Ajustes: candado y cerrar sesión"
              className="rounded-lg px-2 py-2 text-cuerpo text-gray-600 hover:bg-gray-100" data-abrir-ajustes>⚙️</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-4 space-y-4">
        <div className="grid grid-cols-3 gap-1 sm:gap-1.5" data-secciones-tarjeta>
          {BOTONES_SECCION.map(b => (
            <button key={b.id} onClick={() => setSeccion(b.id)} aria-pressed={botonActivo === b.id}
                    className={`py-2 px-0.5 rounded-xl flex flex-col items-center gap-0.5 font-semibold transition-colors min-w-0 ${
                      botonActivo === b.id ? b.on : 'bg-white text-gray-600 border border-gray-200'}`}>
              <span className="text-cuerpo leading-none">{b.icono}</span>
              <span className="text-nota truncate max-w-full">{b.label}</span>
            </button>
          ))}
        </div>
        {seccion === 'tarjetas' && (
          <div className="flex justify-end"><BotonOcultarMontos /></div>
        )}
        {esHerramienta && (
          <div className="flex items-center justify-between gap-2">
            <button onClick={() => setSeccion('inicio')} data-volver-inicio
                    className="py-2 text-aux font-semibold text-brand-700 hover:text-brand-800">← Inicio</button>
            <span className="text-aux font-semibold text-gray-700 truncate">{HERRAMIENTAS[seccion]}</span>
          </div>
        )}
        {seccion === 'inicio' && (
          <Suspense fallback={<Girando />}>
            <PanelInicio onIr={setSeccion} onNuevaTarjeta={() => setCreando(true)} onEmpezarConPdf={() => setEmpezando(true)} />
          </Suspense>
        )}
        {seccion === 'decidir' && <Suspense fallback={<Girando />}><DecidirTarjetas /></Suspense>}
        {seccion === 'tarjetas' && (
          <Suspense fallback={<Girando />}>
            <TarjetasSuite importarPendiente={importarPendiente} onImportarIniciado={() => setImportarPendiente(null)}
                           onEmpezarConPdf={() => setEmpezando(true)} />
          </Suspense>
        )}
        {seccion === 'movimientos' && <Suspense fallback={<Girando />}><MovimientosTarjeta /></Suspense>}
        {seccion === 'panorama' && <Suspense fallback={<Girando />}><PanoramaTarjetas /></Suspense>}
        {seccion === 'unpago' && <Suspense fallback={<Girando />}><EvolucionUnPago /></Suspense>}
        <Pie />
      </main>
      {creando && <ModalEditarCuenta tipoInicial="tarjeta_credito" onClose={() => setCreando(false)} />}
      {empezando && (
        <Suspense fallback={null}>
          <ModalLeerResumen tarjetasExistentes={tarjetasExistentes} onClose={() => setEmpezando(false)} onCrear={crearEImportar} />
        </Suspense>
      )}
      {ajustes && (
        <Suspense fallback={null}>
          <ModalAjustes onClose={() => setAjustes(false)} />
        </Suspense>
      )}
      {novedades && (
        <Suspense fallback={null}>
          <ModalNovedades modo={novedades} onClose={cerrarNovedades} />
        </Suspense>
      )}
    </div>
    </BloqueoApp>
  )
}
