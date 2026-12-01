// src/components/Cuentas/ModalRegistrarMovimiento.jsx
// Registro rápido de un movimiento sobre una cuenta ya elegida:
// ingreso o egreso, con monto, fecha, concepto y categoría.

import { useEffect, useState, useMemo } from 'react'
import { clasificarMovimiento } from '../../utils/clasificar' // v2.579.0
import { useAuth }        from '../../context/AuthContext'
import { useHogar }       from '../../context/HogarContext'
import { useCuentas }     from '../../context/CuentasContext'
import { useCategorias }  from '../../context/CategoriasContext'
import { useDirectorio }  from '../../context/DirectorioContext'
import { guardarComprobante } from '../../services/comprobantesService'
import { formatMonto }    from '../../utils/dinero'
import { hoyISO }         from '../../utils/fechas' // v2.452.0
import Autocomplete from '../UI/Autocomplete'
import SelectCategoria from '../Categorias/SelectCategoria' // v2.266.0
import SelectorFinalidad from '../UI/SelectorFinalidad' // v2.472.0
import SelectorRecurrencia from '../UI/SelectorRecurrencia' // v2.546.0
import ComoSePaga, { admiteDebitoAutomatico } from '../UI/ComoSePaga' // v2.547.0
import ImpactoDelGasto from '../UI/ImpactoDelGasto' // v2.523.0: 📊 el impacto del gasto en sus topes, en una sola sección
import TopeUnPagoAlCargar from '../UI/TopeUnPagoAlCargar' // v2.933.0: 🎯 topes en 1 pago, al cargar
import TopePorDondeSale from '../UI/TopePorDondeSale' // v2.586.0: los límites de esta cuenta y de su dueño
import SelectorMesImputacion, { aplicarImputacion } from '../UI/SelectorMesImputacion'
import AvisoControlCuenta from '../UI/AvisoControlCuenta' // v2.980.0: ⚠️ antes del último ✅ Revisado hasta acá
import { sugerirDebitoAutomatico } from '../../utils/recurrencia' // v2.546.0 · v2.547.0
import { iconoDeCuenta } from '../../services/cuentasService' // v2.630.0
import BloqueDividirCategorias, { BotonDividirCategorias } from '../UI/BloqueDividirCategorias' // v2.887.0
import { validarDivision, partesDivisionIniciales, patasDeDivision } from '../../utils/divisionCategorias' // v2.887.0
import IdentidadDetectada from '../UI/IdentidadDetectada' // v2.898.0
import ElegirFuenteIngreso from '../UI/ElegirFuenteIngreso' // v3.35.0
import ComparacionIngreso, { ConceptosDeLaFuente } from '../UI/ComparacionIngreso' // v3.31.0: 💼 ¿subió o no? · v3.32.0: por concepto
import { asociarIdentidad, conNombreDeLaFicha } from '../../utils/identidad' // v2.898.0
import ElegirClaseIngreso from '../UI/ElegirClaseIngreso' // v2.898.0
import ElegirOcasion from '../UI/ElegirOcasion' // v2.930.0
import EventoDeLaCarga from '../Eventos/EventoDeLaCarga' // v3.9.0
import CobroEnOtraMoneda from '../UI/CobroEnOtraMoneda' // v3.16.0
import { camposCobroMoneda } from '../../utils/cobroEnOtraMoneda'
import { llevaOcasion } from '../../utils/ocasionConsumo'

