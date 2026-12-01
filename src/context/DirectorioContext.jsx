// src/context/DirectorioContext.jsx
// Estado global de contactos + comercios (entidades persistentes).
// Reemplaza al viejo SugerenciasContext.

import { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useAuth }  from './AuthContext'
import { useHogar } from './HogarContext'
import {
  crearContacto,
  actualizarContacto,
  eliminarContacto,
} from '../services/contactosService'
import {
  crearComercio,
  actualizarComercio,
  eliminarComercio,
} from '../services/comerciosService'
import { indiceDeIdentidades, cambiosDeAgenda, agruparMovimientos, estadisticasDeIdentidad,
         unificarIdentidades, movimientosAReasociar } from '../utils/identidad' // v2.808.0
import { ordenComprobantes, actualizarComprobante } from '../services/comprobantesService'
import { escucharVarias } from '../services/escucha' // v2.432.0
import { recordarComprobantes } from '../services/ticketsEnMemoria' // v2.869.0
import { asociarLoCargado } from '../services/eventosCarga' // v3.9.0

// El orden de siempre: alfabético por nombre
const porNombre = (a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''))

const DirectorioContext = createContext(null)

export function DirectorioProvider({ children }) {
  const { user }  = useAuth()
  const { hogar } = useHogar()
  const [contactos,    setContactos   ] = useState([])
  const [comercios,    setComercios   ] = useState([])
  const [comprobantes, setComprobantes] = useState([])
  const [loading,      setLoading     ] = useState(true)
  // v2.432.0: la primera carga tapa la pantalla; las de después, no
  const yaCargo = useRef(false)

  // v2.432.0: EN VIVO (ver `services/escucha.js`).
  //
  // Acá es donde más se nota y donde más se ahorra: `comprobantes` es la
  // colección grande, y antes CADA guardado la releía entera para refrescar la
  // pantalla. Con la escucha, la lectura completa pasa una sola vez al
  // conectarse y después solo viaja el movimiento que cambió.
  useEffect(() => {
    if (!hogar?.id) {
      setContactos([]); setComercios([]); setComprobantes([])
      setLoading(false)
      return
    }
    if (!yaCargo.current) setLoading(true)

    return escucharVarias(hogar.id, [
      // v2.869.0: también a la memoria de tickets (actualizarComprobante la usa)
      { coleccion: 'comprobantes', onDatos: (l) => { recordarComprobantes(l); setComprobantes(l) }, ordenar: ordenComprobantes },
      { coleccion: 'contactos',    onDatos: setContactos,    ordenar: porNombre },
      { coleccion: 'comercios',    onDatos: setComercios,    ordenar: porNombre },
    ], {
      onError: (err) => console.error('Error escuchando el directorio:', err),
      onListo: () => { yaCargo.current = true; setLoading(false) },
    })
  // ⚠️ v2.713.0: el ID, no el objeto — ver services/escucha.js
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hogar?.id])

  /** v2.432.0: no-op — la escucha ya tiene el dato. Ver ColegioContext. */
  const recargar = useCallback(async () => {}, [])


  // v2.808.0: el maestro de identidades, armado UNA vez por agenda. Con las
  // listas crudas (no las "conStats", que cambian con cada comprobante).
  const indice = useMemo(() => indiceDeIdentidades({ contactos, comercios }), [contactos, comercios])

  // ⚠️ v2.810.0: UN agrupador para toda la Agenda (`agruparMovimientos`). Antes
  // la lista de contactos comparaba exacto, la de comercios con variantes, y el
  // detalle con `includes()`: el mismo contacto tenía un número en la tarjeta y
  // otro adentro. Ahora cada movimiento va a UNA identidad (su asociación, o lo
  // que se reconoce seguro: nombre, alias, variante, CBU, CUIT), en una pasada.
  // Fuera: internos, ajustes, rendimientos, recargas y pago del resumen.
  const grupos = useMemo(() => agruparMovimientos(comprobantes, indice), [comprobantes, indice])

  const contactosConStats = useMemo(() => contactos.map(c => {
    const st = estadisticasDeIdentidad(grupos.get(`contacto:${c.id}`))
    return { ...c, ...st, tipoIdentidad: 'contacto',
             subtitulo: [c.alias, c.banco, c.cuit].filter(Boolean).join(' · ') }
  }), [contactos, grupos])

  // Un comercio mide lo que se le PAGÓ: `total` y `count` son del gasto.
  const comerciosConStats = useMemo(() => comercios.map(c => {
    const st = estadisticasDeIdentidad(grupos.get(`comercio:${c.id}`))
    return { ...c, ...st, tipoIdentidad: 'comercio', total: st.gastado, count: st.countEnviado,
             subtitulo: [c.alias, c.medioPagoFrecuente].filter(Boolean).join(' · ') }
  }), [comercios, grupos])

  // Lista de bancos para autocomplete
  const bancos = useMemo(() => {
    const set = new Map()
    comprobantes.forEach(c => {
      if (c.banco_origen)  set.set(c.banco_origen.trim(),  (set.get(c.banco_origen.trim())  || 0) + 1)
      if (c.banco_destino) set.set(c.banco_destino.trim(), (set.get(c.banco_destino.trim()) || 0) + 1)
    })
    const predef = ['Brubank','Naranja X','Mercado Pago','MODO','Banco Nación','Banco Galicia','Banco Santander','BBVA','Uala','Personal Pay','Banco de Tucumán','Banco Macro']
    predef.forEach(p => { if (!set.has(p)) set.set(p, 0) })
    return [...set.entries()].map(([nombre, count]) => ({ nombre, count })).sort((a,b) => b.count - a.count)
  }, [comprobantes])

  // ── CRUD Contactos ──
  const crearC = async (datos) => {
    if (!hogar) return
    const id = await crearContacto(datos, hogar.id, user)
    await recargar()
    return id
  }
  const editarC = async (id, datos) => {
    await actualizarContacto(id, datos)
    await recargar()
  }
  const eliminarC = async (id) => {
    await eliminarContacto(id)
    await recargar()
  }

  // ── CRUD Comercios ──
  const crearM = async (datos) => {
    if (!hogar) return
    const id = await crearComercio(datos, hogar.id, user)
    await recargar()
    return id
  }
  const editarM = async (id, datos) => {
    await actualizarComercio(id, datos)
    await recargar()
  }
  const eliminarM = async (id) => {
    await eliminarComercio(id)
    await recargar()
  }
  // ── v2.810.0: IDENTIDADES (contacto o comercio, cada una con su `tipo`) ──
  const editarIdentidad = (tipo, id, cambio) =>
    (tipo === 'comercio' ? actualizarComercio : actualizarContacto)(id, cambio)
  /**
   * FUSIONAR IDENTIDADES: el origen pasa a ser parte del destino (sus nombres
   * quedan como variantes, sus datos completan los que faltan), los
   * movimientos asociados a mano al origen pasan al destino, y el origen se
   * borra. Pueden ser de distinto tipo. Los importes no se tocan.
   */
  const fusionarIdentidades = async (origen, destino) => {
    const cambio = unificarIdentidades(origen, destino)
    if (!cambio) return
    await editarIdentidad(destino.tipo, destino.id, cambio)
    for (const m of movimientosAReasociar(comprobantes, origen, destino)) await actualizarComprobante(m.id, m.cambio)
    await (origen.tipo === 'comercio' ? eliminarComercio : eliminarContacto)(origen.id)
  }
  /** 📦 Archivar: se esconde de la lista, sigue reconociéndose. Nunca se borra. */
  const archivarIdentidad = (tipo, id, archivada = true) => editarIdentidad(tipo, id, { archivada })
  // v2.109.0: absorber un comercio dentro de otro (queda como variante)
  const fusionarM = (origen, destino) =>
    fusionarIdentidades({ ...origen, tipo: 'comercio' }, { ...destino, tipo: 'comercio' })

  // v2.117.0: convertir un CONTACTO en COMERCIO.
  //  - Si se pasa comercioDestino: el nombre del contacto (y su alias) se suman
  //    como variantes de ese comercio existente (ej: nombre del dueño).
  //  - Si no: se crea un comercio nuevo con los datos del contacto.
  // En ambos casos el contacto se elimina. Los movimientos no se tocan.
  const convertirContactoAComercio = async (contacto, comercioDestino = null) => {
    if (!hogar) return
    if (comercioDestino) {
      // v2.810.0: es una fusión entre tipos — misma regla que FUSIONAR IDENTIDADES
      await fusionarIdentidades({ ...contacto, tipo: 'contacto' }, { ...comercioDestino, tipo: 'comercio' })
      return
    } else {
      await crearComercio({
        nombre:    contacto.nombre?.trim() || '',
        alias:     contacto.alias?.trim()  || '',
        categoria: contacto.categoria || 'otro',
        notas:     contacto.notas || '',
        variantes: [],
      }, hogar.id, user)
    }
    if (contacto.id) await eliminarContacto(contacto.id)
    await recargar()
  }

  /**
   * Llamar después de guardar un comprobante.
   * v2.808.0: lo que se escribe en la agenda lo decide `cambiosDeAgenda`
   * (utils/identidad.js) con la DECISIÓN del usuario (`_identidad`): asociar
   * aprende el nombre como variante, crear crea, "dejar sin asociar" no toca
   * nada, y una posible coincidencia sin contestar tampoco — crear ahí sería
   * fabricar el duplicado. Busca en la agenda que ya está en memoria: antes
   * cada guardado releía la colección entera.
   */
  const onComprobanteGuardado = async (comprobante, { identidad = null } = {}) => {
    if (!hogar) return
    try {
      const ops = cambiosDeAgenda(comprobante, identidad ?? comprobante?._identidad ?? null, indice)
      for (const o of ops) {
        if (o.op === 'crear') {
          await (o.tipo === 'contacto' ? crearContacto : crearComercio)(o.datos, hogar.id, user)
        } else {
          await (o.tipo === 'contacto' ? actualizarContacto : actualizarComercio)(o.id, o.cambio)
        }
      }
    } catch (err) {
      console.error('Error en upsert contacto/comercio:', err)
    }
    // v3.9.0: 🎉 si la carga iba a un evento, se asocia ACÁ (las cinco puertas
    // pasan por este punto). El fallo queda anotado con el id del movimiento.
    try { await asociarLoCargado(comprobante, { hogarId: hogar.id, user }) }
    catch (err) { console.error('No se pudo asociar al evento:', err) }
  }

  return (
    <DirectorioContext.Provider value={{
      contactos:  contactosConStats,
      comercios:  comerciosConStats,
      comprobantes,
      bancos,
      loading,
      recargar,
      crearContacto:    crearC,
      editarContacto:   editarC,
      eliminarContacto: eliminarC,
      crearComercio:    crearM,
      editarComercio:   editarM,
      eliminarComercio: eliminarM,
      fusionarComercios: fusionarM,
      fusionarIdentidades,
      archivarIdentidad,
      editarIdentidad,
      grupos,
      convertirContactoAComercio,
      onComprobanteGuardado,
      indice,
    }}>
      {children}
    </DirectorioContext.Provider>
  )
}

export const useDirectorio = () => useContext(DirectorioContext)
