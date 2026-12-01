import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, proveedorGoogle } from './firebase';

export function useSesion() {
  const [estado, setEstado] = useState({ cargando: true, usuario: null });
  useEffect(() => onAuthStateChanged(auth, (u) => setEstado({ cargando: false, usuario: u })), []);
  return estado;
}

export const entrarConGoogle = () => signInWithPopup(auth, proveedorGoogle);
export const salir = () => signOut(auth);
