// src/utils/pdf/informes/busquedaCuenta.js
//
// v2.975.0: lo que encontró la 🔍 de una cuenta, en papel y con el MISMO
// formato que la lista de la pantalla: arriba el total de lo filtrado (un solo
// número, grande), y después cada día con su banda y sus renglones.
//
// No calcula plata: los totales salen de `utils/busquedaCuenta.js`, lo mismo
// que muestra la pantalla. Los textos de cada renglón (nombre, hora · tipo,
// concepto, saldo) llegan armados desde la pantalla.
import { informe, destacado, dias, nota } from '../definicion'
import { totalDeBusqueda, diasDeBusqueda } from '../../busquedaCuenta'
import { formatMonto } from '../../dinero'
import { fechaAR } from '../../fechas'

const conSigno = (n, mo) => (n < 0 ? '−' : n > 0 ? '+' : '') + formatMonto(Math.abs(n), mo)
const tonoDe = (n) => (n > 0 ? 'positivo' : n < 0 ? 'negativo' : 'neutro')

/**
 * @param d.filas      las filas de la búsqueda, en el orden de la lista
 * @param d.opciones   { impacto(f), moneda(f), principal } — las de la pantalla
 * @param d.etiquetas  { nombre(f), linea(f), concepto(f), saldo(f) → {texto, negativo} | null, dia(fecha) }
 */
export function informeBusquedaCuenta({
  cuenta = '', busqueda = '', periodo = '', filas = [], opciones, etiquetas = {},
  hoy = '', hogar = '',
} = {}) {
  const tot = totalDeBusqueda(filas, opciones)
  const p = tot.principal
  const plural = (n) => `${n} ${n === 1 ? 'movimiento' : 'movimientos'}`

  const bloques = [
    destacado(`Total de lo filtrado · ${plural(tot.cantidad)}`, conSigno(p.total, p.moneda), {
      tono: tonoDe(p.total),
      detalle: p.mixto ? `Entró ${conSigno(p.entra, p.moneda)} · salió ${conSigno(-p.sale, p.moneda)}` : '',
    }),
    ...tot.otras.map(o => nota(`En ${o.moneda}: ${conSigno(o.total, o.moneda)}`
      + (o.mixto ? ` (entró ${conSigno(o.entra, o.moneda)} · salió ${conSigno(-o.sale, o.moneda)})` : '')
      + '. Va aparte: dos monedas no se suman.')),
  ]

  if (!filas.length) {
    bloques.push(nota('No hay movimientos con esa búsqueda.', { tono: 'atencion' }))
  } else {
    bloques.push(dias(diasDeBusqueda(filas, opciones).map(d => ({
      titulo: etiquetas.dia ? etiquetas.dia(d.fecha) : d.fecha,
      montos: Object.values(d.porMoneda).flatMap(t => [
        t.entra > 0 && { texto: conSigno(t.entra, t.moneda), tono: 'positivo' },
        t.sale > 0 && { texto: conSigno(-t.sale, t.moneda), tono: 'negativo' },
      ]),
      renglones: d.filas.map(f => {
        const i = Number(opciones.impacto(f)) || 0
        const sd = etiquetas.saldo?.(f)
        return {
          nombre: etiquetas.nombre ? etiquetas.nombre(f) : (f.receptor || f.emisor || ''),
          linea: etiquetas.linea ? etiquetas.linea(f) : '',
          concepto: etiquetas.concepto ? etiquetas.concepto(f) : (f.concepto || ''),
          monto: conSigno(i, opciones.moneda(f) || opciones.principal),
          tono: tonoDe(i),
          marca: f.interna ? 'info' : tonoDe(i),
          saldo: sd?.texto || '',
          saldoTono: sd?.negativo ? 'negativo' : 'suave',
        }
      }),
    }))))
  }

  return informe({
    modulo: 'Finanzas', seccion: cuenta, titulo: `Movimientos de ${cuenta}`,
    periodo: periodo || 'Todos los meses',
    generado: fechaAR(hoy), generadoISO: hoy, hogar,
    // v2.978.0: las fechas ya son el período de arriba: acá va solo la búsqueda
    filtros: busqueda ? [{ label: 'Búsqueda', valor: `«${busqueda}»` }] : [],
    bloques,
  })
}
