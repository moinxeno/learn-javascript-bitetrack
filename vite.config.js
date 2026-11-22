import { defineConfig } from 'vite';

/**
 * Vite configuration for BiteTrack.
 *
 * Vite works without this file. We still write it by hand so that every
 * setting we rely on is visible instead of hidden in a default.
 * `defineConfig` does nothing at runtime: it returns the object unchanged
 * and only exists so the editor can autocomplete and check our options.
 */
export default defineConfig({
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: true,
  },
});
