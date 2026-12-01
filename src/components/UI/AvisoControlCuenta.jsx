// src/components/UI/AvisoControlCuenta.jsx
//
// v2.980.0: ⚠️ el movimiento que estás cargando (o editando) cae ANTES del
// último ✅ Revisado hasta acá de su cuenta. Solo avisa: no frena, no cambia la
// fecha ni mueve el control. Después de guardar, el control queda afectado y
// lo dice la cuenta (con este movimiento como causa).
//
// Es la pieza `controlRevisado` de `scripts/puertas.mjs`: va en todas las
// puertas de carga (y en editar y transferir).
import { useCuentas } from '../../context/CuentasContext'
import { esAnteriorAlControl, fechaCortaControl } from '../../utils/controlRevision'
import { compararConPosicion } from '../../utils/trazabilidad'

/**
 * @param cuentaIds  las cuentas que toca el movimiento (origen / destino)
 * @param fecha,hora lo que dice el formulario ahora
 * @param original   al editar: el movimiento como está guardado (si ya estaba
 *                   adentro de lo revisado, tocarlo también lo afecta)
 */
export default function AvisoControlCuenta({ cuentaIds = [], fecha, hora, original = null, className = '' }) {
  const { cuentas = [] } = useCuentas() || {}
  const ids = [...new Set((cuentaIds || []).filter(Boolean))]
  const afectadas = ids
    .map(id => cuentas.find(c => c.id === id))
    .filter(c => c && c.tipo !== 'tarjeta_credito' && c.controlRevision?.clave)
    .map(c => {
      const ctl = c.controlRevision
      const nuevaAntes = esAnteriorAlControl({ fecha, hora }, ctl)
      const yaAdentro = !!original?.id
        && (original.cuenta_origen_id === c.id || original.cuenta_destino_id === c.id)
        && (original.id === ctl.movId || compararConPosicion(original, ctl) <= 0)
      return (nuevaAntes || yaAdentro) ? { cuenta: c, ctl, nuevaAntes, yaAdentro } : null
    })
    .filter(Boolean)
  if (!afectadas.length) return null
  return (
    <div className={`rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 space-y-1 ${className}`} data-aviso-control-cuenta>
      {afectadas.map(({ cuenta, ctl, yaAdentro }) => (
        // ya estaba adentro (editar): solo lo afecta cambiar lo que mueve el saldo
        <p key={cuenta.id} className="text-aux text-amber-900 leading-relaxed" data-aviso-control={cuenta.id}
           data-aviso-control-tipo={yaAdentro ? 'adentro' : 'anterior'}>
          {yaAdentro
            ? <>⚠️ Este movimiento está dentro de lo que ya revisaste en <b>{cuenta.nombre}</b> (hasta el {fechaCortaControl(ctl.fecha)}).
                {' '}Si cambiás el importe, la fecha o la cuenta, el control va a quedar para revisar.</>
            : <>⚠️ Este movimiento tiene fecha anterior a tu último control de <b>{cuenta.nombre}</b> (revisado hasta el {fechaCortaControl(ctl.fecha)}).
                {' '}Se guarda igual, con su fecha; el control va a quedar marcado para revisar.</>}
        </p>
      ))}
    </div>
  )
}
