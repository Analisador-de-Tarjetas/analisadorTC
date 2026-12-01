// src/utils/dinero.js
//
// ─── v2.637.0: MOSTRAR PLATA ───
//
// ⚠️ ESTO VIVÍA EN `extractorComprobante.js`, UN MÓDULO DE OTRA COSA.
//
// `formatMonto` es el símbolo más usado de toda la app: lo importan 113
// archivos, de las 8 pestañas y los 3 módulos. Estaba adentro de un archivo de
// 126 líneas cuyo trabajo es MANDAR UNA FOTO A LA IA para que lea un
// comprobante. Nada que ver una cosa con la otra.
//
// No es cosmética. Un nombre de archivo es lo primero que se lee para decidir
// dónde tocar algo, y "el formateo de plata está en el extractor de
// comprobantes" es una frase que hay que aprenderse de memoria porque no se
// deduce. La primera revisión del proyecto (v2.636.0) lo puso como hallazgo
// número uno justamente por eso: costo bajo, ruido alto.
//
// Se movió entero, sin dejar un re-export atrás: dos puertas a la misma función
// son dos lugares donde buscarla, y la regla de esta app es que haya uno.

// v2.182.0: `Intl` explota con RangeError si la moneda no es un código ISO de 3
// letras — y `null` o `''` NO activan el valor por defecto del parámetro. Un dato
// viejo con la moneda vacía tiraba abajo TODA la pantalla (React desmonta el
// árbol entero ante un error de render). Formatear plata no puede romper la app:
// si la moneda no sirve, se muestra en pesos.
const MONEDA_VALIDA = /^[A-Za-z]{3}$/

export function formatMonto(monto, moneda = 'ARS') {
  const cur = MONEDA_VALIDA.test(String(moneda ?? '')) ? String(moneda).toUpperCase() : 'ARS'
  const n = Number(monto)
  return new Intl.NumberFormat('es-AR', {
    style:    'currency',
    currency: cur,
    minimumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0)
}
