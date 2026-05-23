import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/WebSpectrum/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'WebSpectrum',
        short_name: 'WebSpectrum',
        description: 'Web-based music spectrum visualizer with Chromecast support',
        theme_color: '#0a0a12',
        background_color: '#0a0a12',
        display: 'standalone',
        start_url: '/WebSpectrum/',
        scope: '/WebSpectrum/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/WebSpectrum/index.html',
      },
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        receiver: 'receiver.html',
      },
    },
  },
});
