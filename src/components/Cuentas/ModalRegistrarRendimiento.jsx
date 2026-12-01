// src/components/Cuentas/ModalRegistrarRendimiento.jsx
// Registra un rendimiento en una cuenta. Se guarda como un comprobante con
// marca `rendimiento: true`, tipo "otro", categoría "rendimientos",
// cuenta_destino_id = esta cuenta. Suma al saldo como cualquier otro
// movimiento y aparece en el historial.
//
// v2.877.0: rediseño. Lo que se guarda es EXACTAMENTE lo mismo de antes
// (mismos campos): cambia cómo se pide. Importe con coma decimal (`aNumero`),
// sin fechas futuras, aviso de duplicado con TODO lo que ya hay ese día (avisa,
// no frena), pie fijo, doble toque bloqueado y, si falla, los datos quedan
// para reintentar.
import { useEffect, useRef, useState } from 'react'
import { useAuth }    from '../../context/AuthContext'
import { useHogar }   from '../../context/HogarContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { guardarComprobante } from '../../services/comprobantesService'
import { formatMonto } from '../../utils/dinero'
import { aNumero } from '../../utils/numeros'
import { fechaRelativa } from '../../utils/detectores'
import { mensajeDeError } from '../../utils/erroresFirebase'
import { monedasDe } from '../../utils/bimonetaria'
import { duenoDeCuenta } from '../../utils/servicios/prevision'
import ChipsFecha from '../UI/ChipsFecha'
import ModalBase from '../UI/ModalBase'
import { CLASES_RENDIMIENTO, claseHabitual } from '../../utils/claseRendimiento'

const SIMBOLO = { ARS: '$', USD: 'US$', EUR: '€' }
const FECHA_OK = /^\d{4}-\d{2}-\d{2}$/
const fechaCorta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const horaAhora = () => new Date().toTimeString().slice(0, 5)
// Sin señal la promesa de Firestore no se resuelve hasta que vuelve la conexión,
// aunque el dato ya esté en la caché: se espera esto como mucho y se sigue.
const ESPERA_MS = 8000

/** El rendimiento que se va a guardar: los mismos campos de siempre. */
// v2.963.0: 🎁 CASHBACK: se guarda igual que un rendimiento; las clases viven
// en utils/claseRendimiento.js (las usa también la ficha para cambiarla).
export function rendimientoParaGuardar({ cuenta, monto, moneda, fecha, hora, notas, clase = 'rendimiento' }) {
  const cb = clase === 'cashback'
  return {
    tipo:       'otro',
    tipo_personalizado: cb ? 'Cashback' : 'Rendimiento',
    ...(cb ? { rendimiento_clase: 'cashback' } : {}),
    plataforma: cuenta.banco || 'Rendimiento',
    monto,
    moneda,
    fecha,
    hora,
    emisor:     '',
    receptor:   cb ? 'Cashback' : 'Rendimiento diario',
    categoria:  'rendimientos',
    concepto:   notas.trim() || `${cb ? 'Cashback' : 'Rendimiento'} de ${cuenta.nombre}`,
    rendimiento: true,
    interna:    true,
    cuenta_origen_id:  null,
    cuenta_destino_id: cuenta.id,
  }
}

