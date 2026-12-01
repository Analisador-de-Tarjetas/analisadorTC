// src/services/presupuestoService.js
// v2.56.0: presupuesto mensual del hogar ("Sobrante").
// Un doc por hogar+mes: ingresos reales y objetivo de ahorro que se cargan
// a mano; los gastos fijos (servicios) y las cuotas de tarjeta se calculan
// desde los datos reales en la vista.

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import { limpiar } from './escribir' // v2.441.0
import { sumarMesesKey as sumarMes } from '../utils/fechasMes' // v2.957.0: la de siempre, no una copia

const COL = 'presupuesto'
const idDoc = (hogarId, mes) => `${hogarId}_${mes}`

export function presupuestoVacio(mes) {
  return {
    mes,
    // v2.60.0: arranca vacío — los ingresos se agregan con botones (Sueldo,
    // Aguinaldo, etc.) o desde las transferencias detectadas del mes
    ingresos: [],
    variables: [],          // gastos variables estimados que cargás vos
    ahorroObjetivo: 0,
    incluirServicios: true,
    incluirTarjetas: true,
    // v2.350.0: ¿las recargas con tarjeta cuentan como plata disponible del mes?
    // Arranca APAGADO porque no es plata genuina —la adelanta la tarjeta— pero
    // se puede prender: para el mes en que estás juntando efectivo, esa plata
    // existe y hay que poder verla en el plan.
    incluirRecargas: false,
    // v2.56.1: "a pagar" que sobreescribe el valor calculado (servicios/tarjetas)
    // v2.60.0: serviciosExcluidos = ids de servicios que NO vas a pagar este mes
    // v2.273.0: `fuenteServicios` / `fuenteTarjetas` dicen de dónde salen los
    // montos ('auto' = el mejor dato que haya). `servicios` y `tarjetas` siguen
    // siendo el override a mano, que le gana a la fuente.
    // v2.274.0: `diferidos` = renglones que decidiste NO pagar este mes y
    // pasaste al siguiente. `arrastres` = los que vinieron del mes anterior.
    // v2.612.0: `topeTarjetas` = hasta cuánto querés que sumen las tarjetas
    // este mes. No va en la lista de arriba a propósito: sin valor, el campo
    // muestra su placeholder; un 0 puesto acá se vería como un "0" escrito.
    // Sobrevive igual porque la carga hace `{...base.ajustes, ...guardados}`.
    ajustes: { servicios: {}, tarjetas: {}, serviciosExcluidos: {},
               fuenteServicios: 'auto', fuenteTarjetas: 'auto', diferidos: {} },
    arrastres: [],
  }
}

export async function obtenerPresupuesto(hogarId, mes) {
  const snap = await getDoc(doc(db, COL, idDoc(hogarId, mes)))
  if (!snap.exists()) return null
  return snap.data()
}

export async function guardarPresupuesto(hogarId, mes, datos, user) {
  // v2.441.0: `limpiar` en vez de un round-trip por JSON. El JSON sacaba los
  // undefined pero convertía los NaN en null, que se guardaban igual.
  await setDoc(doc(db, COL, idDoc(hogarId, mes)), limpiar({
    ...datos,
    mes,
    hogarId,
    actualizadoPor: user.uid,
    actualizadoEn:  serverTimestamp(),
  }), { merge: true })
}

// ─── v2.274.0: pasar un renglón al mes siguiente ─────────────────────────────
//
// "Este mes no lo pago, lo paso al que viene" es una decisión real y frecuente,
// y hasta ahora la única forma de reflejarla era destildar el servicio — con lo
// cual desaparecía y el mes siguiente no se enteraba de nada.
//
// Un diferido toca DOS meses: en el de origen queda marcado (y sale del total),
// y en el destino aparece como un renglón extra que suma. Por eso vive acá y no
// en la pantalla: son dos documentos que tienen que quedar consistentes.


/** Un renglón arrastrado, con todo lo que hace falta para mostrarlo solo. */
function nuevoArrastre(datos = {}) {
  return {
    id:     String(datos.id || ''),
    tipo:   datos.tipo === 'tarjeta' ? 'tarjeta' : 'servicio',
    nombre: String(datos.nombre || 'Sin nombre'),
    icono:  datos.icono || (datos.tipo === 'tarjeta' ? '💳' : '📅'),
    monto:  Math.round((Number(datos.monto) || 0) * 100) / 100,
    desde:  String(datos.desde || ''),
  }
}

/**
 * Pasa un renglón del mes `mes` al siguiente.
 * Devuelve el `ajustes.diferidos` actualizado para el mes de origen — la
 * pantalla lo aplica a su estado y guarda el resto cuando el usuario guarda.
 */
export async function diferirAlMesSiguiente(hogarId, mes, renglon, user) {
  const destino = sumarMes(mes, 1)
  const previo = await obtenerPresupuesto(hogarId, destino)
  const base = previo || presupuestoVacio(destino)
  const arrastre = nuevoArrastre({ ...renglon, desde: mes })
  // Si ya lo habías pasado, se pisa: no se acumulan dos veces el mismo
  const arrastres = [
    ...(Array.isArray(base.arrastres) ? base.arrastres : [])
      .filter(a => !(a.id === arrastre.id && a.desde === mes)),
    arrastre,
  ]
  await guardarPresupuesto(hogarId, destino, { ...base, arrastres }, user)
  return { destino, arrastre }
}

/** Deshace el pase: lo saca del mes destino. */
export async function traerDeVuelta(hogarId, mes, renglonId, user) {
  const destino = sumarMes(mes, 1)
  const previo = await obtenerPresupuesto(hogarId, destino)
  if (!previo) return
  const arrastres = (Array.isArray(previo.arrastres) ? previo.arrastres : [])
    .filter(a => !(a.id === renglonId && a.desde === mes))
  await guardarPresupuesto(hogarId, destino, { ...previo, arrastres }, user)
}
