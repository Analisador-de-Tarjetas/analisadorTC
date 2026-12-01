// src/components/Cuentas/ModalCostoCuenta.jsx
// v2.410.0: lo que te sale tener esta cuenta.
//
// El desglose de un número que la app podía calcular hace rato y nunca sumó:
// las retenciones de IIBB, el interés de las recargas y los impuestos y
// comisiones que le cargaste. Al lado, el mismo número de los últimos 12 meses,
// porque un costo mensual chico repetido doce veces deja de ser chico.

import { useMemo, useState } from 'react'
import { costoDeCuenta, costoUltimoAnio } from '../../utils/costoCuenta'
import { formatMonto } from '../../utils/dinero'
import { useOcultarSaldos, enmascarar } from '../../hooks/useOcultarSaldos'
import { impactoEnCuenta } from '../../utils/tiposComprobante'

const PARTES = [
  { id: 'iibb',     icono: '🧾', label: 'Retenciones de IIBB',
    ayuda: 'El banco te retiene un porcentaje de cada transferencia que entra. Es un impuesto: esa plata no vuelve.' },
  { id: 'recargas', icono: '💳', label: 'Interés de las recargas',
    ayuda: 'Lo que pagaste de más para meter plata acá desde una tarjeta.' },
  { id: 'cargos',   icono: '🏦', label: 'Impuestos y comisiones',
    ayuda: 'Los egresos que categorizaste como impuestos o comisiones. Si nunca los categorizaste, acá no aparecen.' },
]

export default function ModalCostoCuenta({ cuenta, comprobantes = [], periodo, periodoLabel, onClose }) {
  const { oculto } = useOcultarSaldos()
  const mo = cuenta?.moneda || 'ARS'
  const fmt = (m) => oculto ? enmascarar(formatMonto(m, mo)) : formatMonto(m, mo)
  const [abierta, setAbierta] = useState(null)

  const c    = useMemo(() => costoDeCuenta(cuenta, comprobantes, periodo || {}), [cuenta, comprobantes, periodo])
  const anio = useMemo(() => costoUltimoAnio(cuenta, comprobantes), [cuenta, comprobantes])

  const montoDe = (parte, x) => parte === 'recargas' ? x._costo : Math.abs(impactoEnCuenta(x, cuenta.id) || Number(x.monto) || 0)

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden"
           style={{ maxHeight: '86dvh' }}>
        <div className="p-4 text-white bg-gradient-to-br from-slate-700 to-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-aux opacity-90">🏦 Lo que te cuesta esta cuenta</p>
              <p className="text-2xl font-bold leading-tight">{fmt(c.total)}</p>
              <p className="text-nota opacity-85 mt-0.5 capitalize">
                {periodoLabel}
                {c.pct !== null && <span className="normal-case"> · {c.pct.toLocaleString('es-AR')}% de lo que entró</span>}
              </p>
            </div>
            <button onClick={onClose} className="text-white/80 hover:text-white text-xl leading-none toque">✕</button>
          </div>

          {/* El mismo costo a un año: un número chico repetido doce veces deja
              de ser chico, y es a un año que se decide si la cuenta conviene. */}
          {anio.total > c.total + 0.005 && (
            <div className="mt-3 p-2.5 rounded-xl bg-white/10">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-aux opacity-85">En los últimos 12 meses</span>
                <span className="text-cuerpo font-bold">{fmt(anio.total)}</span>
              </div>
              {anio.pct !== null && (
                <p className="text-nota opacity-70 mt-0.5">
                  el {anio.pct.toLocaleString('es-AR')}% de todo lo que entró a esta cuenta en el año
                </p>
              )}
            </div>
          )}
        </div>

        <div className="p-4 space-y-2 overflow-y-auto scroll-lista" style={{ maxHeight: 'calc(86dvh - 190px)' }}>
          {!c.hay ? (
            <p className="text-cuerpo text-gray-500 text-center py-6">
              Esta cuenta no te costó nada en {periodoLabel}. 🎉
            </p>
          ) : PARTES.map(p => {
            const d = c[p.id]
            if (!d || d.total <= 0.005) return null
            const pct = c.total > 0 ? Math.round((d.total / c.total) * 100) : 0
            const abre = abierta === p.id
            return (
              <div key={p.id} className={`rounded-xl border ${abre ? 'border-gray-300 bg-gray-50' : 'border-gray-200'}`}>
                <button type="button" onClick={() => setAbierta(a => a === p.id ? null : p.id)}
                        className="w-full text-left p-2.5">
                  <div className="flex items-center gap-2">
                    <span className={`text-gray-400 transition-transform ${abre ? 'rotate-90' : ''}`}>›</span>
                    <span className="text-cuerpo flex-shrink-0">{p.icono}</span>
                    <span className="text-aux font-semibold text-gray-800 flex-1 min-w-0 truncate">
                      {p.label}<span className="font-normal text-gray-500"> · {d.cantidad}</span>
                    </span>
                    <span className="text-aux font-bold text-gray-900 flex-shrink-0">{fmt(d.total)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 ml-5">
                    <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                      <div className="h-full rounded-full bg-slate-500" style={{ width: `${Math.max(2, pct)}%` }} />
                    </div>
                    <span className="text-nota text-gray-500 w-9 text-right flex-shrink-0">{pct}%</span>
                  </div>
                </button>
                {abre && (
                  <div className="px-2.5 pb-2.5 space-y-1 animate-slide-up">
                    <p className="text-nota text-gray-600 leading-relaxed pb-1">{p.ayuda}</p>
                    {d.items.map(x => (
                      <div key={x.id} className="flex items-center gap-2 p-2 rounded-lg bg-white border border-gray-100">
                        <div className="min-w-0 flex-1">
                          <p className="text-aux text-gray-800 truncate">
                            {x.receptor || x.concepto || 'Cargo'}
                            {p.id === 'recargas' && x._pct > 0 && (
                              <span className="text-gray-500"> · {x._pct}%</span>
                            )}
                          </p>
                          <p className="text-nota text-gray-500">{x.fecha}</p>
                        </div>
                        <span className="text-aux font-semibold text-gray-800 flex-shrink-0">
                          {fmt(montoDe(p.id, x))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}

          {/* Lo que este número NO puede saber, dicho de frente */}
          <p className="text-nota text-gray-500 leading-relaxed pt-1">
            Las retenciones y el interés de las recargas los tiene la app sola. Los impuestos y
            comisiones dependen de que los hayas categorizado como tales: si el banco te cobró
            mantenimiento y quedó en "Otro", no está contado acá.
          </p>

          <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>
        </div>
      </div>
    </div>
  )
}
