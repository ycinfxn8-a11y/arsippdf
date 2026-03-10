import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',

      // Gunakan sw.js custom di public/ sebagai base,
      // Workbox akan inject precache manifest ke dalamnya.
      strategies: 'injectManifest',
      srcDir: 'public',
      filename: 'sw.js',

      // Inject tag <script> registrasi SW otomatis ke index.html
      injectRegister: 'script',

      includeAssets: ['favicon.svg'],

      manifest: {
        name: 'Arsip Digital',
        short_name: 'Arsip',
        description: 'Aplikasi Arsip Dokumen PDF Offline-First',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },

      // Aktifkan SW saat npm run dev
      devOptions: {
        enabled: true,
        type: 'module',
      },

      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
    }),
  ],
  server: { port: 5173 },
});