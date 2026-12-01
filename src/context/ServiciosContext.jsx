// src/context/ServiciosContext.jsx
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { useAuth }  from './AuthContext'
import { useHogar } from './HogarContext'
import {
  crearServicio,
  actualizarServicio,
  eliminarServicio,
  ordenServicios,
} from '../services/serviciosService'
import { escucharDelHogar } from '../services/escucha' // v2.432.0

const ServiciosContext = createContext(null)

export function ServiciosProvider({ children }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const [servicios, setServicios] = useState([])
  const [loading,   setLoading  ] = useState(true)
  const yaCargo = useRef(false) // v2.432.0

  // v2.432.0: en vivo. Los servicios cambian seguido y desde los dos lados —
  // "A pagar" se carga desde el teléfono y se paga desde la compu, las cargas
  // de nafta viven adentro del servicio— así que era de los peores para tener
  // desactualizado. Ver `services/escucha.js`.
  useEffect(() => {
    if (!hogar?.id) { setServicios([]); setLoading(false); return }
    if (!yaCargo.current) setLoading(true)

    return escucharDelHogar('servicios', hogar.id, (docs) => {
      setServicios(docs)
      yaCargo.current = true
      setLoading(false)
    }, {
      ordenar: ordenServicios,
      onError: () => { yaCargo.current = true; setLoading(false) },
    })
  // ⚠️ v2.713.0: el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  /** v2.432.0: no-op — la escucha ya tiene el dato. Ver ColegioContext. */
  const recargar = useCallback(async () => {}, [])


  const crear = async (datos) => {
    if (!hogar) return
    // v2.801.0: devuelve el id, para vincular el movimiento con el servicio recién creado
    const id = await crearServicio(datos, hogar.id, user)
    await recargar()
    return id
  }
  const editar = async (id, datos) => { await actualizarServicio(id, datos); await recargar() }
  const eliminar = async (id) => { await eliminarServicio(id); await recargar() }

  return (
    <ServiciosContext.Provider value={{
      servicios, loading, recargar,
      crear, editar, eliminar,
    }}>
      {children}
    </ServiciosContext.Provider>
  )
}

export const useServicios = () => useContext(ServiciosContext)
