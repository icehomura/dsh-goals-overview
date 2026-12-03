/**
 * Build of the node half: one ES module for `lib/index.js`, loaded by the DSH
 * host profile next to every other host plugin.
 */
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    outDir: 'lib',
    emptyOutDir: false,
    target: 'node20',
    minify: false,
    sourcemap: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/plugin/host.ts'),
      formats: ['es'],
      fileName: () => 'index.js',
    },
  },
})
