import { lazy, Suspense, useEffect, useState } from 'react'
import { APP_VERSION } from '../data/version'
import TarjetasSuite from '../components/Analisis/TarjetasSuite'
import MovimientosTarjeta from '../components/Analisis/MovimientosTarjeta'
import PanoramaTarjetas from '../components/Analisis/PanoramaTarjetas'
import BotonOcultarMontos from '../components/UI/BotonOcultarMontos'
import LoadingSpinner from '../components/UI/LoadingSpinner'
import { NOMBRES } from '../data/nombres'
import { pantalla } from '../utils/pantallaLazy'
import { useRecordado } from '../hooks/useRecordado'
import ModalEditarCuenta from '../components/Cuentas/ModalEditarCuenta'
import Pie from '../componentes/Pie'
import BloqueoApp from '../components/UI/BloqueoApp'

const ModalNovedades = lazy(() => import('../components/UI/ModalNovedades'))
const ModalAjustes = lazy(() => import('../componentes/ModalAjustes'))
const DecidirTarjetas = pantalla(() => import('../components/Analisis/DecidirTarjetas'))
const EvolucionUnPago = pantalla(() => import('../components/Analisis/unPago/EvolucionUnPago'))

// Las secciones de 💳 Tarjeta del Gestor (AnalisisPage), sin 🤖 Analizar (era con IA).
const BOTONES_SECCION = [
  { id: 'decidir',     icono: '🧠', label: 'Decidir',  on: 'bg-gradient-to-br from-indigo-600 to-brand-700 text-white' },
  { id: 'tarjetas',    icono: '💳', label: 'Tarjetas', on: 'bg-slate-800 text-white' },
  { id: 'movimientos', icono: '🧾', label: 'Movim.',   on: 'bg-blue-600 text-white' },
  { id: 'panorama',    icono: NOMBRES.estadoTarjetas.icono, label: NOMBRES.estadoTarjetas.nombre, on: 'bg-purple-600 text-white' },
  { id: 'unpago',      icono: '🛒', label: '1 pago', on: 'bg-emerald-700 text-white' },
]
const Girando = () => <div className="flex justify-center py-12"><LoadingSpinner /></div>

// Como el Layout del Gestor: la última versión que vio ESTE dispositivo.
const VERSION_VISTA = 'analisador_ultimaVersionVista'

export default function Inicio() {
  const [creando, setCreando] = useState(false)
  const [ajustes, setAjustes] = useState(false)
  const [seccion, setSeccion] = useRecordado('analisador_seccion', 'tarjetas')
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
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-titulo font-semibold text-gray-900">💳 Mis tarjetas</h1>
            <button onClick={() => setNovedades('historial')} title="Ver notas de versión"
              className="toque text-aux font-medium text-gray-900 hover:text-brand-600" data-version>
              v{APP_VERSION}
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button onClick={() => setCreando(true)}
              className="rounded-lg bg-brand-600 px-3 py-2 text-aux font-medium text-white active:bg-brand-700">
              ➕ Nueva
            </button>
            <button onClick={() => setAjustes(true)} aria-label="Ajustes" title="Ajustes: candado y cerrar sesión"
              className="rounded-lg px-2 py-2 text-cuerpo text-gray-600 hover:bg-gray-100" data-abrir-ajustes>⚙️</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-4 space-y-4">
        <div className="grid grid-cols-5 gap-1 sm:gap-1.5" data-secciones-tarjeta>
          {BOTONES_SECCION.map(b => (
            <button key={b.id} onClick={() => setSeccion(b.id)} aria-pressed={seccion === b.id}
                    className={`py-2 px-0.5 rounded-xl flex flex-col items-center gap-0.5 font-semibold transition-colors min-w-0 ${
                      seccion === b.id ? b.on : 'bg-white text-gray-600 border border-gray-200'}`}>
              <span className="text-cuerpo leading-none">{b.icono}</span>
              <span className="text-nota truncate max-w-full">{b.label}</span>
            </button>
          ))}
        </div>
        {seccion === 'tarjetas' && (
          <div className="flex justify-end"><BotonOcultarMontos /></div>
        )}
        {seccion === 'decidir' && <Suspense fallback={<Girando />}><DecidirTarjetas /></Suspense>}
        {seccion === 'tarjetas' && <TarjetasSuite />}
        {seccion === 'movimientos' && <MovimientosTarjeta />}
        {seccion === 'panorama' && <PanoramaTarjetas />}
        {seccion === 'unpago' && <Suspense fallback={<Girando />}><EvolucionUnPago /></Suspense>}
        <Pie />
      </main>
      {creando && <ModalEditarCuenta tipoInicial="tarjeta_credito" onClose={() => setCreando(false)} />}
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
