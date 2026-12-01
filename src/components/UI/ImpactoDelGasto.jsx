// src/components/UI/ImpactoDelGasto.jsx
//
// v2.523.0: 🎯 CONTROL DE PRESUPUESTO, MIENTRAS CARGÁS EL GASTO.
//
// Hasta la v2.522.0 la categoría dibujaba sus dos barras arriba y la finalidad
// dibujaba la suya más abajo, cada una calculando por su cuenta. Eran los
// mismos $20.000 contados en dos lugares distintos de la pantalla, sin decir
// en ningún lado que eran el MISMO gasto mirado de dos formas.
//
// Ahora es una sección sola, después de Categoría y Finalidad, y todos los
// números salen de `impactoDeMovimiento`: una única función central. Si el
// bloque y la finalidad dan distinto, es porque miden cosas distintas —y eso
// se explica acá mismo, no se deja adivinar.
//
// Lo que esta sección NO hace, y es a propósito:
//   · no impide guardar. El tope avisa; el que decide es el usuario.
//   · no cambia la categoría ni la finalidad para que los números cierren.
//   · no aparece si no hay ningún tope puesto: un control vacío es ruido.
import { useMemo, useState } from 'react'
import { useCategorias } from '../../context/CategoriasContext'
import { useHogar } from '../../context/HogarContext'
import { useDirectorio } from '../../context/DirectorioContext'
import { impactoDeMovimiento, fraseDelImpacto, POR_QUE_DISTINTOS } from '../../utils/impacto'
import { formatMonto } from '../../utils/dinero'
import { mesHoy } from '../../utils/fechas'
import BarraTope from './BarraTope'
import { rangoDeSemana } from '../../utils/topes' // v2.552.0
import { serieDeTopes, filaDeTope } from '../../utils/comparacionTopes' // v2.885.0
import ComparacionAlCargar from './ComparacionAlCargar' // v2.885.0

// v2.885.0: el rótulo de lo que se compara sin tope (no es "TOPE DE…": no hay)
const QUE_ES = { categoria: 'CATEGORÍA', bloque: 'BLOQUE', finalidad: 'FINALIDAD' }

/** "lun 7 → dom 13", para que se vea de qué semana habla la barra. */
const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
function rotuloSemana(clave, fecha) {
  const r = rangoDeSemana(fecha)
  if (!r) return clave
  const corto = (iso) => {
    const [a, m, d] = iso.split('-').map(Number)
    const f = new Date(a, m - 1, d)
    return `${DIA[f.getDay()]} ${d}/${m}`
  }
  return `${corto(r.desde)} → ${corto(r.hasta)}`
}

/**
 * @param categoria  el value de la categoría elegida
 * @param finalidad  el id de la finalidad elegida
 * @param monto      lo que se está por cargar. Sin monto no hay nada que proyectar
 * @param mes        'YYYY-MM'; por defecto el actual
 * @param excluirId  al EDITAR, el id del movimiento (su monto ya está contado)
 */
