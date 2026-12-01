import { lazy, Suspense, useEffect, useState } from 'react'
import { APP_VERSION } from '../data/version'
import TarjetasSuite from '../components/Analisis/TarjetasSuite'
import ModalEditarCuenta from '../components/Cuentas/ModalEditarCuenta'
import Pie from '../componentes/Pie'
import BloqueoApp from '../components/UI/BloqueoApp'

const ModalNovedades = lazy(() => import('../components/UI/ModalNovedades'))
const ModalAjustes = lazy(() => import('../componentes/ModalAjustes'))

// Como el Layout del Gestor: la última versión que vio ESTE dispositivo.
const VERSION_VISTA = 'analisador_ultimaVersionVista'

export default function Inicio() {
  const [creando, setCreando] = useState(false)
  const [ajustes, setAjustes] = useState(false)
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
      <main className="mx-auto max-w-4xl px-4 py-4">
        <TarjetasSuite />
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
