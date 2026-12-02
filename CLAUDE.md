# Analisador de Tarjetas — reglas

App pública para llevar tarjetas de crédito (cuotas, resúmenes, pagos). Cada usuario entra con su
Gmail y ve SOLO sus datos. Usuarios en español argentino (voseo). Teléfono primero (360 px).
Detalle por área en `docs/modulos/`. Origen y decisiones: `docs/modulos/arranque.md`.

## Stack
React 18 + Vite + Tailwind 3, Firebase (Auth solo Google + Firestore `southamerica-east1`,
proyecto `analisadordetarjetas-d84ca`), deploy en Vercel con autodeploy en cada push a `main`.
**Sin IA paga**: los resúmenes se leen en el navegador con un parser por banco.

## Reglas
- `npm run build` es lo que corre Vercel en un contenedor pelado: solo tests de cálculo puros +
  `vite build`. NADA que necesite navegador, emulador o zona horaria local. Si falla, Vercel
  aborta el deploy en silencio.
- `npm run verificar` (local, antes de pushear): tests + reglas en el emulador + build.
- Los tests corren en hora de Argentina: `vitest.config.js` PISA la zona (Vercel trae TZ=UTC).
  Tests de cálculo en `src/**/__tests__/*.test.js`.
- Fechas `YYYY-MM-DD` se parsean SIEMPRE como hora local; claves de mes `YYYY-MM`.
- El código (`src/utils/`, `src/data/`, `src/components/`, `src/context/`, `src/services/`) viene
  TAL CUAL del Gestor de Hogar (repo privado `control-gastos`, commit 6816f3d). Detalle en
  `docs/modulos/tarjetas.md`. Cambios propios de esta app: marcarlos con un comentario
  `// Analisador:` y anotarlos en `docs/modulos/arranque.md`.
- **Cada usuario es su propio "hogar" de una persona: `hogares/{uid}`**, y todo doc lleva
  `hogarId == uid` (`obtenerHogarDelUsuario` en `services/hogarService.js` lo crea la primera vez).
  Así la capa del Gestor queda igual. Nada de invitar miembros ni compartir hogares.
- **Sin IA**: nada que llame a `/api/extract` (`utils/apiIA.js`). Si una pantalla copiada lo
  ofrece, se saca la opción.
- **El repo es PÚBLICO**: nada de nombres, mails ni datos reales en código, comentarios ni tests.
- Colección nueva ⇒ sumarla también a `COLECCIONES_DEL_USUARIO` (`services/borrarCuenta.js`): si no,
  "Borrar mi cuenta" deja datos. Lanzamiento y trámites: `docs/lanzamiento.md`.
- Cada número sale de UNA función de `src/utils/`; las pantallas no calculan.
- Probar la ACCIÓN, no el botón: montar la pantalla real y mirar qué se escribió.
- Reglas: `esMio(hogarId)` = Google verificado + `hogarId == request.auth.uid`. Leer/borrar mira
  el de ANTES, crear el de DESPUÉS, editar los DOS. Colección nueva ⇒ sumarla a
  `esColeccionDelUsuario()` en `firestore.rules` y a `tests/reglas/reglas.test.js`.
- Lecturas como en el Gestor: escuchas con `onSnapshot` en los contextos (`services/escucha.js`,
  caché persistente, fusible `utils/fusibleLecturas.js`). NUNCA `getDocs` de colecciones en
  pantallas ni relecturas en `focus`/`visibilitychange`.
- Probar en la app real: `VITE_EMULADOR=1 npx vite` + `npx firebase emulators:start --only
  auth,firestore --project analisadordetarjetas-d84ca` (el mismo id que usa la app, así los datos
  se ven por REST en el emulador; las reglas se aplican igual); en la consola, `__entrarDePrueba('a@gmail.com')`
  entra sin ventana de Google. Ese gancho no existe en el build de producción.
- Rutas con `React.lazy`. Tipografía de 4 escalones: `text-nota/aux/cuerpo/titulo`.
  Botones `py-2` mínimo. Un rol = un color.
- Cada cambio visible: subir versión en `package.json` y `src/data/version.js` (`APP_VERSION`) y
  sumar la entrada ARRIBA en `src/data/changelog.js` (formato del Gestor: `titulo` + `cambios`
  con `tipo` feat/mejora/fix…, voseo, emojis). El modal de novedades se abre solo con la versión
  nueva. `src/data/__tests__/version.test.js` (en el build) falla si los tres no coinciden.
  Commits en español `vX.Y.Z: qué cambia`. Si verifica, commitear y pushear directo a `main`
  y avisar "pusheado, tarda unos minutos" (pusheado no es publicado).
- Las reglas de Firestore NO se publican con el push: hay que desplegarlas aparte
  (`npx firebase deploy --only firestore:rules`) o pegarlas en la consola.
