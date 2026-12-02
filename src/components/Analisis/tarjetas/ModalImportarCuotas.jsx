// src/components/Analisis/tarjetas/ModalImportarCuotas.jsx
//
// v2.457.0: importar los consumos de un resumen analizado con IA, conciliando
// contra lo que ya está cargado. Salió de TarjetasSuite.jsx.
import { useMemo, useState, useEffect } from 'react'
import ModalBase from '../../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import { guardarComprobante, actualizarComprobante } from '../../../services/comprobantesService'
import { ticketsComoUnaCompra } from '../../../utils/divisionCategorias' // v2.869.0
import { crearComercio, actualizarComercio } from '../../../services/comerciosService'
import { actualizarCuenta } from '../../../services/cuentasService' // v2.944.0: compras anuladas
import { actualizarContacto } from '../../../services/contactosService'
import { indiceDeIdentidades, resolverIdentidad, esIdentidadSegura, identidadPorId, identidadDelMovimiento, agregarVariante,
         rechazarCoincidencia, asociarIdentidad, MOTIVOS } from '../../../utils/identidad' // v2.808.0
// v2.719.0: el conciliador — niveles, alias, sobrantes y diferencia por plan
import { armarCanon, clasificarRenglones, sobrantesDeLaApp, diferenciaPorGrupo,
         resumenDeConciliacion, lecturaDelImportador, mismoComercio, tipoDeCargo, correccionDeImporte,
         anulacionesDelResumen, marcaDeAnulada, conNombreDelResumen, queSeCompro,
       } from '../../../utils/conciliadorResumen'
import ConciliacionResumen from './ConciliacionResumen'
import AjustesDelRenglon from './AjustesDelRenglon' // v2.942.0
import { arrastreDelResumen, textoArrastre, arrastreDeLoPagado,
         estadoDelImportador, conSigno,
       } from '../../../utils/conciliacionResumen' // v2.503.0 · v2.505.0 · v2.506.0 · v2.514.0
import { formatMonto }   from '../../../utils/dinero'
import {
  resumenCerrado,
  ESTILOS_PLAN,
  colorDePlan,
  nombreEfectivo,
  esCargoFinanciero,
  grupoDeCuotaCrudo,
  colorDeGrupo,
  labelDeGrupo,
  ordenDeGrupo,
  cuotasDelGasto,
  datosDeMes, // v2.505.0
  creditosDelResumen, // v2.508.0
  hoyMes,
  sumarMeses,
  mesLabel,
  isoADDMM,
  fechasResumen, // v2.717.0
  fmtDia,
  } from '../../../utils/tarjetas'

// v2.514.0: de dónde salió el arrastre que se está usando, en criollo. Verlo
// es lo que evita la desconfianza: un número que aparece solo, sin decir de
// dónde viene, se borra y se escribe a mano.
const FUENTE_ARRASTRE = {
  banco:     'lo dice el resumen',
  imputado:  'ya lo imputaste',
  calculado: 'lo calculó la app',
  renglones: 'los renglones ya dan el total',
  manual:    'lo escribiste vos',
  ninguno:   'sin datos',
}

// v2.719.0: el estado de cada renglón, siempre con el mismo nombre y color
const BADGE_ESTADO = {
  conciliado: ['🟢 Conciliado', 'text-emerald-700'],
  revision:   ['🟡 Requiere revisión — no se importa solo', 'text-amber-700'],
  pendiente:  ['🔵 Pendiente de importar', 'text-blue-700'],
  ignorado:   ['⚪ Ignorado', 'text-gray-500'],
  anulado:    ['🚫 Anulada — el banco la devuelve, no se importa', 'text-gray-600'],
  importado:  ['✅ Importado', 'text-emerald-700'],
}
const RELACION = {
  este:       'ya conciliado en este resumen',
  anterior:   'movimiento existente de un resumen anterior',
  futuro:     'existe, pero la app lo tiene en un resumen futuro',
  sinResumen: 'existe, pero no está asociado a ningún resumen',
}

