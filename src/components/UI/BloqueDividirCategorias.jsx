// src/components/UI/BloqueDividirCategorias.jsx
//
// v2.866.0: ✂️ UN PAGO PARA DOS COSAS — "$16.000: $8.000 de pizzas para la
// cena y $8.000 de sándwiches de miga". Cada parte con SU importe, SU
// categoría y SU finalidad.
//
// ⚠️ ACÁ NO SE GUARDA NADA Y NO SE AJUSTA NADA. El bloque solo pregunta; el
// reparto lo valida `utils/divisionCategorias.js` y los movimientos los arma
// `patasDeDivision` y los escribe quien guarda. Las partes tienen que sumar el
// total EXACTO: completar sola la última sería la app decidiendo cuánto fue
// cada cosa.
import { formatMonto } from '../../utils/dinero'
import SelectCategoria from '../Categorias/SelectCategoria'
import SelectorFinalidad from './SelectorFinalidad'
import ImpactoDelGasto from './ImpactoDelGasto'
import { clasificarMovimiento } from '../../utils/clasificar'
import { useDirectorio } from '../../context/DirectorioContext'
import { useHogar } from '../../context/HogarContext'
import {
  validarDivision, restoDeDivision, parteDivisionVacia, MAX_PARTES_DIVISION,
} from '../../utils/divisionCategorias'

export default function BloqueDividirCategorias({
  partes = [], onPartes, onCerrar, total = 0, moneda = 'ARS', mes = '', fecha = '',
  // v2.869.0: editando un ticket guardado, cerrar es "cancelar", no "volver a una sola"
  textoCerrar = 'Volver a una sola', titulo = null, explicacion = true,
  // el movimiento que se está cargando (comercio, tipo, concepto): cada parte
  // se clasifica como él, con SU categoría, SU importe y su "¿qué fue?"
  base = {},
  // en la foto los selectores van más chicos
  compacto = false,
}) {
  const fmt = (v) => formatMonto(v, moneda)
  const { comprobantes = [] } = useDirectorio() || {}
  const { hogar } = useHogar() || {}
  const val = validarDivision(total, partes)
  const cambiar = (i, campo, valor) => onPartes(partes.map((p, k) => (k === i ? { ...p, [campo]: valor } : p)))

  return (
    <div className="space-y-3" data-dividir-categorias>
      <div className="flex items-center justify-between gap-2">
        <p className="text-aux font-semibold text-gray-700">{titulo || `✂️ Dividido en ${partes.length} partes`}</p>
        <button type="button" onClick={onCerrar} className="text-aux text-gray-500 underline py-2" data-dividir-cerrar>
          {textoCerrar}
        </button>
      </div>
      {explicacion && (
        <p className="text-nota text-gray-500 leading-relaxed">
          En Movimientos queda como UN ticket con sus partes, y cada parte suma en su categoría, su bloque y su
          finalidad. La cuenta baja una sola vez el total.
        </p>
      )}

      {partes.map((p, i) => {
        const resto = restoDeDivision(total, partes, i)
        // la MISMA cadena que el resto de la carga (concepto > memoria > genérica)
        const sugerida = p.categoria
          ? clasificarMovimiento({ ...base, concepto: p.concepto || '', categoria: p.categoria,
                                   monto: Number(p.monto) || 0 },
                                 { comprobantes, memoriaFinalidad: hogar?.memoriaFinalidad }).finalidad
          : null
        return (
          <div key={i} className="rounded-xl border border-gray-200 bg-white p-3 space-y-2" data-parte-division={i + 1}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-nota font-semibold text-gray-500 uppercase tracking-wide">Parte {i + 1} de {partes.length}</p>
              {partes.length > 2 && (
                <button type="button" onClick={() => onPartes(partes.filter((_, k) => k !== i))}
                        className="text-nota text-rose-600 font-semibold py-2 px-1" aria-label={`Sacar la parte ${i + 1}`}>
                  Sacar
                </button>
              )}
            </div>

            <input className="input" value={p.concepto || ''} maxLength={80}
                   onChange={(e) => cambiar(i, 'concepto', e.target.value)}
                   placeholder={i === 0 ? '¿Qué fue? Ej: 2 pizzas' : '¿Qué fue? Ej: sándwiches de miga'}
                   aria-label={`Qué fue la parte ${i + 1}`} data-parte-concepto />

            <div>
              <label className="label" htmlFor={`dv-monto-${i}`}>¿Cuánto fue esto?</label>
              <div className="flex gap-1.5">
                <input id={`dv-monto-${i}`} type="number" step="0.01" min="0" inputMode="decimal"
                       className="input flex-1" placeholder="0" data-parte-monto
                       value={p.monto} onChange={(e) => cambiar(i, 'monto', e.target.value)} />
                {/* Lo que falta para el total. No se completa solo. */}
                {resto > 0 && Number(p.monto) !== resto && (
                  <button type="button" onClick={() => cambiar(i, 'monto', String(resto))} data-parte-resto
                          title={`Poner ${fmt(resto)} en la parte ${i + 1}`}
                          className="px-3 py-2 rounded-lg text-aux font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                    {fmt(resto)}
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="label">Categoría</label>
              <SelectCategoria compacta tiles className={compacto ? 'input text-aux' : 'input text-cuerpo'} value={p.categoria}
                               onChange={(v) => cambiar(i, 'categoria', v)} ariaLabel={`Categoría de la parte ${i + 1}`} />
            </div>

            <div>
              <label className="label">🎯 ¿Para qué fue?</label>
              <SelectorFinalidad value={p.finalidad} onChange={(v) => cambiar(i, 'finalidad', v)}
                                 sugerida={sugerida} compacto={compacto} />
            </div>

            {p.categoria && Number(p.monto) > 0 && (
              <ImpactoDelGasto categoria={p.categoria} finalidad={p.finalidad} monto={p.monto}
                               mes={mes} fecha={fecha} moneda={moneda} />
            )}
          </div>
        )
      })}

      {partes.length < MAX_PARTES_DIVISION && (
        <button type="button" onClick={() => onPartes([...partes, parteDivisionVacia()])}
                className="text-aux text-brand-600 font-semibold py-2" data-dividir-agregar>
          + Agregar otra parte
        </button>
      )}

      {/* La cuenta a la vista, siempre: es lo único que dice si el reparto cierra. */}
      <div className={`rounded-xl px-3 py-2 text-aux leading-relaxed border ${
        val.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}
           data-division-cuenta>
        <p>Las partes suman <strong>{fmt(val.suma)}</strong> y el gasto es de <strong>{fmt(total)}</strong>.</p>
        {val.error ? <p className="mt-0.5">{val.error}</p>
          : val.ok ? <p className="mt-0.5">✅ Cierra justo.</p>
          : val.resto > 0 ? <p className="mt-0.5">Faltan <strong>{fmt(val.resto)}</strong> por repartir.</p>
                          : <p className="mt-0.5">Te pasaste por <strong>{fmt(Math.abs(val.resto))}</strong>.</p>}
      </div>
    </div>
  )
}

/** El botón que lo prende, para poner donde se elige la categoría. */
export function BotonDividirCategorias({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="text-aux text-brand-600 font-semibold py-2 text-left" data-dividir-abrir>
      ✂️ Fue para dos cosas: dividir en categorías
    </button>
  )
}
