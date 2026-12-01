import { defineConfig } from 'vitest/config'
// Pruebas de firestore.rules: necesitan el emulador (npm run test:reglas), NO van en el build.
export default defineConfig({ test: { include: ['tests/reglas/**/*.test.js'], testTimeout: 20000 } })
