// src/components/UI/SelectorFinalidad.jsx
//
// v2.471.0: el selector de "¿para qué fue este gasto?".
//
// Requisito de diseño, y es el que manda sobre todos los demás: cargar un
// gasto NO se puede volver más lento. Por eso son chips de un toque, cinco en
// pantalla —las que resuelven casi todo— y las dos raras detrás de "⚙️ Más".
//
// Y por eso también se puede DESELECCIONAR tocando la misma: si te
// equivocaste, no hay que buscar una opción "ninguna".
import { useState } from 'react'
import { FINALIDADES, FINALIDADES_RAPIDAS, finalidadInfo, labelFinalidad } from '../../data/finalidades'

// Un color por finalidad. Es una escala categórica —como los planes de cuotas
// de tarjetas— así que los colores tienen que distinguirse entre sí; igual el
// orden acompaña el sentido (verde lo que no se toca, rojo lo evitable).
const ESTILO = {
  emerald: 'bg-emerald-600 border-emerald-600',
  amber:   'bg-amber-600 border-amber-600',
  rose:    'bg-rose-600 border-rose-600',
  blue:    'bg-blue-600 border-blue-600',
  purple:  'bg-purple-600 border-purple-600',
  slate:   'bg-slate-600 border-slate-600',
  gray:    'bg-gray-600 border-gray-600',
}

export default function SelectorFinalidad({
  value, onChange, sugerida = null, compacto = false,
  // ⚠️ v2.523.0: acá NO se calcula el tope de la finalidad.
  //
  // La v2.521.0 lo dibujaba abajo de los chips, mientras la categoría dibujaba
  // los suyos más arriba: el mismo gasto contado en dos lugares de la pantalla
  // sin decir en ninguno que era el mismo. Ahora lo muestra <ImpactoDelGasto>,
  // una sola vez y con las dos dimensiones juntas.
}) {
  // `sugerida` es lo que devuelve `sugerirFinalidad`: la propuesta con su
  // motivo y su confianza. Se acepta también un id suelto por si queda alguna
  // pantalla vieja llamando con un string.
  const propuesta = typeof sugerida === 'string'
    ? { id: sugerida, confianza: 'media', motivo: '', mixto: null }
    : sugerida
  const aviso = propuesta?.mixto?.length > 1
    ? 'Este movimiento parece tener cosas de distinta finalidad. Elegí la que más pese, o cargalo separado.'
    : null
  const [verTodas, setVerTodas] = useState(false)
  const elegida = finalidadInfo(value)
  // Si lo guardado es una de las "raras", tiene que verse igual
  const visibles = FINALIDADES.filter(f =>
    verTodas || FINALIDADES_RAPIDAS.includes(f.id) || f.id === value)

  const tocar = (id) => onChange(id === value ? '' : id)

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {visibles.map(f => {
          const activo = value === f.id
          return (
            <button key={f.id} type="button" onClick={() => tocar(f.id)}
                    title={f.ayuda}
                    className={`px-2.5 py-2 rounded-full text-aux font-semibold border transition-colors ${
                      activo
                        ? `${ESTILO[f.color]} text-white`
                        : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    }`}>
              {f.emoji} {f.label}
            </button>
          )
        })}
        {!verTodas && (
          <button type="button" onClick={() => setVerTodas(true)}
                  className="px-2.5 py-2 rounded-full text-aux font-semibold border border-dashed border-gray-300 text-gray-500 hover:border-gray-400">
            ⚙️ Más
          </button>
        )}
      </div>

      {/* v2.481.0: el foquito propone y EXPLICA; nunca aplica.
          Una sugerencia sin el porqué no se puede corregir, solo obedecer. Y
          cuando no hay con qué asegurar nada, lo dice en vez de tirar una
          finalidad al voleo: el número de "se podría haber evitado" se arma
          con esto. */}
      {aviso && <p className="mt-1.5 text-aux text-amber-700">⚠️ {aviso}</p>}

      {propuesta?.id && propuesta.id !== value && (
        <div className="mt-1.5">
          <button type="button" onClick={() => onChange(propuesta.id)}
                  className="text-aux text-brand-600 hover:text-brand-700 font-semibold">
            {propuesta.fuente === 'preferencia' ? '📌' : propuesta.fuente === 'historial' ? '🧠' : '💡'} ¿Fue {labelFinalidad(propuesta.id)}? — usar
            {propuesta.confianza === 'media' && (
              <span className="font-normal text-gray-500"> (no estoy seguro)</span>
            )}
          </button>
          {propuesta.motivo && (
            <p className="text-nota text-gray-500 leading-relaxed mt-0.5">{propuesta.motivo}</p>
          )}
        </div>
      )}

      {/* v2.827.0: lo que vino de la memoria se dice SIEMPRE, también cuando ya
          quedó elegido: una preferencia tuya no puede parecer deducida, ni lo
          deducido parecer elegido. Los chips de arriba siguen para cambiarlo. */}
      {propuesta?.id && propuesta.id === value && propuesta.fuente && (
        <p data-origen-finalidad={propuesta.fuente} className="mt-1.5 text-nota text-gray-500 leading-relaxed">
          <span className="font-semibold text-gray-600">
            {propuesta.fuente === 'preferencia' ? '📌 Según tu preferencia' : '🧠 Por tu historial'}
          </span>
          {' · '}{String(propuesta.motivo || '').replace(/^(📌 Según tu preferencia|🧠 Por tu historial):\s*/u, '')}{' '}
          <span className="text-gray-500">Tocá otra para cambiarla.</span>
        </p>
      )}

      {/* Sin sugerencia: se muestra igual, porque "no sé" también es una
          respuesta útil — y a veces se arregla escribiendo mejor el concepto. */}
      {propuesta && !propuesta.id && !value && (
        <p className="mt-1.5 text-nota text-gray-500 leading-relaxed">
          💡 {propuesta.motivo}
        </p>
      )}

      {!compacto && (
        <p className="text-aux text-gray-500 mt-1 leading-relaxed">
          {elegida
            ? elegida.ayuda
            : 'Opcional. Sirve para saber después cuánta plata se fue en cosas que se podrían evitar.'}
        </p>
      )}
    </div>
  )
}
