// src/data/app.js
// v2.426.0: el nombre de la app, en UN solo lugar.
//
// Estaba escrito a mano en doce archivos —el PDF de servicios, el informe con
// IA, el resumen del día, la pantalla del candado, el manifest, el título de la
// pestaña— así que renombrarla era salir a cazarlo por todo el repositorio y
// olvidarse de alguno. Ahora se cambia acá.
//
// Se llamó "Comprobantes" hasta v2.150.0, "Gestión de Finanzas" hasta acá, y
// pasa a ser "Gestor de Hogar" porque ya no es solo la plata: adentro viven el
// colegio de los chicos y el auto.

export const APP_NOMBRE = 'Analisador de Tarjetas'

/** Para los PDF: jsPDF usa fuentes que no tienen todos los acentos. */
export const APP_NOMBRE_PLANO = 'Analisador de Tarjetas'
