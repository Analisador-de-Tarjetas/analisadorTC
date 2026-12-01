// src/components/UI/BloqueoApp.jsx
// v2.333.0: la pantalla del candado.
//
// Envuelve toda la app: si el candado está activo, no se ve nada hasta que
// pongas la huella (o el PIN). Se pide al abrir la app y al volver del segundo
// plano después de los minutos configurados — igual que las apps de banco.

import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import {
  leerConfig, verificarBiometria, verificarPin, marcarFondo, venceElPermiso,
  venciPorInactividad, registrarFallo, limpiarFallos, segundosDeEspera, FALLOS_PARA_SALIR,
  registrarPin,
} from '../../utils/bloqueo'
import { reverificarConGoogle } from '../../services/reverificar' // v2.765.0
import { APP_NOMBRE } from '../../data/app' // v2.426.0

export default function BloqueoApp({ children }) {
  const { user, logout } = useAuth()
  const [cfg]        = useState(leerConfig)
  const [bloqueado, setBloqueado] = useState(() => leerConfig().activo)
  const [pin,   setPin  ] = useState('')
  const [error, setError] = useState(null)
  const [probando, setProbando] = useState(false)
  // v2.765.0: "Olvidé mi PIN" → Google te verifica → elegís uno nuevo
  const [reseteo, setReseteo] = useState(null) // null | 'verificando' | 'nuevo'
  const [nuevo, setNuevo] = useState('')

  const pedirHuella = useCallback(async () => {
    setError(null); setProbando(true)
    try {
      if (await verificarBiometria(cfg)) setBloqueado(false)
      else setError('No pude verificarte. Probá de nuevo.')
    } catch (e) {
      setError(e?.name === 'NotAllowedError'
        ? 'Cancelaste la verificación.'
        : 'Este dispositivo no pudo leer la huella ni la cara. Cerrá sesión y volvé a entrar si quedaste afuera.')
    } finally { setProbando(false) }
  }, [cfg])

  // Al volver del fondo: si pasó el tiempo, se vuelve a cerrar
  useEffect(() => {
    const alCambiar = () => {
      if (document.visibilityState === 'hidden') marcarFondo()
      else if (leerConfig().activo && venceElPermiso()) setBloqueado(true)
    }
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [])

  // v2.334.0: INACTIVIDAD CON LA PESTAÑA ABIERTA.
  //
  // El caso de la compu: dejás Chrome abierto con la app a la vista y te vas.
  // Ahí no hay `visibilitychange` que valga —la pestaña nunca se escondió— así
  // que la app quedaba abierta para siempre.
  //
  // Se mira el reloj cada 20 segundos en vez de programar un temporizador
  // largo: si la máquina se suspende, el temporizador se atrasa, pero la
  // diferencia de fechas no miente nunca.
  useEffect(() => {
    if (!leerConfig().activo) return
    let ultima = Date.now()
    const toque = () => { ultima = Date.now() }
    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']
    eventos.forEach(e => window.addEventListener(e, toque, { passive: true }))
    const reloj = setInterval(() => {
      if (venciPorInactividad(ultima)) setBloqueado(true)
    }, 20_000)
    return () => {
      eventos.forEach(e => window.removeEventListener(e, toque))
      clearInterval(reloj)
    }
  }, [])

  // Al abrir con huella, se pide sola: un toque menos
  useEffect(() => {
    if (bloqueado && cfg.metodo === 'biometria') pedirHuella()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!bloqueado) return children

  const olvideElPin = async () => {
    setError(null); setReseteo('verificando')
    try {
      if (await reverificarConGoogle()) { limpiarFallos(); setReseteo('nuevo') }
      else { setReseteo(null); setError('No pude verificarte con Google.') }
    } catch (e) { setReseteo(null); setError(e.message) }
  }
  const guardarNuevo = async () => {
    setError(null)
    try { await registrarPin(nuevo, cfg.minutos); setNuevo(''); setReseteo(null); setBloqueado(false) }
    catch (e) { setError(e.message) }
  }

  // v2.683.0: con límite de intentos (ver utils/bloqueo.js)
  const probarPin = async () => {
    setError(null)
    const espera = segundosDeEspera()
    if (espera > 0) { setError(`Demasiados intentos. Esperá ${espera} segundos.`); setPin(''); return }
    if (await verificarPin(pin, cfg)) { limpiarFallos(); setPin(''); setBloqueado(false); return }
    setPin('')
    const { fallos } = registrarFallo()
    if (fallos >= FALLOS_PARA_SALIR) {
      setError('Demasiados intentos: se cerró la sesión. Volvé a entrar con tu cuenta de Google.')
      logout()
      return
    }
    const nueva = segundosDeEspera()
    setError(nueva > 0
      ? `PIN incorrecto. Esperá ${nueva} segundos. Te quedan ${FALLOS_PARA_SALIR - fallos} intentos antes de cerrar la sesión.`
      : 'PIN incorrecto')
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-brand-50 to-white">
      <div className="card p-6 w-full max-w-xs text-center">
        <p className="text-4xl mb-1">{cfg.metodo === 'biometria' ? '👆' : '🔒'}</p>
        <h1 className="text-titulo font-semibold text-gray-900">{APP_NOMBRE}</h1>
        <p className="text-aux text-gray-500 mt-1">
          {cfg.metodo === 'biometria'
            ? 'Poné la huella o la cara para entrar'
            : 'Ingresá tu PIN para entrar'}
        </p>

        {reseteo === 'nuevo' ? (
          <div data-pin-nuevo>
            <p className="text-aux text-emerald-700 font-semibold mt-4">✓ Google te verificó. Elegí un PIN nuevo:</p>
            <input type="password" inputMode="numeric" autoFocus aria-label="PIN nuevo"
                   className="input text-center text-2xl tracking-[0.4em] font-semibold mt-2"
                   value={nuevo} maxLength={8} placeholder="••••"
                   onChange={(e) => setNuevo(e.target.value.replace(/\D/g, ''))}
                   onKeyDown={(e) => e.key === 'Enter' && guardarNuevo()} />
            <button onClick={guardarNuevo} disabled={nuevo.length < 4}
                    className="btn-primary w-full justify-center mt-3 text-cuerpo disabled:opacity-50">
              Guardar PIN y entrar
            </button>
          </div>
        ) : cfg.metodo === 'biometria' ? (
          <button onClick={pedirHuella} disabled={probando}
                  className="btn-primary w-full justify-center mt-4 text-cuerpo">
            {probando ? 'Esperando...' : '👆 Desbloquear'}
          </button>
        ) : (
          <>
            <input type="password" inputMode="numeric" autoFocus
                   className="input text-center text-2xl tracking-[0.4em] font-semibold mt-4"
                   value={pin} maxLength={8} placeholder="••••"
                   onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                   onKeyDown={(e) => e.key === 'Enter' && probarPin()} />
            <button onClick={probarPin} disabled={pin.length < 4}
                    className="btn-primary w-full justify-center mt-3 text-cuerpo disabled:opacity-50">
              Entrar
            </button>
          </>
        )}

        {error && <p className="text-aux text-rose-600 mt-2">{error}</p>}

        {cfg.metodo !== 'biometria' && reseteo !== 'nuevo' && (
          <button onClick={olvideElPin} disabled={reseteo === 'verificando'} data-olvide-pin
                  className="w-full mt-4 py-2 rounded-xl border border-brand-200 text-aux font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50">
            {reseteo === 'verificando' ? 'Verificando con Google…' : '🔑 Olvidé mi PIN'}
          </button>
        )}
        {cfg.metodo !== 'biometria' && reseteo !== 'nuevo' && (
          <p className="text-nota text-gray-500 mt-1 leading-relaxed">
            Te verificamos con tu cuenta de Google{user?.email ? ` (${user.email})` : ''} y elegís uno nuevo, sin perder nada.
          </p>
        )}

        <p className="text-aux text-gray-500 mt-4 leading-relaxed">
          ¿Cambiaste de teléfono? Cerrá sesión: el candado se borra y volvés a entrar con tu
          cuenta de Google.
        </p>
        <button onClick={logout} className="text-aux text-gray-500 hover:text-gray-700 py-2">
          Cerrar sesión{user?.email ? ` (${user.email})` : ''}
        </button>
      </div>
    </div>
  )
}
