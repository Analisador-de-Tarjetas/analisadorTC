// src/components/UI/IdentidadDetectada.jsx
//
// v2.808.0: "¿QUIÉN ES?" — la misma pregunta en todas las entradas (foto,
// compartido, formulario, carga manual). No decide nada: muestra lo que dice
// `propuestaDeIdentidad` (utils/identidad.js) y guarda la DECISIÓN en el campo
// de control `_identidad` del movimiento. Lo que se escribe en la agenda lo
// arma `cambiosDeAgenda` recién al guardar.
//
//   🟢 reconocida  · si el nombre vino distinto, se dice cómo se reconoció
//   🟡 posible     · [SÍ, ES ESTA] [NO] — lo parcial nunca asocia solo
//   🆕 nueva       · [CREAR] [ASOCIAR A EXISTENTE] [DEJAR SIN ASOCIAR]
//   ⚠️ parecida    · [USAR EXISTENTE] [CREAR DE TODAS FORMAS]
import { useMemo, useState } from 'react'
import { useDirectorio } from '../../context/DirectorioContext'
import {
  propuestaDeIdentidad, categoriaPorDefecto, normalizarClaveEntidad, MOTIVOS, ROLES,
  alternativasDeIdentidad, identidadPorId, identidadParaGuardar, usaNombreDeLaFicha,
  nombreDelMovimiento, normalizarNombreEntidad,
} from '../../utils/identidad'

const icono = (tipo) => ROLES[tipo === 'comercio' ? 'comercio' : 'contacto'].emoji

