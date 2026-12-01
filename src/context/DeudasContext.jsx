// src/context/DeudasContext.jsx
//
// v2.559.0: LAS DEUDAS, EN VIVO Y UNA SOLA VEZ.
//
// Seis pantallas las leían por su cuenta con `obtenerDeudas`, cada una en su
// `useEffect` de montaje: 🔮 Proyección, 🔔 Avisos de pago, la carga manual, el
// detalle de la deuda de un servicio y dos modales. Entrar y salir de
// Proyección cuatro veces eran cuatro lecturas de la colección entera.
//
// Es la misma enfermedad que se arregló con los comprobantes en la v2.554.0, en
// chiquito: `getDocs` no usa la caché del disco, así que cada visita se cobra.
//
// Acá se escucha UNA vez, para toda la app, con `onSnapshot`: la colección
// entera se lee al conectar y después solo se cobran los documentos que
// cambian. Y de paso las deudas quedan en vivo — pagar una cuota desde el
// teléfono se ve en la compu sin recargar.
//
// ⚠️ `progresoDeuda` NO se mueve acá: necesita los comprobantes y cada pantalla
// ya los tiene del Directorio. Este contexto trae los documentos, nada más.
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { useHogar } from './HogarContext'
import { escucharDelHogar } from '../services/escucha'
import { ordenDeudas } from '../services/deudasService'

const DeudasContext = createContext(null)

export function DeudasProvider({ children }) {
  const { hogar } = useHogar()
  const [deudas, setDeudas] = useState([])
  const [loading, setLoading] = useState(true)
  // Como en los demás providers (v2.428.0): `loading` solo en la PRIMERA carga.
  // Prenderlo en cada cambio desmontaría la pantalla que lo esté usando.
  const yaCargo = useRef(false)

  useEffect(() => {
    if (!hogar?.id) { setDeudas([]); setLoading(false); return }
    return escucharDelHogar('deudas', hogar.id, (docs) => {
      setDeudas(docs)
      if (!yaCargo.current) { yaCargo.current = true; setLoading(false) }
    }, { ordenar: ordenDeudas })
  // ⚠️ v2.713.0: el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  /** No-op: la escucha ya tiene el dato. Se mantiene el nombre porque las
      pantallas lo llaman después de guardar. */
  const recargar = useCallback(async () => {}, [])

  return (
    <DeudasContext.Provider value={{ deudas, loading, recargar }}>
      {children}
    </DeudasContext.Provider>
  )
}

export const useDeudas = () => useContext(DeudasContext) || { deudas: [], loading: false, recargar: async () => {} }
