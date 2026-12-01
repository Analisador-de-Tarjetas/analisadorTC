// src/components/UI/Dialogos.jsx
//
// v2.456.0: LOS AVISOS, LAS CONFIRMACIONES Y LOS PEDIDOS DE TEXTO, PROPIOS.
//
// La app tenía 135 `alert()` y `confirm()` del navegador. En el celular eso
// está mal por varios motivos a la vez:
//
//   · se ven como un cartel del sistema, no como parte de la app
//   · en una PWA instalada a veces salen con el dominio arriba, y a veces
//     directamente no salen
//   · `confirm()` congela TODO mientras está abierto
//   · no se puede resaltar el botón peligroso ni escribir en dos renglones
//
// Acá hay uno solo, montado al lado de la app, que se maneja con dos funciones
// que se usan casi igual que las de antes:
//
//     if (!await confirmar('¿Borrar esto?')) return
//     await avisar('No pude guardar')
//
// El bus es a propósito mínimo —un Set de oyentes, igual que el de
// `escucha.js`— porque lo único que hace falta es "mostrá esto y avisame qué
// eligió". Meter un contexto de React obligaría a que cada pantalla lo
// consuma, y estas se llaman desde funciones sueltas, no desde componentes.
import { useState, useEffect } from 'react'

let mostrar = null
const cola = []

/**
 * Pregunta y espera la respuesta.
 * @returns Promise<boolean>
 */
export function confirmar(mensaje, opciones = {}) {
  return pedir({ tipo: 'confirmar', mensaje: String(mensaje ?? ''), ...opciones })
}

/** Avisa algo y espera a que lo cierre. @returns Promise<void> */
export function avisar(mensaje, opciones = {}) {
  return pedir({ tipo: 'avisar', mensaje: String(mensaje ?? ''), ...opciones }).then(() => {})
}

/**
 * Pide que escriban algo. Reemplaza al `prompt()` del navegador, que además
 * de verse mal en el celular abre un teclado sin poder elegir el tipo.
 * @returns Promise<string|null> — null si cancelaron
 */
export function pedirTexto(mensaje, opciones = {}) {
  return pedir({ tipo: 'texto', mensaje: String(mensaje ?? ''), inicial: '', ...opciones })
}

function pedir(pedido) {
  return new Promise((resolver) => {
    const item = { ...pedido, resolver }
    // Si el diálogo todavía no se montó (o se llamó fuera de la app), no se
    // pierde: queda en cola y se muestra apenas aparece.
    if (mostrar) mostrar(item)
    else cola.push(item)
  })
}

export default function Dialogos() {
  const [actual, setActual] = useState(null)
  const [pendientes, setPendientes] = useState([])
  const [texto, setTexto] = useState('')

  useEffect(() => {
    mostrar = (item) => setPendientes(p => [...p, item])
    if (cola.length) { setPendientes(p => [...p, ...cola.splice(0)]) }
    return () => { mostrar = null }
  }, [])

  useEffect(() => {
    if (!actual && pendientes.length) {
      setActual(pendientes[0])
      setPendientes(p => p.slice(1))
    }
  }, [actual, pendientes])

  useEffect(() => {
    if (!actual) return
    const tecla = (e) => {
      if (e.key === 'Escape') responder(false)
      if (e.key === 'Enter')  responder(true)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  const responder = (valor) => {
    if (!actual) return
    if (actual.tipo === 'texto')      actual.resolver(valor ? (texto.trim() || null) : null)
    else if (actual.tipo === 'confirmar') actual.resolver(valor)
    else                              actual.resolver(undefined)
    setActual(null); setTexto('')
  }

  if (!actual) return null

  const esConfirmar = actual.tipo === 'confirmar'
  const esTexto     = actual.tipo === 'texto'
  const peligroso = actual.peligroso ?? /borrar|eliminar|perder|deshacer/i.test(actual.mensaje)
  // El mensaje viene con saltos de línea de la época de `confirm()`: el primer
  // renglón es el título y el resto la explicación.
  const [titulo, ...resto] = actual.mensaje.split('\n')
  const detalle = resto.join('\n').trim()

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && responder(false)}>
      <div className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up p-5">
        <p className="text-titulo font-semibold text-gray-900 leading-snug">{titulo}</p>
        {detalle && (
          <p className="text-cuerpo text-gray-600 mt-2 leading-relaxed whitespace-pre-line">{detalle}</p>
        )}

        {esTexto && (
          <input className="input mt-3" autoFocus value={texto}
                 placeholder={actual.placeholder || ''}
                 onChange={(e) => setTexto(e.target.value)} />
        )}

        <div className="flex gap-2 mt-4">
          {(esConfirmar || esTexto) && (
            <button onClick={() => responder(false)}
                    className="btn-secondary flex-1 justify-center">
              {actual.cancelar || 'Cancelar'}
            </button>
          )}
          <button onClick={() => responder(true)} autoFocus={!esTexto}
                  disabled={esTexto && !texto.trim()}
                  className={`flex-1 justify-center py-2 rounded-lg text-cuerpo font-semibold transition-colors disabled:opacity-50 ${
                    esConfirmar && peligroso
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'btn-primary'
                  }`}>
            {actual.aceptar || (esTexto ? 'Guardar'
                                        : esConfirmar ? (peligroso ? 'Sí, borrar' : 'Confirmar')
                                        : 'Entendido')}
          </button>
        </div>
      </div>
    </div>
  )
}
