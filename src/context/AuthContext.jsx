// src/context/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react'
import {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth'
import { auth, esperarPendientes, borrarCopiaLocal } from '../firebase'
import { salirDeLaCuenta } from '../utils/salir' // v2.683.0
import { emailPermitido } from '../config/acceso' // v2.333.0
import { borrarConfig as borrarCandado } from '../utils/bloqueo' // v2.333.0

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user,    setUser   ] = useState(null)
  const [loading, setLoading] = useState(true)
  const [denied,  setDenied ] = useState(false)

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        // v2.333.0: la sesión se acepta siempre; si el mail no está en la lista,
        // queda marcado como "de afuera" y no ve nada hasta que se compruebe
        // que ya es miembro del hogar (eso lo resuelve ProtectedRoute, que es
        // el único que sabe si hay hogar). Lo que decide de verdad qué datos se
        // pueden leer son las reglas de Firestore, no esta pantalla.
        setUser(firebaseUser)
        setDenied(false)
      } else {
        setUser(null)
        setDenied(false)
      }
      setLoading(false)
    })
    return unsub
  }, [])

  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider()
    await signInWithPopup(auth, provider)
  }

  // v2.333.0: al salir se borra el candado local. Es la salida de emergencia si
  // te olvidaste el PIN o cambiaste de teléfono, y no debilita nada: el candado
  // cuida el celular prestado, no la cuenta de Google.
  // v2.683.0: y se borra la copia de los datos que Firestore guarda en el
  // teléfono, salvo lo que todavía no subió (ver utils/salir.js).
  const logout = () => {
    borrarCandado()
    return salirDeLaCuenta({
      esperarPendientes, borrarCopia: borrarCopiaLocal,
      cerrarSesion: () => signOut(auth),
      recargar: () => window.location.replace('/'),
    })
  }

  // v2.333.0: ¿el mail está en la lista de la casa?
  const enLaLista = !!user && emailPermitido(user.email)

  return (
    <AuthContext.Provider value={{ user, loading, denied, enLaLista, loginWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
