> Copiado tal cual de `control-gastos/docs/modulos/tarjetas.md` (Gestor de Hogar, commit 6816f3d). Las referencias a hogar, IA o pantallas del Gestor todavía no aplican acá.

# 💳 Tarjetas (resúmenes, 1 pago, importador, recargas, decidir)

> Notas de trabajo del proyecto. Salieron de `CLAUDE.md` en la v3.5.0: allá quedaron las
> reglas; acá, el detalle de cada pantalla. Una nota nueva de esta área va en ESTE archivo.

## 🛒 Un Pago: en qué se gastó y cómo vino (v2.932.0)

Evolución de Un Pago en TRES solapas, cada una con un trabajo y sin repetirse
(`useRecordado('gf_un_pago_solapa')`, `useAnotarUso('unPago', …)`):
🛒 En qué se gastó (`unPago/EnQueSeGasto.jsx`, la inicial) · 📈 Evolución
(`unPago/EvolucionCategorias.jsx`) · 🧾 Clasificar (`MovimientosUnPago`, lo
único que escribe: `hogar.clasificacionUnPago`). Se borraron `CategoriasUnPago`,
`CategoriasDelMes`, los Indicadores / Lectura / SerieMensual / MesParcial de
`PartesUnPago`, `porClasificacion`, `lecturaEvolucion` y `filtrarPorCategorias`.

- ⚠️ **Ningún filtro escondido viaja entre solapas** (el "mes elegido" y las
  categorías tildadas de la v2.931 filtraban todo sin verse). Gobiernan la
  barra de arriba (`data-contexto-un-pago`: período + tarjeta, `data-periodos`
  lo dice) y nada más. Tocar un mes abre su detalle EN 📈 Evolución.
- `enQueSeGasto(items, act, ref, { nombreDe })` es LA cuenta por categoría de
  un período: lo pendiente (`CLAVE_PENDIENTE`) es una fila más (Σ filas =
  total), `contribucion` suma EXACTO la diferencia (centavos a la más grande),
  `comercios` (top 5 con `antes`), `serie` (≤12 meses), `cambio` = cantidad ×
  ticket ((n₁−n₀)·t₀ + resto), `pendiente` para el aviso. Distinto largo
  (Elegir) → `parejo: false`, compara el promedio por mes y lo dice.
  `lecturaDelGasto` (frases con `id`: total / cambio / principal ≥50% con
  ≤3 categorías / contrapeso). `ORDENES_GASTO` + `ordenarGasto`.
- 📈 `categoriasPorTotal` da el orden (y el color, `PALETA`; pendiente ámbar,
  "Otras" gris). Chips `data-chip-cat` (por defecto las 5 más grandes) →
  barras apiladas o líneas (`gf_un_pago_grafico`, `data-grafico`) y la tabla
  `data-tabla-evolucion` (filas `data-fila-evolucion`: categorías, `__otras`,
  total = `serieMensual`, compras, vs mes ant. al mismo punto si es parcial).
  `data-abrir-mes` → `data-detalle-mes` = `categoriasDelMes` (vs anterior y
  promedio; cada fila abre sus compras) + `data-clasificar-mes` (lleva a
  🧾 Clasificar con ese mes y las pendientes).
- CSV: `filasCsvUnPago({ porCategoria })` suma la tabla categoría × mes.
  Escenas en `anchos.mjs` (360/412).

## 🎯 Topes en 1 pago · 🛒 1 pago es una sección (v2.933.0)

- Tarjeta tiene SEIS secciones (`BOTONES_SECCION`, `data-secciones-tarjeta`,
  de a tres en el teléfono): la sexta es 🛒 1 pago (`unpago`) =
  `EvolucionUnPago` como página (ya no es modal ni está en 📊 Estado). Cuatro
  solapas: 🛒 En qué se gastó · 📈 Evolución · 🎯 Topes · 🧾 Clasificar.
- `hogar.topesUnPago = { total: n, categoria: n }` (`guardarTopesUnPago` con
  `previo`). ⚠️ La clave del total es `total` (`TOPE_TOTAL_UN_PAGO`), sin `_`
  adelante: `limpiar` saca esas claves y el tope se perdía sin error. Por MES
  DEL RESUMEN y para todas las tarjetas. `estadoTopesUnPago(items, mes, mapa,
  { compra })` = `estadoDeTope` (el semáforo de siempre) del total y de cada
  categoría con gasto o tope; lo pendiente se muestra sin tope.
  `unPago/TopesUnPago.jsx` (`data-tope-un-pago`, `data-mes-tope-un-pago`,
  `data-guardar-tope-un-pago`, `data-quitar-tope-un-pago`, el mes "· hoy" =
  donde caen las compras de hoy en la mayoría de las tarjetas, `mesDeUnaCompraHoy`).
- ⚠️ **Lo cargado a mano entra con su categoría** (`claseDeLaCarga`):
  `comprasUnPago({ validas })` usa la categoría de Finanzas si la compra NO es
  `importado_resumen` y la categoría se ofrece para clasificar
  (`claseOrigen: 'carga'`, "Clasificada al cargar"); lo clasificado acá manda
  (`'vos'`). Sin eso el tope por categoría no podía avisar al cargar.
- Al cargar: `UI/TopeUnPagoAlCargar` (pieza `topeUnPago` de `puertas.mjs`, en
  las cinco puertas + ModalEditarComprobante con `excluirId`):
  `compraUnPagoSimulada` (la misma regla del análisis: tarjeta, 1 pago, mes del
  resumen) y `BarraTope` del total y de la categoría elegida
  (`data-tope-un-pago-al-cargar`). Solo con topes puestos; avisa, no frena, no
  escribe. Pruebas: `topeUnPagoAlCargar.test.jsx`, `evolucionUnPago.test.jsx`,
  `categoriasUnPago.test.js`. Escena en `anchos.mjs`.
- Aparte quedan los topes POR TARJETA (`topesTarjeta.js`, `planes[1]` = 1 pago
  en el próximo resumen de esa tarjeta), que se ponen en la tarjeta.

