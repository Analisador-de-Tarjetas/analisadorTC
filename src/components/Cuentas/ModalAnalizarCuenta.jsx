// src/components/Cuentas/ModalAnalizarCuenta.jsx
// v2.247.0: el analizador con IA, pero para una CUENTA (banco/billetera/
// efectivo) en vez de una tarjeta.
//
// Se usa desde dos lados con el MISMO componente, para no tener dos
// implementaciones que se desincronicen:
//   · Admin → Mis cuentas → botón 🤖 Analizar  → sin `cuentaInicial`: elegís
//     cuál querés analizar (útil para comparar o entrar directo a la que sea)
//   · Detalle de una cuenta → tile 🤖 Analizar → con `cuentaInicial`: ya viene
//     puesta, porque si estás adentro de una cuenta elegirla de nuevo sobra
//
// Los números los calcula `armarDatosCuenta`; a la IA se le pide solo la
// lectura (análisis, alertas, recomendaciones).
import { useEffect, useMemo, useState } from 'react'
import { useCuentas }    from '../../context/CuentasContext'
import { useHogar }      from '../../context/HogarContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCategorias } from '../../context/CategoriasContext'
import { formatMonto }   from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { armarDatosCuenta } from '../../utils/analisisCuenta'
import { pdfAnalisisCuenta } from '../../utils/pdfAnalisisCuenta'
import { compartirArchivo } from '../../utils/imagenResumenDia'
import LoadingSpinner from '../UI/LoadingSpinner'
import { fetchIA } from '../../utils/apiIA' // v2.333.0: la llamada a la IA va firmada
import { iconoDeCuenta } from '../../services/cuentasService' // v2.630.0

const FRASES = [
  'Juntando los movimientos de la cuenta...',
  'Separando lo que se gastó de lo que solo cambió de bolsillo...',
  'Cruzando categorías y destinatarios...',
  'Comparando contra el período anterior...',
  'Armando el análisis ejecutivo...',
]

const PRESETS = [
  { id: 'mes',       label: 'Este mes' },
  { id: 'mesPasado', label: 'Mes pasado' },
  { id: '3m',        label: 'Últimos 3 meses' },
  { id: 'custom',    label: 'Elegir fechas' },
]
const fmtISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const rangoDePreset = (p) => {
  const h = new Date()
  if (p === 'mes')       return { desde: fmtISO(new Date(h.getFullYear(), h.getMonth(), 1)), hasta: fmtISO(h) }
  if (p === 'mesPasado') return { desde: fmtISO(new Date(h.getFullYear(), h.getMonth() - 1, 1)), hasta: fmtISO(new Date(h.getFullYear(), h.getMonth(), 0)) }
  if (p === '3m')        return { desde: fmtISO(new Date(h.getFullYear(), h.getMonth() - 2, 1)), hasta: fmtISO(h) }
  return null
}

