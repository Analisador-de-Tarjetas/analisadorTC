# Arranque y decisiones

App sacada de la suite de Tarjeta del Gestor de Hogar (`control-gastos`, privado) como app
pública y multiusuario.

| tema | decisión | por qué |
|---|---|---|
| IA | sin IA paga | la pagaría el dueño por gente de afuera |
| Leer resúmenes | PDF → texto en el navegador + parser por banco; también "pegar texto" y carga manual | reemplaza a la IA sin costo |
| Backend | Firebase nuevo (Auth Google + Firestore) | plan gratis alcanza al arrancar; si crece, Blaze con tope |
| Cuentas | Gmail nuevo dueño de Firebase y Vercel | aislar de lo personal |
| GitHub | organización `Analisador-de-Tarjetas`, repo `analisadorTC` | aislado |
| Stack | React 18 + Vite + Tailwind | el del Gestor: se reusa código |

## Alcance
**v1:** tarjetas (cierre, vencimiento, límite), compras en 1 pago y en cuotas, vistas
"Por resumen / Compras del mes / Próximos / Todos", importar resumen (PDF o texto) con
conciliación, pagos del resumen (total / mínimo / parcial), dólares, resumen ejecutivo con PDF.

**v2:** FLEX (Naranja), estadísticas, topes de 1 pago, qué tarjeta conviene, costo financiero
anual, grupos de tarjetas.

## Plan
1. ✅ Esqueleto: login Google, reglas por uid probadas, privacidad/condiciones, v0.1.0.
2. ✅ Capa de cálculo del Gestor copiada tal cual (60 módulos + 29 archivos de tests, 503 pruebas).
   No toca Firestore: el paso de `hogarId` a `uid` se hace al traer las pantallas.
3. Pantallas, por partes:
   - ✅ a) Pantalla de Tarjetas del Gestor (`TarjetasSuite` y todo lo que importa, ~300 archivos)
     + alta de tarjeta (`ModalEditarCuenta` con `tipoInicial="tarjeta_credito"`) + carga de
     compras en 1 pago y en cuotas (`ModalGastoTarjeta`). v0.3.0.
   - b) Vistas Por resumen / Compras del mes / Próximos / Todos (vienen con la suite: revisar).
   - c) Pagos del resumen y dólares.
   - d) Importar resumen con conciliación + lector por banco.
   - e) Resumen ejecutivo con PDF.

## Cambios respecto del Gestor (`// Analisador:`)
- `firebase.js`: config de este proyecto + modo emulador (`VITE_EMULADOR`).
- `config/acceso.js`: sin lista de mails (entra cualquier Google verificado).
- `services/hogarService.js` → `obtenerHogarDelUsuario`: hogar = `hogares/{uid}`, se crea solo.
- `TarjetasSuite.jsx`: sin "📸 Subir comprobante" (IA); "Cargar un gasto acá" abre la carga a mano.
- `ModalEditarCuenta.jsx`: prop `tipoInicial`; con una tarjeta (`sinExtras`) no muestra Tipo de cuenta,
  Resumen, Reconocimiento, Funciones ni Notas (prop `oculta` de `Seccion`); Identidad + Identificación
  van juntas ("💳 Tarjeta", fragmento `camposEmisor`) y el tope del mes va dentro de "Límite, deuda y
  tope" (fragmento `camposTope`). Los datos guardados se conservan.
- `firestore.rules`: reescritas para hogar = uid (sin `get()`/`exists()`: más baratas).
- `UI/ModalNovedades.jsx`: sin la solapa de bitácora ni el panel de actualización. El número de
  versión va en el encabezado de `paginas/Inicio.jsx` (como el Layout del Gestor).
- 🔐 Candado del Gestor tal cual (`UI/BloqueoApp`, `UI/AjustesCandado`, `utils/bloqueo.js`,
  `services/reverificar.js`): se configura por dispositivo desde ⚙️ Ajustes (`componentes/ModalAjustes.jsx`),
  y `BloqueoApp` envuelve `paginas/Inicio.jsx`.
