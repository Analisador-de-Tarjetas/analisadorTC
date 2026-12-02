// src/components/UI/AvisoVersion.jsx
// Analisador: copiado del Gestor; el aviso va abajo de todo (acá no hay barra de navegación abajo) y
// el botón "Actualizar" es una franja grande, fácil de tocar.
//
// v2.444.0: "HAY UNA VERSIÓN NUEVA".
//
// Faltaba esto y era un agujero grande: la app no tenía ninguna manera de
// enterarse de que se publicó una versión nueva mientras estaba abierta.
//
//   · el modal de novedades corre en el `useEffect` de montaje — o sea al
//     CARGAR el bundle, no después
//   · el service worker no avisaba nada
//   · nadie le preguntaba al servidor
//
// La solución es la más simple que funciona: el build deja un `version.json`
// con la versión publicada (ver `vite.config.js`) y esto lo consulta. Tres
// momentos, elegidos para no molestar: al abrir, cada vez que volvés a la app
// después de tenerla en segundo plano —que es cuando de verdad puede haber
// cambiado— y una vez por hora si la dejás abierta.
//
// v2.446.0: Y SE CURA SOLA AL ARRANCAR.
//
// Apareció un caso peor que el de no enterarse: abrir la app desde el ícono y
// que arrancara en una versión de hace meses, sacada de la caché del service
// worker (ver `src/sw.plantilla.js`). Aquello se arregló de raíz, pero un
// arranque viejo puede pasar igual —una caché que sobrevivió, un teléfono que
// estuvo meses sin abrirla— y ahí un cartel no alcanza: lo que estás mirando
// ya es la versión equivocada.
//
// Entonces: si al ARRANCAR se detecta que la versión no es la publicada, se
// recarga sola una vez. Es seguro justamente porque es el arranque — todavía
// no escribiste nada que se pueda perder. De ahí en más, si sale una versión
// mientras estás usando la app, se avisa y decidís vos: recargar de sorpresa
// en el medio te borraría el gasto que estabas cargando.
//
// El `sessionStorage` es el freno: si la recarga no alcanzara para actualizar
// (un proxy raro, la caché del navegador), sin eso quedaría recargando en
// bucle para siempre.
import { useState, useEffect, useRef, useCallback } from 'react'
import { APP_VERSION } from '../../data/version'
// v2.595.0: la decisión vive afuera y la comparten el cartel, el panel de
// Ajustes y la prueba. Antes la prueba tenía su propia copia escrita a mano —
// o sea que no podía fallar aunque este componente se rompiera entero.
import { queHacerConLaVersion, seAcabaDeActualizar } from '../../utils/versionApp'

const CADA_HORA = 60 * 60 * 1000
const YA_INTENTE = 'gf_recarga_version'

export default function AvisoVersion() {
  const [nueva, setNueva] = useState(null)
  // v2.623.0: la recarga automática del arranque ya pasó y salió bien
  const [actualizada, setActualizada] = useState(null)
  const arranque = useRef(true)

  const mirar = useCallback(async () => {
    let publicada = null
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      if (!res.ok) return                       // en `npm run dev` no existe
      publicada = (await res.json())?.version
    } catch {
      return   // sin señal no es un problema: se vuelve a mirar la próxima vez
    }
    let yaIntente = null
    try { yaIntente = sessionStorage.getItem(YA_INTENTE) } catch { /* modo privado */ }

    const queHacer = queHacerConLaVersion({
      corriendo: APP_VERSION, publicada, esArranque: arranque.current, yaIntente,
    })
    if (queHacer === 'nada') return
    if (queHacer === 'recargar') {
      try { sessionStorage.setItem(YA_INTENTE, publicada) } catch { /* ignorar */ }
      window.location.reload()
      return
    }
    setNueva(publicada)
  }, [])

  // ─── v2.623.0: DECIR QUE SE ACTUALIZÓ ───
  //
  // Corre ANTES que `mirar()` y una sola vez: lee la marca que dejó la recarga
  // del arranque y la borra, así el cartel sale una vez y no en cada render.
  useEffect(() => {
    let yaIntente = null
    try { yaIntente = sessionStorage.getItem(YA_INTENTE) } catch { /* modo privado */ }
    if (!seAcabaDeActualizar(APP_VERSION, yaIntente)) return
    try { sessionStorage.removeItem(YA_INTENTE) } catch { /* ignorar */ }
    setActualizada(APP_VERSION)
    // Se va solo: es una confirmación, no algo que haya que atender.
    const t = setTimeout(() => setActualizada(null), 8000)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    mirar().finally(() => { arranque.current = false })

    const cada = setInterval(mirar, CADA_HORA)
    const alVolver = () => { if (document.visibilityState === 'visible') mirar() }
    document.addEventListener('visibilitychange', alVolver)

    // v2.446.0: el service worker avisa apenas activa una versión nueva. Es la
    // señal más rápida que hay; no hay que esperar a la próxima consulta.
    const delSW = (e) => { if (e.data?.tipo === 'version-nueva') mirar() }
    navigator.serviceWorker?.addEventListener?.('message', delSW)

    return () => {
      clearInterval(cada)
      document.removeEventListener('visibilitychange', alVolver)
      navigator.serviceWorker?.removeEventListener?.('message', delSW)
    }
  }, [mirar])

  // ⚠️ El de "hay una versión nueva" manda: si los dos pudieran salir juntos,
  // el verde ("ya estás al día") taparía al que pide acción.
  if (!nueva && actualizada) {
    return (
      <div className="fixed bottom-4 left-3 right-3 z-[96] animate-slide-up sm:left-auto sm:right-4 sm:max-w-sm">
        <div className="rounded-xl bg-emerald-600 text-white shadow-lg px-3 py-2.5 flex items-center gap-2">
          <span className="text-titulo flex-shrink-0 leading-none">✅</span>
          <div className="min-w-0 flex-1">
            <p className="text-aux font-semibold">Se actualizó sola</p>
            <p className="text-nota text-white/80">Ya estás en la v{actualizada}</p>
          </div>
          <button onClick={() => setActualizada(null)}
                  className="toque text-white/70 hover:text-white text-aux flex-shrink-0">✕</button>
        </div>
      </div>
    )
  }

  if (!nueva) return null

  return (
    <div className="fixed bottom-4 left-3 right-3 z-[96] animate-slide-up sm:left-auto sm:right-4 sm:max-w-sm">
      <div className="rounded-2xl bg-brand-600 text-white shadow-xl p-3 space-y-2.5" data-aviso-version>
        <div className="flex items-center gap-2.5">
          <span className="text-2xl flex-shrink-0 leading-none">🎉</span>
          <div className="min-w-0 flex-1">
            <p className="text-cuerpo font-semibold">Hay una versión nueva</p>
            <p className="text-aux text-white/80">Estás en la v{APP_VERSION} · salió la v{nueva}</p>
          </div>
          <button onClick={() => setNueva(null)} aria-label="Ahora no"
                  className="toque text-white/70 hover:text-white text-cuerpo flex-shrink-0 px-1">✕</button>
        </div>
        <button onClick={() => window.location.reload()} data-actualizar
                className="w-full py-3 rounded-xl bg-white text-brand-700 text-cuerpo font-bold hover:bg-brand-50 active:bg-brand-100 transition-colors">
          🔄 Actualizar ahora
        </button>
      </div>
    </div>
  )
}
