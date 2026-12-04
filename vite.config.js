import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Web (GitHub Pages) is served from /meditation-habit-tracker/; the Android app (CAP=1) loads from the app bundle.
const native = !!process.env.CAP
export default defineConfig({
  base: native ? './' : '/meditation-habit-tracker/',
  plugins: [
    react(),
    !native && VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        runtimeCaching: [{
          // narration clips: cache after first play, with range-request support so <audio> seeking works offline
          urlPattern: ({ url }) => url.pathname.endsWith('.m4a'),
          handler: 'CacheFirst',
          options: { cacheName: 'voice', rangeRequests: true, cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 300 } },
        }],
      },
      includeAssets: ['favicon.png', 'voice/manifest.json'],
      manifest: {
        name: 'Calm Habits',
        short_name: 'Calm',
        description: 'Guided meditation and habit building',
        theme_color: '#141a3a',
        background_color: '#141a3a',
        display: 'standalone',
        start_url: '/meditation-habit-tracker/',
        scope: '/meditation-habit-tracker/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