- 📥 Lector de resúmenes SIN IA (`utils/lectorResumen/`): `pdfTexto.js` saca el texto del PDF en el
  navegador (pdf.js 3.x: el 4.x usa `Promise.withResolvers`, que falta en iPhones viejos) y rearma
  los renglones por altura; `generico.js` arma el MISMO "análisis" que armaba la IA del Gestor
  (`PROMPT_ANALISIS`), así `ModalImportarCuotas` se usa tal cual. `index.js` prueba primero los
  lectores por banco (`LECTORES_POR_BANCO`, vacío hasta tener PDFs de ejemplo) y si no, el genérico.
  Pantalla: `Analisis/tarjetas/ModalLeerResumen.jsx` (botón "📥 Importar resumen" de cada tarjeta).
  ⚠️ Sin "saldo anterior" leído, `pagos_del_periodo` va en null (`pagos_leidos` guarda el número): si no,
  `arrastreDelResumen` da "0 − pagos" = un saldo a favor inventado del tamaño del pago (v0.7.1, Naranja X).
  Devoluciones (v0.11.0): `importar()` las guarda como `credito_resumen` (menos las que anulan una
  cuota y las ya cargadas), así el total de la app = el del banco. v0.14.2: la lista sale de
  `devolucionesACargar` y se resta de `porImportar` (la diferencia proyectada ya las cuenta); al importar
  se guarda `pagoMinimoPorMes` / `financiacionPorMes` (ctx.editarCuenta). Genérico: renglones ≈ total →
  cuenta al día (saldo anterior = pagos).
- `Analisis/ModalesGasto.jsx` → `ModalGastoTarjeta`: `CARGA_SIMPLE` esconde finalidad, ocasión, evento,
  recurrencia, ¿de quién es?, ¿quién es? (agenda), servicio y dividir en categorías. Lo no preguntado
  no se guarda. Las categorías se ven en Total general → ver detalle → un bloque → "Por categoría".
- Secciones de 💳 Tarjeta del Gestor (`AnalisisPage`) en `paginas/Inicio.jsx`: 🧠 Decidir, 💳 Tarjetas,
  🧾 Movim., 📊 Estado, 🛒 1 pago (sin 🤖 Analizar, que era IA). `DeudasProvider` sumado en `main.jsx`.
  `MovimientosTarjeta`: sin el enlace "💰 Generales →" (no hay movimientos de cuentas).
- 💳 Card simple (v0.8.0, `TarjetasSuite.jsx`): `detalleDe` = null → `listaSimple` (una card por tarjeta,
  sin agrupar por banco; números de `numerosDeCard`, que repite las cuentas de la card completa con
  offCard = 0: dataPorTarjeta, saldoDeTarjeta, deudaPorCuotas, estadoDelResumen, aPagarDelProximo).
  `detalleDe` = id → la vista del Gestor de ESA tarjeta (gruposPorBanco filtrado, sin la ficha del
  banco) + Total general y barra de endeudamiento. Los modales se montan igual en las dos vistas.
- Card completa más liviana (v0.8.1): sin Total general, barra de endeudamiento ni "Resumen ejecutivo
  de todas" en la vista de una tarjeta (este último, al pie de `listaSimple`); cabecera con banco ·
  dígitos; sin ☑️ Marcar revisado, sin la nota "Cerró solo", sin 💰 Pagar (card, lista y ⋯ Más).
- `DetalleTarjeta.jsx` (v0.9.0): fila "Ver" (Por plan / Por monto / Por fecha / Como el resumen) en lugar
  de "Ordenar" + solapas; `plano` = lista corrida en UNA sección (por monto o fecha). Sin "Crear mis
  grupos" ni el "Ver por plan de cuotas (N)" plegado. La línea "Este mes pagás…" de `listaSimple`
  abre `ModalResumenGlobal` (el ex Total general: mes a mes, por plan y por categoría).
