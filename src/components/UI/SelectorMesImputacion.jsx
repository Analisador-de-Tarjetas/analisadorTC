// src/components/UI/SelectorMesImputacion.jsx
// v2.164.0: ÚNICA implementación del selector "¿a qué mes corresponde?".
//
// La imputación a otro mes (cobrar un adelanto de sueldo, o gastar plata de un
// adelanto) nació en Carga → Manual y se fue quedando afuera de los demás
// modales que también registran movimientos. Para que no vuelva a pasar, la UI y
// la lógica de guardado viven acá y todos los modales las importan.
//
// Usar así:
//   const [mesImp, setMesImp] = useState(null)
//   <SelectorMesImputacion valor={mesImp} onCambio={setMesImp} fecha={fecha} esIngreso={...} />
//   ...al guardar: guardarComprobante(aplicarImputacion(datos, mesImp, { esIngreso, fecha, concepto }))

import { useMemo } from 'react'
import { hoyMesKey, sumarMesesKey, mesLabelKey } from '../../utils/fechasMes'
import { bolsasDeAdelanto } from '../../utils/adelantos'          // v2.360.0
import { useDirectorio } from '../../context/DirectorioContext'   // v2.360.0
import { formatMonto } from '../../utils/dinero'

/** Meses a los que se puede imputar: el de la fecha y los 6 siguientes. */
export function mesesImputables(fecha) {
  const base = String(fecha || '').slice(0, 7) || hoyMesKey()
  return Array.from({ length: 7 }, (_, i) => sumarMesesKey(base, i))
}

/**
 * Aplica la imputación a los datos del comprobante.
 *
 * La plata mueve el saldo HOY (el saldo suma todos los movimientos sin mirar la
 * fecha), pero el MES al que pertenece el movimiento es el elegido. Se guarda la
 * fecha real para no perderla, y en los ingresos se marca la clase "adelanto".
 */
export function aplicarImputacion(datos, mesImputado, { esIngreso = false, traspaso = false, fecha, concepto = '' } = {}) {
  if (!mesImputado) return datos
  const fechaReal = fecha || datos.fecha
  // v2.970.0: un traspaso entre cuentas propias no es ingreso ni gasto: solo cambia de mes
  const detalle = traspaso
    ? `Movido el ${fechaReal}, imputado a ${mesLabelKey(mesImputado)}`
    : esIngreso
    ? `Adelanto cobrado el ${fechaReal}, imputado a ${mesLabelKey(mesImputado)}`
    : `Gastado el ${fechaReal}, imputado a ${mesLabelKey(mesImputado)}`
  const base = String(concepto || datos.concepto || '').trim()
  return {
    ...datos,
    fecha:          `${mesImputado}-01`,
    imputado_a_mes: mesImputado,
    ...(esIngreso && !traspaso ? { fecha_cobro: fechaReal, clase_ingreso: 'adelanto' } : { fecha_real: fechaReal }),
    concepto: base ? `${base} · ${detalle}` : detalle,
  }
}

/**
 * v2.172.0: saca la imputación — el movimiento vuelve a pertenecer al mes en que
 * pasó de verdad. Se usa al EDITAR, cuando elegís "al mes en curso" en algo que
 * estaba imputado a otro mes.
 */
export function quitarImputacion(datos, fechaReal) {
  return {
    ...datos,
    fecha: fechaReal || datos.fecha,
    imputado_a_mes: null,
    fecha_real: null,
    fecha_cobro: null,
  }
}

