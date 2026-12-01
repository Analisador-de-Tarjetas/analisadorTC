// src/utils/pdf/informes/trazabilidad.js
//
// v2.919.0: 🔎 Seguir la plata, en papel.
//
// Es la MISMA trazabilidad que muestra la pantalla: recibe el resultado de
// `trazabilidadDeIngreso` ya calculado y solo lo traduce a bloques. No suma ni
// resta nada (regla del motor): cada número sale de `t` —saldos, `resumen`,
// `porTipo`, `destino`, los renglones con su saldo—, así la hoja no puede
// decir otra cosa que la pantalla.
//
// ⚠️ Igual que la pantalla, describe cómo cambió el SALDO de la cuenta, nunca
// "qué se pagó con este ingreso": la plata se mezcla, y la hoja lo dice.
//
// La cronología va ENTERA (los filtros de la pantalla solo ocultan renglones
// para mirar; un papel para auditar no los esconde).
import { informe, kpis, seccion, tabla, filas, nota } from '../definicion'
import { formatMonto } from '../../dinero'
import { fechaAR } from '../../fechas'
import { fechaReal } from '../../flujo'
import { nombreParaMostrar } from '../../nombreMovimiento'
import { CLASES_TRAZA, direccionDelRenglon } from '../../trazabilidad'

const dia = fechaAR

// Lo mismo que dicen los estados de la pantalla (ModalTrazabilidad.ESTADOS)
const ESTADO = {
  conciliado:    { texto: 'Conciliado: los saldos cierran con los movimientos cargados y con el saldo de la app.', tono: 'positivo' },
  diferencia:    { texto: 'Diferencia detectada: los movimientos no reconstruyen el saldo de la cuenta.', tono: 'negativo' },
  noVerificable: { texto: 'No se puede verificar: los importes son reales, pero algún saldo puede no ser exacto.', tono: 'atencion' },
}

// ⚠️ Una celda de tabla que no entra se corta con "…" (motor): por eso la
// cronología lleva solo el tipo, y la cuenta de cada traspaso y la otra moneda
// de cada cambio van en sus propias tablas, con columnas que entran enteras.
const tasaTexto = (om) => (om?.tasa ? `${formatMonto(om.tasa.valor, 'ARS')} por ${om.tasa.por}` : 'sin registrar')

/**
 * @param t       el resultado de `trazabilidadDeIngreso` (ok: true)
 * @param origen  el ingreso que se sigue
 * @param hasta   el mismo `hasta` de la pantalla
 */
