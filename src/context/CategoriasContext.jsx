// src/context/CategoriasContext.jsx
// Context con categorías + funciones para crear/editar.
// El orden se calcula en base al uso de cada categoría en los comprobantes.
//
// v2.434.0: EN VIVO, como el resto (ver `services/escucha.js`). Era el último
// que leía una sola vez, y quedaba afuera por una razón concreta: la lista de
// categorías no está en una colección, se ARMA juntando los defaults del código
// con los overrides del hogar y las propias. Ese armado vivía adentro de la
// función que iba a buscar los datos, así que no había forma de rehacer la
// lista al llegar un cambio. Se separó en `armarCategorias()` y ahora la escucha
// puede rearmarla sola.
//
// ⚠️ Este provider ahora va ADENTRO de DirectorioProvider, y no al revés.
// Antes leía TODA la colección de comprobantes por su cuenta —solo para contar
// cuántas veces se usa cada categoría— y la releía en cada cambio: con 3.000
// movimientos eran 3.000 lecturas por cada categoría que tocabas. Ahora los
// toma de Directorio, que ya los tiene escuchando.

import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { useAuth }  from './AuthContext'
import { useHogar } from './HogarContext'
import { useDirectorio } from './DirectorioContext'
import {
  crearCategoria,
  actualizarCategoria,
  eliminarCategoria,
  guardarOverride,
  armarCategorias,
  overridesComoMapa,
  CATEGORIAS_DEFAULT,
} from '../services/categoriasService'
import { escucharVarias } from '../services/escucha'

const CategoriasContext = createContext(null)

const DEFAULTS_FORMATEADOS = CATEGORIAS_DEFAULT.map(d => ({
  ...d, direccion: d.direccion || 'egreso', label: `${d.icono} ${d.nombre}`,
}))

export function CategoriasProvider({ children }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  // Las dos colecciones crudas; la lista final se arma abajo
  const [custom,    setCustom   ] = useState([])
  const [overrides, setOverrides] = useState([])
  const [loading,   setLoading  ] = useState(true)

  // Los comprobantes salen de Directorio, que ya los escucha (v2.434.0)
  const dir = useDirectorio()
  const comprobantes = dir?.comprobantes || []

  useEffect(() => {
    if (!hogar?.id) { setCustom([]); setOverrides([]); setLoading(false); return }
    return escucharVarias(hogar.id, [
      { coleccion: 'categorias',          onDatos: setCustom    },
      { coleccion: 'categoriasOverrides', onDatos: setOverrides },
    ], {
      onError: (err) => console.error('Error escuchando categorías:', err),
      onListo: () => setLoading(false),
    })
  // ⚠️ v2.713.0: el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  // La lista final: defaults + overrides + las propias. Se rehace sola cuando
  // llega un cambio de cualquiera de las dos colecciones.
  const categoriasBase = useMemo(() => {
    if (!hogar?.id) return DEFAULTS_FORMATEADOS
    try {
      return armarCategorias(
        custom.map(c => ({ ...c, isDefault: false })),
        overridesComoMapa(overrides))
    } catch (err) {
      console.error('Error armando las categorías:', err)
      return DEFAULTS_FORMATEADOS
    }
  }, [hogar, custom, overrides])

  /** v2.434.0: no-op — la escucha ya tiene el dato. Ver ColegioContext. */
  const recargar = useCallback(async () => {}, [])

  // Calcular uso de cada categoría
  const usoPorCategoria = useMemo(() => {
    const map = {}
    comprobantes.forEach(c => {
      const cat = c.categoria || 'otro'
      map[cat] = (map[cat] || 0) + 1
    })
    return map
  }, [comprobantes])

  // Categorías ORDENADAS por uso (de mayor a menor), las no usadas al final
  const categorias = useMemo(() => {
    return [...categoriasBase].sort((a, b) => {
      const usoA = usoPorCategoria[a.value] || 0
      const usoB = usoPorCategoria[b.value] || 0
      if (usoA !== usoB) return usoB - usoA       // las más usadas primero
      return a.nombre.localeCompare(b.nombre)      // empate alfabético
    })
  }, [categoriasBase, usoPorCategoria])

  // ── Acciones ──
  // v2.250.0: devuelve la categoría creada para poder dejarla seleccionada
  // en el mismo lugar desde donde se creó.
  const crear = async (datos) => {
    if (!hogar) return null
    const { id, value } = await crearCategoria(datos, hogar.id, user)
    await recargar()
    return { id, value, ...datos, label: `${datos.icono} ${datos.nombre}` }
  }

  /**
   * Edita una categoría (custom o default).
   * Si es default, guarda override; si es custom, edita el doc directo.
   */
  const editar = async (categoria, nuevosDatos) => {
    if (!hogar) return
    if (categoria.isDefault) {
      await guardarOverride(hogar.id, categoria.value, nuevosDatos)
    } else {
      await actualizarCategoria(categoria.id, nuevosDatos)
    }
    await recargar()
  }

  // "Eliminar" una categoría predeterminada = ocultarla con un override
  const eliminarDefault = async (categoria) => {
    await guardarOverride(hogar.id, categoria.value, { oculta: true })
    await recargar()
  }

  const eliminar = async (id) => {
    await eliminarCategoria(id)
    await recargar()
  }

  return (
    <CategoriasContext.Provider value={{
      categorias,           // ordenadas por uso
      categoriasBase,       // sin ordenar (para gestión)
      usoPorCategoria,
      loading,
      recargar,
      crear,
      editar,
      eliminar,
      eliminarDefault,
    }}>
      {children}
    </CategoriasContext.Provider>
  )
}

export const useCategorias = () => useContext(CategoriasContext)