- ⏭️ SIN PAGOS, SIN ARRASTRE (v0.9.1): `impagoQuePasaAlProximo()` en `utils/saldoTarjeta.js` devuelve 0
  y es la única puerta del arrastre: card simple, card completa, `ModalExplicarNumeros` y
  `unionDeTarjetas` (📊 Estado). El importador no deduce arrastre (`arrastreCalculado = null`); el del
  banco (saldo anterior − pagos leídos) sí vale. Lo vigila `utils/__tests__/sinArrastre.test.js`.
- 🏠 Panel de inicio (v0.10.0): `paginas/PanelInicio.jsx`, todos sus números de `panelDelMes`
  (`utils/panelInicio.js`, 7 pruebas): este mes y vencimiento (datosDeMes, igual que las cards),
  curva de cuotas 12 meses, liberaciones, deuda total, mejor día para comprar (resumenDeLaCompra +
  fechasResumen) y categorías contra el mes anterior. Solo pesos.
  Secciones: Inicio · Tarjetas · Movimientos; Decidir / Estado / 1 pago = herramientas (`HERRAMIENTAS`
  en `paginas/Inicio.jsx`), con "← Inicio". Las secciones van con `pantalla()` (lazy): Inicio ~100 kB.
- 🍊 Lector de Naranja X (v0.11.0): `utils/lectorResumen/bancos/naranja.js` (`reconoce` / `leer`), primero
  en `LECTORES_POR_BANCO`. Devuelve además `tarjeta` (banco, diaCierre, diaVencimiento, limite);
  `leerResumen` la completa con el genérico. Probado con un resumen inventado (`naranja.test.js`) y
  contra uno real en la sesión (cierra al centavo; el real NO está en el repo).
- 📥 Empezar con el PDF (v0.11.0): `ModalLeerResumen` sin `tarjeta` = modo empezar (tarjeta detectada,
  editable, o elegir una existente) → `crearEImportar` en `paginas/Inicio.jsx` (`useCuentas().crear`
  ahora devuelve el id) → `TarjetasSuite` recibe `importarPendiente` y abre `ModalImportarCuotas`.
- 📈 Cuotas contra la inflación (v0.12.0): `utils/cuotasInflacion.js` (cuota / Π(1+i) con el IPC de
  `hogar.inflacionIPC`; meses sin dato = promedio de los últimos 3 publicados, `inflacionProyectada`).
  El IPC lo completa `useIPCAutomatico` (API pública de ArgentinaDatos, una vez por día).
- 🔁 Suscripciones (v0.12.0): `utils/suscripciones.js` — mismo comercio (`claveDeComercio`, sin prefijos
  DLO*/MERPAGO*) en 2+ meses, o un servicio conocido; aumento = último cobro vs el anterior. 1 pago, pesos.
- 🏷️ Categorías (v0.13.0): `CATEGORIAS_DEFAULT` (categoriasService) — las del hogar quedan `historica`
  (no se ofrecen, se leen igual), algunas renombradas, nuevas de tarjeta con su bloque en `GRUPO_DE_DEFAULT`.
  Ningún `value` se borró: el código del Gestor usa varios por nombre.
- Ficha (`History/ComprobanteModal.jsx`): `FICHA_SIMPLE` esconde finalidad, ocasión, recurrencia y el avatar.
  `fichaCorta` (compras con tarjeta, v0.14.1): sección "🏪 Comercio" (receptor + concepto editables) en lugar de
  De dónde/A dónde y Concepto; sin Moneda del cobro (salvo conversión), Origen y relaciones, Datos del
  comprobante, el aviso de naturaleza ni el del bloque de la categoría.
- 🗑️ Borrar cuenta (v0.13.0): `services/borrarCuenta.js` (reautentica con Google, borra cada colección por
  hogarId, bitácora, respaldos, el hogar y el usuario de Auth). La regla de la bitácora permite `delete` al
  dueño. Lanzamiento: `docs/lanzamiento.md`; datos del responsable en `src/data/legal.js`.
