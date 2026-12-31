import { defineConfig } from 'vite';

export default defineConfig({
  // Относительная база: сборка работает и в корне домена, и в подпапке
  // (GitHub Pages вида username.github.io/repo/), и на itch.io.
  base: './',
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
  },
});
