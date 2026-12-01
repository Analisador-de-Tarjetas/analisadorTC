// src/utils/textoPlano.js
//
// v2.832.0: "SIN ACENTOS Y EN MINÚSCULA", UNA VEZ.
//
// Estaba copiado a mano en ~32 archivos (revisión del 2026-10-06). Acá viven
// solo las dos formas que eran IGUALES; las que además sacan pasarelas
// (MERPAGO*), números o formas societarias siguen en su archivo, porque eso ya
// es una decisión de ese dominio y no una forma de escribir.
//
// ⚠️ El rango ̀-ͯ son las marcas que deja `normalize('NFD')`:
// "panadería" → "panaderi" + "́" + "a" → "panaderia".
export const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Sin acentos, en minúscula, con los espacios juntados y sin bordes. */
export const plano = (s) => sinAcentos(s).replace(/\s+/g, ' ').trim()
