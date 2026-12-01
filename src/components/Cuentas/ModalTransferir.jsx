// src/components/Cuentas/ModalTransferir.jsx
// Modal para hacer movimientos rápidos entre cuentas del hogar.
// Genera una transferencia interna que ajusta saldos y queda en el historial.

import { useEffect, useState, useMemo } from 'react'
import { useAuth }    from '../../context/AuthContext'
import { useHogar }   from '../../context/HogarContext'
import { useCuentas } from '../../context/CuentasContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { guardarComprobante } from '../../services/comprobantesService'
import { formatMonto } from '../../utils/dinero'
import { fechaRelativa } from '../../utils/detectores'
import { bolsaUsable } from '../../utils/adelantos' // v2.359.0
import { monedasDe, esBimonetaria } from '../../utils/bimonetaria' // v2.730.0
import ElegirMoneda from '../UI/ElegirMonedaCuenta' // v2.731.0: compartido
import { puedeCambiarEnLaCuenta, patasDeCambioEnCuenta } from '../../utils/cambioEnCuenta' // v2.930.0
import SelectorCuenta from './SelectorCuenta'
import ChipsFecha     from '../UI/ChipsFecha'
import SelectorMesImputacion, { aplicarImputacion } from '../UI/SelectorMesImputacion' // v2.970.0
import AvisoControlCuenta from '../UI/AvisoControlCuenta' // v2.980.0: ⚠️ antes del último ✅ Revisado hasta acá
import Autocomplete   from '../UI/Autocomplete'   // v2.321.0: a quién le vendés

