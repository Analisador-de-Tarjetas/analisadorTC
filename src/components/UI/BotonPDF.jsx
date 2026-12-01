// src/components/UI/BotonPDF.jsx
//
// v2.498.0: EL MISMO BOTÓN DE EXPORTAR, EN TODAS PARTES.
// v2.499.0: y DOS FORMAS de exportar, porque son dos necesidades distintas.
//
// Hasta acá cada pantalla que exportaba tenía su botón propio, en un lugar
// propio y con su propio manejo del error: había que aprender de nuevo dónde
// estaba en cada sección. Este componente es el único lugar donde se exporta.
//
// Las dos formas:
//
//   📄 Informe   El documento estructurado. Texto de verdad: se puede buscar,
//                copiar, imprimir sin que se pixele, y lleva el detalle
//                completo aunque en pantalla esté plegado. Es para archivar y
//                para auditar los números.
//   🖼️ Pantalla  La pantalla tal cual se ve, con sus colores y sus barras. Es
//                para mandarla y que del otro lado vean LO MISMO que estás
//                viendo vos. Es una imagen: no se busca texto y en papel pierde
//                nitidez, pero se reconoce al toque.
//
// Ninguna reemplaza a la otra y por eso están las dos. La captura igual sale
// con el encabezado y el pie del informe —módulo, período, filtros, "Página X
// de Y"—: un print de pantalla suelto es una imagen que en seis meses nadie
// sabe de cuándo es ni con qué filtros se sacó.
//
// `armar` es una FUNCIÓN, no un objeto: la definición se construye en el
// momento del click, con los filtros que la pantalla tiene puestos EN ESE
// INSTANTE. Si se pasara ya construida, exportaría el estado de cuando se
// dibujó el botón — que es el error que el pedido quería evitar.
import { useState } from 'react'
import AvisoError from './AvisoError'
import ModalVistaPreviaPDF from './ModalVistaPreviaPDF'

export default function BotonPDF({ armar, refPantalla = null, formato = 'a4', className = '' }) {
  const [modo, setModo] = useState('informe')      // 'informe' | 'pantalla'
  const [trabajando, setTrabajando] = useState('')
  const [error, setError] = useState(null)
  const [previa, setPrevia] = useState(null)

  // Sin `refPantalla` la pantalla no ofreció qué capturar: queda solo el informe
  // en vez de un botón que promete algo y después falla.
  const puedeCapturar = !!refPantalla

  const correr = async (accion, fn) => {
    setError(null); setTrabajando(accion)
    try {
      // jsPDF entra recién acá: son ~100 KB que en 4G se notan, y no tiene
      // sentido bajarlos en el arranque para una pantalla que quizás no se
      // exporta nunca.
      const motor = await import('../../utils/pdf/motor')
      const opciones = { formato }
      if (modo === 'pantalla' && puedeCapturar) opciones.nodo = refPantalla.current
      await fn(motor, armar(), opciones)
    } catch (e) {
      setError(e)
    } finally {
      setTrabajando('')
    }
  }

  const verPrevia = () => correr('previa', async (motor, def, o) =>
    setPrevia(await motor.vistaPreviaPDF(def, o)))
  const exportar = () => correr('pdf', (motor, def, o) => motor.exportarPDF(def, o))

  const btn = 'py-2 px-3 rounded-xl text-aux font-semibold transition-colors disabled:opacity-50'
  const opcion = (id, label, ayuda) => (
    <button type="button" onClick={() => setModo(id)} title={ayuda}
            className={`flex-1 py-2 rounded-lg text-nota font-semibold transition-all ${
              modo === id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
      {label}
    </button>
  )

  return (
    <div className={className} data-sin-captura>
      {puedeCapturar && (
        <div className="flex gap-1 p-1 bg-gray-100 rounded-xl mb-2">
          {opcion('informe', '📄 Informe', 'Un documento ordenado, con el detalle completo')}
          {opcion('pantalla', '🖼️ Pantalla', 'La pantalla tal cual se ve, con sus colores')}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={verPrevia} disabled={!!trabajando}
                className={`${btn} flex-1 justify-center bg-white text-gray-700 border border-gray-200 hover:bg-gray-50`}>
          {trabajando === 'previa' ? '⏳ Armando…' : '👁️ Vista previa'}
        </button>
        <button type="button" onClick={exportar} disabled={!!trabajando}
                className={`${btn} flex-1 justify-center bg-brand-600 text-white hover:bg-brand-700`}>
          {trabajando === 'pdf' ? '⏳ Armando…' : '📄 Exportar PDF'}
        </button>
      </div>
      <AvisoError error={error} className="mt-2" />
      {previa && (
        <ModalVistaPreviaPDF previa={previa}
                             onClose={() => { previa.revocar(); setPrevia(null) }} />
      )}
    </div>
  )
}
