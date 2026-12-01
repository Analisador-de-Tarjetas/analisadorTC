// src/utils/masDatos.js
//
// ─── v2.662.0: QUÉ HAY ADENTRO DE "MÁS DATOS", DICHO DESDE AFUERA ───
//
// La pantalla de edición pliega lo que se usa de vez en cuando: si el
// movimiento es de otra persona, si está atado a un servicio, quién lo cargó,
// las partes y los datos bancarios. Plegar ordena — pero plegado NO puede ser
// escondido. Un movimiento marcado "de Beatriz" con la sección cerrada se vería
// igual que uno tuyo, y un dato que no se ve es un dato que uno se olvida que
// existe (misma idea que "la marca de un tercero tiene que verse", v2.653.0).
//
// Esto devuelve los sellos que van en la tapa del plegable: solo lo que CAMBIA
// cómo se lee el movimiento. Un alias o un banco no van: no le cambian el
// significado a nada y llenarían la tapa de ruido.
const txt = (v) => String(v ?? '').trim()

/**
 * @param form      el movimiento tal como está en el editor
 * @param original  el creador original (`comprobante.creadoPor`)
 * @param servicios para nombrar el servicio atado
 * @param miembros  para nombrar a quién figura como que lo cargó
 * @returns lista de textos cortos, en el orden en que importan
 */
export function resumenDeMasDatos(form = {}, { original = '', servicios = [], miembros = [] } = {}) {
  const out = []
  // De quién es: es lo que más cambia el significado (no es gasto tuyo).
  if (form?.de_tercero === true) {
    out.push(txt(form.tercero) ? `👤 De ${txt(form.tercero)}` : '👤 De otra persona')
  }
  if (form?.servicio_id) {
    const sv = (Array.isArray(servicios) ? servicios : []).find(x => x?.id === form.servicio_id)
    out.push(sv ? `📅 ${sv.icono ? `${sv.icono} ` : ''}${sv.nombre}` : '📅 Atado a un servicio')
  }
  // Solo si CAMBIÓ: que lo haya cargado quien lo cargó no es noticia.
  if (form?.creadoPor && original && form.creadoPor !== original) {
    const m = (Array.isArray(miembros) ? miembros : []).find(x => x?.uid === form.creadoPor)
    out.push(`✍️ Cargado por ${m?.nombre || 'otra persona'}`)
  }
  if (txt(form?.numero_transaccion)) out.push('🧾 Con N° de operación')
  return out
}
