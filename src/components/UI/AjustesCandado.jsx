// src/components/UI/AjustesCandado.jsx
// v2.333.0: prender y apagar el candado de la app (huella / PIN).
//
// Vive en Admin → Hogar, al lado de "quién puede entrar", porque es la misma
// pregunta vista desde el otro lado: aquello decide quién entra a la CUENTA,
// esto decide quién entra al CELULAR que ya tiene la sesión abierta.
//
// La configuración es POR DISPOSITIVO (vive en el localStorage de ese teléfono):
// podés tener huella en el tuyo y nada en la tablet, y cada uno decide el suyo.

import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import {
  leerConfig, guardarConfig, borrarConfig, hayBiometria,
  registrarBiometria, registrarPin,
} from '../../utils/bloqueo'
import { confirmar } from './Dialogos' // v2.456.0

// v2.339.0: "al volver del fondo" era ambiguo. En el celular uno piensa en
// "salí de la app"; en la compu, cambiar de pestaña YA es irse al fondo, y con
// "Siempre" eso significa pedir el PIN cada vez que volvés a la pestaña —que es
// lo que pasó y no se entendía por qué. Ahora los títulos dicen exactamente
// cuándo se dispara cada uno, y abajo hay una frase que traduce la combinación
// elegida a castellano.
const MINUTOS = [
  { v: 0,  l: 'Siempre' },
  { v: 2,  l: '2 min' },
  { v: 15, l: '15 min' },
  { v: 60, l: '1 hora' },
]

const enPalabras = (m) => m === 60 ? '1 hora' : `${m} minutos`

/** La combinación elegida, explicada en una frase. */
function frasePermiso(cfg) {
  const m = Number(cfg.minutos ?? 2)
  const i = Number(cfg.minutosInactivo ?? 15)
  const volver = m <= 0
    ? 'cada vez que vuelvas a la app (incluso si solo cambiaste de pestaña un segundo)'
    : `cuando vuelvas después de ${enPalabras(m)} afuera`
  const quieta = i > 0 ? `, y también si la dejás ${enPalabras(i)} sin tocar nada` : ''
  const nunca  = i > 0 ? '' : '. Con la pestaña a la vista no se cierra sola.'
  return `Te lo va a pedir ${volver}${quieta}${nunca}`
}

// v2.334.0: con la pestaña abierta y sin tocar nada
const INACTIVO = [
  { v: 0,  l: 'Nunca' },
  { v: 5,  l: '5 min' },
  { v: 15, l: '15 min' },
  { v: 30, l: '30 min' },
]

