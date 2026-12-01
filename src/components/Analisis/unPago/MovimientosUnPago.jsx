// src/components/Analisis/unPago/MovimientosUnPago.jsx
//
// v2.862.0: 🧾 TODAS LAS COMPRAS DEL ANÁLISIS, para clasificarlas.
//
// La clasificación es PROPIA del análisis (`hogar.clasificacionUnPago`): no
// toca la categoría, el bloque ni la finalidad del movimiento, ni su importe,
// fecha, tarjeta o cuotas. Se guarda solo cuando alguien elige (de a una, o
// varias con confirmación). La sugerencia se muestra como sugerencia y se usa
// con un toque; nunca se aplica sola.
// v2.941.0: los meses los decide la BARRA de arriba (un resumen, o todos al
// tocar el centro). Ya no hay un selector de mes propio: eran dos controles
// para lo mismo y la lista mostraba diciembre con la barra en agosto.
import { useEffect, useMemo, useState } from 'react'
import { mesCortoKey } from '../../../utils/fechasMes'
import { filtrarCompras, sugerirClasificacion, estadoClasificacion } from '../../../utils/unPago'
import { isoADDMM } from '../../../utils/tarjetas'
import { mensajeDeError } from '../../../utils/erroresFirebase'
import { confirmar } from '../../UI/Dialogos'
import { agruparCategorias } from '../../../data/gruposCategoria' // v2.904.0

const POR_PAGINA = 60
const ESTADOS = [['todos', 'Todas'], ['pendientes', '⏳ Pendientes'], ['clasificados', '✅ Clasificadas']]

