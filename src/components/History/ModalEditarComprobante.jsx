// src/components/History/ModalEditarComprobante.jsx
import { useState, useEffect, useMemo } from 'react'
import SelectCategoria from '../Categorias/SelectCategoria' // v2.250.0
import SelectorFinalidad from '../UI/SelectorFinalidad' // v2.471.0
import SelectorRecurrencia from '../UI/SelectorRecurrencia' // v2.546.0
import ComoSePaga, { ADMITE_DEBITO_AUTOMATICO } from '../UI/ComoSePaga' // v2.547.0
import DeQuienEs, { tercerosConocidos } from '../UI/DeQuienEs' // v2.556.0
import ImpactoDelGasto from '../UI/ImpactoDelGasto' // v2.523.0
import TopeUnPagoAlCargar from '../UI/TopeUnPagoAlCargar' // v2.933.0
import PasoDelFormulario from '../UI/PasoDelFormulario' // v2.587.0
import TopePorDondeSale from '../UI/TopePorDondeSale' // v2.586.0
import { camposAlCambiarCuenta, camposAlSalirDelHogar, ladoDeLaContraparte,
         camposAlDarVueltaLaDireccion,
         conceptoAlCambiarCuenta } from '../../utils/tiposComprobante' // v2.529.0 · v2.572.0 · v2.575.0 · v2.661.0
import { pideFinalidad } from '../../data/finalidades' // v2.471.0
import { useHogar }      from '../../context/HogarContext'
import { useCuentas }    from '../../context/CuentasContext'
import { useCierres }    from '../../context/CierresContext'
import { useServicios }  from '../../context/ServiciosContext'
import { actualizarComprobante } from '../../services/comprobantesService'
import { useDirectorio } from '../../context/DirectorioContext'
import { esTarjeta, esEfectivo, calcularCuota, labelCuentaOrigen, tiposCuentaCompatibles } from '../../utils/tiposComprobante'
import { useTiposPersonalizados } from '../../hooks/useTiposPersonalizados'
import { formatMonto } from '../../utils/dinero'
import { resumenDeMasDatos } from '../../utils/masDatos' // v2.662.0
import SelectorCuenta from '../Cuentas/SelectorCuenta'
// v2.574.0: los mismos dos pasos que la carga manual, no una copia parecida
import { SelectorDireccion, SelectorMedio, claseTile, claseTituloTile } from '../UI/PasosDelMovimiento' // v2.668.0: los tiles de la carga
import { direccionDelTipo, MEDIOS_POR_DIRECCION, TIPO_POR_DEFECTO } from '../../data/formaDePago'
import SelectorMesImputacion, { aplicarImputacion, quitarImputacion } from '../UI/SelectorMesImputacion'
import AvisoControlCuenta from '../UI/AvisoControlCuenta' // v2.980.0: ⚠️ antes del último ✅ Revisado hasta acá
import { fechaReal } from '../../utils/flujo'
// v2.579.0: una sola entrada al motor de clasificación (ver utils/clasificar.js)
import { clasificarMovimiento } from '../../utils/clasificar'
import { sugerirDebitoAutomatico, pideRecurrencia } from '../../utils/recurrencia' // v2.547.0
import ElegirOcasion from '../UI/ElegirOcasion' // v2.930.0
import { llevaOcasion } from '../../utils/ocasionConsumo'
import { useCategorias } from '../../context/CategoriasContext'
import CambioDeMoneda from './editar/CambioDeMoneda' // v2.962.0
import { ladosDelCambio, camposDelCambio, montosDelCambio } from '../../utils/edicionCambio'

// v2.574.0: la lista de los seis medios se fue a `data/formaDePago.js`, partida
// en las dos preguntas que en realidad son (dirección e instrumento) y
// compartida con la carga manual.
// Dónde tiene sentido preguntar si fue automático: te lo debitan de la cuenta
// o te lo cobran a la tarjeta. Un QR o un pago en efectivo los hacés vos.
// v2.547.0: la lista se mudó a <ComoSePaga>, que es donde vive el control.
const ADMITE_AUTO = ADMITE_DEBITO_AUTOMATICO

const PLATAFORMAS = [
  'Brubank', 'Naranja X', 'Mercado Pago', 'MODO',
  'Banco Nación', 'Banco Galicia', 'Banco Santander',
  'BBVA', 'Uala', 'Personal Pay', 'otro',
]