export default function AjustesCandado() {
  const { user } = useAuth()
  const [cfg, setCfg] = useState(leerConfig)
  const [puedeHuella, setPuedeHuella] = useState(false)
  const [pin,  setPin ] = useState('')
  const [pin2, setPin2] = useState('')
  const [modo, setModo] = useState(null)      // null | 'pin'
  const [msg,  setMsg ] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => { hayBiometria().then(setPuedeHuella) }, [])

  const activarHuella = async () => {
    setError(null); setMsg(null)
    try {
      setCfg(await registrarBiometria(user, cfg.minutos ?? 2))
      setMsg('✅ Listo: la próxima vez que abras la app te va a pedir la huella o Face ID')
    } catch (e) {
      setError(e?.name === 'NotAllowedError'
        ? 'Cancelaste el registro.'
        : 'Este dispositivo no pudo registrar la huella ni la cara. Podés usar un PIN.')
    }
  }

  const activarPin = async () => {
    setError(null); setMsg(null)
    if (pin !== pin2) { setError('Los dos PIN no coinciden'); return }
    try {
      setCfg(await registrarPin(pin, cfg.minutos ?? 2))
      setPin(''); setPin2(''); setModo(null)
      setMsg('✅ Listo: la próxima vez que abras la app te va a pedir el PIN')
    } catch (e) { setError(e.message || 'No pude guardar el PIN') }
  }

  const apagar = async () => {
    if (!await confirmar('¿Sacar el candado de este dispositivo? Cualquiera que agarre el celular con la sesión abierta va a ver tus datos.')) return
    borrarConfig(); setCfg(leerConfig()); setMsg(null); setError(null)
  }

  const cambiarMinutos  = (v) => setCfg(guardarConfig({ ...leerConfig(), minutos: v }))
  const cambiarInactivo = (v) => setCfg(guardarConfig({ ...leerConfig(), minutosInactivo: v }))

  return (
    <div className="card p-5">
      <p className="text-cuerpo font-semibold text-gray-900">🔐 Candado de la app</p>
      <p className="text-aux text-gray-500 leading-relaxed mt-1">
        Pide la huella, Face ID (o un PIN) para abrir la app, aunque el celular ya esté desbloqueado.
        Es para el rato en que el teléfono no está en tu mano: se lo prestaste, quedó sobre la
        mesa, te lo sacaron abierto. Se configura en <strong>este</strong> dispositivo.
      </p>

      {cfg.activo ? (
        <>
          <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <p className="text-aux font-semibold text-emerald-900">
              {cfg.metodo === 'biometria' ? '👆 Activado con huella / Face ID' : '🔒 Activado con PIN'}
            </p>
            <p className="text-aux text-emerald-700 mt-0.5">
              Se pide al abrir la app y al volver después de un rato.
            </p>
          </div>

          <p className="text-aux font-semibold text-gray-800 mt-4">¿Cuándo te lo vuelve a pedir?</p>

          <p className="text-aux font-medium text-gray-700 mt-2 mb-1.5">
            Cuando salís y volvés <span className="text-gray-500 font-normal">(cambiar de pestaña, minimizar, ir a otra app)</span>
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {MINUTOS.map(m => (
              <button key={m.v} onClick={() => cambiarMinutos(m.v)}
                      className={`py-2 rounded-lg text-aux font-semibold transition-colors ${
                        (cfg.minutos ?? 2) === m.v ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'
                      }`}>{m.l}</button>
            ))}
          </div>

          <p className="text-aux font-medium text-gray-700 mt-3 mb-1.5">
            Si queda abierta a la vista y no la tocás
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {INACTIVO.map(m => (
              <button key={m.v} onClick={() => cambiarInactivo(m.v)}
                      className={`py-2 rounded-lg text-aux font-semibold transition-colors ${
                        (cfg.minutosInactivo ?? 15) === m.v ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'
                      }`}>{m.l}</button>
            ))}
          </div>

          {/* v2.339.0: la combinación, traducida. Sin esto hay que deducir qué
              hace cada control, y "Siempre" arriba se lee como "siempre a los X
              minutos" cuando en realidad significa "siempre, sin esperar nada". */}
          <p className="text-aux text-brand-800 bg-brand-50 border border-brand-200 rounded-lg p-2.5 mt-3 leading-relaxed">
            📌 {frasePermiso(cfg)}
          </p>

          <button onClick={apagar} className="btn-secondary w-full justify-center text-aux mt-3">
            Sacar el candado
          </button>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 mt-3">
            {puedeHuella && (
              <button onClick={activarHuella}
                      className="p-3 rounded-xl bg-white border border-brand-200 hover:border-brand-400 text-left transition-colors">
                <p className="text-aux font-semibold text-brand-700">👆 Activar con huella o Face ID</p>
                <p className="text-aux text-gray-500 mt-0.5">
                  Usa lo que tenga el celular: huella o Face ID en el iPhone (algunos Android solo aceptan la huella). Nunca sale del dispositivo: la app solo
                  recibe el "sí, es él" del sistema.
                </p>
              </button>
            )}
            <button onClick={() => setModo(modo === 'pin' ? null : 'pin')}
                    className="p-3 rounded-xl bg-white border border-gray-200 hover:border-brand-300 text-left transition-colors">
              <p className="text-aux font-semibold text-gray-700">🔢 Activar con PIN</p>
              <p className="text-aux text-gray-500 mt-0.5">
                4 a 8 números. {puedeHuella ? 'Por si preferís no usar la huella ni la cara.' : 'Este dispositivo no tiene huella ni Face ID disponible.'}
              </p>
            </button>
          </div>

          {modo === 'pin' && (
            <div className="mt-2 p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
              <input type="password" inputMode="numeric" maxLength={8} className="input text-center tracking-[0.3em]"
                     placeholder="PIN nuevo" value={pin}
                     onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
              <input type="password" inputMode="numeric" maxLength={8} className="input text-center tracking-[0.3em]"
                     placeholder="Repetilo" value={pin2}
                     onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} />
              <button onClick={activarPin} disabled={pin.length < 4 || pin2.length < 4}
                      className="btn-primary w-full justify-center text-aux disabled:opacity-50">
                Guardar PIN
              </button>
            </div>
          )}
        </>
      )}

      {msg   && <p className="text-aux text-emerald-700 mt-2">{msg}</p>}
      {error && <p className="text-aux text-rose-600 mt-2">{error}</p>}

      <p className="text-aux text-gray-500 mt-3 leading-relaxed">
        Si te olvidás el PIN o cambiás de teléfono, cerrás sesión desde la pantalla del candado:
        se borra y volvés a entrar con Google.
      </p>
    </div>
  )
}
