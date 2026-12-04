/**
 * Build of the node half: one ES module for `lib/index.js`, loaded by the DSH
 * host profile next to every other host plugin.
 *
 * The build is an SSR build so Node builtins resolve natively instead of being
 * browser-externalized.
 */
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    ssr: resolve(import.meta.dirname, 'src/plugin/host.ts'),
    outDir: 'lib',
    emptyOutDir: false,
    target: 'node20',
    minify: false,
    sourcemap: false,
    rollupOptions: {
      external: [/^node:/],
      output: {
        entryFileNames: 'index.js',
        format: 'es',
      },
    },
  },
})
