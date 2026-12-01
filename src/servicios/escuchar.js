import { onSnapshot, query, collection, where } from 'firebase/firestore';
import { db } from './firebase';
import { fusibleQuemado, registrarEscucha, sumarLecturas } from './fusibleLecturas';

/**
 * Única forma de leer una colección del usuario en pantallas: onSnapshot filtrado por uid.
 * NUNCA getDocs de colecciones enteras ni relecturas en focus/visibilitychange.
 */
export function escucharMios(nombre, uid, alCambiar, alError = console.error) {
  if (fusibleQuemado()) { alError(new Error('fusible de lecturas quemado')); return () => {}; }
  const q = query(collection(db, nombre), where('uid', '==', uid));
  const cortar = onSnapshot(q, (snap) => {
    const delServidor = snap.metadata.fromCache ? 0 : snap.docChanges().length;
    if (delServidor) sumarLecturas(delServidor);
    alCambiar(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  }, alError);
  return registrarEscucha(cortar);
}
