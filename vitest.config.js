// Igual que en el Gestor (v2.440.0 / v2.445.0): los tests de cálculo corren EN HORA DE
// ARGENTINA, a propósito. En UTC el bug de "a las 22:00 la app fecha todo mañana" no aparece
// nunca. La zona se PISA, no se sugiere: los contenedores de build (Vercel) traen TZ=UTC.
process.env.TZ = 'America/Argentina/Buenos_Aires'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    reporters: 'dot',
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.js'],
  },
})
