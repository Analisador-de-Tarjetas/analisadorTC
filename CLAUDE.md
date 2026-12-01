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
- La capa de cálculo (`src/utils/`, `src/data/`) viene TAL CUAL del Gestor de Hogar
  (`alvarogrignola27/control-gastos`, commit 6816f3d). Detalle en `docs/modulos/tarjetas.md`.
- Cada número sale de UNA función de `src/utils/`; las pantallas no calculan.
- Probar la ACCIÓN, no el botón: montar la pantalla real y mirar qué se escribió.
- Firestore: todo doc lleva `uid`. Reglas: leer/borrar mira el uid de ANTES, crear el de DESPUÉS,
  editar los DOS. Colección nueva ⇒ sumarla a `firestore.rules` y a `tests/reglas/reglas.test.js`.
- Lecturas SOLO con `escucharMios()` (`src/servicios/escuchar.js`: onSnapshot filtrado por uid,
  caché persistente, fusible de lecturas). NUNCA `getDocs` de colecciones en pantallas ni
  relecturas en `focus`/`visibilitychange`.
- Rutas con `React.lazy`. Tipografía de 4 escalones: `text-nota/aux/cuerpo/titulo`.
  Botones `py-2` mínimo. Un rol = un color.
- Cada cambio visible: subir versión en `package.json` y `src/version.js` y sumar la novedad.
  Commits en español `vX.Y.Z: qué cambia`. Si verifica, commitear y pushear directo a `main`
  y avisar "pusheado, tarda unos minutos" (pusheado no es publicado).
- Las reglas de Firestore NO se publican con el push: hay que desplegarlas aparte
  (`npx firebase deploy --only firestore:rules`) o pegarlas en la consola.
