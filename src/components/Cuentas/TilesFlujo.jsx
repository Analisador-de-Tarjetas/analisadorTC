// src/components/Cuentas/TilesFlujo.jsx
//
// v2.956.0: Ingresos / Egresos / Neto del mes con su comparación. Salió del
// detalle de una cuenta para que los movimientos de una PERSONA tengan el mismo
// formato: una sola pieza, así un cambio llega a las dos pantallas.
//
// En el teléfono Ingresos y Egresos van de a dos y el Neto abajo, a lo ancho
// (de a tres no entraba un importe de siete cifras a 360px). Abajo de cada
// número va UNA línea de comparación; el mes anterior entero y las barritas de
// los meses se abren con "📊 Ver comparación". No calcula nada: los números y
// `comp` (compararTilesDeCuenta) llegan hechos.
import LineaVsTile from '../UI/LineaVsTile'

const TONO = {
  ingresos: { activo: 'bg-emerald-50 ring-1 ring-emerald-200', texto: 'text-emerald-600' },
  egresos:  { activo: 'bg-rose-50 ring-1 ring-rose-200',       texto: 'text-rose-600' },
}

export default function TilesFlujo({ ingresos, egresos, neto, fmt, activo = null, onTocar,
                                     ayuda = 'tocá para el detalle', comp = null,
                                     verComparacion = false, onAlternarComparacion,
                                     notaIngresos = null, children = null }) {
  const linea = (id, titulo, extra = {}) => (
    <LineaVsTile v={comp?.[id]} anterior={comp?.anterior} alDia={comp?.alDia}
                 entero={verComparacion ? comp?.entero?.[id] : null}
                 fila={verComparacion ? comp?.filas?.[id] : null}
                 titulo={titulo} centrado fondoBlanco angosto {...extra} />
  )
  const tile = (id, titulo, valor, signo, clase = '') => {
    const t = TONO[id]
    const filtrando = activo === id
    return (
      <button type="button" onClick={() => onTocar?.(id)} data-tile-flujo={id} aria-pressed={filtrando}
              className={`text-center rounded-lg py-2 transition-colors ${clase} ${filtrando ? t.activo : 'hover:bg-gray-50'}`}>
        <p className="text-aux text-gray-500 uppercase">{titulo}</p>
        <p className={`text-cuerpo font-bold mt-0.5 ${t.texto}`}>{signo}{fmt(valor)}</p>
        <p className={`text-nota ${t.texto}`}>{filtrando ? 'filtrando ✓' : ayuda}</p>
        {linea(id, titulo, id === 'ingresos' ? { subirEsBueno: true } : {})}
        {id === 'ingresos' && notaIngresos}
      </button>
    )
  }
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" data-tiles-flujo-cuenta>
      {tile('ingresos', 'Ingresos', ingresos, '+')}
      {tile('egresos', 'Egresos', egresos, '-', 'sm:border-x border-gray-100')}
      <div className="col-span-2 sm:col-span-1 text-center py-1.5 border-t sm:border-t-0 border-gray-100" data-tile-neto>
        <p className="text-aux text-gray-500 uppercase">Neto</p>
        <p className={`text-cuerpo font-bold mt-0.5 ${neto >= 0 ? 'text-gray-900' : 'text-rose-600'}`}>
          {neto >= 0 ? '+' : ''}{fmt(neto)}
        </p>
        {linea('neto', 'Neto', { subirEsBueno: true })}
      </div>
      {comp && onAlternarComparacion && (
        <button type="button" onClick={() => onAlternarComparacion()} aria-expanded={verComparacion}
                data-ver-comparacion
                className="col-span-2 sm:col-span-3 flex items-center justify-center gap-1.5 py-2 rounded-lg text-nota text-gray-500 hover:text-gray-700 hover:bg-gray-50 transition-colors">
          <span>📊 {verComparacion ? 'Ocultar la comparación' : 'Ver comparación'}</span>
          <span aria-hidden className={`inline-block transition-transform ${verComparacion ? 'rotate-180' : ''}`}>▾</span>
        </button>
      )}
      {children}
    </div>
  )
}