export default function ModalImportarCuotas({ analisis, tarjeta, onClose, ctx }) {
  // v2.44.0: TODOS los ítems se anclan al mes del resumen que elijas.
  // Antes los consumos de 1 pago usaban su fecha real de compra: si la compra
  // era de hace 2+ meses, la cuota caía en un resumen viejo y el total del mes
  // no coincidía con el total del resumen del banco.
  // ⚠️ v2.715.0: EL MES LO DICE EL VENCIMIENTO DEL RESUMEN.
  // El resumen se nombra por el mes en que vence (el que vence el 07/10 es el
  // de octubre). Arrancar siempre en "este mes", y sin poder elegir el que
  // viene, dejaba afuera de la comparación todo lo cargado después del cierre:
  // la app lo tiene en octubre y se buscaba en septiembre, así que nada
  // aparecía como "ya cargado" y se importaba duplicado.
  const mesDelVencimiento = /^\d{4}-\d{2}/.test(String(analisis.vencimiento || ''))
    ? String(analisis.vencimiento).slice(0, 7) : null
  const [mesResumen, setMesResumen] = useState(mesDelVencimiento || hoyMes())
  const opcionesMes = [...new Set([
    ...(mesDelVencimiento ? [mesDelVencimiento] : []),
    ...[1, 0, -1, -2, -3].map(n => sumarMeses(hoyMes(), n)),
  ])].sort().reverse()

  // v2.284.0: EN CUÁNTAS CUOTAS PAGÁS EL PLAN.
  //
  // El resumen trae el plan agrupado (las "Compras en Z" de Naranja) con un
  // total, y vos elegís al pagarlo si lo saldás en 1, 2 o 3. El resumen lo
  // imprime como 1 pago porque es lo que pasa si no hacés nada, pero si lo
  // pagás en 2 solo cae la mitad en este resumen y la otra mitad en el que
  // viene. Acá se guarda esa decisión: clave del plan → cuántas cuotas.
  const [planEnCuotas, setPlanEnCuotas] = useState({})
  const OPCIONES_PLAN_Z = [1, 2, 3]

  // La cuota `cuota_actual` vence en el mes del resumen elegido.
  // Como la cuota k vence en mesCompra + k, la compra fue hace cuota_actual meses.
  // ⚠️ v2.717.0: LA FECHA ES LA DEL CIERRE DE ESE RESUMEN, no un día fijo.
  // Con "el 15 del mes anterior", una tarjeta que cierra el 10 recibía lo
  // importado DESPUÉS del cierre y se iba al resumen siguiente — justo en un
  // resumen ya cerrado, que es cuando más se importa. El día del cierre está
  // adentro de su resumen (es inclusivo) y es cuando el banco cobra los
  // intereses. Sin días de cierre en la tarjeta, queda la regla de antes.
  const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const cierreDe = (mes) => fechasResumen(mes, tarjeta.diaCierre, tarjeta.diaVencimiento,
                                          (tarjeta.fechasResumenOverride || {})[mes])?.cierre || null
  const fechaCompraCuota = (c) => {
    const f = cierreDe(sumarMeses(mesResumen, -(Math.max(Number(c.cuota_actual) || 1, 1) - 1)))
    return f ? isoLocal(f) : `${sumarMeses(mesResumen, -c.cuota_actual)}-01`
  }
  const esISO = (f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f || ''))
  const fechaCompraUnPago = () => {
    const f = cierreDe(mesResumen)
    return f ? isoLocal(f) : `${sumarMeses(mesResumen, -1)}-15`
  }

  // Lista unificada: cuotas vigentes + consumos de 1 pago + cargos (v2.42.0)
  const items = [
    ...(analisis.cuotas_activas || [])
      .filter(c => c.cuotas_totales > 0 && c.cuota_actual > 0 && c.monto_cuota > 0)
      .map(c => ({
        esCargo:  false,
        comercio: c.comercio || 'Consumo',
        monto:    Math.round(c.monto_cuota * c.cuotas_totales * 100) / 100,
        cuotas:   Number(c.cuotas_totales),
        fecha:    fechaCompraCuota(c),
        k:        Number(c.cuota_actual) || 1,   // v2.717.0: la que cae en este resumen
        detalle:  `cuota ${c.cuota_actual}/${c.cuotas_totales} · ${formatMonto(c.monto_cuota, tarjeta.moneda)}/mes`,
        categoria: 'otro',
      })),
    ...(analisis.consumos_un_pago || [])
      .filter(c => Number(c.monto) > 0)
      .map(c => ({
        esCargo:  false,
        comercio: c.comercio || 'Consumo',
        monto:    Number(c.monto),
        cuotas:   1,
        // v2.718.0: cada uno con SU fecha, la del renglón del resumen. Solo si el
        // análisis no la trae se usa la del cierre (ver `anclar` al guardar).
        fechaBanco: esISO(c.fecha) ? c.fecha : null,
        fecha:    esISO(c.fecha) ? c.fecha : fechaCompraUnPago(),
        detalle:  `1 pago${c.fecha ? ` · ${c.fecha}` : ''}`,
        categoria: (c.categoria || 'otro').toLowerCase(),
      })),
    // v2.265.0: planes agrupados (las "Compras en Z" de Naranja). El banco no
    // cobra cada compra: las acumula en un renglón y ese renglón se paga en 1,
    // 2 o 3 cuotas. Así que lo que se importa es el PLAN, no su detalle.
    ...(analisis.planes_agrupados || [])
      .filter(p => Number(p.monto_cuota) > 0 || Number(p.total_plan) > 0)
      .map((p, iPlan) => {
        const nBanco = Math.max(Number(p.cuotas_totales) || 1, 1)
        const cuotaBanco = Number(p.monto_cuota) > 0
          ? Number(p.monto_cuota)
          : Number(p.total_plan) / nBanco
        const totalPlan = Math.round(cuotaBanco * nBanco * 100) / 100
        const kBanco = Math.min(Math.max(Number(p.cuota_actual) || 1, 1), nBanco)
        // v2.284.0: solo se elige cuando el plan ARRANCA. Si el resumen ya lo
        // trae por la cuota 2 de 3, la decisión la tomaste el mes pasado.
        const clave = `plan_${iPlan}`
        const puedeElegirPlan = kBanco === 1
        const n = puedeElegirPlan ? (planEnCuotas[clave] || nBanco) : nBanco
        const k = puedeElegirPlan ? 1 : kBanco
        const cuota = Math.round(totalPlan / n * 100) / 100
        return {
          esCargo:  false,
          comercio: p.nombre || 'Compras en Z',
          monto:    totalPlan,
          cuotas:   n,
          fecha:    fechaCompraCuota({ cuota_actual: k }),
          k,
          detalle:  (n > 1 ? `cuota ${k}/${n} · ${formatMonto(cuota, tarjeta.moneda)}/mes` : `1 pago`)
                    + (p.detalle?.length ? ` · agrupa ${p.detalle.length} compras` : ''),
          categoria: 'otro',
          // v2.284.0: para el selector de "¿en cuántas lo pagás?"
          esPlan: true,
          planClave: clave,
          planTotal: totalPlan,
          cuotasBanco: nBanco,
          puedeElegirPlan,
        }
      }),
    ...(analisis.cargos_financieros || [])
      .filter(c => Number(c.monto) > 0)
      .map(c => ({
        esCargo:  true,
        comercio: c.concepto ? `Cargo: ${c.concepto}` : 'Cargo financiero',
        monto:    Number(c.monto),
        cuotas:   1,
        fechaBanco: esISO(c.fecha) ? c.fecha : null,   // v2.718.0
        fecha:    esISO(c.fecha) ? c.fecha : fechaCompraUnPago(),
        detalle:  `interés / impuesto / comisión${esISO(c.fecha) ? ` · ${c.fecha}` : ''}`,
        categoria: 'otro',
      })),
  ]

  // v2.44.0: comparación contra el total del resumen del banco.
  // Lo que vence en el mes elegido: cuotas → 1 cuota c/u; 1 pago y cargos → completo
  const totalDetectadoDelMes = items.reduce((s2, it) =>
    s2 + (it.cuotas > 1 ? it.monto / it.cuotas : it.monto), 0)
  const totalBanco = Number(analisis.total_resumen) || 0

  // v2.151.0: detectar lo que YA está cargado, para no duplicar.
  // La comparación es "¿en qué resumen cae la cuota?": si en esta tarjeta ya hay
  // un gasto del mismo comercio, con el mismo plan de cuotas y con una cuota que
  // vence en el resumen que estoy importando, es el MISMO consumo. Es el caso
  // típico de las cuotas, que reaparecen en el resumen del banco mes a mes.
  //
  // v2.228.0: había que comparar contra el nombre CRUDO del banco (`receptor`),
  // no contra `nombreEfectivo` (que prioriza `nombre_real`, el apodo que vos le
  // pusiste). El resumen del mes que viene siempre trae el nombre crudo —nunca
  // tu apodo—, así que un gasto renombrado dejaba de reconocerse como el mismo
  // y volvía a aparecer como nuevo mes a mes. Se prueban los dos nombres por si
  // el gasto no tiene `receptor` (cargado a mano solo con `nombre_real`).
  // v2.869.0: 🧾 un ticket dividido en categorías es UNA compra para el banco
  // (`ticketsComoUnaCompra`): se concilia con su total, no parte por parte.
  const yaEnLaTarjeta = useMemo(
    () => ticketsComoUnaCompra((ctx.dir?.comprobantes || []).filter(
      c => c.tipo === 'pago_tarjeta' && c.cuenta_origen_id === tarjeta.id)),
    [ctx.dir?.comprobantes, tarjeta.id])


  // ─── v2.719.0: EL CONCILIADOR ───
  // Cada renglón del resumen se clasifica contra lo que ya hay en la tarjeta
  // (`utils/conciliadorResumen.js`): conciliado, posible coincidencia (requiere
  // revisión), pendiente o ignorado. Las reglas de importe son las de siempre;
  // lo nuevo es que el nombre se compara normalizado y con los alias que se
  // van aprendiendo, que cada gasto de la app concilia UNA vez, y que lo que
  // decide el usuario manda.
  const cuotasDe = (c) => cuotasDelGasto(c, tarjeta)
  const resumenDe = (c) => cuotasDe(c)[0]?.mesVence || null
  const canon = useMemo(() => armarCanon(ctx.dir?.comercios || []), [ctx.dir?.comercios])
  const [decisionesPropias, setDecisiones] = useState({})
  // v2.944.0: 🚫 una cuota con su devolución en "−" (o marcada antes como
  // anulada) entra como 'anulada'; lo que decidas vos en el renglón manda.
  const [anuladasLocales, setAnuladasLocales] = useState(null)
  const anuladasRecordadas = anuladasLocales || tarjeta.comprasAnuladas || []
  const anulaciones = anulacionesDelResumen(items, {
    creditos: analisis.creditos_devoluciones || [], recordadas: anuladasRecordadas, canon })
  const decisiones = { ...Object.fromEntries([...anulaciones.keys()].map(i => [i, 'anulada'])), ...decisionesPropias }
  const clasificados = clasificarRenglones({
    items, existentes: yaEnLaTarjeta, mesResumen, cuotasDe, canon, decisiones,
  })
  // Si el sistema tiene dudas, NO importa: solo arrancan tildados los pendientes
  const [seleccion, setSeleccion] = useState(() => clasificados.map(r => r.estado === 'pendiente'))
  // v2.505.0: EL ARRASTRE VIENE PUESTO, NO SE PIDE.
  //
  // En la v2.503.0 era un campo vacío, y eso estaba mal: le pedía al usuario un
  // número que la app YA TIENE. Sabe cuánto venía el resumen anterior y sabe
  // cuánto se pagó de ese resumen —cada pago queda anclado a su mes—, así que
  // la resta la puede hacer sola.
  //
  // Orden de preferencia: primero lo que dice el banco en el resumen (es su
  // número), y si no está —todos los análisis guardados antes de la v2.503.0—
  // lo que calcula la app. Editable igual: si las dos fuentes se equivocan, el
  // usuario sabe cuánto pagó.
  // v2.508.0: los NÚMEROS del mes anterior, no solo el resultado.
  //
  // El usuario dijo "yo pagué $51.900 de más" y la app calculó $37.964,24. Sin
  // ver las dos puntas de la resta no hay forma de saber cuál de los dos está
  // mal: si lo que la app cree que venía el resumen, o lo que tiene registrado
  // como pagado. Un número calculado que no muestra su cuenta no se puede
  // discutir.
  const anterior = useMemo(() => {
    const mes = sumarMeses(mesResumen, -1)
    const d = datosDeMes(tarjeta, ctx.dir?.comprobantes || [], mes)
    return {
      mes,
      // `saldadoEsteMes` y no `pagadoEsteMes`: un resumen cerrado con un Pago
      // FLEX quedó saldado aunque no haya salido plata, y contarlo como impago
      // inventaría un arrastre que no existe.
      venia: d.totalEsteMes, pagaste: d.saldadoEsteMes,
      soloPlata: d.pagadoEsteMes, refinanciado: d.refinanciadoEsteMes || 0,
      credito: d.creditoEsteMes || 0,
      cuotas: d.cuotasEsteMes?.length || 0,
    }
  }, [tarjeta, ctx.dir?.comprobantes, mesResumen])
  // Analisador: sin pagos registrados, "lo que vino menos lo que pagaste" daba SIEMPRE el resumen
  // anterior entero como impago. Acá cada resumen se da por pagado: la app no deduce arrastre. Si el
  // resumen del banco trae saldo anterior y pagos, ESE arrastre (arrastreBanco) sí se usa.
  const arrastreCalculado = null && arrastreDeLoPagado({
    totalAnterior: anterior.venia, pagadoAnterior: anterior.pagaste,
  })

  // v2.508.0: imputar el saldo a favor. Hasta acá el número servía SOLO para
  // que la conciliación cerrara en pantalla: no dejaba nada registrado, así que
  // la tarjeta, Panorama y los avisos seguían pidiendo la plata completa.
  const [imputando, setImputando] = useState(false)
  const [imputado, setImputado] = useState(false)

  // ¿Ya hay un saldo a favor imputado a ESTE resumen? Se muestra en vez de
  // ofrecer imputarlo otra vez: dos créditos por lo mismo bajarían el resumen
  // el doble, que es peor que no tenerlo.
  const yaImputado = useMemo(
    () => creditosDelResumen(ctx.dir?.comprobantes || [], tarjeta.id, mesResumen)
      .items.filter(c => c.arrastre_resumen)
      .reduce((acc, c) => acc + (Number(c.monto) || 0), 0),
    [ctx.dir?.comprobantes, tarjeta.id, mesResumen, imputado])

  // v2.514.0: el arrastre lo decide `estadoDelImportador` más abajo, con TODO
  // el estado junto. Acá solo queda lo que el usuario escribió a mano —null es
  // "usá el automático"— y si el campo está abierto para corregirlo.
  const [arrastreManual, setArrastreManual] = useState(null)
  const setArrastre = setArrastreManual
  const [editandoArrastre, setEditandoArrastre] = useState(false)
  const [saving,    setSaving   ] = useState(false)
  const [error,     setError    ] = useState(null)

  // Al cambiar de resumen cambia qué cuota cae en ese mes → se recalcula
  useEffect(() => {
    // v2.719.0: con la clasificación nueva, y sin volver a tildar lo ya importado
    setSeleccion(clasificados.map(r => r.estado === 'pendiente' && !importados.has(r.i)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesResumen, yaEnLaTarjeta])

  const toggle = (i) => setSeleccion(s => s.map((v, j) => j === i ? !v : v))
  const cantSel = seleccion.filter(Boolean).length
  const totalSel = items.reduce((s, it, i) => s + (seleccion[i] ? it.monto : 0), 0)

  // v2.229.0: CONCILIACIÓN CONTRA EL RESUMEN DEL BANCO.
  //
  // Hay dos plata distintas y confundirlas hacía ver números absurdos: el
  // TOTAL de una compra en cuotas (lo que sale el electrodoméstico) y la CUOTA
  // que cae en este resumen. El resumen del banco solo tiene cuotas, así que
  // todo lo que se compare contra él tiene que medirse en cuotas.
  const enEsteResumen = (it) => it.cuotas > 1 ? it.monto / it.cuotas : it.monto

  // Lo que YA tenés cargado y vence en el resumen elegido
  const yaEnEsteResumen = useMemo(() => {
    let total = 0, cant = 0
    yaEnLaTarjeta.forEach(c => {
      cuotasDelGasto(c, tarjeta).forEach(q => {
        if (q.mesVence === mesResumen) { total += q.montoCuota; cant += 1 }
      })
    })
    return { total: Math.round(total * 100) / 100, cant }
  }, [yaEnLaTarjeta, tarjeta, mesResumen])
  // v2.945.0: 💚 los CRÉDITOS de este resumen (un reintegro acreditado en la
  // tarjeta, una devolución cargada a mano) ya bajan lo que cobra el banco:
  // el total del banco los trae restados, así que lo registrado también. Sin
  // esto la tarjeta decía "vence $1.726.863" y el importador "sobran $7.499".
  // Quedan afuera el saldo a favor (va por el arrastre, `yaImputado`) y el
  // redondeo de un pago (el banco SÍ cobró ese importe).
  const creditosEnResumen = useMemo(() => {
    const cs = creditosDelResumen(ctx.dir?.comprobantes || [], tarjeta.id, mesResumen)
      .items.filter(c => !c.arrastre_resumen && !c.redondeo_resumen)
    return { total: Math.round(cs.reduce((a, c) => a + (Number(c.monto) || 0), 0) * 100) / 100, items: cs }
  }, [ctx.dir?.comprobantes, tarjeta.id, mesResumen])
  const yaCargadoNeto = Math.round((yaEnEsteResumen.total - creditosEnResumen.total) * 100) / 100

  // Lo tildado, medido en este resumen (la cuota, no el total de la compra)
  const selEnEsteResumen = items.reduce(
    (s, it, i) => s + (seleccion[i] ? enEsteResumen(it) : 0), 0)
  // v2.503.0: SE COMPARA CONTRA LOS CONSUMOS DEL PERÍODO, NO CONTRA EL TOTAL A
  // PAGAR. El total a pagar del banco arrastra lo del resumen anterior —un
  // saldo a favor si pagaste de más, deuda si pagaste el mínimo— y la app no
  // carga ese arrastre, carga consumos. Comparar los dos hacía saltar una
  // alarma falsa: pagar $51.900 de más un mes y que al siguiente el importador
  // dijera "te estarías pasando $51.900" y te mandara a destildar renglones
  // correctos. Ver `utils/conciliacionResumen.js`.
  //
  // v2.514.0: y todo el estado sale de UNA función pura. El arrastre que se
  // usa, de dónde salió, cuánto falta imputar y el veredicto se deciden juntos
  // y probados: acá no se elige nada. Ver `utils/conciliacionResumen.js`.
  // Analisador: las DEVOLUCIONES del resumen que se van a cargar al importar (como crédito del
  // resumen): menos las que anulan una cuota y las ya cargadas. La usan la cuenta de abajo (así
  // "quedaría una diferencia" ya las descuenta) y `importar()`, que las guarda.
  const devolucionesACargar = (() => {
    const montoCuota = (it) => Math.round((Number(it.monto) || 0) / Math.max(Number(it.cuotas) || 1, 1) * 100) / 100
    const anuladas = [...anulaciones].map(j => montoCuota(items[j]))
    const yaCargados = (ctx.dir?.comprobantes || []).filter(c => c?.credito_resumen && c.cuenta_destino_id === tarjeta.id
      && c.resumen_mes === mesResumen && !c.arrastre_resumen)
    const out = []
    for (const cr of (analisis.creditos_devoluciones || [])) {
      const monto = Math.round((Number(cr.monto) || 0) * 100) / 100
      if (!(monto > 0)) continue
      const ia = anuladas.findIndex(m => Math.abs(m - monto) < 1)
      if (ia >= 0) { anuladas.splice(ia, 1); continue }
      const nombre = String(cr.comercio || 'Devolución').trim()
      const rep = yaCargados.findIndex(c => Math.abs((Number(c.monto) || 0) - monto) < 0.01 && String(c.concepto || '').includes(nombre))
      if (rep >= 0) { yaCargados.splice(rep, 1); continue }
      out.push({ ...cr, monto, nombre })
    }
    return out
  })()
  const totalDevoluciones = Math.round(devolucionesACargar.reduce((s2, d) => s2 + d.monto, 0) * 100) / 100

  const conc = estadoDelImportador({
    arrastreBanco:     arrastreDelResumen(analisis),
    arrastreCalculado,
    yaImputado,
    arrastreManual,
    totalBanco,
    yaCargado:   yaCargadoNeto,
    // Analisador: lo tildado MENOS las devoluciones que se cargan con la importación
    porImportar: cantSel > 0 ? Math.round((selEnEsteResumen - totalDevoluciones) * 100) / 100 : selEnEsteResumen,
    // v2.946.0: si los renglones ya suman el total, el saldo anterior − pagos
    // leído no se usa (ver `arrastreQueNoCierra`)
    consumosLeidos: Math.round((totalDetectadoDelMes - (analisis.creditos_devoluciones || [])
      .reduce((a, c) => a + (Number(c.monto) || 0), 0)) * 100) / 100,
  })
  const { base: baseComparable, quedaria, faltaria, cierra,
          arrastre, aFavor, origen: origenArrastre,
          faltaImputar, hayQueImputar, arrastreDescartado } = conc

  // ─── v2.719.0: LOS NÚMEROS DE LA CONCILIACIÓN ───
  const esCargoDelItem = (it) => esCargoFinanciero({ receptor: it.comercio, cuotas: it.cuotas })
  const resumenC = resumenDeConciliacion({ clasificados, items, seleccion })
  // app − banco SIN lo tildado: la diferencia que hay HOY (+ = la app de más)
  const difAhora = totalBanco > 0 ? Math.round((yaCargadoNeto - baseComparable) * 100) / 100 : 0
  // v2.945.0: una cuota anulada no la cobra el banco (viene con su devolución)
  const anuladosIdx = new Set(clasificados.filter(r => r.estado === 'anulado').map(r => r.i))
  const difGrupos = diferenciaPorGrupo({ items, seleccion: [], existentes: yaEnLaTarjeta,
                                         mesResumen, cuotasDe, esCargo: esCargoDelItem, excluir: anuladosIdx })
  const principal = difGrupos.find(g => Math.abs(g.dif) >= 1) || null
  const sobrantes = sobrantesDeLaApp({ existentes: yaEnLaTarjeta, clasificados, mesResumen, cuotasDe })
  const estadoConc = totalBanco <= 0 ? null
    : !cierra ? 'diferencia'
    : (cantSel === 0 && resumenC.revision.cant === 0) ? 'ok'
    : 'pendientes'
  const lecturaImp = lecturaDelImportador({ resumen: resumenC, diferencia: difAhora, principal,
                                            fmt: (n) => formatMonto(n, tarjeta.moneda) })

  // Filtros de la lista: el del tile de plan y el de estado se suman
  const [filtroGrupo, setFiltroGrupo] = useState(null)
  const [filtroLista, setFiltroLista] = useState('todos')
  // v2.721.0: los planes completos arrancan compactos — los que tienen diferencia primero
  const [verTodosPlanes, setVerTodosPlanes] = useState(false)
  // v2.721.0: el pie arranca compacto; el impacto se abre a pedido
  const [verImpacto, setVerImpacto] = useState(false)
  const aplicarFiltro = (clave, grupo = null) => {
    setFiltroLista(clave)
    if (clave === 'diferencia') setFiltroGrupo(grupo)
    else if (clave === 'todos') setFiltroGrupo(null)
  }
  const [importados, setImportados] = useState(() => new Set())
  const [resultado, setResultado] = useState(null)   // { cant, monto } al terminar
  const pasaFiltro = (it, i) => {
    const r = clasificados[i]
    switch (filtroLista) {
      case 'pendientes': return r.estado === 'pendiente' && !importados.has(i)
      case 'conciliados': return r.estado === 'conciliado' || importados.has(i)
      case 'posibles':   return r.estado === 'revision' || r.nivel === 'debil'
      case 'unpago':     return !it.esCargo && !esCargoDelItem(it) && it.cuotas === 1
      case 'cuotas':     return it.cuotas > 1
      case 'cargos':     return it.esCargo || esCargoDelItem(it)
      case 'ultima':     return it.cuotas > 1 && it.k === it.cuotas
      case 'diferencia': return r.estado !== 'conciliado' && r.estado !== 'ignorado' && r.estado !== 'anulado'
      default: return true
    }
  }

  // ─── v2.719.0: LAS DECISIONES DEL USUARIO ───
  // "Es el mismo" concilia el renglón con ESE gasto, lo marca controlado y
  // aprende el nombre del banco como variante del comercio, para que la próxima
  // vez se reconozca solo. El nombre original del resumen no se toca.
  const [decidiendo, setDecidiendo] = useState(null)
  // v2.808.0: con el maestro de identidades — el nombre del banco pasa a ser
  // una variante de la identidad del gasto (comercio O contacto).
  const indiceArmado = useMemo(() => ctx.dir?.indice
    || indiceDeIdentidades({ contactos: ctx.dir?.contactos || [], comercios: ctx.dir?.comercios || [] }),
  [ctx.dir?.indice, ctx.dir?.contactos, ctx.dir?.comercios])
  const indice = indiceArmado
  const editarIdentidad = (ent, cambio) =>
    (ent.tipo === 'contacto' ? actualizarContacto : actualizarComercio)(ent.id, cambio)
  const aprenderAlias = async (nombreBanco, comp) => {
    const banco = String(nombreBanco || '').trim()
    if (!banco || mismoComercio(banco, comp.receptor) || mismoComercio(banco, comp.nombre_real)) return
    const ent = identidadDelMovimiento(comp, indice)
      || (comp.nombre_real && identidadDelMovimiento({ ...comp, receptor: comp.nombre_real }, indice))
    if (ent) {
      const cambio = agregarVariante(ent.item, banco)
      if (cambio) await editarIdentidad(ent, cambio)
    } else {
      await crearComercio({ nombre: nombreEfectivo(comp), variantes: [banco], categoria: comp.categoria || 'otro' },
                          ctx.hogar.id, ctx.user)
    }
  }

  // ─── v2.808.0: ¿QUIÉN ES cada renglón? ───
  // Lo seguro (nombre, alias, variante aprendida) se asocia al importar; lo
  // parecido ("CARREFOUR ARG" ↔️ Carrefour) se pregunta en el renglón y, con un
  // SÍ, queda aprendido para todos los resúmenes que vengan.
  const identidades = useMemo(() => items.map(it =>
    indice ? resolverIdentidad(it.comercio, { indice, tipoPreferido: 'comercio' }) : null),
  [items, indice])
  const [respondiendo, setRespondiendo] = useState(null)
  const responderIdentidad = async (i, ent, esEsta) => {
    setError(null); setRespondiendo(i)
    try {
      const cambio = esEsta ? agregarVariante(ent.item, items[i].comercio) : rechazarCoincidencia(ent.item, items[i].comercio)
      if (cambio) await editarIdentidad(ent, cambio)
    } catch (e) {
      console.error(e)
      setError('No pude guardar la respuesta. Probá de nuevo.')
    } finally { setRespondiendo(null) }
  }

  // v2.944.0: la compra anulada se recuerda EN LA TARJETA, así el resumen del
  // mes que viene ya la trae marcada (la devolución se repite cada mes).
  const guardarAnuladas = async (lista) => {
    try { await actualizarCuenta(tarjeta.id, { comprasAnuladas: lista }); setAnuladasLocales(lista) }
    catch (e) { console.error(e); setError('Quedó marcada acá, pero no pude recordarla para los próximos resúmenes.') }
  }
  const recordarAnulada = async (i) => {
    const m = marcaDeAnulada(items[i])
    if (anulacionesDelResumen([items[i]], { recordadas: anuladasRecordadas, canon }).size) return
    await guardarAnuladas([...anuladasRecordadas, m])
  }
  const olvidarAnulada = async (i) => {
    const queda = anuladasRecordadas.filter(a => !anulacionesDelResumen([items[i]], { recordadas: [a], canon }).size)
    if (queda.length !== anuladasRecordadas.length) await guardarAnuladas(queda)
  }

  const decidir = async (i, decision, comp = null) => {
    setError(null)
    if (decision === null) {
      setDecisiones(d => { const n = { ...d }; delete n[i]; delete n[`${i}_comp`]; return n })
      return
    }
    setDecisiones(d => ({ ...d, [i]: decision, ...(comp ? { [`${i}_comp`]: comp.id } : {}) }))
    setSeleccion(sel => sel.map((v, j) => j === i ? decision === 'distinto' : v))
    if (decision === 'anulada') { await recordarAnulada(i); return }
    if (decision === 'distinto' && anulaciones.get(i)?.motivo === 'recordada') { await olvidarAnulada(i); return }
    if (decision !== 'mismo' || !comp) return
    setDecidiendo(i)
    try {
      // v2.947.0: la decisión queda EN EL GASTO (`nombres_resumen`): así se
      // reconoce sola al volver a abrir y en los resúmenes que vienen.
      // Un ticket se marca en todas sus partes.
      const nombres = conNombreDelResumen(comp, items[i].comercio)
      const cambio = { ...(comp.controlado ? {} : { controlado: true }), ...(nombres ? { nombres_resumen: nombres } : {}) }
      if (Object.keys(cambio).length) for (const id of comp._partesIds || [comp.id]) await actualizarComprobante(id, cambio, { soloEste: true })
      await aprenderAlias(items[i].comercio, comp)
    } catch (e) {
      console.error(e)
      setError('Quedó conciliado acá, pero no pude guardar el aprendizaje. Probá de nuevo más tarde.')
    } finally { setDecidiendo(null) }
  }

  // v2.942.0: ✏️ corregir el importe de TU gasto al del banco y 🔗 asociar el
  // nombre, sin tener que decidir todavía si es el mismo (el renglón se vuelve
  // a conciliar solo con lo nuevo).
  const [ajustesHechos, setAjustesHechos] = useState({})
  const anotarAjuste = (i, cambio) => setAjustesHechos(a => ({ ...a, [i]: { ...(a[i] || {}), ...cambio } }))
  const corregirImporte = async (i, comp, monto) => {
    const antes = Number(comp.monto) || 0
    await actualizarComprobante(comp.id, { monto })
    anotarAjuste(i, { importe: { antes, despues: monto } })
  }
  const asociarNombre = async (i, comp) => {
    await aprenderAlias(items[i].comercio, comp)
    anotarAjuste(i, { nombre: true })
  }
  const nombreDistintoDe = (it, comp) => !!comp && !mismoComercio(it.comercio, comp.receptor, canon)
    && !mismoComercio(it.comercio, comp.nombre_real, canon)

  // v2.232.0: EL DESGLOSE POR PLAN, que es como uno lee un resumen.
  //
  // El total global dice CUÁNTO falta pero no DÓNDE. Partido por plan salta a
  // la vista: "las 6 cuotas ya están completas, lo que falta es todo de 1
  // pago". Cada tile compara, para ese plan, lo que ya tenés cargado contra lo
  // que el resumen dice que hay.
  const grupoDeItem = (it) =>
    (it.esCargo || esCargoFinanciero({ receptor: it.comercio, cuotas: it.cuotas }))
      ? 'cargo' : it.cuotas

  const grupos = useMemo(() => {
    const map = {}
    const tocar = (g) => map[g] || (map[g] = {
      g, yaTotal: 0, yaCant: 0, resTotal: 0, resCant: 0, selTotal: 0, selCant: 0,
    })
    // Lo que ya está cargado y vence en este resumen
    yaEnLaTarjeta.forEach(c => {
      cuotasDelGasto(c, tarjeta).forEach(q => {
        if (q.mesVence !== mesResumen) return
        const acc = tocar(grupoDeCuotaCrudo(c, q.n)) // v2.305.0: el resumen trae el FLEX como cuota
        acc.yaTotal += q.montoCuota
        acc.yaCant += 1
      })
    })
    // Lo que trae el resumen analizado
    items.forEach((it, i) => {
      if (anuladosIdx.has(i)) return   // v2.945.0: el banco la cobra y la devuelve
      const acc = tocar(grupoDeItem(it))
      acc.resTotal += enEsteResumen(it)
      acc.resCant += 1
      if (seleccion[i]) { acc.selTotal += enEsteResumen(it); acc.selCant += 1 }
    })
    return Object.values(map)
      .map(a => ({ ...a, falta: a.resTotal - (a.yaTotal + a.selTotal) }))
      .sort((a, b) => ordenDeGrupo(a.g, b.g))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yaEnLaTarjeta, tarjeta, mesResumen, items, seleccion, [...anuladosIdx].join(',')])


  // v2.46.0: el concepto viene del diccionario aprendido en comercios
  // (concepto_tarjeta); si no hay, queda vacío para completar después.
  // v2.808.0: de la identidad del renglón (así también vale por variante).
  const identidadSegura = (i) => esIdentidadSegura(identidades[i])
    ? identidadPorId(indice, identidades[i].entityId, identidades[i].entityType) : null
  const conceptoAprendido = (i) => identidadSegura(i)?.item?.concepto_tarjeta || ''
  // v2.865.0: el nombre con que se guarda, si la ficha lo pide y es otro que el del banco
  const nombreDeFicha = (i) => {
    const f = identidadSegura(i)
    const n = f?.item?.usarNombre === true ? String(f.item.nombre || '').trim() : ''
    return n && n.toUpperCase() !== String(items[i]?.comercio || '').trim().toUpperCase() ? n : ''
  }

  /**
   * Deja registrado el saldo a favor CONTRA ESTE RESUMEN.
   *
   * Se guarda como `credito_resumen`, el mismo mecanismo que usan los
   * reintegros acreditados en el resumen (v2.268.0). Elegirlo así no es un
   * atajo: `datosDeMes` ya le resta los créditos al total del mes, así que con
   * UNA escritura se actualizan la tarjeta, 📊 Estado, los avisos de "A
   * pagar" y la deuda — sin que ninguna pantalla tenga que enterarse de nada.
   *
   * `interna: true` porque no es plata que entró al hogar: es plata que ya
   * pusiste el mes pasado. Contarla como ingreso sería cobrarla dos veces.
   */
  const imputarAFavor = async () => {
    setError(null); setImputando(true)
    try {
      await guardarComprobante({
        tipo:              'transferencia_recibida',
        clase_ingreso:     'reintegro',
        monto:             faltaImputar,   // v2.514.0: lo que FALTA, no el arrastre entero
        moneda:            tarjeta.moneda || 'ARS',
        fecha:             `${mesResumen}-01`,
        hora:              new Date().toTimeString().slice(0, 5),
        emisor:            `Saldo a favor ${tarjeta.nombre}`,
        receptor:          tarjeta.nombre,
        categoria:         'reintegros',
        cuenta_destino_id: tarjeta.id,
        credito_resumen:   true,
        resumen_mes:       mesResumen,
        arrastre_resumen:  true,   // vino de un pago de más, no de un reintegro
        interna:           true,
        reintegro_tarjeta: true,
        concepto:          `Saldo a favor del resumen de ${mesLabel(sumarMeses(mesResumen, -1))}`
          + ` — pagaste de más y el banco lo descuenta de ${mesLabel(mesResumen)}`,
      }, ctx.hogar.id, ctx.user)
      if (ctx.dir?.recargar) await ctx.dir.recargar()
      await ctx.aplicarComprobante(); await ctx.recargar()
      setImputado(true)
    } catch (e) { setError(e?.message || 'No pude imputar el saldo a favor') }
    finally { setImputando(false) }
  }

  const importar = async () => {
    setError(null)
    if (cantSel === 0) { setError('Elegí al menos un movimiento para importar'); return }
    setSaving(true)
    const hechos = []
    try {
      for (let i = 0; i < items.length; i++) {
        if (!seleccion[i] || importados.has(i)) continue
        const it = items[i]
        // ⚠️ v2.717.0: VERIFICAR que caiga donde elegiste, y si no, corregirlo con
        // las marcas de siempre (⏮️/⏭️) en vez de dejarlo en otro resumen.
        // v2.718.0: con la fecha del banco puede caer un resumen corrido (el
        // día del cierre, un cargo posterior): se corrige con la marca y la
        // fecha queda la del papel. Si cayera más lejos, la fecha no sirve y
        // se ancla al cierre del resumen elegido.
        const correccion = (() => {
          const qs = cuotasDelGasto({ fecha: it.fecha, monto: it.monto, cuotas: it.cuotas, cuenta_origen_id: tarjeta.id }, tarjeta)
          const q = qs.find(x => x.k === (it.k || 1)) || qs[0]
          if (!q || q.mesVence === mesResumen) return {}
          if (sumarMeses(q.mesVence, -1) === mesResumen) return { vuelve_al_anterior: true }
          if (sumarMeses(q.mesVence, 1) === mesResumen) return { pasa_al_siguiente: true }
          return it.cuotas === 1 ? { fecha: fechaCompraUnPago() } : {}
        })()
        await guardarComprobante({

          tipo:             'pago_tarjeta',
          monto:            it.monto,
          moneda:           tarjeta.moneda || 'ARS',
          fecha:            it.fecha,
          hora:             '00:00',
          emisor:           tarjeta.nombre,
          receptor:         it.comercio,
          categoria:        it.categoria,
          cuotas:           it.cuotas,
          cuenta_origen_id: tarjeta.id,
          banco_origen:     tarjeta.banco || '',
          concepto:         conceptoAprendido(i),
          // v2.808.0: la relación con la identidad (el nombre del banco queda en `receptor`)
          ...(identidadSegura(i) ? asociarIdentidad({ receptor: it.comercio, tipo: 'pago_tarjeta' }, identidadSegura(i)) : {}),
          // v2.865.0: si la ficha pide "usar este nombre", se VE con el de la ficha
          // (`nombre_real`); `receptor` sigue con el del banco, que es con lo que se concilia
          ...(nombreDeFicha(i) ? { nombre_real: nombreDeFicha(i) } : {}),
          // v2.232.0: se guarda la marca, así el grupo "Intereses y cargos" no
          // depende de adivinar por el nombre cuando se relee el gasto
          es_cargo_financiero: grupoDeItem(it) === 'cargo',
          // v2.859.0: 🍊 las "Compras en Z" en 1 pago quedan en Z: al pagar el
          // resumen todavía se pueden pasar a 3 cuotas (utils/planZ.js)
          ...(it.esPlan && it.puedeElegirPlan && it.cuotas === 1 ? { plan_z: true } : {}),
          importado_resumen: true,
          resumen_origen:   analisis.periodo || '',
          ...correccion,   // v2.718.0: después de la fecha, para poder pisarla
        }, ctx.hogar.id, ctx.user)
        hechos.push(i)
      }
      // Analisador: las DEVOLUCIONES del resumen también se cargan, como crédito del resumen
      // (`credito_resumen`, lo mismo que el saldo a favor de arriba): así el total de la app es el
      // del banco. Quedan afuera las que anulan una cuota (el importador ya las trata como anuladas)
      // y las que ya estaban cargadas (importar dos veces no las duplica).
      if (hechos.length) {
        for (const cr of devolucionesACargar) {
          await guardarComprobante({
            tipo:              'transferencia_recibida',
            clase_ingreso:     'reintegro',
            monto:             cr.monto,
            moneda:            tarjeta.moneda || 'ARS',
            fecha:             /^\d{4}-\d{2}-\d{2}$/.test(cr.fecha || '') ? cr.fecha : `${mesResumen}-01`,
            hora:              '00:00',
            emisor:            cr.nombre,
            receptor:          tarjeta.nombre,
            categoria:         'reintegros',
            cuenta_destino_id: tarjeta.id,
            credito_resumen:   true,
            resumen_mes:       mesResumen,
            interna:           true,
            reintegro_tarjeta: true,
            importado_resumen: true,
            resumen_origen:    analisis.periodo || '',
            concepto:          `Devolución en el resumen: ${cr.nombre}`,
          }, ctx.hogar.id, ctx.user)
        }
        // Analisador: el pago mínimo (y las tasas, si el resumen las trae) quedan en la tarjeta,
        // como si se hubieran cargado en "Pago mínimo y tasas"
        // Analisador: si a la tarjeta le falta el día de cierre o de vencimiento, sale del resumen
        const diaDe = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) ? Number(String(iso).slice(8, 10)) : null)
        const faltan = {}
        if (!(Number(tarjeta.diaCierre) >= 1) && diaDe(analisis.cierre)) faltan.diaCierre = diaDe(analisis.cierre)
        if (!(Number(tarjeta.diaVencimiento) >= 1) && diaDe(analisis.vencimiento)) faltan.diaVencimiento = diaDe(analisis.vencimiento)
        if (Object.keys(faltan).length && ctx.editarCuenta) await ctx.editarCuenta(tarjeta.id, faltan)
        if (Number(analisis.pago_minimo) > 0 && ctx.editarCuenta) {
          const fin = analisis.financiacion || {}
          await ctx.editarCuenta(tarjeta.id, {
            pagoMinimoPorMes: { ...(tarjeta.pagoMinimoPorMes || {}), [mesResumen]: Number(analisis.pago_minimo) },
            financiacionPorMes: { ...(tarjeta.financiacionPorMes || {}), [mesResumen]: {
              ...((tarjeta.financiacionPorMes || {})[mesResumen] || {}),
              minimo: Number(analisis.pago_minimo),
              ...(Number(fin.tna_compensatoria) > 0 ? { tna: Number(fin.tna_compensatoria) } : {}),
              ...(Number(fin.cft_tea) > 0 ? { cft: Number(fin.cft_tea) } : {}),
            } },
          })
        }
      }
      try {
        if (ctx.dir?.recargar) await ctx.dir.recargar()
        await ctx.aplicarComprobante?.(); await ctx.recargar?.()
      } catch (e) { console.warn(e) }
    } catch (e) { console.error(e); setError('Error al importar. Algunos movimientos sí se guardaron (quedan marcados ✅): revisá antes de reintentar.') }
    finally {
      // ⚠️ v2.719.0: NO se cierra. La conciliación se vuelve a calcular con lo
      // importado y se ve cómo quedó el resumen. Lo importado se destilda y se
      // marca, para que un segundo toque no lo duplique.
      if (hechos.length) {
        setImportados(prev => new Set([...prev, ...hechos]))
        setSeleccion(sel => sel.map((v, j) => hechos.includes(j) ? false : v))
        setResultado({ cant: hechos.length,
                       monto: Math.round(hechos.reduce((a, j) => a + enEsteResumen(items[j]), 0) * 100) / 100 })
      }
      setSaving(false)
    }
  }

  const seccionItems = (titulo, filtro, color = 'slate', grupo = null) => {
    if (filtroGrupo !== null && grupo !== null && grupo !== filtroGrupo) return null
    const idxs = items.map((it, i) => filtro(it) && pasaFiltro(it, i) ? i : -1).filter(i => i >= 0)
    if (idxs.length === 0) return null
    const est = ESTILOS_PLAN[color] || ESTILOS_PLAN.slate
    // v2.229.0: en cuotas de este resumen, para que sume contra el total de arriba
    const totalSeccion = idxs.reduce((s, i) => s + enEsteResumen(items[i]), 0)
    return (
      <div key={titulo}>
        <div className="flex items-center justify-between mb-1.5">
          <span className={`text-aux font-semibold px-2 py-0.5 rounded-full ${est.chip}`}>
            {titulo} · {idxs.length}
          </span>
          <span className="text-aux text-gray-500">{formatMonto(totalSeccion, tarjeta.moneda)}</span>
        </div>
        <div className="space-y-1.5">
          {idxs.map(i => {
            const it = items[i]
            const r = clasificados[i]
            const comp = r.comp
            const imp = importados.has(i)
            const estadoVis = imp ? 'importado' : r.estado
            const [badge, colorBadge] = BADGE_ESTADO[estadoVis]
            const cuotaIt = enEsteResumen(it)
            const esCargoIt = it.esCargo || esCargoDelItem(it)
            return (
              <div key={i}>
              <label className={`flex items-start gap-2.5 p-2.5 rounded-lg cursor-pointer transition-colors border ${
                imp ? 'bg-emerald-50/60 border-emerald-200'
                  : seleccion[i] ? (r.estado === 'revision' ? 'bg-amber-50 border-amber-300' : est.sel)
                  : r.estado === 'conciliado' ? 'bg-emerald-50/50 border-emerald-100'
                  : r.estado === 'revision' ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-gray-50 border-transparent'
              }`}>
                <input type="checkbox" checked={!!seleccion[i]} disabled={imp} onChange={() => toggle(i)}
                       aria-label={`Importar ${it.comercio}`}
                       className={`w-4 h-4 mt-0.5 flex-shrink-0 ${est.check}`} />
                {/* v2.720.0: en pantalla ancha, comercio + estado a la izquierda y
                    plan/cuota a la derecha; en el teléfono se apilan en ese orden */}
                <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-4">
                <div className="min-w-0 md:order-1">
                  {/* v2.721.0: primero QUÉ es y CUÁNTO; lo técnico, en gris y chico */}
                  <p className="text-cuerpo font-semibold text-gray-900 truncate">
                    {it.comercio}
                    {esCargoIt && (
                      <span className="ml-1.5 text-nota font-semibold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800">
                        {tipoDeCargo(it.comercio)}
                      </span>
                    )}
                  </p>
                  <p className={`text-nota font-semibold mt-0.5 ${colorBadge}`} data-estado={estadoVis}>
                    {badge}
                    {estadoVis === 'conciliado' && comp && r.relacion && ` · ${RELACION[r.relacion]}`}
                  </p>
                  {comp && queSeCompro(comp) && (estadoVis === 'conciliado' || estadoVis === 'anulado') && (
                    <p className="text-aux font-semibold text-brand-800 break-words" data-que-se-compro>
                      🧾 {queSeCompro(comp)}
                    </p>
                  )}
                  {estadoVis === 'conciliado' && comp && (
                    <p className="text-nota text-gray-500 truncate">
                      ↔️ {nombreEfectivo(comp)} · {isoADDMM(comp.fecha)} · {comp.importado_resumen ? 'importado' : 'cargado a mano'}
                    </p>
                  )}
                  {estadoVis === 'conciliado' && comp && r.porNombre && !r.confirmado
                   && nombreEfectivo(comp).trim().toUpperCase() !== it.comercio.trim().toUpperCase() && (
                    <p className="text-nota text-emerald-800">
                      Coincide con <strong>{nombreEfectivo(comp)}</strong> aunque el resumen lo informa como {it.comercio}
                      {r.porNombre === 'alias' && ' (alias aprendido)'}
                    </p>
                  )}
                </div>
                <div className="min-w-0 md:order-2 mt-0.5 md:mt-0">
                  {/* v2.719.0: una cuota dice cuál es, cuánto cobra este mes, cuánto la compra y si termina */}
                  {it.cuotas > 1 && it.k ? (
                    <p className="text-nota text-gray-600 leading-snug">
                      Cuota <strong>{it.k}/{it.cuotas}</strong> · esta cuota {formatMonto(cuotaIt, tarjeta.moneda)}
                      {' · '}total {formatMonto(it.monto, tarjeta.moneda)}
                      {' · '}compra {sumarMeses(mesResumen, -it.k).split('-').reverse().join('/')}
                      {' · '}{it.k === it.cuotas ? '🟢 Última cuota' : '🟡 En curso'}
                    </p>
                  ) : (
                    <p className="text-nota text-gray-500">{it.detalle}</p>
                  )}
                </div>
                </div>
                {/* v2.229.0: manda la cuota que cae en ESTE resumen */}
                <div className="flex-shrink-0 text-right">
                  <p className="text-cuerpo font-bold text-gray-900 tabular-nums">{formatMonto(cuotaIt, tarjeta.moneda)}</p>
                  {it.cuotas > 1 && (
                    <p className="text-nota text-gray-500">total {formatMonto(it.monto, tarjeta.moneda)}</p>
                  )}
                </div>
              </label>

              {/* ─── v2.808.0: 🟡 ¿quién es? — lo parecido se pregunta, no se asocia ─── */}
              {!imp && identidades[i]?.needsConfirmation && identidades[i].candidatos.length > 0 && (
                <div className="ml-7 mt-1 mb-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5" data-identidad-renglon>
                  <p className="text-nota font-semibold text-amber-900">🟡 POSIBLE COINCIDENCIA</p>
                  {identidades[i].candidatos.slice(0, 2).map(c => (
                    <div key={`${c.ent.tipo}:${c.ent.id}`} className="flex items-center justify-between gap-2">
                      <span className="min-w-0 text-nota text-amber-900">
                        ¿«{it.comercio}» es <strong>{c.ent.nombre}</strong>?
                        <span className="block text-amber-800">{MOTIVOS[c.motivo] || ''}</span>
                      </span>
                      <span className="shrink-0 flex gap-1.5">
                        <button type="button" disabled={respondiendo === i} onClick={() => responderIdentidad(i, c.ent, true)}
                                className="px-2.5 py-2 rounded-lg bg-emerald-600 text-white text-nota font-semibold disabled:opacity-60">
                          SÍ, ES ESTA
                        </button>
                        <button type="button" disabled={respondiendo === i} onClick={() => responderIdentidad(i, c.ent, false)}
                                className="px-2.5 py-2 rounded-lg bg-white border border-amber-300 text-amber-900 text-nota font-semibold disabled:opacity-60">
                          NO
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {!imp && esIdentidadSegura(identidades[i]) && identidades[i].entityName
               && identidades[i].entityName.trim().toUpperCase() !== it.comercio.trim().toUpperCase() && (
                <p className="ml-7 mt-0.5 text-nota text-emerald-800" data-identidad-reconocida>
                  🔗 Es <strong>{identidades[i].entityName}</strong>{nombreDeFicha(i) ? ` · se guarda como «${nombreDeFicha(i)}»` : ''}
                </p>
              )}

              {/* ─── v2.719.0: 🟡 REQUIERE REVISIÓN — lado a lado, y decidís vos ───
                  Fuera del <label>: un botón adentro tildaría el checkbox. */}
              {!imp && r.estado === 'revision' && comp && (
                <div className="ml-7 mt-1 mb-1.5 p-2 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5" data-revision>
                  <div className="grid grid-cols-2 gap-2 text-nota">
                    <div className="min-w-0">
                      <p className="uppercase tracking-wide text-gray-500 font-semibold">Del resumen</p>
                      <p className="text-gray-800 font-medium truncate">{it.comercio}</p>
                      <p className="text-gray-700">{formatMonto(cuotaIt, tarjeta.moneda)} · {it.cuotas > 1 ? `${it.cuotas} cuotas` : '1 pago'}</p>
                      {it.k && it.cuotas > 1 && <p className="text-gray-600">cuota {it.k}/{it.cuotas}</p>}
                      {it.fechaBanco && <p className="text-gray-600">{isoADDMM(it.fechaBanco)}</p>}
                    </div>
                    <div className="min-w-0">
                      <p className="uppercase tracking-wide text-gray-500 font-semibold">Ya registrado</p>
                      <p className="text-gray-800 font-medium truncate">{nombreEfectivo(comp)}</p>
                      {queSeCompro(comp) && (
                        <p className="text-aux font-semibold text-brand-800 break-words" data-que-se-compro-registrado>🧾 {queSeCompro(comp)}</p>
                      )}
                      <p className="text-gray-700">
                        {formatMonto((Number(comp.monto) || 0) / Math.max(Number(comp.cuotas) || 1, 1), tarjeta.moneda)}
                        {' · '}{(Number(comp.cuotas) || 1) > 1 ? `${comp.cuotas} cuotas` : '1 pago'}
                      </p>
                      <p className="text-gray-600">{isoADDMM(comp.fecha)} · {comp.importado_resumen ? 'importado' : 'a mano'}</p>
                      {r.relacion && r.relacion !== 'este' && (
                        <p className="text-amber-800 font-semibold">
                          {RELACION[r.relacion]}{resumenDe(comp) ? ` (${mesLabel(resumenDe(comp)).toLowerCase()})` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  {/* ─── v2.721.0: LA PREGUNTA, Y TRES RESPUESTAS QUE NO SE CONFUNDEN ─── */}
                  <p className="text-aux font-bold text-gray-900 uppercase tracking-wide pt-1">¿Qué es este movimiento?</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    <button type="button" disabled={decidiendo === i} onClick={() => decidir(i, 'mismo', comp)}
                            className="text-left px-3 py-2 rounded-lg border-2 border-emerald-500 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 transition-colors">
                      <span className="block text-aux font-bold text-emerald-800">
                        {decidiendo === i ? 'Guardando…' : '🟢 Es el mismo gasto'}
                      </span>
                      <span className="block text-nota text-emerald-700">No importar · queda conciliado</span>
                    </button>
                    <button type="button" onClick={() => decidir(i, 'distinto')}
                            className="text-left px-3 py-2 rounded-lg border-2 border-blue-500 bg-blue-50 hover:bg-blue-100 transition-colors">
                      <span className="block text-aux font-bold text-blue-800">🔵 Es otro gasto</span>
                      <span className="block text-nota text-blue-700">Importar</span>
                    </button>
                    <button type="button" onClick={() => decidir(i, 'ignorar')}
                            className="text-left px-3 py-2 rounded-lg border-2 border-gray-300 bg-white hover:bg-gray-50 transition-colors">
                      <span className="block text-aux font-bold text-gray-700">⚪ Ignorar</span>
                      <span className="block text-nota text-gray-500">Ni importar ni conciliar</span>
                    </button>
                  </div>
                  {/* Lo técnico, para auditar: debajo y en chico */}
                  <div className="pt-1 border-t border-amber-200/70 space-y-0.5">
                    <p className="text-nota text-gray-600"><strong>Motivo de coincidencia:</strong> {r.motivo}</p>
                    <p className="text-nota text-gray-600"><strong>Motivo de duda:</strong> {r.duda}</p>
                    {r.candidatos.length > 1 && (
                      <p className="text-nota text-gray-500">
                        Hay {r.candidatos.length} gastos parecidos; se compara con el primero. Otros: {r.candidatos.slice(1, 3).map(c => nombreEfectivo(c)).join(', ')}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* 🔴 coincidencia débil: se avisa, no se descarta */}
              {!imp && r.nivel === 'debil' && !decisiones[i] && r.debiles[0] && (
                <div className="ml-7 mt-1 mb-1.5 p-2 rounded-lg bg-gray-50 border border-gray-200 flex flex-wrap items-center gap-2">
                  <p className="text-nota text-gray-600 flex-1 min-w-0">
                    💡 Mismo importe que <strong>{nombreEfectivo(r.debiles[0])}</strong> ({isoADDMM(r.debiles[0].fecha)},
                    {' '}{(Number(r.debiles[0].cuotas) || 1) > 1 ? `${r.debiles[0].cuotas} cuotas` : '1 pago'}). Solo coincide el
                    importe, así que no se tomó como duplicado.
                  </p>
                  <button type="button" onClick={() => decidir(i, 'mismo', r.debiles[0])}
                          className="px-2.5 py-2 rounded-lg text-nota font-semibold bg-white border border-gray-300 text-gray-700">
                    Es el mismo gasto
                  </button>
                </div>
              )}

              {/* v2.944.0: 🚫 cuota anulada — se dice por qué, y se deshace con un toque */}
              {!imp && r.estado === 'anulado' && (
                <div className="ml-7 mt-1 mb-1.5 p-2 rounded-lg bg-gray-50 border border-gray-200 flex flex-wrap items-center gap-2" data-cuota-anulada={i}>
                  <p className="text-nota text-gray-700 flex-1 min-w-0">
                    🚫 {anulaciones.get(i)?.motivo === 'credito'
                      ? <>El resumen trae la devolución de {formatMonto(Math.abs(Number(anulaciones.get(i).credito?.monto) || 0), tarjeta.moneda)} (en "−"): la compra se anuló y para el banco da cero.</>
                      : <>La marcaste como anulada: el banco la cobra y la devuelve todos los meses.</>}
                    {' '}No se importa.
                  </p>
                  <button type="button" onClick={() => decidir(i, 'distinto')} data-no-es-anulada={i}
                          className="px-2.5 py-2 rounded-lg text-nota font-semibold bg-white border border-gray-300 text-gray-700">
                    No, importarla
                  </button>
                </div>
              )}
              {!imp && (r.estado === 'pendiente' || r.estado === 'revision') && !it.esCargo && !it.esPlan && (
                <div className="ml-7 mt-0.5 mb-1">
                  <button type="button" onClick={() => decidir(i, 'anulada')} data-marcar-anulada={i}
                          className="text-nota text-gray-600 underline py-2">
                    🚫 Es una compra anulada (el resumen la devuelve con "−")
                  </button>
                </div>
              )}

              {/* Lo decidido se puede deshacer */}
              {!imp && decisiones[i] && decisiones[i] !== 'anulada' && (
                <p className="ml-7 mt-0.5 mb-1 text-nota text-gray-500">
                  {decisiones[i] === 'mismo' ? '✓ Marcado como el mismo gasto (se recuerda el nombre del banco)'
                    : decisiones[i] === 'distinto' ? '≠ Marcado como otro gasto: se importa'
                    : 'Ignorado: no se importa'}
                  {' · '}
                  <button type="button" onClick={() => decidir(i, null)} className="underline py-2">deshacer</button>
                </p>
              )}
              {/* v2.942.0: ✏️ importe y 🔗 nombre del gasto que le corresponde */}
              {!imp && comp && (r.estado === 'revision' || r.estado === 'conciliado') && (
                <AjustesDelRenglon it={it} nombreApp={nombreEfectivo(comp)}
                                   correccion={correccionDeImporte(it, comp)}
                                   nombreDistinto={nombreDistintoDe(it, comp)}
                                   fmt={(v) => formatMonto(v, tarjeta.moneda)} hecho={ajustesHechos[i]}
                                   onCorregir={(monto) => corregirImporte(i, comp, monto)}
                                   onAsociar={() => asociarNombre(i, comp)} />
              )}
              {/* v2.284.0: el plan agrupado (las "Compras en Z") se paga en 1, 2
                  o 3 — vos elegís. Va FUERA del label a propósito: un botón
                  adentro de un <label> le tildaría el checkbox al tocarlo. */}
              {it.esPlan && it.puedeElegirPlan && (
                <div className="mt-1 ml-7 mb-1.5 p-2 rounded-lg bg-brand-50 border border-brand-100">
                  <p className="text-aux text-brand-900 font-medium mb-1">
                    🅩 ¿En cuántas cuotas lo pagás?
                  </p>
                  <div className="flex gap-1.5">
                    {OPCIONES_PLAN_Z.map(n => {
                      const activo = it.cuotas === n
                      return (
                        <button key={n} type="button"
                                onClick={() => {
                                  setPlanEnCuotas(v => ({ ...v, [it.planClave]: n }))
                                  // El plan cambia de sección (pasa a ser un
                                  // gasto en N cuotas): con un filtro puesto
                                  // desaparecía de la vista al tocarlo
                                  setFiltroGrupo(null)
                                }}
                                className={`flex-1 py-2 rounded-md text-aux font-semibold transition-colors border ${
                                  activo ? 'bg-brand-600 text-white border-brand-600'
                                         : 'bg-white text-brand-700 border-brand-200 hover:border-brand-400'
                                }`}>
                          <span className="block leading-tight">{n === 1 ? '1 pago' : `${n} cuotas`}</span>
                          <span className={`block text-nota font-normal leading-tight ${activo ? 'text-brand-100' : 'text-brand-400'}`}>
                            {formatMonto(Math.round(it.planTotal / n * 100) / 100, tarjeta.moneda)}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-nota text-brand-500 mt-1 leading-tight">
                    {it.cuotas === 1
                      ? `Entero en este resumen. Total del plan: ${formatMonto(it.planTotal, tarjeta.moneda)}`
                      : `En este resumen cae la 1ª de ${it.cuotas}; el resto va a los ${it.cuotas - 1} resúmenes que siguen`}
                    {it.cuotas !== it.cuotasBanco && (
                      <span className="text-amber-600"> · el resumen lo cobra en {it.cuotasBanco === 1 ? '1 pago' : `${it.cuotasBanco}`}, así que el total de acá no le va a cerrar</span>
                    )}
                  </p>
                </div>
              )}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ─── v2.720.0: EL PIE FIJO — importar sin bajar hasta el final ───
  // Siempre a la vista: cuántos, cuánto, cómo queda y el botón.
  //
  // ⚠️ Las DOS diferencias son dos cosas, y se nombran distinto:
  //   · de conciliación (hoy): lo registrado HOY contra el banco, sin lo tildado
  //     (es la de arriba, `difAhora`);
  //   · proyectada: la misma cuenta DESPUÉS de importar lo tildado (`-faltaria`).
  // Si importar lo tildado AGRANDA una diferencia a favor de la app, lo tildado
  // probablemente ya está cargado con otro nombre: se dice.
  const difDespues = totalBanco > 0 ? Math.round(-faltaria * 100) / 100 : 0
  const empeora = cantSel > 0 && Math.abs(difDespues) >= 1 && Math.abs(difDespues) > Math.abs(difAhora) + 0.5
  // ─── v2.721.0: PIE COMPACTO, CON EL IMPACTO A UN TOQUE ───
  // Mientras se revisa la lista, el pie ocupa una línea: cuántos, cuánto y el
  // botón. "Ver impacto" despliega la cuenta, y las dos diferencias se leen
  // como una suma: la de hoy + lo que vas a importar = la proyectada.
  const conSigno = (d) => `${d > 0.004 ? '+' : d < -0.004 ? '−' : ''}${formatMonto(Math.abs(d), tarjeta.moneda)}`
  const sentido = (d) => Math.abs(d) < 1 ? 'cuadra con el banco' : d > 0 ? 'la app tiene de más' : 'falta cargar'
  const chipPie = totalBanco <= 0 ? null
    : cierra ? (resumenC.revision.cant > 0 ? ['🟡 Cierra · quedan casos por revisar', 'text-amber-700'] : ['🟢 Queda conciliado', 'text-emerald-700'])
    : [`⚠️ Quedaría una diferencia de ${formatMonto(Math.abs(difDespues), tarjeta.moneda)}`, 'text-rose-700']
  const pie = (
    <div className="space-y-2" data-importar>
      {verImpacto && (
        <div className="grid md:grid-cols-2 gap-3 pb-2 border-b border-gray-100" data-impacto>
          <div className="space-y-0.5 text-aux">
            <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">Lo que vas a importar</p>
            <div className="flex justify-between gap-2"><span className="text-gray-600">Compras enteras seleccionadas</span>
              <strong className="tabular-nums">{formatMonto(totalSel, tarjeta.moneda)}</strong></div>
            <div className="flex justify-between gap-2"><span className="text-gray-600">Cae en este resumen</span>
              <strong className="tabular-nums">{formatMonto(selEnEsteResumen, tarjeta.moneda)}</strong></div>
            <div className="flex justify-between gap-2"><span className="text-gray-600">Queda para resúmenes futuros</span>
              <strong className="tabular-nums">{formatMonto(Math.max(totalSel - selEnEsteResumen, 0), tarjeta.moneda)}</strong></div>
            {totalBanco > 0 && (
              <div className="flex justify-between gap-2 pt-0.5 border-t border-gray-100"><span className="text-gray-600">Total conciliado después de importar</span>
                <strong className="tabular-nums">{formatMonto(quedaria, tarjeta.moneda)} <span className="font-normal text-gray-500">de {formatMonto(baseComparable, tarjeta.moneda)}</span></strong></div>
            )}
          </div>
          {totalBanco > 0 && (
            <div className="space-y-0.5 text-aux" data-dos-diferencias>
              <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">Cómo cambia la diferencia</p>
              <div className="flex justify-between gap-2"><span className="text-gray-600">Diferencia de conciliación (hoy)</span>
                <strong className="tabular-nums">{conSigno(difAhora)}</strong></div>
              <div className="flex justify-between gap-2"><span className="text-gray-600">+ Importación seleccionada</span>
                <strong className="tabular-nums">+{formatMonto(selEnEsteResumen, tarjeta.moneda)}</strong></div>
              <div className="flex justify-between gap-2 pt-0.5 border-t border-gray-200">
                <span className="font-semibold text-gray-800">= Diferencia proyectada</span>
                <strong className={`tabular-nums ${Math.abs(difDespues) < 1 ? 'text-emerald-700' : 'text-rose-700'}`}>{conSigno(difDespues)}</strong>
              </div>
              <p className="text-nota text-gray-500">Positivo: la app tiene de más · negativo: falta cargar. Hoy {sentido(difAhora)}; después {sentido(difDespues)}.</p>
              <p className={`text-aux font-semibold ${cierra ? 'text-emerald-700' : 'text-rose-700'}`} data-veredicto>
                {cierra
                  ? (resumenC.revision.cant > 0
                      ? `🟡 Cierra, pero quedan ${resumenC.revision.cant} ${resumenC.revision.cant === 1 ? 'caso' : 'casos'} para revisar.`
                      : '🟢 Resumen conciliado correctamente.')
                  : `⚠️ Diferencia proyectada después de importar: ${formatMonto(Math.abs(difDespues), tarjeta.moneda)}`}
              </p>
              {empeora && (
                <p className="text-nota text-amber-800">Importarlos agranda la diferencia: fijate si no están ya cargados con otro nombre.</p>
              )}
            </div>
          )}
        </div>
      )}
      <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
        <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <p className="text-aux text-gray-700">
            <strong className="text-gray-900">{cantSel} {cantSel === 1 ? 'seleccionado' : 'seleccionados'}</strong>
            {' · '}<strong className="text-gray-900 tabular-nums">{formatMonto(selEnEsteResumen, tarjeta.moneda)}</strong>
            {cantSel > 0 && totalDevoluciones > 0 && (
              <span className="text-emerald-700" data-devoluciones-pie>
                {' '}− {formatMonto(totalDevoluciones, tarjeta.moneda)} de {devolucionesACargar.length === 1 ? 'devolución' : 'devoluciones'}
              </span>
            )}
          </p>
          {chipPie && <p className={`text-nota font-semibold ${chipPie[1]}`}>{chipPie[0]}</p>}
          <button type="button" onClick={() => setVerImpacto(v => !v)} aria-expanded={verImpacto}
                  className="text-aux text-brand-600 font-medium py-2">
            {verImpacto ? 'Ocultar impacto ▴' : 'Ver impacto ▾'}
          </button>
        </div>
        <div className="flex gap-2 md:flex-none">
          <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 md:flex-none justify-center">
            {resultado ? 'Cerrar' : 'Cancelar'}
          </button>
          <button onClick={importar} disabled={saving || cantSel === 0} className="btn-primary flex-1 md:flex-none justify-center whitespace-nowrap">
            {saving ? 'Importando...'
              : cantSel === 0 ? 'Nada para importar'
              : `📥 Importar ${cantSel} ${cantSel === 1 ? 'movimiento' : 'movimientos'} · ${formatMonto(selEnEsteResumen, tarjeta.moneda)}`}
          </button>
        </div>
      </div>
      {error && <div className="p-2 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>}
    </div>
  )

  const planesCuotas = [...new Set(items.filter(it => !it.esCargo && it.cuotas > 1).map(it => it.cuotas))].sort((a, b) => a - b)

  return (
    <ModalBase titulo={`📥 Importar gastos a ${tarjeta.nombre}`} onClose={onClose}
               ancho="sm:max-w-5xl" alto="88dvh" pie={pie}
               color="from-brand-600 to-brand-800"
               sub={`Del resumen ${analisis.entidad || ''} ${analisis.periodo || ''} — el sistema recalcula en qué mes va cada cuota`}>
      {/* v2.44.0: a qué resumen corresponde este análisis */}
      <div>
        <label className="label">📅 ¿En qué resumen lo importás?</label>
        <select className="input" value={mesResumen} onChange={(e) => setMesResumen(e.target.value)}>
          {opcionesMes.map(m => (
            <option key={m} value={m} className="capitalize">
              {mesLabel(m)}{m === mesDelVencimiento ? ' (vence ese mes, según el resumen)' : m === hoyMes() ? ' (este mes)' : ''}
            </option>
          ))}
        </select>
        {mesDelVencimiento && mesResumen !== mesDelVencimiento && (
          <p className="text-aux text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 mt-1.5">
            ⚠️ El resumen vence el {analisis.vencimiento.split('-').reverse().join('/')}: es el de{' '}
            <strong>{mesLabel(mesDelVencimiento).toLowerCase()}</strong>. Con otro mes, lo que ya cargaste
            puede no reconocerse y quedar duplicado.
          </p>
        )}
        {/* v2.717.0: lo que va a pasar, dicho antes de importar */}
        <p className="text-aux text-gray-700 mt-1 leading-snug" data-destino-import>
          Todo lo que tildes cae en el resumen de <strong>{mesLabel(mesResumen).toLowerCase()}</strong>
          {cierreDe(mesResumen) && <> (cierre {fmtDia(cierreDe(mesResumen))})</>}
          {resumenCerrado(tarjeta, mesResumen) && <>, aunque ya esté marcado como revisado</>}.
          Los de 1 pago y los intereses conservan la fecha que trae el resumen (si no la trae, la del
          cierre); las cuotas siguen su plan desde ahí.
        </p>
      </div>

      {/* ─── v2.719.0: CONCILIACIÓN DEL RESUMEN — lo primero que se lee ─── */}
      {resultado && (
        <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50" data-resultado>
          <p className="text-aux font-semibold text-emerald-900">
            ✅ Importaste {resultado.cant} {resultado.cant === 1 ? 'movimiento' : 'movimientos'} · {formatMonto(resultado.monto, tarjeta.moneda)}
          </p>
          <p className="text-nota text-emerald-800">La conciliación de abajo ya los cuenta. Revisá si quedó algo pendiente.</p>
        </div>
      )}
      <ConciliacionResumen moneda={tarjeta.moneda} mesNombre={mesLabel(mesResumen)}
                           totalBanco={totalBanco} base={baseComparable} arrastre={arrastre}
                           estado={estadoConc} resumen={resumenC} difAhora={difAhora}
                           principal={principal} sobrantes={sobrantes} lectura={lecturaImp}
                           filtro={filtroLista} onFiltro={aplicarFiltro} />

      {/* v2.229.0: la cuenta entera contra el banco, en cuotas de este resumen.
          v2.719.0: plegada — el resultado ya está arriba. Se abre sola cuando
          hay algo que hacer acá (imputar un saldo a favor, corregir el arrastre). */}
      {totalBanco > 0 && (
        <details open={hayQueImputar || editandoArrastre || undefined}
                 className={`p-3 rounded-xl border text-aux space-y-1 ${
          cierra ? 'bg-emerald-50/50 border-emerald-200' : 'bg-amber-50/50 border-amber-200'
        }`}>
          <summary className="cursor-pointer text-aux font-semibold text-gray-700 py-1">
            🧮 La cuenta completa · arrastre y saldo a favor
          </summary>
          {/* v2.514.0: EL VEREDICTO, ARRIBA DE TODO.
              "Quiero apretar importar y que ya me diga si este resumen está
              bien." Estaba, pero al final de una lista de seis renglones de
              números: había que leer la cuenta entera para enterarse. */}
          <div className="flex items-start justify-between gap-2">
            <p className="text-aux font-semibold uppercase tracking-wide text-gray-500">
              Así queda el resumen de <span className="capitalize">{mesLabel(mesResumen)}</span>
            </p>
            <span className={`shrink-0 px-2 py-1 rounded-full text-nota font-semibold text-white ${
              cierra ? 'bg-emerald-600' : 'bg-amber-500'}`}>
              {cierra ? (cantSel === 0 ? '✅ Ya está completo' : '✅ Cierra al importar')
                : faltaria > 0 ? '⚠️ Falta cargar' : '⚠️ Sobra cargado'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-600">Ya registrado en este resumen</span>
            <strong className="text-gray-900">{formatMonto(yaEnEsteResumen.total, tarjeta.moneda)}</strong>
          </div>
          {creditosEnResumen.total > 0 && (
            <div className="flex items-center justify-between" data-creditos-en-resumen>
              <span className="text-gray-600">− Créditos del resumen (reintegros, devoluciones)</span>
              <strong className="text-emerald-700">−{formatMonto(creditosEnResumen.total, tarjeta.moneda)}</strong>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-gray-600">
              + Pendientes que vas a importar
              {cantSel > 0 && <span className="text-gray-500"> ({cantSel})</span>}
            </span>
            <strong className="text-gray-900">{formatMonto(selEnEsteResumen, tarjeta.moneda)}</strong>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-gray-200/70">
            <span className="text-gray-700 font-medium">= Total conciliado al importar</span>
            <strong className="text-gray-900">{formatMonto(quedaria, tarjeta.moneda)}</strong>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-600">Total según banco</span>
            <strong className="text-gray-900">{formatMonto(totalBanco, tarjeta.moneda)}</strong>
          </div>
          {/* v2.503.0: el arrastre, a la vista y corregible. Sin esto el número
              de abajo no se puede auditar: "consumos del período" sale de una
              resta que el usuario no ve.

              ⚠️ v2.506.0: SIN SIGNOS. Antes era UN campo donde había que
              escribir el arrastre con signo, y el significado del signo vivía
              en un `title` que nadie lee. El usuario había pagado $51.900 de
              MÁS, escribió "51900" —el número que tenía en la cabeza— y la app
              lo tomó como deuda, le movió el total para el lado contrario y
              encima le AFIRMÓ "deuda que venía de antes". Un dato mal
              interpretado es malo; afirmárselo al usuario con esas letras es
              peor.

              Ahora se pregunta lo que uno sabe —si quedó a favor o debiendo— y
              el importe siempre en positivo. El signo lo pone la app. */}
          {/* v2.514.0: YA NO SE PIDE, SE MUESTRA.
              El campo abierto invitaba a escribir un número que la app ya
              sabe, y encima arrancaba en cero: el usuario imputaba su saldo a
              favor, volvía a abrir el importador y se encontraba el campo
              vacío y la alarma de vuelta. Ahora se ve el arrastre que se está
              usando y DE DÓNDE salió; corregirlo es un paso aparte, para el
              caso raro en que las dos fuentes se equivoquen. */}
          <div className="pt-1 space-y-1.5">
            {!editandoArrastre ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-600">
                  Del resumen anterior
                  <span className="text-gray-500"> · {FUENTE_ARRASTRE[origenArrastre]}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <strong className={arrastre == null ? 'text-gray-500'
                    : Math.abs(arrastre) < 1 ? 'text-gray-700'
                    : aFavor ? 'text-emerald-700' : 'text-amber-800'}>
                    {arrastre == null ? 'no se sabe'
                      : `${Math.abs(arrastre) < 1 ? '' : aFavor ? '💚 ' : '⚠️ '}`
                        + formatMonto(Math.abs(arrastre), tarjeta.moneda)}
                  </strong>
                  <button type="button" onClick={() => setEditandoArrastre(true)}
                          className="py-2 text-nota text-gray-500 underline hover:text-gray-700">
                    corregir
                  </button>
                </span>
              </div>
            ) : (<>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-600">Del resumen anterior…</span>
                <input type="number" inputMode="decimal" min="0"
                       className="input !py-1 !px-2 text-aux text-right w-32"
                       placeholder="0"
                       value={arrastre == null ? '' : Math.abs(arrastre)}
                       onChange={(e) => {
                         const v = e.target.value
                         if (v === '') { setArrastre(null); return }
                         setArrastre(conSigno(v, aFavor))
                       }} />
              </div>
              <div className="flex gap-1 p-1 bg-white/70 rounded-lg">
                {[[true, '💚 me quedó a favor'], [false, '⚠️ quedé debiendo']].map(([lado, label]) => (
                  <button key={String(lado)} type="button"
                          onClick={() => setArrastre(conSigno(arrastre || 0, lado))}
                          className={`flex-1 py-2 rounded-md text-nota font-semibold transition-all ${
                            aFavor === lado ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                          }`}>{label}</button>
                ))}
              </div>
              <button type="button"
                      onClick={() => { setArrastre(null); setEditandoArrastre(false) }}
                      className="w-full py-2 text-nota text-gray-500 underline hover:text-gray-700">
                ↩️ volver al automático
              </button>
            </>)}
            {/* La consecuencia dicha en palabras: es lo que permite darse cuenta
                de que se eligió el lado equivocado sin tener que entender la
                resta de abajo. */}
            {arrastreDescartado != null && !editandoArrastre && (
              <p className="text-nota text-amber-800 leading-relaxed" data-arrastre-descartado>
                ⚠️ El análisis leyó {formatMonto(Math.abs(arrastreDescartado), tarjeta.moneda)}{' '}
                {arrastreDescartado < 0 ? 'a favor' : 'de deuda'} del resumen anterior (saldo anterior − pagos), pero
                los renglones del resumen ya suman el total a pagar: no lo uso. Si de verdad hubo, tocá «corregir».
              </p>
            )}
            {arrastre != null && Math.abs(arrastre) >= 1 && (
              <p className="text-nota text-gray-500 leading-relaxed">
                {aFavor
                  ? 'Como te quedó a favor, el banco te lo descontó: los consumos del período son MÁS que el total a pagar.'
                  : 'Como quedaste debiendo, el banco te lo sumó: los consumos del período son MENOS que el total a pagar.'}
              </p>
            )}
          </div>
          {/* v2.508.0: LA CUENTA DEL MES ANTERIOR, ABIERTA.
              Antes decía "calculado: pagaste $X de más" y punto. Si ese número
              no es el que uno tiene en la cabeza, no hay con qué discutirlo:
              hay que poder ver las dos puntas de la resta para saber cuál de
              las dos está mal. */}
          <details className="text-nota text-gray-500">
            <summary className="cursor-pointer hover:text-gray-700">
              {origenArrastre === 'banco' ? 'Lo dice el resumen del banco'
                : `De dónde sale · resumen de ${mesLabel(anterior.mes)}`}
            </summary>
            <div className="mt-1.5 pl-2 border-l-2 border-gray-200 space-y-0.5">
              <div className="flex justify-between gap-2">
                <span>Venía en el resumen ({anterior.cuotas} {anterior.cuotas === 1 ? 'cuota' : 'cuotas'})</span>
                <strong className="text-gray-700">{formatMonto(anterior.venia, tarjeta.moneda)}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span>Pagaste</span>
                <strong className="text-gray-700">{formatMonto(anterior.soloPlata, tarjeta.moneda)}</strong>
              </div>
              {anterior.refinanciado > 0 && (
                <div className="flex justify-between gap-2">
                  <span>+ refinanciado con FLEX</span>
                  <strong className="text-gray-700">{formatMonto(anterior.refinanciado, tarjeta.moneda)}</strong>
                </div>
              )}
              {anterior.credito > 0 && (
                <div className="flex justify-between gap-2">
                  <span>− créditos/reintegros de ese resumen</span>
                  <strong className="text-gray-700">{formatMonto(anterior.credito, tarjeta.moneda)}</strong>
                </div>
              )}
              <div className="flex justify-between gap-2 pt-0.5 border-t border-gray-200">
                <span>{arrastreCalculado <= 0 ? 'Pagaste de más' : 'Quedó sin pagar'}</span>
                <strong className={arrastreCalculado <= 0 ? 'text-emerald-700' : 'text-amber-800'}>
                  {formatMonto(Math.abs(arrastreCalculado || 0), tarjeta.moneda)}
                </strong>
              </div>
              <p className="pt-1 leading-relaxed">
                ¿No te cierra? Puede faltar un pago de ese mes sin cargar, o que
                un cargo esté anclado al resumen equivocado. Corregilo arriba y
                seguí: el número de acá es una ayuda, no una traba.
              </p>
            </div>
          </details>
          {/* v2.508.0: IMPUTARLO, que es lo que faltaba.
              Hasta acá el número servía solo para que la conciliación cerrara
              en pantalla: no dejaba nada registrado, así que la tarjeta,
              Panorama y los avisos seguían pidiendo la plata completa. */}
          {aFavor && (yaImputado > 0 || hayQueImputar) && (
            <div className="space-y-1">
              {yaImputado > 0 && (
                <p className="text-nota text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1.5 leading-relaxed">
                  ✅ Ya está imputado: {formatMonto(yaImputado, tarjeta.moneda)} descontados del resumen
                  de {mesLabel(mesResumen)}. Lo ves en la tarjeta y en 📊 Estado.
                </p>
              )}
              {/* v2.514.0: el botón ofrece lo que FALTA imputar, no el arrastre
                  entero. Antes se comparaba "¿hay algo imputado?" y con eso
                  alcanzaba para esconderlo: si el saldo se había imputado a
                  medias, la otra mitad no se podía registrar desde ningún lado. */}
              {hayQueImputar && (
                <>
                  <button type="button" onClick={imputarAFavor} disabled={imputando}
                          className="w-full py-2 rounded-lg text-aux font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50">
                    {imputando ? '⏳ Imputando…'
                      : `💚 Imputar ${formatMonto(faltaImputar, tarjeta.moneda)} a este resumen`}
                  </button>
                  <p className="text-nota text-gray-500 leading-relaxed">
                    {yaImputado > 0
                      ? `De los ${formatMonto(Math.abs(arrastre), tarjeta.moneda)} que arrastra el banco todavía falta registrar esta parte.`
                      : `Queda registrado como crédito del resumen de ${mesLabel(mesResumen)}: baja lo que hay que pagar en la tarjeta, en 📊 Estado y en los avisos. Sin esto, el número de acá arriba cierra pero el resto de la app te sigue pidiendo la plata completa.`}
                  </p>
                </>
              )}
            </div>
          )}
          {!aFavor && Math.abs(arrastre || 0) >= 1 && (
            <p className="text-nota text-gray-500 leading-relaxed">
              Lo que quedó debiendo no se imputa desde acá: ya lo arrastra la app sola al próximo
              resumen. Este número solo sirve para que la conciliación de arriba cierre.
            </p>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-gray-200/70">
            <span className="text-gray-700 font-medium">= Consumos del período</span>
            <strong className="text-gray-900">{formatMonto(baseComparable, tarjeta.moneda)}</strong>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-gray-200/70">
            <span className={`font-medium ${cierra ? 'text-emerald-700' : 'text-amber-800'}`}>
              {/* v2.720.0: es la diferencia DESPUÉS de importar lo tildado — la
                  misma del pie, con el mismo nombre */}
              {cierra ? '✅ Cierra con el resumen'
                : faltaria > 0 ? '⚠️ Diferencia proyectada: faltaría' : '⚠️ Diferencia proyectada: sobraría'}
            </span>
            {!cierra && (
              <strong className="text-amber-800">{formatMonto(Math.abs(faltaria), tarjeta.moneda)}</strong>
            )}
          </div>
          {!cierra && (
            <p className="text-aux text-amber-700 pt-1 leading-relaxed">
              {faltaria > 0
                ? 'Tildá lo que falte de la lista. Si ya tildaste todo y sigue faltando, la IA se salteó renglones del PDF (consumos en USD, impuestos, letra chica): esa diferencia va a mano.'
                : arrastre == null
                  ? 'Antes de tocar nada: ¿pagaste de MÁS el resumen anterior? Ese saldo a favor el banco te lo descuenta del total a pagar, así que la app muestra más consumos que el banco y está bien. Tocá "corregir" acá arriba, poné cuánto te quedó a favor y el número cierra. Si no es eso, destildá lo que ya tengas cargado; y si igual te pasás, mirá los cargos e intereses: hay renglones (punitorios, IVA) donde el resumen imprime la BASE de cálculo al lado del cargo real.'
                  : 'Destildá lo que ya tengas cargado. Si igual te pasás, mirá los cargos e intereses: hay renglones (punitorios, IVA) donde el resumen imprime la BASE de cálculo al lado del cargo real, y un análisis viejo puede haber tomado la base. Volvé a analizar el resumen o destildá ese renglón y cargalo a mano.'}
            </p>
          )}
          {/* Diagnóstico: qué leyó la IA, más allá de lo que tildaste */}
          <p className="text-aux text-gray-500 pt-1 border-t border-gray-200/70">
            La IA detectó {formatMonto(totalDetectadoDelMes, tarjeta.moneda)} venciendo en este resumen
            {/* v2.503.0: contra los CONSUMOS, no contra el total a pagar. Si no
                el diagnóstico repetía la misma confusión que el aviso. */}
            {Math.abs(baseComparable - totalDetectadoDelMes) >= 1 && (
              <> — {baseComparable > totalDetectadoDelMes ? 'menos' : 'más'} que el resumen
                por {formatMonto(Math.abs(baseComparable - totalDetectadoDelMes), tarjeta.moneda)}</>
            )}
            {conc.explicado && (
              <> · el banco arrastra {formatMonto(Math.abs(conc.arrastre), tarjeta.moneda)} de{' '}
                {textoArrastre(conc.arrastre)}</>
            )}
          </p>
        </details>
      )}

      {/* v2.232.0: el mismo desglose por plan que en el detalle de la tarjeta,
          pero comparando lo cargado contra lo que trae el resumen. Es la forma
          más rápida de ver DÓNDE falta, no solo cuánto. */}
      {grupos.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-aux font-semibold uppercase tracking-wide text-gray-500">
              Por plan · registrado vs. banco
            </p>
            <span className="flex items-center gap-3">
              {filtroGrupo !== null && (
                <button onClick={() => setFiltroGrupo(null)}
                        className="text-aux text-brand-600 font-medium py-2">Quitar filtro ✕</button>
              )}
              <button onClick={() => setVerTodosPlanes(v => !v)} aria-pressed={verTodosPlanes}
                      className="text-aux text-brand-600 font-medium py-2">
                {verTodosPlanes ? 'Compactar los completos' : 'Ver todos'}
              </button>
            </span>
          </div>
          {/* v2.719.0: los intereses y cargos no son compras: van aparte */}
          <div className="space-y-2">
            {[['🛒 Consumos', grupos.filter(x => x.g !== 'cargo')],
              ['🏦 Ajustes del banco', grupos.filter(x => x.g === 'cargo')]]
              .filter(([, lista]) => lista.length > 0).map(([titulo, lista]) => (
            <div key={titulo}>
            <p className="text-nota font-semibold uppercase tracking-wide text-gray-500 mb-1">{titulo}</p>
            {/* v2.720.0: 2 columnas en el teléfono, 3 o 4 en pantalla ancha */}
            {/* v2.721.0: primero los que tienen diferencia, de mayor a menor */}
            {(() => {
              const conDif = lista.filter(g2 => Math.abs(g2.falta) >= 1).sort((a, b) => Math.abs(b.falta) - Math.abs(a.falta))
              const completos = lista.filter(g2 => Math.abs(g2.falta) < 1)
              const grandes = verTodosPlanes ? [...conDif, ...completos] : conDif
              return (<>
            {grandes.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1.5">
            {grandes.map(gr => {
              const est = ESTILOS_PLAN[colorDeGrupo(gr.g)]
              const completo = Math.abs(gr.falta) < 1
              const activo = filtroGrupo === gr.g
              return (
                <button key={gr.g} onClick={() => setFiltroGrupo(f => f === gr.g ? null : gr.g)} data-plan-tile={gr.g}
                        className={`text-left p-2 rounded-lg border transition-colors ${
                          activo ? 'bg-white border-brand-400 ring-1 ring-brand-300'
                            : completo ? 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-50'
                            : 'bg-amber-50 border-amber-300 hover:bg-amber-100'
                        }`}
                        title="Tocá para ver solo este plan en la lista de abajo">
                  <p className={`text-aux font-semibold px-1.5 py-0.5 rounded-full inline-block ${est.chip}`}>
                    {!completo && '⚠️ '}{labelDeGrupo(gr.g, gr.resCant)}
                  </p>
                  <div className="mt-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-nota text-gray-500">Registrado ({gr.yaCant})</span>
                      <span className="text-aux font-semibold text-gray-700">
                        {formatMonto(gr.yaTotal + gr.selTotal, tarjeta.moneda)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-nota text-gray-500">Banco</span>
                      <span className="text-aux font-semibold text-gray-700">
                        {formatMonto(gr.resTotal, tarjeta.moneda)}
                      </span>
                    </div>
                  </div>
                  <p className={`text-aux font-bold mt-1 ${completo ? 'text-emerald-700' : 'text-amber-800'}`}>
                    {completo ? '✅ Completo'
                      : gr.falta > 0 ? `⚠️ Falta ${formatMonto(gr.falta, tarjeta.moneda)}`
                      : `⚠️ Sobra ${formatMonto(-gr.falta, tarjeta.moneda)}`}
                  </p>
                </button>
              )
            })}
            </div>
            )}
            {/* Los completos, en una línea: siguen ahí y se tocan igual */}
            {!verTodosPlanes && completos.length > 0 && (
              <div className={`flex flex-wrap gap-1.5 ${grandes.length ? 'mt-1.5' : ''}`}>
                {completos.map(gr => (
                  <button key={gr.g} onClick={() => setFiltroGrupo(f => f === gr.g ? null : gr.g)} data-plan-tile={gr.g}
                          aria-pressed={filtroGrupo === gr.g}
                          title="Completo: tocá para ver solo este plan en la lista"
                          className={`px-2.5 py-2 rounded-full text-nota font-medium border transition-colors ${
                            filtroGrupo === gr.g ? 'bg-white border-brand-400 ring-1 ring-brand-300'
                              : 'bg-emerald-50/60 border-emerald-200 text-emerald-800 hover:bg-emerald-50'}`}>
                    ✅ {labelDeGrupo(gr.g, gr.resCant)} · {formatMonto(gr.resTotal, tarjeta.moneda)}
                  </button>
                ))}
              </div>
            )}
              </>)
            })()}
            </div>
            ))}
          </div>
          <p className="text-aux text-gray-500 mt-1.5 leading-relaxed">
            "Registrado" incluye lo que vayas tildando. Un plan en verde ya cierra contra el resumen;
            los amarillos son donde hay que mirar. Tocá uno para filtrar la lista de abajo.
          </p>
        </div>
      )}

      {/* v2.152.0: este resumen ya lo habías cerrado */}
      {resumenCerrado(tarjeta, mesResumen) && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
          <p className="text-aux text-rose-900">
            🔒 El resumen de <strong className="capitalize">{mesLabel(mesResumen)}</strong> de {tarjeta.nombre} ya
            está marcado como <strong>cerrado</strong> (ya lo revisaste e importaste).
          </p>
          <p className="text-aux text-rose-700 mt-1">
            Si importás de nuevo vas a duplicar. Revisá la lista de abajo, o elegí el resumen correcto arriba.
          </p>
        </div>
      )}

      {/* ─── v2.719.0: FILTROS DE LA LISTA ─── se suman al tile de plan de arriba */}
      {items.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto scroll-lista -mx-1 px-1 pb-0.5" role="group" aria-label="Filtrar la lista">
          {[
            ['todos', 'Todos'], ['pendientes', '🔵 Pendientes'], ['conciliados', '🟢 Conciliados'],
            ['posibles', '🟡 Posibles duplicados'], ['unpago', '1 pago'], ['cuotas', 'Cuotas'],
            ['cargos', 'Intereses/cargos'], ['diferencia', 'Con diferencia'], ['ultima', 'Última cuota'],
          ].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={filtroLista === k}
                    onClick={() => aplicarFiltro(k, k === 'diferencia' ? (principal?.grupo ?? null) : null)}
                    className={`px-2.5 py-2 rounded-full text-aux font-medium whitespace-nowrap border transition-colors ${
                      filtroLista === k ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>
              {l}
            </button>
          ))}
        </div>
      )}

      {/* v2.719.0: con "Con diferencia", lo que la app tiene y el banco no trae */}
      {filtroLista === 'diferencia' && sobrantes.filter(x => filtroGrupo === null || x.grupo === filtroGrupo).length > 0 && (
        <div className="p-2.5 rounded-lg border border-rose-200 bg-rose-50/60 space-y-1" data-sobrantes>
          <p className="text-aux font-semibold text-rose-900">En la app pero no en el resumen</p>
          {sobrantes.filter(x => filtroGrupo === null || x.grupo === filtroGrupo).map(x => (
            <div key={`${x.comp.id}-${x.k}`} className="flex items-center justify-between gap-2 text-aux">
              <span className="text-gray-800 min-w-0 truncate">
                {nombreEfectivo(x.comp)}
                <span className="text-nota text-gray-500"> · {isoADDMM(x.comp.fecha)}{x.n > 1 ? ` · cuota ${x.k}/${x.n}` : ''} · {x.comp.importado_resumen ? 'importado' : 'a mano'}</span>
              </span>
              <strong className="text-rose-800 whitespace-nowrap">{formatMonto(x.montoCuota, tarjeta.moneda)}</strong>
            </div>
          ))}
          <p className="text-nota text-rose-800">¿Está cargado dos veces o en el resumen equivocado? Corregilo desde la tarjeta (⏮️/⏭️ o 🗑️).</p>
        </div>
      )}

      {items.length === 0 ? (
        <div className="text-center py-4 space-y-1">
          <p className="text-cuerpo text-gray-500">Este análisis no tiene gastos para importar</p>
          <p className="text-aux text-gray-500">
            Si el análisis es viejo, volvé a analizar el resumen: ahora la IA también detecta los consumos de 1 pago
          </p>
        </div>
      ) : (
        // v2.720.0: sin scroll propio — scrollea el cuerpo del modal, y el pie
        // con el botón queda siempre a la vista
        <div className="space-y-3">
          {seccionItems('🧾 1 pago', it => grupoDeItem(it) === 1, 'emerald', 1)}
          {planesCuotas.map(n => seccionItems(`💳 ${n} cuotas`, it => grupoDeItem(it) === n, colorDePlan(n), n))}
          {seccionItems('🏦 Ajustes del banco · intereses y cargos', it => grupoDeItem(it) === 'cargo', 'rose', 'cargo')}
        </div>
      )}

    </ModalBase>
  )
}

// ═══ Detalle completo de una tarjeta (v2.41.0) ═══
// Dos vistas: 📅 resumen por mes (navegable) y 🧾 todos los movimientos.
