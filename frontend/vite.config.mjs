import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const BACKEND = 'http://localhost:3001';
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [
    react(),
    // The app can be installed ("Aggiungi a Home"): manifest, icons and service worker (src/sw.js). It is not
    // playable offline: see the comments of src/sw.js.
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      // The app registers the worker itself (it asks the player before updating): src/components/notices/AggiornamentoApp.jsx
      injectRegister: false,
      registerType: 'prompt',
      devOptions: { enabled: false },
      // The icons of the manifest are asked by the system when the app is installed, not by the page: they are not kept
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: 'ComboCard',
        short_name: 'ComboCard',
        description: 'Il gioco di carte napoletane da giocare con gli amici, in tempo reale.',
        lang: 'it',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // The night of the table (DESIGN.md): the bar of the system and the screen while the app opens
        theme_color: '#0b1130',
        background_color: '#070b1f',
        icons: [
          { src: '/icons/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/pwa-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // Code, style and icons (files with a hash do not change): kept. Not index.html (always from the network, so a
        // deploy is seen at once) and not the images of the deck (they are kept when they are asked for)
        globPatterns: ['**/*.{js,css,svg,png,webmanifest}', 'offline.html'],
        // The big icons and the source of the logo are for the system, not for the page: the offline page uses the 192
        globIgnores: [
          '**/carte/**', '**/carte-mini/**', '**/semi/**',
          '**/icons/pwa-512.png', '**/icons/pwa-maskable-*.png', '**/icons/apple-touch-icon.png', '**/icons/icon.svg',
        ],
      },
    }),
  ],
  // Shown in "Info e contatti": the version of package.json and the moment of the build
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_BUILD_DATE': JSON.stringify(new Date().toISOString()),
  },
  // Build in `build/` as with CRA, so Nginx, CI and the docs keep working.
  build: { outDir: 'build', sourcemap: false },
  server: {
    port: 3000,
    strictPort: true,
    // Reachable from the LAN (phones on the same network).
    host: true,
    proxy: {
      '/api': BACKEND,
      '/socket.io': { target: BACKEND, ws: true },
    },
  },
  preview: { port: 3000, strictPort: true, host: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.js',
    // Same as CRA's Jest: mocks are reset before each test.
    mockReset: true,
    css: false,
    include: ['src/**/*.{test,spec}.{js,jsx}'],
    // Il cricchetto: la copertura globale non può scendere sotto i valori misurati il 2026-12-03 (91,6% istruzioni,
    // 88,8% rami, 90,1% funzioni, 91,6% righe). Il 100% si chiede su ciò che si modifica (.claude/skills/verifica-prima-della-pr).
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      reporter: ['text', 'lcov'],
      thresholds: { statements: 91, branches: 88, functions: 90, lines: 91 },
    },
  },
});
