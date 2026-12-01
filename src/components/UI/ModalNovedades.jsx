// src/components/UI/ModalNovedades.jsx
// Copiado del Gestor. Modal que muestra novedades de versión. Tiene 2 modos:
//   - 'nueva': muestra solo la última versión (cuando hay actualización)
//   - 'historial': muestra todas las versiones (tocando el número de versión)
// Analisador: sin la solapa de bitácora del hogar ni el panel de actualización.

import { useEffect } from 'react'
import { CHANGELOG } from '../../data/changelog'

const TIPO_BADGE = {
  feat:    { label: 'Nuevo',    color: 'bg-emerald-50 text-emerald-700' },
  mejora:  { label: 'Mejora',   color: 'bg-blue-50 text-blue-700'   },
  fix:     { label: 'Arreglo',  color: 'bg-amber-50 text-amber-700' },
  perf:    { label: 'Mejora',   color: 'bg-blue-50 text-blue-700'   },
  refactor:{ label: 'Cambio',   color: 'bg-gray-100 text-gray-600'  },
  docs:    { label: 'Info',     color: 'bg-gray-100 text-gray-600'  },
}

export default function ModalNovedades({ modo = 'nueva', onClose }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  // ─── v2.640.0: EL HISTORIAL VIEJO SE BAJA SOLO SI LO PEDÍS ───
  //
  // `data/changelog.js` había llegado a 792 KB con 696 versiones, y este modal
  // era el segundo chunk más pesado de la app (732 KB), atrás de ExcelJS. Se
  // abre SOLO en cada actualización, en modo 'nueva', para mostrar UNA versión
  // — y para eso se bajaba dos años de notas.
  //
  // Ahora `changelog.js` trae las últimas 40 y el resto vive en
  // `changelogHistorico.js`, que entra con `import()` dinámico —como jsPDF y
  // ExcelJS— recién cuando abrís el historial completo. Quien solo lee las
  // novedades no lo baja nunca.


  const versiones = modo === 'nueva' ? CHANGELOG.slice(0, 1) : CHANGELOG

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto animate-slide-up"
        style={{ maxHeight: '90dvh' }}
      >
        {/* Header */}
        <div className="sticky top-0 bg-gradient-to-br from-brand-50 to-white border-b border-gray-100 px-5 py-4 z-10">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-2xl">
                  {modo === 'nueva' ? '🎉' : '📋'}
                </span>
                <p className="text-aux text-brand-600 font-medium uppercase tracking-wide">
                  {modo === 'nueva' ? '¡Hay novedades!' : 'Notas de versión'}
                </p>
              </div>
              <h3 className="text-titulo font-semibold text-gray-900">
                {modo === 'nueva'
                  ? `Bienvenido a la versión ${versiones[0]?.version}`
                  : 'Historial completo de cambios'}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-gray-500 hover:text-gray-600 hover:bg-white rounded-lg transition-colors flex-shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-6">
          {versiones.map((v, idx) => (
            <div key={v.version}>
              {modo === 'historial' && (
                <div className="flex items-baseline gap-2 mb-1">
                  <h4 className="text-cuerpo font-bold text-gray-900">v{v.version}</h4>
                  <span className="text-aux text-gray-500">{v.fecha}</span>
                </div>
              )}
              {v.titulo && (
                <p className={`${modo === 'nueva' ? 'text-cuerpo font-semibold text-gray-800 mb-3' : 'text-aux text-gray-600 mb-2'}`}>
                  {v.titulo}
                </p>
              )}
              <ul className="space-y-2">
                {v.cambios.map((c, i) => {
                  const badge = TIPO_BADGE[c.tipo] || TIPO_BADGE.feat
                  return (
                    <li key={i} className="flex items-start gap-2 text-cuerpo">
                      <span className={`badge text-aux flex-shrink-0 mt-0.5 ${badge.color}`}>
                        {badge.label}
                      </span>
                      <span className="text-gray-700 leading-snug">{c.texto}</span>
                    </li>
                  )
                })}
              </ul>
              {idx < versiones.length - 1 && (
                <hr className="mt-5 border-gray-100" />
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-white border-t border-gray-100 p-4">
          <button onClick={onClose} className="btn-primary w-full justify-center">
            {modo === 'nueva' ? '¡Entendido!' : 'Cerrar'}
          </button>
        </div>
      </div>
    </div>
  )
}
