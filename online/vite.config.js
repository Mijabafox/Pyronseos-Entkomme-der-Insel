// Vite baut die Oberfläche (src/, index.html) nach dist/. Bilder und PWA-Dateien liegen in public/.
// Die Serverfunktionen in api/ baut Vercel selbst.
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    rollupOptions: { input: { main: 'index.html', anleitung: 'anleitung.html' } },
  },
  server: { port: 5173 },
});
