// src/context/CuentasContext.jsx
// Estado global de las cuentas del hogar.
//
// v2.4.0: los saldos se CALCULAN desde los movimientos (comprobantes),
// como un resumen bancario:
//   saldoActual = saldoBase + Σ impacto de movimientos posteriores a fechaCorte
// El historial es la única fuente de verdad — es imposible que el saldo
// y los movimientos no coincidan.

import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useAuth }       from './AuthContext'
import { useHogar }      from './HogarContext'
import { useDirectorio } from './DirectorioContext'
import {
  crearCuenta,
  actualizarCuenta,
  eliminarCuenta,
  migrarCuentaASaldoBase,
  esInterno,
  ordenCuentas,
} from '../services/cuentasService'
import { escucharDelHogar } from '../services/escucha' // v2.432.0
import { saldosDeCuentas } from '../utils/saldos' // v2.439.0

const CuentasContext = createContext(null)

export function CuentasProvider({ children }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const dir = useDirectorio()
  const comprobantes = dir?.comprobantes || []
  const recargarComprobantes = dir?.recargar

  const [cuentasRaw, setCuentasRaw] = useState([])
  const [loading,    setLoading   ] = useState(true)
  const migracionCorrida = useRef(false)
  const yaCargo = useRef(false) // v2.432.0

  // v2.432.0: en vivo. Los saldos se CALCULAN a partir de los movimientos, así
  // que con esto y la escucha de comprobantes un gasto cargado en el teléfono
  // baja el saldo en la compu sin tocar nada. Ver `services/escucha.js`.
  useEffect(() => {
    if (!hogar?.id) { setCuentasRaw([]); setLoading(false); return }
    if (!yaCargo.current) setLoading(true)

    return escucharDelHogar('cuentas', hogar.id, (docs) => {
      setCuentasRaw(docs)
      yaCargo.current = true
      setLoading(false)

      // Migración one-time: cuentas viejas sin saldoBase. Su saldoActual de hoy
      // pasa a ser el "punto de partida".
      //
      // Corre acá adentro y una sola vez (`migracionCorrida`) porque necesita
      // los datos ya cargados. Escribe, y esa escritura vuelve por la escucha —
      // por eso la bandera se levanta ANTES de escribir: si no, el snapshot que
      // llega de vuelta la dispararía de nuevo en un bucle.
      if (!migracionCorrida.current) {
        const pendientes = docs.filter(c => c.saldoBase === undefined || c.saldoBase === null)
        migracionCorrida.current = true
        if (pendientes.length > 0) {
          Promise.all(pendientes.map(c => migrarCuentaASaldoBase(c)))
            .catch(err => console.error('Error migrando cuentas a saldoBase:', err))
        }
      }
    }, {
      ordenar: ordenCuentas,
      onError: () => { yaCargo.current = true; setLoading(false) },
    })
  // ⚠️ v2.713.0: el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  /** v2.432.0: no-op — la escucha ya tiene el dato. Ver ColegioContext. */
  const recargar = useCallback(async () => {}, [])


  // ── SALDOS CALCULADOS ──
  // v2.439.0: la aritmética se mudó a `utils/saldos.js` para poder probarla.
  // Acá quedó lo que es de React: cuándo recalcular.
  const cuentas = useMemo(
    () => saldosDeCuentas(cuentasRaw, comprobantes),
    [cuentasRaw, comprobantes])

  // Cuentas agrupadas por propietario
  const cuentasPorMiembro = useMemo(() => {
    const grupos = {}
    cuentas.forEach(c => {
      if (!grupos[c.propietario]) grupos[c.propietario] = []
      grupos[c.propietario].push(c)
    })
    return grupos
  }, [cuentas])

  // v2.42.1: las tarjetas de crédito NO cuentan para el saldo del hogar.
  // Su saldo negativo es DEUDA (se ve en la pestaña Tarjeta), no plata que falta:
  // el saldo real recién baja cuando pagás el resumen desde una cuenta.
  const cuentasConPlata = useMemo(
    () => cuentas.filter(c => c.tipo !== 'tarjeta_credito'),
    [cuentas]
  )

  // Saldo total del hogar
  const saldoTotal = useMemo(() => {
    return cuentasConPlata.reduce((s, c) => s + (Number(c.saldoActual) || 0), 0)
  }, [cuentasConPlata])

  // Saldo por miembro
  const saldoPorMiembro = useMemo(() => {
    const map = {}
    cuentasConPlata.forEach(c => {
      if (!map[c.propietario]) map[c.propietario] = 0
      map[c.propietario] += Number(c.saldoActual) || 0
    })
    return map
  }, [cuentasConPlata])

  // ── CRUD ──
  const crear = async (datos) => {
    if (!hogar) return
    const id = await crearCuenta(datos, hogar.id, user)
    await recargar()
    return id   // Analisador: para crear la tarjeta desde el PDF e importar en ella
  }

  const editar = async (id, datos) => {
    await actualizarCuenta(id, datos)
    await recargar()
  }

  const eliminar = async (id) => {
    await eliminarCuenta(id)
    await recargar()
  }

  // v2.4.0: aplicar/revertir ya no tocan saldos.
  // Solo refrescan los comprobantes para que el cálculo se actualice.
  const aplicarComprobante = useCallback(async () => {
    if (recargarComprobantes) await recargarComprobantes()
  }, [recargarComprobantes])

  const revertirComprobante = useCallback(async () => {
    if (recargarComprobantes) await recargarComprobantes()
  }, [recargarComprobantes])

  const verificarInterno = (comp) => esInterno(comp, cuentas)

  return (
    <CuentasContext.Provider value={{
      cuentas,
      cuentasPorMiembro,
      saldoTotal,
      saldoPorMiembro,
      loading,
      recargar,
      crear,
      editar,
      eliminar,
      aplicarComprobante,
      revertirComprobante,
      esInterno: verificarInterno,
    }}>
      {children}
    </CuentasContext.Provider>
  )
}

export const useCuentas = () => useContext(CuentasContext)
