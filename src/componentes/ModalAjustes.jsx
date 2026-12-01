// Analisador: los ajustes de la cuenta. Por ahora, el 🔒 candado del Gestor (AjustesCandado,
// PIN o huella/cara, por dispositivo) y cerrar sesión.
import { useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import AjustesCandado from '../components/UI/AjustesCandado'

export default function ModalAjustes({ onClose }) {
  const { user, logout } = useAuth()
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto animate-slide-up"
           style={{ maxHeight: '90dvh' }} data-ajustes>
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-titulo font-semibold text-gray-900">⚙️ Ajustes</h3>
            <p className="text-aux text-gray-500 truncate">{user?.email}</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar"
                  className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg">✕</button>
        </div>
        <div className="p-5 space-y-5">
          <AjustesCandado />
          <button onClick={logout} className="btn-secondary w-full justify-center text-rose-600">
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  )
}
