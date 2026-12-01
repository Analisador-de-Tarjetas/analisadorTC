// src/components/UI/ComparacionAlCargar.jsx
//
// v2.885.0: "AL CARGAR UN GASTO, QUE DIGA: ESTE MES GASTASTE TANTO Y EL MES
// PASADO TANTO OTRO", en chiquito, abajo de la barra del tope (o solo, si esa
// categoría no tiene tope).
//
// Muestra, NO calcula: la fila sale de `serieDeTopes` (utils/comparacionTopes.js),
// la MISMA cuenta de la barra del tope. El mes en curso se compara al mismo
// día, y se escribe ("sep 1–17"); el mes anterior entero va al lado.
import { Chip, Serie, MesEnteroAnterior } from '../History/ComparacionCategorias'
import { lineaAlCargar } from '../../utils/comparacionTopes'
import { mesCortoKey } from '../../utils/fechasMes'
import { formatMonto } from '../../utils/dinero'

export default function ComparacionAlCargar({ fila, anterior, mes, etiqueta = '', importe = 0,
                                             moneda = 'ARS', conEtiqueta = false }) {
  const l = lineaAlCargar(fila, { importe })
  if (!l || !anterior) return null
  const money = (v) => formatMonto(v, moneda)
  const alDia = fila.alDia
  const rotuloAnt = `${mesCortoKey(anterior)}${alDia ? ` 1–${alDia}` : ''}`
  return (
    <div className="flex items-center justify-between gap-2" data-comparacion-al-cargar={fila.id}>
      <div className="min-w-0 text-nota text-gray-600 leading-snug">
        {conEtiqueta && <p className="font-semibold text-gray-800">{etiqueta}</p>}
        <p>
          <span className="text-gray-800">{mesCortoKey(mes)}: <strong className="tabular-nums">{money(l.actual)}</strong></span>
          {importe > 0 && <span> · con este <strong className="tabular-nums">{money(l.conEste)}</strong></span>}
        </p>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span>{rotuloAnt}: <span className="tabular-nums">{money(l.anterior || 0)}</span></span>
          <Chip v={l.variacion} contra={`vs ${rotuloAnt}`} compacto />
          {alDia ? <MesEnteroAnterior anterior={anterior} entero={l.anteriorEntero} /> : null}
        </p>
      </div>
      <Serie porMes={fila.porMes} maximo={fila.maximo} alDia={alDia || null} titulo={etiqueta || 'Mes a mes'} />
    </div>
  )
}
