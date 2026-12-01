// src/components/Analisis/tarjetas/ModalGruposTarjeta.jsx
//
// v2.457.0: agrupar los gastos de la tarjeta por rubro propio del hogar.
// Salió de TarjetasSuite.jsx.
import { useMemo, useState } from 'react'
import ModalBase from '../../UI/ModalBase'   // v2.392.0: el envoltorio de todos los modales, ahora compartido
import { gruposDelHogar, COLORES_GRUPO,
         COLOR_POR_DEFECTO, nuevoGrupoId, quitarGrupo,
         sugerenciasDeGrupos } from '../../../utils/gruposTarjeta'
import { guardarGruposTarjeta, guardarColoresPlan } from '../../../services/hogarService'
import {
  ESTILOS_PLAN,
  esCargoFinanciero,
  esRefiPlan,
  colorDeGrupo,
  coloresPlanDelHogar,
  grupoDeCuota,
  labelDeGrupo,
  ordenDeGrupo,
  } from '../../../utils/tarjetas'
import { confirmar } from '../../UI/Dialogos' // v2.456.0

export default function ModalGruposTarjeta({ hogar, setHogar, gastos = [], labelCategoria = (v) => v, onClose }) {
  const grupos = gruposDelHogar(hogar)
  // v2.381.0: los grupos ya existen en tus datos —los planes que usás, las
  // recargas, los cargos, las categorías—; esto los propone en vez de dejarte
  // frente a un campo vacío teniendo que inventarlos.
  const sugerencias = useMemo(
    () => sugerenciasDeGrupos({
      gastos, grupos, labelCategoria,
      esCargo: esCargoFinanciero, esRefi: esRefiPlan,
    }),
    [gastos, grupos, labelCategoria])
  const [nombre, setNombre] = useState('')
  const [icono,  setIcono ] = useState('🏷️')
  const [color,  setColor ] = useState(COLOR_POR_DEFECTO)
  const [editando, setEditando] = useState(null)   // id en edición
  const [saving, setSaving] = useState(false)
  const [error,  setError ] = useState(null)

  // v2.538.0: los colores de los PLANES (los del banco), que hasta ahora eran
  // fijos en el código. Se listan los planes que tenés de verdad, no una tabla
  // teórica: elegir el color de "18 cuotas" que nunca usaste no sirve de nada.
  const coloresPlan = coloresPlanDelHogar(hogar)
  const planesEnUso = useMemo(() => {
    const vistos = new Set()
    ;(gastos || []).forEach(c => vistos.add(grupoDeCuota(c, Number(c?.cuotas) || 1)))
    return [...vistos].sort(ordenDeGrupo)
  }, [gastos])
  const pintarPlan = async (plan, color) => {
    if (!hogar?.id) return
    const previos = coloresPlan
    const mapa = { ...previos }
    // Elegir el de fábrica es SACAR la clave, no guardarla: así el plan sigue
    // los colores de la app si algún día cambian.
    if (color === null) delete mapa[String(plan)]
    else mapa[String(plan)] = color
    setSaving(true); setError(null)
    try {
      setHogar(h => ({ ...(h || {}), coloresPlan: mapa }))
      await guardarColoresPlan(hogar.id, mapa, previos)
    } catch (e) {
      console.error(e)
      setHogar(h => ({ ...(h || {}), coloresPlan: previos }))
      setError('No pude guardar el color')
    } finally { setSaving(false) }
  }

  const guardar = async (lista) => {
    if (!hogar?.id) return
    setSaving(true); setError(null)
    const previos = hogar.gruposTarjeta || []
    try {
      // Optimista, como los bloques de categoría: recargar el hogar entero
      // dispararía el spinner de pantalla completa justo al tocar un botón.
      setHogar(h => ({ ...(h || {}), gruposTarjeta: lista }))
      await guardarGruposTarjeta(hogar.id, lista)
    } catch (e) {
      console.error(e)
      setHogar(h => ({ ...(h || {}), gruposTarjeta: previos }))
      setError('No pude guardar los grupos')
    } finally { setSaving(false) }
  }

  const agregar = async () => {
    const n = nombre.trim()
    if (!n) { setError('Poné un nombre'); return }
    if (grupos.some(g => g.nombre.toLowerCase() === n.toLowerCase())) {
      setError('Ya tenés un grupo con ese nombre'); return
    }
    await guardar([...grupos, {
      id: nuevoGrupoId(), nombre: n, icono: icono.trim() || '🏷️', color,
      orden: grupos.length,
    }])
    setNombre(''); setIcono('🏷️'); setColor(COLOR_POR_DEFECTO)
  }

  const agregarSugerida = async (sug) => {
    setError(null)
    await guardar([...grupos, {
      id: nuevoGrupoId(), nombre: sug.nombre, icono: sug.icono, color: sug.color,
      orden: grupos.length,
    }])
  }

  const renombrar = async (id, campos) => {
    await guardar(grupos.map(g => g.id === id ? { ...g, ...campos } : g))
    setEditando(null)
  }

  const borrar = async (g) => {
    if (!await confirmar(`¿Borrar el grupo "${g.nombre}"?\n\nLos gastos que lo tenían no se borran: quedan sin grupo.`)) return
    await guardar(quitarGrupo(grupos, g.id))
  }

  return (
    <ModalBase titulo="🏷️ Mis grupos de gasto" onClose={onClose}
               color="from-slate-700 to-slate-900"
               sub="Para separar los gastos de tarjeta con tus propios nombres">

      <p className="text-aux text-gray-500 leading-relaxed">
        El plan de cuotas lo decide el banco y dice <strong>cómo</strong> lo pagás. Estos grupos los
        armás vos y dicen <strong>qué es</strong>: dos compras en 3 cuotas pueden ser el súper y una
        llanta, y hoy aparecen juntas. En el detalle de cada tarjeta elegís con cuál de los dos
        criterios querés ver la lista.
      </p>

      {sugerencias.length > 0 && (
        <div className="p-3 rounded-xl bg-brand-50 border border-brand-200 space-y-2">
          <p className="text-aux font-semibold text-brand-800">
            ✨ Sugerencias de tus propias tarjetas
          </p>
          <p className="text-aux text-brand-800 leading-relaxed">
            Salen de lo que ya tenés cargado, ordenadas por la plata que representa cada una.
            Tocá para crearla; después le cambiás el nombre, el emoji o el color si querés.
          </p>
          <div className="space-y-1.5">
            {sugerencias.map(sug => {
              const est = ESTILOS_PLAN[sug.color] || ESTILOS_PLAN.slate
              return (
                <button key={sug.nombre} type="button" disabled={saving}
                        onClick={() => agregarSugerida(sug)}
                        className="w-full flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-gray-200 hover:border-brand-300 text-left transition-colors disabled:opacity-50">
                  <span className="min-w-0">
                    <span className={`text-aux font-semibold px-2 py-0.5 rounded-full ${est.chip}`}>
                      {sug.icono} {sug.nombre}
                    </span>
                    <span className="block text-nota text-gray-500 mt-1 truncate">
                      {sug.cantidad} {sug.cantidad === 1 ? 'gasto' : 'gastos'} · {sug.motivo}
                    </span>
                  </span>
                  <span className="text-aux text-brand-600 font-semibold flex-shrink-0">+ Crear</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* v2.538.0: el color de cada plan de cuotas. Los grupos ya se elegían
          acá; los planes no se podían tocar en ningún lado. */}
      {planesEnUso.length > 0 && (
        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
          <p className="text-aux font-semibold text-gray-700">🎨 El color de cada plan</p>
          <p className="text-aux text-gray-500 leading-relaxed">
            Son los de "▭ Por plan de cuotas". Vienen puestos para que se distingan entre sí;
            si te sirve otro, cambialo. Tocá el color que ya tiene para volver al de fábrica.
          </p>
          <div className="space-y-1.5">
            {planesEnUso.map(plan => {
              const actual = colorDeGrupo(plan, coloresPlan)
              const propio = !!coloresPlan[String(plan)]
              return (
                <div key={String(plan)} className="p-2 rounded-xl bg-white border border-gray-200 space-y-1.5">
                  <p className={`text-aux font-semibold px-2 py-0.5 rounded-full inline-block ${
                    (ESTILOS_PLAN[actual] || ESTILOS_PLAN.slate).chip}`}>
                    {labelDeGrupo(plan, 0).replace(/ · 0$/, '')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {COLORES_GRUPO.map(c => {
                      const e2 = ESTILOS_PLAN[c.id] || ESTILOS_PLAN.slate
                      const elegido = actual === c.id
                      return (
                        <button key={c.id} type="button" disabled={saving}
                                title={elegido && propio ? `${c.label} — tocá para volver al de fábrica` : c.label}
                                onClick={() => pintarPlan(plan, elegido && propio ? null : c.id)}
                                className={`px-2 py-2 rounded-full text-nota ${e2.chip} ${
                                  elegido ? 'ring-2 ring-gray-500' : 'opacity-60'}`}>
                        {c.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
        <p className="text-aux font-semibold text-gray-700">O armá uno a tu gusto</p>
        <div className="flex gap-2">
          <input className="input w-16 text-center" value={icono} maxLength={4}
                 onChange={(e) => setIcono(e.target.value)} placeholder="🏷️" title="Un emoji" />
          <input className="input flex-1" value={nombre} maxLength={24}
                 onChange={(e) => { setNombre(e.target.value); setError(null) }}
                 placeholder="Casa, Auto, Regalos…" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {COLORES_GRUPO.map(c => {
            const est = ESTILOS_PLAN[c.id] || ESTILOS_PLAN.slate
            return (
              <button key={c.id} type="button" onClick={() => setColor(c.id)}
                      title={c.label}
                      className={`px-2.5 py-2 rounded-full text-aux font-medium transition-all ${est.chip} ${
                        color === c.id ? 'ring-2 ring-offset-1 ring-gray-500' : 'opacity-60'
                      }`}>{c.label}</button>
            )
          })}
        </div>
        <button onClick={agregar} disabled={saving || !nombre.trim()}
                className="btn-primary w-full justify-center text-aux disabled:opacity-50">
          {saving ? 'Guardando…' : '➕ Agregar grupo'}
        </button>
      </div>

      {error && (
        <p className="text-aux text-rose-700 bg-rose-50 border border-rose-100 rounded-lg p-2.5">{error}</p>
      )}

      {grupos.length === 0 ? (
        <p className="text-aux text-gray-500 text-center py-4 leading-relaxed">
          Todavía no tenés ninguno. Empezá por dos o tres bien distintos entre sí — muchos grupos
          chiquitos cansan más de lo que ordenan.
        </p>
      ) : (
        <div className="space-y-1.5">
          {grupos.map(g => {
            const est = ESTILOS_PLAN[g.color] || ESTILOS_PLAN.slate
            return editando === g.id ? (
              <div key={g.id} className="p-2.5 rounded-xl border border-gray-300 bg-white space-y-2">
                <div className="flex gap-2">
                  <input className="input w-16 text-center" defaultValue={g.icono} maxLength={4}
                         id={`ico-${g.id}`} />
                  <input className="input flex-1" defaultValue={g.nombre} maxLength={24}
                         id={`nom-${g.id}`} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COLORES_GRUPO.map(c => {
                    const e2 = ESTILOS_PLAN[c.id] || ESTILOS_PLAN.slate
                    return (
                      <button key={c.id} type="button"
                              onClick={() => renombrar(g.id, { color: c.id })}
                              className={`px-2 py-2 rounded-full text-nota ${e2.chip} ${
                                g.color === c.id ? 'ring-2 ring-gray-500' : 'opacity-60'}`}>
                        {c.label}
                      </button>
                    )
                  })}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setEditando(null)} className="btn-secondary flex-1 justify-center text-aux">Cancelar</button>
                  <button className="btn-primary flex-1 justify-center text-aux"
                          onClick={() => renombrar(g.id, {
                            nombre: (document.getElementById(`nom-${g.id}`)?.value || g.nombre).trim(),
                            icono:  (document.getElementById(`ico-${g.id}`)?.value || g.icono).trim() || '🏷️',
                          })}>Guardar</button>
                </div>
              </div>
            ) : (
              <div key={g.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200">
                <span className={`text-aux font-semibold px-2 py-0.5 rounded-full ${est.chip}`}>
                  {g.icono} {g.nombre}
                </span>
                <span className="flex gap-1 flex-shrink-0">
                  <button onClick={() => setEditando(g.id)}
                          className="px-2 py-2 rounded-lg text-aux text-gray-500 hover:bg-gray-200">✏️</button>
                  <button onClick={() => borrar(g)}
                          className="px-2 py-2 rounded-lg text-aux text-gray-500 hover:bg-rose-100 hover:text-rose-600">🗑️</button>
                </span>
              </div>
            )
          })}
        </div>
      )}

      <p className="text-aux text-gray-500 leading-relaxed">
        Para colgarle un grupo a un gasto: en el detalle de la tarjeta, ⚙️ del movimiento → 🏷️ Mi
        grupo. Borrar un grupo no borra ningún gasto: los que lo tenían quedan “sin grupo”.
      </p>

      <button onClick={onClose} className="btn-secondary w-full justify-center">Cerrar</button>
    </ModalBase>
  )
}

// ═══ Salud del endeudamiento (v2.254.0) ═══
