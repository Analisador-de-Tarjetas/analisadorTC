// src/components/UI/ModalDeTope.jsx
//
// v2.585.0: EL MODAL DE UN TOPE. UNO SOLO.
//
// Nació como `ModalTopeCuenta` en la v2.583.0. Cuando apareció el tope de cada
// PERSONA del hogar, el modal era el mismo salvo tres textos: copiarlo habría
// sido tener dos pantallas que hacen lo mismo, y a la tercera corrección una
// iba a quedar atrás. Es la misma regla que ya rige los cálculos —una sola
// función por número— aplicada a la pantalla.
//
// Lo que cambia entre un tope y otro es SOLO el texto y de dónde salen los
// números; lo que no cambia es todo lo demás:
//
//   · los dos controles juntos: el del MES dice cómo venís, el de la SEMANA es
//     el que todavía se puede decidir. Ninguno reemplaza al otro.
//   · los campos son `<CamposTope>` y `<CamposTopeSemanal>`, los mismos que usa
//     el tope de categoría y el de finalidad.
//   · el desglose por finalidad es una LECTURA. No hay un tope por cada una.
//
// ⚠️ Este componente NO calcula plata. Recibe lo gastado ya hecho, porque cada
// tope lo cuenta distinto: el de una cuenta mira una, el de una persona mira
// todas las suyas. Acá adentro solo se muestra y se guarda.
import { useEffect, useState } from 'react'
import CamposTope from '../Categorias/CamposTope'
import CamposTopeSemanal from '../Categorias/CamposTopeSemanal'
import { conTopeDelMes, topeEsDelMes, estadoTopeCuenta } from '../../utils/topes'
import { labelFinalidad } from '../../data/finalidades'
import { formatMonto } from '../../utils/dinero'
import { hoyISO } from '../../utils/fechas'
import { mesLabelKey } from '../../utils/fechasMes'
import BarraTope from './BarraTope'
import AvisoError from './AvisoError'

/**
 * @param entidad       lo que tiene (o va a tener) `tope`/`topes`/`topeSemana`/`semanas`
 * @param titulo        "🎯 Límites de gasto"
 * @param sub           de qué es: "🏦 Brubank (ANA)" o "👤 Ana"
 * @param explicacion   qué mide ESTE tope, dicho antes de pedir un número
 * @param ayudaMes      la línea chica debajo de los campos del mes
 * @param gastadoMes    lo que ya salió en el mes  (calculado por quien llama)
 * @param gastadoSemana lo mismo, de la semana
 * @param porFinalidad  [{ finalidad, total, pct }] — el desglose, para LEER
 * @param notaDesglose  por qué el desglose no es un tope por finalidad
 * @param onGuardar     (campos) => Promise. Los campos son los cuatro de arriba
 */
