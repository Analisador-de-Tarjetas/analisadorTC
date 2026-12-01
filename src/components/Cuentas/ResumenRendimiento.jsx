// src/components/Cuentas/ResumenRendimiento.jsx
//
// v2.877.0: las piezas que comparten la tira de rendimientos de la cuenta y el
// historial completo (cómo se dice un mes, su resumen, la fecha corta). Viven
// aparte para que los dos las importen sin un ciclo de imports.
// Muestran, NO calculan: el mes llega hecho de `utils/rendimientoReal.js`.

export const fechaCorta = (iso) => {
  const [y, m, d] = String(iso || '').split('-')
  return y && m && d ? `${d}/${m}/${y}` : ''
}
export const pctTxt = (v) => v === null || v === undefined ? '—'
  : `${v > 0 ? '+' : ''}${v.toLocaleString('es-AR', { maximumFractionDigits: 2 })}%`
export const TONO = { gana: 'text-emerald-700', empata: 'text-gray-700', pierde: 'text-rose-700' }

/** Lo que dice la tira cerrada sobre la inflación, según qué datos hay. */
export function lecturaDelMes(r) {
  if (!r) return null
  if (r.motivo === 'moneda') return { texto: 'En dólares: no se compara con la inflación (el IPC es en pesos)', tono: 'text-gray-600' }
  if (r.motivo === 'sinBase') return { texto: 'Mes anterior al alta de la cuenta: no hay saldo de partida para el %', tono: 'text-gray-600' }
  if (r.motivo === 'sinCapital') return { texto: 'Sin saldo en la cuenta ese mes: no hay % para calcular', tono: 'text-gray-600' }
  if (r.motivo === 'sinRegistros') return { texto: 'Mes en curso · todavía sin rendimientos cargados', tono: 'text-gray-600' }
  if (r.tipoReal === 'estimado') {
    return { texto: `≈ ${r.veredicto.label} · ${pctTxt(r.real)} real (estimado al día ${r.dias})`, tono: TONO[r.veredicto.nivel] }
  }
  if (r.tipoReal === 'definitivo') {
    return { texto: `${r.veredicto.icono} ${r.veredicto.label} · ${pctTxt(r.real)} real`, tono: TONO[r.veredicto.nivel] }
  }
  if (r.motivo === 'faltaIPC') {
    return r.estado === 'enCurso'
      ? { texto: 'Mes en curso · la comparación con la inflación queda pendiente (falta el IPC)', tono: 'text-gray-600' }
      : { texto: 'Falta el IPC de este mes para saber si le ganás', tono: 'text-amber-800' }
  }
  return null
}

/** El mes: lo acreditado, sobre qué capital, y contra la inflación si se puede. */
export function ResumenDelMes({ r, fmt, onTraerIPC }) {
  if (r.nominal === null && r.motivo !== 'sinBase' && r.motivo !== 'sinCapital') return null
  const v = r.veredicto
  return (
    <div className={`p-2.5 rounded-xl border ${
      v?.nivel === 'gana' ? 'bg-emerald-100/80 border-emerald-300'
        : v?.nivel === 'pierde' ? 'bg-rose-50 border-rose-200'
        : 'bg-white/70 border-emerald-200'}`} data-rend-resumen>
      <Fila t="Acreditado" v={`+${fmt(r.generado, r.moneda)}`} fuerte />
      {r.capital?.conocido && (
        <>
          <Fila t={r.capital.aportes || r.capital.retiros ? 'Capital promedio del mes' : 'Saldo al empezar el mes'}
                v={fmt(r.capital.promedio, r.moneda)} />
          {(r.capital.aportes > 0 || r.capital.retiros > 0) && (
            <p className="text-nota text-gray-600 leading-relaxed">
              Arrancó con {fmt(r.capital.inicial, r.moneda)}
              {r.capital.aportes > 0 && <> · entraron {fmt(r.capital.aportes, r.moneda)}</>}
              {r.capital.retiros > 0 && <> · salieron {fmt(r.capital.retiros, r.moneda)}</>}
              . Cada peso cuenta los días que estuvo en la cuenta.
            </p>
          )}
          {r.capital.aproximado && (
            <p className="text-nota text-amber-800">Mes del alta: el saldo de partida es aproximado.</p>
          )}
        </>
      )}
      {r.nominal !== null && <Fila t={`Rindió${r.estado === 'enCurso' ? ` (hasta el día ${r.dias})` : ''}`} v={pctTxt(r.nominal)} />}
      {r.inflacionUsada !== null && (
        <Fila t={r.tipoReal === 'estimado' ? `Inflación de ${r.dias} de ${r.diasDelMes} días (estimada)` : 'Inflación del mes'}
              v={`${r.inflacionUsada.toLocaleString('es-AR')}%`} />
      )}
      {r.real !== null && (
        <div className="flex items-baseline justify-between gap-2 mt-1 pt-1 border-t border-gray-300/40" data-rend-real>
          <p className={`text-aux font-semibold ${TONO[v.nivel]}`}>
            {r.tipoReal === 'estimado' ? '≈ ' : `${v.icono} `}{v.label}
          </p>
          <p className={`text-cuerpo font-bold ${TONO[v.nivel]}`}>{pctTxt(r.real)}</p>
        </div>
      )}
      {r.poderDeCompra !== null && Math.abs(r.poderDeCompra) >= 1 && (
        <p className="text-nota text-gray-600 mt-1 leading-relaxed">
          {r.tipoReal === 'estimado' ? `Hasta el día ${r.dias}, en` : 'En'} poder de compra {r.poderDeCompra >= 0 ? 'ganaste' : 'perdiste'}{' '}
          <strong>{fmt(Math.abs(r.poderDeCompra), r.moneda)}</strong> (capital × rendimiento real). No es
          plata que entró: es lo que vale lo acreditado medido en precios.
        </p>
      )}
      {r.motivo === 'faltaIPC' && (
        <p className="text-nota text-gray-600 mt-1 leading-relaxed">
          {r.estado === 'enCurso'
            ? 'La inflación de este mes todavía no está cargada: la comparación queda pendiente. No se usa la de otro mes.'
            : <>Falta el IPC de este mes. Es la misma tabla de inflación de Servicios / alquiler: se carga una vez para todo el hogar.</>}
        </p>
      )}
      {r.motivo === 'faltaIPC' && r.estado === 'cerrado' && onTraerIPC && (
        <button type="button" onClick={onTraerIPC} data-rend-traer-ipc
                className="mt-1.5 w-full py-2 rounded-lg text-aux font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100">
          ⬇️ Traer la inflación del INDEC
        </button>
      )}
      {r.motivo === 'moneda' && (
        <p className="text-nota text-gray-600 mt-1">El IPC mide precios en pesos: contra él solo se compara lo que rinde en pesos.</p>
      )}
      {(r.motivo === 'sinBase' || r.motivo === 'sinCapital') && (
        <p className="text-nota text-gray-600 mt-1">
          {r.motivo === 'sinBase'
            ? 'Es un mes anterior al alta de la cuenta: no se sabe con cuánto arrancó, así que no hay %.'
            : 'La cuenta no tuvo saldo ese mes: no hay sobre qué calcular el %.'}
        </p>
      )}
    </div>
  )
}

export const Fila = ({ t, v, fuerte }) => (
  <div className="flex items-baseline justify-between gap-2">
    <p className="text-aux text-gray-600">{t}</p>
    <p className={`text-aux tabular-nums ${fuerte ? 'font-bold text-gray-900' : 'font-semibold text-gray-800'}`}>{v}</p>
  </div>
)

