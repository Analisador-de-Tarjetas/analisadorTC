# Datos y seguridad

- Cada usuario = un "hogar" de una persona: `hogares/{uid}` (lo crea `obtenerHogarDelUsuario`).
- Todo doc de datos lleva `hogarId == uid`. Colecciones: las de `esColeccionDelUsuario()` en
  `firestore.rules` (comprobantes, cuentas, categorias, comercios, cierresMes, eventos…).
  Una tarjeta es una `cuenta` con `tipo: 'tarjeta_credito'`; una compra es un `comprobante`
  `pago_tarjeta` con `cuenta_origen_id` = la tarjeta y `cuotas`.
- Login: solo Google, con mail verificado (`mailDeGoogle()`).
- Las consultas TIENEN que filtrar `where('hogarId', '==', uid)`: sin filtro, las reglas la rechazan.
- Pruebas: `npm run test:reglas` (emulador, necesita Java): 111 pruebas — dueño sí; otro usuario,
  sin sesión, mail sin verificar o login no-Google no; nadie se adueña ni regala un doc.
