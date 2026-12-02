import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, signInWithCredential, reauthenticateWithCredential, GoogleAuthProvider } from 'firebase/auth'
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  terminate, clearIndexedDbPersistence, waitForPendingWrites, connectFirestoreEmulator,
} from 'firebase/firestore'

// La config web de Firebase no es secreta: va en el código público.
// La seguridad la ponen las reglas de firestore.rules.
const firebaseConfig = {
  apiKey:            "AIzaSyDg4kHEvu97bf7uoFsxW_vsSxOczxbCOtg",
  authDomain:        "analisadordetarjetas-d84ca.firebaseapp.com",
  projectId:         "analisadordetarjetas-d84ca",
  storageBucket:     "analisadordetarjetas-d84ca.firebasestorage.app",
  messagingSenderId: "987961969369",
  appId:             "1:987961969369:web:f711be0cf54dc540bfccc8",
}

const app = initializeApp(firebaseConfig)

// Solo para las pruebas locales (npm run humo): la app habla con los emuladores.
// Nunca está prendido en Vercel: VITE_EMULADOR no existe allá.
const EMULADOR = import.meta.env.VITE_EMULADOR === '1'

export const auth    = getAuth(app)
// v2.241.0: persistencia offline. Lo que ya se sincronizó una vez queda en
// IndexedDB del dispositivo —se puede seguir LEYENDO sin señal— y los
// movimientos que se cargan offline entran a una cola local que Firestore
// sube solo apenas vuelve la conexión, sin que la app tenga que hacer nada
// especial. `persistentMultipleTabManager` evita que se rompa si el usuario
// tiene la app abierta en dos pestañas/PWAs a la vez.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
if (EMULADOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  // Entrar "con Google" sin ventana: el emulador acepta un token sin firmar.
  window.__entrarDePrueba = (email = 'prueba@gmail.com') => signInWithCredential(auth,
    GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })))
  window.__reautenticarDePrueba = (u) => reauthenticateWithCredential(u,
    GoogleAuthProvider.credential(JSON.stringify({ sub: u.email, email: u.email, email_verified: true })))
}
// v2.683.0: para cerrar sesión (ver utils/salir.js). Borrar la copia exige
// cerrar antes la conexión; después hay que recargar la página.
export const esperarPendientes = () => waitForPendingWrites(db)
export async function borrarCopiaLocal() {
  await terminate(db)
  await clearIndexedDbPersistence(db)
}

// v2.333.0: se sacó Firebase Storage. Estaba inicializado pero no se usaba en
// ningún lado (nunca se sube un archivo: las fotos van a la IA y se descartan).
// Menos código en el bundle y una superficie menos que cuidar.

export default app
