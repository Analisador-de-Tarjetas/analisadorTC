// src/components/Categorias/SelectCategoria.jsx
// v2.250.0: un <select> de categorías que además deja CREAR una nueva ahí
// mismo, sin tener que irse a Admin → Categorías y volver.
//
// v2.266.0: ahora se elige en DOS pasos —primero el bloque, después la
// categoría de ese bloque—. Con 20+ categorías en una sola lista había que
// leerlas todas cada vez; partiéndolas por bloque, la segunda lista tiene 2 o
// 3 opciones y la elección se vuelve casi automática.
//
// Hay dos variantes, porque no en todos lados entran dos selects:
//   · completa (la de siempre): bloque arriba, categoría abajo. Es la de los
//     formularios de carga y edición.
//   · compacta: UN solo select, pero con las categorías agrupadas por bloque
//     con <optgroup>. Va donde el espacio no da —la edición al vuelo dentro de
//     una fila de la tabla, o el select transparente encima del chip del
//     detalle—. Mismo criterio de bloques, misma lectura, un solo control.
//
// Es un reemplazo directo del `<select>{categorias.map(...)}</select>` que
// estaba repetido por toda la app. La única diferencia con un select común:
// `onChange` recibe el VALOR ya listo (no el evento), porque la opción
// "➕ Nueva categoría" nunca tiene que llegarle al que guarda.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useCategorias } from '../../context/CategoriasContext'
// v2.460.0: el bloque VISIBLE, no el guardado: ahora los bloques pueden ser
// propios del hogar, y si borraste el bloque de una categoría igual tiene que
// seguir apareciendo (en "Sin agrupar").
import { agruparCategorias, grupoVisibleDeCategoria, bloqueInfo, sirveParaDireccion } from '../../data/gruposCategoria'
import { useHogar } from '../../context/HogarContext' // v2.294.0
import ModalCategoria from './ModalCategoria'
import ModalTilesCategoria from './ModalTilesCategoria' // v2.908.0

export const VALOR_NUEVA = '__nueva_categoria__'

