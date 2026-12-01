// src/components/UI/TopeUnPagoAlCargar.jsx
//
// v2.933.0: 🎯 LOS TOPES EN 1 PAGO, MIENTRAS CARGÁS LA COMPRA.
//
// Es la pieza `topeUnPago` del mapa de puertas: va en las cinco formas de
// cargar un gasto. Aparece solo si hay algún tope en 1 pago puesto y lo que se
// está cargando es una compra con tarjeta en 1 pago (`compraUnPagoSimulada`:
// la misma regla del análisis, con el mismo mes del resumen). La categoría
// elegida es la que va a tener en el análisis (`claseDeLaCarga`).
//
// Avisa, no bloquea, y no cambia nada de lo elegido — la regla de
// `<ImpactoDelGasto>`.
import { useMemo } from 'react'
import { useHogar } from '../../context/HogarContext'
import { useCuentas } from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCategorias } from '../../context/CategoriasContext'
import BarraTope from './BarraTope'
import {
  comprasUnPago, compraUnPagoSimulada, estadoTopesUnPago, hayTopesUnPago, opcionesDeClasificacion,
  TOPE_TOTAL_UN_PAGO, CLAVE_PENDIENTE,
} from '../../utils/unPago'
import { mesLabelKey } from '../../utils/fechasMes'

/**
 * @param tarjetaId la cuenta de donde sale (si no es una tarjeta, no dice nada)
 * @param excluirId al EDITAR, el movimiento que se está editando
 */
export default function TopeUnPagoAlCargar({ tarjetaId = '', cuotas = 1, monto = 0, fecha = '', categoria = '', planZ = false, excluirId = '' }) {
  const { hogar } = useHogar() || {}
  const { cuentas = [] } = useCuentas() || {}
  const { comprobantes = [] } = useDirectorio() || {}
  const { categorias = [] } = useCategorias() || {}
  const mapa = hogar?.topesUnPago
  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const validas = useMemo(() => new Set(opcionesDeClasificacion(categorias).map(o => o.value)), [categorias])
  const porValor = useMemo(() => Object.fromEntries(categorias.map(c => [c.value, c])), [categorias])

  const e = useMemo(() => {
    if (!hayTopesUnPago(mapa) || !tarjetas.some(t => t.id === tarjetaId)) return null
    const compra = compraUnPagoSimulada({ tarjetaId, cuotas, monto, fecha, categoria, tarjetas, validas, planZ })
    if (!compra) return null
    const items = comprasUnPago(comprobantes.filter(c => c.id !== excluirId),
      { tarjetas, clasificacion: hogar?.clasificacionUnPago, validas })
    return estadoTopesUnPago(items, compra.mes, mapa, { compra })
  }, [mapa, tarjetas, tarjetaId, cuotas, monto, fecha, categoria, validas, planZ, comprobantes, excluirId, hogar?.clasificacionUnPago])

  if (!e) return null
  const cat = e.compra?.clave
  const filaCat = cat && cat !== CLAVE_PENDIENTE ? e.categorias.find(f => f.clave === cat && f.estado.hay) : null
  if (!e.total.hay && !filaCat) return null
  const nombre = (k) => porValor[k]?.label || porValor[k]?.nombre || k
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-2 space-y-2" data-tope-un-pago-al-cargar={e.mes}>
      <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">
        🛒 Compras en 1 pago · resumen de {mesLabelKey(e.mes)}
      </p>
      {e.total.hay && <BarraTope tope={e.total} etiqueta="Todo en 1 pago" medida="TOPE EN 1 PAGO" />}
      {filaCat && <BarraTope tope={filaCat.estado} etiqueta={nombre(cat)} medida="TOPE EN 1 PAGO DE LA CATEGORÍA" />}
      <p className="text-nota text-gray-500" data-tope-un-pago-clave={filaCat ? cat : TOPE_TOTAL_UN_PAGO}>
        El tope avisa, no bloquea. Se cambia en Tarjeta → 🛒 1 pago → 🎯 Topes.
      </p>
    </div>
  )
}
