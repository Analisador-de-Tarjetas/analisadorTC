// Analisador: los ajustes de la cuenta. Por ahora, el 🔒 candado del Gestor (AjustesCandado,
// PIN o huella/cara, por dispositivo) y cerrar sesión.
import { useEffect, useState } from 'react'
import { confirmar } from '../components/UI/Dialogos'
import { borrarCuentaYDatos } from '../services/borrarCuenta'
import { useAuth } from '../context/AuthContext'
import AjustesCandado from '../components/UI/AjustesCandado'

export default function ModalAjustes({ onClose }) {
  const { user, logout } = useAuth()
  const [borrando, setBorrando] = useState('')
  const [errorBorrar, setErrorBorrar] = useState('')
  const borrarTodo = async () => {
    if (!await confirmar('¿Borrar tu cuenta y TODOS tus datos?\n\nSe borran tus tarjetas, compras, cuotas e importaciones. No se puede deshacer.')) return
    if (!await confirmar('🛑 Última confirmación: ¿borrar todo para siempre?')) return
    setErrorBorrar('')
    try {
      await borrarCuentaYDatos(setBorrando)
      window.location.replace('/')
    } catch (e) {
      console.error(e)
      setBorrando('')
      setErrorBorrar(e?.code === 'auth/popup-closed-by-user'
        ? 'Cancelaste la confirmación de Google: no se borró nada.'
        : 'No pude terminar de borrar. Revisá la conexión y probá de nuevo (lo que se borró, quedó borrado).')
    }
  }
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
          <div className="pt-4 border-t border-gray-100 space-y-2" data-borrar-cuenta>
            <p className="text-aux font-semibold text-gray-800">🗑️ Borrar mi cuenta</p>
            <p className="text-aux text-gray-500">Borra tu cuenta y todos tus datos de nuestros servidores, para siempre.</p>
            <button onClick={borrarTodo} disabled={!!borrando}
                    className="w-full py-2 rounded-xl border border-rose-200 text-aux font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60">
              {borrando || 'Borrar mi cuenta y todos mis datos'}
            </button>
            {errorBorrar && <p className="text-aux text-rose-600">{errorBorrar}</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