export default function ImpactoDelGasto({
  categoria = '', finalidad = '', monto = null, mes = null, excluirId = '', moneda = 'ARS',
  // v2.552.0: la fecha decide en qué SEMANA cae el gasto. Sin fecha no hay
  // control semanal — no se adivina.
  fecha = '',
  // ⚠️ v2.586.0: acá NO va la cuenta. El tope de la cuenta y el de su dueño
  // miran POR DÓNDE SALE la plata, y eso solo se puede decidir mientras la
  // cuenta se puede cambiar: los muestra <TopePorDondeSale>, pegado al
  // selector. Acá quedan los tres que miran EL GASTO.
  //
  // v2.587.0: y esos tres se pueden mostrar PARTIDOS, cada bloque pegado a la
  // decisión que lo mueve — `muestra="categoria"` abajo de los selectores de
  // categoría, `muestra="finalidad"` abajo de las chapitas de finalidad.
  // 'todo' (el de siempre) los deja juntos en una sección.
  //
  // ⚠️ Partido NO es "calculado de a pedazos". Los dos bloques llaman a
  // `impactoDeMovimiento` con los MISMOS datos y devuelven los mismos números;
  // lo que la v2.523.0 arregló —tres barras con tres cuentas propias— no vuelve
  // por esto. Lo único que se paga es recorrer la lista dos veces, que al lado
  // de tener dos verdades no es un precio.
  muestra = 'todo',
}) {
  // Con `|| {}`: esta sección se dibuja también fuera de los proveedores (en
  // los tests y en pantallas sueltas). Sin topes no muestra nada, así que no
  // puede exigir contexto para existir.
  const { categorias = [] } = useCategorias() || {}
  const { hogar } = useHogar() || {}
  const dir = useDirectorio() || {}
  const [verDetalle, setVerDetalle] = useState(false)

  const mesKey = mes || mesHoy()
  const importe = Number(monto) || 0

  const imp = useMemo(() => {
    if (!categoria && !finalidad) return null
    return impactoDeMovimiento({
      categoria, finalidad, monto: importe, mes: mesKey, excluirId, fecha,
      comprobantes: dir?.comprobantes || [],
      categorias,
      bloquesCategoria: hogar?.bloquesCategoria,
      topesFinalidad: hogar?.topesFinalidad,
    })
  },
  [categoria, finalidad, importe, mesKey, excluirId, fecha, dir?.comprobantes, categorias,
   hogar?.bloquesCategoria, hogar?.topesFinalidad])

  // v2.885.0: este mes contra el anterior (al mismo día), con la MISMA cuenta
  // de la barra. No depende del importe: se recalcula solo si cambian los
  // movimientos o el mes.
  const serie = useMemo(() => {
    if (!categoria && !finalidad) return null
    return serieDeTopes({ comprobantes: dir?.comprobantes || [], categorias,
      bloquesCategoria: hogar?.bloquesCategoria, hasta: mesKey, excluirId })
  }, [categoria, finalidad, mesKey, excluirId, dir?.comprobantes, categorias, hogar?.bloquesCategoria])
  const filaDe = (c) => filaDeTope(serie, c.tipo, c.id)

  if (!imp) return null
  const DE_CADA_BLOQUE = { categoria: ['categoria', 'bloque'], finalidad: ['finalidad'] }
  const delBloque = (c) => ['categoria', 'bloque', 'finalidad'].includes(c.tipo)
    && (muestra === 'todo' || (DE_CADA_BLOQUE[muestra] || []).includes(c.tipo))
  // Lo que NO tiene tope igual se compara con el mes anterior (es lo que se
  // pidió: "este mes gastaste tanto y el pasado tanto"). Barras al 0% no.
  const soloComparacion = imp.todos.filter(c => !c.hay && delBloque(c) && filaDe(c))
  // Sin topes y sin nada que comparar no hay nada que mostrar.
  if (!imp.hayTopes && soloComparacion.length === 0) return null

  const money = (v) => formatMonto(v, moneda)
  // La frase compara: cuál de los dos límites está más cerca y cuál se pasa.
  // Con UN solo control no hay nada que comparar y la barra ya lo dijo todo —
  // repetirlo abajo es la clase de ruido que hace que se deje de leer.
  const frase = imp.controles.length > 1 ? fraseDelImpacto(imp, money) : ''
  const alerta = imp.alerta
  const sinTope = imp.hayTopes ? imp.todos.filter(c => !c.hay) : []
  // La explicación solo tiene sentido cuando hay DOS controles midiendo cosas
  // distintas: con uno solo no hay ninguna diferencia que explicar.
  const explicar = !!(imp.bloque?.hay && imp.finalidad?.hay)

  // Qué controles entran en ESTE bloque. El de la categoría arrastra al de su
  // bloque: son la misma decisión —elegís la categoría y con eso elegiste el
  // bloque— y separarlos dejaría una barra sin nada arriba que la explique.
  const visibles = muestra === 'todo'
    ? imp.controles
    : imp.controles.filter(c => (DE_CADA_BLOQUE[muestra] || []).includes(c.tipo))

  // El ÚLTIMO bloque es el que cierra: ahí van la frase que compara los
  // controles entre sí y el "podés guardarlo igual". Repetirlas en cada bloque
  // sería decir dos veces lo mismo en media pantalla.
  const cierra = muestra !== 'categoria'
  const cola = cierra && (explicar || sinTope.length > 0 || frase || alerta)
  if (visibles.length === 0 && soloComparacion.length === 0 && !cola) return null

  // ⚠️ El color lo pinta lo que se ve ACÁ, no el peor de toda la pantalla.
  // Partido, `alerta` es el peor de los tres controles: pintar de amarillo el
  // bloque de la categoría porque la finalidad va al 89% sería señalar el
  // campo equivocado. Cuando va todo junto, `visibles` son todos y da igual.
  const peorAca = visibles.reduce((p, c) => (!p || c.pctConEste > p.pctConEste ? c : p), null)
  const resaltar = peorAca && peorAca.estado.id !== 'ok' ? peorAca : null
  const tono = resaltar
    ? (resaltar.estado.tono === 'rose' ? 'border-rose-200 bg-rose-50'
      : resaltar.estado.tono === 'orange' ? 'border-orange-200 bg-orange-50'
      : 'border-amber-200 bg-amber-50')
    : 'border-gray-200 bg-gray-50'

  return (
    <div className={`rounded-xl border p-2.5 space-y-2 ${tono}`}>
      {/* El título agrupa. Partido no hay nada que agrupar —cada barra ya dice
          QUÉ mide, justo abajo del campo que la mueve— y un encabezado por
          bloque sería un rótulo de más en un teléfono. */}
      {muestra === 'todo' && (
        <p className="text-aux font-bold text-gray-800">
          {!imp.hayTopes ? '📊 Este mes y el anterior'
            : importe > 0 ? '📊 Impacto del gasto' : '🎯 Control de presupuesto'}
        </p>
      )}

      {/* Un renglón por control. Cada uno dice QUÉ mide: el del bloque y el de
          la finalidad son dos números distintos sobre el mismo gasto. */}
      {visibles.length > 0 && (
      <div className="space-y-1.5">
        {visibles.map(c => (
          <div key={`${c.tipo}-${c.id}`} className="rounded-lg bg-white/70 px-2 py-1.5 space-y-1.5">
            <BarraTope compacta tope={c} medida={c.medida} etiqueta={c.etiqueta} moneda={moneda} />
            {/* ─── v2.552.0: Y CÓMO VA LA SEMANA ───
                El tope del mes contesta "cómo vengo" y el día 20 ya no se puede
                hacer nada con lo que se gastó el 3. El de la semana es el que
                todavía se puede decidir: quedan tres días y $12.000, o no
                quedan. Va pegado al del mes porque es la MISMA plata en otra
                ventana, no otro gasto. */}
            {c.semana && (
              <BarraTope compacta tope={c.semana} moneda={moneda}
                         medida="ESTA SEMANA"
                         etiqueta={`${c.etiqueta} · ${rotuloSemana(c.semana.clave, fecha)}`} />
            )}
            {/* v2.885.0: y contra el mes anterior, en chiquito */}
            {filaDe(c) && (
              <ComparacionAlCargar fila={filaDe(c)} anterior={serie.anterior} mes={mesKey}
                                   etiqueta={c.etiqueta} importe={importe} moneda={moneda} />
            )}
          </div>
        ))}
      </div>
      )}

      {/* v2.885.0: lo que no tiene tope, solo la comparación con el mes anterior */}
      {soloComparacion.length > 0 && (
        <div className="space-y-1.5" data-solo-comparacion>
          {soloComparacion.map(c => (
            <div key={`${c.tipo}-${c.id}`} className="rounded-lg bg-white/70 px-2 py-1.5">
              <p className="text-nota font-semibold tracking-wide text-gray-500">{QUE_ES[c.tipo]}</p>
              <ComparacionAlCargar fila={filaDe(c)} anterior={serie.anterior} mes={mesKey} conEtiqueta
                                   etiqueta={`${c.etiqueta} · sin tope`} importe={importe} moneda={moneda} />
            </div>
          ))}
        </div>
      )}

      {/* EL LÍMITE MÁS RESTRICTIVO. Con dos topes, el que importa es el que se
          queda sin aire primero — y si uno se pasa y el otro no, hay que
          decir las dos cosas. */}
      {cierra && frase && (
        <p className={`text-aux leading-relaxed ${alerta ? 'font-semibold text-gray-800' : 'text-gray-600'}`}>
          {frase}
        </p>
      )}

      {cierra && alerta && importe > 0 && (
        <p className="text-nota text-gray-600 leading-relaxed">
          Podés guardarlo igual: el tope avisa, no bloquea.
        </p>
      )}

      {cierra && (explicar || sinTope.length > 0) && (
        <button type="button" onClick={() => setVerDetalle(v => !v)}
                className="text-nota font-semibold text-brand-600 hover:text-brand-700 py-2">
          {verDetalle ? 'Ocultar detalle' : 'Ver detalle'}
        </button>
      )}

      {verDetalle && (
        <div className="space-y-1.5 animate-slide-up">
          {explicar && (
            <div className="rounded-lg bg-white/70 px-2 py-1.5">
              <p className="text-nota font-semibold text-gray-800">{POR_QUE_DISTINTOS.titulo}</p>
              <p className="text-nota text-gray-600 leading-relaxed mt-0.5">{POR_QUE_DISTINTOS.cuerpo}</p>
            </div>
          )}
          {sinTope.map(c => (
            <p key={`${c.tipo}-${c.id}`} className="text-nota text-gray-500 px-2">
              <span className="font-semibold tracking-wide">{c.medida}</span> · {c.etiqueta}: sin tope definido
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
