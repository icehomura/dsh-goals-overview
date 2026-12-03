/**
 * Build of the browser half: one CommonJS bundle for externalized React,
 * wrapped as a DSH client module registration in `lib/client.js`.
 */
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { dshClientBundle } from './tooling/vite-dsh-client.ts'

export default defineConfig({
  plugins: [react(), dshClientBundle({ id: 'dsh-goals-overview' })],
  build: {
    outDir: 'lib',
    emptyOutDir: false,
    target: 'es2022',
    minify: false,
    sourcemap: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/plugin/client.tsx'),
      formats: ['cjs'],
      fileName: () => 'client.js',
    },
    rollupOptions: {
      external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
    },
  },
})