// v2.319.0: `modoVentaDolares` es el espejo de la compra. Comprar es
// pesos → dólares; vender es dólares → pesos, y los pesos pueden caer en
// cualquier cuenta, incluida la de efectivo.
export default function ModalTransferir({ onClose, cuentaOrigenDefault = null, cuentaDestinoDefault = null, modoCompraDolares = false, modoVentaDolares = false,
  // v2.824.0: la venta sirve para cualquier moneda extranjera (EUR, BRL…), no
  // solo dólares: salen los euros, entran los pesos donde digas.
  monedaVenta = 'USD',
  // v2.920.0: arrancar en un día (el 🔄 de la banda de un día en el detalle de la cuenta)
  fechaInicial = '' }) {
  const nombreVenta = monedaVenta === 'USD' ? 'dólares' : monedaVenta === 'EUR' ? 'euros' : monedaVenta
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const { cuentas, aplicarComprobante, recargar, editar: editarCuenta } = useCuentas()
  const dir = useDirectorio()
  // v2.359.0: ¿hay plata de un mes que todavía no llegó?
  const bolsa = useMemo(() => bolsaUsable(dir?.comprobantes || []), [dir?.comprobantes])

  const [origen,    setOrigen   ] = useState(cuentaOrigenDefault)
  const [destino,   setDestino  ] = useState(cuentaDestinoDefault)
  const [monto,        setMonto       ] = useState('')
  // v2.734.0: con dólares en el origen, "Hacia" muestra solo las cuentas que
  // hoy los reciben. Ver todas es la salida para cambiar de moneda a propósito.
  const [verTodasDestino, setVerTodasDestino] = useState(!!cuentaDestinoDefault) // un destino que ya viene elegido no se esconde
  const [montoDestino, setMontoDestino] = useState('')
  const [precioDolar,  setPrecioDolar ] = useState('') // en compra y venta de dólares
  // Los dos modos comparten casi todo: cambio de moneda con un precio pactado
  const modoUsd = modoCompraDolares || modoVentaDolares
  // v2.321.0: quién te compró los dólares. En una venta la plata no aparece
  // sola: la pone alguien, y ese alguien es un dato que después se busca
  // ("¿cuánto le vendí a mamá este año?"). Antes solo sobrevivía si lo
  // escribías a mano en el concepto, donde no se puede sumar ni filtrar.
  const [contraparte, setContraparte] = useState('')
  const [fecha,     setFecha    ] = useState(fechaInicial || fechaRelativa(0))
  const [hora,      setHora     ] = useState(new Date().toTimeString().slice(0, 5))
  const [concepto,  setConcepto ] = useState('')
  // v2.970.0: ¿de qué mes es esta plata? (null = el de la fecha). Solo cambia el
  // mes del movimiento: los saldos se mueven igual hoy.
  const [mesImputado, setMesImputado] = useState(null)
  const [saving,    setSaving   ] = useState(false)
  const [error,     setError    ] = useState(null)
  // v2.397.0: ¿la retención de IIBB de esta transferencia es plata del adelanto?
  const [retencionAlAdelanto, setRetencionAlAdelanto] = useState(false)

  const miembros = hogar?.miembrosInfo ? Object.values(hogar.miembrosInfo) : []
  const cuentaOrigen  = useMemo(() => cuentas.find(c => c.id === origen),  [cuentas, origen])
  const cuentaDestino = useMemo(() => cuentas.find(c => c.id === destino), [cuentas, destino])
  // v2.397.0: ¿esta transferencia va a disparar una retención de IIBB? Se
  // calcula igual que en comprobantesService, para poder avisarlo ANTES. Hasta
  // ahora la retención aparecía después, de sorpresa, en el historial.

  const propietarioOrigen  = miembros.find(m => m.uid === cuentaOrigen?.propietario)
  const propietarioDestino = miembros.find(m => m.uid === cuentaDestino?.propietario)
  const esEntreMiembros = propietarioOrigen && propietarioDestino &&
                          propietarioOrigen.uid !== propietarioDestino.uid
  // ─── v2.730.0: CUENTAS CON PESOS Y DÓLARES ───
  // De una bimonetaria se elige en qué moneda SALE; en una bimonetaria, la
  // plata ENTRA en la misma moneda si la cuenta la maneja (20 dólares entran
  // como 20 dólares, sin preguntar a cuánto se cambiaron). Solo si el destino
  // no tiene esa moneda hay cambio.
  const [monedaSale, setMonedaSale] = useState(modoVentaDolares ? monedaVenta : null)
  const [monedaEntra, setMonedaEntra] = useState(null)
  const [marcandoMoneda, setMarcandoMoneda] = useState(false) // v2.733.0
  const monedaOrigen = cuentaOrigen && monedaSale && monedasDe(cuentaOrigen).includes(monedaSale)
    ? monedaSale
    // v2.930.0: comprando dólares, de una cuenta con pesos salen pesos
    : modoCompraDolares && cuentaOrigen && monedasDe(cuentaOrigen).includes('ARS') ? 'ARS'
    : (cuentaOrigen?.moneda || 'ARS')
  // En una venta entran PESOS, aunque la cuenta destino también guarde esa moneda
  const monedaDestino = !cuentaDestino ? 'ARS'
    : modoVentaDolares && monedasDe(cuentaDestino).includes('ARS') ? 'ARS'
    : monedaEntra && monedasDe(cuentaDestino).includes(monedaEntra) ? monedaEntra
    // v2.930.0: comprando dólares, a una cuenta que los guarda entran dólares
    : modoCompraDolares && monedasDe(cuentaDestino).includes('USD') ? 'USD'
    : monedasDe(cuentaDestino).includes(monedaOrigen) ? monedaOrigen
    : (cuentaDestino.moneda || 'ARS')
  const saldoOrigen = !cuentaOrigen ? 0
    : monedaOrigen === (cuentaOrigen.moneda || 'ARS') ? (Number(cuentaOrigen.saldoActual) || 0)
    : (Number(cuentaOrigen.saldosExtra?.[monedaOrigen]) || 0)
  const hayConversion = cuentaOrigen && cuentaDestino && monedaOrigen !== monedaDestino
  // v2.930.0: 💱 la misma cuenta, con otra moneda de entrada = cambio adentro de la cuenta
  const mismaCuenta = !!origen && origen === destino
  const cambioEnLaCuenta = mismaCuenta && puedeCambiarEnLaCuenta(cuentaOrigen, monedaOrigen, monedaDestino)
  // v2.397.0: la retención de IIBB, avisada ANTES (misma regla que comprobantesService).
  // v2.733.0: sobre lo que ENTRA y solo si entran pesos — con dólares no hay.
  const retencion = (() => {
    const pct = Number(cuentaDestino?.porcentajeIIBB) || 0
    if (cambioEnLaCuenta) return null   // v2.930.0: cambiar moneda adentro de la cuenta no es una transferencia entrante
    if (!cuentaDestino?.retieneIngresosBrutos || pct <= 0 || monedaDestino !== 'ARS') return null
    const base = hayConversion ? (Number(montoDestino) || 0) : (Number(monto) || 0)
    if (base <= 0) return { pct, monto: 0 }
    return { pct, monto: Math.round(base * pct) / 100 }
  })()
  const tipoCambio = (hayConversion && Number(monto) > 0 && Number(montoDestino) > 0)
    ? Number(monto) / Number(montoDestino)
    : null

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])
  // Fix mobile: bloquear el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])


  const handleSwap = () => {
    setOrigen(destino)
    setDestino(origen)
  }

  const handleSave = async () => {
    if (!origen)  { setError('Elegí la cuenta de origen'); return }
    if (!destino) { setError('Elegí la cuenta de destino'); return }
    if (origen === destino && !cambioEnLaCuenta) { setError('La cuenta origen y destino no pueden ser la misma'); return }
    const m = Number(monto)
    if (!m || m <= 0) { setError('Ingresá un monto válido'); return }
    if (!fecha) { setError('Elegí una fecha'); return }
    if (hayConversion && (!Number(montoDestino) || Number(montoDestino) <= 0)) {
      setError(`Ingresá cuántos ${monedaDestino} recibiste en la cuenta destino`); return
    }

    setSaving(true)
    setError(null)
    // ─── v2.930.0: 💱 CAMBIO SIN SALIR DE LA CUENTA → dos patas atadas ───
    if (cambioEnLaCuenta) {
      try {
        const patas = patasDeCambioEnCuenta({
          cuenta: cuentaOrigen, fecha, hora, concepto: concepto.trim(),
          sale: { moneda: monedaOrigen, monto: m }, entra: { moneda: monedaDestino, monto: Number(montoDestino) },
          emisor: propietarioOrigen?.nombre || '', precioDolar, venta: modoVentaDolares,
          contraparte: modoVentaDolares && contraparte.trim() ? contraparte.trim() : null,
        })
          .map(p => aplicarImputacion(p, mesImputado, { traspaso: true, fecha }))
        for (const p of patas) await guardarComprobante(p, hogar.id, user)
        try {
          for (const p of patas) await aplicarComprobante(p)
          await recargar()
        } catch (errRefresh) { console.warn('Guardado OK, falló el refresco (se actualiza solo):', errRefresh) }
        onClose()
      } catch (err) {
        console.error(err)
        setError('Error al guardar')
        setSaving(false)
      }
      return
    }
    try {
      const dataComp = aplicarImputacion({
        tipo:       'transferencia_enviada',
        plataforma: esEntreMiembros ? 'Entre miembros' : 'Entre cuentas',
        monto:      m,
        moneda:     monedaOrigen,   // v2.730.0: la que eligió si la cuenta tiene dos
        fecha,
        hora,
        emisor:     propietarioOrigen?.nombre || '',
        // En la venta, quien recibe los dólares es el comprador — no vos
        receptor:   (modoVentaDolares && contraparte.trim())
          ? contraparte.trim()
          : (propietarioDestino?.nombre || ''),
        contraparte: modoVentaDolares && contraparte.trim() ? contraparte.trim() : null,
        categoria:  'transferencia',
        concepto:   concepto || (modoVentaDolares
          ? `Venta de ${Number(monto)} ${monedaOrigen}${contraparte.trim() ? ` a ${contraparte.trim()}` : ''} a $${Number(precioDolar || 0).toFixed(2)} = $${Number(montoDestino).toLocaleString('es-AR')}`
          : hayConversion
          ? `Compra de ${monedaDestino}: ${Number(montoDestino)} ${monedaDestino} a ${tipoCambio ? '$' + tipoCambio.toFixed(2) + '/' + monedaDestino : 'cambio s/d'}${modoCompraDolares && Number(precioDolar) > 0 ? ` (precio pactado $${Number(precioDolar).toFixed(2)})` : ''}`
          : esEntreMiembros
          ? `Transferencia a ${propietarioDestino?.nombre || 'otro miembro'}`
          : `Movimiento entre cuentas propias`),
        monto_destino: hayConversion ? Number(montoDestino) : null,
        moneda_destino: hayConversion ? monedaDestino : null,
        tipo_cambio: tipoCambio,
        // v2.319.0: el precio que pactaste, aparte del efectivo que resultó
        precio_dolar: modoUsd && Number(precioDolar) > 0 ? Number(precioDolar) : null,
        venta_dolares: modoVentaDolares || null,
        cuenta_origen_id:  origen,
        cuenta_destino_id: destino,
        interna: true, // siempre interna
        // v2.397.0: la transferencia NO se imputa —mover plata de bolsillo no
        // la gasta—, pero la retención que dispara sí es un gasto de esa plata.
        // Este campo se lo dice al servicio y no se guarda en el movimiento.
        imputar_retencion_a: (retencionAlAdelanto && bolsa?.mes) ? bolsa.mes : null,
      }, mesImputado, { traspaso: true, fecha })
      // 1) Guardar (esto es lo único que puede fallar de verdad)
      await guardarComprobante(dataComp, hogar.id, user)

      // 2) Refrescar datos: si algo de esto falla NO es un error de guardado
      //    (el movimiento ya está en la base) — la app se refresca sola después
      try {
        if (dir?.recargar) await dir.recargar()
        await aplicarComprobante(dataComp)
        await recargar()
      } catch (errRefresh) {
        console.warn('Guardado OK, falló el refresco (se actualiza solo):', errRefresh)
      }
      onClose()
    } catch (err) {
      console.error(err)
      setError('Error al guardar')
      setSaving(false)
    }
  }

  // v3.6.1: también con PESOS. Saliendo pesos, una cuenta que solo tiene
  // dólares no es un destino (eso es comprar dólares, que tiene su pantalla):
  // estaba filtrado solo cuando salían dólares.
  const soloMismaMoneda = !verTodasDestino && !!monedaOrigen

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
         style={{ background: 'rgba(0,0,0,0.45)' }}
         onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-xl animate-slide-up overflow-y-auto"
           style={{ maxHeight: '90dvh' }}>
        <div className="p-5 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="text-xl">{modoVentaDolares ? '💸' : modoCompraDolares ? '💵' : '🔄'}</span>
            <h3 className="text-titulo font-semibold text-gray-900">
              {modoVentaDolares ? `Venta de ${nombreVenta}` : modoCompraDolares ? 'Compra de dólares' : 'Transferir entre cuentas'}
            </h3>
          </div>
          <p className="text-aux text-gray-500 mt-0.5">
            {modoVentaDolares
              ? `Salen los ${nombreVenta} de esta cuenta y entran los pesos donde vos digas — una cuenta o el efectivo`
              : modoCompraDolares
              ? 'Sale en pesos de la cuenta origen y entra en dólares a la cuenta destino'
              : 'Movimientos internos del hogar (no afectan el balance neto)'}
          </p>
        </div>

        <div className="p-5 space-y-4">
          {/* Cuenta origen */}
          <SelectorCuenta
            porPersona
            label="Desde"
            value={origen}
            onChange={(id) => { setOrigen(id); setMonedaSale(null) }}
            placeholder={modoVentaDolares ? `— ¿De qué cuenta salen los ${nombreVenta}? —` : modoCompraDolares ? '— ¿Desde qué cuenta comprás? —' : '— Elegí cuenta origen —'}
            filtro={modoVentaDolares ? ((c) => monedasDe(c).includes(monedaVenta) && c.tipo !== 'tarjeta_credito')
              : modoCompraDolares ? ((c) => c.permiteCompraDolares && c.tipo !== 'tarjeta_credito')
              : ((c) => c.tipo !== 'tarjeta_credito')}
          />
          {cuentaOrigen && esBimonetaria(cuentaOrigen) && (
            <ElegirMoneda titulo="¿En qué moneda sale?" monedas={monedasDe(cuentaOrigen)}
                          valor={monedaOrigen} onElegir={setMonedaSale} cuenta={cuentaOrigen} className="-mt-2" />
          )}
          {cuentaOrigen && (
            <div className="-mt-2 px-3 py-2 bg-gray-50 rounded-lg flex items-center justify-between">
              <span className="text-aux text-gray-500">Saldo disponible</span>
              <span className="text-aux font-semibold text-gray-700">
                {formatMonto(saldoOrigen, monedaOrigen)}
              </span>
            </div>
          )}

          {/* Swap button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSwap}
              disabled={!origen || !destino}
              className="w-9 h-9 bg-brand-100 hover:bg-brand-200 disabled:bg-gray-100 disabled:text-gray-400 rounded-full flex items-center justify-center text-brand-600 transition-colors"
              title="Invertir"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
            </button>
          </div>

          {/* Cuenta destino */}
          <SelectorCuenta
            porPersona
            label="Hacia"
            value={destino}
            onChange={(id) => { setDestino(id); setMonedaEntra(null) }}
            placeholder={modoVentaDolares ? '— ¿Dónde entran los pesos? —' : modoCompraDolares ? '— ¿A qué cuenta en dólares? —' : '— Elegí cuenta destino —'}
            filtro={modoVentaDolares ? ((c) => monedasDe(c).includes('ARS') && c.tipo !== 'tarjeta_credito')
              : modoCompraDolares ? ((c) => monedasDe(c).includes('USD') && c.tipo !== 'tarjeta_credito')
              : soloMismaMoneda ? ((c) => c.tipo !== 'tarjeta_credito' && monedasDe(c).includes(monedaOrigen))
              : ((c) => c.tipo !== 'tarjeta_credito')}
          />
          {!modoVentaDolares && !modoCompraDolares && monedaOrigen && (
            <button type="button" data-ver-todas-destino
                    onClick={() => { setVerTodasDestino(v => !v); setDestino(''); setMonedaEntra(null) }}
                    className="-mt-2 px-2.5 py-2 rounded-full text-aux font-semibold bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100 transition-colors">
              {soloMismaMoneda
                ? `Solo cuentas que reciben ${monedaOrigen === 'ARS' ? 'pesos' : monedaOrigen} · Ver todas`
                : `Mostrando todas (con cambio de moneda) · Solo ${monedaOrigen === 'ARS' ? 'pesos' : monedaOrigen}`}
            </button>
          )}
          {/* v2.930.0: 💱 comprar y dejarlos ahí nomás: un toque */}
          {(modoCompraDolares || modoVentaDolares) && cuentaOrigen && destino !== origen && (() => {
            const otra = modoCompraDolares ? 'USD' : 'ARS'
            const tiene = monedasDe(cuentaOrigen).includes(otra)
            return (
              <button type="button" data-misma-cuenta disabled={marcandoMoneda}
                      onClick={async () => {
                        if (!tiene) {
                          setMarcandoMoneda(true)
                          try {
                            await editarCuenta(cuentaOrigen.id, {
                              monedasExtra: [...new Set([...(cuentaOrigen.monedasExtra || []), otra])],
                            })
                          } catch (e) {
                            console.error(e); setError('No pude agregarle la moneda a la cuenta. Probá de nuevo.')
                            setMarcandoMoneda(false); return
                          }
                          setMarcandoMoneda(false)
                        }
                        setDestino(origen); setMonedaEntra(otra)
                      }}
                      className="-mt-2 w-full text-left px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 hover:border-emerald-400 transition-colors disabled:opacity-60">
                <span className="block text-aux font-semibold text-emerald-800">
                  💱 {modoCompraDolares ? 'Dejarlos' : 'Que los pesos queden'} en esta misma cuenta ({cuentaOrigen.nombre})
                </span>
                <span className="block text-nota text-gray-600">
                  {tiene
                    ? (modoCompraDolares ? 'Salen pesos y entran dólares en la misma cuenta, cada uno en su saldo.'
                                         : 'Salen los dólares y entran pesos en la misma cuenta.')
                    : `La cuenta pasa a guardar también ${otra === 'USD' ? 'dólares' : 'pesos'}, con su propio saldo.`}
                </span>
              </button>
            )
          })()}
          {cuentaDestino && esBimonetaria(cuentaDestino) && (
            <ElegirMoneda titulo="¿En qué moneda entra?" monedas={monedasDe(cuentaDestino)}
                          valor={monedaDestino} onElegir={setMonedaEntra} cuenta={cuentaDestino} className="-mt-2" />
          )}

          {esEntreMiembros && (
            <div className="p-2.5 bg-purple-50 border border-purple-100 rounded-lg text-aux text-purple-700 flex items-center gap-1.5">
              👥 <span>Transferencia entre miembros: <strong>{propietarioOrigen?.nombre?.split(' ')[0]}</strong> → <strong>{propietarioDestino?.nombre?.split(' ')[0]}</strong></span>
            </div>
          )}

          {mismaCuenta && !cambioEnLaCuenta && (
            <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-700" data-misma-cuenta-error>
              ⚠️ {esBimonetaria(cuentaOrigen)
                ? 'Para dejarlo en la misma cuenta, elegí otra moneda de entrada.'
                : 'La cuenta origen y destino deben ser diferentes'}
            </div>
          )}
          {cambioEnLaCuenta && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-lg text-aux text-emerald-800" data-cambio-en-la-cuenta>
              💱 Cambio adentro de <strong>{cuentaOrigen?.nombre}</strong>: salen {monedaOrigen === 'ARS' ? 'pesos' : monedaOrigen} y
              entran {monedaDestino === 'USD' ? 'dólares' : monedaDestino === 'ARS' ? 'pesos' : monedaDestino}, cada uno en su saldo.
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">Monto</label>
              {/* v2.86.0: enviar todo el saldo, como en las billeteras */}
              {cuentaOrigen && saldoOrigen > 0 && (
                <button type="button"
                        onClick={() => setMonto(String(Math.round(saldoOrigen * 100) / 100))}
                        className="px-2.5 py-2 rounded-full text-aux font-semibold bg-brand-50 text-brand-700 border border-brand-200 hover:bg-brand-100 transition-colors">
                  💰 Enviar todo ({formatMonto(saldoOrigen, monedaOrigen)})
                </button>
              )}
            </div>
            <input type="number" step="0.01" min="0" className="input text-xl font-semibold"
                   value={monto} onChange={(e) => setMonto(e.target.value)}
                   placeholder="0.00" inputMode="decimal" />
            {cuentaOrigen && monto && Number(monto) > saldoOrigen && cuentaOrigen.tipo !== 'tarjeta_credito' && (
              <p className="text-aux text-amber-600 mt-1">
                ⚠️ El monto excede el saldo disponible
              </p>
            )}
          </div>

          {hayConversion && (
            <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl space-y-2">
              <p className="text-aux font-medium text-emerald-700">
                💱 Cambio de moneda: {monedaOrigen} → {monedaDestino}
              </p>

              {/* ─── v2.733.0: ¿O NO HAY CAMBIO? ───
                  "Quiero pasar los dólares a una billetera que también tiene
                  dólares y me pide cuántos pesos recibí." La billetera guarda
                  dólares, pero en la app estaba cargada solo en pesos. En vez de
                  mandar a Editar cuenta a buscar la opción, se marca desde acá:
                  la cuenta pasa a tener pesos y dólares y el cambio desaparece. */}
              {!modoUsd && monedaOrigen !== 'ARS' && monedaDestino === 'ARS'
               && cuentaDestino?.tipo !== 'efectivo' && (
                <button type="button" disabled={marcandoMoneda}
                        onClick={async () => {
                          setMarcandoMoneda(true)
                          try {
                            await editarCuenta(cuentaDestino.id, {
                              monedasExtra: [...new Set([...(cuentaDestino.monedasExtra || []), monedaOrigen])],
                            })
                            setMonedaEntra(monedaOrigen)
                          } catch (e) {
                            console.error(e)
                            setError('No pude marcar la cuenta. Probá de nuevo.')
                          } finally { setMarcandoMoneda(false) }
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-white border border-emerald-200 hover:border-emerald-400 transition-colors disabled:opacity-60">
                  <span className="block text-aux font-semibold text-emerald-800">
                    💵 {cuentaDestino?.nombre} también guarda {monedaOrigen === 'USD' ? 'dólares' : monedaOrigen}
                  </span>
                  <span className="block text-nota text-gray-600">
                    Marcarla así: los {monedaOrigen === 'USD' ? 'dólares' : monedaOrigen} entran tal cual, sin cambio, con su propio saldo.
                  </span>
                </button>
              )}

              {/* v2.319.0: en la VENTA el precio multiplica en vez de dividir —
                  sabés cuántos dólares vendés y a cuánto, y los pesos son el
                  resultado. Se autocompleta y podés corregirlo si el que llegó
                  fue otro (retenciones, comisión del banco). */}
              {modoVentaDolares && (
                <div>
                  <label className="label">¿A qué precio vendés cada {monedaOrigen}?</label>
                  <input type="number" step="0.01" min="0" className="input font-semibold"
                         value={precioDolar}
                         onChange={(e) => {
                           const v = e.target.value
                           setPrecioDolar(v)
                           if (Number(v) > 0 && Number(monto) > 0) {
                             setMontoDestino((Number(monto) * Number(v)).toFixed(2))
                           }
                         }}
                         placeholder="Ej: 1450.00" inputMode="decimal" />
                  {Number(precioDolar) > 0 && Number(monto) > 0 && (
                    <p className="text-aux text-emerald-700 mt-1">
                      💡 Vendiendo <strong>{formatMonto(Number(monto), monedaOrigen)}</strong> a
                      ${Number(precioDolar).toLocaleString('es-AR')} deberías recibir aprox.{' '}
                      <strong>${(Number(monto) * Number(precioDolar)).toLocaleString('es-AR', { maximumFractionDigits: 2 })}</strong>
                    </p>
                  )}
                </div>
              )}

              {modoCompraDolares && (
                <div>
                  <label className="label">Precio del dólar (al momento de la compra)</label>
                  <input type="number" step="0.01" min="0" className="input font-semibold"
                         value={precioDolar}
                         onChange={(e) => {
                           const v = e.target.value
                           setPrecioDolar(v)
                           // Recomendar USD a recibir: monto / precio
                           if (Number(v) > 0 && Number(monto) > 0) {
                             setMontoDestino((Number(monto) / Number(v)).toFixed(2))
                           }
                         }}
                         placeholder="Ej: 1450.00" inputMode="decimal" />
                  {Number(precioDolar) > 0 && Number(monto) > 0 && (
                    <p className="text-aux text-emerald-700 mt-1">
                      💡 Con {monedaOrigen === 'ARS' ? '$' : ''}{Number(monto).toLocaleString('es-AR')} a ${Number(precioDolar).toLocaleString('es-AR')} deberías recibir aprox. <strong>US$ {(Number(monto) / Number(precioDolar)).toFixed(2)}</strong>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="label">
                  ¿Cuántos {monedaDestino} {modoUsd ? 'recibiste finalmente' : 'recibiste'}?
                </label>
                <input type="number" step="0.01" min="0" className="input font-semibold"
                       value={montoDestino} onChange={(e) => setMontoDestino(e.target.value)}
                       placeholder="0.00" inputMode="decimal" />
              </div>

              {/* v2.321.0: la contraparte. Va acá, junto al precio, porque son
                  las dos cosas que definen la venta: a cuánto y a quién. */}
              {modoVentaDolares && (
                <div>
                  <label className="label">¿Quién te compró? (opcional)</label>
                  <Autocomplete value={contraparte} onChange={setContraparte}
                                suggestions={dir?.contactos || []}
                                placeholder="Ej: Mamá, Juan, la cueva de siempre…" />
                  <p className="text-aux text-gray-500 mt-1 leading-relaxed">
                    Los {nombreVenta} se los llevó esa persona y los pesos los puso ella. Guardarlo acá
                    deja el movimiento completo: después podés ver a quién le vendiste y cuánto.
                  </p>
                </div>
              )}

              {/* La cuenta de la venta: qué esperabas y qué llegó de verdad */}
              {modoVentaDolares && Number(precioDolar) > 0 && Number(monto) > 0 && Number(montoDestino) > 0 && (() => {
                const teoricos  = Number(monto) * Number(precioDolar)
                const recibidos = Number(montoDestino)
                const dif       = teoricos - recibidos
                const pct       = teoricos > 0 ? (dif / teoricos) * 100 : 0
                const tcEfectivo = Number(monto) > 0 ? recibidos / Number(monto) : 0
                if (Math.abs(dif) < 0.5) return (
                  <p className="text-aux text-emerald-700">✅ Cobraste exactamente lo pactado, sin descuentos</p>
                )
                return (
                  <div className={`p-2 rounded-lg text-aux space-y-0.5 ${dif > 0 ? 'bg-amber-100/70 text-amber-800' : 'bg-emerald-100/70 text-emerald-800'}`}>
                    {dif > 0 ? (
                      <p>📉 Cobraste <strong>${dif.toLocaleString('es-AR', { maximumFractionDigits: 2 })} menos</strong> de
                         lo pactado ({pct.toFixed(1)}%) — retenciones o comisión</p>
                    ) : (
                      <p>📈 Cobraste ${Math.abs(dif).toLocaleString('es-AR', { maximumFractionDigits: 2 })} más de lo pactado</p>
                    )}
                    <p>Precio efectivo: <strong>${tcEfectivo.toFixed(2)} / {monedaOrigen}</strong></p>
                  </div>
                )
              })()}

              {modoCompraDolares && Number(precioDolar) > 0 && Number(monto) > 0 && Number(montoDestino) > 0 && (() => {
                const teoricos  = Number(monto) / Number(precioDolar)
                const recibidos = Number(montoDestino)
                const difUsd    = teoricos - recibidos
                const difPesos  = difUsd * Number(precioDolar)
                const pct       = teoricos > 0 ? (difUsd / teoricos) * 100 : 0
                const tcEfectivo = recibidos > 0 ? Number(monto) / recibidos : 0
                if (Math.abs(difUsd) < 0.005) return (
                  <p className="text-aux text-emerald-700">✅ Recibiste exactamente lo esperado, sin costos ocultos</p>
                )
                return (
                  <div className={`p-2 rounded-lg text-aux space-y-0.5 ${difUsd > 0 ? 'bg-amber-100/70 text-amber-800' : 'bg-emerald-100/70 text-emerald-800'}`}>
                    {difUsd > 0 ? (
                      <>
                        <p>📉 Recibiste <strong>US$ {difUsd.toFixed(2)} menos</strong> que lo teórico ({pct.toFixed(1)}%)</p>
                        <p>Costo implícito (impuestos/comisión): <strong>${difPesos.toLocaleString('es-AR', { maximumFractionDigits: 0 })}</strong></p>
                      </>
                    ) : (
                      <p>📈 Recibiste US$ {Math.abs(difUsd).toFixed(2)} más que lo teórico</p>
                    )}
                    <p>Tipo de cambio efectivo: <strong>${tcEfectivo.toFixed(2)} / USD</strong></p>
                  </div>
                )
              })()}

              {!modoUsd && tipoCambio && (
                <p className="text-aux text-emerald-600">
                  Tipo de cambio: <strong>${tipoCambio.toFixed(2)} / {monedaDestino}</strong> (se guarda en el concepto)
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
            <ChipsFecha value={fecha} onChange={setFecha} required />
            <div>
              <label className="label">Hora</label>
              <input type="time" className="input" value={hora}
                     onChange={(e) => setHora(e.target.value)} />
            </div>
          </div>

          <SelectorMesImputacion valor={mesImputado} onCambio={setMesImputado}
                                 fecha={fecha} traspaso />
          <AvisoControlCuenta cuentaIds={[origen, destino]} fecha={fecha} hora={hora} />

          <div>
            <label className="label">Concepto (opcional)</label>
            <input type="text" className="input" value={concepto}
                   onChange={(e) => setConcepto(e.target.value)}
                   placeholder="Ej: para pagar la luz, plata del finde..." />
          </div>

          {error && (
            <div className="p-2.5 bg-rose-50 border border-rose-100 rounded-lg text-aux text-rose-600">{error}</div>
          )}

          {/* v2.359.0: la duda razonable del adelanto.
              Si tenés plata de un mes que todavía no llegó, mover esa plata de
              una cuenta a otra NO la gasta: una transferencia interna es plata
              que cambia de bolsillo, no plata que se va. El adelanto se
              descuenta recién cuando pagás algo con él, y ahí sí la app te
              pregunta cuánto sale de ahí.
              Se dice acá porque es justo donde aparece la duda, y porque no
              hay nada que elegir: no hay opción que agregar, hay una cuenta que
              explicar. */}
          {bolsa && (
            <div className="p-2.5 bg-violet-50 border border-violet-200 rounded-lg">
              <p className="text-aux font-semibold text-violet-900">
                💵 Tenés {formatMonto(bolsa.disponible)} de adelanto de <span className="capitalize">{bolsa.label}</span>
              </p>
              <p className="text-nota text-violet-800/80 leading-relaxed mt-0.5">
                Pasarlo de una cuenta a otra <strong>no lo gasta</strong>: sigue estando entero, solo que
                en otro bolsillo. Se descuenta cuando pagues algo con él — y ahí la app te va a
                preguntar cuánto de ese pago sale del adelanto.
              </p>
            </div>
          )}

          {/* ─── v2.397.0: LA RETENCIÓN, ANTES DE QUE PASE ───
              La cuenta destino retiene IIBB por cada transferencia que entra,
              así que esta transferencia va a generar un gasto. Antes eso
              aparecía después, de sorpresa, en el historial.

              Y con eso a la vista aparece la pregunta que no se puede adivinar:
              si la plata que estás moviendo es de un adelanto, la retención es
              un gasto de ESE mes, no de este. La transferencia en sí sigue sin
              imputarse —cambiar de bolsillo no gasta— pero el impuesto sí. */}
          {retencion && (
            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg">
              <p className="text-aux font-semibold text-amber-900">
                🧾 Te van a retener IIBB
                {retencion.monto > 0 && <> · {formatMonto(retencion.monto)}</>}
              </p>
              <p className="text-nota text-amber-800/80 leading-relaxed mt-0.5">
                {cuentaDestino?.nombre} retiene el {retencion.pct}% de cada transferencia que
                entra. Se registra sola como un gasto de impuestos.
              </p>

              {bolsa && (
                <label className="flex items-start gap-2 mt-2 pt-2 border-t border-amber-200 cursor-pointer">
                  <input type="checkbox" checked={retencionAlAdelanto}
                         onChange={(e) => setRetencionAlAdelanto(e.target.checked)}
                         className="accent-violet-600 mt-0.5 flex-shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-aux font-medium text-amber-900">
                      Esta plata es del adelanto de <span className="capitalize">{bolsa.label}</span>
                    </span>
                    <span className="block text-nota text-amber-800/80 leading-relaxed mt-0.5">
                      Entonces la retención es un gasto de <span className="capitalize">{bolsa.label}</span>,
                      no de este mes: se imputa allá sola y no te ensucia el mes en curso. La
                      transferencia sigue sin imputarse — mover la plata no la gasta.
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="p-2.5 bg-blue-50 border border-blue-100 rounded-lg text-aux text-blue-700">
            💡 Esto va a crear una transferencia interna en el historial: resta del origen y suma al destino.
          </div>
        </div>

        <div className="flex items-center gap-2 p-5 border-t border-gray-100">
          <button onClick={onClose} disabled={saving} className="btn-secondary flex-1 justify-center">
            Cancelar
          </button>
          <button onClick={handleSave} disabled={saving} className="btn-primary flex-1 justify-center">
            {saving ? 'Guardando...' : '💸 Transferir'}
          </button>
        </div>
      </div>
    </div>
  )
}
