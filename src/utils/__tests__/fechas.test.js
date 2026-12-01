// v2.440.0: LAS DOS TRAMPAS DE ZONA HORARIA, con candado.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  fechaLocal, isoDe, hoyISO, mesHoy, sumarDias, sumarMeses, diasEntre,
  esFechaISO, fechaCorta, fechaAR, fechaLarga, labelMes,
} from '../fechas'

// v2.445.0: lo primero de todo. Si los tests no corren en hora de Argentina,
// los de abajo no prueban nada —el bug de las 21:00 no existe en UTC— y
// conviene que se vea así, con un mensaje que diga qué está mal, en vez de
// fallar con fechas corridas que no explican nada.
describe('la zona horaria de los tests', () => {
  it('es la de Argentina (UTC-3)', () => {
    expect(process.env.TZ).toBe('America/Argentina/Buenos_Aires')
    expect(new Date('2026-09-02T12:00:00Z').getTimezoneOffset()).toBe(180)
  })
})

describe('hoyISO — el bug de las 21:00', () => {
  afterEach(() => vi.useRealTimers())

  it('a las 22:15 del 2 de septiembre sigue siendo el 2, no el 3', () => {
    // `new Date().toISOString().slice(0,10)` daba 2026-09-03 y así se
    // fechaba TODO lo que se cargaba de noche.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-02T22:15:00-03:00'))
    expect(hoyISO()).toBe('2026-09-02')
    expect(new Date().toISOString().slice(0, 10)).toBe('2026-09-03')  // lo que hacía antes
  })

  it('a las 23:59 del último día del mes no salta de mes', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-31T23:59:00-03:00'))
    expect(hoyISO()).toBe('2026-08-31')
    expect(mesHoy()).toBe('2026-08')
  })

  it('a la mañana también anda', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-02T09:00:00-03:00'))
    expect(hoyISO()).toBe('2026-09-02')
  })
})

describe('fechaLocal — leer sin correr el día', () => {
  it('devuelve el día que dice el string', () => {
    expect(fechaLocal('2026-09-01').getDate()).toBe(1)
    expect(new Date('2026-09-01').getDate()).not.toBe(1)   // el que se usaba antes
  })
  it('ida y vuelta sin pérdida, incluso en bisiesto', () => {
    for (const iso of ['2026-01-01', '2024-02-29', '2026-12-31'])
      expect(isoDe(fechaLocal(iso))).toBe(iso)
  })
  it('con basura devuelve null y string vacío, no una fecha inventada', () => {
    expect(fechaLocal('')).toBe(null)
    expect(fechaLocal('mañana')).toBe(null)
    expect(isoDe(null)).toBe('')
    expect(isoDe(new Date('nada'))).toBe('')
  })
})

describe('sumarDias', () => {
  it('cruza mes y año', () => {
    expect(sumarDias('2026-08-31', 1)).toBe('2026-09-01')
    expect(sumarDias('2026-01-01', -1)).toBe('2025-12-31')
  })
  it('cruza el cambio de horario de verano sin perder un día', () => {
    expect(sumarDias('2026-03-01', 30)).toBe('2026-03-31')
  })
})

describe('sumarMeses', () => {
  it('funciona con mes y con fecha completa', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01')
    expect(sumarMeses('2026-07-15', 3)).toBe('2026-10-15')
  })
  it('un día que no existe en el mes destino cae al último', () => {
    // 31 de enero + 1 mes es el 28 de febrero, no el 3 de marzo
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28')
    expect(sumarMeses('2024-01-31', 1)).toBe('2024-02-29')
  })
})

describe('diasEntre', () => {
  it('cuenta bien cruzando meses', () => {
    expect(diasEntre('2026-08-31', '2026-09-02')).toBe(2)
    expect(diasEntre('2026-09-02', '2026-08-31')).toBe(-2)
  })
  it('sin una de las dos puntas devuelve null', () => {
    expect(diasEntre('', '2026-09-02')).toBe(null)
  })
})

describe('formatos', () => {
  it('muestran lo que tienen que mostrar', () => {
    expect(fechaCorta('2026-09-02')).toBe('02/09')
    expect(fechaAR('2026-09-02')).toBe('02/09/2026')
    expect(fechaLarga('2026-09-02')).toBe('2 sep')
    expect(labelMes('2026-09')).toBe('Septiembre 2026')
  })
  it('con basura devuelven vacío en vez de "undefined" en pantalla', () => {
    for (const f of [fechaCorta, fechaAR, fechaLarga, labelMes]) {
      expect(f('')).toBe('')
      expect(f(null)).toBe('')
    }
    expect(labelMes('2026-13')).toBe('')
  })
  it('esFechaISO distingue una fecha de cualquier cosa', () => {
    expect(esFechaISO('2026-09-02')).toBe(true)
    expect(esFechaISO('2026-09')).toBe(false)
  })
})
