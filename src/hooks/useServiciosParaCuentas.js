// src/hooks/useServiciosParaCuentas.js
//
// v2.900.0: los servicios como los tienen que SUMAR las pantallas: sin las
// cuotas de un plan que el plan ya da por pagadas y que seguían en "A pagar"
// (`utils/servicios/cuotasYaPagadas.js`). Lo usan todas las que cuentan lo que
// falta pagar —Servicios, ☀️ Hoy, el Plan del mes y la caja del mes—, así
// ninguna cobra dos veces la misma cuota.
//
// ⚠️ Es para LEER. Las escrituras de la cola parten del servicio del contexto.
// No lee nada por su cuenta: servicios, deudas y comprobantes ya se escuchan.
import { useMemo } from 'react'
import { useServicios } from '../context/ServiciosContext'
import { useDeudas } from '../context/DeudasContext'
import { useDirectorio } from '../context/DirectorioContext'
import { progresoDeuda } from '../services/deudasService'
import { sinCuotasYaPagadas } from '../utils/servicios/cuotasYaPagadas'

export function useServiciosParaCuentas(serviciosDados = null) {
  const { servicios: delContexto = [] } = useServicios() || {}
  const { deudas = [] } = useDeudas() || {}
  const { comprobantes = [] } = useDirectorio() || {}
  const servicios = serviciosDados || delContexto
  const progresos = useMemo(() => deudas
    .filter(d => d?.servicioImputar)
    .map(d => ({ deuda: d, prog: progresoDeuda(d, comprobantes) })), [deudas, comprobantes])
  return useMemo(() => sinCuotasYaPagadas(servicios, progresos), [servicios, progresos])
}