export default function ModalDeTope({
  entidad, mes, idCampo = 'tope', moneda = 'ARS',
  titulo = '🎯 Límites de gasto', sub = '', explicacion = '', ayudaMes = '',
  gastadoMes = 0, gastadoSemana = 0,
  porFinalidad = [], tituloDesglose = 'En qué se fue este mes', notaDesglose = '',
  onGuardar, onClose,
}) {
  const [tope, setTope] = useState(() => (Number(entidad?.tope) > 0 ? String(entidad.tope) : ''))
  const [topeMes, setTopeMes] = useState(
    () => (topeEsDelMes(entidad, mes) ? String(entidad.topes[mes]) : ''))
  const [topeSemana, setTopeSemana] = useState(
    () => (Number(entidad?.topeSemana) > 0 ? String(entidad.topeSemana) : ''))
  const [semanas, setSemanas] = useState(() => entidad?.semanas || {})
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const money = (v) => formatMonto(v, moneda)

  const estadoMes = estadoTopeCuenta(
    { tope: Number(topeMes) || Number(tope) || 0 }, { gastado: gastadoMes })
  const estadoSemana = estadoTopeCuenta(
    { tope: Number(topeSemana) || 0 }, { gastado: gastadoSemana })

  const guardar = async () => {
    setGuardando(true); setError(null)
    try {
      await onGuardar({
        tope: Number(tope) || 0,
        topes: conTopeDelMes(entidad, mes, topeMes),
        topeSemana: Number(topeSemana) || 0,
        semanas,
      })
      onClose()
    } catch (err) {
      setError(err)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      {/* ⚠️ v2.584.0: ESTA es la cáscara de modal del proyecto, escrita a mano
          como en los otros veinte. La v2.583.0 usaba `modal-fondo`/`modal-hoja`,
          que no existen en ningún lado: sin CSS el panel no flotaba, quedaba
          adentro del detalle de la cuenta y le comía el ancho en el celular. */}
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden flex flex-col"
           style={{ maxHeight: '86dvh' }}>
        <div className="flex items-start justify-between gap-2 p-4 border-b border-gray-100">
          <div className="min-w-0">
            <p className="text-titulo font-bold text-gray-900">{titulo}</p>
            <p className="text-aux text-gray-500 truncate">{sub}</p>
          </div>
          <button type="button" onClick={onClose}
                  className="text-cuerpo text-gray-500 hover:text-gray-700 px-2 py-2">✕</button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* ⚠️ QUÉ MIDE ESTE TOPE, dicho antes que los campos. Sin esa frase se
              confunde con el tope de categoría, que mide otra cosa. */}
          {explicacion && (
            <p className="text-aux text-gray-600 leading-relaxed">{explicacion}</p>
          )}

          {/* ─── CÓMO VENÍS, antes de pedir un número ─── */}
          {(estadoMes.hay || estadoSemana.hay) && (
            <div className="space-y-2">
              {estadoMes.hay && (
                <BarraTope tope={estadoMes} etiqueta={mesLabelKey(mes)} medida="ESTE MES" />
              )}
              {estadoSemana.hay && (
                <BarraTope tope={estadoSemana} etiqueta="Esta semana" medida="ESTA SEMANA" />
              )}
            </div>
          )}

          <div>
            <p className="text-aux font-semibold text-gray-700 mb-1.5">📅 Límite del mes</p>
            <CamposTope tope={tope} setTope={setTope} topeMes={topeMes} setTopeMes={setTopeMes}
                        mes={mes} id={idCampo}
                        ayuda={ayudaMes || 'El de siempre rige todos los meses. El del mes lo pisa solo en este.'} />
          </div>

          <div>
            <p className="text-aux font-semibold text-gray-700 mb-1.5">🗓️ Límite de la semana</p>
            <CamposTopeSemanal entidad={entidad} hoy={hoyISO()}
                               topeSemana={topeSemana} setTopeSemana={setTopeSemana}
                               semanas={semanas} setSemanas={setSemanas} />
            <p className="text-nota text-gray-500 leading-relaxed mt-1">
              No reemplaza al del mes: son la misma plata en dos ventanas. El del mes dice cómo
              venís; el de la semana es el que todavía podés decidir.
            </p>
          </div>

          {/* ─── EN QUÉ SE FUE, que es la lectura y no un tope más ─── */}
          {porFinalidad.length > 0 && (
            <div>
              <p className="text-aux font-semibold text-gray-700 mb-1">
                {tituloDesglose} ({money(gastadoMes)})
              </p>
              <div className="space-y-1">
                {porFinalidad.map(f => (
                  <div key={f.finalidad || 'sin'}
                       className="flex items-baseline justify-between gap-2 px-2.5 py-1.5 bg-gray-50 rounded-lg">
                    <span className="text-aux text-gray-700 min-w-0 truncate">
                      {f.finalidad ? labelFinalidad(f.finalidad) : '⚪ Sin clasificar'}
                    </span>
                    <span className="text-aux text-gray-600 shrink-0">
                      {money(f.total)} <span className="text-nota text-gray-500">· {f.pct}%</span>
                    </span>
                  </div>
                ))}
              </div>
              {notaDesglose && (
                <p className="text-nota text-gray-500 leading-relaxed mt-1.5">{notaDesglose}</p>
              )}
            </div>
          )}

          {error && <AvisoError error={error} />}
        </div>

        <div className="flex gap-2 p-4 border-t border-gray-100 shrink-0">
          <button type="button" onClick={onClose}
                  className="btn-secondary flex-1 justify-center">Cancelar</button>
          <button type="button" onClick={guardar} disabled={guardando}
                  className="btn-primary flex-1 justify-center">
            {guardando ? 'Guardando…' : 'Guardar límites'}
          </button>
        </div>
      </div>
    </div>
  )
}
