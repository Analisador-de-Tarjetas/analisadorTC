// src/components/History/ModalTrazabilidad.jsx
// v2.915.0: 🔎 SEGUIR LA PLATA — qué pasó en la cuenta después de un ingreso.
//
// Se abre desde la ficha de un ingreso (cualquier pantalla que la abra) o
// desde el detalle de una cuenta (eligiendo el ingreso). Todo lo que se ve
// sale de `trazabilidadDeIngreso` (utils/trazabilidad.js): esta pantalla no
// suma nada. Solo LEE: no escribe ni guarda la trazabilidad.
//
// ⚠️ Cuenta cómo cambió el SALDO de la cuenta, no "qué se pagó con ese
// ingreso": en la cuenta la plata se mezcla, y se dice así.
//
// "↪️ Seguir en <cuenta>" en una transferencia a otra cuenta tuya arranca el
// mismo análisis del otro lado (ahí esa transferencia ES el ingreso).
import { Suspense, useMemo, useState } from 'react'
import { pantalla } from '../../utils/pantallaLazy' // v2.915.0
import { createPortal } from 'react-dom'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCuentas } from '../../context/CuentasContext'
import { useCategorias } from '../../context/CategoriasContext'
import ModalBase from '../UI/ModalBase'
import { formatMonto } from '../../utils/dinero'
import { fechaCorta, hoyISO } from '../../utils/fechas'
import { fechaReal } from '../../utils/flujo'
import { nombreParaMostrar } from '../../utils/nombreMovimiento'
import { varianteComprobante } from '../../utils/tiposComprobante'
import { trazabilidadDeIngreso, ingresosParaSeguir, CLASES_TRAZA, FILTROS_TRAZA, pasaFiltroTraza, tipoDeClase, direccionDelRenglon } from '../../utils/trazabilidad'
import { useRecordado } from '../../hooks/useRecordado'
import BotonPDF from '../UI/BotonPDF'
import { informeTrazabilidad } from '../../utils/pdf/informes/trazabilidad' // v2.919.0

// La ficha va lazy: ella también abre esta pantalla (sin ciclo de imports)
const ComprobanteModal = pantalla(() => import('./ComprobanteModal'))

