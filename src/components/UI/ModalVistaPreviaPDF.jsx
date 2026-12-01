// src/components/UI/ModalVistaPreviaPDF.jsx
//
// v2.498.0: MIRAR LA HOJA ANTES DE MANDARLA.
//
// El PDF ya está armado cuando este modal se abre —es el mismo archivo que se
// va a descargar, no una maqueta parecida—, así que lo que se ve acá es
// exactamente lo que va a llegar. Descargar desde adentro no vuelve a
// generarlo: entrega el blob que ya está.
//
// En el teléfono el visor de PDF adentro de un iframe anda mal (Android lo
// ignora o lo baja igual), así que ahí no se promete una vista embebida: se
// ofrece abrirlo en una pestaña, que es lo que el sistema sabe hacer bien.
import { useState } from 'react'
import { entregarArchivo, esTactil } from '../../utils/entregarArchivo'
import AvisoError from './AvisoError'

export default function ModalVistaPreviaPDF({ previa, onClose }) {
  const [error, setError] = useState(null)
  const enTelefono = esTactil()

  const bajar = async () => {
    setError(null)
    try { await entregarArchivo(previa.blob, previa.nombre, { titulo: previa.nombre }) }
    catch (e) { setError(e) }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.6)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-3xl bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col"
           style={{ maxHeight: '92dvh' }}>

        <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-titulo font-semibold text-gray-900">👁️ Vista previa</p>
            <p className="text-aux text-gray-500 truncate">
              {previa.nombre} · {previa.paginas} {previa.paginas === 1 ? 'página' : 'páginas'}
            </p>
          </div>
          <button onClick={onClose} className="toque text-gray-500 hover:text-gray-700 text-titulo">✕</button>
        </div>

        <div className="flex-1 min-h-0 bg-gray-100">
          {enTelefono ? (
            <div className="p-5 space-y-3 text-center">
              <p className="text-cuerpo text-gray-700 leading-relaxed">
                El informe ya está armado: {previa.paginas} {previa.paginas === 1 ? 'página' : 'páginas'}.
              </p>
              <p className="text-aux text-gray-500 leading-relaxed">
                En el teléfono conviene abrirlo con el visor de PDF del sistema, que se ve mucho
                mejor que acá adentro.
              </p>
              <a href={previa.url} target="_blank" rel="noreferrer"
                 className="btn-secondary w-full justify-center inline-flex">
                📑 Abrir el PDF
              </a>
            </div>
          ) : (
            <div className="w-full h-full flex flex-col">
              <iframe src={previa.url} title="Vista previa del informe"
                      className="w-full flex-1" style={{ minHeight: '60vh', border: 0 }} />
              {/* v2.499.0: la salida de escape. El marco depende de que la CSP
                  de producción permita `blob:` (ya la permite, y hay un control
                  que lo verifica en el build) y de que el navegador sepa
                  mostrar un PDF adentro de un iframe — Firefox y algunos
                  navegadores de escritorio no. Si arriba se ve el cuadradito de
                  "no se pudo cargar", este renglón siempre funciona. */}
              <a href={previa.url} target="_blank" rel="noreferrer"
                 className="block text-center py-2 text-aux text-gray-500 hover:text-brand-700 hover:bg-white transition-colors">
                ¿No se ve acá? Abrilo en una pestaña
              </a>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gray-100 space-y-2">
          <AvisoError error={error} />
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-secondary flex-1 justify-center">Cerrar</button>
            <button onClick={bajar} className="btn-primary flex-1 justify-center">📄 Descargar</button>
          </div>
        </div>
      </div>
    </div>
  )
}
