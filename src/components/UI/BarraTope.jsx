// src/components/UI/BarraTope.jsx
//
// v2.519.0: LA BARRA DEL TOPE, DONDE SE DECIDE.
//
// La v2.297.0 sacó los topes por categoría porque "nunca se usaron". El número
// no estaba mal: estaba en una solapa aparte y se miraba DESPUÉS de gastar,
// cuando ya no cambia nada. Este componente es el mismo número puesto en el
// único momento en que sirve — mientras cargás el gasto y todavía podés no
// hacerlo.
//
// Reglas de la casa que se cumplen acá:
//   · El color NUNCA va solo. Al lado de la barra siempre hay un texto que
//     dice lo mismo ("Con este te pasás $10.000 del tope de $100.000").
//   · Lo que está en verde no interrumpe: si vas cómodo, la barra se ve y
//     nada más. El aviso fuerte aparece recién cuando hay algo que decidir.
//
// v2.523.0: SIEMPRE DICE QUÉ ESTÁ MIDIENDO. "$60.799 de $200.000" arriba de
// otro "$114.399 de $200.000" parece un error de la app hasta que uno lee que
// el primero es el TOPE DEL BLOQUE y el segundo el TOPE DE FINALIDAD. Son dos
// controles distintos sobre el mismo gasto, y eso hay que decirlo, no dejarlo
// deducir.
import { formatMonto } from '../../utils/dinero'
import { textoDeTope } from '../../utils/topes'

const TONOS = {
  emerald: { barra: 'bg-emerald-500', texto: 'text-emerald-700', fondo: 'bg-emerald-50 border-emerald-200' },
  amber:   { barra: 'bg-amber-500',   texto: 'text-amber-800',   fondo: 'bg-amber-50 border-amber-200' },
  // v2.523.0: la banda 100–109%. Es la excepción documentada a "un rol, un
  // color": el semáforo es una escala de cuatro pasos y necesita cuatro tonos.
  orange:  { barra: 'bg-orange-500',  texto: 'text-orange-700',  fondo: 'bg-orange-50 border-orange-200' },
  rose:    { barra: 'bg-rose-500',    texto: 'text-rose-700',    fondo: 'bg-rose-50 border-rose-200' },
}

/**
 * @param tope     lo que devolvió `estadoDeTope` (o un control de `impacto.js`)
 * @param etiqueta de qué es el tope ("Antojos", "🎬 Ocio")
 * @param medida   QUÉ se está midiendo ("TOPE DEL BLOQUE"). De `MEDIDAS`
 * @param moneda   para formatear
 * @param compacta sin recuadro: para meterla adentro de una fila
 * @param onDefinir  si no hay tope puesto, ofrece ponerlo en vez de esconderse
 */
