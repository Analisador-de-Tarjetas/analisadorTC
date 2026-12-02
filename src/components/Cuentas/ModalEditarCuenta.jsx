// src/components/Cuentas/ModalEditarCuenta.jsx
import { useEffect, useState } from 'react'
import { useAuth }    from '../../context/AuthContext'
import { useHogar }   from '../../context/HogarContext'
import { useCuentas } from '../../context/CuentasContext'
import { TIPOS_CUENTA, COLORES_CUENTA, iconoDeCuenta } from '../../services/cuentasService'
import { formatMonto } from '../../utils/dinero'
import SelectorCuenta from './SelectorCuenta'
import SelectCategoria from '../Categorias/SelectCategoria' // v2.602.0
import { hoyISO } from '../../utils/fechas' // v2.440.0
import { confirmar } from '../UI/Dialogos' // v2.456.0
// v2.582.0: el tope de gasto de la cuenta. Mismos campos que el de categoría y
// el de finalidad — un solo control para los tres.
import CamposTope from '../Categorias/CamposTope'
import { conTopeDelMes } from '../../utils/topes'
import { hoyMesKey } from '../../utils/fechasMes'

// v2.630.0: las billeteras virtuales adelante — son la mitad de las cuentas de
// un hogar y no tenían ningún ícono que las representara.
// v2.654.0: 📱 primero, que es el nuevo default del tipo. 👛 se queda en la
// lista: dejó de ser el default, no de ser elegible.
const ICONOS = ['📱','👛','👜','💳','🏦','💰','💵','🪙','💜','🧡','💛','💚','💙','🩷','💎','🏧']

