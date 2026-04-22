import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.ELECTRON === "true" ? './' : '/',
  plugins: [react(), tailwindcss()],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
    proxy: {
      // Local audio proxy server (uses ytdl-core to extract YouTube audio)
      '/api/audio': {
        target: 'http://localhost:3456',
        changeOrigin: true,
      },
    },
  },
  optimizeDeps: {
    // Exclude sqlite-wasm from dependency pre-bundling because it loads
    // WASM files dynamically via fetch() and needs to resolve them from
    // the original node_modules path, not from Vite's .vite cache.
    exclude: ['@sqlite.org/sqlite-wasm'],
  },
  worker: {
    format: 'es',
  },
})
