// src/utils/exportar.js
// v2.97.0: exportación de datos a CSV para respaldo y análisis externo.
// Formato pensado para Excel en español (Argentina): separador ";" y coma
// decimal, con BOM UTF-8 para que los acentos se vean bien.

import { labelTipoComprobante } from './tiposComprobante'
import { claveOrdenMovimiento } from './flujo'
import { hoyISO } from './fechas' // v2.440.0
import { entregarArchivo } from './entregarArchivo' // v2.468.0

const SEP = ';'

// Escapa un valor para CSV: si tiene el separador, comillas o saltos de línea,
// lo envuelve en comillas y duplica las comillas internas.
function celda(valor) {
  const s = valor === null || valor === undefined ? '' : String(valor)
  if (s.includes(SEP) || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

// Número con coma decimal (formato es-AR), sin separador de miles (para que
// Excel lo interprete como número). Ej: 1234.5 → "1234,5"
function num(n) {
  const v = Number(n)
  if (!isFinite(v)) return ''
  return String(Math.round(v * 100) / 100).replace('.', ',')
}

const fila = (celdas) => celdas.map(celda).join(SEP)

/** v2.860.0: una tabla cualquiera (filas de celdas) como CSV, con las mismas reglas. */
export const tablaACsv = (filas = []) => filas.map(f => fila((f || []).map(v =>
  typeof v === 'number' ? num(v) : v))).join('\r\n')

/**
 * Dispara la descarga de un CSV en el navegador.
 * Agrega BOM UTF-8 para que Excel muestre bien los acentos.
 *
 * v2.468.0: por `entregarArchivo`, para que en la compu se pueda elegir la
 * carpeta en vez de que caiga siempre en Descargas. Un CSV nunca se comparte
 * —se abre con Excel— así que va derecho a descargar, sin la ventana de
 * compartir ni en el teléfono.
 */
export function descargarCsv(nombreArchivo, contenido) {
  const blob = new Blob(['﻿' + contenido], { type: 'text/csv;charset=utf-8;' })
  return entregarArchivo(blob, nombreArchivo, { modo: 'descargar' })
}

const hoyStr = () => hoyISO()

/**
 * CSV con TODOS los movimientos (respaldo completo, formato largo).
 * @param comprobantes lista de comprobantes
 * @param categorias   lista de categorías (para mostrar el label)
 * @param cuentas      lista de cuentas (para mostrar el nombre en vez del id)
 */
export function movimientosACsv(comprobantes, categorias = [], cuentas = []) {
  const catLabel = (v) => categorias.find(c => c.value === v)?.nombre || v || ''
  const ctaNombre = (id) => (id ? (cuentas.find(c => c.id === id)?.nombre || '(cuenta eliminada)') : '')

  const encabezado = [
    'Fecha', 'Hora', 'Tipo', 'Categoría', 'Concepto',
    'Emisor', 'Receptor', 'Monto', 'Moneda',
    'Cuenta origen', 'Cuenta destino', 'Cuotas', 'Interna', 'Cargado por',
  ]

  // Orden cronológico ascendente (natural para un extracto)
  const ordenados = [...comprobantes].sort((a, b) =>
    claveOrdenMovimiento(a).localeCompare(claveOrdenMovimiento(b)))   // v2.195.0

  const filas = ordenados.map(c => fila([
    c.fecha || '',
    c.hora || '',
    labelTipoComprobante(c),
    catLabel(c.categoria),
    c.concepto || '',
    c.emisor || '',
    c.receptor || '',
    num(c.monto),
    c.moneda || 'ARS',
    ctaNombre(c.cuenta_origen_id),
    ctaNombre(c.cuenta_destino_id),
    c.cuotas && Number(c.cuotas) > 1 ? c.cuotas : '',
    c.interna ? 'Sí' : '',
    c.creadoPorInfo?.nombre || '',
  ]))

  return [fila(encabezado), ...filas].join('\r\n')
}

/**
 * CSV pivote: categorías en filas, meses en columnas, con totales.
 * Suma el monto de cada movimiento por (categoría, mes). Incluye todos los
 * movimientos con monto (es un panorama por categoría, no un estado de resultados).
 */
export function totalesPorCategoriaMesACsv(comprobantes, categorias = []) {
  const catNombre = (v) => categorias.find(c => c.value === v)?.nombre || v || 'Sin categoría'

  const meses = new Set()
  const acum = {} // { categoriaValue: { 'YYYY-MM': total } }

  comprobantes.forEach(c => {
    const monto = Number(c.monto) || 0
    if (!monto) return
    const mes = String(c.fecha || '').slice(0, 7)
    if (mes.length !== 7) return
    const cat = c.categoria || 'otro'
    meses.add(mes)
    if (!acum[cat]) acum[cat] = {}
    acum[cat][mes] = (acum[cat][mes] || 0) + monto
  })

  const mesesOrd = [...meses].sort()
  const encabezado = ['Categoría', ...mesesOrd, 'Total']

  // Filas ordenadas por total descendente
  const filasDatos = Object.entries(acum)
    .map(([cat, porMes]) => {
      const total = Object.values(porMes).reduce((s, v) => s + v, 0)
      return { cat, porMes, total }
    })
    .sort((a, b) => b.total - a.total)
    .map(({ cat, porMes, total }) =>
      fila([catNombre(cat), ...mesesOrd.map(m => num(porMes[m] || 0)), num(total)]))

  // Fila de totales por mes
  const totalPorMes = mesesOrd.map(m =>
    Object.values(acum).reduce((s, porMes) => s + (porMes[m] || 0), 0))
  const totalGeneral = totalPorMes.reduce((s, v) => s + v, 0)
  const filaTotales = fila(['TOTAL', ...totalPorMes.map(num), num(totalGeneral)])

  return [fila(encabezado), ...filasDatos, filaTotales].join('\r\n')
}

/** Nombres de archivo con la fecha de hoy. */
export const nombreArchivoMovimientos = () => `movimientos_${hoyStr()}.csv`
export const nombreArchivoResumen     = () => `resumen_categorias_${hoyStr()}.csv`
