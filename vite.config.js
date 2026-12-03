import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages serves the site from /meditation-habit-tracker/
export default defineConfig({
  base: '/meditation-habit-tracker/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png'],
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
