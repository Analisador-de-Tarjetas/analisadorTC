// src/components/History/ficha/SeccionClaseRendimiento.jsx
//
// v2.964.0: 📈 / 🎁 un rendimiento se pasa a cashback (o al revés) desde su
// ficha. Escribe SOLO los nombres (`cambiosDeClaseRendimiento`), al tocar.
import { useState } from 'react'
import { CLASES_RENDIMIENTO, claseDeRendimiento, cambiosDeClaseRendimiento } from '../../../utils/claseRendimiento'
import { actualizarComprobante } from '../../../services/comprobantesService'
import AvisoError from '../../UI/AvisoError'

export default function SeccionClaseRendimiento({ c }) {
  const [elegida, setElegida] = useState(null)
  const [estado, setEstado] = useState(null) // null | 'guardando' | 'ok' | error
  const actual = elegida || claseDeRendimiento(c)

  const elegir = async (clase) => {
    const cambios = cambiosDeClaseRendimiento({ ...c, rendimiento_clase: actual }, clase)
    if (!cambios) return
    const antes = elegida
    setElegida(clase)
    setEstado('guardando')
    try { await actualizarComprobante(c.id, cambios); setEstado('ok') }
    catch (e) { setElegida(antes); setEstado(e) }
  }

  return (
    <div className="space-y-2" data-clase-rendimiento={actual}>
      <p className="text-aux text-gray-600">¿Qué es? Cambia solo cómo se llama: el importe y el saldo quedan igual.</p>
      <div className="flex gap-2">
        {CLASES_RENDIMIENTO.map(k => (
          <button key={k.id} type="button" onClick={() => elegir(k.id)} aria-pressed={k.id === actual}
                  disabled={estado === 'guardando'} data-cambiar-clase-rendimiento={k.id}
                  className={`flex-1 px-3 py-2 rounded-lg text-aux font-semibold ${k.id === actual
                    ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            {k.icono} {k.label}
          </button>
        ))}
      </div>
      {estado === 'ok' && <p className="text-nota text-emerald-700" data-clase-guardada>✓ Guardado</p>}
      {estado && typeof estado === 'object' && <AvisoError error={estado} />}
    </div>
  )
}
