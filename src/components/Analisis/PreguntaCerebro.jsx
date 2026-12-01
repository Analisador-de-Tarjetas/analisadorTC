// src/components/Analisis/PreguntaCerebro.jsx
//
// v2.690.0: 💬 PREGUNTALE A TU CEREBRO.
//
// Una caja de texto y las respuestas abajo. Entiende la pregunta con
// `interpretarPregunta` y la contesta con `responderPregunta`, que corre el
// mismo motor que el formulario: ningún número de acá lo inventa un chat.
import { useState } from 'react'
import { interpretarPregunta, EJEMPLOS_PREGUNTA } from '../../utils/preguntaDecidir'
import { responderPregunta } from '../../utils/respuestaDecidir'
import { Fuente, NIVELES } from './ResultadoDecision'

export default function PreguntaCerebro({ contexto, onCargarCompra }) {
  const [texto, setTexto] = useState('')
  const [charla, setCharla] = useState([])   // [{ pregunta, respuesta }], la más nueva arriba

  const preguntar = (frase) => {
    const q = String(frase ?? texto).trim()
    if (!q) return
    const p = interpretarPregunta(q, { tarjetas: contexto.tarjetas })
    const respuesta = responderPregunta(p, contexto)
    setCharla(c => [{ pregunta: q, respuesta }, ...c].slice(0, 5))
    setTexto('')
  }

  return (
    <section className="card p-3.5 space-y-2.5">
      <h3 className="text-titulo font-semibold text-gray-900">💬 Preguntale a tu cerebro</h3>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); preguntar() }}>
        <input type="text" value={texto} onChange={(e) => setTexto(e.target.value)}
               placeholder="Ej: ¿Puedo gastar $300.000 este mes?"
               aria-label="Tu pregunta"
               className="input text-cuerpo flex-1 min-w-0" />
        <button type="submit" disabled={!texto.trim()}
                className="flex-shrink-0 px-3 py-2 rounded-lg text-aux font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40">
          Preguntar
        </button>
      </form>
      {charla.length === 0 && (
        <div className="flex flex-wrap gap-1.5">
          {EJEMPLOS_PREGUNTA.map(e => (
            <button key={e} type="button" onClick={() => preguntar(e)}
                    className="text-aux text-brand-700 bg-brand-50 hover:bg-brand-100 rounded-full px-2.5 py-2 text-left">
              {e}
            </button>
          ))}
        </div>
      )}
      {charla.map(({ pregunta, respuesta }, i) => (
        <div key={`${i}-${pregunta}`} className="rounded-xl border border-gray-200 overflow-hidden animate-slide-up">
          <p className="text-aux text-gray-500 bg-gray-50 px-3 py-1.5">🙋 {pregunta}</p>
          <div className="px-3 py-2 space-y-1">
            <p className="text-cuerpo font-semibold text-gray-900">
              {respuesta.nivel && `${NIVELES[respuesta.nivel]?.icono} `}{respuesta.titulo}
            </p>
            {respuesta.renglones.map((r, j) => (
              <p key={j} className="text-aux text-gray-700 leading-relaxed">
                {r.texto} {r.fuente && <Fuente tipo={r.fuente} />}
              </p>
            ))}
            {respuesta.compra && onCargarCompra && (
              <button type="button" onClick={() => onCargarCompra(respuesta.compra)}
                      className="mt-1 px-3 py-2 rounded-lg text-aux font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100">
                🧠 Ver el análisis completo
              </button>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
