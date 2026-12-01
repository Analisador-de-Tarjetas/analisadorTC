// src/components/Analisis/BloqueFinanciacion.jsx
//
// v2.488.0: ¿QUÉ ESTOY FINANCIANDO?
// v2.489.0: deja de ser una solapa propia y se mete adentro de 🧠 Plan.
//
// Era la sexta pantalla de Tarjetas y contaba parte de lo que ya cuenta el
// Panorama (consumo del mes, futuro atado, costo financiero). Dos pantallas
// mostrando los mismos números no son dos lecturas: son ruido, y la que se
// mira segunda deja de mirarse.
//
// Lo que quedó acá es lo que sirve para DECIDIR, que es la pregunta de Plan:
// de qué están hechas las cuotas que vienen, cuánto de eso era evitable, y
// cuánto se está pagando por financiarse. Los dos números de arriba y el
// desglose del consumo se fueron al Panorama y a 🛒 Consumo.
//
// Las otras solapas contestan CUÁNTO se debe. Esta contesta DE QUÉ está hecho
// eso: si las cuotas que vienen son del supermercado o de salidas. Es la misma
// plata mirada por la segunda dimensión —la finalidad— y hasta acá no se
// podía cruzar con la tarjeta.
//
// Tres cosas que la pantalla sostiene a propósito:
//
// 1. CONSUMO Y COMPROMISO NO SE SUMAN. Una TV de $1.200.000 en 6 cuotas es un
//    gasto de $1.200.000 el mes que se compró y además $1.000.000 de futuro
//    atado. Sumarlos daría $2.200.000, que no gastó nadie. Por eso están en
//    dos cajas separadas y el texto lo dice.
// 2. UNA COMPRA EN 1 PAGO NO ES FINANCIACIÓN. La tarjeta fue el medio de pago
//    y se termina en el resumen que viene: no aparece en el compromiso.
// 3. NO SE JUZGA. Se muestra que hay ocio en cuotas y cuánto pesa por mes; no
//    dice que esté mal. Una TV puede ser extraordinaria y estar perfectamente
//    justificada.
import { useMemo } from 'react'
import { useCuentas } from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { formatMonto } from '../../utils/dinero'
import { compromisoPorCuotas, costoFinanciero, ordenarFinalidades }
  from '../../utils/tarjetaFinalidad'
import { finalidadInfo, labelFinalidad } from '../../data/finalidades'
import { hoyMes, mesLabel } from '../../utils/tarjetas'

const BARRA = {
  emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500',
  blue: 'bg-blue-500', purple: 'bg-purple-500', slate: 'bg-slate-500', gray: 'bg-gray-400',
}

/** Una finalidad sin clasificar no se disfraza de categoría: se dice. */
const etiqueta = (id) => id === 'sin' ? '⚪ Sin clasificar' : labelFinalidad(id)
const colorDe = (id) => BARRA[finalidadInfo(id)?.color] || 'bg-gray-300'

function Reparto({ datos, vacio }) {
  const filas = ordenarFinalidades(datos?.filas || [])
  if (!filas.length) return <p className="text-aux text-gray-500 py-3 leading-relaxed">{vacio}</p>
  const max = Math.max(...filas.map(f => f.total), 1)
  return (
    <div className="space-y-2">
      {filas.map(f => (
        <div key={f.id}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-aux text-gray-800 min-w-0 truncate">{etiqueta(f.id)}</span>
            <span className="text-aux font-bold text-gray-900 flex-shrink-0">
              {formatMonto(f.total)} <span className="text-nota text-gray-500">{f.pct}%</span>
            </span>
          </div>
          <span className="flex h-1.5 rounded-full bg-gray-100 overflow-hidden mt-1">
            <span className={colorDe(f.id)} style={{ width: `${Math.max(2, (f.total / max) * 100)}%` }} />
          </span>
        </div>
      ))}
    </div>
  )
}

export default function BloqueFinanciacion() {
  // Se sirve sola de los contextos, como sus hermanas del Panorama: así entra
  // como una solapa más sin que el padre tenga que saber qué datos precisa.
  const { cuentas } = useCuentas()
  const { comprobantes } = useDirectorio()
  const mesActual = hoyMes()

  const tarjetas = useMemo(
    () => (cuentas || []).filter(c => c.tipo === 'tarjeta_credito'), [cuentas])
  const ids = useMemo(() => tarjetas.map(t => t.id), [tarjetas])

  const compromiso = useMemo(
    () => compromisoPorCuotas(tarjetas, comprobantes, mesActual),
    [tarjetas, comprobantes, mesActual])
  const costo = useMemo(
    () => costoFinanciero(comprobantes, { mesKey: mesActual, tarjetaIds: ids }),
    [comprobantes, mesActual, ids])

  if (!tarjetas.length) return null

  return (
    <div className="space-y-4">
      {/* ── De qué está hecho lo que viene ── */}
      <div className="card p-3">
        <p className="label">De qué son las cuotas que vienen — qué podrías evitar</p>
        <Reparto datos={compromiso.porFinalidad}
                 vacio="No tenés cuotas pendientes: todo lo que compraste con tarjeta se termina en el resumen que viene." />
      </div>

      {/* ── La alerta: sin juzgar, solo el dato ── */}
      {compromiso.ocio.total > 0 && (
        <div className="card p-3 bg-rose-50 border-rose-200">
          <p className="text-aux font-semibold text-rose-900">
            ⚠️ Tenés {formatMonto(compromiso.ocio.total)} de Extra / Ocio en cuotas
          </p>
          {compromiso.ocio.proximoMes > 0 && (
            <p className="text-aux text-rose-800/90 mt-0.5 leading-relaxed">
              Estás pagando <strong>{formatMonto(compromiso.ocio.proximoMes)}</strong> por mes
              por salidas y gustos de antes.
            </p>
          )}
        </div>
      )}

      {/* ── El mes que viene ── */}
      {compromiso.proximoMes > 0 && (
        <div className="card p-3">
          <p className="label">Qué se paga en {mesLabel(compromiso.mesProximo)}</p>
          <p className="text-xl font-bold text-gray-900">{formatMonto(compromiso.proximoMes)}</p>
          <div className="mt-2">
            <Reparto datos={compromiso.proximoPorFinalidad} vacio="—" />
          </div>
          {compromiso.porTarjeta.length > 1 && (
            <div className="mt-3 pt-2 border-t border-gray-100 space-y-1">
              {compromiso.porTarjeta.map(t => (
                <div key={t.id} className="flex items-baseline justify-between gap-2">
                  <span className="text-aux text-gray-600 min-w-0 truncate">💳 {t.nombre}</span>
                  <span className="text-aux text-gray-800 flex-shrink-0">
                    {formatMonto(t.proximoMes)}
                    <span className="text-nota text-gray-500"> · {formatMonto(t.total)} en total</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {costo.total > 0 && (
        <div className="card p-3">
          <p className="label">Lo que pagaste por financiarte</p>
          <p className="text-titulo font-bold text-rose-700">{formatMonto(costo.total)}</p>
          <p className="text-nota text-gray-500 leading-relaxed mt-0.5">
            Intereses, IVA, sellos y comisiones de {mesLabel(mesActual)} —
            {' '}{costo.cantidad} {costo.cantidad === 1 ? 'cargo' : 'cargos'}. No es una compra:
            es lo que costó pagar en cuotas.
          </p>
        </div>
      )}
    </div>
  )
}
