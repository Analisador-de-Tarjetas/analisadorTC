// src/services/reverificar.js
// v2.765.0: "OLVIDÉ MI PIN" SIN CERRAR SESIÓN.
//
// El PIN del candado vive solo en este teléfono (hasheado en localStorage): no
// hay nada que mandar por mail. Lo que prueba que sos vos es la misma cuenta de
// Google con la que entraste, así que se le pide a Google que te vuelva a
// verificar. Es lo mismo que cerrar sesión y volver a entrar, pero sin borrar
// la copia offline de los datos.
//
// ⚠️ `reauthenticateWithPopup` falla si elegís OTRA cuenta de Google
// (auth/user-mismatch): con la cuenta de otro no se resetea tu candado.
import { GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth'
import { auth } from '../firebase'

export async function reverificarConGoogle() {
  const u = auth.currentUser
  if (!u) throw new Error('No hay sesión: cerrá sesión y volvé a entrar.')
  const p = new GoogleAuthProvider()
  p.setCustomParameters({ ...(u.email ? { login_hint: u.email } : {}), prompt: 'select_account' })
  try {
    const r = await reauthenticateWithPopup(u, p)
    return r?.user?.uid === u.uid
  } catch (e) {
    if (e?.code === 'auth/user-mismatch') throw new Error(`Tiene que ser la misma cuenta (${u.email || 'la tuya'}).`)
    if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') throw new Error('Cerraste la ventana de Google.')
    if (e?.code === 'auth/popup-blocked') throw new Error('El navegador bloqueó la ventana de Google. Permitila y probá de nuevo.')
    throw new Error('No pude verificarte con Google. Probá de nuevo.')
  }
}
