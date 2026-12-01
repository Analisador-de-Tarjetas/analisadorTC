// src/components/UI/BarraPorMedio.jsx
//
// v2.671.0: la barra de "por dónde salió" (QR, transferencias, débito…), la
// MISMA en Movimientos y adentro de cada cuenta. Los números los arma
// `utils/porMedio.js`; esto solo dibuja. Tocar un tile filtra; tocarlo de
// nuevo saca el filtro.
// v2.842.0: `comparar(t)` = lo que va abajo de cada tile (la comparación con el mes anterior)
// v2.903.0: en el teléfono el "$ " no entra: de a tres por fila, "$ 2.612.345,67"
// se cortaba en los centavos. Arriba dice Egresos, así que el signo sobra ahí;
// desde sm vuelve. Un monto oculto (••••) o en otra moneda pasa entero.
function MontoDelTile({ texto }) {
  const m = /^\$\s(.+)$/.exec(String(texto))
  if (!m) return texto
  return <><span className="hidden sm:inline">$ </span>{m[1]}</>
}

export default function BarraPorMedio({ tiles = [], activo = null, onElegir, fmt, comparar = null }) {
  if (!tiles.length) return null
  const maxMonto = Math.max(...tiles.map(t => t.monto))
  return (
    // v2.853.0: en el teléfono, de a TRES por fila (cinco en una fila cortaban
    // todo: "Pago de r…", "$ 400.…"). `grow` hace que los de la última fila se
    // estiren: dos quedan a lo ancho de media fila cada uno, uno solo ocupa
    // todo. Desde sm vuelven a ir todos en una fila.
    <div className="flex flex-wrap gap-1.5" data-barra-por-medio>
      {tiles.map(t => {
        const on = activo === t.tipo
        const pct = Math.max(15, Math.round((t.monto / maxMonto) * 100)) // barra proporcional, mín. 15% visible
        return (
          <button key={t.tipo} type="button" onClick={() => onElegir?.(on ? null : t.tipo)}
                  data-tile-medio={t.tipo}
                  className={`grow basis-[calc((100%_-_0.75rem)/3)] sm:basis-0 min-w-0 rounded-xl px-1 py-2 text-center border overflow-hidden transition-colors ${
                    on ? 'bg-brand-50 border-brand-300 ring-1 ring-brand-200' : 'bg-white border-gray-100 hover:border-gray-200'
                  }`}>
            <p className="text-cuerpo leading-none">{t.label.split(' ')[0]}</p>
            <p className="text-nota text-gray-500 truncate mt-1 leading-tight">{t.label.split(' ').slice(1).join(' ')}</p>
            <p className={`text-aux font-semibold mt-0.5 leading-tight tracking-tight tabular-nums truncate ${on ? 'text-brand-700' : 'text-gray-700'}`}>
              <MontoDelTile texto={fmt(t.monto)} />
            </p>
            <div className="h-1 rounded-full bg-gray-100 mt-1.5 overflow-hidden">
              <div className={`h-full rounded-full ${on ? 'bg-brand-500' : 'bg-gray-300'}`} style={{ width: `${pct}%` }} />
            </div>
            {comparar && <div className="mt-1 min-w-0">{comparar(t)}</div>}
          </button>
        )
      })}
    </div>
  )
}
