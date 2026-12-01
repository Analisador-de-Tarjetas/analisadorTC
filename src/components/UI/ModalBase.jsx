// src/components/UI/ModalBase.jsx
//
// v2.392.0: vivía adentro de TarjetasSuite.jsx, al final de 7.500 líneas, y
// era el envoltorio de los 22 modales del archivo. Para poder sacar esos
// modales a archivos propios, lo primero que tiene que salir es esto: si cada
// modal se lleva su copia, el bottom-sheet deja de ser uno solo y a la tercera
// corrección quedan tres modales distintos.
//
// La forma es la de siempre: en el celular sube desde abajo, en pantalla
// grande queda centrado; el header pintado con el gradiente que le pase cada
// pantalla, y el cuerpo con el mismo aire para todos.
//
// ─── v2.720.0: MODO "CENTRO DE TRABAJO" (`pie`) ───
// Un modal largo —el importador de resúmenes— no puede obligar a bajar hasta
// el final para encontrar el botón. Con `pie`, el header y el pie quedan
// FIJOS y solo scrollea el medio; además la página de atrás no se mueve. Sin
// `pie` todo sigue como siempre: los otros modales no cambian en nada.
//
// v2.723.0: `grande` es el mismo layout fijo SIN pie, para los modales largos
// que no tienen acciones al final (resumen global, FLEX, deuda, histórico):
// el título no se va con el scroll y la página de atrás no se mueve.
import { useEffect } from 'react'

export default function ModalBase({ titulo, sub, color, onClose, children, ancho = 'sm:max-w-md',
                                    pie = null, alto = '92dvh', grande = false, compacto = false }) {
  const fijo = !!pie || grande
  // Con el modal grande, la página de atrás no scrollea
  useEffect(() => {
    if (!fijo || typeof document === 'undefined') return
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = antes }
  }, [fijo])

  const header = (
    // v2.861.0: `compacto` = en el teléfono, encabezado de una línea (sin el subtítulo)
    <div className={`${compacto ? 'px-4 py-3 sm:p-5' : 'p-5'} text-white bg-gradient-to-br ${color} ${fijo ? 'flex-none' : ''}`}>
      <h3 className="text-titulo font-semibold">{titulo}</h3>
      {sub && <p className={`text-aux opacity-90 mt-0.5 ${compacto ? 'hidden sm:block' : ''}`}>{sub}</p>}
    </div>
  )

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      {fijo ? (
        <div className={`w-full ${ancho} bg-white rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden`}
             style={{ maxHeight: alto }}>
          {header}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">{children}</div>
          {pie && <div className="flex-none border-t border-gray-200 bg-white px-4 sm:px-5 py-3" data-pie-modal>{pie}</div>}
        </div>
      ) : (
        <div className={`w-full ${ancho} bg-white rounded-t-2xl sm:rounded-2xl shadow-xl overflow-y-auto`}
             style={{ maxHeight: alto }}>
          {header}
          <div className="p-5 space-y-4">{children}</div>
        </div>
      )}
    </div>
  )
}
