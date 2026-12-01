import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { APP_VERSION } from '../version'
import { CHANGELOG } from '../changelog'

// Como el check-version del Gestor: los tres lugares dicen la misma versión.
describe('número de versión', () => {
  const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'))
  it('package.json, version.js y la primera entrada del changelog coinciden', () => {
    expect(pkg.version).toBe(APP_VERSION)
    expect(CHANGELOG[0].version).toBe(APP_VERSION)
  })
  it('el changelog va de la más nueva a la más vieja, sin repetidas', () => {
    const vs = CHANGELOG.map(v => v.version)
    expect(new Set(vs).size).toBe(vs.length)
    const n = (v) => v.split('.').reduce((a, x) => a * 1000 + Number(x), 0)
    for (let i = 1; i < vs.length; i++) expect(n(vs[i - 1])).toBeGreaterThan(n(vs[i]))
  })
  it('cada versión tiene fecha, título y cambios con tipo conocido', () => {
    for (const v of CHANGELOG) {
      expect(v.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(v.titulo).toBeTruthy()
      expect(v.cambios.length).toBeGreaterThan(0)
      for (const c of v.cambios) expect(['feat', 'mejora', 'fix', 'perf', 'refactor', 'docs']).toContain(c.tipo)
    }
  })
})
