# Datos y seguridad

- Colecciones de primer nivel: `tarjetas`, `gastos`, `pagos`, `resumenes`. Cada doc lleva `uid`.
- Login: solo Google, con mail verificado (`mailDeGoogle()` en `firestore.rules`).
- Las consultas TIENEN que filtrar `where('uid', '==', uid)`: una consulta sin filtro la rechazan
  las reglas aunque todos los docs sean tuyos.
- Pruebas: `npm run test:reglas` levanta el emulador (necesita Java) y corre
  `tests/reglas/reglas.test.js`: dueño sí; otro usuario, sin sesión, mail sin verificar o
  login no-Google no; nadie se adueña ni regala un doc (uid de antes y de después).
- Fusible de lecturas (`src/servicios/fusibleLecturas.js`): más de 20.000 docs del servidor en
  un día ⇒ corta todas las escuchas. Lo leído de la caché no cuenta.
