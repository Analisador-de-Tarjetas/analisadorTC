// src/components/Categorias/ModalBloque.jsx
//
// v2.460.0: el modal de UN BLOQUE de categorías. Salió de CategoriasPage
// porque ahora lo abren dos pantallas: la lista de categorías (el ✏️ de cada
// encabezado y el botón "Bloque nuevo") y el modal de la categoría, donde el
// selector "¿En qué bloque va?" tiene un tile ➕ — que es justo donde uno se da
// cuenta de que le falta un bloque.
import { useState } from 'react'
import CamposTope from './CamposTope' // v2.520.0
import { topeEsDelMes, conTopeDelMes } from '../../utils/topes' // v2.520.0
import { mesHoy } from '../../utils/fechas' // v2.520.0
import { COLORES_BLOQUE } from '../../data/gruposCategoria'
import SelectorIcono from './SelectorIcono' // v2.461.0

// A nivel de módulo a propósito: definido adentro de CategoriasPage se
// recrearía en cada render y el <input> perdería el foco letra por letra.
//
// El mismo modal hace tres cosas, porque son la misma:
//   · un bloque DE FÁBRICA solo se renombra (nombre e ícono). El color no se
//     elige: es el de la app, y las categorías que tiene adentro las decide el
//     mapa de defaults.
//   · un bloque PROPIO se edita entero (nombre, ícono, color, ayuda) y se
//     puede borrar. Borrarlo NO borra nada: lo de adentro cae en "Sin agrupar".
//   · con `nuevo`, el mismo formulario en blanco crea uno.
//
// v2.466.0: y de acá sale también el PDF del bloque. Los dos botones vivían
// sueltos abajo del encabezado, en el medio de la lista de categorías: partían
// la pantalla en dos y no se entendía de quién eran. Este modal ya es "todo lo
// del bloque", así que es donde corresponde.
export default function ModalBloque({ bloque, nuevo = false, guardando, exportando, mes = null,
                                      onGuardar, onEliminar, onExportar, onClose,
                                      // v2.778.0: las categorías de adentro, y moverlas a otro bloque
                                      categoriasDentro = [], bloquesDestino = [], onMoverCategoria = null }) {
  const mesKey = mes || mesHoy()   // v2.520.0
  const propio = nuevo || !!bloque?.propio
  const [nombre, setNombre] = useState(bloque?.nombre || '')
  const [icono,  setIcono ] = useState(nuevo ? '🗂️' : (bloque?.icono || ''))
  const [color,  setColor ] = useState(bloque?.color || COLORES_BLOQUE[0])
  // La ayuda es el renglón que se lee abajo del selector de bloque al cargar un
  // gasto: sirve para acordarse de qué va adentro. Solo en los propios.
  const [ayuda,  setAyuda ] = useState((propio && !nuevo && bloque?.ayuda) || '')
  // v2.519.0: el tope del bloque entero. No es la suma de los de adentro: le
  // podés poner tope a "Ocio" sin ponerle a ninguna de sus categorías.
  const [tope,   setTope  ] = useState(
    () => (Number(bloque?.tope) > 0 ? String(bloque.tope) : ''))
  // v2.520.0: y el de ESTE mes, que le gana al de siempre
  const [topeMes, setTopeMes] = useState(
    () => (topeEsDelMes(bloque, mes || mesHoy()) ? String(bloque.topes[mes || mesHoy()]) : ''))

  // v2.778.0: lo que se movió en esta apertura (para sacarlo de la lista al toque)
  const [movidas, setMovidas] = useState({})
  const [moviendo, setMoviendo] = useState(null)
  const mover = async (cat, grupo) => {
    if (!grupo || !onMoverCategoria) return
    setMoviendo(cat.value)
    try { await onMoverCategoria(cat, grupo); setMovidas(m => ({ ...m, [cat.value]: grupo })) }
    finally { setMoviendo(null) }
  }
  const dentro = categoriasDentro.filter(c => !movidas[c.value])

  const limpio = nombre.trim()
  const puede  = limpio.length > 0 && !guardando
  const fondo  = propio ? color : bloque?.color
  const placeholder = bloque?.nombreOriginal || 'Mascotas'

  const guardar = () => {
    if (!puede) return
    const conTope = { tope: Number(tope) || 0,
                      topes: conTopeDelMes(bloque, mesKey, topeMes) }
    onGuardar(propio
      ? { propio: true, nombre: limpio, icono: icono.trim() || '🗂️', color, ayuda: ayuda.trim(), ...conTope }
      : { nombre: limpio, icono: icono.trim(), ...conTope })
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.5)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      {/* v2.461.0: encabezado y botones fijos, el cuerpo scrollea. Con el
          buscador de íconos adentro el formulario ya no entra de una. */}
      <div className="w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl shadow-xl
                      flex flex-col max-h-[92dvh] overflow-hidden">
        <div className="p-4 text-white flex-shrink-0" style={{ background: fondo }}>
          <p className="text-titulo font-semibold">
            {nuevo ? '➕ Bloque nuevo' : propio ? '✏️ Editar bloque' : '✏️ Renombrar bloque'}
          </p>
          <p className="text-aux opacity-90 mt-0.5">
            {nuevo
              ? 'Un bloque junta categorías para leer de un saque cuánto se va en algo. Después lo elegís al crear o editar una categoría.'
              : 'Le cambiás la etiqueta nomás: las categorías que ya están adentro se quedan adentro'}
          </p>
        </div>
        <div className="p-4 space-y-3 flex-1 overflow-y-auto">
          <div>
            <label className="label" htmlFor="bloque-nombre">Nombre</label>
            <input id="bloque-nombre" type="text" className="input font-semibold" value={nombre} autoFocus
                   onChange={(e) => setNombre(e.target.value)}
                   placeholder={placeholder}
                   onKeyDown={(e) => { if (e.key === 'Enter') guardar() }} />
          </div>

          {/* v2.461.0: el ícono se ELIGE, no se escribe. Antes había que salir
              a buscar el emoji al teclado del teléfono —y en la compu no había
              de dónde sacarlo—. Es el mismo buscador que el de las categorías. */}
          <div>
            <label className="label">Ícono</label>
            <SelectorIcono valor={icono} onElegir={setIcono} alto="max-h-44" />
          </div>

          {/* v2.460.0: el color es lo que hace que el bloque se reconozca sin
              leerlo, en la lista y en los gráficos. Se elige de la paleta y no
              a mano: un color cualquiera se pisa con los otros. */}
          {propio && (
            <div>
              <label className="label" htmlFor="bloque-color-0">Color</label>
              <div className="flex flex-wrap gap-2">
                {COLORES_BLOQUE.map((c, i) => (
                  <button key={c} id={`bloque-color-${i}`} type="button" onClick={() => setColor(c)}
                          title="Usar este color"
                          className={`w-9 h-9 rounded-full transition-transform ${
                            color === c ? 'ring-2 ring-offset-2 ring-gray-900 scale-105' : ''
                          }`}
                          style={{ background: c }} />
                ))}
              </div>
            </div>
          )}

          {propio && (
            <div>
              <label className="label" htmlFor="bloque-ayuda">Qué va adentro (opcional)</label>
              <input id="bloque-ayuda" type="text" className="input" value={ayuda} maxLength={90}
                     onChange={(e) => setAyuda(e.target.value)}
                     placeholder="Comida del perro, veterinaria, baño" />
              <p className="text-nota text-gray-500 mt-1">
                Se lee abajo del selector de bloque cuando cargás un gasto.
              </p>
            </div>
          )}

          {/* v2.519.0: el tope del bloque entero */}
          <CamposTope tope={tope} setTope={setTope} topeMes={topeMes} setTopeMes={setTopeMes}
                      mes={mesKey}
                      ayuda="Es el tope del bloque ENTERO, aparte del que tenga cada categoría adentro." />

          {/* v2.778.0: QUÉ HAY ADENTRO. Cada categoría con su lista de bloques:
              elegir otro la muda en el acto (no espera a "Guardar", que es del
              nombre, el ícono y el tope). */}
          {!nuevo && onMoverCategoria && (categoriasDentro.length > 0) && (
            <div className="space-y-1.5" data-categorias-del-bloque>
              <p className="label">Categorías de este bloque ({dentro.length})</p>
              {dentro.map(c => (
                <div key={c.value} className="flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-1.5">
                  <span className="flex-1 min-w-0 text-cuerpo truncate">{c.label || `${c.icono || ''} ${c.nombre || c.value}`}</span>
                  <select className="input !w-auto max-w-[45%] text-aux" value="" disabled={moviendo === c.value}
                          aria-label={`Mover ${c.nombre || c.value} a otro bloque`}
                          onChange={(e) => mover(c, e.target.value)}>
                    <option value="">{moviendo === c.value ? 'Moviendo…' : 'Mover a…'}</option>
                    {bloquesDestino.filter(b => b.id !== bloque?.id).map(b => (
                      <option key={b.id} value={b.id}>{b.icono} {b.nombre}</option>
                    ))}
                  </select>
                </div>
              ))}
              {Object.keys(movidas).length > 0 && (
                <p className="text-nota text-emerald-700">✓ {Object.keys(movidas).length} movida{Object.keys(movidas).length === 1 ? '' : 's'} a otro bloque.</p>
              )}
            </div>
          )}

          <div className="p-2.5 rounded-xl text-white text-center" style={{ background: fondo }}>
            <p className="text-aux font-bold">{icono.trim() || bloque?.icono || '🗂️'} {limpio || placeholder}</p>
            <p className="text-aux opacity-80">así se va a ver en toda la app</p>
          </div>

          {!propio && bloque.nombre !== bloque.nombreOriginal && (
            <button onClick={() => onGuardar({ nombre: bloque.nombreOriginal, icono: '', ayuda: '',
                                               tope: Number(tope) || 0,
                                               topes: conTopeDelMes(bloque, mesKey, topeMes) })}
                    disabled={guardando}
                    className="text-aux text-gray-500 hover:text-gray-800 underline">
              ↩️︎ Volver a llamarlo "{bloque.nombreOriginal}"
            </button>
          )}

          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={guardando}
                    className="btn-secondary flex-1 justify-center">Cancelar</button>
            <button onClick={guardar} disabled={!puede}
                    className="btn-primary flex-1 justify-center">
              {guardando ? 'Guardando...' : nuevo ? 'Crear bloque' : 'Guardar'}
            </button>
          </div>

          {/* v2.466.0: el bloque en una hoja. Solo si tiene algo adentro:
              exportar un bloque vacío da una hoja en blanco. */}
          {!nuevo && onExportar && (bloque?.categorias?.length > 0) && (
            <div className="pt-3 border-t border-gray-100">
              <p className="label">Mandar o guardar</p>
              <div className="flex gap-1.5">
                {[
                  { f: 'celular', icono: '📱', label: 'PDF celular', ancho: 'flex-[3]' },
                  { f: 'a4',      icono: '🖨️', label: 'A4',          ancho: 'flex-[2]' },
                ].map(x => (
                  <button key={x.f} type="button" onClick={() => onExportar(x.f)}
                          disabled={!!exportando || guardando}
                          className={`${x.ancho} py-2 rounded-lg text-aux font-semibold bg-white text-brand-700
                                     border border-brand-200 hover:bg-brand-50 transition-colors disabled:opacity-60`}>
                    {exportando === `${bloque.id}|${x.f}` ? '⏳ Armando…' : `${x.icono} ${x.label}`}
                  </button>
                ))}
              </div>
              <p className="text-nota text-gray-500 mt-1 leading-relaxed">
                Las categorías del bloque con su total y el detalle movimiento por movimiento.
                La hoja de celular tiene los números más grandes.
              </p>
            </div>
          )}

          {/* Eliminar solo los propios: los de fábrica los usa el mapa de
              defaults para saber dónde va cada categoría conocida. */}
          {propio && !nuevo && (
            <div className="pt-2 border-t border-gray-100">
              <button onClick={onEliminar} disabled={guardando}
                      className="w-full py-2 rounded-lg text-aux font-semibold text-rose-600 hover:bg-rose-50 transition-colors">
                🗑️ Eliminar este bloque
              </button>
              <p className="text-nota text-gray-500 mt-1 text-center leading-relaxed">
                Las categorías que tenga adentro pasan a "Sin agrupar". No se borra ninguna.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
