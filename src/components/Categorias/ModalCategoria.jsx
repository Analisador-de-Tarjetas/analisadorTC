// src/components/Categorias/ModalCategoria.jsx
import { useEffect, useState } from 'react'
import { useCategorias } from '../../context/CategoriasContext'
import { grupoDeCategoria, bloquesDelHogar, conBloqueNuevo } from '../../data/gruposCategoria' // v2.263.0
import { useHogar } from '../../context/HogarContext' // v2.294.0: los bloques renombrados
import { guardarBloquesCategoria } from '../../services/hogarService' // v2.460.0
import ModalBloque from './ModalBloque' // v2.460.0
import SelectorIcono from './SelectorIcono' // v2.461.0
import CamposTope from './CamposTope' // v2.520.0
import { topeEsDelMes, conTopeDelMes } from '../../utils/topes' // v2.520.0
import { mesHoy } from '../../utils/fechas' // v2.520.0


// v2.266.0: `grupoInicial` lo manda SelectCategoria cuando creás la categoría
// desde adentro de un bloque ya elegido — llega con ese bloque puesto.
export default function ModalCategoria({ categoria, grupoInicial = null, mes = null, onClose }) {
  const { crear, editar } = useCategorias()
  const mesKey = mes || mesHoy()   // v2.520.0: contra qué mes se edita el tope
  const { hogar, setHogar } = useHogar()
  // v2.294.0: los bloques con los nombres que le puso la casa
  const bloques = bloquesDelHogar(hogar?.bloquesCategoria)
  const isEdit = !!categoria

  const [nombre, setNombre] = useState(categoria?.nombre || '')
  const [icono,  setIcono ] = useState(categoria?.icono  || '📌')
  const [direccion, setDireccion] = useState(categoria?.direccion || 'egreso') // v2.99.0
  const [grupo, setGrupo] = useState(
    () => (!categoria && grupoInicial) || grupoDeCategoria(categoria)) // v2.263.0
  // v2.519.0: el tope mensual. Vacío = sin tope, que es distinto de cero.
  // v2.520.0: son DOS — el de ESTE mes y el de todos los demás. Sin el segundo
  // habría que cargar el número mes a mes, que es lo que hizo fracasar el
  // primer intento de topes (v2.297.0).
  const [tope, setTope] = useState(
    () => (Number(categoria?.tope) > 0 ? String(categoria.tope) : ''))
  const [topeMes, setTopeMes] = useState(
    () => (topeEsDelMes(categoria, mes || mesHoy()) ? String(categoria.topes[mes || mesHoy()]) : ''))
  const [saving, setSaving] = useState(false)
  const [error,  setError ] = useState(null)
  // v2.460.0: crear un bloque SIN SALIR DE ACÁ. Que falte un bloque se descubre
  // justo en este momento —clasificando una categoría—, y hasta ahora había que
  // cancelar, ir a Categorías y volver a empezar.
  const [creandoBloque, setCreandoBloque] = useState(false)
  const [guardandoBloque, setGuardandoBloque] = useState(false)

  const crearBloque = async (datos) => {
    if (!hogar?.id) { setError('Necesitás un hogar para crear bloques'); return }
    setGuardandoBloque(true)
    const previos = hogar.bloquesCategoria || {}
    const { id, overrides } = conBloqueNuevo(previos, datos)
    try {
      setHogar(h => ({ ...(h || {}), bloquesCategoria: overrides }))
      await guardarBloquesCategoria(hogar.id, overrides, previos)
      setGrupo(id)   // la categoría queda en el bloque que acabás de crear
      setCreandoBloque(false)
    } catch (err) {
      console.error(err)
      setHogar(h => ({ ...(h || {}), bloquesCategoria: previos }))
      setError('No pude crear el bloque')
    } finally { setGuardandoBloque(false) }
  }

  const DIRECCIONES = [
    { value: 'egreso',  label: '💸 Gasto',   desc: 'Plata que sale' },
    { value: 'ingreso', label: '💰 Ingreso', desc: 'Plata que entra' },
    { value: 'ambos',   label: '🔁 Ambos',   desc: 'Sirve para las dos' },
  ]

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])
  // Fix mobile: bloquear el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])


  const handleSave = async () => {
    if (!nombre.trim()) { setError('El nombre es obligatorio'); return }
    setSaving(true)
    setError(null)
    try {
      if (isEdit) {
        await editar(categoria, { nombre: nombre.trim(), icono, direccion, grupo,
                                  tope: Number(tope) || 0,
                                  topes: conTopeDelMes(categoria, mesKey, topeMes) })
        onClose()
      } else {
        // v2.250.0: le devolvemos la categoría al que abrió el modal, así puede
        // dejarla elegida (SelectCategoria hace justo eso).
        const nueva = await crear({ nombre: nombre.trim(), icono, direccion, grupo,
                                    tope: Number(tope) || 0,
                                    topes: conTopeDelMes(null, mesKey, topeMes) })
        onClose(nueva)
      }
    } catch (err) {
      console.error(err)
      setError('Error al guardar')
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(0,0,0,0.45)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {/* v2.461.0: EL MODAL TIENE QUE PODER SCROLLEARSE.
          No tenía alto máximo ni scroll propio: con el buscador de íconos
          abierto el formulario mide más que la pantalla, y como el modal se
          pega abajo, lo que sobra se va para ARRIBA y queda inalcanzable — el
          scroll del fondo está bloqueado a propósito, así que la pantalla no se
          movía. El bloque quedaba visible pero el título no. Ahora el alto se
          corta en 92dvh y el que scrollea es el cuerpo: encabezado y botones
          quedan siempre a la vista. */}
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up
                      flex flex-col max-h-[92dvh]">
        <div className="p-5 border-b border-gray-100 flex-shrink-0">
          <h3 className="text-titulo font-semibold text-gray-900">
            {isEdit ? 'Editar categoría' : 'Nueva categoría'}
          </h3>
          {isEdit && categoria.isDefault && (
            <p className="text-aux text-gray-500 mt-1">
              Esta es una categoría predeterminada. Podés personalizar el nombre y el ícono.
            </p>
          )}
        </div>

        <div className="p-5 space-y-4 flex-1 overflow-y-auto">
          <div>
            <label className="label">Nombre</label>
            <input
              type="text"
              className="input"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej: Mascotas, Gimnasio..."
              maxLength={30}
             
            />
          </div>

          <div>
            <label className="label">Ícono</label>
            <div className="flex items-center gap-3 mb-2 p-3 bg-gray-50 rounded-lg">
              <span className="text-2xl">{icono}</span>
              <span className="text-cuerpo text-gray-600">{nombre || 'Vista previa'}</span>
            </div>
            <SelectorIcono valor={icono} onElegir={setIcono} />
          </div>

          <div>
            <label className="label">¿Es de gasto o de ingreso?</label>
            <div className="grid grid-cols-3 gap-1.5">
              {DIRECCIONES.map(d => (
                <button key={d.value} type="button" onClick={() => setDireccion(d.value)}
                        className={`rounded-lg p-2 text-center transition-colors border ${
                          direccion === d.value
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-brand-300'
                        }`}>
                  <p className="text-aux font-semibold">{d.label}</p>
                  <p className={`text-nota mt-0.5 ${direccion === d.value ? 'text-white/80' : 'text-gray-500'}`}>{d.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* v2.263.0: en qué bloque se agrupa. Se propone uno según el nombre,
              pero lo elegís vos. */}
          <div>
            <label className="label">¿En qué bloque va?</label>
            <div className="grid grid-cols-3 gap-1.5">
              {bloques.map(g => (
                <button key={g.id} type="button" onClick={() => setGrupo(g.id)}
                        className={`rounded-lg p-2 text-center transition-colors border ${
                          grupo === g.id
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-brand-300'
                        }`}>
                  <p className="text-titulo leading-none">{g.icono}</p>
                  <p className="text-nota font-semibold mt-0.5 leading-tight">{g.nombre}</p>
                </button>
              ))}
              {/* v2.460.0: si no entra en ninguno, armate uno */}
              <button type="button" onClick={() => setCreandoBloque(true)}
                      className="rounded-lg p-2 text-center transition-colors border border-dashed border-brand-300 bg-white text-brand-700 hover:bg-brand-50">
                <p className="text-titulo leading-none">➕</p>
                <p className="text-nota font-semibold mt-0.5 leading-tight">Bloque nuevo</p>
              </button>
            </div>
            <p className="text-aux text-gray-500 mt-1 leading-relaxed">
              {bloques.find(g => g.id === grupo)?.ayuda}
            </p>
          </div>

          {/* v2.519.0: EL TOPE MENSUAL.
              Ya hubo un intento de topes y se sacó porque nadie los usaba: el
              número vivía en una solapa aparte y se miraba después de gastar.
              Ahora se pone acá y se ve al CARGAR el gasto, que es cuando
              todavía se puede no hacerlo. */}
          <CamposTope tope={tope} setTope={setTope} topeMes={topeMes} setTopeMes={setTopeMes}
                      mes={mesKey}
                      ayuda="Al cargar un gasto de esta categoría vas a ver cuánto te queda — y si ese gasto te pasa." />

          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 p-5 border-t border-gray-100 flex-shrink-0">
          <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">
            Cancelar
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 justify-center">
            {saving ? 'Guardando...' : isEdit ? 'Actualizar' : 'Crear'}
          </button>
        </div>
      </div>

      {/* v2.460.0: va arriba de este modal (z-[70]) y al guardar deja la
          categoría en el bloque nuevo */}
      {creandoBloque && (
        <ModalBloque nuevo bloque={null} guardando={guardandoBloque}
                     onGuardar={crearBloque}
                     onClose={() => setCreandoBloque(false)} />
      )}
    </div>
  )
}
