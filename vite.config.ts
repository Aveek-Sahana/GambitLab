/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { saveRepertoirePlugin } from './scripts/saveRepertoirePlugin.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // Relative base so the build works on GitHub Pages under /<repo>/.
  base: './',
  plugins: [react(), saveRepertoirePlugin()],
  resolve: {
    alias: {
      // The e2e build swaps in a fixture collection; the app imports '@repertoire'.
      '@repertoire': fileURLToPath(
        new URL(mode === 'e2e' ? './src/data/repertoire.e2e.ts' : './src/data/repertoire.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
}))
