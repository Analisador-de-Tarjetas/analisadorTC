// src/components/Cuentas/ModalTopeCuenta.jsx
//
// v2.583.0: 🎯 LOS LÍMITES DE UNA CUENTA.
//
// "Me gustaría que a los límites los pongas así como los botones de nuevo
// movimiento, de interna — que estén ahí. Y aparte del límite mensual, un
// límite semanal."
//
// ⚠️ El tope vivía adentro de "Editar cuenta", junto al CBU y el color. Ahí es
// un dato de configuración que se toca una vez; acá arriba es una herramienta
// que se mira. No es lo mismo: el tope sirve cuando se revisa seguido, y para
// eso tiene que estar a un toque de los números.
//
// v2.585.0: la pantalla es `<ModalDeTope>`, compartida con el tope de cada
// persona del hogar. Acá quedó SOLO lo que es propio de una cuenta: qué mide
// el tope y cómo se cuenta lo que salió por ella.
import ModalDeTope from '../UI/ModalDeTope'
import { gastoDeCuenta, porFinalidadDeCuenta, semanaDe } from '../../utils/topes'
import { movimientosDelMes, movimientosDeLaSemana } from '../../utils/impacto'
import { impactoEnCuenta } from '../../utils/tiposComprobante'
import { naturalezaDelMovimiento } from '../../utils/naturaleza'
import { hoyISO } from '../../utils/fechas'
import { hoyMesKey } from '../../utils/fechasMes'
import { iconoDeCuenta } from '../../services/cuentasService' // v2.630.0

export const COMO_GASTO = {
  impactoDe: impactoEnCuenta,
  esGasto: (c) => naturalezaDelMovimiento(c).esGasto,
}

export default function ModalTopeCuenta({ cuenta, comprobantes = [], onGuardar, onClose }) {
  const mes = hoyMesKey()
  const semana = semanaDe(hoyISO())

  // Lo que YA salió por esta cuenta, en las dos ventanas.
  const delMes = movimientosDelMes(comprobantes, mes)
  const deLaSemana = movimientosDeLaSemana(comprobantes, semana)
  const gastadoMes = gastoDeCuenta(delMes, cuenta?.id, COMO_GASTO)
  const gastadoSemana = gastoDeCuenta(deLaSemana, cuenta?.id, COMO_GASTO)

  // ⚠️ El desglose por finalidad es una LECTURA, no un tope por cada una: un
  // tope por cuenta y finalidad serían más de cien números para cargar a mano.
  const porFinalidad = porFinalidadDeCuenta(delMes, cuenta?.id, COMO_GASTO)

  return (
    <ModalDeTope
      entidad={cuenta} mes={mes} idCampo="tope-cuenta" moneda={cuenta?.moneda || 'ARS'}
      sub={`${iconoDeCuenta(cuenta)} ${cuenta?.nombre || ''}`.trim()}
      explicacion={
        <>
          Cuánta plata querés que salga por esta cuenta. Es otra pregunta que el tope de una
          categoría: ese mira <strong>en qué</strong> gastás, este mira <strong>por dónde</strong>{' '}
          sale. Lo que movés a otra cuenta tuya no cuenta.
        </>
      }
      gastadoMes={gastadoMes} gastadoSemana={gastadoSemana}
      porFinalidad={porFinalidad}
      notaDesglose={'Es para mirar, no para limitar: un tope por cada cuenta y cada finalidad '
        + 'serían más de cien números para cargar a mano. Los topes por finalidad se ponen una '
        + 'sola vez, en 🎯 Finalidad, y valen para todas las cuentas.'}
      onGuardar={onGuardar} onClose={onClose} />
  )
}