export default function ModalAnalizarCuenta({ cuentaInicial = null, onClose }) {
  const { cuentas } = useCuentas()
  const { hogar } = useHogar()
  const dir = useDirectorio()
  const comprobantes = dir?.comprobantes || []
  const { categorias } = useCategorias()
  const { oculto } = useOcultarSaldos()
  const fmt = (m, mo) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)
  const labelCategoria = (v) => categorias.find(c => c.value === v)?.label || v

  // Las tarjetas se analizan desde 💳 Tarjeta, con su propio analizador
  // (planes de cuotas, cargos): acá van las cuentas de plata.
  const analizables = cuentas.filter(c => c.tipo !== 'tarjeta_credito')
  const [cuentaId, setCuentaId] = useState(cuentaInicial?.id || analizables[0]?.id || null)
  const cuenta = analizables.find(c => c.id === cuentaId) || null

  // v2.248.0: se puede analizar UNA cuenta o TODO lo de una persona
  const [alcance, setAlcance] = useState('cuenta') // 'cuenta' | 'persona'
  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []
  // Solo las personas que tengan al menos una cuenta analizable
  const personas = useMemo(
    () => miembros.filter(m => analizables.some(c => c.propietario === m.uid)),
    [hogar, cuentas]) // eslint-disable-line react-hooks/exhaustive-deps
  const [personaUid, setPersonaUid] = useState(cuentaInicial?.propietario || personas[0]?.uid || null)

  // El foco: una cuenta, o el conjunto de cuentas de la persona.
  // Mezclar monedas daría un total sin sentido, así que el grupo se arma con
  // las cuentas de UNA moneda: pesos si tiene, si no la de su primera cuenta.
  const foco = useMemo(() => {
    if (alcance === 'persona') {
      const suyas = analizables.filter(c => c.propietario === personaUid)
      if (suyas.length === 0) return null
      const moneda = suyas.some(c => (c.moneda || 'ARS') === 'ARS') ? 'ARS' : (suyas[0].moneda || 'ARS')
      const delGrupo = suyas.filter(c => (c.moneda || 'ARS') === moneda)
      const p = personas.find(m => m.uid === personaUid)
      return {
        esPersona: true, moneda,
        nombre: `👤 ${p?.nombre || 'Persona'}`,
        cuentaIds: delGrupo.map(c => c.id),
        excluidas: suyas.length - delGrupo.length,
      }
    }
    if (!cuenta) return null
    return {
      esPersona: false, moneda: cuenta.moneda || 'ARS',
      nombre: `${iconoDeCuenta(cuenta)} ${cuenta.nombre}${cuenta.banco ? ' — ' + cuenta.banco : ''}`,
      cuentaIds: [cuenta.id],
      excluidas: 0,
    }
  }, [alcance, cuenta, personaUid, cuentas]) // eslint-disable-line react-hooks/exhaustive-deps

  const [preset, setPreset] = useState('mes')
  const [desdeCustom, setDesdeCustom] = useState('')
  const [hastaCustom, setHastaCustom] = useState('')
  const [loading, setLoading] = useState(false)
  const [fraseIdx, setFraseIdx] = useState(0)
  const [error, setError] = useState(null)
  const [res, setRes] = useState(null)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  const analizar = async () => {
    if (!foco) { setError(alcance === 'persona' ? 'Elegí una persona' : 'Elegí una cuenta'); return }
    const rango = preset === 'custom' ? { desde: desdeCustom, hasta: hastaCustom } : rangoDePreset(preset)
    if (!rango?.desde || !rango?.hasta) { setError('Elegí un período válido'); return }
    if (rango.desde > rango.hasta) { setError('"Desde" tiene que ser antes que "Hasta"'); return }

    setLoading(true); setError(null); setRes(null)
    const intervalo = setInterval(() => setFraseIdx(i => (i + 1) % FRASES.length), 2200)
    try {
      const { datosParaIA, analisisBase } = armarDatosCuenta(
        comprobantes, foco, rango.desde, rango.hasta, labelCategoria, cuentas)
      if (analisisBase.cantidad_movimientos === 0) {
        setError(`No hay movimientos en ${foco.nombre} en ese período.`)
        return
      }
      const resp = await fetchIA({ text: JSON.stringify(datosParaIA), modo: 'cuenta' })
      if (!resp.ok) throw new Error(`Error ${resp.status}`)
      const json = await resp.json()
      let parsed = json.data || json
      if (typeof parsed === 'string') parsed = JSON.parse(parsed.replace(/```json|```/g, '').trim())
      setRes({
        ...analisisBase,
        analisis_ejecutivo: parsed.analisis_ejecutivo || '',
        alertas: parsed.alertas || [],
        recomendaciones: parsed.recomendaciones || [],
        gastos_hormiga: { ...analisisBase.gastos_hormiga, descripcion: parsed.gastos_hormiga_descripcion || '' },
      })
    } catch (e) {
      console.error(e)
      setError('No pude analizar la cuenta. Probá de nuevo en un rato.')
    } finally {
      clearInterval(intervalo)
      setLoading(false)
    }
  }

  // v2.248.0: el análisis como PDF, para mandarlo por WhatsApp
  const [exportando, setExportando] = useState(false)
  const exportarPDF = async () => {
    if (!res) return
    setExportando(true)
    try {
      const { blob, nombre } = await pdfAnalisisCuenta(res)
      await compartirArchivo(blob, nombre, `Análisis · ${res.entidad} · ${res.periodo}`)
    } catch (e) {
      console.error(e)
      setError('No pude generar el PDF. Probá de nuevo.')
    } finally { setExportando(false) }
  }

  const mo = res?.moneda || foco?.moneda
  const Tabla = ({ titulo, filas, campoNombre = 'nombre', vacio }) => {
    if (!filas?.length) return null
    const total = filas.reduce((s, f) => s + f.total, 0)
    return (
      <div>
        <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-1.5">{titulo}</p>
        <div className="space-y-1">
          {filas.map(f => (
            <div key={f[campoNombre] || f.categoria || f.medio} className="flex items-center justify-between gap-2">
              <span className="text-aux text-gray-700 truncate min-w-0">
                {f[campoNombre] || f.categoria || f.medio}
                {f.cantidad > 1 && <span className="text-gray-500"> ×{f.cantidad}</span>}
              </span>
              <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                {fmt(f.total, mo)}
                <span className="text-gray-500 font-normal"> · {total ? Math.round((f.total / total) * 100) : 0}%</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto"
           style={{ maxHeight: '92dvh' }}>
        <div className="sticky top-0 z-10 p-5 text-white bg-gradient-to-br from-brand-600 to-brand-800">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-titulo font-semibold">🤖 Analizar cuenta</h3>
              <p className="text-aux opacity-80 mt-0.5">
                {res ? `${res.entidad} · ${res.periodo}` : 'La IA lee los movimientos que ya tenés cargados'}
              </p>
            </div>
            <button onClick={onClose} className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg flex-shrink-0">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {analizables.length === 0 && (
            <p className="text-cuerpo text-gray-500 text-center py-4">
              No tenés cuentas para analizar. Creá una en Admin → Mis cuentas.
            </p>
          )}

          {/* Formulario */}
          {!res && !loading && analizables.length > 0 && (
            <>
              {/* v2.248.0: una cuenta suelta, o todo lo de una persona */}
              {personas.length > 0 && (
                <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
                  <button onClick={() => setAlcance('cuenta')}
                          className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                            alcance === 'cuenta' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                          }`}>🏦 Una cuenta</button>
                  <button onClick={() => setAlcance('persona')}
                          className={`flex-1 py-2 rounded-lg text-aux font-semibold transition-all ${
                            alcance === 'persona' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                          }`}>👤 Todo de una persona</button>
                </div>
              )}

              {alcance === 'cuenta' ? (
                <div>
                  <label className="label">¿Qué cuenta?</label>
                  <div className="flex flex-wrap gap-1.5">
                    {analizables.map(c => (
                      <button key={c.id} onClick={() => setCuentaId(c.id)}
                              className={`px-3 py-2 rounded-full text-aux font-medium border transition-colors ${
                                cuentaId === c.id
                                  ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                              }`}>
                        {iconoDeCuenta(c)} {c.nombre}
                        {c.moneda && c.moneda !== 'ARS' && <span className="opacity-70"> · {c.moneda}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="label">¿De quién?</label>
                  <div className="flex flex-wrap gap-1.5">
                    {personas.map(p => (
                      <button key={p.uid} onClick={() => setPersonaUid(p.uid)}
                              className={`px-3 py-2 rounded-full text-aux font-medium border transition-colors ${
                                personaUid === p.uid
                                  ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                              }`}>
                        👤 {p.nombre}
                      </button>
                    ))}
                  </div>
                  {foco?.esPersona && (
                    <p className="text-aux text-gray-500 mt-1.5">
                      Suma {foco.cuentaIds.length} {foco.cuentaIds.length === 1 ? 'cuenta' : 'cuentas'} en {foco.moneda}.
                      Las transferencias entre sus propias cuentas no cuentan: no mueven su patrimonio.
                      {foco.excluidas > 0 && ` Quedan afuera ${foco.excluidas} de otra moneda.`}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="label">¿Qué período?</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {PRESETS.map(p => (
                    <button key={p.id} onClick={() => setPreset(p.id)}
                            className={`px-2 py-2 rounded-lg text-aux font-medium border transition-colors ${
                              preset === p.id
                                ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                            }`}>{p.label}</button>
                  ))}
                </div>
                {preset === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <div>
                      <label className="label">Desde</label>
                      <input type="date" className="input" value={desdeCustom} onChange={(e) => setDesdeCustom(e.target.value)} />
                    </div>
                    <div>
                      <label className="label">Hasta</label>
                      <input type="date" className="input" value={hastaCustom} onChange={(e) => setHastaCustom(e.target.value)} />
                    </div>
                  </div>
                )}
              </div>

              <button onClick={analizar} className="btn-primary w-full justify-center">
                🤖 Analizar este período
              </button>
              <p className="text-aux text-gray-500 text-center">
                Las tarjetas de crédito se analizan desde 💳 Tarjeta → 🤖 Analizar, que mira cuotas y cargos.
              </p>
            </>
          )}

          {loading && (
            <div className="py-10 flex flex-col items-center justify-center text-center">
              <LoadingSpinner />
              <p className="text-cuerpo font-medium text-gray-700 mt-4">{FRASES[fraseIdx]}</p>
              <p className="text-aux text-gray-400 mt-2">Puede tardar unos segundos</p>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-cuerpo text-rose-600">{error}</div>
          )}

          {/* Resultado */}
          {res && (
            <div className="space-y-4">
              {/* Los tres números del flujo */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-emerald-50 text-center">
                  <p className="text-nota uppercase text-emerald-700">Entró</p>
                  <p className="text-aux font-bold text-emerald-700">{fmt(res.entro, mo)}</p>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 text-center">
                  <p className="text-nota uppercase text-rose-700">Salió</p>
                  <p className="text-aux font-bold text-rose-700">{fmt(res.salio, mo)}</p>
                </div>
                <div className={`p-2.5 rounded-xl text-center ${res.neto >= 0 ? 'bg-gray-50' : 'bg-amber-50'}`}>
                  <p className="text-nota uppercase text-gray-500">Neto</p>
                  <p className={`text-aux font-bold ${res.neto >= 0 ? 'text-gray-800' : 'text-amber-800'}`}>
                    {res.neto > 0 ? '+' : ''}{fmt(res.neto, mo)}
                  </p>
                </div>
              </div>

              {/* Lo que salió pero NO se gastó — el matiz que más confunde */}
              {(res.internas.salieron > 0 || res.pagos_de_resumen_de_tarjeta > 0) && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
                  <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
                    De lo que salió, gasto real: {fmt(res.salio_de_verdad, mo)}
                  </p>
                  {res.internas.salieron > 0 && (
                    <p className="text-aux text-gray-600">
                      🔄 {fmt(res.internas.salieron, mo)} se pasaron a otra cuenta tuya — no es gasto
                    </p>
                  )}
                  {res.pagos_de_resumen_de_tarjeta > 0 && (
                    <p className="text-aux text-gray-600">
                      🏷️ {fmt(res.pagos_de_resumen_de_tarjeta, mo)} fueron a pagar el resumen de una tarjeta
                    </p>
                  )}
                  {res.rendimientos > 0 && (
                    <p className="text-aux text-emerald-700">
                      💰 {fmt(res.rendimientos, mo)} los generó la cuenta sola (rendimientos)
                    </p>
                  )}
                </div>
              )}

              {/* Contra el período anterior */}
              {res.periodoAnterior && (
                <div className="p-3 rounded-xl bg-brand-50 border border-brand-100">
                  <p className="text-aux font-semibold text-brand-700 uppercase tracking-wide mb-1">
                    Contra los {res.periodoAnterior.dias} días anteriores
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-aux text-gray-700">
                    <span>Entró {fmt(res.periodoAnterior.entro, mo)}</span>
                    <span>Salió {fmt(res.periodoAnterior.salio, mo)}</span>
                    <span className={res.periodoAnterior.neto >= 0 ? 'text-gray-700' : 'text-amber-700'}>
                      Neto {res.periodoAnterior.neto > 0 ? '+' : ''}{fmt(res.periodoAnterior.neto, mo)}
                    </span>
                  </div>
                </div>
              )}

              {res.analisis_ejecutivo && (
                <div>
                  <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-1.5">📊 Análisis</p>
                  <div className="text-cuerpo text-gray-600 leading-relaxed space-y-2">
                    {res.analisis_ejecutivo.split('\n').filter(Boolean).map((p, i) => <p key={i}>{p}</p>)}
                  </div>
                </div>
              )}

              {res.alertas?.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-aux font-semibold text-amber-800 uppercase tracking-wide mb-1.5">🚨 Alertas</p>
                  <ul className="space-y-1">
                    {res.alertas.map((a, i) => (
                      <li key={i} className="text-aux text-amber-800 flex gap-1.5">
                        <span className="flex-shrink-0">⚠️</span><span>{a}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Tabla titulo="En qué se fue" filas={res.gastos_por_categoria} campoNombre="categoria" />
              <Tabla titulo="De dónde entró" filas={res.fuentes} />
              <Tabla titulo="A dónde se fue" filas={res.destinos} />
              <Tabla titulo="Con qué se pagó" filas={res.medios} campoNombre="medio" />

              {res.gastos_hormiga?.cantidad > 0 && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <p className="text-aux font-semibold text-gray-600">
                    🐜 Gastos hormiga: {fmt(res.gastos_hormiga.total, mo)} en {res.gastos_hormiga.cantidad} consumos chicos
                  </p>
                  {res.gastos_hormiga.descripcion && (
                    <p className="text-aux text-gray-500 mt-0.5">{res.gastos_hormiga.descripcion}</p>
                  )}
                </div>
              )}

              {res.recomendaciones?.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-aux font-semibold text-emerald-800 uppercase tracking-wide mb-1.5">💡 Recomendaciones</p>
                  <ul className="space-y-1">
                    {res.recomendaciones.map((r, i) => (
                      <li key={i} className="text-aux text-emerald-800 flex gap-1.5">
                        <span className="flex-shrink-0">✅</span><span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-aux text-gray-500 text-center">
                Los números salen de tus movimientos cargados; el análisis lo escribe la IA. Verificá antes de decidir.
              </p>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-white p-5 border-t border-gray-100 space-y-2">
          {res && (
            <button onClick={exportarPDF} disabled={exportando}
                    className="w-full justify-center py-2 px-3 rounded-lg text-aux font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors disabled:opacity-50">
              {exportando ? 'Generando PDF...' : '📄 Compartir PDF'}
            </button>
          )}
          <div className="flex gap-2">
            {res && (
              <button onClick={() => { setRes(null); setError(null) }} className="btn-secondary flex-1 justify-center text-aux">
                ↩️ Otro período
              </button>
            )}
            <button onClick={onClose} className="btn-secondary flex-1 justify-center text-aux">Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  )
}
