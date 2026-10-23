import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Estrategia de chunks:
 *   - react-vendor      core React + ReactDOM + Router (common path).
 *   - map-vendor        mapbox-gl / leaflet (sólo se carga al abrir rutas con mapa).
 *   - realtime-vendor   @microsoft/signalr.
 *   - icons-vendor      lucide-react (iconografía global).
 *   - utils-vendor      axios, zustand, clsx.
 *
 * Las 14 rutas se cargan con React.lazy() desde App.tsx, por lo que Rollup
 * emite un chunk por ruta automáticamente — sólo se descarga el JS de la
 * ruta visitada. Login no lleva nada pesado y es la primera carga.
 */
export default defineConfig({
  plugins: [
    tailwindcss(),
    react()
  ],
  server: {
    port: 3000,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false
      },
      '/hubs': {
        target: 'http://localhost:5000',
        ws: true,
        changeOrigin: true,
        secure: false
      }
    }
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    reportCompressedSize: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;

          // Mapas — son el fardo más pesado del app
          if (
            id.includes('mapbox-gl') ||
            id.includes('leaflet') ||
            id.includes('@mapbox/')
          ) {
            return 'map-vendor';
          }

          // SignalR
          if (id.includes('@microsoft/signalr')) {
            return 'realtime-vendor';
          }

          // Core React + Router
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('react-router')
          ) {
            return 'react-vendor';
          }

          // Iconos
          if (id.includes('lucide-react')) {
            return 'icons-vendor';
          }

          // Utilidades comunes
          if (
            id.includes('axios') ||
            id.includes('zustand') ||
            id.includes('/clsx/')
          ) {
            return 'utils-vendor';
          }

          // Resto de node_modules → vendor genérico
          return 'vendor';
        }
      }
    }
  }
});
