// src/components/Analisis/tarjetas/ModalLeerResumen.jsx
// Analisador: leer el resumen del banco SIN IA. PDF (se lee en el teléfono con pdf.js) o texto
// pegado → lectorResumen → el mismo "análisis" que armaba la IA del Gestor → ModalImportarCuotas
// (conciliación tal cual). Acá solo se muestra qué se leyó y si cierra con el total.
import { useState } from 'react'
import { leerResumen } from '../../../utils/lectorResumen'
import { formatMonto } from '../../../utils/dinero'

export default function ModalLeerResumen({ tarjeta, onClose, onContinuar }) {
  const [modo, setModo] = useState('pdf')          // 'pdf' | 'texto'
  const [texto, setTexto] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const [error, setError] = useState('')
  const [lectura, setLectura] = useState(null)
  const [verTexto, setVerTexto] = useState(false)
  const fmt = (n) => formatMonto(Number(n) || 0, tarjeta?.moneda || 'ARS')

  const leer = (t) => {
    const txt = String(t || '').trim()
    if (!txt) { setError('No hay texto para leer.'); return }
    setLectura({ ...leerResumen(txt), texto: txt })
  }
  const subir = async (archivo) => {
    if (!archivo) return
    setError(''); setLectura(null); setLeyendo(true)
    try {
      const { textoDelPdf } = await import('../../../utils/lectorResumen/pdfTexto')
      const t = await textoDelPdf(archivo)
      if (!t.trim()) setError('Este PDF no trae texto (parece una foto o un escaneo). Probá con el PDF que baja del home banking, o pegá el texto.')
      else leer(t)
    } catch (e) {
      console.error(e)
      setError('No pude abrir el PDF. Si tiene contraseña, abrilo, guardalo sin contraseña y probá de nuevo.')
    } finally { setLeyendo(false) }
  }

  const a = lectura?.analisis
  const v = lectura?.verificacion
  const n = a ? a.consumos_un_pago.length + a.cuotas_activas.length + a.cargos_financieros.length + a.creditos_devoluciones.length : 0

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto animate-slide-up"
           style={{ maxHeight: '90dvh' }} data-leer-resumen>
        <div className="sticky top-0 bg-white border-b border-gray-100 px-5 py-4 z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-titulo font-semibold text-gray-900">📥 Importar resumen</h3>
            <p className="text-aux text-gray-500">{tarjeta?.nombre} · se lee en este teléfono, no se sube a ningún lado</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg">✕</button>
        </div>

        <div className="p-5 space-y-4">
          {!lectura && (<>
            <div className="flex gap-1.5">
              {[['pdf', '📄 Subir el PDF'], ['texto', '📋 Pegar el texto']].map(([id, label]) => (
                <button key={id} onClick={() => { setModo(id); setError('') }}
                        className={`flex-1 py-2 rounded-lg text-aux font-semibold border ${modo === id
                          ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200'}`}>
                  {label}
                </button>
              ))}
            </div>
            {modo === 'pdf' ? (
              <label className={`block w-full p-5 rounded-xl border-2 border-dashed text-center cursor-pointer ${leyendo ? 'border-brand-300 bg-brand-50 animate-pulse' : 'border-gray-300 hover:border-brand-300'}`}>
                <span className="block text-2xl">📄</span>
                <span className="block text-cuerpo font-medium text-gray-800 mt-1">{leyendo ? 'Leyendo el resumen…' : 'Elegí el PDF del resumen'}</span>
                <span className="block text-aux text-gray-500 mt-0.5">El que bajás del home banking o de la app del banco</span>
                <input type="file" accept="application/pdf" className="hidden" disabled={leyendo}
                       onChange={(e) => { subir(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            ) : (<>
              <textarea className="input h-40 font-mono text-nota" value={texto} onChange={(e) => setTexto(e.target.value)}
                        placeholder="Abrí el resumen, seleccioná todo (desde la fecha de cierre hasta el último consumo), copialo y pegalo acá." />
              <button onClick={() => { setError(''); leer(texto) }} disabled={!texto.trim()}
                      className="btn-primary w-full justify-center disabled:opacity-50">Leer</button>
            </>)}
            {error && <p className="text-aux text-rose-600">{error}</p>}
          </>)}

          {lectura && (<>
            <div className="rounded-xl bg-gray-50 p-4 space-y-1">
              <p className="text-aux text-gray-500">{lectura.lector.nombre}{a.entidad ? ` · ${a.entidad}` : ''}{a.periodo ? ` · ${a.periodo}` : ''}</p>
              <p className="text-titulo font-semibold text-gray-900">{a.total_resumen != null ? fmt(a.total_resumen) : 'Sin total'}</p>
              <p className="text-aux text-gray-600">
                {a.vencimiento ? `Vence el ${a.vencimiento.split('-').reverse().join('/')}` : 'Sin fecha de vencimiento'}
                {a.pago_minimo != null ? ` · mínimo ${fmt(a.pago_minimo)}` : ''}
              </p>
            </div>

            <ul className="text-cuerpo text-gray-700 space-y-1" data-lectura-conteo>
              <li>🛒 {a.consumos_un_pago.length} compras en 1 pago</li>
              <li>📆 {a.cuotas_activas.length} cuotas</li>
              <li>🧾 {a.cargos_financieros.length} impuestos y cargos</li>
              <li>↩️ {a.creditos_devoluciones.length} créditos o devoluciones</li>
              {a.pagos_del_periodo > 0 && <li>💰 Pagos del período: {fmt(a.pagos_del_periodo)}</li>}
            </ul>

            {v.esperado != null && (
              <div className={`rounded-xl p-3 text-aux ${v.cierra ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`} data-cierra={v.cierra ? 'si' : 'no'}>
                {v.cierra
                  ? <>✅ Los renglones cierran con el total del resumen.</>
                  : <>⚠️ Los renglones suman {fmt(v.consumos)} y el resumen dice {fmt(v.esperado)} (diferencia {fmt(v.diferencia)}). En el paso que sigue revisá cuál falta o sobra.</>}
              </div>
            )}
            {lectura.avisos.filter(x => !/no dan el total/.test(x)).map(x => (
              <p key={x} className="text-aux text-amber-700">⚠️ {x}</p>
            ))}

            <button onClick={() => setVerTexto(x => !x)} className="text-aux text-brand-600 underline">
              {verTexto ? 'Ocultar el texto leído' : 'Ver el texto leído del PDF'}
            </button>
            {verTexto && <pre className="max-h-60 overflow-auto rounded-lg bg-gray-900 p-3 text-nota text-gray-100 whitespace-pre-wrap">{lectura.texto}</pre>}

            <div className="flex gap-2">
              <button onClick={() => { setLectura(null); setError('') }} className="btn-secondary flex-1 justify-center">Otro archivo</button>
              <button onClick={() => onContinuar(a)} disabled={n === 0}
                      className="btn-primary flex-1 justify-center disabled:opacity-50" data-continuar>
                Revisar e importar →
              </button>
            </div>
            {n === 0 && <p className="text-aux text-rose-600">No encontré ningún renglón para importar. Si es de un banco que todavía no reconoce, mandá el texto leído para sumar su lector.</p>}
          </>)}
        </div>
      </div>
    </div>
  )
}
