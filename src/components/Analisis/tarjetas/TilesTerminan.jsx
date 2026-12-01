// src/components/Analisis/tarjetas/TilesTerminan.jsx
//
// ─── v2.619.0: LO QUE TERMINA, EN DOS TILES ───
//
// "Me gustaría que ahí haya 2 tiles: uno que me diga las cuotas en 1 pago + su
// monto, y en el otro la cantidad de planes y el monto que engloba todos los
// planes de cuotas."
//
// Los dos números YA estaban — en el párrafo de abajo, adentro de una frase de
// tres renglones ("se te terminan 3 planes… además se saldan 75 compras de 1
// pago ($2.390.506,82), que no liberaban cuota mensual"). Un número que hay que
// pescar de una oración es un número que no se lee de un vistazo, y estos dos
// son justo los que uno viene a comparar.
//
// ⚠️ Los dos tiles PARTEN el total de arriba, no lo repiten:
//
//     1 pago  +  planes de cuotas  =  lo que termina en este resumen
//
// Por eso la suma va escrita abajo. Dos importes seguidos sin decir qué son
// entre sí parecen dos versiones del mismo número.
//
// ⚠️ Y son dos cosas DISTINTAS, aunque sumen: la de 1 pago se salda acá y no
// venía saliendo todos los meses, así que no te libera nada. La de los planes
// es la última cuota de cada uno: ESA es la que dejás de pagar el mes que
// viene. Mezclarlas diría que se te liberan $2.723.493 por mes, que es falso.
//
// ─── ⚠️ v2.620.0: Y NO SE LLAMAN COMO LA LISTA DE ABAJO ───
//
// "Hay algo que no cuadra, creo yo, o explicame cómo se calcula."
//
// El tile decía "De 1 pago · 75 compras" y doscientos píxeles más abajo, en
// "Por plan de cuotas", decía "1 pago · 63 cuotas". Mismas palabras, números
// distintos: cualquiera lee eso como un error, y hacía falta hacer una cuenta
// a mano para descubrir que no lo era.
//
// No lo era porque son dos agrupaciones sobre la misma plata: acá se parte por
// CANTIDAD DE CUOTAS (lo único que decide si algo libera cuota mensual) y la
// lista de abajo saca los intereses y el Pago FLEX a sus propias filas. Los 12
// intereses se cobran en un pago, así que entran acá y no allá.
//
// Se arregla en los dos frentes: los tiles dejan de usar el nombre que ya
// significa otra cosa en esta pantalla, y el desglose por grupo se escribe —con
// los MISMOS nombres de la lista— para que el puente esté a la vista y no haya
// que deducirlo.
// ⚠️ v2.621.0: y un tercer tile, el de lo que NO termina.
//
// "Aparte de planes que terminan me gustaría otro tile que sume la cantidad de
// cuotas activas que tenemos aún en cada plan que no vencen y su monto total."
//
// Va SEPARADO de los otros dos, y no por estética: los dos de arriba PARTEN el
// total del bloque ("termina en este resumen") y éste es justamente lo que
// queda afuera. Metido en la misma grilla de dos columnas parecería un tercer
// sumando del mismo total, y no lo es.
import { formatMonto } from '../../../utils/dinero'

function Tile({ icono, titulo, cuantos, unidad, unidadPlural, monto, nota, fmt, moneda, porMes = false,
                envoltura = {}, extraClase = '' }) {
  const Cont = envoltura.type === 'button' ? 'button' : 'div'
  const { className: claseEnv = '', ...resto } = envoltura
  return (
    <Cont {...resto}
          className={`rounded-lg bg-white border border-emerald-100 px-2.5 py-2 min-w-0
                      transition-all ${claseEnv} ${extraClase}`}>
      <p className="text-nota text-gray-500 uppercase tracking-wide">
        {envoltura.type === 'button' && extraClase.includes('ring') ? '✓ ' : ''}{icono} {titulo}
      </p>
      <p className="text-nota text-gray-600 mt-0.5">
        <strong className="text-gray-800">{cuantos}</strong> {cuantos === 1 ? unidad : unidadPlural}
      </p>
      {/* ⚠️ El importe BAJA de renglón y se puede partir: "$ 2.390.506,82" en
          media pantalla de 412px no entra al lado de nada. */}
      <p className="text-cuerpo font-bold text-emerald-800 mt-0.5 break-words">
        {porMes ? `+${fmt(monto, moneda)}/mes` : fmt(monto, moneda)}
      </p>
      {nota && <p className="text-nota text-gray-500 mt-0.5 leading-tight">{nota}</p>}
    </Cont>
  )
}

/**
 * @param fin      lo que devuelve `terminanEnElResumen`
 * @param siguen   lo que devuelve `siguenDespuesDelResumen` (v2.621.0)
 * @param moneda   la del resumen
 * @param fmt      cómo se escribe la plata
 * @param mesQueViene  "octubre de 2026" — desde cuándo dejás de pagar
 */
