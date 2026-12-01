// src/components/Categorias/SelectorIcono.jsx
//
// v2.461.0: EL BUSCADOR DE ÍCONOS, COMPARTIDO.
//
// Vivía adentro de ModalCategoria y era lo único que ahí se podía elegir
// mirando. El bloque, en cambio, pedía el emoji en un campo de texto: en el
// teléfono eso es abrir el teclado de emojis y buscarlo a mano, y en la compu
// directamente no hay de dónde sacarlo. Son la misma pregunta —"¿qué dibujito
// le pongo?"— así que ahora es el mismo componente.
import { useMemo, useState } from 'react'
import { buscarIconos } from '../../data/iconos' // v2.257.0

export default function SelectorIcono({ valor, onElegir, alto = 'max-h-52' }) {
  const [busca, setBusca] = useState('')
  // Son ~200 íconos agrupados. Con esa cantidad ya no se encuentra nada
  // mirando, así que se buscan escribiendo.
  const grupos = useMemo(() => buscarIconos(busca), [busca])

  return (
    <>
      <input type="text" className="input text-cuerpo mb-2"
             value={busca} onChange={(e) => setBusca(e.target.value)}
             placeholder="Buscá: peluquería, nafta, mascota..." />
      <div className={`${alto} overflow-y-auto p-2 bg-gray-50 rounded-lg space-y-2`}>
        {grupos.length === 0 ? (
          <p className="text-aux text-gray-500 text-center py-4">
            No encontré ninguno con "{busca}". Probá con otra palabra.
          </p>
        ) : grupos.map(g => (
          <div key={g.grupo}>
            <p className="text-aux uppercase tracking-wide text-gray-500 mb-1">{g.grupo}</p>
            <div className="grid grid-cols-8 gap-1">
              {g.iconos.map(i => (
                <button key={i} type="button" data-icono={i} onClick={() => onElegir(i)}
                        className={`text-xl p-1.5 rounded transition-colors ${
                          valor === i ? 'bg-brand-100 ring-2 ring-brand-500' : 'hover:bg-white'
                        }`}>
                  {i}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
