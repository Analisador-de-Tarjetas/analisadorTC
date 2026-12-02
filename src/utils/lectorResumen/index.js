// src/utils/lectorResumen/index.js
// Analisador: el lector de resúmenes SIN IA. Prueba los lectores afinados por banco (cada uno
// dice si reconoce el resumen con `reconoce(texto)`) y, si ninguno lo reconoce, usa el genérico.
//
// Para sumar un banco: un archivo en ./bancos/ que exporte { id, nombre, reconoce, leer } —
// `leer(texto)` devuelve lo mismo que `leerGenerico`— y agregarlo a LECTORES_POR_BANCO, con un
// test hecho con el texto de un resumen real (con los datos personales cambiados).
import { leerGenerico } from './generico'
import * as naranja from './bancos/naranja'

export const LECTORES_POR_BANCO = [naranja]

export function leerResumen(texto) {
  const lector = LECTORES_POR_BANCO.find(l => {
    try { return l.reconoce(texto) } catch { return false }
  })
  const r = lector ? lector.leer(texto) : leerGenerico(texto)
  // La tarjeta que describe el resumen, para poder CREARLA desde el PDF. Los lectores por banco la
  // traen completa; con el genérico, lo que se pueda sacar (el día del cierre y del vencimiento).
  const a = r.analisis || {}
  const dia = (iso) => (/^\d{4}-\d{2}-(\d{2})$/.exec(String(iso || '')) ? Number(String(iso).slice(8, 10)) : null)
  const tarjeta = r.tarjeta || {
    banco: a.entidad || '', nombre: a.entidad || 'Mi tarjeta',
    diaCierre: dia(a.cierre), diaVencimiento: dia(a.vencimiento), limite: null,
  }
  return { ...r, tarjeta, lector: lector ? { id: lector.id, nombre: lector.nombre } : { id: 'generico', nombre: 'Lector genérico' } }
}
