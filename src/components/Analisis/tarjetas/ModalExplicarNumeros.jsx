// src/components/Analisis/tarjetas/ModalExplicarNumeros.jsx
//
// v2.457.0: el modal que explica de dónde sale cada número del resumen.
// Salió de TarjetasSuite.jsx.
import ModalBase from '../../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import { saldoDeTarjeta, estadoDelResumen, aPagarDelProximo, impagoQuePasaAlProximo } from '../../../utils/saldoTarjeta' // v2.252.0
import {
  sumarMeses,
  mesLabel,
  } from '../../../utils/tarjetas'

export default function ModalExplicarNumeros({ tarjeta, d, fmt, mesRes, deuda, cicloDesde, cicloHasta, onClose }) {
  const mo = tarjeta.moneda
  const saldoT = saldoDeTarjeta(tarjeta) // v2.252.0
  // v2.365.0: refinanciar con un FLEX salda el resumen aunque no sea plata tuya
  const saldadoMonto = d.saldadoEsteMes ?? d.pagadoEsteMes ?? 0
  const refiAhora    = d.refinanciadoEsteMes || 0
  const estRes = estadoDelResumen({ total: d.totalEsteMes, pagado: saldadoMonto })
  const restaAhora   = estRes.resta
  const saldadoAhora = estRes.saldado
  // v2.302.0: el próximo resumen arrastra lo impago del actual
  const prox = aPagarDelProximo(d.totalProxMes, saldoT.aFavor,
    impagoQuePasaAlProximo(d, saldadoMonto))   // Analisador: sin arrastre

  const Bloque = ({ titulo, monto, children }) => (
    <div className="p-3 bg-gray-50 rounded-xl">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <p className="text-aux font-bold text-gray-800">{titulo}</p>
        <p className="text-cuerpo font-bold text-gray-900 whitespace-nowrap">{monto}</p>
      </div>
      <p className="text-aux text-gray-600 leading-relaxed">{children}</p>
    </div>
  )

  return (
    <ModalBase titulo="ℹ️ De dónde sale cada número"
               sub={`${tarjeta.icono || '💳'} ${tarjeta.nombre}`}
               color="from-slate-700 to-slate-900" onClose={onClose}>
      {/* v2.252.0: si pagaste de más, lo primero que hay que explicar es eso */}
      {saldoT.aFavor > 0 && (
        <Bloque titulo="💚 Saldo a favor" monto={`+${fmt(saldoT.aFavor, mo)}`}>
          Pagaste <strong>más de lo que debías</strong>, así que la tarjeta te queda debiendo a
          vos. Esa plata no se pierde: se descuenta sola del próximo resumen, que en vez de{' '}
          <strong>{fmt(prox.bruto, mo)}</strong> te va a salir <strong>{fmt(prox.aPagar, mo)}</strong>.
          {prox.sobra > 0 && <> Y todavía te sobrarían <strong>{fmt(prox.sobra, mo)}</strong> para el mes siguiente.</>}
        </Bloque>
      )}

      <Bloque titulo="💳 Deuda total" monto={fmt(deuda, mo)}>
        {/* v2.385.0: ya no es el saldo de la cuenta — ver la nota en la card */}
        Es <strong>lo que todavía no venció</strong>: las cuotas que te quedan por delante de todas
        las compras y planes, más lo que falte del resumen de este mes. Una compra vieja que ya
        terminaste de pagar no cuenta, aunque no hayas registrado los pagos.
        <span className="block mt-1.5 text-gray-600">
          Se mide igual que el “total de mis consumos” del banco, así que los dos números tienen que
          parecerse. Si no se parecen, ⋯ Más → 🔍 Revisar la deuda lo abre renglón por renglón.
        </span>
      </Bloque>

      <Bloque titulo="📅 A pagar ahora" monto={fmt(d.totalEsteMes, mo)}>
        Las <strong>{(d.cuotasEsteMes || []).length} cuotas</strong> que vencen en el resumen de{' '}
        <strong className="capitalize">{mesLabel(mesRes)}</strong>. Incluye la cuota 1 de lo que
        compraste en el ciclo anterior <em>y</em> las cuotas 2, 3, 12… de compras viejas que
        todavía se están pagando. Por eso son muchas más que las compras del mes.
        {saldadoMonto > 0 && (
          <span className={`block mt-1.5 font-semibold ${saldadoAhora ? 'text-emerald-600' : 'text-amber-600'}`}>
            {estRes.sobrante > 0
              ? `💚 Pagaste ${fmt(d.pagadoEsteMes, mo)}: ${fmt(estRes.sobrante, mo)} más de lo que venía. Ese sobrante queda a favor para el próximo resumen.`
              : saldadoAhora
              ? `✅ Ya está saldado: ${fmt(d.pagadoEsteMes, mo)} de plata tuya${refiAhora > 0 ? ` y ${fmt(refiAhora, mo)} refinanciados` : ''}.`
              : `⚠️ Pago parcial: llevás ${fmt(saldadoMonto, mo)} de ${fmt(d.totalEsteMes, mo)} — faltan ${fmt(restaAhora, mo)}.`}
          </span>
        )}
        {refiAhora > 0 && (
          <span className="block mt-1.5 text-gray-600">
            🍊 De esos, <strong>{fmt(refiAhora, mo)}</strong> no los pagaste: los refinanciaste con un
            Pago FLEX. Para el banco el resumen está cerrado —te libera el límite y no te cobra
            punitorios— y esa plata vuelve repartida en las cuotas del plan, que ya están contadas en
            los resúmenes que vienen. Por eso no se arrastra al próximo: sería contarla dos veces.
          </span>
        )}
      </Bloque>

      <Bloque titulo="🛒 Compras del ciclo" monto={fmt(d.comprasCicloTotal, mo)}>
        El <strong>total</strong> de las {d.comprasCicloCant} compras que hiciste en el ciclo
        abierto (desde el cierre del {cicloDesde} hasta el {cicloHasta}). Es el precio completo:
        si compraste en 12 cuotas, acá está el total, pero al próximo resumen solo van{' '}
        <strong>{fmt(d.comprasCicloEnCuotas, mo)}</strong>. Por eso este número no es comparable
        con los otros dos.
      </Bloque>

      <Bloque titulo="⏭️ Próximo resumen" monto={fmt(prox.aPagar, mo)}>
        {prox.aFavor > 0 && (
          <span className="block mb-1.5 font-semibold text-emerald-600">
            💚 Vencen {fmt(prox.bruto, mo)}, pero se te descuentan {fmt(prox.aFavor, mo)} que
            tenés a favor por haber pagado de más.
          </span>
        )}
        {/* v2.302.0: lo que no pagaste de este resumen viaja al que viene */}
        {prox.arrastre > 0 && (
          <span className="block mb-1.5 font-semibold text-amber-700">
            ⏭️ Incluye {fmt(prox.arrastre, mo)} que quedaron sin pagar del resumen en curso:
            eso no desaparece, el banco te lo suma al siguiente. Ojo que además le va a cargar
            intereses, así que el real va a ser un poco más alto — esa tasa no la sabe la app.
            Las cuotas propias del mes que viene son {fmt(prox.proximoSolo, mo)}.
          </span>
        )}
        Las cuotas que van a vencer en{' '}
        <strong className="capitalize">{mesLabel(sumarMeses(mesRes, 1))}</strong>: la cuota 1 de
        las compras del ciclo abierto más las cuotas siguientes de las compras anteriores.
        <span className="block mt-1.5">
          <strong>Comprometido {fmt(d.comprometidoFuturo, mo)}</strong> es todo lo que resta
          pagar de acá en adelante, sumando todos los meses futuros.
        </span>
      </Bloque>

      <p className="text-aux text-gray-500">
        💡 Tocá cualquiera de los números en la tarjeta para ver el detalle movimiento por
        movimiento y compararlo con el resumen que te llega del banco.
      </p>
      <button onClick={onClose} className="btn-secondary w-full justify-center text-aux">Cerrar</button>
    </ModalBase>
  )
}

// ═══ v2.235.0: Modal Cierres — el estado de TODOS los resúmenes ═══
//
// El chip de "Cerrado" del header solo dejaba cerrar el resumen del mes en
// curso. Para los meses anteriores no había forma de marcarlos, y tampoco de
// ver de un vistazo cuáles quedaron revisados y cuáles no. Acá está la lista
// completa: cada resumen con su período, su total, lo que pagaste y su estado.
