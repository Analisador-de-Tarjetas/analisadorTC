# 🚀 Guía de lanzamiento

Lo que falta para que la app salga al público y se pueda promocionar y cobrar. La parte de código
ya está hecha (ver "Ya está listo" al final); esto son trámites y cuentas a nombre del dueño.

## 1. Dominio propio (primero: casi todo lo demás lo necesita)
- Comprar el dominio. `.com.ar` en NIC Argentina (nic.ar, con clave fiscal) o `.com`/`.app` en
  cualquier registrador. Elegir el nombre definitivo de la app ANTES (el dominio lo sigue).
- Vercel → proyecto → Settings → Domains → Add → seguir las instrucciones de DNS.
- Firebase → Authentication → Configuración → Dominios autorizados → agregar el dominio.
- En `index.html`, cambiar `og:image` a `https://TU-DOMINIO/compartir.jpg`.
- Crear un mail de contacto con el dominio (ej. `hola@tu-dominio`).

## 2. Datos del responsable (Ley 25.326)
- Completar `src/data/legal.js`: responsable (nombre o razón social), CUIT, domicilio, mail de contacto.
- Las páginas de Privacidad y Condiciones los muestran solos.

## 3. Inscripción en la AAIP (Registro Nacional de Bases de Datos)
- Es obligatoria para una base con datos personales de terceros. Se hace online por
  **Trámites a Distancia (TAD)** con clave fiscal: buscar "Inscripción de bases de datos personales".
- Datos que piden: responsable, finalidad ("registro y análisis de gastos con tarjeta de crédito
  cargados por el propio usuario"), tipos de datos (identificatorios: nombre, mail; patrimoniales:
  consumos), dónde se alojan (Google Cloud, San Pablo, Brasil), medidas de seguridad.
- Con el número de inscripción, completar `registroAAIP` en `src/data/legal.js`.

## 4. Verificación de la app en Google (pantalla de login con nombre propio)
- Google Cloud Console (proyecto `analisadordetarjetas-d84ca`) → APIs y servicios → Pantalla de
  consentimiento de OAuth: nombre de la app, logo (`public/icono-512.png`), mail de soporte, links a
  `https://TU-DOMINIO/privacidad` y `/condiciones`, dominio autorizado.
- Verificar el dominio en Google Search Console.
- Enviar a verificación de marca. Como la app solo pide nombre, mail y foto (alcances básicos), es
  rápida y no requiere auditoría de seguridad.

## 5. Firebase listo para tráfico
- Pasar a plan **Blaze** y poner una **alerta de presupuesto** (Google Cloud → Facturación →
  Presupuestos y alertas), por ejemplo 10 USD/mes con aviso al 50% y 90%. Con el plan gratis, si se
  pasan las lecturas del día la app deja de funcionar hasta el día siguiente.
- **Restringir la clave web** (Google Cloud → APIs y servicios → Credenciales → la "Browser key"):
  referentes HTTP = tu dominio y `analisador-tc.vercel.app`.
- Opcional, recomendado: **App Check** con reCAPTCHA (evita que usen tu Firebase desde otra página).
- Authentication: dejar habilitado SOLO Google.
- Publicar las reglas de `firestore.rules` cada vez que cambien (Firestore → Reglas → Publicar).

## 6. Vercel Pro y repo privado (antes de cobrar o poner publicidad)
- El plan Hobby de Vercel es solo para uso no comercial. Pasar el equipo a **Pro** (~20 USD/mes).
- Con Pro, pasar el repo de GitHub a **privado** (Settings → Danger Zone → Change visibility).
  El código del cálculo de cuotas y los lectores de resúmenes son la ventaja de la app.

## 7. Para cobrar (cuando llegue)
- Alta fiscal (monotributo, actividad de servicios informáticos) y facturación electrónica.
- Cobro de suscripciones: Mercado Pago Suscripciones es lo más simple en Argentina.

## Ya está listo (código)
- Login solo con Google verificado; reglas por usuario probadas (112 pruebas).
- Política de privacidad y condiciones con la leyenda de la AAIP; se completan con `legal.js`.
- **Borrar mi cuenta y todos mis datos** (⚙️ Ajustes): borra todo en el servidor y la cuenta.
- El PDF del resumen se lee en el teléfono: nunca se sube.
- Instalable en el teléfono (manifest + íconos) y tarjeta para compartir el link (`compartir.jpg`).
- Sin costo por usuario (sin IA): el plan gratis de Firebase alcanza para los primeros miles.
