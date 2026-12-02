// v2.446.0: la lógica de "¿qué hago si estoy en una versión vieja?".
//
// Se prueba la DECISIÓN, que es lo que importa y lo que se puede romper:
// recargar sola al arrancar, avisar si ya estás usando la app, y no quedar
// nunca en un bucle de recargas.
import { describe, it, expect } from 'vitest'
// ⚠️ v2.595.0: se importa LA función que usa la app. Acá había una COPIA de la
// decisión, escrita a mano en este archivo ("la misma decisión que toma
// AvisoVersion"). Una prueba que copia lo que prueba no puede fallar: el
// componente se podía romper entero y esto seguía en verde.
import { queHacerConLaVersion as queHacer, demoraDelDeploy,
         seAcabaDeActualizar } from '../versionApp'

describe('versión vieja al arrancar', () => {
  it('si arranca con una versión vieja, se recarga sola', () => {
    // Es el caso que pasó: abrir desde el ícono y caer en una versión de hace
    // meses sacada de la caché. Un cartel no alcanza: lo que estás mirando ya
    // es la versión equivocada.
    expect(queHacer({ corriendo: '2.410.0', publicada: '2.446.0', esArranque: true, yaIntente: null }))
      .toBe('recargar')
  })

  it('no recarga dos veces por la misma versión: nunca queda en bucle', () => {
    expect(queHacer({ corriendo: '2.410.0', publicada: '2.446.0', esArranque: true, yaIntente: '2.446.0' }))
      .toBe('avisar')
  })

  it('si ya estabas usando la app, avisa y decidís vos', () => {
    // Recargar de sorpresa borraría el gasto a medio cargar
    expect(queHacer({ corriendo: '2.445.0', publicada: '2.446.0', esArranque: false, yaIntente: null }))
      .toBe('avisar')
  })

  it('estando al día no hace nada', () => {
    expect(queHacer({ corriendo: '2.446.0', publicada: '2.446.0', esArranque: true, yaIntente: null }))
      .toBe('nada')
  })

  it('si no se pudo saber la versión publicada, no toca nada', () => {
    // Sin señal, o `version.json` que no responde: quedarse quieto
    expect(queHacer({ corriendo: '2.446.0', publicada: null, esArranque: true, yaIntente: null }))
      .toBe('nada')
  })
})

// ─── v2.620.0 ───────────────────────────────────────────────────────────────
// "Se sigue demorando el deploy" — tres veces, y ninguna con un número.
describe('cuánto tardó en salir', () => {
  it('EL PEDIDO: la demora entre el commit y el build, en minutos', () => {
    expect(demoraDelDeploy('2026-09-18T00:29:08Z', '2026-09-18T00:34:56Z'))
      .toMatchObject({ minutos: 6, texto: '6 min' })
  })

  it('menos de un minuto se dice así, no "0 min"', () => {
    expect(demoraDelDeploy('2026-09-18T00:29:08Z', '2026-09-18T00:29:30Z').texto)
      .toBe('menos de 1 min')
  })

  it('⚠️ sin alguna de las dos puntas no inventa un número', () => {
    // Un build sin git (Vercel puede clonar sin historial) no tiene commitEn.
    expect(demoraDelDeploy(null, '2026-09-18T00:34:56Z')).toBeNull()
    expect(demoraDelDeploy('2026-09-18T00:29:08Z', null)).toBeNull()
    expect(demoraDelDeploy('cualquier cosa', '2026-09-18T00:34:56Z')).toBeNull()
  })

  it('⚠️ con los relojes cruzados se calla, en vez de decir una demora negativa', () => {
    expect(demoraDelDeploy('2026-09-18T00:34:56Z', '2026-09-18T00:29:08Z')).toBeNull()
  })
})

// ─── v2.623.0 ───────────────────────────────────────────────────────────────
// "Antes me aparecía en la pantalla donde pongo la contraseña, cuando había una
// actualización, para dar en Actualizar. Ahora no, desde hace varias versiones."
//
// No se rompió: la v2.446.0 cambió el cartel por una recarga automática. Pero el
// reemplazo se comió la mitad visible, y "no veo nada" se lee igual que "no se
// actualiza" — que es justo la queja.
describe('¿acabo de actualizarme solo?', () => {
  it('EL CASO: fui a buscar la 2.623.0 y estoy corriendo la 2.623.0', () => {
    expect(seAcabaDeActualizar('2.623.0', '2.623.0')).toBe(true)
  })

  it('⚠️ si la recarga NO alcanzó, no se felicita a nadie', () => {
    // Quedó corriendo la vieja: ahí manda el cartel de "hay una versión nueva".
    expect(seAcabaDeActualizar('2.620.0', '2.623.0')).toBe(false)
  })

  it('sin marca no pasó nada: un arranque normal no dice que se actualizó', () => {
    expect(seAcabaDeActualizar('2.623.0', null)).toBe(false)
    expect(seAcabaDeActualizar('2.623.0', '')).toBe(false)
  })
})