export default function BarraTope({
  tope, etiqueta = '', medida = '', moneda = 'ARS', compacta = false, onDefinir = null,
}) {
  const money = (v) => formatMonto(v, moneda)

  // ── Sin tope: no se dibuja una barra vacía ni un "de $0" ──
  //
  // Un 0% sobre algo que nadie limitó es una respuesta inventada. Lo honesto
  // es decir que no hay tope y ofrecer ponerlo — y si nadie ofrece nada, no
  // decir nada.
  if (!tope?.hay) {
    if (!onDefinir) return null
    return (
      <div className={compacta ? 'mt-1' : 'rounded-xl border border-gray-200 bg-gray-50 p-2'}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-nota text-gray-500 min-w-0 truncate">
            {medida && <span className="font-semibold tracking-wide">{medida}</span>}
            {medida && etiqueta ? ' · ' : ''}{etiqueta}
          </span>
          <button type="button" onClick={onDefinir}
                  className="text-nota font-semibold text-brand-600 hover:text-brand-700 shrink-0 toque">
            + Establecer tope
          </button>
        </div>
        <p className="text-nota text-gray-500 mt-0.5">Sin tope definido</p>
      </div>
    )
  }

  const t = TONOS[tope.estado.tono] || TONOS.emerald
  // La barra se llena hasta 100 aunque el gasto se pase: lo que sobra se dice
  // con el número, no estirando una barra fuera de su caja.
  const ancho = Math.max(0, Math.min(100, tope.pctConEste ?? tope.pct ?? 0))
  // Y la parte que YA estaba gastada, para poder ver cuánto agrega este gasto.
  const yaEstaba = Math.max(0, Math.min(ancho, tope.pct ?? 0))

  const cuerpo = (
    <>
      {/* ⚠️ El rótulo va en su PROPIO renglón. Pegado al nombre y a los dos
          importes no entraba en 412px: "🟠 TOPE DE LA CATEGORÍA · Comidas con
          gusto" se cortaba a la mitad — lo cazó `scripts/humo/anchos.mjs`. */}
      {medida && (
        <p className={`text-nota font-bold tracking-wide ${t.texto}`}>
          {tope.estado.icono} {medida}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className={`text-nota min-w-0 truncate ${medida ? 'text-gray-700' : t.texto}`}>
          {!medida && `${tope.estado.icono} `}
          <span className="font-semibold">{etiqueta}</span>
        </span>
        <span className="text-nota text-gray-600 shrink-0">
          {money(tope.proyectado)} de {money(tope.tope)}
        </span>
      </div>
      <div className="h-2 bg-gray-200 rounded-full mt-1 overflow-hidden flex">
        {/* Lo ya gastado, y en un tono más claro lo que agrega ESTE gasto */}
        <div className={`h-full ${t.barra}`} style={{ width: `${yaEstaba}%` }} />
        <div className={`h-full ${t.barra} opacity-50`} style={{ width: `${ancho - yaEstaba}%` }} />
      </div>
      {/* ⚠️ v2.581.0: EL DESGLOSE, cuando se está cargando un gasto.
          La barra sola dice "$182.678 de $200.000" y hay que hacer la resta
          mental para saber lo que importa: cuánto queda DESPUÉS de este. Los
          tres números ya se calculaban; lo que faltaba era decirlos.
          Solo aparece con un importe en juego: en una lista de topes sería
          ruido, porque ahí no hay ningún gasto sumándose. */}
      {tope.sumando > 0 && (
        <div className="mt-1.5 space-y-0.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-nota text-gray-600">Venías en</span>
            <span className="text-nota text-gray-700 shrink-0">
              {money(tope.gastado)} de {money(tope.tope)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-nota text-gray-600">Este gasto</span>
            <span className={`text-nota font-semibold shrink-0 ${t.texto}`}>
              +{money(tope.sumando)}
            </span>
          </div>
        </div>
      )}

      {/* ⚠️ LA FRASE O EL DESGLOSE, NUNCA LOS DOS.
          `textoDeTope` ya decía "te quedan $X"; con el desglose arriba el mismo
          número aparecía dos veces en la misma tarjeta, que es justo lo que
          hace dudar de si son dos cosas distintas. Con un gasto en juego manda
          el desglose —es lo que se está por decidir—; sin gasto, la frase. */}
      {/* ⚠️ LA FRASE SE QUEDA, y el desglose NO la repite.
          `textoDeTope` ya dice el porcentaje y lo que queda después
          (`restante` = tope − proyectado), y además distingue "este te deja
          justo" — que es una distinción documentada: solo es cierta si es ESE
          gasto el que te lleva al límite. El desglose agrega los dos números
          que la frase NO dice: de dónde venías y cuánto suma este. */}
      <p className={`text-nota mt-1 leading-relaxed ${t.texto}`}>{textoDeTope(tope, money)}</p>

      {/* ⚠️ "El tope avisa, no bloquea" NO va acá: ya lo dice
          <ImpactoDelGasto> UNA vez para toda la sección. Repetirlo en cada
          barra sería decirlo tres veces en la misma pantalla. */}
    </>
  )

  if (compacta) return <div className="mt-1">{cuerpo}</div>
  return <div className={`rounded-xl border p-2 ${t.fondo}`}>{cuerpo}</div>
}
