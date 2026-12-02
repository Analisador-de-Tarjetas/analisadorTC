import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { APP_VERSION } from './src/data/version.js'

// Como el Gestor (v2.444.0): deja un `version.json` al lado del bundle con la versión que se
// publicó. La app lo consulta (components/UI/AvisoVersion.jsx) y avisa "Hay una versión nueva".
function datosDelCommit() {
  const git = (formato) => {
    try {
      return execSync(`git log -1 --format=${formato}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || null
    } catch { return null }   // sin git no hay dato, y sin dato no pasa nada
  }
  const commitEn = git('%cI')
  return { commit: git('%h'), commitEn: /^\d{4}-\d{2}-\d{2}T/.test(commitEn || '') ? commitEn : null }
}

function archivoDeVersion() {
  return {
    name: 'version-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: APP_VERSION, publicado: new Date().toISOString(), ...datosDelCommit() }),
      })
    },
  }
}

export default defineConfig({ plugins: [react(), archivoDeVersion()] })
