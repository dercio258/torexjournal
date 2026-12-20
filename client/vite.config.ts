import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5 MB
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        importScripts: ['/push-sw.js'],
        globPatterns: [
          'index.html',
          'manifest.webmanifest',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'assets/index-*.css',
          'assets/index-*.js',
          'assets/vendor-react-*.js',
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/uploads\//,
          /^\/download\//,
          /^\/socket\.io\//,
          /^\/robots\.txt$/,
          /^\/sitemap\.xml$/,
        ],
        runtimeCaching: [
          {
            // Never cache Cloudflare Turnstile scripts/challenges in Service Worker so offline PWA never stalls
            urlPattern: /^https:\/\/challenges\.cloudflare\.com\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            // Never cache authentication, KEM/signing public keys, or short-lived media presigned URLs
            urlPattern: /^\/api\/(?:auth|security|media\/signed-url)\b.*/i,
            handler: 'NetworkOnly',
          },
          {
            // Never cache private R2 presigned object responses in SW cache
            urlPattern: /^https:\/\/.*\.r2\.cloudflarestorage\.com\/.*/i,
            handler: 'NetworkOnly',
          },
          {
            // Cache visited static JS/CSS/media assets with CacheFirst (content-hashed Vite assets are immutable)
            urlPattern: ({ url }: { url: URL }) =>
              typeof self !== 'undefined' &&
              url.origin === self.location.origin &&
              url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'torex-assets-v2',
              expiration: {
                maxEntries: 260,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'torex-google-fonts-v1',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 365 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      includeAssets: ['apple-touch-icon.png', 'push-sw.js', 'robots.txt', 'sitemap.xml'],
      manifest: {
        id: '/dashboard',
        name: 'TOREX JOURNAL',
        short_name: 'TOREX JOURNAL',
        description: 'Diário e Analytics para Traders Profissionais',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/dashboard',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          // Keep Rollup/Vite CJS helper inside vendor-react to prevent circular vendor chunk init
          if (norm.includes('commonjsHelpers')) {
            return 'vendor-react';
          }
          if (!norm.includes('/node_modules/')) return undefined;
          if (norm.includes('klinecharts') || norm.includes('@klinecharts')) {
            return 'vendor-kline';
          }
          if (norm.includes('lightweight-charts')) {
            return 'vendor-lw-charts';
          }
          if (norm.includes('chart.js') || norm.includes('react-chartjs-2')) {
            return 'vendor-chartjs';
          }
          if (norm.includes('@tiptap') || norm.includes('prosemirror')) {
            return 'vendor-tiptap';
          }
          if (norm.includes('@tanstack/react-table') || norm.includes('@tanstack/react-virtual')) {
            return 'vendor-table';
          }
          if (norm.includes('socket.io-client') || norm.includes('engine.io-client') || norm.includes('protobufjs')) {
            return 'vendor-realtime';
          }
          if (norm.includes('emoji-picker-react') || norm.includes('html2canvas')) {
            return 'vendor-extras';
          }
          if (norm.includes('framer-motion')) {
            return 'vendor-motion';
          }
          if (
            norm.includes('/react/') ||
            norm.includes('/react-dom/') ||
            norm.includes('/react-router') ||
            norm.includes('/@remix-run/router/') ||
            norm.includes('/scheduler/') ||
            norm.includes('/react-is/') ||
            norm.includes('/hoist-non-react-statics/')
          ) {
            return 'vendor-react';
          }
          return undefined;
        }
      }
    }
  },
  server: {
    allowedHosts: ['localhost', '127.0.0.1'],
    proxy: {
      '/api/quant': {
        target: 'http://127.0.0.1:8090',
        changeOrigin: true
      },
      '/api': {
        target: 'http://localhost:3010',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:3010',
        changeOrigin: true
      },
      '/download': {
        target: 'http://localhost:3010',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://localhost:3010',
        ws: true
      }
    }
  }
})
