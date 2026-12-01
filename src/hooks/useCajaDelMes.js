// src/hooks/useCajaDelMes.js
//
// v2.692.0: la caja del mes EN CURSO, para quien la necesite fuera del Sobrante
// (🧠 Decidir: "tu dinero libre proyectado pasaría de $X a $Y").
//
// ⚠️ No es otra cuenta: carga el mismo plan guardado y corre las mismas
// funciones que la pantalla (`planDelMes` + `cajaDelMes`). Si el mes no tiene
// plan guardado devuelve `sinPlan`: sin ingresos planeados la caja diría un
// número a medias, y es mejor mandarte a armarlo que mostrarlo.
import { useEffect, useMemo, useState } from 'react'
import { useHogar } from '../context/HogarContext'
import { useCuentas } from '../context/CuentasContext'
import { useDirectorio } from '../context/DirectorioContext'
import { useServiciosParaCuentas } from './useServiciosParaCuentas' // v2.900.0
import { obtenerPresupuesto, presupuestoVacio } from '../services/presupuestoService'
import { montoEstimadoInteligente } from '../services/serviciosService'
import { serviciosDelPlan, tarjetasDelPlan, entradasDeCaja } from '../utils/planDelMes'
import { cajaDelMes, MARGEN_POR_DEFECTO } from '../utils/cajaDelMes'
import { realPorSobre, diasDelMes } from '../utils/sobrante'
import { esPagoResumen } from '../utils/flujo'
import { deudaPorCuotas } from '../utils/tarjetas'
import { hoyMesKey } from '../utils/fechasMes'

export function useCajaDelMes() {
  const { hogar } = useHogar() || {}
  const { cuentas = [] } = useCuentas() || {}
  const { comprobantes = [] } = useDirectorio() || {}
  // v2.900.0: sin las cuotas de un plan ya pagadas que seguían en "A pagar"
  const servicios = useServiciosParaCuentas()
  const mesKey = hoyMesKey()
  const [plan, setPlan] = useState(undefined)   // undefined = cargando, null = no hay

  useEffect(() => {
    if (!hogar?.id) return
    let vivo = true
    obtenerPresupuesto(hogar.id, mesKey)
      .then(p => { if (vivo) setPlan(p ? { ...presupuestoVacio(mesKey), ...p } : null) })
      .catch(() => { if (vivo) setPlan(null) })
    return () => { vivo = false }
  }, [hogar?.id, mesKey])

  return useMemo(() => {
    if (plan === undefined) return { cargando: true, caja: null, simular: () => null }
    if (plan === null) return { sinPlan: true, caja: null, simular: () => null }
    const tarjetas = cuentas.filter(c => c.tipo === 'tarjeta_credito')
    const calcular = (lista) => cajaDelMes({
      ...entradasDeCaja({
        data: plan,
        serviciosFijos: serviciosDelPlan({ servicios, comprobantes: lista, mesKey, estimar: montoEstimadoInteligente }),
        cuotasTarjetas: tarjetasDelPlan({ tarjetas, comprobantes: lista, mesKey }),
        real: realPorSobre(lista, mesKey, esPagoResumen),
        comprobantes: lista, cuentas, mesKey, tarjetas,
        deudaDe: (t) => deudaPorCuotas(t, lista).total,
        margen: hogar?.margenSeguridad || MARGEN_POR_DEFECTO,
      }),
      dias: diasDelMes(mesKey),
    })
    // v2.804.0: `simular(mov)` = la MISMA caja con ese movimiento adentro. Es lo
    // que usa el impacto previo: un gasto que entra en el día a día ya planeado
    // no baja el sobrante, y restarlo entero decía otra cosa que el Sobrante
    // después de confirmar.
    const simular = (mov) => (mov ? calcular([...comprobantes.filter(c => c.id !== mov.id), mov]) : null)
    return { caja: calcular(comprobantes), simular }
  }, [plan, cuentas, comprobantes, servicios, mesKey, hogar?.margenSeguridad])
}