// v2.291.0: `fechaInicial` viene del 💰 de cada banda de día. Los rendimientos
// se cargan siempre atrasados —te acordás el jueves de los tres días que no
// registraste— así que arrancar en hoy y corregir a mano era el paso donde se
// erraba la fecha.
export default function ModalRegistrarRendimiento({ cuenta, onClose, fechaInicial = '', claseInicial = null }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const dir = useDirectorio()
  const hoy = fechaRelativa(0)
  const monedas = monedasDe(cuenta)

  const [moneda, setMoneda] = useState(monedas[0])
  const [monto,  setMonto ] = useState('')
  const [fecha,  setFecha ] = useState(FECHA_OK.test(fechaInicial) && fechaInicial <= hoy ? fechaInicial : hoy)
  // ⚠️ v2.651.0: LA HORA SE PUEDE PONER. Default: la de ahora solo si el
  // movimiento es de hoy; para otro día queda VACÍA —no sabemos a qué hora
  // fue— y el historial la omite. Mientras no la toques, acompaña a la fecha.
  const [hora,   setHora  ] = useState(FECHA_OK.test(fechaInicial) && fechaInicial !== hoy ? '' : horaAhora())
  const [horaTocada, setHoraTocada] = useState(false)
  const [notas,  setNotas ] = useState('')
  const [clase,  setClase ] = useState(() => claseInicial || claseHabitual(cuenta, dir?.comprobantes))
  const nombreClase = clase === 'cashback' ? 'Cashback' : 'Rendimiento'
  const [saving, setSaving] = useState(false)
  const [error,  setError ] = useState(null)
  const [sinSenal, setSinSenal] = useState(typeof navigator !== 'undefined' && navigator.onLine === false)
  // Un ref, no el estado: dos toques en el mismo cuadro llegan antes del re-render
  const enCurso = useRef(false)

  const importe = aNumero(monto)
  const sim = SIMBOLO[moneda] || moneda
  const dueno = duenoDeCuenta(cuenta, hogar?.miembrosInfo)

  const cambiarFecha = (f) => {
    setFecha(f)
    setError(null)
    if (!horaTocada) setHora(f === hoy ? horaAhora() : '')
  }

  // v2.291.0 / v2.877.0: ¿ese día ya tiene rendimientos en esta cuenta y en
  // esta moneda? Se dicen TODOS, con el nuevo al lado: con el atajo de la
  // banda es fácil cargar dos veces el mismo. Avisa, no frena: hay cuentas
  // que acreditan dos veces por día.
  const yaEseDia = (dir?.comprobantes || []).filter(c =>
    c?.rendimiento && c.cuenta_destino_id === cuenta.id && c.fecha === fecha
    && (c.moneda || cuenta.moneda || 'ARS') === moneda)

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape' && !enCurso.current) onClose() }
    const online = () => setSinSenal(false)
    const offline = () => setSinSenal(true)
    window.addEventListener('keydown', handler)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('keydown', handler)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [onClose])

  const handleSave = async () => {
    if (enCurso.current) return
    if (!(importe > 0)) { setError('Ingresá un importe mayor a cero.'); return }
    if (!FECHA_OK.test(fecha)) { setError('Elegí una fecha.'); return }
    if (fecha > hoy) { setError('No se puede registrar un rendimiento de un día que todavía no pasó.'); return }
    enCurso.current = true
    setSaving(true)
    setError(null)
    const datos = rendimientoParaGuardar({ cuenta, monto: importe, moneda, fecha, hora, notas, clase })
    try {
      if (sinSenal) {
        // Sin señal: queda en el teléfono y sube solo cuando vuelve la conexión
        await guardarComprobante(datos, hogar.id, user, {
          esperarServidor: false, onError: (e) => console.error('[rendimiento] no se pudo subir:', e) })
      } else {
        await Promise.race([
          guardarComprobante(datos, hogar.id, user),
          new Promise(r => setTimeout(r, ESPERA_MS)),
        ])
      }
      onClose()
    } catch (err) {
      console.error(err)
      const m = mensajeDeError(err)
      setError({ texto: [m.titulo, m.detalle].filter(Boolean).join('. '), alGuardar: true })
      enCurso.current = false
      setSaving(false)
    }
  }

  const pie = (
    <div className="flex items-center gap-2">
      <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">Cancelar</button>
      <button onClick={handleSave} disabled={saving || !(importe > 0)} data-rend-guardar
              className="btn-primary flex-1 justify-center disabled:opacity-50">
        {saving ? 'Guardando…' : error?.alGuardar ? '↻ Reintentar' : '💰 Registrar'}
      </button>
    </div>
  )

  return (
    <ModalBase titulo={clase === 'cashback' ? '🎁 Registrar cashback' : '💰 Registrar rendimiento'} sub={[cuenta.nombre, dueno].filter(Boolean).join(' · ')}
               color="from-emerald-600 to-emerald-700" onClose={() => { if (!enCurso.current) onClose() }}
               pie={pie} alto="90dvh">
      <div className="space-y-4" data-modal-rendimiento>
        {sinSenal && (
          <p className="text-aux text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" data-rend-sin-senal>
            📶 Sin conexión: el rendimiento se guarda en el teléfono y se sube solo cuando vuelva la señal.
          </p>
        )}

        <div>
          <label className="label">¿Qué es?</label>
          <div className="flex gap-2" data-rend-clase>
            {CLASES_RENDIMIENTO.map(k => (
              <button key={k.id} type="button" onClick={() => setClase(k.id)} aria-pressed={k.id === clase}
                      data-rend-clase-opcion={k.id}
                      className={`flex-1 px-3 py-2 rounded-lg text-aux font-semibold ${k.id === clase
                        ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                {k.icono} {k.label}
              </button>
            ))}
          </div>
        </div>

        {monedas.length > 1 && (
          <div>
            <label className="label">Moneda</label>
            <div className="flex gap-2">
              {monedas.map(m => (
                <button key={m} type="button" onClick={() => setMoneda(m)} aria-pressed={m === moneda}
                        className={`px-3 py-2 rounded-lg text-aux font-semibold ${m === moneda
                          ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="label" htmlFor="rend-importe">Importe acreditado *</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-2xl font-semibold text-gray-500 pointer-events-none">{sim}</span>
            <input id="rend-importe" type="text" inputMode="decimal" autoComplete="off" autoFocus
                   className={`input input-grande w-full text-3xl font-bold tabular-nums py-3 ${sim.length > 1 ? "pl-16" : "pl-10"}`}
                   value={monto} placeholder="0,00" aria-label="Importe del rendimiento"
                   onChange={(e) => { setMonto(e.target.value.replace(/[^\d.,]/g, '')); setError(null) }}
                   onKeyDown={(e) => { if (e.key === 'Enter') handleSave() }} />
          </div>
          {importe > 0 && (
            <p className="text-aux text-emerald-700 mt-1" data-rend-previa>
              Se sumará <strong>+{formatMonto(importe, moneda)}</strong> al saldo{monedas.length > 1 ? ` en ${moneda}` : ''} de {cuenta.nombre}
            </p>
          )}
        </div>

        <ChipsFecha value={fecha} onChange={cambiarFecha} max={hoy} required />

        {fecha && fecha !== hoy && fecha <= hoy && (
          <p className="text-aux text-gray-600 -mt-2" data-rend-otro-dia>
            📅 Estás registrando un rendimiento del {fechaCorta(fecha)}, no de hoy.
          </p>
        )}

        <div>
          <label className="label" htmlFor="rend-hora">Hora en que se acreditó</label>
          <input id="rend-hora" type="time" className="input" value={hora}
                 onChange={(e) => { setHora(e.target.value); setHoraTocada(true) }} />
          {!hora && <p className="text-aux text-gray-500 mt-1">Sin hora: va a quedar al principio del día.</p>}
        </div>

        {yaEseDia.length > 0 && (
          <div className="text-aux text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" data-rend-duplicado>
            <p className="font-semibold">
              ⚠️ El {fechaCorta(fecha)} ya {yaEseDia.length === 1 ? 'tiene un rendimiento cargado' : `tiene ${yaEseDia.length} rendimientos cargados`}:
            </p>
            <ul className="mt-1 space-y-0.5">
              {yaEseDia.map(c => (
                <li key={c.id}>· {formatMonto(Number(c.monto) || 0, moneda)}{c.hora ? ` a las ${c.hora}` : ''}</li>
              ))}
              {importe > 0 && <li className="font-semibold">· nuevo: {formatMonto(importe, moneda)}</li>}
            </ul>
            <p className="mt-1">Si guardás, quedan todos. Si es el mismo, cancelá.</p>
          </div>
        )}

        <div>
          <label className="label" htmlFor="rend-notas">Notas (opcional)</label>
          <input id="rend-notas" type="text" className="input" value={notas}
                 onChange={(e) => setNotas(e.target.value)}
                 placeholder={`${nombreClase} de ${cuenta.nombre}`} />
          <p className="text-nota text-gray-500 mt-1">Sin notas, el movimiento se llama "{nombreClase} de {cuenta.nombre}".</p>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-aux text-rose-700" role="alert" data-rend-error>
            {error.texto || error}{error.alGuardar ? ' Los datos siguen acá: podés reintentar.' : ''}
          </div>
        )}
      </div>
    </ModalBase>
  )
}
