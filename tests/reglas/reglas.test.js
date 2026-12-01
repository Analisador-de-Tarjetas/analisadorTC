import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';

let env;
const google = (email) => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' } });
const COLECCIONES = ['tarjetas', 'gastos', 'pagos', 'resumenes'];

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-analisador',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    for (const col of COLECCIONES) {
      await setDoc(doc(c.firestore(), col, 'deAna'), { uid: 'ana', nombre: 'x' });
    }
  });
});

const ana = () => env.authenticatedContext('ana', google('ana@gmail.com')).firestore();
const beto = () => env.authenticatedContext('beto', google('beto@gmail.com')).firestore();

describe.each(COLECCIONES)('reglas de %s', (col) => {
  it('el dueño lee, edita y borra lo suyo', async () => {
    await assertSucceeds(getDoc(doc(ana(), col, 'deAna')));
    await assertSucceeds(updateDoc(doc(ana(), col, 'deAna'), { nombre: 'y' }));
    await assertSucceeds(deleteDoc(doc(ana(), col, 'deAna')));
  });

  it('el dueño crea con su uid y consulta filtrando por uid', async () => {
    await assertSucceeds(setDoc(doc(ana(), col, 'nuevo'), { uid: 'ana' }));
    await assertSucceeds(getDocs(query(collection(ana(), col), where('uid', '==', 'ana'))));
  });

  it('nadie consulta la colección entera', async () => {
    await assertFails(getDocs(collection(ana(), col)));
  });

  it('otro usuario no lee, ni edita, ni borra', async () => {
    await assertFails(getDoc(doc(beto(), col, 'deAna')));
    await assertFails(updateDoc(doc(beto(), col, 'deAna'), { nombre: 'z' }));
    await assertFails(updateDoc(doc(beto(), col, 'deAna'), { uid: 'beto' }));
    await assertFails(deleteDoc(doc(beto(), col, 'deAna')));
  });

  it('no se crea un doc a nombre de otro', async () => {
    await assertFails(setDoc(doc(beto(), col, 'trampa'), { uid: 'ana' }));
  });

  it('el dueño no regala su doc a otro (uid de DESPUÉS)', async () => {
    await assertFails(updateDoc(doc(ana(), col, 'deAna'), { uid: 'beto' }));
  });

  it('sin sesión, con mail sin verificar o sin Google: nada', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), col, 'deAna')));
    const sinVerificar = env.authenticatedContext('ana', { email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore();
    await assertFails(getDoc(doc(sinVerificar, col, 'deAna')));
    const conClave = env.authenticatedContext('ana', { email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore();
    await assertFails(getDoc(doc(conClave, col, 'deAna')));
  });
});

it('una colección que no está en la lista está cerrada', async () => {
  await assertFails(setDoc(doc(ana(), 'otra', 'x'), { uid: 'ana' }));
});