// v2.916.0: tres estados, y ninguno dice que cada peso del ingreso está
// identificado — en la cuenta la plata se mezcla.
const ESTADOS = {
  conciliado:    { icono: '✅', texto: 'Conciliado: los saldos cierran con los movimientos cargados y con el saldo de la app', clase: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
  diferencia:    { icono: '❌', texto: 'Diferencia detectada: los movimientos no reconstruyen el saldo', clase: 'bg-rose-50 border-rose-200 text-rose-900' },
  noVerificable: { icono: '⚠️', texto: 'No se puede verificar: los importes son reales, pero algún saldo puede no ser exacto', clase: 'bg-amber-50 border-amber-200 text-amber-900' },
}
// v2.918.0: un color por TIPO, para distinguir las filas y los renglones de un
// vistazo. ⚠️ Es una escala CATEGÓRICA (como ESTILOS_PLAN): los tonos tienen que
// ser distintos entre sí y no son el rol del color. Lo que entra / sale lo
// siguen diciendo el signo y el verde / rojo del importe.
const COLOR_TIPO = {
  ingresos:     { borde: 'border-l-emerald-500', fondo: 'bg-emerald-50', caja: 'border-emerald-200' },
  rendimientos: { borde: 'border-l-teal-500',    fondo: 'bg-teal-50',    caja: 'border-teal-200' },
  gastos:       { borde: 'border-l-orange-500',  fondo: 'bg-orange-50',  caja: 'border-orange-200' },
  tarjeta:      { borde: 'border-l-purple-500',  fondo: 'bg-purple-50',  caja: 'border-purple-200' },
  terceros:     { borde: 'border-l-rose-500',    fondo: 'bg-rose-50',    caja: 'border-rose-200' },
  propias:      { borde: 'border-l-blue-500',    fondo: 'bg-blue-50',    caja: 'border-blue-200' },
  cambios:      { borde: 'border-l-amber-500',   fondo: 'bg-amber-50',   caja: 'border-amber-200' },
  ajustes:      { borde: 'border-l-slate-500',   fondo: 'bg-slate-100',  caja: 'border-slate-200' },
}
const SIN_COLOR = { borde: 'border-l-gray-200', fondo: 'bg-gray-50', caja: 'border-gray-200' }
const colorDeClase = (clase) => clase === 'origen' ? { ...SIN_COLOR, borde: 'border-l-brand-500' } : COLOR_TIPO[tipoDeClase(clase)] || SIN_COLOR

const claseDestino = (t) => t.renglones.at(-1)?.clase || 'tercero'
const cuando = (c) => `${fechaCorta(fechaReal(c))}${c.hora ? ` · ${c.hora}` : ''}`

export function Renglon({ r, moneda, destacado, abierto, onAbrir, onFicha, onSeguir, nombreCat }) {
  const cl = CLASES_TRAZA[r.clase]
  const v = varianteComprobante(r.c)
  const color = r.clase === 'ajuste' || r.clase === 'cambio' ? 'text-gray-800' : r.impacto > 0 ? 'text-emerald-700' : 'text-rose-700'
  const om = r.otraMoneda
  const dir = direccionDelRenglon(r)
  return (
    <li className={`border-t border-gray-100 first:border-0 border-l-4 ${colorDeClase(r.clase).borde} ${destacado}`} data-renglon-traza={r.c.id} data-clase-traza={r.clase}>
      <button type="button" onClick={onAbrir} aria-expanded={abierto} className="w-full flex items-start gap-2 px-3 py-2 text-left">
        <span className="text-titulo leading-none mt-0.5" aria-hidden="true">{cl.icono}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-cuerpo text-gray-900 break-words">{nombreParaMostrar(r.c, v.label)}</span>
          <span className="block text-nota text-gray-600">
            {cuando(r.c)} · {cl.label}
            {r.ordenIncierto && <span className="text-amber-700 font-semibold"> · orden incierto</span>}
            {r.enBase && <span className="text-amber-700 font-semibold"> · ya en el saldo de partida</span>}
          </span>
          {dir && (
            <span className="mt-0.5 inline-flex max-w-full rounded-md bg-blue-100 px-1.5 py-0.5 text-nota font-semibold text-blue-900 break-words"
                  data-direccion-traza={dir.sentido}>
              {dir.sentido === 'desde' ? '⬅️ Vino desde ' : '➡️ Fue hacia '}
              {dir.cuenta || 'una cuenta tuya (el movimiento no dice cuál)'}
            </span>
          )}
          {r.c.concepto && <span className="block text-nota text-gray-500 break-words">📝 {r.c.concepto}</span>}
          {om?.monto && (
            <span className="block text-nota text-gray-600" data-otra-moneda>
              💱 {r.impacto < 0 ? 'Entraron' : 'Salieron'} {formatMonto(om.monto, om.moneda)}
              {' · '}{om.tasa ? <span data-tasa-cambio>tipo de cambio registrado {formatMonto(om.tasa.valor, 'ARS')} por {om.tasa.por}</span> : 'sin tipo de cambio registrado'}
            </span>
          )}
        </span>
        <span className="flex-shrink-0 text-right">
          <span className={`block text-cuerpo font-semibold tabular-nums ${color}`}>
            {r.impacto > 0 ? '+' : '−'}{formatMonto(Math.abs(r.impacto), moneda)}
          </span>
          {r.saldo !== null && <span className="block text-nota text-gray-500 tabular-nums" data-saldo-renglon>saldo {formatMonto(r.saldo, moneda)}</span>}
        </span>
      </button>
      {abierto && (
        <div className="px-3 pb-3 pl-10 space-y-1 text-aux text-gray-700" data-detalle-traza>
          <p>{v.icon} {v.label}{r.c.categoria ? ` · ${nombreCat(r.c.categoria)}` : ''}</p>
          {r.c.numero_operacion && <p className="text-nota text-gray-500">N° de operación {r.c.numero_operacion}</p>}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button type="button" onClick={onFicha} data-abrir-ficha-traza
                    className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-aux font-semibold text-gray-700">🧾 Ver la ficha</button>
            {onSeguir && (
              <button type="button" onClick={onSeguir} data-seguir-en={r.contraparte.cuentaId}
                      className="px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 text-aux font-semibold text-blue-800">↪️ Seguir en {r.contraparte.nombre}</button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

/**
 * Lo que pasó por tipo (de `resumenPorTipo`). v2.917.0: cada fila se
 * despliega con SUS renglones (los de la línea de tiempo, en su orden) y se
 * dibujan con `renglon(r)`, el mismo renglón de la cronología: abrir una fila
 * no suma nada ni cambia ningún número. Abrir/cerrar es estado de la pantalla.
 */
export function FilasPorTipo({ filas, fmt, vacio, abiertas = [], onAlternar = () => {}, renglon }) {
  if (!filas.some(f => f.cantidad)) return <p className="text-aux text-gray-600" data-sin-movimientos-traza>{vacio}</p>
  return (
    <ul className="space-y-1.5">
      {filas.map(f => {
        const abierta = abiertas.includes(f.id)
        if (!f.cantidad) return (
          <li key={f.id} data-tipo-traza={f.id} data-vacio className={`flex items-baseline justify-between gap-2 py-2 pl-2 pr-2 text-aux rounded-r-lg border-l-4 ${SIN_COLOR.borde} ${SIN_COLOR.fondo}`}>
            <span className="text-gray-600 min-w-0">{f.icono} {f.label}</span>
            <span className="text-nota text-gray-500 flex-shrink-0">Sin movimientos</span>
          </li>
        )
        const col = COLOR_TIPO[f.id] || SIN_COLOR
        const partes = f.entran.length && f.salen.length
          ? [{ id: 'entran', titulo: `Entraron (${f.entran.length})`, rs: f.entran }, { id: 'salen', titulo: `Salieron (${f.salen.length})`, rs: f.salen }]
          : [{ id: 'todos', titulo: null, rs: f.renglones }]
        return (
          <li key={f.id} data-tipo-traza={f.id} className={`rounded-r-lg border-l-4 ${col.borde} ${col.fondo}`}>
            <button type="button" onClick={() => onAlternar(f.id)} aria-expanded={abierta} data-abrir-tipo={f.id}
                    className="w-full flex items-start justify-between gap-2 py-2 pl-2 pr-2 text-left text-aux">
              <span className="min-w-0">
                <span className="text-gray-800">{f.icono} {f.label}</span>
                <span className="text-nota text-gray-500" data-cantidad-tipo> · {f.cantidad} mov.</span>
                {f.nota && <span className="block text-nota text-gray-500" data-nota-tipo={f.id}>{f.nota}</span>}
              </span>
              <span className="flex items-start gap-1.5 flex-shrink-0">
                <span className="tabular-nums text-right">
                  {f.entra > 0 && <span className="block text-emerald-700 font-semibold">+{fmt(f.entra)}</span>}
                  {f.sale > 0 && <span className="block text-rose-700 font-semibold">−{fmt(f.sale)}</span>}
                </span>
                <span className="text-gray-500" aria-hidden="true">{abierta ? '▴' : '▾'}</span>
              </span>
            </button>
            {abierta && (
              <div className={`mx-1.5 mb-1.5 rounded-lg border ${col.caja} bg-white overflow-hidden`} data-detalle-tipo={f.id}>
                {partes.map(p => (
                  <div key={p.id} data-parte-tipo={p.id}>
                    {p.titulo && <p className={`px-3 pt-2 text-nota font-semibold ${p.id === 'entran' ? 'text-emerald-700' : 'text-rose-700'}`}>{p.id === 'entran' ? '⬅️ ' : '➡️ '}{p.titulo}</p>}
                    <ol>{p.rs.map(r => renglon(r))}</ol>
                  </div>
                ))}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export default function ModalTrazabilidad({ origen: origenInicial = null, cuentaId: cuentaInicial = null, onClose }) {
  const { comprobantes = [] } = useDirectorio() || {}
  const { cuentas = [] } = useCuentas() || {}
  const { categorias = [] } = useCategorias() || {}
  const nombreCat = (v) => categorias.find(c => c.value === v)?.label || v
  // Una pila para "↪️ Seguir en…" y volver
  const [pila, setPila] = useState(() => [{ origenId: origenInicial?.id || null, cuentaId: cuentaInicial || origenInicial?.cuenta_destino_id || null }])
  const paso = pila[pila.length - 1]
  const [hasta, setHasta] = useState({ tipo: 'ultimo' })
  const [abierto, setAbierto] = useState(null)
  const [ficha, setFicha] = useState(null)
  const [ver, setVer] = useState('todas') // FILTROS_TRAZA
  const [verCuenta, setVerCuenta] = useState(false)
  const [verExportar, setVerExportar] = useState(false)
  // v2.917.0: qué filas por tipo están abiertas y qué renglón adentro de ellas
  // v2.918.0: qué tipos quedan abiertos y si la línea de tiempo está plegada
  // los recuerda ESTE teléfono (como los otros paneles): no se guarda en la base.
  const [tiposGuardados, setTiposAbiertos] = useRecordado('gf_traza_tipos_abiertos', [])
  const tiposAbiertos = Array.isArray(tiposGuardados) ? tiposGuardados : []
  const [lineaAbierta, setLineaAbierta] = useRecordado('gf_traza_linea_abierta', true)
  const alternarTipo = (id) => setTiposAbiertos(a => { const l = Array.isArray(a) ? a : []; return l.includes(id) ? l.filter(x => x !== id) : [...l, id] })

  // El ingreso por su id REAL, en su versión viva (si se editó, se ve lo nuevo)
  const origen = useMemo(() => comprobantes.find(c => c.id === paso.origenId)
    || (paso.origenId === origenInicial?.id ? origenInicial : null), [comprobantes, paso.origenId, origenInicial])
  const cuenta = cuentas.find(c => c.id === paso.cuentaId) || null
  const t = useMemo(() => origen ? trazabilidadDeIngreso({ origen, cuentaId: paso.cuentaId, comprobantes, cuentas, hasta }) : null,
    [origen, paso.cuentaId, comprobantes, cuentas, hasta])
  const moneda = t?.moneda || cuenta?.moneda || 'ARS'
  const fmt = (v) => formatMonto(v, moneda)
  const ir = (nuevo) => { setPila(p => [...p, nuevo]); setHasta({ tipo: 'ultimo' }); setAbierto(null); setVer('todas') }
  const volver = () => { setPila(p => p.slice(0, -1)); setHasta({ tipo: 'ultimo' }); setAbierto(null) }

  const contenido = !origen ? (
    // Desde la cuenta: primero se elige cuál ingreso seguir
    <div className="space-y-2" data-elegir-ingreso-lista>
      <p className="text-aux text-gray-600">Elegí el ingreso que querés seguir: se arma qué pasó en {cuenta?.nombre || 'la cuenta'} después.</p>
      {ingresosParaSeguir(cuenta, comprobantes).map(c => (
        <button key={c.id} type="button" onClick={() => setPila([{ origenId: c.id, cuentaId: cuenta.id }])} data-elegir-ingreso={c.id}
                className="w-full flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-left">
          <span className="min-w-0">
            <span className="block text-cuerpo text-gray-900 break-words">{nombreParaMostrar(c)}</span>
            <span className="block text-nota text-gray-600">{cuando(c)}</span>
          </span>
          <span className="text-cuerpo font-semibold text-emerald-700 tabular-nums flex-shrink-0">+{formatMonto(c.monto_destino || c.monto, c.moneda_destino || c.moneda)}</span>
        </button>
      ))}
      {!ingresosParaSeguir(cuenta, comprobantes).length && <p className="text-aux text-gray-600">Esta cuenta no tiene ingresos para seguir.</p>}
    </div>
  ) : !t?.ok ? (
    <p className="text-aux text-gray-700" data-traza-no-se-puede>
      {t?.motivo === 'tarjeta' ? 'En una tarjeta de crédito no hay saldo que seguir.'
        : t?.motivo === 'destinoAntes' ? 'La transferencia elegida es anterior al ingreso.'
        : 'Este movimiento no entra a ninguna cuenta tuya: no hay saldo que seguir.'}
    </p>
  ) : (() => {
    const est = ESTADOS[t.estado]
    const visibles = t.renglones.filter(r => pasaFiltroTraza(r, ver))
    const salidasTransfer = t.salidasPosibles
    const d = t.destino
    const rotuloFinal = d ? 'Quedó después de la salida'
      : hasta.tipo === 'fecha' ? `Saldo al ${fechaCorta(fechaReal(t.ultimo))}` : 'Saldo hoy'
    // El MISMO renglón de la línea de tiempo, con el MISMO desplegable: abierto
    // en el resumen, está abierto también en la cronología
    const renglonDeTipo = (r) => (
      <Renglon key={r.c.id} r={r} moneda={moneda} abierto={abierto === r.c.id} nombreCat={nombreCat} destacado=""
               onAbrir={() => setAbierto(abierto === r.c.id ? null : r.c.id)}
               onFicha={() => setFicha(r.c)}
               onSeguir={r.clase === 'salidaPropia' && r.contraparte ? () => ir({ origenId: r.c.id, cuentaId: r.contraparte.cuentaId }) : null} />
    )
    const propsTipos = { abiertas: tiposAbiertos, onAlternar: alternarTipo, renglon: renglonDeTipo }
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          {pila.length > 1
            ? <button type="button" onClick={volver} className="py-2 text-aux font-semibold text-brand-700" data-volver-traza>← Volver a la cuenta anterior</button>
            : <span />}
          <button type="button" onClick={() => setVerExportar(v => !v)} aria-expanded={verExportar} data-abrir-exportar-traza
                  className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-aux font-semibold text-gray-700">📄 PDF</button>
        </div>
        {/* v2.919.0: el informe se arma con lo que estás mirando (el mismo `t` y el mismo "hasta") */}
        {verExportar && (
          <div className="card p-3 space-y-2" data-exportar-traza>
            <p className="text-nota text-gray-600">Sale con el ingreso, los saldos, lo que pasó por tipo, la cuenta del saldo y la lista entera en orden.</p>
            <BotonPDF armar={() => informeTrazabilidad({ t, origen, hasta, hoy: hoyISO() })} />
          </div>
        )}

        {/* 1. El ingreso */}
        <div className="card p-3" data-ingreso-original>
          <p className="text-nota text-gray-500 uppercase tracking-wide">🎯 El ingreso · {t.cuenta.nombre}{moneda !== 'ARS' ? ` · ${moneda}` : ''}</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums">+{fmt(t.ingreso)}</p>
          <p className="text-aux text-gray-700 break-words">De <strong>{nombreParaMostrar(origen)}</strong> · {fechaCorta(fechaReal(origen))} · {origen.hora || 'sin hora'}</p>
          {origen.concepto && <p className="text-aux text-gray-600 break-words">📝 {origen.concepto}</p>}
        </div>

        {/* 2. Hasta dónde */}
        <div className="space-y-2" data-hasta-traza>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Hasta dónde">
            {[{ id: 'ultimo', l: 'Hasta hoy' }, { id: 'fecha', l: 'Una fecha' }, { id: 'movimiento', l: 'Una salida' }].map(o => (
              <button key={o.id} type="button" aria-pressed={hasta.tipo === o.id} data-hasta={o.id}
                      onClick={() => setHasta(o.id === 'ultimo' ? { tipo: 'ultimo' }
                        : o.id === 'fecha' ? { tipo: 'fecha', fecha: hasta.fecha || fechaReal(t.ultimo) }
                        : { tipo: 'movimiento', id: hasta.id || salidasTransfer.find(c => c.tipo === 'transferencia_enviada')?.id || salidasTransfer[0]?.id || null })}
                      disabled={o.id === 'movimiento' && !salidasTransfer.length}
                      className={`rounded-lg px-2 py-2 text-aux font-semibold border disabled:opacity-50 ${hasta.tipo === o.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-200'}`}>
                {o.l}
              </button>
            ))}
          </div>
          {hasta.tipo === 'fecha' && (
            <input type="date" className="input" value={hasta.fecha || ''} min={fechaReal(origen)} aria-label="Hasta la fecha"
                   onChange={(e) => setHasta({ tipo: 'fecha', fecha: e.target.value })} data-hasta-fecha />
          )}
          {hasta.tipo === 'movimiento' && (
            <select className="input" value={hasta.id || ''} onChange={(e) => setHasta({ tipo: 'movimiento', id: e.target.value })}
                    aria-label="Hasta esta salida" data-elegir-destino>
              {salidasTransfer.map(c => (
                <option key={c.id} value={c.id}>{cuando(c)} · {nombreParaMostrar(c)} · {formatMonto(c.monto, c.moneda)}</option>
              ))}
            </select>
          )}
        </div>

        {/* 3. Los tres saldos */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <div className="card p-3" data-saldo-antes>
            <p className="text-nota text-gray-500">Había antes</p>
            <p className="text-titulo font-bold tabular-nums">{t.saldoAntes === null ? '—' : fmt(t.saldoAntes)}</p>
          </div>
          <div className="card p-3" data-saldo-despues>
            <p className="text-nota text-gray-500">Justo después del ingreso</p>
            <p className="text-titulo font-bold tabular-nums">{t.saldoDespues === null ? '—' : fmt(t.saldoDespues)}</p>
          </div>
          <div className="card p-3 col-span-2 sm:col-span-1 bg-gray-50" data-saldo-final {...(d ? { 'data-quedo': '' } : {})}>
            <p className="text-nota text-gray-500">{rotuloFinal}</p>
            <p className="text-titulo font-bold tabular-nums">{t.saldoFinal === null ? '—' : fmt(t.saldoFinal)}</p>
            <p className="text-nota text-gray-500">último: {cuando(t.ultimo)}</p>
          </div>
        </div>

        {/* 4. Estado */}
        <div className={`rounded-xl border px-3 py-2 space-y-1 ${est.clase}`} data-estado-traza={t.estado}>
          <p className="text-aux font-semibold">{est.icono} {est.texto}
            {t.estado === 'diferencia' && !!t.diferenciaApp && <> (<span className="tabular-nums" data-diferencia-app>{fmt(Math.abs(t.diferenciaApp))}</span>)</>}
          </p>
          {t.avisos.map(a => <p key={a.id} className="text-nota leading-relaxed" data-aviso-traza={a.id}>{a.texto}</p>)}
          <p className="text-nota leading-relaxed">Esto describe cómo cambió el saldo de la cuenta: en la cuenta la plata se mezcla y no se puede saber qué se pagó con cada peso del ingreso.</p>
        </div>

        {/* 5. Una salida: ingreso contra salida, y lo demás del intervalo */}
        {d ? (
          <div className="card p-3 space-y-2" data-resultado-destino>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-aux tabular-nums">
              <dt className="text-gray-600">🎯 Ingreso</dt><dd className="text-right text-emerald-700 font-semibold">{fmt(t.ingreso)}</dd>
              <dt className="text-gray-600 min-w-0 break-words">{CLASES_TRAZA[claseDestino(t)].icono} Salida elegida · {nombreParaMostrar(d.c)}</dt>
              <dd className="text-right text-rose-700 font-semibold" data-monto-salida>{fmt(d.monto)}</dd>
              <dt className="font-semibold text-gray-900 border-t border-gray-100 pt-1">Diferencia</dt>
              <dd className="text-right font-semibold border-t border-gray-100 pt-1" data-diferencia>{fmt(Math.abs(d.diferencia))}{d.diferencia > 0 ? ' menos salió' : d.diferencia < 0 ? ' más salió' : ''}</dd>
            </dl>
            <p className="text-nota text-gray-600 leading-relaxed" data-aclaracion-diferencia>
              La diferencia es solo la resta entre los dos importes: no es necesariamente lo que quedó disponible. Lo disponible es el saldo después de la salida (arriba), que cuenta todo lo que pasó.
            </p>
            <div className="border-t border-gray-100 pt-2 space-y-1" data-medio-traza>
              <p className="text-aux font-semibold text-gray-800">Entre el ingreso y la salida</p>
              <FilasPorTipo filas={d.porTipo} fmt={fmt} vacio="No hubo otros movimientos en el medio." {...propsTipos} />
            </div>
          </div>
        ) : (
          <div className="card p-3 space-y-1" data-resumen-tipos>
            <p className="text-aux font-semibold text-gray-800">Después del ingreso</p>
            <FilasPorTipo filas={t.porTipo} fmt={fmt} vacio="No hubo otros movimientos después del ingreso." {...propsTipos} />
          </div>
        )}

        {/* 6. La cuenta del saldo (plegada: es el control, no el resumen) */}
        <div className="card" data-conciliacion-traza>
          <button type="button" onClick={() => setVerCuenta(v => !v)} aria-expanded={verCuenta} data-abrir-cuenta-saldo
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left">
            <span className="text-aux font-semibold text-gray-800">🧮 La cuenta del saldo</span>
            <span className="text-nota text-gray-500" data-cuadra={String(t.cuadra && t.controlApp)}>
              {t.saldoFinal === null ? 'sin saldo de partida' : t.cuadra && t.controlApp ? 'cuadra ✓' : 'no cuadra ✗'} {verCuenta ? '▴' : '▾'}
            </span>
          </button>
          {verCuenta && (
            <div className="px-3 pb-3" data-detalle-cuenta-saldo>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-aux tabular-nums">
                {t.saldoAntes !== null && <><dt className="text-gray-600">Había antes</dt><dd className="text-right">{fmt(t.saldoAntes)}</dd></>}
                <dt className="text-gray-600">+ 🎯 El ingreso</dt><dd className="text-right text-emerald-700">{fmt(t.ingreso)}</dd>
                <dt className="text-gray-600">+ Entró después</dt><dd className="text-right text-emerald-700" data-fila-conciliacion="entradas">{fmt(t.resumen.entradas)}</dd>
                <dt className="text-gray-600">− Salió después</dt><dd className="text-right text-rose-700" data-fila-conciliacion="salidas">{fmt(t.resumen.salidas)}</dd>
                {t.saldoFinal !== null && <>
                  <dt className="font-semibold text-gray-900 border-t border-gray-100 pt-1">= {rotuloFinal}</dt>
                  <dd className="text-right font-semibold border-t border-gray-100 pt-1">{fmt(t.saldoFinal)} {t.cuadra ? '✓' : '✗'}</dd>
                </>}
              </dl>
              <p className="text-nota text-gray-500 mt-1">
                {t.controlApp ? 'Todos los movimientos de la cuenta reconstruyen el saldo que muestra la app.'
                  : 'Los movimientos de la cuenta no reconstruyen el saldo de la app.'}
              </p>
            </div>
          )}
        </div>

        {/* 7. La línea de tiempo */}
        <div className="card overflow-hidden" data-linea-tiempo>
          <button type="button" onClick={() => setLineaAbierta(v => !v)} aria-expanded={!!lineaAbierta} data-abrir-linea-tiempo
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left">
            <span className="text-aux font-semibold text-gray-800">🕒 Lo que pasó, en orden</span>
            <span className="text-nota text-gray-500">{t.renglones.length} mov. {lineaAbierta ? '▴' : '▾'}</span>
          </button>
          {lineaAbierta && <>
          <div className="px-3 space-y-1.5">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Mostrar">
              {FILTROS_TRAZA.map(o => (
                <button key={o.id} type="button" aria-pressed={ver === o.id} onClick={() => setVer(o.id)} data-ver-traza={o.id}
                        className={`px-2 py-2 rounded-lg text-nota font-semibold border ${ver === o.id ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200'}`}>{o.label}</button>
              ))}
            </div>
          </div>
          {ver !== 'todas' && <p className="px-3 pt-1 text-nota text-gray-500">El filtro solo oculta renglones: los saldos siguen contando todo.</p>}
          <ol className="mt-1">
            {visibles.map(r => (
              <Renglon key={r.c.id} r={r} moneda={moneda} abierto={abierto === r.c.id} nombreCat={nombreCat}
                       destacado={r.clase === 'origen' ? 'bg-emerald-50' : d?.c.id === r.c.id ? 'bg-amber-50' : ''}
                       onAbrir={() => setAbierto(abierto === r.c.id ? null : r.c.id)}
                       onFicha={() => setFicha(r.c)}
                       onSeguir={r.clase === 'salidaPropia' && r.contraparte ? () => ir({ origenId: r.c.id, cuentaId: r.contraparte.cuentaId }) : null} />
            ))}
          </ol>
          </>}
        </div>
      </div>
    )
  })()

  // En un portal y por encima de la ficha (z-50) y de los modales (z-60/70)
  return createPortal(
    <div className="relative z-[90]" data-modal-trazabilidad onClick={(e) => e.stopPropagation()}>
      <ModalBase titulo="🔎 Trazabilidad de fondos" sub={cuenta ? `${cuenta.nombre} · cómo cambió el saldo` : 'Qué pasó después del ingreso'}
                 color="from-brand-500 to-brand-700" onClose={onClose} ancho="sm:max-w-2xl" grande>
        {contenido}
      </ModalBase>
      {ficha && (
        <div className="relative z-[95]">
          <Suspense fallback={null}>
            <ComprobanteModal comprobante={ficha} onClose={() => setFicha(null)} />
          </Suspense>
        </div>
      )}
    </div>,
    document.body)
}
