// src/context/CierresContext.jsx
// v2.100.0: estado global de los meses cerrados + helper de confirmación.
import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { useAuth }  from './AuthContext'
import { useHogar } from './HogarContext'
import {
  cerrarMes as cerrarMesSvc,
  reabrirMes as reabrirMesSvc,
} from '../services/cierresService'
import { escucharDelHogar } from '../services/escucha' // v2.432.0

const CierresContext = createContext(null)

const mesDe = (fechaOMes) => String(fechaOMes || '').slice(0, 7)

export function CierresProvider({ children }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const [mesesCerrados, setMesesCerrados] = useState([])

  // v2.432.0: en vivo. Cerrar un mes desde un dispositivo tiene que bloquear la
  // carga en el otro en el momento, no en la próxima recarga de página — que es
  // justo para lo que sirve cerrar un mes.
  useEffect(() => {
    if (!hogar?.id) { setMesesCerrados([]); return }
    return escucharDelHogar('cierresMes', hogar.id,
      (docs) => setMesesCerrados(docs.map(d => d.mes).filter(Boolean)))
  // ⚠️ v2.713.0: el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  /** v2.432.0: no-op — la escucha ya tiene el dato. Ver ColegioContext. */
  const recargar = useCallback(async () => {}, [])

  const estaCerrado = useCallback(
    (fechaOMes) => mesesCerrados.includes(mesDe(fechaOMes)),
    [mesesCerrados]
  )

  // Devuelve true si se puede seguir; si el mes está cerrado, pide confirmación.
  const confirmarEdicion = useCallback((fechaOMes) => {
    if (!estaCerrado(fechaOMes)) return true
    return window.confirm(
      `⚠️ El mes ${mesDe(fechaOMes)} está CERRADO.\n\n` +
      `Ya lo marcaste como revisado. ¿Seguro que querés modificar un movimiento de un mes cerrado? ` +
      `Puede cambiar totales que ya diste por buenos.`
    )
  }, [estaCerrado])

  const cerrarMes = async (mes) => {
    if (!hogar?.id) return
    await cerrarMesSvc(hogar.id, mes, user)
    await recargar()
  }
  const reabrirMes = async (mes) => {
    if (!hogar?.id) return
    await reabrirMesSvc(hogar.id, mes)
    await recargar()
  }

  return (
    <CierresContext.Provider value={{
      mesesCerrados,
      estaCerrado,
      confirmarEdicion,
      cerrarMes,
      reabrirMes,
      recargar,
    }}>
      {children}
    </CierresContext.Provider>
  )
}

export const useCierres = () => useContext(CierresContext)