- 📅 Lo que viene (v0.14.0): `utils/proyeccionTarjetas.js` (⚠️ NO `proyeccion.js`: ese es del Gestor y lo
  usan los informes). Comprometido = `datosDeMes().totalEsteMes`; estimado = promedios de los últimos 3/6/12
  resúmenes (1 pago, suscripciones, cuotas nuevas simuladas, cargos) × inflación; en el próximo resumen,
  menos lo ya cargado. Suscripción desconocida = 1 cobro por mes y montos ±30% (`PARECIDO`).
- ➕ Agregar tarjeta (v0.15.0): menú en el encabezado de `paginas/Inicio.jsx` (PDF → `setEmpezando`, manual →
  `ModalEditarCuenta`). ⋯ Más de cada tarjeta: ✏️ Editar (`editandoTarjeta` → ModalEditarCuenta, sin su botón
  Eliminar, que dejaba compras huérfanas), 🧹 Vaciar y 🗑️ Eliminar (`services/vaciarTarjeta.js`: borra los
  comprobantes con la tarjeta de origen o destino, sus análisis y los campos por mes `CAMPOS_DE_DATOS`).
- 🎉 Aviso de versión (v0.15.1): `components/UI/AvisoVersion.jsx` y `utils/versionApp.js` del Gestor (con su
  test); `vite.config.js` escribe `version.json` en cada build. Mira al abrir, cada hora y al volver a la
  app. Cambios: abajo de todo (sin barra de navegación) y botón "🔄 Actualizar ahora" de ancho completo.
- 🧘 Vista tranquila de una tarjeta (v0.16.0): con `detalleDe`, el detalle se abre de entrada (`verDetalle`) y no
  se cierra (tocar el mismo filtro lo saca); `DetalleTarjeta` con `simple`: sin solapas, sin `BarraMeses` (manda
  la de la cabecera), sin chips de Tipo (filtra la composición de `CuerpoTarjeta`, que con `detalleDe` no se
  pliega), total en una línea (`data-filtro-simple`), la caja "de qué está hecho" en `PlegadoSiSimple`, sin las
  comparaciones por plan, "Todos los movimientos" al pie y el Resumen ejecutivo al final.
- 🧠 Resumen ejecutivo sin pagos (v0.17.0): `SIN_PAGOS` en `utils/informes/ejecutivoTarjeta.js` — no evalúa las
  reglas de pagos (`REGLAS_DE_PAGOS`: impago, parcial, anteriorParcial, atraso, dolares), estados "Cerrado, por
  vencer" / "Ya venció", diagnóstico "es de $X y vence el…", plan "Tenés que pagar…"; la pantalla y el PDF
  muestran Vence / Pago mínimo en vez de Pagado / Falta pagar y no muestran la puntualidad. Test del Gestor ajustado.
- ⚙️ Renglón (v0.17.0, `DetalleTarjeta` con `simple`): `BotonMenuRenglon` → `MenuDelRenglon` (estado `menuDe` en el
  detalle, para que no se cierre al redibujar) + `SellosDelRenglon` en lugar de `AccionesDeControl`.
- ‹ › Barra de meses del Inicio (v0.18.0): `off` en `PanelInicio` es el ÚNICO mes elegido (flechas del recuadro,
  barras de "Lo que viene" y "En qué se te va"); mes futuro = `proyeccion().meses` + `vencimientoDelMes` +
  `categoriasDelMes` (utils/panelInicio.js). Importar completa `diaCierre`/`diaVencimiento` si faltan.
- 🧹 v0.19.0: ⋯ Más en solapas (`solapaMas` en `TarjetasSuite`; "Cargar un gasto acá" salió, está a la vista);
  en la vista simple la lista de cuotas va plegada (`cuotasAbiertas`, `data-plegar-cuotas`; abierta si se llegó
  con filtro); "Ciclo abierto" en `CuerpoTarjeta` solo si `comprasCicloTotal > 0`.
- Nombres reales de los comentarios y tests del Gestor reemplazados por genéricos (repo público).
4. Lector de resúmenes, un banco por vez con PDFs de ejemplo.
