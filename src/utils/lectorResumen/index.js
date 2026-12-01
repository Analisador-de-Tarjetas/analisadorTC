// src/utils/lectorResumen/index.js
// Analisador: el lector de resúmenes SIN IA. Prueba los lectores afinados por banco (cada uno
// dice si reconoce el resumen con `reconoce(texto)`) y, si ninguno lo reconoce, usa el genérico.
//
// Para sumar un banco: un archivo en ./bancos/ que exporte { id, nombre, reconoce, leer } —
// `leer(texto)` devuelve lo mismo que `leerGenerico`— y agregarlo a LECTORES_POR_BANCO, con un
// test hecho con el texto de un resumen real (con los datos personales cambiados).
import { leerGenerico } from './generico'

export const LECTORES_POR_BANCO = []

export function leerResumen(texto) {
  const lector = LECTORES_POR_BANCO.find(l => {
    try { return l.reconoce(texto) } catch { return false }
  })
  const r = lector ? lector.leer(texto) : leerGenerico(texto)
  return { ...r, lector: lector ? { id: lector.id, nombre: lector.nombre } : { id: 'generico', nombre: 'Lector genérico' } }
}