export default function SelectCategoria({
  value,
  onChange,          // (value: string) => void
  className = 'input',
  disabled = false,
  autoFocus = false,
  onBlur,
  onClick,
  ariaLabel = 'Categoría',
  soloDireccion = null, // 'egreso' | 'ingreso' → filtra las que no aplican
  compacta = false,     // v2.266.0: un solo select con <optgroup> por bloque
  children,             // opciones extra (ej: un placeholder al principio)
  // v2.908.0: 🔲 el botón "Ver en tiles" (la misma lista, en tiles por
  // bloque). Por defecto en la completa (las cargas); la compacta lo pide,
  // porque a veces va transparente encima de un chip o adentro de una fila.
  tiles = null,
  // ⚠️ v2.523.0: acá NO se calculan topes.
  //
  // La v2.519.0 dibujaba dos barras abajo del selector y la v2.521.0 puso otra
  // abajo del de finalidad: tres barras, tres cuentas distintas, y en ningún
  // lado decía que eran el MISMO gasto mirado de dos formas. Ahora el impacto
  // se muestra una sola vez, después de elegir categoría Y finalidad, con
  // <ImpactoDelGasto> — que lee la única función central (`utils/impacto.js`).
}) {
  // `|| {}`: se dibuja también fuera de los proveedores (control de anchos)
  const { categorias = [] } = useCategorias() || {}
  const { hogar } = useHogar() || {}   // v2.294.0: los bloques renombrados
  const [creando, setCreando] = useState(false)
  const [verTiles, setVerTiles] = useState(false)
  const conTiles = tiles ?? !compacta
  // El modal roba el foco y dispara el blur del select. Si el que nos usa
  // desmonta el select en su onBlur (la edición inline de Movimientos hace
  // exactamente eso), el modal se iría con él. Mientras creamos, tapamos.
  const creandoRef = useRef(false)

  // v2.820.0: con el bloque, no solo con `direccion` (ver `sirveParaDireccion`)
  // v2.833.0: una categoría HISTÓRICA (Panadería, que se partió en Hogar /
  // Trabajo) no se ofrece — salvo la que ya tiene el movimiento, para que
  // editar uno viejo no lo deje en blanco.
  const lista = useMemo(() => (soloDireccion
    ? categorias.filter(c => sirveParaDireccion(c, soloDireccion, hogar?.bloquesCategoria))
    : categorias).filter(c => !c.historica || c.value === value),
    [categorias, soloDireccion, hogar?.bloquesCategoria, value])

  // Los bloques que TIENEN categorías, en el orden canónico
  const bloques = useMemo(() => agruparCategorias(lista, undefined, undefined, hogar?.bloquesCategoria),
    [lista, hogar?.bloquesCategoria])

  const catDelValor = useMemo(
    () => (value ? lista.find(c => c.value === value) || null : null), [lista, value])

  // El bloque abierto. Arranca en el de la categoría que ya venía elegida, así
  // editar un movimiento no obliga a rearmar el camino.
  const [grupo, setGrupo] = useState(
    () => (catDelValor ? grupoVisibleDeCategoria(catDelValor, hogar?.bloquesCategoria) : ''))
  // Si el valor cambia desde afuera (el botón "💡 Sugerido: … — usar", por
  // ejemplo), el bloque tiene que seguirlo o quedarían diciendo cosas distintas.
  useEffect(() => {
    if (catDelValor) setGrupo(grupoVisibleDeCategoria(catDelValor, hogar?.bloquesCategoria))
  }, [catDelValor, hogar?.bloquesCategoria])

  // Si la categoría guardada quedó fuera del filtro (o se borró), igual hay que
  // poder verla: si no, el select mostraría otra cosa y al guardar la pisaría.
  const faltante = value && value !== VALOR_NUEVA && !catDelValor
    ? categorias.find(c => c.value === value)
    : null
  // v2.764.0: ⚠️ un valor que no es NINGUNA opción (un 'otro' que en este hogar
  // no existe) cuenta como vacío. Si no, el <select> nativo mostraba la PRIMERA
  // categoría sin haberla elegido: se veía "Farmacia", se guardaba "otro", y al
  // reabrir el movimiento estaba en blanco otra vez.
  const efectivo = value && (catDelValor || faltante) ? value : ''

  const delGrupo = useMemo(
    () => lista.filter(c => grupoVisibleDeCategoria(c, hogar?.bloquesCategoria) === grupo),
    [lista, grupo, hogar?.bloquesCategoria])

  const handleChange = (e) => {
    const v = e.target.value
    if (v === VALOR_NUEVA) {
      creandoRef.current = true
      setCreando(true)
      return
    }
    onChange?.(v)
  }

  // Cambiar de bloque limpia la categoría: la que estaba elegida vivía en el
  // bloque anterior, y dejarla puesta mientras abajo se listan otras es la
  // forma más rápida de guardar cualquier cosa sin darte cuenta.
  const cambiarGrupo = (g) => {
    setGrupo(g)
    if (value && (!catDelValor || grupoVisibleDeCategoria(catDelValor, hogar?.bloquesCategoria) !== g))
      onChange?.('')
  }

  const cerrarCreacion = (nueva) => {
    setCreando(false)
    creandoRef.current = false
    if (nueva?.value) onChange?.(nueva.value)
    else onBlur?.() // se arrepintió: que el de arriba cierre como cerraría siempre
  }

  const modal = (<>
    {creando && <ModalCategoria grupoInicial={grupo || null} onClose={cerrarCreacion} />}
    {verTiles && (
      <ModalTilesCategoria bloques={bloques} value={efectivo} titulo={ariaLabel}
                           onElegir={(v) => { setVerTiles(false); onChange?.(v) }}
                           onNueva={() => { setVerTiles(false); creandoRef.current = true; setCreando(true) }}
                           onClose={() => setVerTiles(false)} />
    )}
  </>)
  const botonTiles = conTiles && (
    <button type="button" onClick={() => setVerTiles(true)} disabled={disabled} data-ver-tiles-categoria
            aria-label={`${ariaLabel}: ver en tiles`}
            className="shrink-0 py-2 px-2.5 rounded-lg border border-gray-200 bg-white text-aux font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50">
      🔲 Tiles
    </button>
  )

  // ── Variante compacta: un solo control, agrupado por bloque ──
  if (compacta) {
    const select = (
        <select
          className={className}
          value={efectivo}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={handleChange}
          onBlur={(e) => { if (!creandoRef.current) onBlur?.(e) }}
          onClick={onClick}
          aria-label={ariaLabel}
        >
          {children}
          {!efectivo && !children && <option value="">— Elegí la categoría —</option>}
          {faltante && <option value={faltante.value}>{faltante.label}</option>}
          {bloques.map(b => (
            <optgroup key={b.id} label={`${b.icono} ${b.nombre}`}>
              {b.categorias.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </optgroup>
          ))}
          <option value={VALOR_NUEVA}>➕ Nueva categoría…</option>
        </select>
    )
    return (
      <>
        {conTiles ? <div className="flex items-stretch gap-1.5 min-w-0 [&>select]:flex-1 [&>select]:min-w-0">{select}{botonTiles}</div> : select}
        {modal}
      </>
    )
  }

  // ── Variante completa: bloque primero, categoría después ──
  return (
    <>
      <div
        className="space-y-1.5"
        // El foco se mueve entre los dos selects todo el tiempo: avisamos que
        // se fue solo cuando salió de los dos.
        onBlur={(e) => {
          if (creandoRef.current) return
          if (e.currentTarget.contains(e.relatedTarget)) return
          onBlur?.(e)
        }}
      >
        <select
          className={className}
          value={grupo}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={(e) => cambiarGrupo(e.target.value)}
          onClick={onClick}
          aria-label="Bloque de la categoría"
        >
          <option value="">— ¿De qué es? Elegí el bloque —</option>
          {bloques.map(b => (
            <option key={b.id} value={b.id}>
              {b.icono} {b.nombre} · {b.categorias.length}
            </option>
          ))}
        </select>

        <select
          className={className}
          value={efectivo}
          disabled={disabled || !grupo}
          onChange={handleChange}
          onClick={onClick}
          aria-label={ariaLabel}
        >
          {children}
          {!efectivo && <option value="">
            {grupo ? '— Elegí la categoría —' : '— Primero elegí el bloque —'}
          </option>}
          {faltante && <option value={faltante.value}>{faltante.label}</option>}
          {delGrupo.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          {grupo && <option value={VALOR_NUEVA}>➕ Nueva categoría en este bloque…</option>}
        </select>

        {grupo && !efectivo && (
          <p className="text-aux text-gray-500 leading-relaxed">{bloqueInfo(grupo, hogar?.bloquesCategoria).ayuda}</p>
        )}
        {botonTiles && <div className="flex justify-end">{botonTiles}</div>}
      </div>

      {modal}
    </>
  )
}