export default function SelectorMesImputacion({
  valor,            // 'YYYY-MM' o null
  onCambio,         // (mes | null) => void
  fecha,            // fecha real del movimiento (para calcular los meses)
  esIngreso = false,
  // v2.970.0: transferencia entre cuentas propias — mover plata no la gasta ni
  // descuenta de un adelanto: solo dice a qué mes pertenece el movimiento
  traspaso = false,
  dondeEntra = null, // nombre de la cuenta, para el texto explicativo
  monto = null,      // v2.360.0: monto del movimiento, para descontarlo de la bolsa
  excluirId = null,  // v2.360.0: al EDITAR, el propio movimiento no cuenta como ya usado
  className = '',
}) {
  const meses = mesesImputables(fecha)

  // v2.360.0: la BOLSA del adelanto, acá adentro. Antes esta pantalla era el
  // único lugar donde se podía gastar plata de un adelanto, pero no lo decía en
  // ninguna parte: hablaba de "imputar a otro mes" y el que no sabía que eso era
  // lo mismo que "usar el adelanto", no lo usaba. Ahora se ve la plata que hay.
  const dir = useDirectorio()
  const bolsas = useMemo(() => {
    const todos = dir?.comprobantes || []
    return bolsasDeAdelanto(excluirId ? todos.filter(c => c?.id !== excluirId) : todos)
  }, [dir?.comprobantes, excluirId])
  const bolsaLibre = bolsas.find(b => b.disponible > 0) || null
  const bolsaMes   = valor ? bolsas.find(b => b.mes === valor) : null
  const importe    = Math.abs(Number(monto) || 0)
  const queda      = bolsaMes ? bolsaMes.disponible - importe : 0

  return (
    <div className={className} data-selector-mes-imputacion={traspaso ? 'traspaso' : (esIngreso ? 'ingreso' : 'gasto')}>
      <label className="label">{traspaso ? '¿De qué mes es esta plata?' : '¿A qué mes corresponde?'}</label>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onCambio(null)}
                className={`rounded-xl p-2.5 text-center transition-all border ${
                  !valor ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                         : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
                }`}>
          <div className="text-titulo mb-0.5">📅</div>
          <p className="text-aux font-semibold leading-tight">Al mes en curso</p>
        </button>
        <button type="button"
                onClick={() => onCambio(valor || sumarMesesKey(String(fecha || '').slice(0, 7) || hoyMesKey(), 1))}
                className={`rounded-xl p-2.5 text-center transition-all border ${
                  valor ? 'bg-amber-500 text-white border-amber-500 shadow-md'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-amber-300'
                }`}>
          <div className="text-titulo mb-0.5">⏩</div>
          <p className="text-aux font-semibold leading-tight">
            {esIngreso && !traspaso ? 'Es un adelanto' : 'Es plata de otro mes'}
          </p>
        </button>
      </div>

      {/* v2.360.0: si hay plata de un adelanto sin gastar, se avisa ANTES de
          elegir — es la única pista de que este selector sirve para eso. */}
      {!valor && !esIngreso && !traspaso && bolsaLibre && (
        <button type="button" onClick={() => onCambio(bolsaLibre.mes)}
                className="w-full mt-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-left">
          <p className="text-aux text-emerald-800 leading-relaxed">
            ⏩ Te queda <strong>{formatMonto(bolsaLibre.disponible)}</strong> del adelanto de{' '}
            <strong>{bolsaLibre.label}</strong> sin gastar. Si este gasto lo pagás con esa plata,
            tocá acá y se descuenta de ahí.
          </p>
        </button>
      )}

      {valor && (
        <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl animate-slide-up">
          <label className="label text-amber-800">¿A qué mes lo querés imputar?</label>
          <select className="input text-cuerpo" value={valor} onChange={(e) => onCambio(e.target.value)}>
            {meses.map(mk => <option key={mk} value={mk}>{mesLabelKey(mk)}</option>)}
          </select>
          <p className="text-aux text-amber-700 mt-1.5 leading-relaxed">
            {traspaso ? (
              <>💡 La plata pasa <strong>hoy</strong> (los saldos de las dos cuentas se actualizan ya),
              pero el movimiento va a figurar en <strong>{mesLabelKey(valor)}</strong>. Mover plata
              entre tus cuentas no la gasta: no se descuenta de ningún adelanto.</>
            ) : esIngreso ? (
              <>💡 La plata entra {dondeEntra ? <>a <strong>{dondeEntra}</strong></> : 'a tu caja'} <strong>hoy</strong>
              {' '}(el saldo se actualiza ya), pero el ingreso va a figurar en{' '}
              <strong>{mesLabelKey(valor)}</strong>. Se guarda como ⏩ Adelanto de sueldo.</>
            ) : (
              <>💡 La plata sale {dondeEntra ? <>de <strong>{dondeEntra}</strong></> : 'de tu caja'} <strong>hoy</strong>
              {' '}(el saldo se actualiza ya), pero el gasto va a figurar en{' '}
              <strong>{mesLabelKey(valor)}</strong> — así se descuenta del adelanto de ese mes y no
              ensucia el mes actual.</>
            )}
          </p>

          {/* v2.360.0: cuánto queda de la bolsa después de este gasto */}
          {!esIngreso && !traspaso && bolsaMes && (
            <div className={`mt-2 p-2 rounded-lg border ${
              importe > bolsaMes.disponible ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'
            }`}>
              {importe > 0 ? (
                importe > bolsaMes.disponible ? (
                  <p className="text-aux text-rose-700 leading-relaxed">
                    ⚠️ Del adelanto de {bolsaMes.label} quedan <strong>{formatMonto(bolsaMes.disponible)}</strong> y
                    este gasto es de <strong>{formatMonto(importe)}</strong>. Se puede guardar igual, pero{' '}
                    {formatMonto(importe - bolsaMes.disponible)} van a quedar como gasto de {bolsaMes.label} sin
                    plata que lo respalde.
                  </p>
                ) : (
                  <p className="text-aux text-emerald-800 leading-relaxed">
                    ✅ Sale del adelanto de <strong>{bolsaMes.label}</strong>:
                    de {formatMonto(bolsaMes.disponible)} quedan <strong>{formatMonto(queda)}</strong> para el resto
                    del mes (por ejemplo, para pagar la tarjeta).
                  </p>
                )
              ) : (
                <p className="text-aux text-emerald-800 leading-relaxed">
                  ✅ Hay <strong>{formatMonto(bolsaMes.disponible)}</strong> de adelanto de {bolsaMes.label} sin
                  gastar. Este gasto se descuenta de ahí.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
