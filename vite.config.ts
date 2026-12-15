/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

const name = process.env.VITE_APP_NAME || 'ATELIER'
// GitHub Pages serves the app from /<repo>/. Override with VITE_BASE for a custom domain, Capacitor or Tauri ("./").
const base = process.env.VITE_BASE || '/ovnis/'

export default defineConfig({
  base,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwind(),
    { name: 'app-name', transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', name) },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name, short_name: name, description: 'Your wardrobe, outfits and style, kept on your device.',
        theme_color: '#F8F7F4', background_color: '#F8F7F4', display: 'standalone', start_url: '.', scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 5_000_000,
        // The cut-out model and its runtime are large: cached the first time they are used, then available offline.
        runtimeCaching: [
          { urlPattern: /\/(ort|models)\//, handler: 'CacheFirst', options: { cacheName: 'cutout-model', expiration: { maxEntries: 6 } } },
        ],
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}'], setupFiles: ['tests/setup.ts'] },
})