export default function ModalEditarCuenta({ cuenta, onClose, tipoInicial = null }) {
  const mesActual = hoyMesKey()   // v2.582.0: para el tope de este mes
  const { user }    = useAuth()
  const { hogar }   = useHogar()
  const { crear, editar, eliminar } = useCuentas()
  const isEdit = !!cuenta
  // Analisador: una tarjeta se carga con lo justo. Sin Resumen (cuenta de pago fija: acá no hay
  // cuentas bancarias), sin Reconocimiento (era para la IA), sin Funciones (son de cuentas de banco)
  // y sin Notas. Los datos que ya tenga la tarjeta se conservan: solo no se muestran.
  const sinExtras = (cuenta?.tipo || tipoInicial) === 'tarjeta_credito'
  const esCuentaAjena = isEdit && cuenta.propietario !== user.uid
  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []
  const propietarioInfo = esCuentaAjena
    ? miembros.find(m => m.uid === cuenta.propietario)
    : null

  const [form, setForm] = useState({
    nombre:       cuenta?.nombre       || '',
    tipo:         cuenta?.tipo         || tipoInicial || 'banco',
    banco:        cuenta?.banco        || '',
    cbu:          cuenta?.cbu          || '',
    alias:        cuenta?.alias        || '',
    moneda:       cuenta?.moneda       || 'ARS',
    // v2.730.0: la cuenta también guarda otra moneda (utils/bimonetaria.js)
    monedasExtra:   cuenta?.monedasExtra   || [],
    saldoBaseExtra: cuenta?.saldoBaseExtra || null,
    color:        cuenta?.color        || COLORES_CUENTA[0],
    // v2.631.0: vacío = automático, el del tipo. No se impone ninguno.
    icono:        cuenta?.icono        || '',
    saldoInicial: cuenta?.saldoBase ?? cuenta?.saldoInicial ?? 0,
    fechaSaldoInicial: cuenta?.fechaSaldoInicial || hoyISO(),
    limite:         cuenta?.limite         ?? 0,
    diaCierre:      cuenta?.diaCierre      ?? '',
    diaVencimiento: cuenta?.diaVencimiento ?? '',
    ultimosDigitos: cuenta?.ultimosDigitos || '',
    cuentaPagoId:   cuenta?.cuentaPagoId    || '', // v2.240.0: de dónde sale siempre el pago
    categoriaPago:  cuenta?.categoriaPago   || '', // v2.602.0: con qué categoría se anota
    notas:        cuenta?.notas        || '',
    generaRendimientos: cuenta?.generaRendimientos || false,
    esAhorro:           cuenta?.esAhorro || false, // v2.101.0
    // v2.582.0: el tope de gasto de la cuenta
    tope:               cuenta?.tope ?? 0,
    topes:              cuenta?.topes || null,
    permiteCompraDolares: cuenta?.permiteCompraDolares || false,
    permiteDebito: cuenta?.permiteDebito !== false, // v2.72.0: por defecto sí
    retieneIngresosBrutos: cuenta?.retieneIngresosBrutos || false,
    porcentajeIIBB:        cuenta?.porcentajeIIBB || 3,
    propietario:  cuenta?.propietario  || user.uid,
  })
  const [saving, setSaving] = useState(false)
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


  const set = (key) => (val) => setForm(f => ({ ...f, [key]: val }))
  const setEvent = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))

  const handleSave = async () => {
    if (!form.nombre.trim()) { setError('El nombre es obligatorio'); return }
    setSaving(true)
    setError(null)
    try {
      const datos = {
        ...form,
        saldoInicial: Number(form.saldoInicial) || 0,
      }
      if (isEdit) {
        // v2.4.0: si cambió el punto de partida, actualizar saldoBase
        // (el saldo mostrado se recalcula: base + movimientos)
        if (Number(form.saldoInicial) !== Number(cuenta.saldoBase ?? cuenta.saldoInicial)) {
          datos.saldoBase = Number(form.saldoInicial) || 0
        }
        await editar(cuenta.id, datos)
      } else {
        await crear(datos)
      }
      onClose()
    } catch (err) {
      console.error(err)
      setError('Error al guardar')
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    // Confirmación simple para cuentas propias
    if (!esCuentaAjena) {
      if (!await confirmar(`¿Eliminar la cuenta "${cuenta.nombre}"?\n\nLos comprobantes asociados se mantienen pero quedan sin cuenta vinculada.`)) return
    } else {
      // Doble confirmación para cuentas ajenas
      const primera = await confirmar(`⚠️ Estás por eliminar una cuenta de ${propietarioInfo?.nombre || 'otro miembro'}.\n\n"${cuenta.nombre}"\n\n¿Seguro que querés continuar?`)
      if (!primera) return
      const segunda = await confirmar(`🛑 ÚLTIMA CONFIRMACIÓN\n\nEsta cuenta NO es tuya. Si la borrás:\n• ${propietarioInfo?.nombre || 'el propietario'} la va a perder\n• Los comprobantes asociados quedarán sin cuenta\n\n¿Confirmás eliminar "${cuenta.nombre}"?`)
      if (!segunda) return
    }
    setSaving(true)
    try {
      await eliminar(cuenta.id)
      onClose()
    } catch (err) {
      setError('Error al eliminar')
      setSaving(false)
    }
  }

  const esEfectivo = form.tipo === 'efectivo'
  const esCredito  = form.tipo === 'tarjeta_credito'
  // Analisador: con una tarjeta (sinExtras) el formulario se arma más corto —Identidad e
  // Identificación en UN bloque, y el tope del mes adentro de "Límite y deuda"—. Son los mismos
  // campos del Gestor, sacados a fragmentos para no escribirlos dos veces.
  const camposEmisor = (
    <>
      <div>
        <label className="label">Banco / Emisor</label>
        <input type="text" className="input" value={form.banco} onChange={setEvent('banco')}
               placeholder="Banco Galicia, Santander, etc." />
      </div>
      <div>
        <label className="label">Últimos 4 dígitos</label>
        <input type="text" maxLength="4" className="input font-mono"
               value={form.ultimosDigitos} onChange={setEvent('ultimosDigitos')}
               placeholder="1234" />
      </div>
    </>
  )
  const camposTope = (
    <CamposTope tope={form.tope} setTope={set('tope')}
                topeMes={String(form.topes?.[mesActual] ?? '')}
                setTopeMes={(v) => setForm(f => ({
                  ...f, topes: conTopeDelMes(f, mesActual, v) }))}
                mes={mesActual} id="tope-cuenta"
                ayuda="Cuánta plata querés que salga por esta cuenta en el mes. Avisa, no bloquea — y no cuenta lo que movés a otra cuenta tuya." />
  )
  const esBanco    = form.tipo === 'banco'
  const esAhorroTipo = form.tipo === 'ahorro' || form.tipo === 'inversion'
  const tipoInfo   = TIPOS_CUENTA.find(t => t.value === form.tipo)
  const propietarioNombre = miembros.find(m => m.uid === form.propietario)?.nombre || ''
  // v2.826.0: el número de la cuenta se llama distinto según qué es: un banco
  // tiene CBU, una billetera CVU. El campo es el mismo (`cbu`).
  const rotuloCbu = esBanco ? 'CBU' : form.tipo === 'billetera' ? 'CVU' : 'CBU / CVU'
  const digitosCbu = String(form.cbu || '').replace(/\D/g, '')
  // v2.828.0: lo que dice el encabezado de la ficha y los bloques plegados.
  // Se LEE del formulario: no hay un dato nuevo.
  const monedasTexto = [form.moneda, ...(esCredito ? [] : (form.monedasExtra || []).filter(m => m !== form.moneda))]
    .filter(Boolean).join(' + ')
  const funciones = [
    form.generaRendimientos && 'Rendimientos',
    !esCredito && form.esAhorro && 'Ahorro',
    !esCredito && !esEfectivo && form.permiteDebito && 'Débito',
    form.permiteCompraDolares && 'Compra USD',
    form.retieneIngresosBrutos && 'Retención IIBB',
  ].filter(Boolean)
  const datosTarjeta = esCredito ? [
    form.ultimosDigitos && `•••• ${form.ultimosDigitos}`,
    form.diaCierre && `cierra el ${form.diaCierre}`,
    form.diaVencimiento && `vence el ${form.diaVencimiento}`,
  ].filter(Boolean) : []
  const senales = esEfectivo ? { ok: 0, total: 0 } : (() => {
    const lista = esCredito
      ? [String(form.ultimosDigitos || '').length === 4]
      : [digitosCbu.length >= 10, !!String(form.alias || '').trim()]
    lista.push(!!String(form.banco || '').trim(), !!String(form.nombre || '').trim())
    return { ok: lista.filter(Boolean).length, total: lista.length }
  })()
  const casilla = (key, extra = {}) => ({
    checked: !!form[key],
    onChange: (e) => setForm(f => ({ ...f, [key]: e.target.checked })),
    className: 'w-4 h-4 mt-0.5 accent-brand-600', ...extra,
  })

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      {/* v2.826.0: en la compu, ancho (~900px) y en dos columnas; en el teléfono,
          una sola. El encabezado y los botones quedan FIJOS: solo scrollea el medio. */}
      <div className="w-full sm:max-w-lg lg:max-w-4xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up flex flex-col overflow-hidden"
           style={{ maxHeight: '92dvh' }} data-editar-cuenta>

        {/* ── Encabezado fijo: QUÉ cuenta estás editando ── */}
        <div className="flex-none px-5 py-4 border-b border-gray-100 bg-white" data-encabezado-cuenta>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 text-white"
                  style={{ background: form.color }}>{iconoDeCuenta(form)}</span>
            <div className="min-w-0 flex-1">
              <p className="text-nota uppercase tracking-wide text-gray-500 font-semibold">
                🧾 {isEdit ? 'Editar cuenta' : 'Nueva cuenta'}
              </p>
              <h3 className="text-titulo font-semibold text-gray-900 truncate">{form.nombre || 'Nombre de la cuenta'}</h3>
              <p className="text-aux text-gray-600 truncate">
                {tipoInfo ? `${tipoInfo.icono} ${tipoInfo.label}` : form.tipo}
                {propietarioNombre ? ` · ${propietarioNombre}` : ''}
              </p>
              {/* v2.828.0: la ficha en una línea — monedas y lo que la cuenta hace */}
              <p className="text-aux text-gray-500 truncate" data-ficha-cuenta>
                {[monedasTexto, ...datosTarjeta, ...funciones].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar"
                    className="toque p-1 text-gray-500 hover:text-gray-800 text-xl shrink-0">✕</button>
          </div>
          {esCuentaAjena && propietarioInfo && (
            <div className="mt-2 p-2 bg-amber-50 border border-amber-100 rounded-lg flex items-center gap-2">
              <img src={propietarioInfo.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(propietarioInfo.nombre)}&background=7c3aed&color=fff`}
                   alt="" className="w-4 h-4 rounded-full" />
              <p className="text-aux text-amber-700">
                Estás editando una cuenta de <strong>{propietarioInfo.nombre}</strong>
              </p>
            </div>
          )}
        </div>

        {/* ── Las secciones ── */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-gray-50/60">
          {/* v2.828.0: una FICHA en bloques. Web: filas de a dos (Identidad |
              Apariencia · Datos | Monedas · Límites | Reconocimiento) y Funciones
              y Notas a lo ancho. Teléfono: una columna, lo secundario plegado. */}
          <div className="grid gap-4 lg:grid-cols-2" data-grilla-cuenta>

          {/* 1. 🪪 IDENTIDAD */}
          <Seccion icono={sinExtras ? '💳' : '🪪'} titulo={sinExtras ? 'Tarjeta' : 'Identidad'}
                   sub={sinExtras ? 'Cómo se llama, quién la emite y con qué dígitos se reconoce.' : 'Qué cuenta es, de qué tipo y de quién.'}
                   data="identidad">
            <div>
              <label className="label" htmlFor="cuenta-nombre">Nombre *</label>
              <input id="cuenta-nombre" type="text" className="input" value={form.nombre} onChange={setEvent('nombre')}
                     placeholder={sinExtras ? 'Ej: Visa Galicia' : 'Ej: Brubank principal'} />
            </div>
            {!isEdit && miembros.length > 1 ? (
              <div>
                <label className="label">¿A nombre de quién?</label>
                <select className="input" value={form.propietario} onChange={setEvent('propietario')}>
                  {miembros.map(m => (
                    <option key={m.uid} value={m.uid}>
                      {m.nombre}{m.uid === user.uid ? ' (vos)' : ''}
                    </option>
                  ))}
                </select>
                {form.propietario !== user.uid && (
                  <p className="text-aux text-amber-600 mt-1">
                    💡 Estás creando una cuenta a nombre de otro miembro del hogar
                  </p>
                )}
              </div>
            ) : propietarioNombre ? (
              <div>
                <p className="label">Propietario</p>
                <p className="text-cuerpo text-gray-800">👤 {propietarioNombre}{form.propietario === user.uid ? ' (vos)' : ''}</p>
              </div>
            ) : null}
            {sinExtras ? camposEmisor : (<div>
              <label className="label" htmlFor="cuenta-tipo">Tipo de cuenta</label>
              <select id="cuenta-tipo" className="input font-semibold" value={form.tipo} onChange={setEvent('tipo')}>
                {TIPOS_CUENTA.map(t => <option key={t.value} value={t.value}>{t.icono} {t.label}</option>)}
              </select>
              <p className="text-nota text-gray-500 mt-1">Según el tipo se muestran los datos que le corresponden.</p>
            </div>)}
          </Seccion>

          {/* 2. 🎨 APARIENCIA */}
          <Seccion icono="🎨" titulo="Apariencia" sub="Cómo se ve la cuenta en las listas y en su detalle." data="apariencia"
                   plegable resumen={<>{iconoDeCuenta(form)} <span className="inline-block w-3 h-3 rounded-full align-middle" style={{ background: form.color }} /> {form.icono ? 'Ícono elegido' : 'Ícono automático'}</>}>
            {/* Vista previa */}
            <div className="rounded-xl p-4 text-white shadow-sm" style={{ background: form.color }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-2xl">{iconoDeCuenta(form)}</span>
                <span className="text-aux opacity-80">
                  {esCredito && form.ultimosDigitos ? `•••• ${form.ultimosDigitos}` : (form.banco || form.tipo)}
                </span>
              </div>
              <p className="text-cuerpo font-medium opacity-90">{form.nombre || 'Nombre de la cuenta'}</p>
              {esCredito ? (
                <>
                  <p className="text-aux opacity-80 mt-1">Deuda</p>
                  <p className="text-xl font-bold">{formatMonto(Math.abs(Number(form.saldoInicial) || 0), form.moneda)}</p>
                </>
              ) : (
                <p className="text-xl font-bold mt-1">{formatMonto(Number(form.saldoInicial) || 0, form.moneda)}</p>
              )}
            </div>
            <div>
              <label className="label">Ícono</label>
              {/* v2.631.0: "Automático" es una opción: el ícono que le toca al tipo */}
              <button type="button" onClick={() => set('icono')('')}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 mb-1.5 rounded-lg border transition-colors ${
                        !form.icono ? 'bg-white border-brand-500 ring-2 ring-brand-500'
                                    : 'bg-gray-50 border-gray-200 hover:bg-white'
                      }`}>
                <span className="text-xl leading-none">{iconoDeCuenta({ ...form, icono: '' })}</span>
                <span className="text-aux font-semibold text-gray-700">Automático</span>
                <span className="text-nota text-gray-500 flex-1 text-left">
                  el que le toca a {(tipoInfo?.label || 'este tipo').toLowerCase()}
                </span>
                {!form.icono && <span className="text-aux text-brand-600 font-semibold">✓</span>}
              </button>
              <div className="grid grid-cols-8 gap-1 p-2 bg-gray-50 rounded-lg">
                {ICONOS.map(i => (
                  <button key={i} type="button" onClick={() => set('icono')(i)}
                          className={`text-xl p-1.5 rounded transition-colors ${
                            form.icono === i ? 'bg-white ring-2 ring-brand-500' : 'hover:bg-white'
                          }`}>
                    {i}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Color</label>
              <div className="flex flex-wrap gap-1.5">
                {COLORES_CUENTA.map(c => (
                  <button key={c} type="button" onClick={() => set('color')(c)} aria-label={`Color ${c}`}
                          className={`w-8 h-8 rounded-lg transition-transform ${
                            form.color === c ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : 'hover:scale-105'
                          }`}
                          style={{ background: c }} />
                ))}
              </div>
            </div>
          </Seccion>

          {/* 3. 🏦 DATOS DE LA CUENTA (no aplica al efectivo ni a la tarjeta, que tiene los suyos) */}
          {!esEfectivo && !esCredito && (
            <Seccion icono="🏦" titulo="Datos de la cuenta"
                     sub="Estos datos permiten reconocer automáticamente de qué cuenta salió la plata cuando cargás un comprobante."
                     data="datos">
              <div>
                <label className="label">Banco / Entidad</label>
                <input type="text" className="input" value={form.banco} onChange={setEvent('banco')}
                       placeholder="Brubank, Mercado Pago, BBVA..." />
              </div>
              <div>
                <label className="label">{rotuloCbu}</label>
                <input type="text" className="input font-mono text-aux" value={form.cbu} onChange={setEvent('cbu')}
                       placeholder="22 dígitos" aria-label={rotuloCbu} />
              </div>
              <div>
                <label className="label">Alias</label>
                <input type="text" className="input font-mono text-cuerpo" value={form.alias} onChange={setEvent('alias')}
                       placeholder="ana.bru" />
              </div>
            </Seccion>
          )}

          {/* 2'. 💳 TARJETA — su propia configuración, sin mezclarla con la de un banco */}
          {esCredito && (
            <>
              <Seccion oculta={sinExtras} icono="💳" titulo="Identificación" sub="Quién la emite y con qué dígitos se reconoce." data="tarjeta-identificacion">
                {camposEmisor}
              </Seccion>

              <Seccion icono="💰" titulo={sinExtras ? 'Límite, deuda y tope' : 'Límite y deuda'}
                       sub={sinExtras ? 'Cuánto te prestan, cuánto debés hoy y cuánto querés gastar por mes.' : 'Cuánto te prestan, cuánto debés hoy y en qué moneda.'}
                       data="tarjeta-limite">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Límite</label>
                    <input type="number" className="input" value={form.limite} onChange={setEvent('limite')}
                           placeholder="500000" />
                  </div>
                  <div>
                    <label className="label">Deuda actual</label>
                    <input type="number" step="0.01" className="input"
                           value={Math.abs(form.saldoInicial)}
                           onChange={(e) => {
                             // Para tarjeta de crédito se guarda NEGATIVO (deuda)
                             const v = Number(e.target.value) || 0
                             setForm(f => ({ ...f, saldoInicial: -Math.abs(v) }))
                           }} />
                  </div>
                </div>
                {Number(form.limite) > 0 && (
                  <p className="text-aux text-gray-600 bg-gray-50 rounded-lg px-3 py-2">
                    Disponible: <strong>{formatMonto(Math.max(0, form.limite - Math.abs(form.saldoInicial)), form.moneda)}</strong>
                  </p>
                )}
                <div>
                  <label className="label">Moneda</label>
                  <select className="input" value={form.moneda} onChange={setEvent('moneda')}>
                    {MONEDAS.map(m => <option key={m.id} value={m.id}>{m.id} — {m.nombre}</option>)}
                  </select>
                </div>
                {sinExtras && (
                  <div className="border-t border-gray-100 pt-3" data-tope-en-limite>
                    <p className="label">🎯 Tope de gasto del mes</p>
                    {camposTope}
                  </div>
                )}
              </Seccion>

              <Seccion icono="📅" titulo="Fechas" sub="Cuándo cierra y cuándo vence el resumen." data="tarjeta-fechas">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Día de cierre</label>
                    <input type="number" min="1" max="31" className="input"
                           value={form.diaCierre} onChange={setEvent('diaCierre')}
                           placeholder="20" />
                  </div>
                  <div>
                    <label className="label">Día de vencimiento</label>
                    <input type="number" min="1" max="31" className="input"
                           value={form.diaVencimiento} onChange={setEvent('diaVencimiento')}
                           placeholder="5" />
                  </div>
                </div>
                <p className="text-aux text-gray-500">
                  💡 Cuando pagás con esta tarjeta, la deuda se acumula. Cuando pagás el resumen, se descuenta de tu cuenta bancaria.
                </p>
              </Seccion>

              <Seccion oculta={sinExtras} icono="🧾" titulo="Resumen" sub="Desde dónde se paga y cómo se anota el pago." data="tarjeta-resumen"
                       plegable resumen={form.cuentaPagoId ? 'Con cuenta de pago fija' : 'La cuenta de pago se elige cada vez'}>
                {/* v2.240.0: la cuenta desde la que SIEMPRE se paga esta tarjeta */}
                <SelectorCuenta
                  label="¿Desde qué cuenta pagás siempre esta tarjeta?"
                  value={form.cuentaPagoId || null}
                  onChange={set('cuentaPagoId')}
                  placeholder="— Elegir cada vez —"
                  filtro={(c) => c.tipo !== 'tarjeta_credito'}
                />
                <p className="text-aux text-gray-500 -mt-1">
                  Si la elegís, el modal de pago te la deja puesta directamente en vez de preguntarte cada vez.
                </p>
                {/* v2.602.0: con qué categoría se anota el pago del resumen (la decide la tarjeta) */}
                <div>
                  <label className="label">¿Con qué categoría se anota el pago del resumen?</label>
                  <SelectCategoria compacta soloDireccion="egreso"
                                   ariaLabel="¿Con qué categoría se anota el pago del resumen?"
                                   value={form.categoriaPago || ''}
                                   onChange={set('categoriaPago')}>
                    <option value="">🔁 Movimiento interno (por defecto)</option>
                  </SelectCategoria>
                  <p className="text-aux text-gray-500 mt-1">
                    Pagar el resumen es mover plata de una cuenta tuya a otra, no
                    un gasto nuevo: nunca cuenta como gasto del hogar. Esto es solo
                    con qué etiqueta aparece en Movimientos y en Categorías.
                  </p>
                </div>
              </Seccion>
            </>
          )}

          {/* 4. 💱 MONEDAS — cada una con su saldo de arranque; nunca se suman */}
          {!esCredito && (
            <Seccion icono="💱" titulo="Monedas de esta cuenta"
                     sub="Cada moneda tiene su propio saldo. Nunca se suman entre sí." data="monedas">
              <div>
                <label className="label" htmlFor="cuenta-moneda">Moneda principal</label>
                <select id="cuenta-moneda" className="input" value={form.moneda} onChange={setEvent('moneda')}>
                  {MONEDAS.map(m => <option key={m.id} value={m.id}>{m.bandera} {m.id} — {m.nombre}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                {MONEDAS.map(m => {
                  const principal = m.id === form.moneda
                  const activa = principal || (form.monedasExtra || []).includes(m.id)
                  return (
                    <div key={m.id} className={`rounded-xl px-3 py-2.5 ${activa ? 'bg-emerald-50' : 'bg-gray-50'}`}
                         data-moneda={m.id}>
                      <label className={`flex items-center gap-2.5 ${principal ? '' : 'cursor-pointer'}`}>
                        <input type="checkbox" className="w-4 h-4 accent-brand-600" checked={activa} disabled={principal}
                               aria-label={`${m.id} — ${m.nombre}`}
                               onChange={(e) => setForm(f => ({ ...f, monedasExtra: e.target.checked
                                 ? [...new Set([...(f.monedasExtra || []), m.id])]
                                 : (f.monedasExtra || []).filter(x => x !== m.id) }))} />
                        <span className="text-cuerpo text-gray-800 flex-1">{m.bandera} {m.id} — {m.nombre}</span>
                        {principal && <span className="text-nota text-emerald-700 font-semibold">principal</span>}
                      </label>
                      {activa && (
                        <div className="mt-2">
                          <label className="label">
                            {isEdit ? 'Punto de partida' : 'Saldo actual'}{principal ? '' : ` en ${m.nombre.toLowerCase()}`}
                          </label>
                          {principal ? (
                            <input type="number" step="0.01" className="input"
                                   value={form.saldoInicial}
                                   onChange={(e) => setForm(f => ({ ...f, saldoInicial: Number(e.target.value) || 0 }))} />
                          ) : (
                            <input type="number" step="0.01" className="input"
                                   value={form.saldoBaseExtra?.[m.id] ?? 0}
                                   onChange={(e) => setForm(f => ({ ...f, saldoBaseExtra: { ...(f.saldoBaseExtra || {}), [m.id]: Number(e.target.value) || 0 } }))} />
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <p className="text-nota text-gray-500 leading-snug">
                {isEdit
                  ? 'Lo que entra en otra moneda queda en esa moneda, sin convertir, y podés pagar desde cualquiera.'
                  : 'Este será tu saldo de arranque. Después se va actualizando con cada comprobante vinculado, o lo podés ajustar manualmente.'}
              </p>
            </Seccion>
          )}

          {/* 5. 🎯 LÍMITES — los mismos campos y la misma cuenta de siempre */}
          <Seccion oculta={sinExtras} icono="🎯" titulo="Límites"
                   sub="Cuánto querés que salga por esta cuenta en el mes. Vacío = usa el tope habitual, que continúa al mes siguiente." data="limites"
                   plegable resumen={form.topes?.[mesActual] ? `Este mes: ${formatMonto(Number(form.topes[mesActual]), form.moneda)}` : Number(form.tope) > 0 ? `Tope habitual: ${formatMonto(Number(form.tope), form.moneda)}` : 'Sin tope'}>
            {camposTope}
          </Seccion>

          {/* 6. 🤖 RECONOCIMIENTO — solo muestra lo que ya usa la carga (detectores.js) */}
          <Seccion oculta={sinExtras} icono="🤖" titulo="Reconocimiento de comprobantes"
                   sub="Con qué datos Gestor reconoce la cuenta cuando cargás un comprobante." data="reconocimiento" ancho={esEfectivo}
                   plegable resumen={senales.total ? `${senales.ok} de ${senales.total} datos cargados` : 'Se elige a mano al cargar'}>
            {esEfectivo ? (
              <p className="text-aux text-gray-600">💵 El efectivo no figura en los comprobantes: se elige a mano al cargar.</p>
            ) : (
              <ul className="space-y-1.5 text-aux">
                {esCredito ? (
                  <Senal ok={String(form.ultimosDigitos || '').length === 4}
                         si={`Últimos 4 dígitos: •••• ${form.ultimosDigitos}`}
                         no="Últimos 4 dígitos: sin cargar (es el dato más preciso de una tarjeta)" />
                ) : (
                  <>
                    <Senal ok={digitosCbu.length >= 10}
                           si={`${rotuloCbu}: …${digitosCbu.slice(-6)}`}
                           no={`${rotuloCbu}: sin cargar — es el dato más seguro`} />
                    <Senal ok={!!String(form.alias || '').trim()}
                           si={<>Alias reconocido: <span className="font-mono">{form.alias}</span></>}
                           no="Alias: sin cargar" />
                  </>
                )}
                <Senal ok={!!String(form.banco || '').trim()}
                       si={`${esCredito ? 'Emisor' : 'Entidad'}: ${form.banco}`}
                       no={`${esCredito ? 'Emisor' : 'Entidad'}: sin cargar`} />
                <Senal ok={!!String(form.nombre || '').trim()} si={`Nombre: ${form.nombre}`} no="Nombre: sin cargar" />
                <li className="flex gap-2 text-gray-600"><span>🕘</span><span>Historial: si a un comercio le pagás siempre desde esta cuenta, se sugiere sola.</span></li>
              </ul>
            )}
          </Seccion>

          {/* 7. ⚙️ FUNCIONES — las mismas casillas, agrupadas por tema (ancho completo) */}
          <Seccion oculta={sinExtras} icono="⚙️" titulo="Funciones" sub="Qué puede hacer esta cuenta y qué botones aparecen en su detalle." data="funciones"
                   ancho plegable resumen={funciones.length ? funciones.join(' · ') : 'Ninguna prendida'}>
            <div className="grid gap-4 lg:grid-cols-2">
            <Grupo titulo="💰 Dinero">
              <Casilla input={casilla('generaRendimientos')}
                       titulo="💰 Esta cuenta genera rendimientos diarios"
                       ayuda="Habilita la sección de rendimientos en el detalle de la cuenta" />
              {/* v2.101.0: marcar la cuenta como ahorro */}
              {!esCredito && (
                <Casilla input={casilla('esAhorro')}
                         titulo="🐷 Esta cuenta es de ahorro"
                         ayuda="Suma en la sección Ahorro de Administración. Las cuentas en dólares/euros ya cuentan solas"
                         destacada={esAhorroTipo} />
              )}
            </Grupo>
            {!esCredito && !esEfectivo && (
              <Grupo titulo="💳 Medios">
                <Casilla input={casilla('permiteDebito')}
                         titulo="💳 Esta cuenta tiene tarjeta de débito"
                         ayuda='Aparece como opción de "Débito" al pagar un servicio' />
              </Grupo>
            )}
            <Grupo titulo="💵 Operaciones">
              <Casilla input={casilla('permiteCompraDolares')}
                       titulo="💵 Desde esta cuenta se pueden comprar dólares"
                       ayuda='Aparece en el acceso rápido "Compra de dólares" y suma el botón en su detalle' />
            </Grupo>
            <Grupo titulo="🧾 Impuestos">
              <Casilla input={casilla('retieneIngresosBrutos')}
                       titulo="🧾 A esta cuenta le retienen Ingresos Brutos"
                       ayuda="Cada transferencia recibida descuenta un % automáticamente (monotributistas)">
                {form.retieneIngresosBrutos && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <label className="text-aux text-gray-500" htmlFor="cuenta-iibb">Alícuota:</label>
                    <input id="cuenta-iibb" type="number" step="0.01" min="0" max="100" className="input py-2 px-2 text-aux w-20"
                           value={form.porcentajeIIBB}
                           onChange={(e) => setForm(f => ({ ...f, porcentajeIIBB: Number(e.target.value) }))} />
                    <span className="text-aux text-gray-500">% del ingreso</span>
                  </div>
                )}
              </Casilla>
            </Grupo>
            </div>
          </Seccion>

          {/* 8. 📝 NOTAS (ancho completo) */}
          <Seccion oculta={sinExtras} icono="📝" titulo="Notas" sub="Lo que quieras recordar de esta cuenta." data="notas"
                   ancho plegable resumen={String(form.notas || '').trim() ? String(form.notas).trim().slice(0, 60) : 'Sin notas'}>
            <textarea className="input resize-none h-24" value={form.notas} onChange={setEvent('notas')}
                      aria-label="Notas" placeholder="Lo que quieras recordar de esta cuenta" />
          </Seccion>

          </div>
          {error && (
            <div className="mt-4 p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>
          )}
        </div>

        {/* ── Botones fijos ── */}
        <div className="flex-none flex items-center gap-2 px-5 py-3 border-t border-gray-100 bg-white">
          {/* Analisador: una tarjeta se elimina desde ⋯ Más → 🗑️ (se lleva sus compras; esto las dejaba huérfanas) */}
          {isEdit && !sinExtras && (
            <button onClick={handleDelete} disabled={saving} className="btn-danger text-aux">
              Eliminar
            </button>
          )}
          <div className="flex-1" />
          <button onClick={onClose} disabled={saving} className="btn-secondary">Cancelar</button>
          <button onClick={handleSave} disabled={saving} className="btn-primary">
            {saving ? 'Guardando...' : isEdit ? 'Actualizar' : 'Crear'}
          </button>
        </div>
      </div>
    </div>
  )
}

// v2.826.0: las monedas que se pueden manejar (las mismas tres de antes).
const MONEDAS = [
  { id: 'ARS', nombre: 'Pesos',   bandera: '🇦🇷' },
  { id: 'USD', nombre: 'Dólares', bandera: '🇺🇸' },
  { id: 'EUR', nombre: 'Euros',   bandera: '🇪🇺' },
]

/**
 * v2.828.0: UN BLOQUE de la ficha: título, descripción corta, borde propio.
 * `ancho` = ocupa las dos columnas en la compu. `plegable` = en el teléfono
 * arranca cerrado y muestra `resumen` en una línea; en la compu se ve siempre.
 * Plegado solo se ESCONDE: los campos siguen montados y nada se pierde.
 */
function Seccion({ icono, titulo, sub = null, data, ancho = false, plegable = false, resumen = null, oculta = false, children }) {
  const [abierta, setAbierta] = useState(!plegable)
  if (oculta) return null // Analisador: sección que no aplica a una tarjeta en esta app
  const cabecera = (
    <span className="min-w-0 flex-1">
      <span className="block text-cuerpo font-semibold text-gray-900">{icono} {titulo}</span>
      {sub && <span className="block text-aux text-gray-500 leading-snug mt-0.5">{sub}</span>}
    </span>
  )
  return (
    <section data-seccion={data} data-abierta={abierta ? 'si' : 'no'}
             className={`bg-white rounded-2xl border border-gray-200 shadow-sm ${ancho ? 'lg:col-span-2' : ''}`}>
      {plegable ? (
        <button type="button" onClick={() => setAbierta(a => !a)} aria-expanded={abierta}
                className="w-full flex items-start gap-3 text-left p-4 lg:pointer-events-none">
          {cabecera}
          <span className="lg:hidden text-aux text-gray-500 font-semibold shrink-0 pt-0.5">{abierta ? 'Cerrar ▴' : 'Ver ▾'}</span>
        </button>
      ) : (
        <div className="flex items-start gap-3 p-4">{cabecera}</div>
      )}
      {plegable && !abierta && resumen && (
        <p className="lg:hidden px-4 pb-4 -mt-2 text-aux text-gray-700 truncate" data-resumen-seccion>{resumen}</p>
      )}
      <div className={`px-4 pb-4 pt-3 border-t border-gray-100 space-y-3 ${abierta ? '' : 'hidden lg:block'}`}>
        {children}
      </div>
    </section>
  )
}

function Grupo({ titulo, children }) {
  return (
    <div className="space-y-2">
      <p className="text-nota uppercase tracking-wide text-gray-500 font-semibold">{titulo}</p>
      {children}
    </div>
  )
}

function Casilla({ input, titulo, ayuda, destacada = false, children = null }) {
  return (
    <label className={`flex items-start gap-2 cursor-pointer rounded-lg ${destacada ? 'bg-brand-50 p-2' : ''}`}>
      <input type="checkbox" {...input} />
      <div className="flex-1">
        <p className="text-cuerpo text-gray-700">{titulo}</p>
        <p className="text-aux text-gray-500">{ayuda}</p>
        {children}
      </div>
    </label>
  )
}

function Senal({ ok, si, no }) {
  return (
    <li className={`flex gap-2 ${ok ? 'text-gray-800' : 'text-gray-500'}`}>
      <span>{ok ? '✅' : '⚪'}</span><span className="min-w-0 break-words">{ok ? si : no}</span>
    </li>
  )
}
