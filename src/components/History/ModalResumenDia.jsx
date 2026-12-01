// src/components/History/ModalResumenDia.jsx
// v2.223.0: el cierre del día, de un toque en la barra del día.
//
// "¿Cuánto gasté hoy?" es la pregunta más frecuente y la más incómoda de
// responder: había que sumar la lista a ojo. Acá está el número, en qué se
// fue, con qué pagaste y dónde.
//
// v2.224.0: los tres números de arriba son botones. Por defecto se mira lo que
// SALIÓ —es lo que uno quiere controlar—, pero tocando "Entró" el desglose de
// abajo cambia entero y muestra de dónde vino la plata. Y lo que no tocó la
// caja (tarjeta, movimientos entre cuentas propias) se despliega para ver de
// qué compras sale esa suma.
//
// v2.226.0: dentro de "Salió" hay una segunda decisión que estaba escondida
// —¿salió de la caja o cae en el resumen de la tarjeta?— y son dos plata muy
// distintas: una ya no la tenés, la otra la vas a pagar el mes que viene. Ahora
// es una mini tabla de tres celdas que filtra TODO el desglose de abajo.

// v2.227.0: el resumen ya no es de un día suelto — se abre en el día que
// tocaste y desde ahí se recorren los anteriores con la barrita, sin cerrarlo.

import { useEffect, useMemo, useRef, useState } from 'react'
import { formatMonto } from '../../utils/dinero'
import { useCuentas } from '../../context/CuentasContext'
import { resumenDelDia, contraElPromedio, diasConMovimientos, semanaDe } from '../../utils/resumenDia'
import { imagenResumenDia, pdfResumenDia, compartirArchivo } from '../../utils/imagenResumenDia'
import { avisar } from '../UI/Dialogos' // v2.456.0
import { MESES_CORTOS } from '../../utils/fechasMes' // v2.831.0

const COLORES = ['bg-rose-500', 'bg-amber-500', 'bg-brand-500', 'bg-blue-500',
                 'bg-emerald-500', 'bg-orange-500', 'bg-rose-500', 'bg-teal-500']

const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DIAS_ABR = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
               'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MESES_ABR = MESES_CORTOS

// OJO: 'YYYY-MM-DD' se parsea a mano. `new Date(iso)` lo toma como UTC y en
// Argentina devuelve el día anterior.
const partes = (iso) => String(iso || '').split('-').map(Number)
const nombreDia = (iso) => {
  const [y, m, d] = partes(iso)
  if (!y || !m || !d) return 'Sin fecha'
  return `${DIAS_SEM[new Date(y, m - 1, d).getDay()]} ${d} de ${MESES[m - 1]}`
}
const nombreDiaCorto = (iso) => {
  const [y, m, d] = partes(iso)
  if (!y || !m || !d) return '—'
  return { dia: `${DIAS_ABR[new Date(y, m - 1, d).getDay()]} ${d}`, mes: MESES_ABR[m - 1] }
}

