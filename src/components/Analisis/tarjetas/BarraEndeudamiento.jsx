// src/components/Analisis/tarjetas/BarraEndeudamiento.jsx
//
// v2.457.0: la barra de cuánto del límite está usado. Salió de
// TarjetasSuite.jsx, que tenía 4.155 líneas y nueve componentes adentro.
import { useState } from 'react'


// v2.459.0: vive acá porque es el único lugar que la usa. Al partir
// TarjetasSuite.jsx quedó en ModalGruposTarjeta —donde no se usaba— y este
// componente se quedó sin ella: "COLOR_TRAMO is not defined" al abrir
// la pestaña Tarjeta.
const COLOR_TRAMO = {
  holgado:  { barra: 'bg-emerald-500', texto: 'text-emerald-700', fondo: 'bg-emerald-50 border-emerald-200' },
  sano:     { barra: 'bg-emerald-500', texto: 'text-emerald-700', fondo: 'bg-emerald-50 border-emerald-200' },
  ajustado: { barra: 'bg-amber-500',   texto: 'text-amber-700',   fondo: 'bg-amber-50 border-amber-200'   },
  riesgo:   { barra: 'bg-rose-500',    texto: 'text-rose-700',    fondo: 'bg-rose-50 border-rose-200'     },
}

export default function BarraEndeudamiento({ datos, fmt }) {
  const [abierto, setAbierto] = useState(false)
  const c = COLOR_TRAMO[datos.nivel] || COLOR_TRAMO.sano
  // La barra se dibuja sobre una escala de 0 a 50%: arriba de eso ya está todo
  // dicho y estirar el eje solo achica las diferencias que importan.
  const ancho = Math.min(100, (datos.pct / 50) * 100)

  return (
    <div className={`card p-4 border ${c.fondo}`}>
      <button onClick={() => setAbierto(v => !v)} className="w-full text-left" data-cuota-comprometida>
        {/* v2.723.0: el % solo no decía de QUÉ. Ahora va la plata primero
            —cuánto de cuánto— y el % como lectura de eso. */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-nota font-semibold uppercase tracking-wide text-gray-500">🏦 Cuota comprometida</p>
            <p className="text-cuerpo font-bold text-gray-900 tabular-nums mt-0.5">
              {fmt(datos.cuota)} <span className="font-normal text-gray-500">de {fmt(datos.ingreso)} por mes</span>
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <p className={`text-xl font-bold tabular-nums leading-none ${c.texto}`}>{datos.pct}%</p>
            <p className="text-nota text-gray-500 mt-0.5">comprometido</p>
          </div>
        </div>
        <div className="h-2 rounded-full bg-white/70 overflow-hidden mt-2 relative">
          <div className={`h-full rounded-full transition-all ${c.barra}`} style={{ width: `${ancho}%` }} />
          {/* La marca del 30%: el límite que usan los bancos */}
          <div className="absolute top-0 bottom-0 w-px bg-gray-500/50" style={{ left: '60%' }} />
        </div>
        <div className="flex items-baseline justify-between gap-2 mt-1.5">
          <p className="text-aux text-gray-600">Parte de tu ingreso mensual ya está comprometida en el próximo resumen.</p>
          <p className={`text-nota font-semibold whitespace-nowrap ${c.texto}`}>{datos.label} · {abierto ? 'ocultar' : 'ver más'}</p>
        </div>
      </button>

      {abierto && (
        <div className="mt-3 pt-3 border-t border-gray-300/40 space-y-2 animate-slide-up">
          <p className="text-aux text-gray-600 leading-relaxed">
            {datos.detalle}. De los <strong>{fmt(datos.ingreso)}</strong> que entran por mes
            (promedio de los últimos {datos.mesesConDatos} {datos.mesesConDatos === 1 ? 'mes' : 'meses'}),
            ya hay <strong>{fmt(datos.cuota)}</strong> comprometidos en cuotas que vencen en el
            próximo resumen. Te quedan <strong>{fmt(datos.libre)}</strong> para todo lo demás.
          </p>
          {/* v2.391.0: de qué está hecha esa cuota. Es lo que decide el consejo:
              cortar refinanciación o simplemente comprar menos. */}
          {datos.refi > 0 && (
            <div className="p-2.5 rounded-xl bg-white/70 border border-gray-300/50 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-aux text-gray-700">🍊 Refinanciación (con interés)</span>
                <strong className="text-aux text-rose-700">{fmt(datos.refi)}</strong>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-aux text-gray-700">💳 Compras en cuotas</span>
                <strong className="text-aux text-gray-800">{fmt(datos.financiacion)}</strong>
              </div>
              <p className="text-aux text-gray-600 leading-relaxed pt-1">
                No pesan igual. Una compra en cuotas <strong>sin interés</strong> con esta inflación
                es financiación gratis: la última cuota te sale, en plata de verdad, bastante menos
                que la primera. La refinanciación sí tiene interés y es la que hay que bajar.
              </p>
            </div>
          )}
          {datos.margenAl30 > 0 ? (
            <p className="text-aux text-gray-600 leading-relaxed">
              💡 Podrías tomar hasta <strong>{fmt(datos.margenAl30)}</strong> más de cuota mensual
              sin pasar el 30% que miran los bancos.
            </p>
          ) : (
            <p className="text-aux text-rose-700 leading-relaxed">
              ⚠️ Ya estás arriba del 30%. Antes de sumar un plan largo nuevo, conviene esperar a
              que se libere alguna cuota.
            </p>
          )}
          <p className="text-aux text-gray-500 leading-relaxed">
            Se mide contra el <strong>próximo</strong> resumen, no el de este mes: es el que
            todavía podés mover con lo que comprás hoy. Solo cuenta lo que está en pesos.
          </p>
        </div>
      )}
    </div>
  )
}

// ═══ Modal: qué significa cada número de la tarjeta (v2.169.0) ═══
// Vivía inline dentro del header de cada tarjeta. Sacarlo a un modal deja el
// header liviano y además el texto se lee mucho mejor sobre blanco.