// `minLetras`: en la carga manual el nombre se está escribiendo — no preguntar por "M".
export default function IdentidadDetectada({ data, onCambiar, minLetras = 0 }) {
  const { indice } = useDirectorio() || {}
  const [buscando, setBuscando] = useState(false)
  const [filtro, setFiltro] = useState('')
  const p = useMemo(() => propuestaDeIdentidad(data, indice), [data, indice])
  const decision = data?._identidad || null

  const opciones = useMemo(() => {
    if (!buscando || !indice) return []
    const k = normalizarClaveEntidad(filtro)
    return indice.entidades
      .filter(e => !e.archivada && (!k || normalizarClaveEntidad(e.nombre).includes(k)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .slice(0, 8)
  }, [buscando, filtro, indice])

  if (!p || p.nombre.length < minLetras) return null
  const rechazadas = decision?.rechazadas || []
  const decidir = (d, cambiosExtra = {}) => onCambiar({ _identidad: d ? { ...d, rechazadas } : (rechazadas.length ? { rechazadas } : null), ...cambiosExtra })
  const asociar = (ent) => {
    setBuscando(false)
    // la categoría de la identidad entra solo como valor POR DEFECTO
    const cat = categoriaPorDefecto(data, ent)
    decidir({ accion: 'asociar', id: ent.id, tipo: ent.tipo }, cat ? { categoria: cat } : {})
  }
  const rechazar = () => onCambiar({
    _identidad: { rechazadas: [...rechazadas, ...p.candidatos.map(c => ({ id: c.ent.id, tipo: c.ent.tipo }))] },
  })

  const buscador = buscando && (
    <div className="space-y-1.5" data-buscar-identidad>
      <input type="text" className="input text-aux" value={filtro} autoFocus aria-label="Buscar en la agenda"
             placeholder="Buscá en tu agenda…" onChange={(e) => setFiltro(e.target.value)} />
      {opciones.map(e => (
        <button key={`${e.tipo}:${e.id}`} type="button" onClick={() => asociar(e)}
                className="w-full px-3 py-2 rounded-lg bg-white border border-gray-200 text-left text-aux font-semibold text-gray-900 hover:bg-gray-50">
          {icono(e.tipo)} {e.nombre}
        </button>
      ))}
      {!opciones.length && <p className="text-nota text-gray-500">No hay nadie con ese nombre.</p>}
    </div>
  )

  // 🟢 reconocida
  if (p.estado === 'reconocida') {
    const aMano = decision?.accion === 'asociar'
    if (p.mismoNombre && !aMano) return null
    return (
      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200" data-identidad="reconocida">
        <p className="text-aux text-emerald-900 break-words">
          🔗 <span className="text-gray-700">«{p.nombre}»</span> es <strong>{icono(p.ent.tipo)} {p.ent.nombre}</strong>
        </p>
        <p className="text-nota text-emerald-800">
          {aMano ? 'Lo asociaste vos: la próxima vez se reconoce solo.' : MOTIVOS[p.resolucion.reason] || ''}
        </p>
        <CasillaNombreFicha data={data} onCambiar={onCambiar} />
        {aMano && (
          <button type="button" onClick={() => decidir(null)} className="text-nota font-semibold text-emerald-900 underline py-2">
            Deshacer
          </button>
        )}
      </div>
    )
  }

  // 🟡 posible coincidencia
  if (p.estado === 'posible') {
    return (
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2" data-identidad="posible">
        <p className="text-aux font-semibold text-amber-900">🟡 POSIBLE COINCIDENCIA</p>
        <p className="text-aux text-amber-900 break-words">«{p.nombre}» puede ser:</p>
        {p.candidatos.map(c => (
          <div key={`${c.ent.tipo}:${c.ent.id}`} className="flex items-center justify-between gap-2">
            <span className="min-w-0">
              <span className="text-aux font-semibold text-gray-900 block break-words">{icono(c.ent.tipo)} {c.ent.nombre}</span>
              <span className="text-nota text-amber-800 block">{MOTIVOS[c.motivo] || ''}</span>
            </span>
            <button type="button" onClick={() => asociar(c.ent)} data-si-es-esta
                    className="shrink-0 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-aux font-semibold">
              SÍ, ES ESTA
            </button>
          </div>
        ))}
        <button type="button" onClick={rechazar} data-no-es
                className="w-full px-3 py-2 rounded-lg bg-white border border-amber-300 text-aux font-semibold text-amber-900">
          NO, {p.candidatos.length > 1 ? 'ninguna' : 'es otra'}
        </button>
      </div>
    )
  }

  // ⚠️ parecida / 🆕 nueva
  const accion = decision?.accion || null
  const conParecida = p.parecidas.length > 0 && accion !== 'crear' && accion !== 'sinAsociar'
  const quien = p.tipo === 'comercio' ? 'comercio' : 'contacto'
  if (conParecida) {
    return (
      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2" data-identidad="parecida">
        <p className="text-aux font-semibold text-amber-900">⚠️ YA EXISTE UNA IDENTIDAD PARECIDA</p>
        <p className="text-aux text-amber-900 break-words">«{p.nombre}» se parece a:</p>
        {p.parecidas.map(ent => (
          <div key={`${ent.tipo}:${ent.id}`} className="flex items-center justify-between gap-2">
            <span className="text-aux font-semibold text-gray-900 min-w-0 break-words">{icono(ent.tipo)} {ent.nombre}</span>
            <button type="button" onClick={() => asociar(ent)} data-usar-existente
                    className="shrink-0 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-aux font-semibold">
              USAR EXISTENTE
            </button>
          </div>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => decidir({ accion: 'crear', tipo: p.tipo })} data-crear-igual
                  className="px-3 py-2 rounded-lg bg-white border border-amber-300 text-aux font-semibold text-amber-900">
            CREAR DE TODAS FORMAS
          </button>
          <button type="button" onClick={() => decidir({ accion: 'sinAsociar' })}
                  className="px-3 py-2 rounded-lg bg-white border border-gray-200 text-aux font-semibold text-gray-700">
            DEJAR SIN ASOCIAR
          </button>
        </div>
        <p className="text-nota text-amber-800">Si no elegís, se guarda sin tocar la agenda.</p>
      </div>
    )
  }

  const boton = (activo) => `px-2 py-2 rounded-lg border text-nota font-semibold ${activo
    ? 'bg-brand-600 border-brand-600 text-white' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`
  const creando = !accion || accion === 'crear'
  return (
    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 space-y-2" data-identidad="nueva">
      <p className="text-aux font-semibold text-blue-900">🆕 NUEVA IDENTIDAD DETECTADA</p>
      <p className="text-aux text-blue-900 break-words">
        «{p.nombre}» no está en tu agenda.{' '}
        {creando ? `Se va a guardar como ${quien} nuevo.` : accion === 'sinAsociar' ? 'Queda sin asociar.' : ''}
      </p>
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" className={boton(creando)} onClick={() => { setBuscando(false); decidir({ accion: 'crear', tipo: p.tipo }) }}>
          CREAR
        </button>
        <button type="button" className={boton(buscando)} onClick={() => setBuscando(b => !b)} data-asociar-existente>
          ASOCIAR A EXISTENTE
        </button>
        <button type="button" className={boton(accion === 'sinAsociar')} onClick={() => { setBuscando(false); decidir({ accion: 'sinAsociar' }) }}>
          DEJAR SIN ASOCIAR
        </button>
      </div>
      {buscador}
    </div>
  )
}

/**
 * v2.814.0: 🔗 "¿Es otro de tu agenda?" — va adentro de la fila del nombre
 * ("Para", "De", "Comercio") en la confirmación. Aunque el nombre ya se haya
 * reconocido, deja elegir OTRA identidad: los parecidos primero y un buscador.
 * Elegir = la misma decisión que "ASOCIAR" (`_identidad`): el movimiento
 * guarda la relación, el nombre del comprobante queda como vino y se aprende
 * como nombre de esa ficha al guardar.
 */
export function ElegirIdentidad({ data, onCambiar }) {
  const { indice } = useDirectorio() || {}
  const [filtro, setFiltro] = useState('')
  const p = useMemo(() => propuestaDeIdentidad(data, indice), [data, indice])
  const actual = p?.estado === 'reconocida' ? p.ent : null
  const parecidos = useMemo(() => p ? alternativasDeIdentidad(p.nombre, indice, { excluir: actual }) : [],
    [p, indice, actual])
  const opciones = useMemo(() => {
    const k = normalizarClaveEntidad(filtro)
    if (!k || !indice) return []
    return indice.entidades
      .filter(e => !e.archivada && normalizarClaveEntidad(e.nombre).includes(k)
        && !(actual && e.id === actual.id && e.tipo === actual.tipo))
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
      .slice(0, 6)
  }, [filtro, indice, actual])
  if (!p) return null
  const decision = data?._identidad || null
  const elegida = decision?.accion === 'asociar' ? identidadPorId(indice, decision.id, decision.tipo) : null
  const elegir = (ent) => {
    const cat = categoriaPorDefecto(data, ent)
    onCambiar({ _identidad: { accion: 'asociar', id: ent.id, tipo: ent.tipo, rechazadas: decision?.rechazadas || [],
                              ...(typeof decision?.usarNombre === 'boolean' ? { usarNombre: decision.usarNombre } : {}) },
                ...(cat ? { categoria: cat } : {}) })
    setFiltro('')
  }
  const fila = (ent, extra) => (
    <button key={`${ent.tipo}:${ent.id}`} type="button" onClick={() => elegir(ent)}
            className="w-full px-3 py-2 rounded-lg bg-white border border-gray-200 text-left hover:bg-gray-50">
      <span className="text-aux font-semibold text-gray-900 block break-words">{icono(ent.tipo)} {ent.nombre}</span>
      {extra && <span className="text-nota text-gray-500 block">{extra}</span>}
    </button>
  )
  return (
    <div className="mt-2 space-y-1.5" data-elegir-identidad>
      <CasillaNombreFicha data={data} onCambiar={onCambiar} />
      <p className="text-nota uppercase tracking-wide text-gray-500 font-semibold">🔗 ¿Es otro de tu agenda?</p>
      {elegida && (
        <p className="text-aux text-emerald-800" data-identidad-elegida>
          ✓ Va asociado a <strong>{elegida.nombre}</strong>. «{p.nombre}» queda como un nombre suyo.
        </p>
      )}
      {parecidos.length > 0 && <p className="text-nota text-gray-500">Parecidos:</p>}
      {parecidos.map(x => fila(x.ent, MOTIVOS[x.motivo] || ''))}
      <input type="text" className="input text-aux" value={filtro} aria-label="Buscar otro en la agenda"
             placeholder="Buscá en tu agenda…" onChange={(e) => setFiltro(e.target.value)} />
      {opciones.map(e => fila(e))}
      {filtro && !opciones.length && <p className="text-nota text-gray-500">No hay nadie con ese nombre.</p>}
    </div>
  )
}

/**
 * v2.815.0: 🏷️ "Guardar como «HAVANNA»" — el movimiento queda con el nombre
 * comercial de la ficha y el del comprobante en `nombre_detectado`. Arranca
 * con la preferencia de la ficha (`usarNombre`) y, al guardar, la ficha la
 * recuerda (`cambiosDeAgenda`). Solo aparece si los nombres son distintos.
 */
export function CasillaNombreFicha({ data, onCambiar }) {
  const { indice } = useDirectorio() || {}
  const ent = useMemo(() => identidadParaGuardar(data, indice), [data, indice])
  const crudo = normalizarNombreEntidad(data?.nombre_detectado || nombreDelMovimiento(data))
  if (!ent || !crudo || crudo.toLowerCase() === ent.nombre.toLowerCase()) return null
  const activa = usaNombreDeLaFicha(data, ent)
  return (
    <label className="flex items-start gap-2 py-2 cursor-pointer" data-nombre-ficha>
      <input type="checkbox" className="mt-0.5 accent-brand-600" checked={activa}
             onChange={(e) => onCambiar({ _identidad: { ...(data?._identidad || {}), usarNombre: e.target.checked } })} />
      <span className="text-aux text-gray-800">
        🏷️ Guardar como <strong>«{ent.nombre}»</strong> en Movimientos
        <span className="block text-nota text-gray-500">«{crudo}» queda como nombre detectado. La ficha lo recuerda para la próxima.</span>
      </span>
    </label>
  )
}