// v2.904.0: las categorías van en sus BLOQUES del hogar (los mismos nombres e
// íconos de Categorías). Sueltas eran cuarenta renglones mezclados y había que
// leerlos todos para encontrar "Supermercado".
function OpcionesPorBloque({ grupos }) {
  return grupos.map(g => (
    <optgroup key={g.id} label={`${g.icono} ${g.nombre}`} data-bloque-opciones={g.id}>
      {g.categorias.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </optgroup>
  ))
}

function Fila({ x, sug, opciones, grupos, labelCat, nombreDe, tarjetaDe, fmt, elegida, onElegir, onClasificar, onVer, guardando }) {
  return (
    <li className={`rounded-xl border p-3 space-y-1.5 ${x.clase ? 'border-gray-200 bg-white' : 'border-amber-200 bg-amber-50/40'}`} data-mov-un-pago={x.id}>
      <div className="flex items-start gap-2">
        <input type="checkbox" className="mt-1.5 h-5 w-5 shrink-0" checked={elegida} onChange={() => onElegir(x.id)}
               aria-label={`Elegir ${nombreDe(x.c)}`} data-elegir-mov={x.id} />
        <button type="button" onClick={() => onVer?.(x.c)} className="min-w-0 flex-1 text-left py-2">
          <span className="flex justify-between gap-2">
            <span className="min-w-0 text-aux font-semibold text-gray-900 break-words">{nombreDe(x.c)}</span>
            <span className="text-aux font-semibold tabular-nums whitespace-nowrap">{fmt(x.monto)}{x.c.moneda && x.c.moneda !== 'ARS' ? ` ${x.c.moneda}` : ''}</span>
          </span>
          <span className="block text-nota text-gray-500">
            Mes del análisis: <span className="capitalize">{mesCortoKey(x.mes, { anio: true })}</span> · compra {isoADDMM(x.fecha)} · {tarjetaDe(x.tarjetaId)}
          </span>
          {x.c.concepto && <span className="block text-nota text-gray-500 break-words">{x.c.concepto}</span>}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-7">
        <select className="input flex-1 min-w-[10rem]" value={x.clase || ''} disabled={guardando}
                onChange={(e) => onClasificar([x.id], e.target.value || null)} aria-label={`Clasificación de ${nombreDe(x.c)}`}
                data-clasificar={x.id}>
          <option value="">⏳ Pendiente</option>
          <OpcionesPorBloque grupos={grupos} />
          {x.clase && !opciones.some(o => o.value === x.clase) && <option value={x.clase}>{labelCat(x.clase)}</option>}
        </select>
        <span className={`text-nota px-2 py-1 rounded-full ${x.clase ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`} data-estado-mov>
          {x.clase ? (x.claseOrigen === 'carga' ? 'Clasificada al cargar' : 'Clasificada') : 'Pendiente'}
        </span>
      </div>
      {!x.clase && sug && (
        <div className="pl-7 flex flex-wrap items-center gap-1.5" data-sugerencia={sug.categoria}>
          <span className="text-nota text-blue-900">💡 Sugerida: <strong>{labelCat(sug.categoria)}</strong> · {sug.motivo}</span>
          <button type="button" disabled={guardando} onClick={() => onClasificar([x.id], sug.categoria)} data-usar-sugerencia={x.id}
                  className="px-3 py-2 rounded-lg text-nota font-semibold border border-blue-300 text-blue-800 bg-white">Usarla</button>
        </div>
      )}
    </li>
  )
}

export function MovimientosUnPago({ items = [], meses = [], titulo = '', estado, onEstado, opciones = [], validas,
                                    fmt, labelCat, nombreDe, tarjetaDe, onGuardar, onVer, bloques = null }) {
  // `bloques` = hogar.bloquesCategoria (nombres e íconos de la casa)
  const grupos = useMemo(() => agruparCategorias(opciones, () => 0, () => 0, bloques), [opciones, bloques])
  const [texto, setTexto] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [elegidas, setElegidas] = useState(() => new Set())
  const [catLote, setCatLote] = useState('')
  const [pagina, setPagina] = useState(1)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)
  const [hecho, setHecho] = useState(null)

  const numero = (t) => Number(String(t).replace(/\./g, '').replace(',', '.')) || 0
  const enMeses = useMemo(() => new Set(meses), [meses])
  // otro mes en la barra = otra lista: arranca de la primera página y sin elegidas
  const claveMeses = meses.join('|')
  useEffect(() => { setPagina(1); setElegidas(new Set()) }, [claveMeses])
  const lista = useMemo(() => filtrarCompras(items, {
    meses: enMeses, estado, texto, min: numero(min), max: numero(max),
  }), [items, enMeses, estado, texto, min, max])
  const total = lista.reduce((s, x) => s + x.monto, 0)
  const est = estadoClasificacion(items.filter(x => enMeses.has(x.mes)))
  const sugerencias = useMemo(() => Object.fromEntries(lista.filter(x => !x.clase).slice(0, pagina * POR_PAGINA)
    .map(x => [x.id, sugerirClasificacion(x, items, { validas })])), [lista, items, validas, pagina])
  const elegidasVisibles = lista.filter(x => elegidas.has(x.id))

  const clasificar = async (ids, cat) => {
    setGuardando(true); setError(null); setHecho(null)
    try {
      await onGuardar(Object.fromEntries(ids.map(id => [id, cat || null])))
      setHecho(`✓ ${ids.length === 1 ? 'Guardada' : `${ids.length} guardadas`}: ${cat ? labelCat(cat) : 'pendiente'}`)
    } catch (e) { setError(mensajeDeError(e)) } finally { setGuardando(false) }
  }
  const aplicarLote = async (cat) => {
    const ids = elegidasVisibles.map(x => x.id)
    if (!ids.length) return
    const suma = elegidasVisibles.reduce((s, x) => s + x.monto, 0)
    const ok = await confirmar(`¿${cat ? `Clasificar ${ids.length} ${ids.length === 1 ? 'compra' : 'compras'} como ${labelCat(cat)}` : `Dejar ${ids.length} ${ids.length === 1 ? 'compra' : 'compras'} como pendientes`}?\n\nSuman ${fmt(suma)}. Solo cambia la clasificación de este análisis: el movimiento no se toca.`,
      { aceptar: cat ? `Sí, clasificar ${ids.length}` : 'Sí, dejarlas pendientes' })
    if (!ok) return
    await clasificar(ids, cat)
    setElegidas(new Set()); setCatLote('')
  }
  const alternar = (id) => setElegidas(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })
  const todasElegidas = lista.length > 0 && lista.every(x => elegidas.has(x.id))

  return (
    <section className="space-y-3" data-movimientos-un-pago>
      {titulo && <p className="text-cuerpo font-semibold text-gray-900 first-letter:uppercase" data-meses-clasificar={meses.length}>🧾 {titulo}</p>}
      {/* v2.905.0: los dos tiles filtran la lista (tocar el elegido la vuelve a "Todas") */}
      <div className="grid grid-cols-2 gap-2" data-estado-clasificacion>
        {[['clasificados', '✅ Clasificadas', est.clasificados, 'emerald'], ['pendientes', '⏳ Pendientes', est.pendientes, 'amber']].map(([id, titulo, n, c]) => {
          const on = estado === id
          return (
            <button key={id} type="button" aria-pressed={on} data-tile-estado={id}
                    onClick={() => { onEstado(on ? 'todos' : id); setPagina(1) }}
                    className={`text-left rounded-xl border p-2 ${c === 'emerald'
                      ? `border-emerald-200 bg-emerald-50 ${on ? 'ring-2 ring-emerald-400' : ''}`
                      : `border-amber-200 bg-amber-50 ${on ? 'ring-2 ring-amber-400' : ''}`}`}>
              <p className={`text-nota font-semibold ${c === 'emerald' ? 'text-emerald-800' : 'text-amber-800'}`}>{titulo}{on ? ' ✓' : ''}</p>
              <p className={`text-aux tabular-nums ${c === 'emerald' ? 'text-emerald-900' : 'text-amber-900'}`}><strong>{n.cantidad}</strong> · {fmt(n.total)}</p>
              <p className={`text-nota ${c === 'emerald' ? 'text-emerald-800' : 'text-amber-800'}`}>{on ? 'Tocá para ver todas' : 'Tocá para ver solo estas'}</p>
            </button>
          )
        })}
      </div>

      <div className="space-y-2 rounded-xl border border-gray-200 p-2">
        <input className="input" value={texto} onChange={(e) => { setTexto(e.target.value); setPagina(1) }}
               placeholder="🔎 Buscar comercio o concepto" aria-label="Buscar" data-buscar />
        <div className="flex flex-wrap items-center gap-1.5">
          {ESTADOS.map(([id, l]) => (
            <button key={id} type="button" onClick={() => { onEstado(id); setPagina(1) }} aria-pressed={estado === id} data-filtro-estado={id}
                    className={`px-2.5 py-2 rounded-full text-aux border ${estado === id ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>{l}</button>
          ))}
          <input className="input w-28" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} placeholder="Desde $" aria-label="Importe desde" data-importe-min />
          <input className="input w-28" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} placeholder="Hasta $" aria-label="Importe hasta" data-importe-max />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-aux text-gray-800" data-total-filtrado>
          <strong>{lista.length}</strong> {lista.length === 1 ? 'compra' : 'compras'} · <strong className="tabular-nums">{fmt(total)}</strong>
        </p>
        {lista.length > 0 && (
          <button type="button" onClick={() => setElegidas(todasElegidas ? new Set() : new Set(lista.map(x => x.id)))}
                  className="text-aux text-brand-700 font-semibold py-2" data-elegir-todas>
            {todasElegidas ? 'Quitar selección' : 'Elegir todas'}
          </button>
        )}
      </div>

      {elegidasVisibles.length > 0 && (
        <div className="sticky top-0 z-10 rounded-xl border border-brand-300 bg-brand-50 p-2 space-y-2" data-lote>
          <p className="text-aux text-brand-900"><strong>{elegidasVisibles.length}</strong> elegidas · {fmt(elegidasVisibles.reduce((s, x) => s + x.monto, 0))}</p>
          <div className="flex flex-wrap gap-1.5">
            <select className="input flex-1 min-w-[10rem]" value={catLote} onChange={(e) => setCatLote(e.target.value)} aria-label="Clasificación para las elegidas" data-cat-lote>
              <option value="">Elegí la categoría…</option>
              <OpcionesPorBloque grupos={grupos} />
            </select>
            <button type="button" disabled={!catLote || guardando} onClick={() => aplicarLote(catLote)} data-aplicar-lote
                    className="px-3 py-2 rounded-lg text-aux font-semibold bg-brand-600 text-white disabled:opacity-50">Aplicar a {elegidasVisibles.length}</button>
            <button type="button" disabled={guardando} onClick={() => aplicarLote(null)} data-lote-pendiente
                    className="px-3 py-2 rounded-lg text-aux text-gray-700 border border-gray-300 bg-white">⏳ Pendientes</button>
          </div>
        </div>
      )}

      {error && <p className="text-aux text-rose-700" role="alert">No pude guardar: {error}</p>}
      {hecho && <p className="text-aux text-emerald-700" role="status">{hecho}</p>}

      {!lista.length ? (
        <p className="text-aux text-gray-600">No hay compras con estos filtros.</p>
      ) : (
        <ul className="space-y-2">
          {lista.slice(0, pagina * POR_PAGINA).map(x => (
            <Fila key={x.id} x={x} sug={sugerencias[x.id]} opciones={opciones} grupos={grupos} labelCat={labelCat} nombreDe={nombreDe} tarjetaDe={tarjetaDe}
                  fmt={fmt} elegida={elegidas.has(x.id)} onElegir={alternar} onClasificar={clasificar} onVer={onVer} guardando={guardando} />
          ))}
        </ul>
      )}
      {lista.length > pagina * POR_PAGINA && (
        <button type="button" onClick={() => setPagina(p => p + 1)} className="btn-secondary w-full py-2" data-ver-mas>
          Ver más ({lista.length - pagina * POR_PAGINA})
        </button>
      )}
      <p className="text-nota text-gray-500">
        La clasificación es solo de este análisis: no cambia la categoría, la finalidad ni ningún dato del movimiento.
      </p>
    </section>
  )
}