export default function TilesTerminan({ fin, siguen = null, moneda = 'ARS',
                                        fmt = formatMonto, mesQueViene = '',
                                        activo = null, onFiltro = null }) {
  if (!fin) return null
  // ⚠️ v2.628.0: los tres cajones filtran la lista de abajo. El mismo gesto que
  // los tiles de "Por plan de cuotas", un bloque más arriba: tocar el elegido
  // lo suelta, y el título dice qué hace ÉSTE —los tres dicen nombres que
  // también aparecen en otros botones de esta pantalla—.
  const props = (id) => onFiltro ? {
    type: 'button',
    onClick: () => onFiltro(activo === id ? null : id),
    'aria-pressed': activo === id,
    title: activo === id ? 'Ver todo el resumen abajo' : 'Ver solo esto en la lista de abajo',
    className: 'text-left w-full',
  } : {}
  const marca = (id) => activo === id ? 'ring-2 ring-offset-1 ring-emerald-700'
                : (activo ? 'opacity-50' : '')
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        {/* ⚠️ "Se saldan en un pago", no "De 1 pago": abajo hay una fila que
            se llama "1 pago" y cuenta otra cosa. */}
        {/* ⚠️ v2.705.0: 1 pago + intereses y cargos. Terminan, pero no son
            "cuotas" y no liberan nada el mes que viene. */}
        <Tile icono="🧾" titulo="Se paga ahora, pero no libera cuota mensual" fmt={fmt} moneda={moneda}
              cuantos={fin.unPago} unidad="movimiento" unidadPlural="movimientos"
              monto={fin.montoUnPago}
              envoltura={props('unPago')} extraClase={marca('unPago')}
              nota="Terminan con este resumen, pero no generan una liberación mensual futura." />
        {/* Y "Planes que terminan", no "Planes de cuotas", que es el título de
            la sección de abajo — donde están TODOS los planes, no los que cierran. */}
        <Tile icono="📆" titulo="Planes que terminan" fmt={fmt} moneda={moneda}
              cuantos={fin.planes} unidad="plan" unidadPlural="planes"
              monto={fin.libera} porMes={fin.planes > 0}
              envoltura={props('terminan')} extraClase={marca('terminan')}
              nota={fin.planes > 0
                ? `${mesQueViene ? `Desde ${mesQueViene} e` : 'E'}stos planes dejan de generar esta cuota mensual.`
                : 'Ningún plan de cuotas termina acá.'} />
      </div>
      {/* ⚠️ EL PUENTE con "Por plan de cuotas". Sin esto hay que hacer la resta
          a mano para entender por qué el primer tile no coincide con la fila
          "1 pago" de abajo. Los nombres salen de `nombreDeGrupo`, la misma
          función que titula esas filas: si alguna vez cambian, cambian juntas. */}
      {(fin.unPagoPorGrupo || []).length > 1 && (
        <p className="text-nota text-gray-600 leading-relaxed">
          Esas {fin.unPago} son {fin.unPagoPorGrupo.map((g, i) => (
            <span key={String(g.grupo)}>
              {i > 0 ? ' + ' : ''}{g.cantidad} de {g.nombre}
            </span>
          ))}. Abajo, en "Cómo se compone este resumen", van en filas separadas.
        </p>
      )}

      {/* La cuenta, escrita: los dos tiles SON el total de arriba, partido. */}
      <p className="text-nota text-emerald-800">
        {fmt(fin.montoUnPago, moneda)} + {fmt(fin.libera, moneda)} = {fmt(fin.total, moneda)} que termina con este resumen
      </p>

      {/* ─── v2.621.0: LO QUE SIGUE ───
          `blue` = informativo: no es una alarma ni una buena noticia, es el
          resto de la película. Y va con el rótulo de que NO entra arriba. */}
      {siguen && siguen.planes > 0 && (() => {
        const p = props('siguen')
        const Cont = p.type === 'button' ? 'button' : 'div'
        const { className: claseEnv = '', ...resto } = p
        return (
        <Cont {...resto}
              className={`w-full text-left rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-2
                          transition-all ${claseEnv} ${activo === 'siguen' ? 'ring-2 ring-offset-1 ring-blue-700' : (activo ? 'opacity-50' : '')}`}>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-nota text-gray-600 uppercase tracking-wide min-w-0">
              {activo === 'siguen' ? '✓ ' : ''}🔁 Planes que siguen
            </p>
            {/* ⚠️ El número grande es la DEUDA que queda, no lo de este mes:
                es la pregunta que se hace mirando un plan que no termina. */}
            <p className="text-cuerpo font-bold text-blue-800 flex-shrink-0 break-words">
              {fmt(siguen.monto, moneda)}
            </p>
          </div>
          {/* ⚠️ v2.705.0: tres números distintos, cada uno con su nombre —
              saldo futuro, cuotas futuras, planes activos—. */}
          <p className="text-nota text-gray-500 mt-0.5 leading-relaxed">
            Deuda futura de planes que todavía continúan después de este resumen.
          </p>
          <p className="text-nota text-gray-600 mt-0.5 leading-relaxed">
            Saldo futuro total · <strong className="text-gray-800">{siguen.planes}</strong>{' '}
            {siguen.planes === 1 ? 'plan activo' : 'planes activos'} ·{' '}
            <strong className="text-gray-800">{siguen.cuotas}</strong>{' '}
            {siguen.cuotas === 1 ? 'cuota futura' : 'cuotas futuras'}
          </p>
          {/* ⚠️ Los dos números de esta caja NO son lo mismo, y confundirlos
              diría que este mes pagás la deuda entera. */}
          <p className="text-nota text-gray-500 mt-0.5 leading-relaxed">
            No es de este mes: en este resumen pagás {fmt(siguen.esteMes, moneda)} de estos
            planes, y no entra en el {fmt(fin.total, moneda)} que termina.
          </p>
        </Cont>
        )
      })()}
    </div>
  )
}