## 📅 1 pago con la barra de meses (v2.934.0)

- Arriba de 🛒 1 pago va `UI/BarraMeses` (la de toda la app, `data-barra-un-pago`,
  `offset` desde el mes actual): UN resumen contra el anterior. Si el resumen
  no terminó (`esParcial`), el anterior va AL MISMO PUNTO: `enQueSeGasto(…,
  { corteRef: unMesAntes(hoy) })` (la regla de `serieMensual`; `ref.alDia`).
  El mes de la barra abre su detalle en 📈 Evolución (`mesInicial`, sincronizado)
  y es el de 🎯 Topes (`TopesUnPago mes`, ya sin chips propios;
  `data-mes-topes-un-pago`, `data-ir-mes-de-hoy` = `onIrAMes`). En 🎯 Topes la
  barra se ve siempre. El gráfico con la barra = el año que termina en el mes.
- Los períodos largos (3v3, 6v6, 12v12, Todo, Elegir; ya no "Mes vs mes") van
  detrás de `data-modo-comparar` ("⚖️ Comparar períodos" / "📅 Volver a un
  mes", `useRecordado('gf_un_pago_modo')`). 🧾 Clasificar sigue a la barra
  desde la v2.941.0 (ver abajo).

## 📋 1 pago: chips del mes y vista Tabla (v2.935.0)

- 📈 Evolución: los chips son los del MES mirado (`mesRef` = el de la barra o
  el último; `categoriasPorTotal(items, [mesRef])`), y por defecto se apilan
  las 5 más grandes DE ESE mes. Las de otros meses van detrás de
  `data-ver-todas-cats` (y una elegida a mano se sigue viendo).
- Tercera vista `📋 Tabla` (`data-grafico="tabla"`, `gf_un_pago_grafico`,
  prop `graficoInicial`): `TablaPorMes` (`data-tabla-por-mes`, un renglón por
  mes, el más nuevo arriba: total, compras, promedio, vs mes anterior y de qué
  está hecho = `composicionPorMes` (unPago.js: por categoría, suma EXACTO el
  mes): barrita de colores + las tres más grandes (`data-composicion-mes`).
  Tocar un mes abre `data-detalle-mes`. Sin chips ni gráfico. Escena en `anchos.mjs`.

## 🛒 1 pago: Clasificar con la barra, qué compras son y cada número se abre (v2.941.0)

- 🧾 Clasificar sigue a la BARRA (`mesesClasificar` en EvolucionUnPago): las
  compras de ese resumen; el centro (`onCentro`, solo en esta solapa) alterna
  `todosMeses` (`data-barra-un-pago="todos"`, de la primera compra a la
  última). En las otras solapas el centro vuelve al mes de hoy. Mover la barra
  apaga "todos" (`moverBarra`). Se sacó el `<select>` de mes de
  `MovimientosUnPago` (`meses` + `titulo`, `data-meses-clasificar`). Acá no hay
  "⚖️ Comparar períodos". `irAClasificar({ mes })` mueve la barra a ese mes.
- 🗓️ En qué se gastó: `act.fechas` / `ref.fechas` (`rangoDeFechas`, primera y
  última compra de verdad) y, con un resumen, `ventanasDeCompra(mes, tarjetas)`
  (cierre anterior + 1 → cierre, con los cierres corregidos):
  `data-periodo-compras`, `data-fechas-compras`, `data-ventana-tarjeta`,
  `data-fechas-contra`.
- 📈 Evolución: tocar un chip = `foco` (sola en el gráfico, sin "Otras";
  `data-foco`, `data-quitar-foco`). La tabla: `clavesTabla` = las del gráfico o
  TODAS (`gf_un_pago_tabla_todas`, `data-tabla-todas`). Cada número es
  `data-celda="clave|mes"` (`__otras`, `total`, `compras`) →
  `unPago/ModalCelda` = `desgloseDeCelda(items, mes, { claves | excepto })`
  (por categoría con sus compras; Σ = la celda). ⚠️ ModalCelda va en z-[45]:
  arriba del header (z-40) y debajo de la ficha (ComprobanteModal z-50), que
  se abre desde ahí.
- `PROMPT_RESUMEN` se borró; `modo: 'resumen'` → 410.
- 🔮 Proyección NO lee la cola "A pagar" de los servicios (proyecta el promedio
  de pagos por `diaVencimiento`), así que el `excluir` de `deudasPorMes` no
  aplica ahí: no hay doble conteo que sacar.

## 📥 Importador: corregir el importe y asociar el nombre (v2.942.0)

- `correccionDeImporte(it, comp)` (conciliadorResumen.js): con el MISMO plan,
  cuota del banco × cuotas del gasto → `{ monto, antes, cuotaBanco, cuotaApp,
  dif, cuotas }`; null si coincide, si cambia el plan o si es un ticket
  (`_partesIds`/`division_id`: se corrige desde la ficha).
- `tarjetas/AjustesDelRenglon` (`data-ajustes-renglon`) en los renglones en
  revisión o conciliados con gasto: ✏️ `data-usar-importe-banco` /
  `data-otro-importe` → `actualizarComprobante(id, { monto })` (SOLO `monto`),
  y 🔗 `data-asociar-nombre-btn` = `aprenderAlias` (variante de la ficha; NO
  marca `controlado` ni concilia). `nombreDistintoDe` usa `mismoComercio` con
  el `canon`. Hechos en `ajustesHechos` (`data-importe-corregido`,
  `data-nombre-asociado`). Escena en `anchos.mjs`.

## 🎁 Mover un reintegro entre cuenta y resumen (v2.943.0)

- `reintegrosDe(c, comprobantes)` (utils/reintegro.js): desde la compra, los
  `reintegro_tarjeta` con `comprobante_origen_id` = su id; desde el reintegro,
  él mismo. `cambiosAlMoverReintegro(r, { aResumen, tarjeta, cuentaId,
  resumenMes, … })` deja el movimiento como lo arma `comprobanteDeReintegro`:
  resumen = tarjeta + `credito_resumen` + `resumen_mes` + `interna: true`;
  cuenta = la cuenta, `credito_resumen: false`, `resumen_mes: null`,
  `interna: false`. Reescribe el concepto solo si es el automático
  ("Reintegro de …"). Null sin destino.
- `History/ficha/SeccionReintegro` (sección `reintegro` de ComprobanteModal,
  `data-seccion-reintegro`, `data-cambiar-destino-reintegro`,
  `data-destino-reintegro`, `data-mes-reintegro` = del resumen ANTERIOR al de
  la compra hasta 3 después, `data-tarjeta-reintegro` solo si la compra no
  dice la tarjeta, `data-guardar-destino-reintegro`). Escribe SOLO el
  reintegro. Prueba: `reintegroFicha.test.jsx`.

## 🚫 Cuotas anuladas en el importador (v2.944.0)

- La IA (`api/extract.js`, análisis del resumen) devuelve
  `creditos_devoluciones` (en positivo, con cuota si la dice) — antes los
  renglones con "−" se descartaban. La verificación aritmética los resta.
- `anulacionesDelResumen(items, { creditos, recordadas, canon })`
  (conciliadorResumen.js): devolución con la cuota del renglón (0,5%/$1) y
  mismo comercio o misma cuota k/n → `credito`; o marcada antes
  (`tarjeta.comprasAnuladas`, `marcaDeAnulada`: comercio + cuotas +
  montoCuota) → `recordada`. Una devolución anula UNA cuota. Entra como
  decisión `anulada` → estado `anulado` (no se tilda, `resumenDeConciliacion.anulados`,
  línea en la lectura); lo que decidís en el renglón manda.
- ModalImportarCuotas: `data-cuota-anulada` + `data-no-es-anulada`
  ('distinto', y olvida la recordada) y `data-marcar-anulada` en pendientes y
  revisión (`actualizarCuenta(tarjeta.id, { comprasAnuladas })`). No escribe
  comprobantes.

## 📥 Importador: créditos del resumen y anuladas en la cuenta (v2.945.0)

- ⚠️ `yaCargadoNeto` = cuotas registradas en el resumen − `creditosEnResumen`
  (`creditosDelResumen` SIN `arrastre_resumen` —el saldo a favor va por
  `yaImputado`/arrastre— ni `redondeo_resumen` —el banco sí cobró ese
  importe—). Lo usan `estadoDelImportador` (`yaCargado`) y `difAhora`: el
  total del banco ya trae el reintegro restado. Fila
  `data-creditos-en-resumen` en "La cuenta completa".
- Las cuotas `anulado` no entran en "Por plan" (`grupos`, `data-plan-tile`)
  ni en `diferenciaPorGrupo({ excluir })`.

## 📥 Importador: el arrastre que no cierra (v2.946.0)

- `arrastreQueNoCierra({ arrastreBanco, totalBanco, consumosLeidos })`
  (conciliacionResumen.js): si los renglones del resumen (`totalDetectadoDelMes`
  − `creditos_devoluciones`) ya dan el total a pagar (±0,5%, mín. $1) y el
  saldo anterior − pagos leído es ≥ esa tolerancia, ese arrastre está mal leído:
  `estadoDelImportador` usa 0 con `origen: 'renglones'` y devuelve
  `arrastreDescartado` (`data-arrastre-descartado`). Si los renglones no
  cierran, sigue mandando el del banco; lo manual manda siempre.

## 📥 Importador: la decisión queda en el gasto (v2.947.0)

- ✅ «Es el mismo gasto» escribe en el gasto `controlado` + `nombres_resumen`
  (los nombres con que lo trae el banco; `conNombreDelResumen`, con
  `soloEste` en cada parte de un ticket). `clasificarRenglones` lo lee con
  `loLlamaAsi` (porNombre `'confirmado'`, motivo "Ya confirmaste…"): sin eso
  la decisión vivía solo en la pantalla y en un alias del comercio, que no
  siempre llegaba al canon. `nombres_resumen` está en `NO_SE_COPIA`.
- 🧾 `queSeCompro(c)` (concepto, o los ítems) en el renglón conciliado/anulado
  (`data-que-se-compro`) y en «Ya registrado» (`data-que-se-compro-registrado`).

## 💳 Tarjeta: la card se pliega con el detalle del resumen (v2.948.0)

- `CuerpoTarjeta plegado` (`data-cuerpo-plegado`): con el detalle del resumen
  abierto desde el número grande (tab `mes`, `mesDetalle === offCard`, filtro
  `todas`) las zonas viene / usar / composición van `hidden` (montadas) y
  quedan solo los enlaces. Abierto con un filtro (tocar una fila de la
  composición) NO se pliega. Pruebas en `jerarquiaTarjeta.test.jsx`.

## 📅 1 pago: barra fija y el resumen de hoy (v2.959.0)

- `esMesParcial` decide SOLO por el cierre de cada tarjeta (`fechasResumen`:
  el resumen M cierra en M−1). ⚠️ Antes `mes >= mesActual` era parcial
  siempre: a fin de octubre el resumen de octubre (cerrado el 24/09) decía
  "todavía no cerró" y se comparaba al mismo punto. Sin tarjetas con cierre
  sigue la regla del calendario.
- `mesDeLasComprasDeHoy(tarjetas, hoy, mesActual)` (unPago.js, salió de
  TopesUnPago): el resumen donde caen las compras de hoy en la mayoría de las
  tarjetas. EvolucionUnPago arranca ahí (`offsetElegido` null = seguirlo; el
  centro vuelve ahí) y la barra dice "acá caen las compras de hoy".
- La barra va en `data-barra-un-pago-fija` (`sticky top-14 z-30 -mx-4 px-4
  sm:-mx-6 sm:px-6 bg-gray-50`), afuera de `data-contexto-un-pago` (adentro
  del recuadro el sticky se soltaba con él). `conBarra` = mes / topes /
  clasificar.
- ⚠️ `evolucionUnPago.test.jsx` va con el reloj fijo (10/10/2026): con la
  fecha real el resultado dependía del día del mes. `atras()` mueve la barra.

## 🏷️ Con tarjeta en Movimientos (v2.900.0)

`History/BloqueGastoTarjeta.jsx` (salió de HistoryPage). La regla es
`esGastoConTarjeta` (desglose.js: `pago_tarjeta`, sin internas, en pesos) y de
ahí salen las tres claves de `compararPor` (`claveGastoConTarjeta`,
`claveCategoriaConTarjeta`, `clavePlanConTarjeta`) y
`desgloseGastoConTarjeta` (por categoría y por plan; las dos listas suman el
total del bloque; `porMes` = monto ÷ cuotas, informativo). Tocar una categoría
= `chipCategoria` (filtra la lista). Escena en `anchos.mjs`.
(v2.901.0) ⚠️ El número es el PRECIO COMPLETO de lo comprado en el mes (1 pago
+ cuotas), y lo dice (`data-que-es-tarjeta`). 🗓️ "Cuándo se paga"
(`data-cuando-se-paga`) = `calendarioDeCuotas` (desglose.js): cada cuota en su
resumen con `cuotasDelGasto`, `unPago` / `cuotas` por mes; los centavos van al
último mes (la suma da EXACTO el total) y lo ya pagado va en `yaPagadas`. Es
solo lo de las compras del mes: el total de cada resumen sigue estando en Tarjeta.
(v2.902.0) Va en UN lugar: arriba del desglose, solo con 💸 Egresos abierto
(se sacó el chip "Con tarjeta" de la línea compacta). "Resumen de…" y "Después"
se comparan con `piezasDeCuandoSePaga` (desglose.js: por mes de compra, lo de su
PRIMER resumen = `primero` y el resto = `despues`, con la fecha de la compra)
+ `compararPor` (`comparaciones.tarjetaCuando`, `data-vs-primer-resumen` /
`data-vs-despues`).

## Recargas con tarjeta: liquidez, deuda y costo (v2.676.0)

⚠️ **`src/utils/recargas.js` es la ÚNICA definición** de qué es una recarga
(`esEntradaDeRecarga`, `esCargoDeRecarga`), cuánto costó (`comisionDeRecarga`,
de los MONTOS guardados: cargo − lo que entró) y cuánto financiamiento hubo
(`financiamientoDe`, `serieDeFinanciamiento`). Una recarga de $100.000 al 4,5%
son tres números que NUNCA se suman entre sí:

| número | qué es | dónde cuenta |
|---|---|---|
| $100.000 | liquidez | CAJA DISPONIBLE · 💳 Financiamiento utilizado · NO en Ingresos ni en Sobrante |
| $104.500 | deuda | la tarjeta, 1 pago, próximo resumen |
| $4.500 | comisión | ÚNICO gasto: `montoGastoReal(cargo)` = comisión, en 💸 Costo financiero |

- **No es ingreso** (ni en Caja ni en Consumo, ni en estadísticas de ingresos,
  ni en informes): si lo fuera, el mes en que más te endeudaste parecería el
  mejor. En una CUENTA o PERSONA, "Ingresos" es lo que entró y tiene que cuadrar
  con el saldo: ahí sigue sumando, con la aclaración "💳 incluye $X de recargas".
- ⚠️ **Las dos identidades** (v2.678.0), en TODAS las pantallas:
  `SOBRANTE = ingresos genuinos − egresos` y
  `CAJA DISPONIBLE = SOBRANTE + recargas`, así que `CAJA SIN RECARGAS = SOBRANTE`.
  Con recargas, caja disponible ≠ sobrante (la v2.677.0 los había igualado).
  Las arma `composicionDeCaja`; la conciliación trata la recarga como una
  diferencia con nombre ("💳 Recargas con tarjeta"), no como sobrante.
- (v2.906.0) 🧾 `FinanciamientoUtilizado` muestra Pediste (`liquidez`) +
  Costo (`costo`) = Te cobra la tarjeta (`deuda`), `data-total-financiamiento`
  / `data-plata-financiamiento`, cada uno con `ComparacionDeFila` sobre
  `compararPor` de `piezasDeFinanciamiento(movs, todos, dicc)` (recargas.js,
  claves liquidez/costo/total, de `financiamientoDe`; NO se suman entre sí).
- (v2.907.0) El ENCABEZADO (`data-encabezado-financiamiento`) abre/cierra
  todo (`useRecordado('gf_abierto_financiamiento_v2', false)`, solo el
  teléfono); el filtro de la lista es `data-filtrar-recargas`. "Liquidez
  obtenida" es la aclaración de Pediste. Abajo, `costoAparte` =
  `P.costoFinanciero` − lo de las recargas que ya muestra el bloque
  (`data-costo-aparte`, "Otros costos financieros" = FLEX); sin bloque (todos
  los meses) va el total.
  (v2.908.0) El número grande del encabezado es `fin.deuda` (te cobra la
  tarjeta, `data-total-encabezado`) y abajo Pediste + Costo
  (`data-partes-encabezado`).
- **No es gasto de consumo.** El gasto aparece cuando se usa la plata. El pago
  del resumen tampoco es gasto nuevo.
- **Categorías:** la recarga nace en `recarga_tarjeta` (💳 Recarga con tarjeta,
  bloque 🔄 Movimientos internos = id `financiero`, que NO es gasto). La comisión
  se suma en `costo_financiero` (bloque 💸 Costo financiero, que SÍ es gasto)
  por `categoriaDelGasto(c)` — toda suma de gasto POR CATEGORÍA pasa por ahí.
- "Interno / Financiero" dejó de ser la categoría de las recargas: `interno` se
  llama 🔁 Movimiento interno (ajustes de saldo, refinanciaciones).
- **En qué se va la plata** (v2.679.0): `recarga_destino: { tarjeta: n, comida: n, … }`
  en la pata que ENTRA (`ingreso_cuenta`), con los destinos de `DESTINOS_RECARGA`.
  Se elige al cargar (todo a uno) y se cambia o REPARTE desde el detalle — que
  escribe en la entrada aunque estés parado en el cargo. `repartoDeRecargas`
  lo suma; lo no asignado es "sin marcar" (no se inventa) y lo asignado de más
  se recorta al neto. Es un dato aparte: no toca ingresos, caja ni comisión.
  Los destinos son del HOGAR (v2.681.0): `hogar.destinosRecarga` guarda orden,
  nombre, ícono, ocultos y propios; los arma `armarDestinosRecarga` y se leen con
  `useDestinosRecarga()`. Los de fábrica no se borran (solo se ocultan) y su `id`
  no cambia; un propio borrado se muestra como "Destino borrado", no se pierde.
  Toda pantalla que muestre un destino pasa la lista a `destinoInfo(id, lista)`.

## 📥 Importador = conciliador de resúmenes (v2.719.0)

⚠️ **`src/utils/conciliadorResumen.js` clasifica cada renglón del resumen UNA
vez** y la pantalla (`ModalImportarCuotas` + `ConciliacionResumen`) solo lo
muestra. Estados: 🟢 conciliado · 🟡 requiere revisión · 🔵 pendiente ·
⚪ ignorado.

- Niveles: **fuerte** = comercio (normalizado o alias) + plan + cae en este
  resumen + importe (2%/$50) → conciliado. **probable** = importe estricto
  (0,5%/$1) + plan en este resumen, o 1 pago con importe + fecha ≤5 días →
  revisión, **no se importa solo**. **débil** = solo el importe → se avisa y
  queda pendiente. Son las MISMAS tolerancias de antes.
- ⚠️ **Cada gasto de la app concilia UNA vez** (dos kioscos iguales contra un
  gasto: uno queda pendiente). Lo que decide el usuario (`decisiones`) manda
  sobre toda regla.
- `normalizarComercio` saca pasarelas (MERPAGO*, MODO…), acentos y números;
  une "MERPAGO*NATURGYNOA" con "Naturgy". El nombre del banco NUNCA se pisa.
- **"Es el mismo gasto"** marca el gasto `controlado` y guarda el nombre del
  banco como `variantes` del comercio (`armarCanon` las lee): la próxima vez se
  reconoce solo.
- La **diferencia** = registrado en el resumen − consumos del período, y se
  explica por plan (`diferenciaPorGrupo`) y con lo que la app tiene y el banco
  no reclama (`sobrantesDeLaApp`).
- Al importar **no se cierra**: lo importado queda ✅ y destildado, y la
  conciliación se recalcula a la vista.

## 🧠 Decidir (v2.690.0)

Sección de Tarjeta, entre Analizar y Tarjetas: "si hago este gasto, ¿qué pasa?".
Simular → analizar → decidir → recién ahí registrar.

- ⚠️ **No hay una cuenta paralela.** `utils/decidir.js` arma la compra como un
  movimiento HIPOTÉTICO (`compraSimulada`, id `__compra_simulada__`, nunca se
  guarda) y corre las MISMAS funciones de siempre con y sin él: `planDeAccion`,
  `compromisoDelMes`, `deudaPorCuotas`, `estadoLimite`, `destinoDeLaCompra`.
  El "antes" es lo que ya muestran Tarjetas y Panorama; el "después" no puede
  discrepar por una regla distinta. Un número nuevo va a la capa de cálculo.
- **El nivel sale de `UMBRALES`** (uso del límite, tramo de endeudamiento, cuota
  sobre ingreso, meses que se corre el objetivo, recargo, % de la caja). Cada
  regla que se activa trae su texto: un nivel sin su porqué es una opinión.
- ⚠️ **No inventa.** Sin ingresos no hay %; sin límite no hay disponible; con
  interés "No sé" el costo financiero es "sin dato" (se simula con el precio y
  se avisa). Lo que falta va en `faltantes`, y cada número de la pregunta libre
  dice si es `real`, `estimado` o `simulado`.
- ⚠️ **No decide.** La lectura dice cuánto cambia cada cosa; nunca "no compres"
  (hay pruebas que lo vigilan).
- 💬 La pregunta libre (`preguntaDecidir.js` + `respuestaDecidir.js`) no es un
  chat que improvisa: saca monto, cuotas y tarjeta de la frase y corre el mismo
  motor. Lo que no entiende, lo dice.
- El ingreso es el de `diagnostico` (el mismo del "% comprometido" de Panorama)
  y el objetivo es `hogar.objetivoTarjetas`.
- ⚠️ **Capacidad de pago son DOS números, cada uno con su mes** (v2.691.0):
  `proximo` (el próximo resumen, igual que Panorama) y `pico` (el mes más
  cargado mientras dura la compra). Una compra después del cierre no toca el
  próximo resumen: medirla solo con ese daba "82,1% → 82,1%". El semáforo usa
  `pico`.
- **🔀 Escenarios** (`compararEscenarios`): cada uno es `analizarCompra` con UN
  dato cambiado. Esperar = todo corrido un mes (supone que pagás el resumen en
  el medio → estimación). Pagar primero = baja deuda y sube disponible, pero NO
  cancela cuotas: el compromiso de los meses no cambia, y se dice.
- La lectura va en cuatro partes (`lecturaPorTema`: hoy / meses / compensa /
  objetivo); `lectura` es la misma lista aplanada.

## 📊 Evolución de Un Pago (v2.860.0 · rehecho en v2.862.0)

Tarjeta → 🛒 1 pago (sección propia desde la v2.933.0, `?seccion=unpago`;
antes un modal adentro de 📊 Estado) → `Analisis/unPago/EvolucionUnPago.jsx` (lazy). Una sola pregunta: cuánto
se compró en 1 pago con las tarjetas cada mes, en qué, y cómo cambió. Las
solapas son las de la v2.932.0 (ver "🛒 Un Pago: en qué se gastó y cómo vino",
más abajo); el cálculo, en `utils/unPago.js`.

- ⚠️ **LA FUENTE ES LA DE MOVIMIENTOS DE TARJETA**: el grupo "🛒 Consumos ·
  compras reales → 1 pago / contado". `utils/consumosTarjeta.js` tiene la
  clasificación de cada movimiento de tarjeta (`CLASES_TARJETA`,
  `claseDeMovimientoTarjeta`), que antes vivía adentro de
  `MovimientosTarjeta.jsx` y ahora usan las DOS pantallas, y
  `comprasUnPagoDeTarjetas`: clase `compra` + `cuotasDelGasto` con `q.n === 1`,
  por `q.mesVence`. Hay una prueba que monta las dos pantallas y compara.
- ⚠️ **El mes del análisis es el del RESUMEN** (`mesVence`), no el de la
  fecha de compra. La v2.860/861 agrupaba por fecha de compra y con otra regla
  (`esGastoReal`: sacaba terceros, internas, cuotas inválidas; Plan Z como 1
  pago) y julio–septiembre daba $2,8 M contra $3,8 M del tile. Se muestran
  los dos datos: mes del análisis y fecha original.
- ⚠️ **La categoría de Finanzas no decide nada**: ni qué entra ni dónde se ve.
  Clasificación PROPIA en `hogar.clasificacionUnPago = { compId: categoria }`
  (`guardarClasificacionUnPago`, una ruta por id → dos personas no se pisan;
  `null` = pendiente). NO escribe ningún comprobante. El hogar se lee una vez:
  lo que clasifica el otro se ve al recargar. Lo pendiente cuenta en los
  totales; solo el desglose lo muestra aparte ("Sin clasificar").
- Sugerencia (`sugerirClasificacion`): lo ya clasificado para el mismo
  comercio (≥2 y ≥75%) o la categoría de Finanzas si es de compra
  (`opcionesDeClasificacion` saca otro/transferencia/interno/recarga). Nunca
  se aplica sola; en lote se confirma diciendo cuántas y cuánto.
- Meses: `esMesParcial` = el actual y los que vienen, o uno cuyo resumen cierra
  después de hoy en alguna tarjeta. Períodos de meses completos del mismo largo
  (`periodosDelAlcance`: 3v3, 6v6, 12v12, Todo en mitades); el parcial va
  aparte y se compara AL MISMO PUNTO (compras del mes anterior hasta un mes
  antes de hoy). Los meses antes de la primera compra no son ceros. NOMINAL.
- `controlDeConciliacion`: cada mes = suma exacta de sus compras, sin ids
  repetidos; avisa compras en otra moneda (el tile las suma por su número).
- (v2.904.0) El select de clasificar (renglón y lote) va en `optgroup` por
  bloque: `agruparCategorias(opciones, …, hogar.bloquesCategoria)` en
  `MovimientosUnPago` (`OpcionesPorBloque`, `data-bloque-opciones`).
- (v2.905.0) Alcance `1m` "Mes vs mes" (`periodosDelAlcance(…, { mes })`,
  nunca el mes parcial; `data-mes-vs-mes`; `Indicadores` sin el promedio con
  un mes por lado). Los tiles Clasificadas/Pendientes filtran
  (`data-tile-estado`). `porClasificacion` trae `serie` por fila (los meses
  de ref a act, máx. 12; la última barra = `act.total` si act es un mes) y
  `CategoriasUnPago` dibuja `Serie` (`data-serie-categoria-un-pago`).
- Se sacaron (v2.862.0): Comida, forma de pago, centro de calidad, objetivo.
  `hogar.objetivoUnPago` quedó guardado pero nadie lo lee.

## 📊 Tarjeta → Movimientos: Tabla y mes a mes (v2.884.0)

- ⚠️ `utils/tablaTarjeta.js` es la cuenta de los tiles del "Impacto en el
  resumen": `cuotasPorPlan(comps, { entra, claseDe, cierreDe })` (salió de
  `statsCuotas`); `claseDe`/`cierreDe` se inyectan. La usan los tiles,
  `tablaDelImpacto` (secciones consumos / financiación / costos, subtotales,
  `porTarjeta`, total = el número de la card) y `seriesDelImpacto`
  (`categoriasPorMes` con claves plan, `sec:id`, `__total`; resúmenes ENTEROS).
- `Analisis/tarjetas/TablaImpactoTarjeta.jsx` (`data-tabla-impacto`,
  `data-tabla-plan`, `data-total-impacto`; vista en
  `localStorage['tarjeta.movs.vista']`, `data-vista-impacto`). Tocar una fila
  = tocar el tile. ⚠️ `Serie` en una celda va dentro de un `div flex`: suelta,
  la caja en línea medía 67px.
- `Analisis/tarjetas/ModalDetallePlan.jsx` salió de MovimientosTarjeta: cada
  grupo (comercio / categoría) trae `ComparacionDeFila`, con `deMes` (el mismo
  tile en otro mes: `deMesDePlan` / `deMesPorFecha`) y la MISMA clave que la
  lista (`sumarPorClave`). Sin mes (todos los meses o rango) no compara.

## 🧠 Plan de salida (v2.693.0)

Arriba de la solapa 🧠 Plan de salida (ex 🧭 Qué hacer, id `recomienda`), que
sigue teniendo todo lo de antes abajo como "El mes, en detalle".

- `utils/planSalida.js` es el cálculo. `categoriaDeCompra` clasifica cada compra
  con tarjeta: primero lo seguro (recarga, refinanciación/FLEX, cargo del banco)
  y después categoría + cuotas (obligaciones, súper en cuotas, cuotas puras,
  consumo corriente, compras en 1 pago). Grupos: 🟢 normal / 🟡 controlable /
  🔴 genera nueva deuda.
- ⚠️ **Las cuotas no son malas**: una compra real en cuotas es "cuotas puras"
  (🟢). Lo que se marca es deuda sobre deuda y el súper financiado.
- `pagandoVsGenerando`: cuatro partes que suman exacto el resumen del mes
  (cuotas existentes / financiación / nueva deuda / consumo).
- 🧹 Índice (v2.695.0) = (cuotas de compras reales + compras en 1 pago sin
  financiar) ÷ carga total. Lo que NO cuenta es `CATS_PROBLEMATICAS` (refi,
  recargas, cargos, súper financiado), el MISMO conjunto que decide la fecha:
  normalizado = problemático ≤ 10% (`UMBRAL_NORMALIZADO`) = índice ≥ 90%.
  ⚠️ No mide si el 1 pago está respaldado por ingresos (eso es Sobrante).
- ⚠️ **Comprar con tarjeta es CONSUMO, no deuda** (v2.696.0). 🆕 Consumo nuevo
  generado este mes = `generado.nueva` (compras del mes, monto entero, 1 pago o
  financiadas). "Deuda nueva" se reserva para 🟠 Financiación / deuda nueva =
  `generado.problematica` (refi, FLEX, recargas, súper financiado, cargos).
  🔵 Consumo nuevo en la carga = `partes.consumo`. Las definiciones viven en
  `DEF` de `PlanDeSalida.jsx`: el texto y el tooltip leen la misma.
- ⚠️ **Una métrica, un nombre** (v2.695.0): 🔥 Nueva presión mensual =
  `partes.nuevaDeuda` (recargas + 1ª del súper financiado en el resumen) ·
  🔴 Carga problemática actual = `porGrupo.genera` · 🔄 Deuda/financiación
  anterior = `partes.arrastre` = cuotas existentes + financiación anterior.
  🔥 Problema principal = `fuentes[0].porMes` (promedio de lo generado).
- ⚠️ Las cuotas se redondean al centavo UNA vez (`cuotasClasificadas`) y todo
  total es la suma de sus partes: nada puede diferir por centavos.
- ⚠️ **"Si seguís igual" repite el PATRÓN** de los últimos 3 meses cerrados con
  compras (por distancia compra→resumen, promediado), sin crecimiento. Las
  compras nuevas se proyectan desde el mes que viene. Sin meses de referencia
  no hay escenario ni fecha: se dice.
- Decidir usa `compraContraObjetivo`: informa, no prohíbe.
- **Dos solapas** (v2.694.0): 📋 Resumen (la inicial, siempre: situación,
  problema principal, objetivo, 4 números, lectura y "Ver plan completo") y
  🧠 Plan de salida (todo el análisis). Leen el MISMO `plan`: si un número se
  agrega a una, sale de `planSalida.js`, no de la pantalla.

## 💸 Costo de tarjeta (v2.796.0)

Tarjeta → Analizar → 💸 Costo de tarjeta (`Analisis/AnalizarAtraso.jsx`, ex "Si
me atraso"). El motor es `utils/costoTarjeta.js`; la pantalla no calcula.

- ⚠️ **FINANCIACIÓN ≠ MORA.** Mínimo en fecha = sin punitorios, el resto se
  financia con compensatorio hasta el próximo cierre. Menos que el mínimo, o
  pagar después del vencimiento = mora: punitorio sobre el MÍNIMO IMPAGO,
  siempre sobre capital (nunca se capitaliza). Estados en `ESTADOS`
  (`determinarEstadoPago`); con atraso, `detalle` dice qué se pagó tarde.
- Modelo: interés simple diario (capital × TNA/365 × días), horizonte =
  max(días al próximo cierre, días de atraso), IVA 21% sobre intereses. Sin
  punitoria cargada se usa TNA/2 (tope BCRA) y se avisa. Sin TNA no hay costo
  (`sinTasa`): un $0 diría que financiar es gratis.
- ⚠️ Una TASA se lee con `aTasa` (la coma es decimal), nunca con `aNumero`:
  "39,955" salía 39.955% (v2.795.0).
- Tasas con origen (`tasasDeTarjeta`): resumen > `tarjeta.condicionesTasa`
  (manual/contrato, se guarda desde la pantalla) > último resumen que la tuvo.
- ⚠️ Los cargos YA cobrados (`cargosAgrupados`) son historia y van aparte: no
  se suman a la simulación. `validarResumen` avisa, NUNCA corrige.
- `decisionDePago` no sabe cuánto ganás: dice cuánto cuesta, no "podés".


## 💵 Los dólares de una tarjeta en pesos (v3.20.0)

Caso: ChatGPT cobró US$ 6 en la Naranja (tarjeta en pesos). El banco lleva un
saldo en pesos y otro en dólares; los dólares se pagan en USD antes del
vencimiento (sin conversión) o el resumen los pasa a pesos con impuestos.

**Un solo filtro para todo Tarjeta.** `cuotasDelGasto(comp, tarjeta, { moneda })`
devuelve `[]` si la compra no está en la moneda pedida (por defecto, la de la
tarjeta). Así los ~60 lugares que arman cuotas, totales, deuda, planes,
conciliación, etc. siguen viendo SOLO pesos sin tocarlos uno por uno.
`esDeLaMoneda(c, moneda, porDefecto)`: sin `moneda` escrita, el movimiento es de
la moneda de su tarjeta (hay tarjetas cargadas como cuenta en USD cuyas compras
no la tienen). También filtran por moneda: pagos de resumen en `datosDeMes`,
`creditosDelResumen` y `refinanciadoDelResumen`. `saldoDeCuenta` lleva los
dólares de una tarjeta en `saldosExtra.USD` (no ensucian su saldo en pesos).

**`utils/tarjetaDolares.js`** (la única fuente):
- `dolaresDeLaTarjeta(t, comps, hoy)` → por resumen (mes de la cuota en USD):
  consumos, `pagado` (pagos en USD), `convertido` (pasado a pesos), `pendiente`
  y `estado`: `antesDelCierre` / `aPagar` (cerró, hasta el vencimiento) /
  `vencido` / `saldado`.
- `pagoEnDolares(...)`: `transferencia_enviada`, `interna`, `pago_dolares_tarjeta`,
  `moneda: 'USD'`, `resumen_mes`, de la cuenta con dólares a la tarjeta. ⚠️ SIN
  `pago_resumen_tarjeta` (ese es el pago en pesos: sumarlo ahí mezclaría monedas).
- `conversionAPesos(...)` → atados por `conversion_id`: (1) crédito USD (`otro`,
  `interna`, `conversion_dolares_tarjeta`, destino la tarjeta, `resumen_mes`);
  (2) cargo ARS `pago_tarjeta` 1 pago, `interna` (NO es gasto: la compra ya lo
  es), con `moneda_original`/`monto_original`, fechado en el cierre de ese
  resumen (`fechaEnElResumen`) para que caiga ahí; (3) un cargo por impuesto
  (`IMPUESTOS_AL_PAGO`: IVA 21% / percepción 30%, o el importe del resumen),
  categoría impuestos — ESTOS sí son gasto. `impuesto_de_pago_id` = el cargo.
- `cuentasConDolares(cuentas)`: USD principal o `monedasExtra` con USD.

**Pantallas**: `ModalGastoTarjeta` (chips $ / US$; en USD: 1 pago, sin topes en
pesos), `ModalPagarServicio` (crédito + cargo en otra moneda →
`data-tarjeta-en-dolares`, por defecto "En USD"; sin impuestos ahí: llegan con
la conversión), `Analisis/tarjetas/DolaresDeLaTarjeta` debajo de cada tarjeta
en `TarjetasSuite` (`data-dolares-tarjeta`, `data-pagar-dolares`,
`data-vino-en-pesos`).

**Pruebas**: `utils/__tests__/tarjetaDolares.test.js` (el resumen en pesos no
cambia, estados, pago USD no es gasto y baja la cuenta USD, conversión
saldada, en el resumen de pesos entran pesos + impuestos, sin doble gasto) y
`components/__tests__/tarjetaDolares.test.jsx`.

**Límites**: borrar el cargo en pesos de una conversión borra sus impuestos
(como siempre) pero NO el crédito en dólares: se borra aparte (tiene el mismo
`conversion_id`). Las compras en dólares son en 1 pago.


## 🧠 Resumen ejecutivo de una tarjeta (v3.25.0 — prototipo)

La lectura del resumen ejecutivo del hogar, para una tarjeta o todas juntas.
⚠️ **El período es el RESUMEN de cada tarjeta** (de su cierre anterior a su
cierre, con `fechasResumenOverride`): "el resumen de diciembre" = el que vence
en diciembre, como en toda la sección. Con todas, cada una aporta SU resumen.

- Motor: `utils/informes/ejecutivoTarjeta.js` → `lecturaDeTarjetas` (y
  `datosDeLaTarjeta` por tarjeta). Sin cuentas nuevas: `datosDeMes` (total,
  pagado, créditos, próximo, ciclo), `desgloseResumen` (nuevas / arrastradas /
  FLEX / cargos), `historicoMensual` (serie), `deudaPorCuotas`,
  `costoFinancieroDe` + `tipoDeCostoFinanciero` (prorrateado por cuota),
  `calcularCostoDelMinimo` + `tasasDeTarjeta`, `dolaresDeLaTarjeta`,
  `gastoPorCategoria` / `cambiosDelPeriodo` (consumo del ciclo vs el anterior).
- "Cuándo se libera": por plan en cuotas, el mes siguiente a su última cuota.
- 🚦 `REGLAS_TARJETA` (9): 🔴 impago (vencido < mínimo), mora · 🟡 pagado a
  medias, anterior a medias, financiación, límite ≥ 80%, arrastre ≥ 60%,
  próximo resumen ≥ 30% del ingreso de referencia, dólares vencidos. Todas: la
  peor, con el nombre de la tarjeta en cada motivo.
- Verificación: total (misma: datosDeMes), partes − créditos = total y falta =
  total − pagado (identidades), compras del ciclo vs `comprasCicloTotal` y
  próximo resumen vs histórico (independientes), deuda (misma).
- Pantalla: `Analisis/tarjetas/ResumenEjecutivoTarjeta` (modal + 
  `VistaEjecutivaTarjeta`, ‹ › entre resúmenes), piezas compartidas con el del
  hogar en `Informes/piezasEjecutivas.jsx`. Botones en TarjetasSuite:
  `data-abrir-ejecutivo-tarjeta={id}` (cada tarjeta) y
  `data-abrir-ejecutivo-tarjetas` (todas, debajo del total general).
- Pruebas: `utils/__tests__/ejecutivoTarjeta.test.js`,
  `components/__tests__/ejecutivoTarjeta.test.jsx`, escena en `anchos.mjs`.

### v3.26.0 — FLEX, puntualidad, año, fin de deuda
- `datosDeLaTarjeta` suma: `flex` (planes `esRefiPlan` con cuotas desde este
  resumen: restante, termina, interés con `interes_total`/n, `sinDeclarar`,
  `encadenados` = tomado con otro activo), `puntualidad` (6 resúmenes: fecha en
  que los pagos `mesDelPago` cubren el mínimo —o el total— contra el
  vencimiento, `punitoriosDespues` = mora del resumen siguiente), `costoAnual`
  (12 resúmenes × clase, misma `costosDe`), `ultimaCuota` (fin de la deuda),
  `topCompras`. Un FLEX importado ("OPCION ELEGIDA") ya no cuenta como consumo.
- ⚠️ **El límite es un OBJETO** (`limiteDe`): `estadoLimite(t, datosDeMes(hoy),
  deuda)` en el ejecutivo y en `tarjetasDelInforme` (el informe hacía
  `num(t.limite)` = 0 siempre).
- Reglas nuevas: `atraso`, `flexEncadenado`. Recomendaciones ordenadas por
  `PRIORIDAD_REC`. Botón `data-cargar-limite` → `setLimitando` en TarjetasSuite.