export function informeTrazabilidad({ t, origen, hasta = { tipo: 'ultimo' }, hoy = '', hogar = '' } = {}) {
  const fmt = (v) => formatMonto(v, t.moneda)
  const d = t.destino
  const rotuloFinal = d ? 'Quedó después de la salida'
    : hasta?.tipo === 'fecha' ? `Saldo al ${dia(fechaReal(t.ultimo))}` : 'Saldo hoy'
  const saldo = (v) => (v === null || v === undefined ? 'sin dato' : fmt(v))
  const hastaTexto = d ? `la salida del ${dia(fechaReal(d.c))} (${nombreParaMostrar(d.c)})`
    : hasta?.tipo === 'fecha' ? `el ${dia(hasta.fecha)}` : 'hoy'

  const bloques = [
    kpis([
      { label: 'Ingreso', valor: fmt(t.ingreso), tono: 'positivo',
        detalle: `${nombreParaMostrar(origen)} · ${dia(fechaReal(origen))}${origen.hora ? ` ${origen.hora}` : ''}` },
      { label: 'Había antes', valor: saldo(t.saldoAntes) },
      { label: 'Justo después del ingreso', valor: saldo(t.saldoDespues) },
      { label: rotuloFinal, valor: saldo(t.saldoFinal), tono: 'marca',
        detalle: `último movimiento: ${dia(fechaReal(t.ultimo))}${t.ultimo?.hora ? ` ${t.ultimo.hora}` : ''}` },
    ]),
    nota(ESTADO[t.estado].texto + (t.estado === 'diferencia' && t.diferenciaApp ? ` Diferencia: ${fmt(Math.abs(t.diferenciaApp))}.` : ''),
         { tono: ESTADO[t.estado].tono }),
    ...t.avisos.map(a => nota(a.texto, { tono: 'atencion' })),
  ]

  if (origen.concepto) bloques.push(nota(`Concepto del ingreso: ${origen.concepto}`))

  // ── Una salida: los dos importes y la diferencia, dicha como lo que es ──
  if (d) {
    bloques.push(seccion('Ingreso y salida elegida'))
    bloques.push(filas([
      { label: 'Ingreso', valor: fmt(t.ingreso), tono: 'positivo' },
      { label: `Salida elegida · ${nombreParaMostrar(d.c)}`, valor: fmt(d.monto), tono: 'negativo' },
      { label: 'Diferencia (resta de los dos importes)', valor: `${fmt(Math.abs(d.diferencia))}${d.diferencia > 0 ? ' menos salió' : d.diferencia < 0 ? ' más salió' : ''}` },
    ]))
    bloques.push(nota('La diferencia es solo la resta entre los dos importes: no es necesariamente lo que quedó disponible. '
      + `Lo disponible es el saldo después de la salida (${saldo(d.saldoQueQuedo)}), que cuenta todo lo que pasó.`))
  }

  // ── Lo que pasó, por tipo ──
  const porTipo = (d ? d.porTipo : t.porTipo) || []
  bloques.push(seccion(d ? 'Entre el ingreso y la salida' : 'Después del ingreso'))
  bloques.push(tabla({
    columnas: [
      { label: 'Tipo', peso: 3.4 },
      { label: 'Mov.', peso: 0.8, align: 'right' },
      { label: 'Entró', peso: 2, align: 'right', tono: 'positivo' },
      { label: 'Salió', peso: 2, align: 'right', tono: 'negativo' },
    ],
    filas: porTipo.map(f => [
      f.label, f.cantidad ? String(f.cantidad) : '—',
      f.entra > 0 ? fmt(f.entra) : '—', f.sale > 0 ? fmt(f.sale) : '—',
    ]),
  }))
  porTipo.filter(f => f.nota && f.cantidad).forEach(f => bloques.push(nota(`${f.label}: ${f.nota}`)))

  // ── La cuenta del saldo ──
  bloques.push(seccion('La cuenta del saldo'))
  bloques.push(filas([
    t.saldoAntes !== null && { label: 'Había antes', valor: fmt(t.saldoAntes) },
    { label: '+ El ingreso', valor: fmt(t.ingreso), tono: 'positivo' },
    { label: '+ Entró después', valor: fmt(t.resumen.entradas), tono: 'positivo' },
    { label: '− Salió después', valor: fmt(t.resumen.salidas), tono: 'negativo' },
    t.saldoFinal !== null && { label: `= ${rotuloFinal}`, valor: `${fmt(t.saldoFinal)} ${t.cuadra ? '(cuadra)' : '(no cuadra)'}`, tono: 'marca' },
  ]))
  bloques.push(nota(t.controlApp
    ? 'Todos los movimientos de la cuenta reconstruyen el saldo que muestra la app.'
    : 'Los movimientos de la cuenta no reconstruyen el saldo de la app.', { tono: t.controlApp ? 'suave' : 'negativo' }))

  // ── La cronología entera ──
  bloques.push(seccion('Lo que pasó, en orden', {
    nota: `${t.renglones.length} ${t.renglones.length === 1 ? 'movimiento' : 'movimientos'}, del ingreso hasta ${hastaTexto}. El saldo es el de la cuenta después de cada uno.`,
  }))
  bloques.push(tabla({
    compacta: true,
    columnas: [
      { label: 'Fecha', peso: 1.1 },
      { label: 'Hora', peso: 0.8 },
      { label: 'Movimiento', peso: 3.1 },
      { label: 'Tipo', peso: 2.7 },
      { label: 'Concepto', peso: 2.6 },
      { label: 'Importe', peso: 2, align: 'right' },
      { label: 'Saldo', peso: 2, align: 'right' },
    ],
    filas: t.renglones.map(r => {
      const fila = {
        celdas: [
          dia(fechaReal(r.c)).slice(0, 5), r.c.hora || '—', nombreParaMostrar(r.c),
          CLASES_TRAZA[r.clase].label + (r.ordenIncierto ? ' *' : ''),
          r.c.concepto || '',
          `${r.impacto > 0 ? '+' : '−'}${fmt(Math.abs(r.impacto))}`,
          r.saldo === null ? '—' : fmt(r.saldo),
        ],
      }
      if (r.clase === 'origen') fila.tono = 'positivo'
      else if (d && r.c.id === d.c.id) fila.tono = 'atencion'
      return fila
    }),
    nota: t.renglones.some(r => r.ordenIncierto) ? '* Del mismo día y sin hora: el orden entre ellos puede no ser el real.' : '',
  }))

  // ── Entre tus cuentas: de dónde vino y adónde fue ──
  const propias = t.renglones.filter(r => r.clase === 'entradaPropia' || r.clase === 'salidaPropia')
  if (propias.length) {
    bloques.push(seccion('Entre tus cuentas', { nota: 'Plata que se mueve entre cuentas tuyas: no es ingreso ganado ni consumo.' }))
    bloques.push(tabla({
      columnas: [
        { label: 'Fecha', peso: 1.1 },
        { label: 'Sentido', peso: 1.6 },
        { label: 'Otra cuenta', peso: 4.6 },
        { label: 'Importe', peso: 2, align: 'right' },
      ],
      filas: propias.map(r => {
        const dir = direccionDelRenglon(r)
        return [dia(fechaReal(r.c)).slice(0, 5), dir.sentido === 'desde' ? 'Vino desde' : 'Fue hacia',
                dir.cuenta || 'una cuenta tuya (sin dato)',
                `${r.impacto > 0 ? '+' : '−'}${fmt(Math.abs(r.impacto))}`]
      }),
    }))
  }

  // ── Cambios de moneda: las dos puntas, cada una en SU moneda ──
  const cambios = t.renglones.filter(r => r.clase === 'cambio')
  if (cambios.length) {
    bloques.push(seccion('Cambios de moneda', { nota: 'Cada lado en su moneda, tal como se registró: no se suman entre sí.' }))
    bloques.push(tabla({
      columnas: [
        { label: 'Fecha', peso: 1.1 },
        { label: 'Salió', peso: 2.2, align: 'right' },
        { label: 'Entró', peso: 2.2, align: 'right' },
        { label: 'Tipo de cambio registrado', peso: 2.8 },
        { label: 'Otra cuenta', peso: 2.4 },
      ],
      filas: cambios.map(r => {
        const om = r.otraMoneda
        const otra = om?.monto ? formatMonto(om.monto, om.moneda) : 'sin dato'
        const aca = fmt(Math.abs(r.impacto))
        const dir = direccionDelRenglon(r)
        return [dia(fechaReal(r.c)).slice(0, 5), r.impacto < 0 ? aca : otra, r.impacto < 0 ? otra : aca,
                tasaTexto(om), dir?.cuenta ? `${dir.sentido === 'desde' ? 'desde' : 'hacia'} ${dir.cuenta}` : 'sin dato']
      }),
    }))
  }

  bloques.push(nota('En la cuenta la plata se mezcla: este informe describe cómo cambió el saldo, '
    + 'no qué se pagó con cada peso del ingreso. Los cambios de moneda muestran la otra moneda tal como se registró, sin sumarla.'))

  return informe({
    modulo: 'Finanzas', seccion: 'Seguir la plata', titulo: 'Trazabilidad de fondos',
    periodo: `${dia(fechaReal(origen))} a ${d ? dia(fechaReal(d.c)) : hasta?.tipo === 'fecha' ? dia(hasta.fecha) : 'hoy'}`,
    periodoDetalle: `Desde el ingreso hasta ${hastaTexto}`,
    generado: fechaAR(hoy), generadoISO: hoy, hogar,
    filtros: [
      { label: 'Cuenta', valor: `${t.cuenta.nombre}${t.moneda !== 'ARS' ? ` (${t.moneda})` : ''}` },
      { label: 'Hasta', valor: hastaTexto },
    ],
    bloques,
  })
}
