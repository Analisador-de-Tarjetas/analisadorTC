import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore'

let env
const google = (email) => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' } })
const COLECCIONES = [
  'comprobantes', 'cuentas', 'categorias', 'categoriasOverrides',
  'contactos', 'comercios', 'servicios', 'cierresMes', 'deudas',
  'dispositivos', 'accionesHechas', 'eventos', 'asignacionesEvento',
  'analisisTarjeta', 'presupuesto',
]
const hogar = (uid) => ({ nombre: 'Mis tarjetas', miembros: [uid], creadoPor: uid })

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-analisador',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})
afterAll(() => env.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), 'hogares', 'ana'), hogar('ana'))
    for (const col of COLECCIONES) await setDoc(doc(c.firestore(), col, 'deAna'), { hogarId: 'ana', nombre: 'x' })
  })
})

const ana = () => env.authenticatedContext('ana', google('ana@gmail.com')).firestore()
const beto = () => env.authenticatedContext('beto', google('beto@gmail.com')).firestore()

describe('hogar propio (hogares/{uid})', () => {
  it('cada uno crea, lee y edita SU hogar', async () => {
    await assertSucceeds(setDoc(doc(beto(), 'hogares', 'beto'), hogar('beto')))
    await assertSucceeds(getDoc(doc(ana(), 'hogares', 'ana')))
    await assertSucceeds(updateDoc(doc(ana(), 'hogares', 'ana'), { coloresPlan: { 3: 'blue' } }))
  })
  it('nadie lee, edita ni borra el hogar de otro', async () => {
    await assertFails(getDoc(doc(beto(), 'hogares', 'ana')))
    await assertFails(updateDoc(doc(beto(), 'hogares', 'ana'), { nombre: 'mío' }))
    await assertFails(deleteDoc(doc(beto(), 'hogares', 'ana')))
  })
  it('no se crea un hogar con otro id ni se suman miembros', async () => {
    await assertFails(setDoc(doc(beto(), 'hogares', 'otro'), hogar('beto')))
    await assertFails(setDoc(doc(beto(), 'hogares', 'beto'), { ...hogar('beto'), miembros: ['beto', 'ana'] }))
    await assertFails(updateDoc(doc(ana(), 'hogares', 'ana'), { miembros: ['ana', 'beto'] }))
  })
  it('cada uno puede borrar su bitácora (borrar la cuenta); la de otro, no', async () => {
    await assertSucceeds(setDoc(doc(ana(), 'hogares', 'ana', 'bitacora', 'b9'), { x: 1 }))
    await assertFails(deleteDoc(doc(beto(), 'hogares', 'ana', 'bitacora', 'b9')))
    await assertFails(updateDoc(doc(ana(), 'hogares', 'ana', 'bitacora', 'b9'), { x: 2 }))
    await assertSucceeds(deleteDoc(doc(ana(), 'hogares', 'ana', 'bitacora', 'b9')))
  })
  it('la bitácora de otro, tampoco', async () => {
    await assertSucceeds(setDoc(doc(ana(), 'hogares', 'ana', 'bitacora', 'b1'), { x: 1 }))
    await assertFails(getDoc(doc(beto(), 'hogares', 'ana', 'bitacora', 'b1')))
    await assertFails(setDoc(doc(beto(), 'hogares', 'ana', 'bitacora', 'b2'), { x: 1 }))
  })
})

describe.each(COLECCIONES)('reglas de %s', (col) => {
  it('el dueño lee, edita y borra lo suyo', async () => {
    await assertSucceeds(getDoc(doc(ana(), col, 'deAna')))
    await assertSucceeds(updateDoc(doc(ana(), col, 'deAna'), { nombre: 'y' }))
    await assertSucceeds(deleteDoc(doc(ana(), col, 'deAna')))
  })
  it('el dueño crea con su hogarId y consulta filtrando por hogarId', async () => {
    await assertSucceeds(setDoc(doc(ana(), col, 'nuevo'), { hogarId: 'ana' }))
    await assertSucceeds(getDocs(query(collection(ana(), col), where('hogarId', '==', 'ana'))))
  })
  it('nadie consulta la colección entera', async () => {
    await assertFails(getDocs(collection(ana(), col)))
  })
  it('otro usuario no lee, ni edita, ni borra', async () => {
    await assertFails(getDoc(doc(beto(), col, 'deAna')))
    await assertFails(updateDoc(doc(beto(), col, 'deAna'), { nombre: 'z' }))
    await assertFails(updateDoc(doc(beto(), col, 'deAna'), { hogarId: 'beto' }))
    await assertFails(deleteDoc(doc(beto(), col, 'deAna')))
  })
  it('no se crea un doc a nombre de otro ni sin hogarId', async () => {
    await assertFails(setDoc(doc(beto(), col, 'trampa'), { hogarId: 'ana' }))
    await assertFails(setDoc(doc(beto(), col, 'suelto'), { nombre: 'x' }))
  })
  it('el dueño no regala su doc a otro (hogarId de DESPUÉS)', async () => {
    await assertFails(updateDoc(doc(ana(), col, 'deAna'), { hogarId: 'beto' }))
  })
  it('sin sesión, con mail sin verificar o sin Google: nada', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), col, 'deAna')))
    const sinVerificar = env.authenticatedContext('ana', { email_verified: false, firebase: { sign_in_provider: 'google.com' } }).firestore()
    await assertFails(getDoc(doc(sinVerificar, col, 'deAna')))
    const conClave = env.authenticatedContext('ana', { email_verified: true, firebase: { sign_in_provider: 'password' } }).firestore()
    await assertFails(getDoc(doc(conClave, col, 'deAna')))
  })
})

it('una colección que no está en la lista está cerrada', async () => {
  await assertFails(setDoc(doc(ana(), 'otra', 'x'), { hogarId: 'ana' }))
})

it('una asignación de evento que no existe se puede consultar; la de otro, no', async () => {
  await assertSucceeds(getDoc(doc(beto(), 'asignacionesEvento', 'noExiste')))
  await assertFails(getDoc(doc(beto(), 'asignacionesEvento', 'deAna')))
})