// v2.290.0: `fechaInicial` es el atajo del "+" de cada banda de día. Cargar un
// movimiento que te olvidaste del martes empezaba SIEMPRE en hoy, y cambiar la
// fecha a mano era el paso que uno se olvida — y el movimiento quedaba en el
// día equivocado.
// v2.690.0: `montoInicial`, `cuotasInicial` y `conceptoInicial` los usa 🧠 Decidir
// para registrar la compra que se acaba de simular sin volver a tipearla.
export default function ModalRegistrarMovimiento({ cuenta, onClose, fechaInicial = '',
  montoInicial = '', cuotasInicial = 1, conceptoInicial = '' }) {
  const { user }        = useAuth()
  const { hogar }       = useHogar()
  const { aplicarComprobante, recargar } = useCuentas()
  const { categorias }  = useCategorias()
  const dir             = useDirectorio()
  const comprobantes    = dir?.comprobantes || []   // v2.546.0: el historial que enseña

  // v2.81.0: en la cuenta de efectivo el egreso es siempre efectivo (no se pregunta)
  const esCuentaEfectivo = cuenta.tipo === 'efectivo'
  // ⚠️ v2.527.0: ACÁ NACÍAN LOS MOVIMIENTOS QUE NO IMPACTABAN EN LA TARJETA.
  //
  // Este modal registra un movimiento de la cuenta en la que estás parado, y
  // ofrecía siempre las mismas cuatro opciones: débito, QR, transferencia,
  // efectivo. Ninguna de las cuatro es `pago_tarjeta`. O sea que parado en una
  // TARJETA DE CRÉDITO no había forma de cargar una compra bien: elegías
  // "📲 Pago QR" y quedaba un `pago_qr` con la tarjeta de origen, que resta del
  // saldo pero no entra en ningún resumen (v2.526.0).
  //
  // Con una tarjeta, las opciones son las de una tarjeta.
  const esCuentaTarjeta = cuenta.tipo === 'tarjeta_credito'
  const [modo,      setModo     ] = useState('egreso') // 'ingreso' | 'egreso'
  const [tipoEgreso, setTipoEgreso] = useState(
    esCuentaEfectivo ? 'pago_efectivo' : esCuentaTarjeta ? 'pago_tarjeta' : 'pago_debito')
  // v2.527.0: un plan de cuotas solo tiene sentido con una tarjeta de crédito
  const [cuotas, setCuotas] = useState(esCuentaTarjeta ? Math.max(1, Number(cuotasInicial) || 1) : 1)
  const [agenda,    setAgenda   ] = useState(null) // null=auto | 'contactos' | 'comercios'
  const [monto,     setMonto    ] = useState(montoInicial ? String(montoInicial) : '')
  // v2.452.0: acá decía `const hoyISO = hoyISO()`. La variable se llamaba
  // igual que la función importada, así que se tapaba a sí misma y se llamaba
  // antes de existir: "Cannot access 'hoyISO' before initialization", que
  // minificado sale como "Cannot access 'v'...". Tiraba abajo la pantalla al
  // abrir el modal. Lo dejó así mi migración de fechas de la v2.440.0.
  const hoy = hoyISO()
  const [fecha,     setFecha    ] = useState(
    /^\d{4}-\d{2}-\d{2}$/.test(fechaInicial) ? fechaInicial : hoy)
  // Si el movimiento es de otro día, la hora de AHORA no significa nada: mejor
  // dejarla vacía a que diga que compraste el martes a las 23:40 de hoy.
  const [hora,      setHora     ] = useState(
    fecha === hoy ? new Date().toTimeString().slice(0, 5) : '')
  const [otraParte, setOtraParte] = useState('')
  const [categoria, setCategoria] = useState('otro')
  const [concepto,  setConcepto ] = useState(conceptoInicial || '')
  const [finalidad, setFinalidad] = useState('')   // v2.472.0: ¿para qué fue?
  const [ocasion, setOcasion] = useState(null)     // v2.930.0: 🍽️ en qué ocasión
  const [cobroMoneda, setCobroMoneda] = useState(null) // v3.16.0: 💱 cobrado en otra moneda
  const [recurrencia, setRecurrencia] = useState('')   // v2.546.0: ¿se repite?
  const [debitoAuto, setDebitoAuto] = useState(false)   // v2.547.0: ¿sale solo?
  const [saving,    setSaving   ] = useState(false)
  const [error,     setError    ] = useState(null)
  // v2.163.0: imputar a otro mes — misma lógica que en Carga → Manual (v2.133/148).
  // Faltaba acá: si cargabas el movimiento desde la cuenta, no podías imputarlo.
  const [adelantoMes, setAdelantoMes] = useState(null) // 'YYYY-MM' o null
  // v2.887.0: ✂️ "fue para dos cosas", igual que en Cargar → Manual: N
  // movimientos de ESTA cuenta atados por `division_id`, cada uno con su
  // importe, su categoría y su finalidad.
  const [porCategorias, setPorCategorias] = useState(false)
  const [partesCat, setPartesCat] = useState(() => partesDivisionIniciales())
  // v2.898.0: 🪪 "¿quién es?" (la decisión es control: se guarda la relación)
  // y 💼 qué tipo de ingreso es, igual que en Cargar → Manual.
  const [identidad, setIdentidad] = useState(null)
  const [claseIngreso, setClaseIngreso] = useState('')

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])


  // ─── v2.579.0: LA CLASIFICACIÓN, POR UN SOLO LUGAR ───
  // La misma cadena que la carga manual y el editor: qué clase de movimiento
  // es, para qué fue y cómo se comporta. Antes esta pantalla combinaba los
  // motores a su manera, y eran cinco maneras distintas para el mismo gasto.
  const clasificacion = useMemo(() => clasificarMovimiento({
    tipo: tipoEgreso === 'qr_credito' ? 'pago_tarjeta' : tipoEgreso,
    receptor: otraParte, concepto, categoria, monto,
  }, { comprobantes, memoriaFinalidad: hogar?.memoriaFinalidad }), [tipoEgreso, otraParte, concepto, categoria, monto, comprobantes, hogar?.memoriaFinalidad])

  // Solo un gasto: lo que entra entra a la cuenta, no se reparte en categorías
  const divisionActiva = porCategorias && modo === 'egreso'
  const activarPorCategorias = (v) => {
    setPorCategorias(v)
    // lo ya elegido —categoría, finalidad, concepto— pasa a ser la primera parte
    if (v) setPartesCat(partesDivisionIniciales({ categoria, finalidad, concepto }))
  }

  const handleGuardar = async () => {
    setError(null)
    const m = Number(monto)
    if (!m || m <= 0) { setError('Ingresá el monto'); return }
    if (!fecha)       { setError('Ingresá la fecha'); return }
    if (divisionActiva) {
      const v = validarDivision(m, partesCat)
      if (!v.ok) {
        const moneda = cuenta.moneda || 'ARS'
        setError(v.error || (v.resto > 0
          ? `Falta repartir ${formatMonto(v.resto, moneda)} entre las partes.`
          : `Las partes se pasan por ${formatMonto(Math.abs(v.resto), moneda)}.`))
        return
      }
    }

    setSaving(true)
    try {
      const datos = modo === 'ingreso'
        ? {
            tipo:              'transferencia_recibida',
            monto:             m,
            moneda:            cuenta.moneda || 'ARS',
            fecha,
            hora,
            emisor:            otraParte || '',
            receptor:          cuenta.nombre,
            categoria,
            cuenta_destino_id: cuenta.id,
            banco_destino:     cuenta.banco || '',
            concepto,
            // v2.898.0: solo si se ELIGIÓ (lo sugerido no se guarda: votaría solo)
            ...(claseIngreso ? { clase_ingreso: claseIngreso } : {}),
          }
        : {
            // v2.527.0: 'qr_credito' es el QR cobrado con la tarjeta: se guarda
            // como `pago_tarjeta` con `via_qr` (v2.167.0), que es la forma que
            // entra en el resumen sin perder por dónde se pagó.
            tipo:              tipoEgreso === 'qr_credito' ? 'pago_tarjeta' : tipoEgreso,
            ...(esCuentaTarjeta ? { via_qr: tipoEgreso === 'qr_credito',
                                    cuotas: Math.max(Number(cuotas) || 1, 1) } : {}),
            monto:             m,
            moneda:            cuenta.moneda || 'ARS',
            fecha,
            hora,
            emisor:            cuenta.nombre,
            receptor:          otraParte || '',
            categoria,
            // v2.472.0: solo en los egresos — un ingreso no se hizo "para" nada
            ...(finalidad ? { finalidad } : {}),
            ...(recurrencia ? { recurrencia } : {}),   // v2.546.0
            // v2.930.0: solo si la categoría la lleva (cambiar la categoría no la arrastra)
            ...(llevaOcasion({ categoria, ocasion }, categorias) ? { ocasion } : {}),
            ...(debitoAuto ? { debito_automatico: true } : {}),   // v2.547.0
            // v3.16.0: 💱 el monto sigue siendo lo que salió de la cuenta
            ...(!divisionActiva ? camposCobroMoneda(cobroMoneda, cuenta.moneda || 'ARS') : {}),
            cuenta_origen_id:  cuenta.id,
            banco_origen:      cuenta.banco || '',
            concepto,
          }

      // v2.898.0: 🪪 "¿quién es?" → la relación con la identidad y, si se
      // eligió, el nombre de la ficha (el que vino queda en nombre_detectado)
      const conIdentidad = conNombreDeLaFicha({
        ...datos,
        ...(identidad?.accion === 'asociar' ? asociarIdentidad(datos, identidad) : {}),
      }, dir?.indice, identidad)
      // v2.164.0: imputación a otro mes, con la lógica compartida
      const finales = aplicarImputacion(conIdentidad, adelantoMes, {
        esIngreso: modo === 'ingreso', fecha,
      })
      let guardado = finales
      if (divisionActiva) {
        const patas = patasDeDivision(finales, partesCat)
        for (const pata of patas) await guardarComprobante(pata, hogar.id, user)
        guardado = patas[0]
      } else {
        await guardarComprobante(finales, hogar.id, user)
      }
      // v2.898.0: lo que aprende la agenda (crear la ficha, la variante…), como en Cargar
      try { await dir?.onComprobanteGuardado?.(guardado, { identidad }) }
      catch (e) { console.warn('Guardado OK, la agenda no aprendió:', e) }

      try {
        if (dir?.recargar) await dir.recargar()
        await aplicarComprobante()
        await recargar()
      } catch (e) { console.warn('Guardado OK, falló el refresco:', e) }

      onClose()
    } catch (err) {
      console.error(err)
      setError('Error al guardar el movimiento')
    } finally {
      setSaving(false)
    }
  }

  const esIngreso = modo === 'ingreso'
  // v2.898.0: el movimiento tal como lo ven las piezas compartidas
  const movParaPiezas = esIngreso
    ? { tipo: 'transferencia_recibida', emisor: otraParte, categoria, concepto,
        cuenta_destino_id: cuenta.id, clase_ingreso: claseIngreso || undefined, _identidad: identidad }
    : { tipo: tipoEgreso === 'qr_credito' ? 'pago_tarjeta' : tipoEgreso, receptor: otraParte,
        categoria, concepto, cuenta_origen_id: cuenta.id, _identidad: identidad }
  const cambiarDesdeIdentidad = (c) => {
    if ('_identidad' in c) setIdentidad(c._identidad || null)
    if (c.categoria) setCategoria(c.categoria)   // la de la ficha, solo como valor por defecto
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '92dvh' }}>
        <div className={`p-5 text-white ${esIngreso ? 'bg-gradient-to-br from-emerald-500 to-emerald-600' : 'bg-gradient-to-br from-rose-500 to-rose-600'}`}>
          <div className="flex items-center gap-2">
            <span className="text-xl">{iconoDeCuenta(cuenta)}</span>
            <h3 className="text-titulo font-semibold">{cuenta.nombre}</h3>
          </div>
          <p className="text-aux opacity-90 mt-0.5">Saldo actual: {formatMonto(cuenta.saldoActual || 0, cuenta.moneda)}</p>
        </div>

        <div className="p-5 space-y-4">
          {/* Ingreso / Egreso */}
          <div className="flex gap-1.5">
            <button onClick={() => { setModo('ingreso'); setAgenda(null); setIdentidad(null) }}
                    className={`flex-1 px-3 py-2 rounded-lg text-aux font-semibold transition-colors ${
                      esIngreso ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-500'
                    }`}>💰 Ingreso</button>
            <button onClick={() => { setModo('egreso'); setAgenda(null); setIdentidad(null) }}
                    className={`flex-1 px-3 py-2 rounded-lg text-aux font-semibold transition-colors ${
                      !esIngreso ? 'bg-rose-600 text-white' : 'bg-gray-100 text-gray-500'
                    }`}>💸 Egreso</button>
          </div>

          {/* v2.586.0: los límites de POR DÓNDE SALE la plata —esta cuenta y su
              dueño— pegados a la cuenta, que acá es el encabezado del modal.
              En un ingreso no hay nada que limitar. */}
          {!esIngreso && (
            <TopePorDondeSale cuenta={cuenta} monto={monto} fecha={fecha} mes={adelantoMes || ''} />
          )}

          <div>
            <label className="label">Monto ({cuenta.moneda || 'ARS'})</label>
            <input type="number" step="0.01" min="0" className="input font-semibold"
                   value={monto} onChange={(e) => setMonto(e.target.value)}
                   placeholder="0.00" inputMode="decimal" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Fecha</label>
              <input type="date" className="input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div>
              <label className="label">Hora</label>
              <input type="time" className="input" value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>
          {/* v2.290.0: entraste por el "+" de un día pasado — que se vea, así no
              guardás sin querer un movimiento con la fecha de otro día */}
          {fecha !== hoy && (
            <p className="text-aux text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 -mt-2">
              📅 Lo estás cargando en el <strong>{fecha.slice(8, 10)}/{fecha.slice(5, 7)}</strong>, no en hoy.
              {' '}<button type="button" onClick={() => { setFecha(hoy); setHora(new Date().toTimeString().slice(0, 5)) }}
                          className="underline font-semibold">Pasarlo a hoy</button>
            </p>
          )}

          {/* v2.164.0: el selector es compartido con los demás modales de carga */}
          <SelectorMesImputacion valor={adelantoMes} onCambio={setAdelantoMes}
                                 fecha={fecha} esIngreso={esIngreso}
                                 monto={monto}
                                 dondeEntra={cuenta.nombre} />
          <AvisoControlCuenta cuentaIds={[cuenta.id]} fecha={fecha} hora={hora} />

          {!esIngreso && esCuentaEfectivo && (
            <p className="text-aux text-gray-500 -mt-1">💵 Pago en efectivo (es la cuenta de efectivo)</p>
          )}
          {!esIngreso && !esCuentaEfectivo && (
            <div>
              <label className="label">Tipo de egreso</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(esCuentaTarjeta
                  // v2.527.0: con una tarjeta de crédito, las dos formas reales
                  // de gastar con ella. Débito y "QR a secas" no existen acá:
                  // dejaban el movimiento afuera del resumen.
                  ? [['pago_tarjeta', '🏷️ Compra con la tarjeta'],
                     ['qr_credito',   '📲 QR con la tarjeta']]
                  : [['pago_debito', '💳 Débito'],
                     ['pago_qr', '📲 Pago QR'],
                     ['transferencia_enviada', '💸 Transferencia'],
                     ['pago_efectivo', '💵 Efectivo']]
                ).map(([t, label]) => (
                  <button key={t} type="button" onClick={() => setTipoEgreso(t)}
                          className={`px-2.5 py-2 rounded-lg text-aux font-medium transition-colors ${
                            tipoEgreso === t ? 'bg-rose-600 text-white' : 'bg-gray-100 text-gray-600'
                          }`}>{label}</button>
                ))}
              </div>
              {/* v2.527.0: el plan. Sin esto toda compra entraría como 1 pago y
                  las cuotas habría que corregirlas después, una por una. */}
              {esCuentaTarjeta && (
                <div className="mt-2">
                  <label className="label" htmlFor="rm-cuotas">Cuotas</label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 3, 6, 12].map(n => (
                      <button key={n} type="button" onClick={() => setCuotas(n)}
                              className={`px-2.5 py-2 rounded-lg text-aux font-semibold transition-colors ${
                                Number(cuotas) === n ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'
                              }`}>{n === 1 ? '1 pago' : `${n}×`}</button>
                    ))}
                    <input id="rm-cuotas" type="number" min="1" max="60" inputMode="numeric"
                           className="input w-16 text-center font-semibold py-2"
                           value={cuotas} onChange={(e) => setCuotas(Number(e.target.value) || 1)} />
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            {(() => {
              const agendaEf = agenda || (esIngreso ? 'contactos' : 'comercios')
              const lista = agendaEf === 'comercios' ? (dir?.comercios || []) : (dir?.contactos || [])
              return (
                <>
                  <div className="flex items-center justify-between mb-1">
                    <label className="label mb-0">{esIngreso ? '¿Quién te envió?' : '¿A quién le pagaste?'} <span className="text-gray-500 font-normal">(opcional)</span></label>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => setAgenda('contactos')}
                              className={`px-2.5 py-2 rounded-full text-aux font-semibold transition-colors ${
                                agendaEf === 'contactos' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-500'
                              }`}>👥 Contacto</button>
                      <button type="button" onClick={() => setAgenda('comercios')}
                              className={`px-2.5 py-2 rounded-full text-aux font-semibold transition-colors ${
                                agendaEf === 'comercios' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-500'
                              }`}>🏪 Comercio</button>
                    </div>
                  </div>
                  <Autocomplete value={otraParte} onChange={setOtraParte}
                                onSelect={(item) => {
                                  setOtraParte(item.nombre)
                                  if (item.categoria && item.categoria !== 'otro' && categoria === 'otro') {
                                    setCategoria(item.categoria)
                                  }
                                }}
                                suggestions={lista}
                                placeholder={agendaEf === 'comercios' ? 'Nombre del comercio...' : 'Nombre o alias...'} />
                </>
              )
            })()}
            {/* v3.35.0: 💼 los que ya te mandaron plata (del tipo elegido abajo, si hay) */}
            {esIngreso && (
              <div className="mt-1.5">
                <ElegirFuenteIngreso mov={movParaPiezas} valor={otraParte} onElegir={setOtraParte} />
              </div>
            )}
            {/* v2.898.0: 🪪 la misma pregunta que en Cargar y en la foto */}
            <div className="mt-1.5">
              <IdentidadDetectada data={movParaPiezas} minLetras={3} onCambiar={cambiarDesdeIdentidad} />
            </div>
            {/* v3.31.0: 💼 ¿subió o no? contra lo que mandó la última vez */}
            {esIngreso && (
              <div className="mt-1.5 space-y-1.5">
                <ConceptosDeLaFuente comprobantes={comprobantes} quien={otraParte}
                                     concepto={concepto} moneda={cuenta.moneda || 'ARS'} onElegir={setConcepto} />
                <ComparacionIngreso comprobantes={comprobantes} quien={otraParte} concepto={concepto}
                                    monto={monto} fecha={adelantoMes ? `${adelantoMes}-01` : fecha} moneda={cuenta.moneda || 'ARS'}
                                    indices={hogar?.inflacionIPC || null} />
              </div>
            )}
          </div>

          {/* v2.898.0: 💼 qué tipo de ingreso es (lo sugerido se ve punteado y no se guarda) */}
          {esIngreso && (
            <div>
              <label className="label">💼 ¿Qué tipo de ingreso es?</label>
              <ElegirClaseIngreso mov={movParaPiezas} plegable onElegir={setClaseIngreso} />
            </div>
          )}

          {/* v2.887.0: ✂️ dividido, cada parte trae su categoría, su concepto y
              su finalidad: el bloque reemplaza a esos tres pasos. */}
          {divisionActiva ? (
            <BloqueDividirCategorias partes={partesCat} onPartes={setPartesCat}
                                     onCerrar={() => activarPorCategorias(false)}
                                     total={Number(monto) || 0} moneda={cuenta.moneda || 'ARS'}
                                     base={{ tipo: tipoEgreso === 'qr_credito' ? 'pago_tarjeta' : tipoEgreso,
                                             receptor: otraParte, concepto, cuenta_origen_id: cuenta.id }}
                                     mes={adelantoMes || String(fecha || '').slice(0, 7)} fecha={fecha} />
          ) : (
          <>
          <div>
            {!esIngreso && <BotonDividirCategorias onClick={() => activarPorCategorias(true)} />}
            <label className="label">Categoría</label>
            <SelectCategoria value={categoria} onChange={setCategoria} />
          </div>

          {/* v2.483.0: el concepto va ANTES de la finalidad — el foquito lo lee
              para proponer, así que preguntar "¿para qué fue?" antes de "¿qué
              fue?" deja la ayuda siempre apagada. */}
          <div>
            <label className="label">Concepto (opcional)</label>
            <input type="text" className="input" value={concepto}
                   onChange={(e) => setConcepto(e.target.value)}
                   placeholder="¿Qué fue?" />
          </div>
          </>
          )}

          {/* v2.472.0: la misma pregunta que en Carga → Manual. Si faltara acá,
              todo lo que se carga desde la cuenta quedaría sin clasificar y el
              número de "cuánto se podría haber evitado" no cerraría nunca. */}
          {modo !== 'ingreso' && !divisionActiva && (
            <div>
              <label className="label">🎯 ¿Para qué fue?</label>
              <SelectorFinalidad value={finalidad} onChange={setFinalidad}
                                 sugerida={clasificacion.finalidad} />
            </div>
          )}

          {/* v2.930.0: 🍽️ en qué ocasión fue (solo si la categoría la lleva) */}
          {modo !== 'ingreso' && !divisionActiva && (
            <ElegirOcasion categoria={categoria} valor={ocasion} onCambiar={setOcasion}
                           mov={{ concepto, hora, receptor: otraParte }} />
          )}
          {/* v3.16.0: 💱 te cobraron en dólares y la billetera lo convirtió */}
          {modo !== 'ingreso' && !divisionActiva && (
            <CobroEnOtraMoneda valor={cobroMoneda} onCambiar={setCobroMoneda} monto={Number(monto) || 0} monedaCuenta={cuenta.moneda || 'ARS'} />
          )}
          {/* v3.9.0: 🎉 ¿de un evento o proyecto? (no cambia la categoría) */}
          <EventoDeLaCarga />

          {/* v2.546.0: y ¿se repite? La otra dimensión, que no es la misma. */}
          {modo !== 'ingreso' && (
            <div>
              <label className="label">🔄 ¿Cómo se comporta este gasto?</label>
              <SelectorRecurrencia value={recurrencia} onChange={setRecurrencia}
                                   sugerida={clasificacion.recurrencia} />
            </div>
          )}

          {/* v2.547.0: y cómo se paga — la otra dimensión */}
          {modo !== 'ingreso' && admiteDebitoAutomatico({
            tipo: tipoEgreso === 'qr_credito' ? 'pago_tarjeta' : tipoEgreso }) && (
            <div>
              <label className="label">💳 ¿Cómo se paga?</label>
              <ComoSePaga value={debitoAuto} onChange={setDebitoAuto}
                          sugerido={sugerirDebitoAutomatico({
                            comercio: otraParte, concepto, comprobantes })} />
            </div>
          )}

          {/* v2.523.0: 📊 cómo queda con este gasto, en bloque y en finalidad */}
          {modo !== 'ingreso' && !divisionActiva && (
            <ImpactoDelGasto categoria={categoria} finalidad={finalidad}
                             monto={monto} mes={adelantoMes || String(fecha || '').slice(0, 7)}
                             fecha={fecha} />
          )}
          {modo !== 'ingreso' && esCuentaTarjeta && (tipoEgreso === 'pago_tarjeta' || tipoEgreso === 'qr_credito') && (
            <TopeUnPagoAlCargar tarjetaId={cuenta.id} cuotas={cuotas} monto={monto} fecha={fecha}
                                categoria={divisionActiva ? '' : categoria} />
          )}

          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>
          )}

          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">
              Cancelar
            </button>
            <button onClick={handleGuardar} disabled={saving}
                    className={`flex-1 justify-center py-2 px-4 rounded-lg text-cuerpo font-semibold text-white transition-colors ${
                      esIngreso ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                    }`}>
              {saving ? 'Guardando...' : 'Registrar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
