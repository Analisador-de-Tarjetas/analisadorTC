// src/components/UI/LineaVsTile.jsx
//
// v2.842.0 (compartido en la v2.844.0): la comparación chiquita abajo de un
// tile —el chip de siempre (%, plata, color según si subir es bueno) y contra
// qué mes, abreviado—. La usan Movimientos y Cuentas.
//
// v2.845.0: ⚠️ con el mes en curso el chip compara AL MISMO DÍA (1–7 oct
// contra 1–7 sep) y eso se ESCRIBE ("vs 1–7 sep"), con el mes anterior entero
// abajo. Decía solo "vs sep" y un "+53%" se leía como "cobré más que en todo
// septiembre", cuando septiembre entero había sido más.
import { Chip, MesEnteroAnterior, contraDe, Serie } from '../History/ComparacionCategorias'
import { mesCortoKey } from '../../utils/fechasMes'

// v2.846.0: con `fila` (una fila de `categoriasPorMes`) van también las
// barritas de los meses, que se tocan y abren el modal con los números.
export default function LineaVsTile({ v, anterior, subirEsBueno = false, claro = false, centrado = false,
                                      alDia = null, entero = null, fila = null, titulo = 'Mes a mes',
                                      mesCompleto = null, ajustado = 0, apilado = false, fondoBlanco = false, angosto = false }) {
  // v2.954.0: `angosto` = tile de a tres en el teléfono: el chip apilado, el
  // "vs" en su renglón si no entra y las barritas DEBAJO (al costado no entraban)
  if (angosto) apilado = true
  if (!v || !anterior) return null
  // v2.848.0: `ajustado` = cuántos ingresos se marcaron terminados (esos van
  // contra el mes anterior entero, el resto al mismo día)
  const corto = ajustado ? `vs ${mesCortoKey(anterior)} ajustado` : `vs ${alDia ? `1–${alDia} ` : ''}${mesCortoKey(anterior)}`
  const contra = ajustado
    ? `vs ${contraDe(anterior, null).slice(3)} ajustado: ${ajustado} ${ajustado === 1 ? 'ingreso terminado' : 'ingresos terminados'} contra el mes entero, el resto del 1 al ${alDia}`
    : contraDe(anterior, alDia)
  const texto = (
    <span className={`flex flex-col min-w-0 ${centrado ? 'items-center' : 'items-center sm:items-start'}`}>
      <span className={`flex items-center gap-1 min-w-0 max-w-full ${angosto ? 'flex-wrap justify-center' : ''}`} data-vs-tile>
        <Chip v={v} contra={contra} subirEsBueno={subirEsBueno} compacto apilado={apilado} />
        {/* En los tiles angostos el "vs" no entra en el teléfono: queda en el title */}
        <span className={`text-nota shrink-0 ${claro ? 'text-gray-500 hidden sm:inline' : 'opacity-85'}`} data-vs-tile-contra>{corto}</span>
      </span>
      {alDia && <MesEnteroAnterior anterior={anterior} entero={entero} tono={claro ? 'text-gray-500' : 'opacity-85'} />}
    </span>
  )
  if (!fila?.porMes?.length) return <span className="mt-1 flex flex-col min-w-0">{texto}</span>
  return (
    <span className={`mt-1 flex min-w-0 ${angosto ? 'flex-col items-center gap-1' : `items-end gap-2 ${centrado ? 'justify-center' : 'justify-between'}`}`} data-tile-con-serie>
      {texto}
      {/* v2.954.0: `fondoBlanco` = el tile no es de color: barras oscuras (las blancas no se veían) */}
      <Serie porMes={fila.porMes} maximo={fila.maximo} alDia={fila.alDia || null} titulo={titulo} claro={!claro && !fondoBlanco}
              mesCompleto={mesCompleto} />
    </span>
  )
}