export default function ModalEditarComprobante({ comprobante, onClose, onSaved }) {
  const { hogar }      = useHogar()
  // v2.661.0: quién es el titular de una cuenta. En una transferencia interna
  // el emisor/receptor que escribe la app es la PERSONA, no la cuenta.
  // ⚠️ Va DESPUÉS de `useHogar()`: arriba, `hogar` todavía no está declarada.
  const duenoDe = (cta) => (cta?.propietario
    ? hogar?.miembrosInfo?.[cta.propietario]?.nombre : '') || ''
  const { cuentas, aplicarComprobante, revertirComprobante, esInterno } = useCuentas()
  const { confirmarEdicion } = useCierres()
  const { servicios } = useServicios()
  const categoriasCtx = useCategorias()?.categorias || []   // v2.930.0: si la categoría lleva ocasión
  // v2.172.0: si el movimiento está imputado a otro mes, `fecha` guarda el mes de
  // imputación y la fecha verdadera vive en fecha_real/fecha_cobro. En el editor
  // mostramos SIEMPRE la fecha real (es la que el usuario reconoce) y el mes de
  // imputación se maneja con su propio selector.
  // v2.204.0: las retenciones viejas no guardaron la base. Se recupera del
  // movimiento que las originó, así se puede corregir el porcentaje igual.
  const dirComp = useDirectorio()?.comprobantes || []
  const [form, setForm] = useState(() => {
    const f = { ...comprobante, fecha: fechaReal(comprobante) }
    if (f.retencion_iibb && !(Number(f.retencion_base) > 0) && f.comprobante_origen_id) {
      const origen = dirComp.find(c => c.id === f.comprobante_origen_id)
      if (origen) {
        f.retencion_base = Number(origen.monto) || 0
        if (!f.retencion_pct && f.retencion_base > 0) {
          f.retencion_pct = Math.round((Number(f.monto) || 0) / f.retencion_base * 100000000) / 1000000
        }
      }
    }
    return f
  })
  const [mesImputado, setMesImputado] = useState(comprobante.imputado_a_mes || null)
  // v2.970.0: un traspaso entre cuentas propias se imputa como movimiento, no como adelanto ni gasto
  const esTraspasoImputable = !!comprobante.interna && /^transferencia_/.test(comprobante.tipo || '')
    && !!(comprobante.cambio_id || (comprobante.cuenta_origen_id && comprobante.cuenta_destino_id))
  const esIngresoImputable = comprobante.tipo === 'transferencia_recibida' && !esTraspasoImputable
  const puedeImputar = comprobante.tipo !== 'pago_tarjeta'
  const [tiposPersonalizados, guardarTiposPersonalizados] = useTiposPersonalizados()
  const [creandoTipo, setCreandoTipo] = useState(false)
  const [nuevoTipoNombre, setNuevoTipoNombre] = useState('')
  const [nuevoTipoIcono,  setNuevoTipoIcono ] = useState('🔁')
  const [saving, setSaving] = useState(false)
  const [verOtrosTipos, setVerOtrosTipos] = useState(false)   // v2.214.0
  const [verAmbasCuentas, setVerAmbasCuentas] = useState(false) // v2.214.0
  // v2.662.0: "Partes" y "Datos bancarios" eran dos plegables sueltos; ahora
  // viven adentro de UNO solo, "Más datos", con lo que se usa de vez en cuando.
  const [verMas, setVerMas] = useState(false)
  const [error,  setError ] = useState(null)

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])
  // Fix mobile: bloquear el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])


  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []
  // v2.662.0: la tapa de "Más datos" dice qué hay adentro (ver `utils/masDatos.js`)
  const resumenMasDatos = resumenDeMasDatos(form, {
    original: comprobante?.creadoPor, servicios, miembros })
  // v2.767.0: de quién es y el servicio ya están a la vista: la tapa dice el resto
  const resumenComprobante = resumenMasDatos.filter(t => !t.startsWith('👤') && !t.startsWith('📅'))

  // v2.214.0: los movimientos anotados con un tipo hecho a mano tipo "Debito
  // automatico" — antes era la única forma de registrarlo
  const esRecibidaEdit = form.tipo === 'transferencia_recibida'
  const esEnviadaEdit  = form.tipo === 'transferencia_enviada'

  // ─── v2.572.0: ¿la contraparte es una cuenta mía o alguien de afuera? ───
  //
  // ⚠️ Vive en un estado APARTE, no adentro de `form`: `form` es lo que se
  // guarda en Firestore y un campo de interfaz ahí se escribe en la base para
  // siempre. Solo hace falta para el rato entre "dije que va a una cuenta mía" y
  // "elegí cuál" — el resto del tiempo la respuesta sale del dato.
  const [pidiendoCuentaPropia, setPidiendoCuentaPropia] = useState(null)

  // ─── v2.579.0: LA CLASIFICACIÓN, POR UN SOLO LUGAR ───
  // La misma cadena que usa la carga manual. `excluirId` es lo que impide que
  // el movimiento se use a sí mismo como historial al editarlo.
  const clasificacion = useMemo(
    () => clasificarMovimiento(
      { ...comprobante, ...form, receptor: form.receptor || comprobante?.receptor },
      { comprobantes: dirComp, excluirId: comprobante?.id, memoriaFinalidad: hogar?.memoriaFinalidad }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form.concepto, form.receptor, form.categoria, form.monto, form.tipo,
     form.debito_automatico, form.interna, dirComp, comprobante, hogar?.memoriaFinalidad])

  const esAutoViejo = form.tipo === 'otro'
    && /d[eé]bito\s*autom/i.test(String(form.tipo_personalizado || ''))

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))
  // v2.962.0: 💱 una compra/venta de moneda edita los dos lados y el precio
  const ladosCambio = useMemo(() => ladosDelCambio(comprobante), [comprobante])
  // el concepto automático se rehace; uno que tocaste en esta edición, no
  const delCambio = (f) => {
    const { concepto, ...r } = camposDelCambio(f, ladosCambio, montosDelCambio(f, ladosCambio))
    return concepto && f.concepto === comprobante.concepto ? { ...r, concepto } : r
  }

  // Handler especial para "Cargado por": actualiza creadoPor + creadoPorInfo
  const handleCambiarCreador = (e) => {
    const uid = e.target.value
    const miembro = miembros.find(m => m.uid === uid)
    if (!miembro) return
    setForm(f => ({
      ...f,
      creadoPor: uid,
      creadoPorInfo: {
        nombre:   miembro.nombre,
        email:    miembro.email,
        photoURL: miembro.photoURL || null,
      },
    }))
  }

  const handleSave = async () => {
    if (!form.monto || isNaN(Number(form.monto))) { setError('Monto inválido'); return }
    if (!form.fecha) { setError('Fecha obligatoria'); return }
    // v2.172.0: el mes al que va el movimiento es el imputado (si hay) o el de
    // la fecha real. Se chequea ESE mes contra los cierres, no la fecha real.
    const mesDestino = mesImputado || String(form.fecha || '').slice(0, 7)
    // v2.100.0: avisar si el mes (viejo o nuevo) está cerrado — una sola vez por mes
    const mesesAfectados = [...new Set([String(comprobante.fecha || '').slice(0, 7), mesDestino].filter(Boolean))]
    for (const m of mesesAfectados) { if (!confirmarEdicion(m)) return }
    setSaving(true)
    setError(null)
    try {
      const { id, hogarId, creadoEn, ...datos } = form
      const datosFinal = {
        ...datos,
        monto: Number(form.monto),
        cuotas: esTarjeta(form.tipo) ? Number(form.cuotas) || 1 : null,
        // v2.265.0: nunca más cuotas pagadas que cuotas del plan
        cuotas_pagas: esTarjeta(form.tipo)
          ? Math.min(Math.max(Number(form.cuotas_pagas) || 0, 0), Number(form.cuotas) || 1)
          : null,
        // v2.204.0: el % corregido va como número, y el concepto se reescribe
        // para que el detalle no siga diciendo la alícuota vieja
        ...(form.retencion_iibb ? (() => {
          const base = Number(form.retencion_base) || 0
          const pct = base > 0
            ? Math.round((Number(form.monto) || 0) / base * 100000000) / 1000000
            : (Number(form.retencion_pct) || null)
          return {
            retencion_pct: pct,
            retencion_base: base || null,
            ...(base > 0 ? {
              concepto: `Retención IIBB ${pct}% sobre ${base}`
                + (String(comprobante.concepto || '').includes('interna') ? ' (transferencia interna)' : ''),
            } : {}),
          }
        })() : {}),
        cuenta_origen_id:  form.cuenta_origen_id  || null,
        cuenta_destino_id: form.cuenta_destino_id || null,
        ...(ladosCambio ? delCambio(form) : {}),
      }
      // v2.150.0: el efectivo no lleva datos bancarios — se limpian, igual que
      // en la carga (evita arrastrar alias/CBU si el tipo se cambió a efectivo)
      if (esEfectivo(form.tipo)) {
        Object.assign(datosFinal, {
          alias_emisor: '', alias_receptor: '',
          banco_origen: '', banco_destino: '',
          cbu_origen: '',   cbu_destino: '',
          cuit_cuil_origen: '', cuit_cuil_destino: '',
          numero_transaccion: '',
        })
      }
      datosFinal.interna = esInterno(datosFinal)
      // v2.930.0: 🍽️ cambiar a una categoría sin ocasión la suelta (null: el update no borra claves)
      if ('ocasion' in datosFinal && datosFinal.ocasion && !llevaOcasion(datosFinal, categoriasCtx)) datosFinal.ocasion = null

      // v2.172.0: aplicar o quitar la imputación a otro mes. `form.fecha` es la
      // fecha REAL; si hay mes imputado, `fecha` pasa a ser ese mes y la real se
      // guarda aparte. Si se sacó, el movimiento vuelve al mes en que pasó.
      const conImputacion = mesImputado
        ? aplicarImputacion(datosFinal, mesImputado, {
            esIngreso: esIngresoImputable,
            traspaso: esTraspasoImputable,
            fecha: form.fecha,
            // el concepto ya trae la leyenda de una imputación anterior: la
            // sacamos para no encadenarlas al reeditar
            concepto: String(datosFinal.concepto || '').split(/ · (?:Adelanto cobrado|Gastado|Movido) el /)[0],
          })
        : quitarImputacion(datosFinal, form.fecha)

      // Revertir el impacto del comprobante viejo y aplicar el nuevo
      await revertirComprobante(comprobante)
      // v2.869.0: si es parte de un ticket, el service lleva lo del pago a las otras partes
      await actualizarComprobante(comprobante.id, conImputacion)
      await aplicarComprobante({ ...conImputacion, id: comprobante.id })

      onSaved({ ...form, ...conImputacion })
      onClose()
    } catch (err) {
      console.error(err)
      // v2.205.0: el mensaje real. "Error al guardar" a secas no dejaba saber
      // si fue un permiso, un campo inválido o la conexión.
      setError(`No pude guardar: ${err?.message || err}`)
      setSaving(false)
    }
  }

  // v2.150.0: en efectivo no hay bancos, alias ni CBU — el modal se simplifica
  const efectivo = esEfectivo(form.tipo)

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto animate-slide-up" style={{ maxHeight: '90dvh' }}>
        {/* v2.150.0: header con color esmeralda cuando es efectivo */}
        <div className={`sticky top-0 border-b px-5 py-4 flex items-center justify-between z-10 ${
          efectivo ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 border-emerald-600 text-white' : 'bg-white border-gray-100'
        }`}>
          <div>
            <p className={`text-aux ${efectivo ? 'text-white/80' : 'text-gray-500'}`}>
              {efectivo ? '💵 Editando un movimiento en efectivo' : '✏️ Editando'}
            </p>
            {/* v2.662.0: el título dice CUÁL movimiento es. "Modificar datos"
                era igual para todos: abierto desde una lista, no quedaba claro
                qué se estaba tocando. */}
            <h3 className={`text-titulo font-semibold mt-0.5 truncate max-w-[16rem] sm:max-w-md ${efectivo ? 'text-white' : 'text-gray-900'}`}>
              {(comprobante?.tipo === 'transferencia_recibida' ? comprobante?.emisor : comprobante?.receptor)
                || comprobante?.concepto || 'Movimiento'}
              {' · '}{formatMonto(Number(comprobante?.monto) || 0, comprobante?.moneda || 'ARS')}
            </h3>
            {/* v2.869.0: es una parte de un ticket */}
            {comprobante?.division_id && (
              <p className={`text-nota mt-0.5 ${efectivo ? 'text-white/90' : 'text-blue-700'}`} data-editando-parte>
                🧾 Parte {comprobante.division_parte || '?'} de {comprobante.division_partes || '?'} de un ticket:
                fecha, cuenta, medio y comercio se cambian en todas las partes.
              </p>
            )}
          </div>
          <button onClick={onClose} className={`p-2 rounded-lg ${
            efectivo ? 'text-white/80 hover:text-white hover:bg-white/15' : 'text-gray-500 hover:text-gray-600 hover:bg-gray-100'
          }`}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-5 bg-gray-50">
          {/* ═══ v2.662.0: EL MISMO ORDEN QUE LA CARGA ═══
              "Cuando aprieto el botón editar, que sea un poco más claro y
              simplificado."
              Estaba todo bajo "Información principal", en un orden que no era
              el de ningún lado: la CUENTA —que es lo que más se corrige, y fue
              justo el defecto de la v2.661.0— quedaba al fondo, detrás de
              catorce campos. Ahora va el orden que se eligió para la carga en
              la v2.635.0: qué pasó → cuánto y cuándo → de qué cuenta → con
              quién y qué → para qué. Y lo que se usa de vez en cuando va
              plegado en "Más datos", diciendo desde afuera qué tiene adentro. */}

          {/* ── 1 · Qué pasó ── */}
          <div className="space-y-3">
            <h4 className="text-aux font-semibold text-gray-500 uppercase tracking-wide">¿Qué pasó?</h4>
              {/* ═══ v2.574.0: LOS MISMOS DOS PASOS QUE LA CARGA MANUAL ═══
                  Antes eran seis botones en una fila: Débito · Crédito · QR ·
                  Efectivo · Envié · Recibí. El problema no era estético: esa
                  fila MEZCLA DOS PREGUNTAS. Los primeros cuatro son
                  instrumentos y los últimos dos son direcciones, puestos uno al
                  lado del otro como si fueran alternativas entre sí — y por eso
                  "Envié" y "Débito" parecían excluyentes cuando un débito
                  también sale.
                  Ahora se pregunta como en la carga manual, con los MISMOS
                  componentes: primero para qué lado fue la plata, después por
                  dónde. Y lo raro —personalizados, rendimiento— sigue abajo,
                  detrás de "otro tipo": está, pero no estorba.
                  ⚠️ El escape de "otro tipo" NO se toca. Es lo que garantiza que
                  ningún movimiento viejo quede sin poder editarse por no entrar
                  en estas dos preguntas. */}
              <div className="col-span-2 space-y-3">
                <SelectorDireccion
                  value={direccionDelTipo(form.rendimiento ? null : form.tipo)}
                  onChange={(d) => setForm(f => {
                    // ⚠️ v2.575.0: cambiar la dirección MUEVE LA CUENTA DE LADO.
                    // En un egreso la cuenta del hogar es el origen; en un
                    // ingreso es el destino. Sin esto el movimiento queda
                    // colgado del lado que `impactoEnCuenta` no lee: se ve en
                    // Movimientos, no aparece en la cuenta y no mueve el saldo.
                    if (direccionDelTipo(f.tipo) === d) return f
                    return { ...f, tipo: TIPO_POR_DEFECTO[d],
                             rendimiento: false, tipo_personalizado: '',
                             ...camposAlDarVueltaLaDireccion(f) }
                  })} />

                {direccionDelTipo(form.tipo) && !form.rendimiento && (
                  <SelectorMedio
                    direccion={direccionDelTipo(form.tipo)}
                    medios={MEDIOS_POR_DIRECCION[direccionDelTipo(form.tipo)] || []}
                    value={form.tipo}
                    onChange={(t) => setForm(f => ({
                      ...f, tipo: t, rendimiento: false, tipo_personalizado: '',
                    }))} />
                )}

                {/* Un tipo personalizado no tiene dirección propia, así que los
                    dos botones de arriba quedan apagados. Decirlo es mejor que
                    dejar al usuario pensando que no anda. */}
                {!direccionDelTipo(form.tipo) && !form.rendimiento && (
                  <p className="text-aux text-gray-600 leading-relaxed">
                    Este movimiento usa un tipo propio
                    {form.tipo_personalizado ? <> (<strong>{form.tipo_personalizado}</strong>)</> : ''},
                    que no es ni un ingreso ni un egreso fijo. Elegí uno de los dos de arriba para
                    convertirlo, o dejalo como está.
                  </p>
                )}

                {/* v2.214.0: el mismo desdoble que al pagar — ¿lo pagaste vos o
                    te lo debitaron? Reemplaza los tipos personalizados que había
                    que inventarse para anotar un débito automático. */}
                {ADMITE_AUTO.includes(form.tipo) && !form.rendimiento && (
                  <div className="mt-2">
                    <ComoSePaga value={form.debito_automatico === true}
                                onChange={(v) => setForm(f => ({ ...f, debito_automatico: v }))}
                                sugerido={sugerirDebitoAutomatico({
                                  comercio: form.receptor || comprobante?.receptor,
                                  concepto: form.concepto,
                                  comprobantes: dirComp, excluirId: comprobante?.id,
                                })} />
                  </div>
                )}

                {/* v2.214.0: los movimientos viejos anotados con un tipo hecho a
                    mano ("Debito automatico") se pasan al marcador de arriba de
                    un toque, y dejan de ser un tipo suelto más. */}
                {esAutoViejo && (
                  <div className="mt-2 p-2.5 rounded-xl border border-teal-200 bg-teal-50">
                    <p className="text-aux text-teal-900 leading-relaxed">
                      Este movimiento usa el tipo <strong>"{form.tipo_personalizado}"</strong>, que te
                      habías creado a mano. Ahora el débito automático es una marca del pago.
                    </p>
                    <button type="button"
                            onClick={() => setForm(f => ({
                              ...f, tipo: 'pago_debito', tipo_personalizado: '',
                              debito_automatico: true, rendimiento: false,
                            }))}
                            className="mt-1.5 px-2.5 py-2 rounded-lg bg-teal-600 text-white text-aux font-semibold hover:bg-teal-700">
                      🔄 Pasarlo a débito automático
                    </button>
                  </div>
                )}

                <button type="button" onClick={() => setVerOtrosTipos(v => !v)}
                        className="mt-2 text-aux font-semibold text-gray-500 hover:text-brand-600">
                  {verOtrosTipos ? '▲ Ocultar los otros tipos' : '⋯ Otro tipo (personalizados, rendimiento)'}
                </button>

                <div className={`flex flex-wrap gap-1.5 mt-2 ${verOtrosTipos ? '' : 'hidden'}`}>
                  <button type="button"
                          onClick={() => setForm(f => ({ ...f, tipo: 'otro', tipo_personalizado: '', rendimiento: false }))}
                          className={`px-2.5 py-2 rounded-lg text-aux font-medium transition-colors ${
                            form.tipo === 'otro' && !form.tipo_personalizado && !form.rendimiento
                              ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}>
                    Otro
                  </button>
                  {tiposPersonalizados.map(tp => {
                    const activo = form.tipo === 'otro' && form.tipo_personalizado === tp.nombre && !form.rendimiento
                    return (
                      <button key={tp.nombre} type="button"
                              onClick={() => setForm(f => ({
                                ...f,
                                tipo: 'otro',
                                tipo_personalizado: tp.nombre,
                                rendimiento: false,
                              }))}
                              className={`px-2.5 py-2 rounded-lg text-aux font-medium transition-colors ${
                                activo ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                              }`}
                              title="Tipo personalizado">
                        {tp.icono} {tp.nombre}
                      </button>
                    )
                  })}
                  <button type="button"
                          onClick={() => setCreandoTipo(v => !v)}
                          className="px-2.5 py-2 rounded-lg text-aux font-medium border border-dashed border-gray-300 text-gray-500 hover:border-brand-400 hover:text-brand-600 transition-colors">
                    ➕ Nuevo tipo
                  </button>
                  <button type="button"
                          onClick={() => setForm(f => ({
                            ...f,
                            tipo: 'otro',
                            tipo_personalizado: 'Rendimiento',
                            rendimiento: true,
                            interna: true,
                          }))}
                          className={`px-2.5 py-2 rounded-lg text-aux font-medium transition-colors ${
                            form.rendimiento
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                          title="Marca este movimiento como rendimiento de la cuenta (suma al saldo, no cuenta como ingreso externo)">
                    💰 Rendimiento
                  </button>
                  {creandoTipo && (
                    <div className="w-full mt-2 p-3 bg-gray-50 rounded-xl space-y-2">
                      <input type="text" className="input text-aux"
                             value={nuevoTipoNombre} onChange={(e) => setNuevoTipoNombre(e.target.value)}
                             placeholder="Nombre del tipo (ej: Débito automático)" />
                      <div className="grid grid-cols-10 gap-1">
                        {['🔁','⚡','💰','💸','💵','💳','🏦','🧾','📄','📅','🎓','⛽','🍕','🏋️','✈️','🐕','💊','🎬','🎵','⭐'].map(em => (
                          <button key={em} type="button" onClick={() => setNuevoTipoIcono(em)}
                                  className={`aspect-square text-titulo rounded-lg transition-colors ${
                                    nuevoTipoIcono === em ? 'bg-brand-600 shadow-md' : 'bg-white hover:bg-gray-100'
                                  }`}>{em}</button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setCreandoTipo(false); setNuevoTipoNombre('') }}
                                className="btn-secondary text-aux flex-1 justify-center">Cancelar</button>
                        <button type="button" disabled={!nuevoTipoNombre.trim()}
                                onClick={() => {
                                  const nombre = nuevoTipoNombre.trim()
                                  if (!nombre || tiposPersonalizados.some(t => t.nombre === nombre)) return
                                  guardarTiposPersonalizados([...tiposPersonalizados, { nombre, icono: nuevoTipoIcono }])
                                  setForm(f => ({ ...f, tipo: 'otro', tipo_personalizado: nombre, rendimiento: false }))
                                  setCreandoTipo(false); setNuevoTipoNombre('')
                                }}
                                className="btn-primary text-aux flex-1 justify-center">Crear y usar</button>
                      </div>
                    </div>
                  )}
                </div>
                {form.rendimiento && (
                  <p className="text-aux text-emerald-600 mt-1">
                    ✓ Marcado como rendimiento: suma al saldo de la cuenta destino y se contabiliza en la sección de rendimientos. No hace falta marcar nada más.
                  </p>
                )}
              </div>
          </div>

          {/* ── 2 · Cuánto y cuándo ──
              v2.668.0: cada paso es un tile de color, el MISMO de la carga
              (`claseTile`): verde la plata, azul la cuenta, violeta con quién. */}
          <div className={claseTile('emerald')}>
            <h4 className={claseTituloTile('emerald')}>💵 Cuánto y 📅 cuándo</h4>
            <div className="grid grid-cols-2 gap-3">
              {ladosCambio ? (
                <CambioDeMoneda form={form} lados={ladosCambio}
                                onCambiar={(v) => setForm(f => ({ ...f, ...v }))} />
              ) : (
              <div>
                <label className="label">Monto *</label>
                <input type="number" step="0.01" min="0" className="input"
                  value={form.monto || ''} onChange={set('monto')} />
              </div>
              )}
              {/* ─── v2.204.0: corregir la retención de IIBB ───
                  El banco no siempre retiene la alícuota que tenés configurada:
                  SIRCREB varía por jurisdicción y a veces te cobran más. Acá se
                  corrige el %, y el monto se recalcula sobre la transferencia
                  que la originó (o al revés: ponés el monto real y te dice qué
                  porcentaje te cobraron). */}
              {form.retencion_iibb && (() => {
                const base = Number(form.retencion_base) || 0
                const monto = Number(form.monto) || 0
                const pctReal = base > 0 ? (monto / base) * 100 : null
                const pctOriginal = Number(comprobante.retencion_pct) || null
                const setPct = (v) => {
                  const p = Number(v)
                  setForm(f => ({
                    ...f,
                    retencion_pct: v,
                    ...(base > 0 && Number.isFinite(p)
                      ? { monto: String(Math.round(base * p) / 100) } : {}),
                  }))
                }
                return (
                  <div className="col-span-2 p-3 rounded-xl border border-amber-300 bg-amber-50">
                    <p className="text-aux font-semibold text-amber-900">🧾 Retención de IIBB</p>
                    {base > 0 ? (
                      <>
                        <p className="text-aux text-amber-700 mt-0.5">
                          Sobre una transferencia de <strong>{formatMonto(base, form.moneda || 'ARS')}</strong>
                        </p>
                        <div className="grid grid-cols-2 gap-2 mt-2">
                          <div>
                            <label className="label">% retenido</label>
                            <input type="number" step="0.0001" min="0" inputMode="decimal"
                                   className="input font-semibold"
                                   value={form.retencion_pct ?? ''}
                                   onChange={(e) => setPct(e.target.value)} />
                          </div>
                          <div>
                            <label className="label">Te retuvieron</label>
                            <input type="number" step="0.01" min="0" inputMode="decimal"
                                   className="input font-semibold"
                                   value={form.monto || ''}
                                   onChange={(e) => setForm(f => ({
                                     ...f,
                                     monto: e.target.value,
                                     retencion_pct: base > 0
                                       ? String(Math.round((Number(e.target.value) || 0) / base * 100000000) / 1000000)
                                       : f.retencion_pct,
                                   }))} />
                          </div>
                        </div>
                        <p className="text-aux text-amber-800 mt-1.5">
                          Cambiás uno y el otro se ajusta solo.
                          {pctReal !== null && (
                            <> Ahora estás en <strong>{pctReal.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}%</strong></>
                          )}
                          {pctOriginal && Math.abs((pctReal || 0) - pctOriginal) > 0.001 && (
                            <span className="block text-amber-700">
                              Se había cargado con {pctOriginal}% ({formatMonto(Math.round(base * pctOriginal) / 100, form.moneda || 'ARS')})
                            </span>
                          )}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {[2.5, 3, 5].map(p => (
                            <button key={p} type="button" onClick={() => setPct(String(p))}
                                    className="px-2 py-1.5 rounded-lg text-aux font-semibold bg-white border border-amber-200 text-amber-800 hover:border-amber-500">
                              {p}% = {formatMonto(Math.round(base * p) / 100, form.moneda || 'ARS')}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-aux text-amber-700 mt-0.5 leading-relaxed">
                        Esta retención se cargó antes de que guardáramos la base, así que no
                        puedo calcular el porcentaje. Corregí el monto a mano arriba.
                      </p>
                    )}
                  </div>
                )
              })()}

              <div>
                <label className="label">Moneda</label>
                <select className="input" value={form.moneda || 'ARS'} onChange={set('moneda')}>
                  <option value="ARS">ARS — Pesos</option>
                  <option value="USD">USD — Dólares</option>
                  <option value="EUR">EUR — Euros</option>
                </select>
              </div>
              {esTarjeta(form.tipo) && (
                <div className="col-span-2">
                  <label className="label">Cantidad de cuotas</label>
                  <div className="flex items-center gap-2">
                    <input type="number" min="1" max="60" step="1" className="input w-24"
                           value={form.cuotas || 1} onChange={set('cuotas')} />
                    {calcularCuota(form.monto, form.cuotas) && (
                      <span className="text-aux text-gray-500">
                        = {form.cuotas} × {formatMonto(calcularCuota(form.monto, form.cuotas).montoPorCuota, form.moneda || 'ARS')}
                      </span>
                    )}
                  </div>
                  {/* v2.265.0: cuotas que ya fueron pagadas al contratar el plan y
                      que por lo tanto no van a caer en ningún resumen futuro. Es el
                      caso del Pago FLEX de Naranja: el pago inicial es la cuota 1. */}
                  {(Number(form.cuotas) || 1) > 1 && (
                    <div className="mt-2">
                      <label className="label">Cuotas ya pagadas al contratarlo</label>
                      <div className="flex items-center gap-2">
                        <input type="number" min="0" max={Number(form.cuotas) || 1} step="1" className="input w-24"
                               value={form.cuotas_pagas ?? 0} onChange={set('cuotas_pagas')} />
                        <span className="text-aux text-gray-500">
                          quedan {Math.max((Number(form.cuotas) || 1) - (Number(form.cuotas_pagas) || 0), 0)} por delante
                        </span>
                      </div>
                      <p className="text-aux text-gray-500 mt-1 leading-relaxed">
                        Dejalo en 0 salvo que el plan haya arrancado con cuotas saldadas. En el Pago FLEX
                        de Naranja va 1: la primera cuota se paga al contratarlo, así que un plan en 9
                        compromete 8 resúmenes y no 9.
                      </p>
                    </div>
                  )}
                </div>
              )}
              <div>
                {/* v2.172.0: esta es la fecha en que PASÓ de verdad. Si el
                    movimiento está imputado a otro mes, se aclara abajo. */}
                <label className="label">Fecha *</label>
                <input type="date" className="input" value={form.fecha || ''} onChange={set('fecha')} />
              </div>
              <div>
                <label className="label">Hora</label>
                <input type="time" className="input" value={form.hora || ''} onChange={set('hora')} />
              </div>
            </div>

            {/* v2.172.0: faltaba acá — al editar un movimiento imputado no había
                forma de mandarlo de nuevo al otro mes, ni de sacarle la imputación */}
            {puedeImputar && (
              <SelectorMesImputacion valor={mesImputado} onCambio={setMesImputado}
                                     fecha={form.fecha} esIngreso={esIngresoImputable}
                                     traspaso={esTraspasoImputable}
                                     monto={form.monto} excluirId={comprobante?.id} />
            )}
            <AvisoControlCuenta cuentaIds={[form.cuenta_origen_id, form.cuenta_destino_id, comprobante?.cuenta_origen_id, comprobante?.cuenta_destino_id]}
                                fecha={form.fecha} hora={form.hora} original={comprobante} />
          </div>

          {/* ── 3 · De qué cuenta (subió del fondo: es lo que más se corrige) ── */}
          {/* Partes */}
          {efectivo ? (
            /* v2.150.0: efectivo — una sola cuenta (la caja) y nada bancario */
            <div>
              <div className={claseTile('blue')}>
                <p className={claseTituloTile('blue')}>💵 Efectivo</p>
                <SelectorCuenta label="¿De qué caja salió la plata?" value={form.cuenta_origen_id}
                                onChange={(v) => setForm(f => ({ ...f, cuenta_origen_id: v }))}
                                tiposCompatibles={['efectivo']}
                                placeholder="— Sin cuenta —" />
              </div>
            </div>
          ) : (
          /* v2.214.0: la cuenta que corresponde al tipo, con el rotulo que usa
             la carga ("Pague con debito de", "Recibi en"). Antes salian siempre
             las dos --"Cuenta origen" y "Cuenta destino"-- aunque el movimiento
             usara una sola: la mitad del cuadro pedia un dato que no existe. */
          <div className={claseTile('blue')}>
            <div className="flex items-center justify-between gap-2">
              <h4 className={claseTituloTile('blue')}>
                🏦 {esRecibidaEdit ? 'A dónde entró' : 'De dónde salió'}
              </h4>
              <button type="button" onClick={() => setVerAmbasCuentas(v => !v)}
                      className="text-aux font-semibold text-gray-500 hover:text-brand-600">
                {verAmbasCuentas ? '▲ Una sola cuenta' : '⚙️ Ver las dos cuentas'}
              </button>
            </div>
            {/* ⚠️ v2.572.0: LA PREGUNTA QUE NO ESTABA.
                Un movimiento es "interno" cuando las DOS puntas son cuentas del
                hogar, y eso se deduce solo (`esInterno`). El problema era que
                para sacarlo de interno había que adivinar que se borra la cuenta
                de la contraparte, con un rótulo que solo decía "(si es
                interna)". Acá la decisión se toma de frente, y se dice qué
                cambia: un movimiento interno NO cuenta como gasto del hogar.
                ⚠️ Los botones NO escriben ninguna bandera: mueven la cuenta, que
                es de donde sale el dato. Dos fuentes de verdad para lo mismo
                terminan diciendo cosas distintas. */}
            {(esEnviadaEdit || esRecibidaEdit) && (() => {
              const lado = ladoDeLaContraparte(form.tipo)
              const campoId = lado === 'origen' ? 'cuenta_origen_id' : 'cuenta_destino_id'
              // Propia = ya hay cuenta elegida, o la pediste y todavía no elegiste.
              const propia = !!form[campoId] || pidiendoCuentaPropia === true
              return (
                <div className="rounded-xl bg-gray-50 p-3 ring-1 ring-gray-200">
                  <p className="text-aux font-semibold text-gray-700">
                    {esRecibidaEdit ? '¿De dónde vino la plata?' : '¿A dónde fue la plata?'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <button type="button"
                            onClick={() => setPidiendoCuentaPropia(true)}
                            className={`px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                              propia ? 'bg-blue-600 text-white'
                                     : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50'}`}>
                      🏠 {esRecibidaEdit ? 'De otra cuenta mía' : 'A otra cuenta mía'}
                    </button>
                    <button type="button"
                            onClick={() => {
                              setPidiendoCuentaPropia(false)
                              setForm(f => ({ ...f,
                                ...camposAlSalirDelHogar(f, cuentas.find(x => x.id === f[campoId]) || null) }))
                            }}
                            className={`px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                              !propia ? 'bg-brand-600 text-white'
                                      : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50'}`}>
                      🌍 {esRecibidaEdit ? 'De alguien de afuera' : 'A alguien de afuera'}
                    </button>
                  </div>
                  <p className="text-nota text-gray-600 leading-relaxed mt-2">
                    {propia
                      ? <>🔄 Es plata que <strong>cambió de lugar</strong> adentro del hogar:
                          no cuenta como {esRecibidaEdit ? 'ingreso' : 'gasto'} y no aparece en los
                          totales del mes.</>
                      : <>💸 Es plata que {esRecibidaEdit ? <>entró al hogar</> : <>salió del hogar</>}:
                          cuenta como {esRecibidaEdit ? 'ingreso' : 'gasto'} real del mes.</>}
                  </p>
                </div>
              )
            })()}
            {/* v2.586.0: los límites de por dónde sale la plata —esta cuenta y
                su dueño— abajo del selector. Al editar va con `excluirId`: el
                monto de este movimiento ya está adentro de lo gastado del mes. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(!esRecibidaEdit || verAmbasCuentas || form.cuenta_origen_id
                || (esRecibidaEdit && pidiendoCuentaPropia === true)) && (
                <SelectorCuenta label={labelCuentaOrigen(form.tipo, { viaQr: form.via_qr })}
                                value={form.cuenta_origen_id}
                                tiposCompatibles={verAmbasCuentas ? null : tiposCuentaCompatibles(form.tipo)}
                                onChange={(v) => {
                                  // v2.529.0: antes solo completaba el emisor si
                                  // estaba VACÍO, así que una compra con tarjeta
                                  // —que siempre trae el nombre de la tarjeta—
                                  // se quedaba con el de la vieja para siempre.
                                  setForm(f => {
                                    const nueva = cuentas.find(x => x.id === v) || null
                                    const vieja = cuentas.find(x => x.id === f.cuenta_origen_id) || null
                                    return { ...f, ...camposAlCambiarCuenta(f, nueva, vieja, 'origen',
                                      { duenoViejo: duenoDe(vieja), duenoNuevo: duenoDe(nueva) }) }
                                  })
                                }}
                                placeholder="— Sin cuenta —" />
              )}
              {(esRecibidaEdit || verAmbasCuentas || form.cuenta_destino_id
                || (esEnviadaEdit && pidiendoCuentaPropia === true)) && (
                <SelectorCuenta label={esRecibidaEdit
                                  ? '¿En qué cuenta la recibiste?'
                                  : '¿A qué cuenta mía fue?'}
                                value={form.cuenta_destino_id}
                                tiposCompatibles={verAmbasCuentas ? null : ['banco', 'billetera', 'efectivo']}
                                onChange={(v) => {
                                  // ⚠️ v2.661.0: ACÁ ESTABA EL AGUJERO.
                                  //
                                  // Era `!f.receptor ? { receptor: cta.nombre }` — o sea, SOLO
                                  // si estaba vacío. Con "Ana Pérez" adentro no hacía
                                  // nada: el movimiento cambiaba de cuenta y de saldo y seguía
                                  // firmado por el dueño de antes. El origen ya usaba
                                  // `camposAlCambiarCuenta` desde la v2.529.0; el destino no.
                                  setForm(f => {
                                    const nueva = cuentas.find(x => x.id === v) || null
                                    const vieja = cuentas.find(x => x.id === f.cuenta_destino_id) || null
                                    const duenos = { duenoViejo: duenoDe(vieja), duenoNuevo: duenoDe(nueva) }
                                    const concepto = conceptoAlCambiarCuenta(f, duenos)
                                    return {
                                      ...f,
                                      ...camposAlCambiarCuenta(f, nueva, vieja, 'destino', duenos),
                                      // El renglón que se lee en la lista: sin esto el saldo
                                      // quedaba bien y la pantalla seguía nombrando al otro.
                                      ...(concepto ? { concepto } : {}),
                                    }
                                  })
                                }}
                                placeholder="— Sin cuenta —" />
              )}
            </div>
            <TopePorDondeSale cuenta={cuentas.find(c => c.id === form.cuenta_origen_id)}
                              monto={form.monto} fecha={form.fecha} mes={mesImputado || ''}
                              excluirId={comprobante?.id} />
            {form.cuenta_origen_id && form.cuenta_destino_id && esInterno({ cuenta_origen_id: form.cuenta_origen_id, cuenta_destino_id: form.cuenta_destino_id }) && (
              <div className="p-2.5 bg-blue-50 border border-blue-100 rounded-lg text-aux text-blue-700 flex items-center gap-1.5">
                🔄 <span>Transferencia interna del hogar</span>
              </div>
            )}
          </div>
          )}


          {/* ── 4 · Con quién y qué ── */}
          <div className={claseTile('brand')}>
            <h4 className={claseTituloTile('brand')}>👤 Con quién y qué</h4>
            {/* v2.68.0: comercio/contacto editable directo (antes estaba escondido) */}
            {form.tipo === 'transferencia_recibida' ? (
              <div>
                <label className="label">👤 ¿Quién te mandó? (contacto)</label>
                <input type="text" className="input" value={form.emisor || ''} onChange={set('emisor')}
                       placeholder="Nombre del contacto" />
              </div>
            ) : (
              <div>
                <label className="label">🏪 Comercio / a quién le pagaste</label>
                <input type="text" className="input" value={form.receptor || ''} onChange={set('receptor')}
                       placeholder="Nombre del comercio o contacto" />
              </div>
            )}

            {/* v2.587.0: la categoría, y abajo SU tope — el mismo orden que el
                formulario de carga manual. Recategorizar mueve los topes, y el
                de la categoría se mira mientras se elige la categoría, no al
                final de la pantalla. `excluirId`: su monto YA está adentro de
                lo gastado del mes. */}
            <PasoDelFormulario>
              <label className="label">Categoría</label>
              {/* v2.250.0: se puede crear una categoría nueva sin salir de acá */}
              <SelectCategoria value={form.categoria || ''}
                               onChange={(v) => setForm(f => ({ ...f, categoria: v }))} />
              {pideFinalidad({ ...comprobante, ...form }) && (
                <ImpactoDelGasto muestra="categoria"
                                 categoria={form.categoria} finalidad={form.finalidad || ''}
                                 monto={form.monto} excluirId={comprobante?.id}
                                 mes={mesImputado || String(form.fecha || '').slice(0, 7)}
                                 fecha={form.fecha} />
              )}
              {(form.tipo || comprobante?.tipo) === 'pago_tarjeta' && (
                <TopeUnPagoAlCargar tarjetaId={form.cuenta_origen_id ?? comprobante?.cuenta_origen_id} cuotas={form.cuotas ?? comprobante?.cuotas}
                                    monto={form.monto} fecha={form.fecha} categoria={form.categoria || ''}
                                    planZ={!!(form.plan_z ?? comprobante?.plan_z)} excluirId={comprobante?.id} />
              )}
            </PasoDelFormulario>

            {/* v2.56.0: se quitó "Notas personales"; queda solo el Concepto.
                v2.483.0: y sube de abajo de todo a acá, pegado a la finalidad:
                es lo que el foquito lee para proponer, y estaba a dos pantallas
                de distancia del selector que lo usaba. */}
            <PasoDelFormulario>
              <label className="label">💬 Concepto</label>
              <input type="text" className="input" value={form.concepto || ''} onChange={set('concepto')}
                     placeholder="¿Qué fue este movimiento?" />
            </PasoDelFormulario>

            {/* v2.767.0: de quién es y a qué servicio va, acá con el comercio.
                Vivían plegados en "Más datos" y cambian cómo se lee el
                movimiento: no eran datos "de vez en cuando". */}
            {/* ─── v2.556.0: ¿ES NUESTRO O DE OTRO? ───
                "Hago compras para otras personas, me pagan antes del
                vencimiento, pero me resta del límite." La marca no toca la
                tarjeta —el banco te lo cobra igual— pero lo saca del gasto del
                hogar: no lo consumiste vos y la plata vuelve. */}
            <PasoDelFormulario>
              <label className="label">👤 ¿De quién es este movimiento?</label>
              <DeQuienEs value={form.de_tercero === true} nombre={form.tercero || ''}
                         sugerencias={tercerosConocidos(dirComp)}
                         onChange={(v) => setForm(f => ({ ...f, ...v }))} />
            </PasoDelFormulario>
            {/* v2.116.0: vincular a un servicio recurrente (así aparece en Servicios) */}
            {servicios.length > 0 && (
              <PasoDelFormulario>
                <label className="label">📅 Servicio (opcional)</label>
                <select className="input" value={form.servicio_id || ''}
                        onChange={(e) => setForm(f => ({ ...f, servicio_id: e.target.value || null }))}>
                  <option value="">— No es un servicio —</option>
                  {servicios.filter(s => s.activo !== false).map(s => (
                    <option key={s.id} value={s.id}>{s.icono} {s.nombre}</option>
                  ))}
                </select>
                <p className="text-aux text-gray-500 mt-1">Si lo vinculás, el pago cuenta en el historial de ese servicio.</p>
              </PasoDelFormulario>
            )}

          </div>

          {/* ── 5 · Para qué (solo si el movimiento lo pide) ── */}
          {(pideFinalidad({ ...comprobante, ...form }) || pideRecurrencia({ ...comprobante, ...form })) && (
          <div className={claseTile('brand')}>
            <h4 className={claseTituloTile('brand')}>🎯 Para qué</h4>
            {/* v2.471.0: acá es donde se clasifica lo YA CARGADO. Sin esto, la
                finalidad solo existiría para lo nuevo y el número de "cuánto se
                nos fue en cosas evitables" tardaría un año en servir. */}
            {pideFinalidad({ ...comprobante, ...form }) && (
              <PasoDelFormulario>
                <label className="label">🎯 ¿Para qué fue?</label>
                <SelectorFinalidad value={form.finalidad || ''}
                                   onChange={(v) => setForm(f => ({ ...f, finalidad: v }))}
                                   sugerida={clasificacion.finalidad} />
                <ImpactoDelGasto muestra="finalidad"
                                 categoria={form.categoria} finalidad={form.finalidad || ''}
                                 monto={form.monto} excluirId={comprobante?.id}
                                 mes={mesImputado || String(form.fecha || '').slice(0, 7)}
                                 fecha={form.fecha} />
              </PasoDelFormulario>
            )}

            {/* v2.930.0: 🍽️ en qué ocasión fue (solo si la categoría la lleva) */}
            {pideFinalidad({ ...comprobante, ...form }) && (
              <ElegirOcasion categoria={form.categoria} valor={form.ocasion} mov={form}
                             onCambiar={(v) => setForm(f => ({ ...f, ocasion: v }))} />
            )}

            {/* v2.546.0: y ¿se repite? Es la tercera dimensión, independiente
                de la finalidad. Acá también se puede clasificar lo ya cargado:
                sin esto, el compromiso mensual tardaría un año en servir. */}
            {pideRecurrencia({ ...comprobante, ...form }) && (
              <PasoDelFormulario>
                <label className="label">🔄 ¿Cómo se comporta este gasto?</label>
                <SelectorRecurrencia value={form.recurrencia || ''}
                                     onChange={(v) => setForm(f => ({ ...f, recurrencia: v }))}
                                     sugerida={clasificacion.recurrencia} />
              </PasoDelFormulario>
            )}

          </div>
          )}

          {/* ── 🧾 Datos del comprobante: banco, CBU, N° de operación y quién lo
              cargó. v2.767.0: lo demás subió a "Con quién y qué". ── */}
          <div className={claseTile('gray')}>
            <button type="button" onClick={() => setVerMas(v => !v)}
                    className="w-full flex items-center justify-between gap-2 text-left">
              <span className="text-aux font-semibold text-gray-500 uppercase tracking-wide">🧾 Datos del comprobante</span>
              <span className="text-gray-500">{verMas ? '▲' : '▼'}</span>
            </button>
            {/* ⚠️ Plegado NO puede ser escondido: si adentro hay algo cargado
                —es de otro, está atado a un servicio, lo cargó otra persona—
                se dice desde afuera. Un dato que no se ve es un dato que se
                olvida que existe. */}
            {!verMas && resumenComprobante.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {resumenComprobante.map(t => (
                  <span key={t} className="badge bg-gray-100 text-gray-700 text-nota font-semibold">{t}</span>
                ))}
              </div>
            )}
            {verMas && (
            <div className="space-y-4 mt-3">

            {/* ⚠️ v2.587.0: acá estaba la sección entera de topes (v2.523.0).
                Subió partida: la barra de la categoría vive pegada al selector
                de categoría y la de la finalidad, abajo de las chapitas. El
                motivo es el mismo que la trajo a esta pantalla —recategorizar
                mueve los topes— pero mirada donde se cambia cada cosa. */}


            {/* Cargado por — solo si hay más de un miembro */}
            {miembros.length > 1 && (
              <div>
                <label className="label">Cargado por</label>
                <select className="input" value={form.creadoPor || ''} onChange={handleCambiarCreador}>
                  {miembros.map(m => (
                    <option key={m.uid} value={m.uid}>
                      {m.nombre}{m.uid === comprobante.creadoPor ? ' (original)' : ''}
                    </option>
                  ))}
                </select>
                <p className="text-aux text-gray-500 mt-1">
                  Útil si alguien cargó un movimiento del otro por error.
                </p>
              </div>
            )}
              {/* ─── v2.662.0: LAS PARTES, SIN REPETIR ───
                  "Comercio / a quién le pagaste" ES el `receptor`, y aparecía
                  arriba Y acá abajo como "Receptor": dos campos para el mismo
                  dato, y uno pisaba al otro según cuál tocabas último. Acá va
                  solo el lado que NO está arriba. Y ya no es otro plegable
                  adentro del plegable: "Más datos" alcanza. */}
              <div className="space-y-3">
                <p className="text-aux font-semibold text-gray-500">Partes involucradas</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {form.tipo === 'transferencia_recibida' ? (
                    <div>
                      <label className="label">Receptor</label>
                      <input type="text" className="input" value={form.receptor || ''} onChange={set('receptor')} />
                    </div>
                  ) : (
                    <div>
                      <label className="label">{efectivo ? '¿Quién pagó?' : 'Emisor'}</label>
                      <input type="text" className="input" value={form.emisor || ''} onChange={set('emisor')}
                             placeholder={efectivo ? 'Vos, tu pareja...' : ''} />
                    </div>
                  )}
                  {!efectivo && (<>
                    <div>
                      <label className="label">Alias del emisor</label>
                      <input type="text" className="input font-mono text-aux" value={form.alias_emisor || ''} onChange={set('alias_emisor')} />
                    </div>
                    <div>
                      <label className="label">Alias del receptor</label>
                      <input type="text" className="input font-mono text-aux" value={form.alias_receptor || ''} onChange={set('alias_receptor')} />
                    </div>
                    <div>
                      <label className="label">Banco origen</label>
                      <input type="text" className="input" value={form.banco_origen || ''} onChange={set('banco_origen')} />
                    </div>
                    <div>
                      <label className="label">Banco destino</label>
                      <input type="text" className="input" value={form.banco_destino || ''} onChange={set('banco_destino')} />
                    </div>
                  </>)}
                </div>
              </div>

              {/* Datos bancarios (v2.150.0: en efectivo no existen — se ocultan) */}
              {!efectivo && (
                <div className="space-y-3">
                  <p className="text-aux font-semibold text-gray-500">Datos bancarios</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="label">CBU / CVU</label>
                      <input type="text" className="input font-mono text-aux"
                             value={form.cbu_origen || form.cbu_destino || ''}
                             onChange={(e) => set(form.tipo === 'transferencia_enviada' ? 'cbu_destino' : 'cbu_origen')(e)} />
                    </div>
                    <div>
                      <label className="label">CUIT / CUIL</label>
                      <input type="text" className="input"
                             value={form.cuit_cuil_origen || form.cuit_cuil_destino || ''}
                             onChange={(e) => set(form.tipo === 'transferencia_enviada' ? 'cuit_cuil_destino' : 'cuit_cuil_origen')(e)} />
                    </div>
                    <div>
                      <label className="label">N° de transacción</label>
                      <input type="text" className="input" value={form.numero_transaccion || ''} onChange={set('numero_transaccion')} />
                    </div>
                  </div>
                </div>
              )}
            </div>
            )}
          </div>

          {error && <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-cuerpo text-rose-600">{error}</div>}
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-100 p-4 flex items-center gap-2">
          <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">
            Cancelar
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 justify-center">
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  )
}
