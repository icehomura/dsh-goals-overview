/**
 * Standalone preview of the floating ball. The preview renders a DSH-like
 * shell and mounts the real overlay against a scripted goal fixture.
 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5273,
    strictPort: false,
    // Editor and tool temp directories must not reach the watcher.
    watch: {
      ignored: ['**/.*.tmpdir/**', '**/.git/**', '**/node_modules/**', '**/docs/**', '**/scripts/**'],
    },
  },
  build: { outDir: 'dist', target: 'es2022' },
})
