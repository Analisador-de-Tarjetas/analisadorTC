import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// No es secreto: la config web de Firebase va en el código público.
// La seguridad la ponen las reglas de firestore.rules.
const firebaseConfig = {
  apiKey: 'AIzaSyDg4kHEvu97bf7uoFsxW_vsSxOczxbCOtg',
  authDomain: 'analisadordetarjetas-d84ca.firebaseapp.com',
  projectId: 'analisadordetarjetas-d84ca',
  storageBucket: 'analisadordetarjetas-d84ca.firebasestorage.app',
  messagingSenderId: '987961969369',
  appId: '1:987961969369:web:f711be0cf54dc540bfccc8',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const proveedorGoogle = new GoogleAuthProvider();
proveedorGoogle.setCustomParameters({ prompt: 'select_account' });

// Caché persistente: lo ya leído no se vuelve a cobrar al reabrir la app.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
