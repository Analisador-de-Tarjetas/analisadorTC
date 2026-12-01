// src/components/UI/TopePorDondeSale.jsx
//
// v2.583.0: EL LÍMITE, APENAS ELEGÍS LA CUENTA.
// v2.586.0: y ahí van LOS DOS — el de la cuenta y el de su dueño.
//
// "Quiero que el detalle del límite de la cuenta pero persona y por semana
// vayan abajo de la cuenta, como te había pedido."
//
// Los topes de categoría, bloque y finalidad miran EL GASTO: en qué, en qué
// área, para qué. Estos dos miran POR DÓNDE SALE la plata, y esa es una
// pregunta que solo se puede contestar mientras la cuenta todavía se puede
// cambiar. Por eso viven acá, pegados al selector, y no abajo del todo con los
// otros tres: allá la respuesta llega cuando ya elegiste.
//
// ⚠️ Los controles salen de `controlesDeLaCuenta` (utils/impacto.js), los
// mismos que arma `impactoDeMovimiento`. Esta pantalla no calcula un tope: lee
// el que ya existe. Lo único que hace acá es contar lo gastado, porque cada
// tope lo cuenta distinto — la cuenta mira una cuenta, la persona mira TODAS
// las suyas.
//
// El toggle mes/semana no es una preferencia de estilo: son dos ventanas de la
// misma plata y cuál importa depende del momento. A fin de mes manda el del
// mes; un martes, el de la semana es el que todavía se puede decidir.
import { useMemo, useState } from 'react'
import { gastoDeCuenta, gastoDeMiembro, topesDeMiembro, semanaDe,
         rangoDeSemana } from '../../utils/topes'
import { controlesDeLaCuenta, movimientosDelMes,
         movimientosDeLaSemana } from '../../utils/impacto'
import { impactoEnCuenta } from '../../utils/tiposComprobante'
import { naturalezaDelMovimiento } from '../../utils/naturaleza'
import { useDirectorio } from '../../context/DirectorioContext'
import { useCuentas } from '../../context/CuentasContext'
import { useHogar } from '../../context/HogarContext'
import BarraTope from './BarraTope'

/** 'YYYY-MM-DD' → 'DD/MM', que es como se lee una semana. */
const dm = (iso) => `${String(iso).slice(8, 10)}/${String(iso).slice(5, 7)}`

const COMO_GASTO = {
  impactoDe: impactoEnCuenta,
  esGasto: (c) => naturalezaDelMovimiento(c).esGasto,
}

export default function TopePorDondeSale({ cuenta, monto = 0, fecha = '', mes: mesImputado = '', excluirId = '' }) {
  // Con `|| {}`: esto se dibuja también fuera de los proveedores. Sin topes no
  // muestra nada, así que no puede exigir contexto para existir.
  const dir = useDirectorio() || {}
  const { cuentas = [] } = useCuentas() || {}
  const { hogar } = useHogar() || {}
  const [ventana, setVentana] = useState('semana')   // arranca en la que se decide

  // v2.736.0: gastado con plata de otro mes → se mide contra el tope de ese mes
  const mes = mesImputado || String(fecha || '').slice(0, 7)
  const semana = fecha ? semanaDe(fecha) : ''

  const controles = useMemo(() => {
    if (!cuenta) return []
    const todos = dir?.comprobantes || []
    const delMes = movimientosDelMes(todos, mes, excluirId)
    const deLaSemana = semana ? movimientosDeLaSemana(todos, semana, excluirId) : []

    // ⚠️ El dueño de la cuenta, no quien carga el movimiento: la plata es de
    // quien es la cuenta.
    const info = cuenta.propietario ? hogar?.miembrosInfo?.[cuenta.propietario] : null
    const miembro = info
      ? { ...topesDeMiembro(hogar?.topesMiembro, info.uid), uid: info.uid, nombre: info.nombre }
      : null
    const ids = info ? cuentas.filter(c => c.propietario === info.uid).map(c => c.id) : []

    return controlesDeLaCuenta({
      monto, mes, fecha, cuenta,
      gastadoCuenta: gastoDeCuenta(delMes, cuenta.id, COMO_GASTO),
      gastadoCuentaSemana: semana ? gastoDeCuenta(deLaSemana, cuenta.id, COMO_GASTO) : 0,
      miembro,
      gastadoMiembro: gastoDeMiembro(delMes, ids, COMO_GASTO),
      gastadoMiembroSemana: semana ? gastoDeMiembro(deLaSemana, ids, COMO_GASTO) : 0,
    }).controles
  }, [cuenta, monto, mes, fecha, semana, excluirId, dir?.comprobantes, cuentas,
      hogar?.miembrosInfo, hogar?.topesMiembro])

  // ⚠️ Sin ningún tope puesto no se dibuja una barra en cero: se calla. Un 0%
  // sobre algo que nadie limitó es una respuesta inventada.
  if (!cuenta || controles.length === 0) return null

  const hayMes = controles.some(c => c.hay)
  const haySemana = controles.some(c => c.semana)
  // Si la ventana elegida no existe para nadie, se muestra la que sí existe:
  // callarse porque el usuario apretó "Mes" sería esconder el dato que hay.
  const cual = (ventana === 'semana' && haySemana) || !hayMes ? 'semana' : 'mes'
  const r = cual === 'semana' && fecha ? rangoDeSemana(fecha) : null

  // Una fila por control, en la ventana elegida. El que no tiene tope en esa
  // ventana se muestra en la otra, con su rótulo: es su único dato.
  const filas = controles.map(c => {
    const usaSemana = cual === 'semana' ? !!c.semana : !c.hay
    const estado = usaSemana ? c.semana : c
    if (!estado?.hay) return null
    return { clave: c.tipo, etiqueta: c.etiqueta, estado,
             medida: usaSemana ? 'ESTA SEMANA' : c.medida }
  }).filter(Boolean)

  return (
    <div className="mt-1.5 rounded-xl bg-gray-50 p-2.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-nota text-gray-600 min-w-0 truncate">
          🎯 {cual === 'semana'
            ? (r ? `Esta semana · del ${dm(r.desde)} al ${dm(r.hasta)}` : 'Esta semana')
            : 'Este mes'}
        </p>
        {/* Las dos ventanas, si las dos existen. Con una sola no hay nada que
            elegir y el botón sería un adorno que además engaña. */}
        {hayMes && haySemana && (
          <div className="flex gap-1 shrink-0">
            {[['semana', 'Semana'], ['mes', 'Mes']].map(([id, label]) => (
              <button key={id} type="button" onClick={() => setVentana(id)}
                      className={`text-nota font-semibold px-2 py-1 rounded-lg transition-colors ${
                        cual === id ? 'bg-brand-600 text-white'
                                    : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {filas.map(f => (
        <BarraTope key={f.clave} tope={f.estado} compacta
                   etiqueta={f.etiqueta} medida={f.medida} />
      ))}

      {/* Lo que falta, dicho en vez de dejar pensando que no existe. */}
      {!haySemana && (
        <p className="text-nota text-gray-500 leading-relaxed">
          Sin límite semanal. Se pone en 🎯 Límites, adentro de la cuenta o de la persona.
        </p>
      )}
    </div>
  )
}
