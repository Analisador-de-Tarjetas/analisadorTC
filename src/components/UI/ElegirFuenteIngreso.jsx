// src/components/UI/ElegirFuenteIngreso.jsx
//
// v3.35.0: 💼 "elijo el tipo de ingreso y me sale una lista desplegable con
// los de ese tipo". Un desplegable con quienes ya te mandaron plata: con un
// tipo elegido, solo los de ese tipo; sin tipo, todos, agrupados por tipo.
// v3.36.0: `children` es el campo para escribir el nombre. Con alguien elegido
// de la lista NO se muestra (era el mismo nombre dos veces); aparece con
// "➕ Otro", si no hay lista, o si el nombre escrito no está en ella.
// Muestra, NO calcula: `fuentesPorClase` (utils/comparacionIngreso.js).
import { useMemo, useState } from 'react'
import { useDirectorio } from '../../context/DirectorioContext'
import { aprenderClases, claseDeIngreso } from '../../utils/claseIngreso'
import { fuentesPorClase } from '../../utils/comparacionIngreso'
import { useClaseIngreso } from './ElegirClaseIngreso'
import { plano } from '../../utils/textoPlano'

const OTRO = '__otro'

export default function ElegirFuenteIngreso({ mov, valor, onElegir, children = null }) {
  const dir = useDirectorio()
  const comprobantes = dir?.comprobantes
  const { clases, elegida } = useClaseIngreso(mov)
  const [aMano, setAMano] = useState(false)
  const porClase = useMemo(() => {
    const dicc = aprenderClases(comprobantes || [])
    return fuentesPorClase({ comprobantes: comprobantes || [], claseDe: (c) => claseDeIngreso(c, dicc) })
  }, [comprobantes])
  const grupos = (elegida ? [elegida] : Object.keys(porClase))
    .filter(k => porClase[k]?.length)
    .map(k => ({ key: k, label: clases.find(c => c.key === k)?.label || k, lista: porClase[k] }))
  const label = elegida ? clases.find(c => c.key === elegida)?.label || elegida : null
  if (!grupos.length) {
    return (
      <>
        {elegida && <p className="text-aux text-gray-500" data-sin-fuentes>Todavía no cargaste ingresos de tipo {label}: escribí quién.</p>}
        {children}
      </>
    )
  }
  const actual = grupos.flatMap(g => g.lista).find(x => plano(x.nombre) === plano(valor))?.nombre || ''
  // sin `children` (otra pantalla con su propio campo) el campo no es de acá
  const verCampo = children && (aMano || (!actual && String(valor || '').trim()))
  const opcion = (x) => <option key={x.nombre} value={x.nombre}>{x.nombre} · {x.veces} {x.veces === 1 ? 'vez' : 'veces'}</option>
  const elegir = (v) => {
    if (v === OTRO) { setAMano(true); onElegir(''); return }
    setAMano(false)
    if (v) onElegir(v)
  }
  return (
    <>
      <select className="input" value={verCampo ? OTRO : actual} onChange={(e) => elegir(e.target.value)}
              data-elegir-fuente-ingreso={elegida || 'todas'} aria-label="Elegí quién te mandó la plata">
        <option value="">{elegida ? `— Elegí entre tus ingresos ${label} —` : '— Elegí de los que ya te mandaron —'}</option>
        {grupos.length === 1 ? grupos[0].lista.map(opcion)
          : grupos.map(g => <optgroup key={g.key} label={g.label}>{g.lista.map(opcion)}</optgroup>)}
        {children && <option value={OTRO}>➕ Otro (escribirlo)</option>}
      </select>
      {verCampo && <div data-campo-quien>{children}</div>}
    </>
  )
}
