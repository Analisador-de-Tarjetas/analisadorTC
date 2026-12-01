import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { VERSION } from '../version'
import TarjetasSuite from '../components/Analisis/TarjetasSuite'
import ModalEditarCuenta from '../components/Cuentas/ModalEditarCuenta'
import Novedades from '../componentes/Novedades'
import Pie from '../componentes/Pie'

export default function Inicio() {
  const { user, logout } = useAuth()
  const [verNovedades, setVerNovedades] = useState(false)
  const [creando, setCreando] = useState(false)
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-2">
          <h1 className="text-titulo font-semibold text-gray-900">💳 Mis tarjetas</h1>
          <div className="flex items-center gap-1">
            <button onClick={() => setCreando(true)}
              className="rounded-lg bg-brand-600 px-3 py-2 text-aux font-medium text-white active:bg-brand-700">
              ➕ Nueva tarjeta
            </button>
            <button onClick={logout} className="rounded-lg px-3 py-2 text-aux text-gray-500" title={user?.email}>Salir</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-4">
        <TarjetasSuite />
        <button onClick={() => setVerNovedades(true)} className="mt-6 w-full py-2 text-nota text-gray-500">
          v{VERSION} · novedades
        </button>
        <Pie />
      </main>
      {creando && <ModalEditarCuenta tipoInicial="tarjeta_credito" onClose={() => setCreando(false)} />}
      {verNovedades && <Novedades alCerrar={() => setVerNovedades(false)} />}
    </div>
  )
}
