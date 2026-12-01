// v2.683.0: CERRAR SESIÓN BORRA LA COPIA DE LOS DATOS DEL TELÉFONO.
//
// Firestore guarda en el dispositivo todo lo que ya bajó, para poder leer sin
// señal. Cerrar sesión no la tocaba: en un teléfono perdido o prestado, los
// movimientos, saldos y CBUs quedaban en el navegador aunque nadie estuviera
// logueado.
//
// ⚠️ PERO NO SE BORRA LO QUE TODAVÍA NO SUBIÓ. Un gasto cargado sin señal vive
// SOLO en esa copia hasta que vuelve la conexión: borrarla sería perderlo en
// silencio. Si en unos segundos no terminó de subir, se sale igual pero la
// copia se queda, y se avisa.
//
// Las piezas se inyectan para poder probar esto sin Firebase.
export async function salirDeLaCuenta({
  esperarPendientes, cerrarSesion, borrarCopia, recargar, esperaMs = 4000,
  avisar = (m) => console.warn(m),
}) {
  const subio = await Promise.race([
    esperarPendientes().then(() => true, () => false),
    new Promise(r => setTimeout(() => r(false), esperaMs)),
  ])
  await cerrarSesion()
  if (!subio) {
    avisar('[salir] Quedaban movimientos sin subir: la copia local NO se borró para no perderlos.')
    return { borrada: false }
  }
  try { await borrarCopia() }
  catch (e) { avisar(`[salir] No pude borrar la copia local: ${e?.message || e}`); return { borrada: false } }
  // Después de borrarla, esa conexión a Firestore quedó cerrada: hay que
  // arrancar de cero para poder volver a entrar.
  recargar()
  return { borrada: true }
}
