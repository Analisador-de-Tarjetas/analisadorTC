// src/hooks/useCentinela.js
// v2.803.0: 🛡️ el Centinela con los datos del hogar. Junta lo que las
// pantallas ya calculan —la caja del mes, el panorama de topes, el ¿qué
// cambió?— y se lo pasa a `utils/centinela.js`, que decide qué decir.
//
// ⚠️ No lee nada por su cuenta: todo sale de los contextos que ya escuchan
// (`useCajaDelMes` lee el plan del mes, igual que Decidir y la carga).
// Lo "ya visto" es de ESTE dispositivo (localStorage): es para no repetir, no
// un dato del hogar.
import { useMemo, useCallback } from 'react'
import { useHogar } from '../context/HogarContext'
import { useCuentas } from '../context/CuentasContext'
import { useDirectorio } from '../context/DirectorioContext'
import { useServicios } from '../context/ServiciosContext'
import { useCategorias } from '../context/CategoriasContext'
import { useCajaDelMes } from './useCajaDelMes'
import { useRecordado } from './useRecordado'
import { centinela, filtrarVistas, marcarVistas, resumirAlertas } from '../utils/centinela'
import { panoramaTopes, entidadesDeTopes } from '../utils/panoramaTopes'
import { gastadoDelMes, movimientosDelMes } from '../utils/impacto'
import { categoriaDelGasto, montoGastoReal } from '../utils/gastoReal'
import { queCambio } from '../utils/queCambio'
import { aprenderClases } from '../utils/claseIngreso'
import { bloquesDelHogar, grupoVisibleDeCategoria } from '../data/gruposCategoria'
import { formatMonto } from '../utils/dinero'
import { hoyISO } from '../utils/fechas'

export const CLAVE_VISTAS = 'centinela.vistas'

export function useCentinela() {
  const { hogar } = useHogar() || {}
  const { cuentas = [] } = useCuentas() || {}
  const { comprobantes = [] } = useDirectorio() || {}
  const { servicios = [] } = useServicios() || {}
  const { categorias = [] } = useCategorias() || {}
  const { caja, sinPlan } = useCajaDelMes()
  const [vistas, setVistas] = useRecordado(CLAVE_VISTAS, {})
  const hoy = hoyISO()
  const mes = hoy.slice(0, 7)

  const tarjetas = useMemo(() => cuentas.filter(c => c.tipo === 'tarjeta_credito'), [cuentas])

  const topes = useMemo(() => {
    const delMes = gastadoDelMes({ comprobantes, mes, categorias, bloquesCategoria: hogar?.bloquesCategoria })
    return panoramaTopes({
      entidades: entidadesDeTopes({ bloques: bloquesDelHogar(hogar?.bloquesCategoria), categorias,
                                    topesFinalidad: hogar?.topesFinalidad }),
      gastado: { bloque: delMes.porBloque, categoria: delMes.porCategoria, finalidad: delMes.porFinalidad },
      mes,
    })
  }, [comprobantes, mes, categorias, hogar?.bloquesCategoria, hogar?.topesFinalidad])

  // v2.804.0: los movimientos que forman cada tope, para el "¿por qué?". Mismo
  // filtro del mes (`movimientosDelMes`) y misma categoría (`categoriaDelGasto`)
  // que `gastadoDelMes`: el detalle suma lo mismo que la barra.
  const movimientosDeTope = useMemo(() => {
    const delMes = movimientosDelMes(comprobantes, mes).filter(c => montoGastoReal(c) > 0)
    const bloques = bloquesDelHogar(hogar?.bloquesCategoria)
    // El bloque solo suma categorías que existen en el hogar (como `gastadoPorBloque`)
    const catDe = (c) => categorias.find(x => x.value === categoriaDelGasto(c)) || null
    return (familia, id) => delMes.filter(c =>
      familia === 'categoria' ? categoriaDelGasto(c) === id
      : familia === 'finalidad' ? (c.finalidad || 'sin') === id
      : !!catDe(c) && grupoVisibleDeCategoria(catDe(c), bloques) === id)
  }, [comprobantes, mes, categorias, hogar?.bloquesCategoria])

  const cambio = useMemo(() => queCambio({
    comprobantes, tarjetas, mes,
    labelCat: (v) => categorias.find(c => c.value === v)?.label || v,
    dicc: aprenderClases(comprobantes),
  }), [comprobantes, tarjetas, mes, categorias])

  const noRecurrentes = hogar?.noRecurrentes
  const todo = useMemo(() => centinela({
    comprobantes, tarjetas, servicios, caja, topes, cambio, mes, hoy, movimientosDeTope,
    noRecurrentes: noRecurrentes || [],
    fmt: (v) => formatMonto(v),
  }), [comprobantes, tarjetas, servicios, caja, topes, cambio, mes, hoy, movimientosDeTope, noRecurrentes])

  const pendientes = useMemo(() => resumirAlertas(filtrarVistas(todo.alertas, vistas)), [todo, vistas])

  const descartar = useCallback((alertas) => {
    setVistas(v => marcarVistas(v, Array.isArray(alertas) ? alertas : [alertas]))
  }, [setVistas])
  const restaurar = useCallback(() => setVistas({}), [setVistas])

  return { todo, pendientes, descartar, restaurar, caja, sinPlan, tarjetas, mes, cambio }
}