// v2.225.0: `cuenta` acota el resumen a UNA cuenta (el detalle de cuenta lo
// usa así). Sin ella, es el día del hogar entero.
//
// v2.267.0: `grupoCuentas` acota a VARIAS cuentas juntas — { nombre, icono,
// cuentas: [...] }—, que es como se mira el día de una persona: todas sus
// cuentas como si fueran una sola. Pasar plata de una cuenta suya a otra suya
// no le mueve el día, y con la suma de impactos eso sale solo.
export default function ModalResumenDia({
  comprobantes, fecha, labelCategoria, cuenta = null, grupoCuentas = null, onClose,
}) {
  // El foco: de qué saldo estamos mirando el día
  const cuentaIds = useMemo(() => {
    if (grupoCuentas?.cuentas?.length) return grupoCuentas.cuentas.map(c => c.id)
    return cuenta?.id ? [cuenta.id] : null
  }, [grupoCuentas, cuenta])
  const hayFoco = !!cuentaIds
  const nombreFoco = grupoCuentas?.nombre || cuenta?.nombre || null
  const iconoFoco  = grupoCuentas?.icono  || cuenta?.icono  || ''
  // v2.226.0: las cuentas hacen falta para saber cuáles son tarjetas de crédito
  const { cuentas } = useCuentas()
  // v2.227.0: el día que se está mirando vive acá adentro
  const [dia, setDia] = useState(fecha)
  useEffect(() => { setDia(fecha) }, [fecha])

  // v2.320.0: la misma pantalla, pero de toda la semana. Un día suelto dice
  // poco: los gastos no se reparten parejo y siempre hay un día flojo después
  // de uno pesado. La semana es la unidad en la que uno realmente vive.
  const [vista, setVista] = useState('dia')     // 'dia' | 'semana'
  const semana = useMemo(() => semanaDe(dia), [dia])
  const esSemana = vista === 'semana'

  const dd = (iso) => { const [, m, d] = String(iso).split('-'); return `${d}/${m}` }

  // v2.320.0: la semana en sus siete días. El total semanal contesta "cuánto
  // fue", pero uno igual quiere ver DÓNDE se fue: casi siempre hay un día que
  // se llevó la mitad, y eso solo se ve partido.
  const porDiaSemana = useMemo(() => {
    if (!esSemana) return []
    const [y, m, d] = semana.desde.split('-').map(Number)
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(y, m - 1, d + i)
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      const rd = resumenDelDia(comprobantes, iso, labelCategoria, { cuentaIds, cuentas })
      return { iso, dow: DIAS_ABR[(i + 1) % 7], entra: rd.entra, sale: rd.sale, tarjeta: rd.totalTarjeta, cant: rd.cantidad }
    })
  }, [esSemana, semana, comprobantes, labelCategoria, cuentaIds, cuentas])
  const etiqueta = esSemana
    ? `Semana del ${dd(semana.desde)} al ${dd(semana.hasta)}`
    : nombreDia(dia)

  const r = useMemo(
    () => esSemana
      ? resumenDelDia(comprobantes, semana.desde, labelCategoria, { cuentaIds, cuentas, hasta: semana.hasta })
      : resumenDelDia(comprobantes, dia, labelCategoria, { cuentaIds, cuentas }),
    [comprobantes, dia, labelCategoria, cuentaIds, cuentas, esSemana, semana])
  const ref = useMemo(
    () => contraElPromedio(comprobantes, dia, 30, cuentaIds, cuentas),
    [comprobantes, dia, cuentaIds, cuentas])
  // Los últimos 90 días con movimientos, para la barrita
  const dias = useMemo(
    () => diasConMovimientos(comprobantes, { cuentaIds, cuentas, limite: 90 }),
    [comprobantes, cuentaIds, cuentas])

  // Qué mitad del día se está mirando
  const [foco, setFoco] = useState('salio')      // 'salio' | 'entro'
  const [sub, setSub] = useState('caja')         // 'caja' | 'credito' | 'todo'
  const [abierto, setAbierto] = useState(null)   // 'tarjeta' | 'internas'
  const [exportando, setExportando] = useState(null)
  const esEntrada = foco === 'entro'

  // Saltar de día: el desplegable abierto era del día anterior
  const irA = (iso) => { if (iso) { setDia(iso); setAbierto(null) } }
  // El día abierto siempre está en la barra, aunque no tenga movimientos
  const diasBarra = useMemo(() => (
    dias.some(d => d.iso === dia)
      ? dias
      : [...dias, { iso: dia, entra: 0, sale: 0, cantidad: 0 }]
          .sort((a, b) => a.iso.localeCompare(b.iso))
  ), [dias, dia])
  const idx = diasBarra.findIndex(d => d.iso === dia)
  const anterior = idx > 0 ? diasBarra[idx - 1].iso : null
  const siguiente = idx < diasBarra.length - 1 ? diasBarra[idx + 1].iso : null

  // La barrita se centra sola en el día elegido. Se mueve `scrollLeft` a mano y
  // no con scrollIntoView, que además arrastraría el scroll vertical del modal.
  const barra = useRef(null)
  const chipActivo = useRef(null)
  useEffect(() => {
    const cont = barra.current, chip = chipActivo.current
    if (!cont || !chip) return
    cont.scrollLeft = chip.offsetLeft - (cont.clientWidth - chip.clientWidth) / 2
  }, [dia, diasBarra])

  // Con el teclado también se puede recorrer
  useEffect(() => {
    const h = (e) => {
      if (e.key === 'ArrowLeft') irA(anterior)
      if (e.key === 'ArrowRight') irA(siguiente)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [anterior, siguiente])

  // El balde de salidas que se está mirando. Si el día no tuvo crédito, la
  // tabla ni aparece y todo sigue siendo la caja de siempre.
  const hayCredito = r.salidas.credito.total > 0 && !hayFoco
  const balde = hayCredito ? (r.salidas[sub] || r.salidas.caja) : r.salidas.caja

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

  // Contra un día normal: es lo que convierte un número en una noticia.
  // Se compara siempre la caja contra la caja, aunque estés mirando el crédito.
  const vsPromedio = (ref && ref.promedio > 0 && r.sale > 0)
    ? Math.round(((r.sale / ref.promedio) - 1) * 100) : null

  const exportar = async (tipo) => {
    setExportando(tipo)
    try {
      const { blob, nombre } = tipo === 'pdf'
        ? await pdfResumenDia(r, etiqueta, foco, nombreFoco, sub)
        : await imagenResumenDia(r, etiqueta, foco, nombreFoco, sub)
      await compartirArchivo(blob, nombre,
        `${nombreFoco ? `${nombreFoco} · ` : ''}${esSemana ? 'Cierre de la semana' : 'Cierre del día'} · ${etiqueta}`)
    } catch (e) {
      console.error(e)
      avisar('No pude generar el archivo. Probá de nuevo.')
    } finally { setExportando(null) }
  }

  // El desglose cambia entero según lo que estés mirando
  const items = esEntrada ? r.fuentes : balde.categorias
  const tituloItems = esEntrada
    ? (hayFoco ? 'De dónde entró' : 'De dónde vino')
    : 'En qué se fue'

  // Qué significa cada balde, dicho en criollo abajo del número grande
  const PIE_BALDE = {
    caja:    'salió de tus cuentas',
    credito: 'cae en el resumen de la tarjeta',
    todo:    'caja + crédito',
  }
  // En un chip no entra "$ 36.600,00": va la versión corta
  const compacto = (v) => {
    const n = Math.abs(Number(v) || 0)
    if (n === 0) return '—'
    if (n >= 1e6) return `$${(n / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 })}M`
    if (n >= 1e3) return `$${(n / 1e3).toLocaleString('es-AR', { maximumFractionDigits: 0 })}k`
    return `$${Math.round(n)}`
  }

  const CELDAS = [
    { id: 'caja',    label: '💵 De la caja', d: r.salidas.caja,
      txt: 'text-rose-700',   fondo: 'bg-rose-50' },
    { id: 'credito', label: '🏷️ Crédito',    d: r.salidas.credito,
      txt: 'text-brand-700', fondo: 'bg-brand-50' },
    { id: 'todo',    label: 'Σ Todo',        d: r.salidas.todo,
      txt: 'text-gray-700',   fondo: 'bg-gray-50' },
  ]

  const Tile = ({ id, label, valor, activo, colorTxt, colorFondo }) => (
    <button onClick={() => setFoco(id)}
            className={`p-2.5 rounded-xl text-center transition-all border ${
              activo ? `${colorFondo} border-current ring-2 ring-offset-1 ring-gray-300`
                     : `${colorFondo} border-transparent opacity-60 hover:opacity-100`
            }`}>
      <p className={`text-nota uppercase ${colorTxt}`}>{activo && '✓ '}{label}</p>
      <p className={`text-aux font-bold ${colorTxt}`}>{valor}</p>
    </button>
  )

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.55)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up overflow-y-auto"
           style={{ maxHeight: '92dvh' }}>

        <div className="sticky top-0 z-10 p-5 text-white bg-gradient-to-br from-slate-700 to-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-aux uppercase tracking-wide opacity-70">
                {nombreFoco ? `${iconoFoco} ${nombreFoco}`.trim() : (esSemana ? 'Cierre de la semana' : 'Cierre del día')}
              </p>
              <h3 className="text-titulo font-semibold capitalize truncate">{etiqueta}</h3>
            </div>
            {/* v2.320.0: el mismo cierre, de un día o de la semana entera */}
            <div className="flex gap-0.5 p-0.5 bg-white/15 rounded-lg flex-shrink-0">
              {[{ id: 'dia', label: 'Día' }, { id: 'semana', label: 'Semana' }].map(o => (
                <button key={o.id} onClick={() => setVista(o.id)}
                        className={`px-2 py-2 rounded-md text-aux font-semibold transition-colors ${
                          vista === o.id ? 'bg-white text-slate-800' : 'text-white/75 hover:text-white'
                        }`}>{o.label}</button>
              ))}
            </div>
            <button onClick={onClose}
                    className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg flex-shrink-0">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <p className="text-2xl font-bold mt-2">
            {esEntrada ? formatMonto(r.entra) : `−${formatMonto(balde.total)}`}
          </p>
          <p className="text-aux opacity-80">
            {esEntrada
              ? `${r.cantidad} ${r.cantidad === 1 ? 'movimiento' : 'movimientos'}`
                + (r.sale > 0 ? ` · salió ${formatMonto(r.sale)}` : '')
              : `${balde.cantidad} ${balde.cantidad === 1 ? 'movimiento' : 'movimientos'}`
                + (hayCredito ? ` · ${PIE_BALDE[sub]}` : '')
                + (r.entra > 0 ? ` · entró ${formatMonto(r.entra)}` : '')}
          </p>

          {/* v2.227.0: la barrita de días. Se queda pegada arriba con el
              encabezado, así se puede saltar de día sin subir el scroll. */}
          {esSemana && (
            <p className="text-aux opacity-70 mt-1">
              Del {dd(semana.desde)} al {dd(semana.hasta)} · tocá un día abajo para cambiar de semana
            </p>
          )}
          {diasBarra.length > 1 && (
            <div className="flex items-center gap-1 mt-3 -mb-1">
              <button onClick={() => irA(anterior)} disabled={!anterior} aria-label="Día anterior"
                      className="flex-shrink-0 w-6 h-11 rounded-lg text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:hover:bg-transparent text-cuerpo">
                ‹
              </button>
              <div ref={barra} className="flex-1 flex gap-1 overflow-x-auto scroll-tira scroll-smooth">
                {diasBarra.map((d, i) => {
                  const activo = d.iso === dia
                  const { dia: corto, mes } = nombreDiaCorto(d.iso)
                  // El mes solo cuando cambia: repetirlo en cada chip los
                  // ensancha al pedo y hace más lento encontrar el día
                  const cambiaMes = i === 0 || d.iso.slice(0, 7) !== diasBarra[i - 1].iso.slice(0, 7)
                  const monto = esEntrada ? d.entra : d.sale
                  return (
                    <button key={d.iso} ref={activo ? chipActivo : null} onClick={() => irA(d.iso)}
                            className={`flex-shrink-0 px-2 py-2 rounded-lg text-center transition-colors ${
                              activo ? 'bg-white text-slate-900'
                                     : 'bg-white/10 text-white/70 hover:bg-white/20'}`}>
                      <p className="text-aux font-semibold leading-tight whitespace-nowrap">
                        {corto}{cambiaMes && (
                          <span className={activo ? 'text-gray-500' : 'text-white/40'}> {mes}</span>
                        )}
                      </p>
                      <p className={`text-nota leading-tight ${activo ? 'text-gray-500' : 'text-white/45'}`}>
                        {compacto(monto)}
                      </p>
                    </button>
                  )
                })}
              </div>
              <button onClick={() => irA(siguiente)} disabled={!siguiente} aria-label="Día siguiente"
                      className="flex-shrink-0 w-6 h-11 rounded-lg text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:hover:bg-transparent text-cuerpo">
                ›
              </button>
            </div>
          )}
        </div>

        {r.vacio ? (
          <div className="p-8 text-center">
            <div className="text-3xl mb-2">🌙</div>
            <p className="text-cuerpo text-gray-600">Sin movimientos ese día</p>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {/* Cómo viene contra un día cualquiera */}
            {!esSemana && !esEntrada && vsPromedio !== null && (
              <div className={`p-3 rounded-xl border ${
                vsPromedio > 20 ? 'border-rose-200 bg-rose-50'
                  : vsPromedio < -20 ? 'border-emerald-200 bg-emerald-50'
                  : 'border-gray-200 bg-gray-50'}`}>
                <p className="text-aux leading-relaxed text-gray-800">
                  {vsPromedio > 20
                    ? `🔺 Salió un ${vsPromedio}% más que un día normal`
                    : vsPromedio < -20
                    ? `🔻 Salió un ${Math.abs(vsPromedio)}% menos que un día normal`
                    : '➡️ Un día parecido a los demás'}
                  <span className="text-gray-500">
                    {' '}(promedio {formatMonto(ref.promedio)} {ref.dias === 1
                      ? 'del último día' : `en los últimos ${ref.dias} días`}
                    {hayFoco ? (grupoCuentas ? ' con salidas de estas cuentas' : ' con salidas de esta cuenta') : ' con gastos'})
                  </span>
                </p>
              </div>
            )}

            {/* v2.320.0: la semana partida en días */}
            {esSemana && porDiaSemana.some(d2 => d2.cant > 0) && (() => {
              const max = Math.max(...porDiaSemana.map(d2 => d2.sale + d2.tarjeta), 1)
              return (
                <div className="p-3 rounded-xl border border-gray-200 bg-gray-50">
                  <p className="text-aux uppercase tracking-wide text-gray-500 mb-2">Día por día</p>
                  <div className="space-y-1">
                    {porDiaSemana.map(d2 => (
                      <button key={d2.iso} onClick={() => { setDia(d2.iso); setVista('dia') }}
                              title="Ver el detalle de este día"
                              className={`w-full flex items-center gap-2 px-1.5 py-2 rounded-lg transition-colors ${
                                d2.cant > 0 ? 'hover:bg-white' : 'opacity-40'
                              }`}>
                        <span className="text-aux font-mono text-gray-500 w-14 text-left flex-shrink-0">
                          {d2.dow} {dd(d2.iso).slice(0, 2)}
                        </span>
                        <span className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden flex gap-px">
                          {d2.sale > 0 && (
                            <span className="bg-rose-400 h-full" style={{ width: `${(d2.sale / max) * 100}%` }} />
                          )}
                          {d2.tarjeta > 0 && (
                            <span className="bg-orange-300 h-full" style={{ width: `${(d2.tarjeta / max) * 100}%` }} />
                          )}
                        </span>
                        <span className="text-aux font-semibold text-gray-700 w-20 text-right flex-shrink-0 tabular-nums">
                          {d2.cant === 0 ? '—' : formatMonto(d2.sale + d2.tarjeta)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="text-nota text-gray-500 mt-1.5 leading-relaxed">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-400 mr-1" />salió de la caja
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-300 ml-2 mr-1" />con tarjeta
                    · tocá un día para verlo entero
                  </p>
                </div>
              )
            })()}

            {/* v2.224.0: los tres números filtran el desglose de abajo */}
            <div className="grid grid-cols-3 gap-2">
              <Tile id="entro" label="Entró" valor={formatMonto(r.entra)} activo={esEntrada}
                    colorTxt="text-emerald-700" colorFondo="bg-emerald-50" />
              <Tile id="salio" label="Salió" valor={formatMonto(r.sale)} activo={!esEntrada}
                    colorTxt="text-rose-700" colorFondo="bg-rose-50" />
              <div className={`p-2.5 rounded-xl text-center ${r.neto >= 0 ? 'bg-gray-50' : 'bg-amber-50'}`}>
                <p className="text-nota text-gray-500 uppercase">Neto</p>
                <p className={`text-aux font-bold ${r.neto >= 0 ? 'text-gray-800' : 'text-amber-800'}`}>
                  {r.neto > 0 ? '+' : ''}{formatMonto(r.neto)}
                </p>
              </div>
            </div>

            {/* v2.319.0: un día de PURAS compras con tarjeta daba los tres tiles
                en cero y parecía que no habías gastado nada. La tarjeta no toca
                la caja —eso es correcto— pero el gasto existió, así que hay que
                decirlo con todas las letras en vez de mostrar $0 y callarse. */}
            {r.entra === 0 && r.sale === 0 && r.totalTarjeta > 0 && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200">
                <p className="text-aux text-orange-900 leading-relaxed">
                  🏷️ Ese día no entró ni salió plata de la caja, pero gastaste{' '}
                  <strong>{formatMonto(r.totalTarjeta)}</strong> con tarjeta de crédito
                  {r.conTarjeta.length > 1 ? ` en ${r.conTarjeta.length} compras` : ''}.
                  Esa plata sale cuando pagues el resumen, no hoy.
                </p>
              </div>
            )}

            {/* v2.226.0: la mini tabla que parte las salidas en caja y crédito */}
            {!esEntrada && hayCredito && (
              <div>
                <div className="grid grid-cols-3 rounded-xl overflow-hidden border border-gray-200 divide-x divide-gray-200">
                  {CELDAS.map(cel => (
                    <button key={cel.id} onClick={() => setSub(cel.id)}
                            className={`p-2 text-center transition-colors ${
                              sub === cel.id ? cel.fondo : 'bg-white hover:bg-gray-50'}`}>
                      <p className={`text-nota uppercase tracking-wide ${
                        sub === cel.id ? cel.txt : 'text-gray-500'}`}>
                        {sub === cel.id && '✓ '}{cel.label}
                      </p>
                      <p className={`text-aux font-bold ${
                        sub === cel.id ? cel.txt : 'text-gray-500'}`}>
                        {formatMonto(cel.d.total)}
                      </p>
                      <p className="text-nota text-gray-500">
                        {cel.d.cantidad} {cel.d.cantidad === 1 ? 'mov' : 'movs'}
                      </p>
                    </button>
                  ))}
                </div>
                <p className="text-aux text-gray-500 mt-1.5 leading-relaxed">
                  {sub === 'credito'
                    ? '🏷️ Esta plata todavía la tenés: se paga con el resumen del mes que viene.'
                    : sub === 'todo'
                    ? 'Σ Todo lo que compraste hoy, sin importar si ya se pagó o cae en el resumen.'
                    : '💵 Lo que efectivamente se fue de tus cuentas hoy.'}
                </p>
                {/* Los que están acá por la cuenta y no por el tipo: conviene
                    arreglarlos, porque el resumen de la tarjeta mira el tipo */}
                {sub === 'credito' && r.creditoPorCuenta.length > 0 && (
                  <p className="text-aux text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5 leading-relaxed">
                    ⚠️ {r.creditoPorCuenta.length === 1
                      ? 'Hay 1 movimiento cargado'
                      : `Hay ${r.creditoPorCuenta.length} movimientos cargados`} como QR o débito
                    pero con una tarjeta de crédito como cuenta de origen
                    ({r.creditoPorCuenta.map(c => c.receptor || 'sin nombre').join(', ')}).
                    Los cuento acá, pero editalos a "crédito" para que caigan bien en el resumen y las cuotas.
                  </p>
                )}
              </div>
            )}

            {/* El desglose: de qué se compone la mitad que estás mirando */}
            {items.length > 0 ? (
              <div>
                <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  {tituloItems}
                </p>
                <div className="flex h-3 rounded-full overflow-hidden mb-2">
                  {items.map((c, i) => (
                    <div key={c.clave} className={COLORES[i % COLORES.length]}
                         style={{ width: `${c.pct}%` }} title={`${c.label} ${c.pct}%`} />
                  ))}
                </div>
                <div className="space-y-1">
                  {items.map((c, i) => (
                    <div key={c.clave} className="flex items-center justify-between gap-2">
                      <span className="text-aux text-gray-700 truncate flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${COLORES[i % COLORES.length]}`} />
                        {c.label}
                      </span>
                      <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                        {formatMonto(c.total)}
                        <span className="text-gray-500 font-normal"> · {c.pct}%</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-aux text-gray-500 py-3 text-center bg-gray-50 rounded-lg">
                {esEntrada ? 'Ese día no entró plata' : 'Ese día no hubo gastos'}
              </p>
            )}

            {/* Por qué vía entró (solo en ingresos) */}
            {esEntrada && r.clasesIngreso?.length > 0 && (
              <div>
                <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  Cómo entró
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {r.clasesIngreso.map(c => (
                    <span key={c.label} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-aux text-emerald-800">
                      {c.label}: <strong>{formatMonto(c.total)}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Con qué se pagó (solo en egresos) */}
            {!esEntrada && balde.medios.length > 0 && (
              <div>
                <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  Con qué pagaste
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {balde.medios.map(m => (
                    <span key={m.id} className="px-2.5 py-1 rounded-lg bg-gray-100 text-aux text-gray-700">
                      {m.icono} {m.label}: <strong>{formatMonto(m.total)}</strong>
                      <span className="text-gray-500"> ({m.cantidad})</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Dónde / quién */}
            {(esEntrada ? r.ingresos : balde.items).length > 0 && (
              <div>
                <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide mb-2">
                  {esEntrada ? 'Los movimientos' : sub === 'credito' ? 'Las compras' : 'Dónde'}
                </p>
                <div className="space-y-1 max-h-40 overflow-y-auto scroll-lista">
                  {esEntrada
                    ? r.ingresos.map(c => (
                        <div key={c.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-emerald-50/70 rounded-lg">
                          <div className="min-w-0">
                            <p className="text-aux text-gray-800 truncate">{c.emisor || 'Sin origen'}</p>
                            <p className="text-nota text-gray-500">{c.hora || ''} {c.concepto ? `· ${String(c.concepto).slice(0, 30)}` : ''}</p>
                          </div>
                          <span className="text-aux font-semibold text-emerald-700 flex-shrink-0">
                            +{formatMonto(c.monto, c.moneda)}
                          </span>
                        </div>
                      ))
                    : sub === 'credito'
                    /* En crédito interesa cada compra: la hora y en cuántas cuotas
                       quedó, que es lo que va a aparecer en el resumen */
                    ? balde.items.map(c => (
                        <div key={c.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-brand-50/70 rounded-lg">
                          <div className="min-w-0">
                            <p className="text-aux text-gray-800 truncate">{c.receptor || 'Sin nombre'}</p>
                            <p className="text-nota text-gray-500">
                              {c.hora || ''}
                              {Number(c.cuotas) > 1 && ` · ${c.cuotas} cuotas`}
                              {c.via_qr && ' · QR'}
                            </p>
                          </div>
                          <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                            {formatMonto(c.monto, c.moneda)}
                          </span>
                        </div>
                      ))
                    : balde.lugares.map(l => (
                        <div key={l.nombre} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-gray-50 rounded-lg">
                          <span className="text-aux text-gray-700 truncate">{l.nombre}</span>
                          <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                            {formatMonto(l.total)}
                          </span>
                        </div>
                      ))}
                </div>
                {!esEntrada && balde.mayor && balde.lugares.length > 1 && (
                  <p className="text-aux text-gray-500 mt-1.5">
                    Lo más caro del día: <strong>{balde.mayor.nombre}</strong> · {formatMonto(balde.mayor.monto)}
                  </p>
                )}
              </div>
            )}

            {/* v2.224.0: lo que no tocó la caja, ahora desplegable */}
            {!esEntrada && ((r.totalTarjeta > 0 && sub === 'caja') || r.totalInternas > 0) && (
              <div className="p-2.5 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                <p className="text-aux font-semibold text-gray-500 uppercase tracking-wide">
                  {/* v2.288.0: mirando una cuenta sí salió de ella — lo que no
                      es, es un gasto: la plata cambió de bolsillo */}
                  {hayFoco ? 'No es gasto (pero movió el saldo)' : 'No salió de la caja hoy'}
                </p>

                {/* Con la tabla de arriba, en el balde de crédito esto sobra:
                    todo el desglose YA es la tarjeta */}
                {r.totalTarjeta > 0 && sub === 'caja' && (
                  <div>
                    <button onClick={() => setAbierto(a => a === 'tarjeta' ? null : 'tarjeta')}
                            className="w-full flex items-center justify-between gap-2 text-left">
                      <span className="text-aux text-gray-700">
                        ▭ <strong>{formatMonto(r.totalTarjeta)}</strong> con tarjeta de crédito
                        <span className="text-gray-500"> — se paga con el resumen</span>
                      </span>
                      <span className="text-aux text-gray-500 flex-shrink-0">
                        {abierto === 'tarjeta' ? '▲' : `▼ ${r.conTarjeta.length}`}
                      </span>
                    </button>
                    {abierto === 'tarjeta' && (
                      <div className="mt-1.5 space-y-1">
                        {r.conTarjeta.map(c => (
                          <div key={c.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white rounded-lg">
                            <div className="min-w-0">
                              <p className="text-aux text-gray-800 truncate">
                                {c.receptor || 'Sin nombre'}
                              </p>
                              <p className="text-nota text-gray-500">
                                {c.hora || ''}
                                {Number(c.cuotas) > 1 && ` · ${c.cuotas} cuotas`}
                              </p>
                            </div>
                            <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                              {formatMonto(c.monto, c.moneda)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {r.totalInternas > 0 && (
                  <div>
                    <button onClick={() => setAbierto(a => a === 'internas' ? null : 'internas')}
                            className="w-full flex items-center justify-between gap-2 text-left">
                      <span className="text-aux text-gray-700">
                        🔄 <strong>{formatMonto(r.totalInternas)}</strong> movidos entre tus cuentas
                        <span className="text-gray-500"> — no es gasto</span>
                        {/* v2.288.0: de una cuenta se ve para qué lado fue */}
                        {hayFoco && (r.internasSale > 0 || r.internasEntra > 0) && (
                          <span className="block text-aux text-gray-500">
                            {r.internasSale > 0 && <>salieron {formatMonto(r.internasSale)}</>}
                            {r.internasSale > 0 && r.internasEntra > 0 && ' · '}
                            {r.internasEntra > 0 && <>entraron {formatMonto(r.internasEntra)}</>}
                          </span>
                        )}
                      </span>
                      <span className="text-aux text-gray-500 flex-shrink-0">
                        {abierto === 'internas' ? '▲' : `▼ ${r.internas.length}`}
                      </span>
                    </button>
                    {abierto === 'internas' && (
                      <div className="mt-1.5 space-y-1">
                        {r.internas.map(c => (
                          <div key={c.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white rounded-lg">
                            <p className="text-aux text-gray-800 truncate min-w-0">
                              {c.emisor || '—'} → {c.receptor || '—'}
                            </p>
                            <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                              {formatMonto(c.monto, c.moneda)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <div className="sticky bottom-0 bg-white p-5 border-t border-gray-100 space-y-2">
          {!r.vacio && (
            <div className="flex gap-2">
              <button onClick={() => exportar('imagen')} disabled={!!exportando}
                      className="flex-1 justify-center py-2 px-3 rounded-lg text-aux font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors disabled:opacity-50">
                {exportando === 'imagen' ? 'Generando...' : '🖼️ Imagen'}
              </button>
              <button onClick={() => exportar('pdf')} disabled={!!exportando}
                      className="flex-1 justify-center py-2 px-3 rounded-lg text-aux font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors disabled:opacity-50">
                {exportando === 'pdf' ? 'Generando...' : '📄 PDF'}
              </button>
            </div>
          )}
          <button onClick={onClose} className="btn-secondary w-full justify-center text-aux">Cerrar</button>
        </div>
      </div>
    </div>
  )
}
