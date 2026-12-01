// src/components/History/ficha/CopiarDesdeLaFicha.jsx
//
// v2.889.0: 📋 COPIAR VIVE EN LA FICHA, no en cada pantalla.
//
// La ficha del movimiento la abren quince pantallas y cada una armaba su
// propio "copiar" (o no lo armaba): estaba en cuatro, y cuando la v2.888.0
// cambió cómo se copia hubo que tocar las cuatro. Acá está una sola vez:
// elegir el día → `duplicarComprobante` → abrir la copia para ajustarla.
// Cualquier pantalla que abra la ficha con `onEditar` tiene copiar igual.
import { Suspense, useState } from 'react'
import ModalCopiarMovimiento from '../ModalCopiarMovimiento'
import { duplicarComprobante } from '../../../services/comprobantesService'
import { useHogar } from '../../../context/HogarContext'
import { useAuth } from '../../../context/AuthContext'
import { mensajeDeError } from '../../../utils/erroresFirebase'
import { avisar } from '../../UI/Dialogos'
import { pantalla } from '../../../utils/pantallaLazy'

// Lazy: el editor es la pantalla más pesada y la ficha se abre mucho más de lo que se copia
const ModalEditarComprobante = pantalla(() => import('../ModalEditarComprobante'))

export default function CopiarDesdeLaFicha({ comp, onCancelar, onListo }) {
  const { hogar } = useHogar() || {}
  const { user } = useAuth() || {}
  const [copia, setCopia] = useState(null)

  const copiar = async (opciones) => {
    try {
      const { id, datos } = await duplicarComprobante(comp, hogar.id, user, opciones)
      setCopia({ ...datos, id })
    } catch (e) {
      console.error(e)
      const m = mensajeDeError(e)
      avisar(['No pude copiar el movimiento', m.titulo, m.detalle].filter(Boolean).join('. '))
    }
  }

  if (copia) {
    return (
      <Suspense fallback={null}>
        <ModalEditarComprobante comprobante={copia} onClose={onListo} onSaved={onListo} />
      </Suspense>
    )
  }
  return <ModalCopiarMovimiento comp={comp} onClose={onCancelar} onCopiar={copiar} />
}
