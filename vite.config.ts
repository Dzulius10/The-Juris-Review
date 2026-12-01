import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const MANIFEST_CONFIG = {
  id: '/',
  name: 'The Juris Review — Legal Writing & Review',
  short_name: 'Juris Review',
  description:
    'A scholarly legal reading journal, study streak tracker, and AI-assisted case study companion.',
  theme_color: '#000000',
  background_color: '#000000',
  display: 'standalone' as const,
  start_url: '/',
  scope: '/',
  icons: [
    {
      src: '/pwa-192x192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: '/pwa-maskable-512x512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
  shortcuts: [
    {
      name: 'Ask AI Instant',
      short_name: 'Ask AI',
      description: 'Open fast legal research & question answering.',
      url: '/?view=ask',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Peer Discussions',
      short_name: 'Discussions',
      description: 'Jump into law student study rooms and voice notes.',
      url: '/?view=discussions',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Study Progress',
      short_name: 'Progress',
      description: 'Review daily reading goals and streak analytics.',
      url: '/?view=progress',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
    {
      name: 'Add Case / Note',
      short_name: 'Add Note',
      description: 'Import a judgment, statute, or lecture note.',
      url: '/?action=import',
      icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
    },
  ],
};

export default defineConfig(({ command }) => {
  const isHmrDisabled = process.env.DISABLE_HMR === 'true' || command === 'serve';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: MANIFEST_CONFIG,
        workbox: {
          importScripts: ['/sync-sw-core.js'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/api\/tjr\/feed$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'tjr-feed-cache',
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          // vite-plugin-pwa's dev entry calls import.meta.hot.send(), which throws
          // SendBeforeConnectError in Vite 8 whenever HMR is disabled via DISABLE_HMR=true.
          enabled: !isHmrDisabled,
          type: 'classic',
        },
      }),
      // When HMR is disabled (DISABLE_HMR=true), still expose the PWA manifest in dev
      // without injecting vite-plugin-pwa's HMR-dependent registerDevSW script.
      ...(isHmrDisabled
        ? [
            {
              name: 'pwa-manifest-without-hmr',
              apply: 'serve' as const,
              transformIndexHtml(html: string) {
                return html.includes('rel="manifest"')
                  ? html
                  : html.replace(
                      '</head>',
                      '  <link rel="manifest" href="/manifest.webmanifest" />\n  </head>',
                    );
              },
              configureServer(server: {
                middlewares: {
                  use: (
                    fn: (
                      req: {url?: string},
                      res: {
                        statusCode: number;
                        setHeader: (k: string, v: string) => void;
                        end: (body: string) => void;
                      },
                      next: () => void,
                    ) => void,
                  ) => void;
                };
              }) {
                server.middlewares.use((req, res, next) => {
                  const pathname = (req.url || '/').split('?')[0];
                  if (pathname === '/manifest.webmanifest' || pathname === '/manifest.json') {
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/manifest+json');
                    res.end(JSON.stringify(MANIFEST_CONFIG, null, 2));
                    return;
                  }
                  if (pathname === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
                    res.statusCode = 200;
                    res.setHeader(
                      'Content-Type',
                      'application/javascript; charset=utf-8',
                    );
                    res.setHeader('Cache-Control', 'no-cache, no-store');
                    res.end('export {};\n');
                    return;
                  }
                  if (pathname === '/sw.js') {
                    res.statusCode = 200;
                    res.setHeader(
                      'Content-Type',
                      'application/javascript; charset=utf-8',
                    );
                    res.setHeader('Cache-Control', 'no-cache, no-store');
                    res.setHeader('Service-Worker-Allowed', '/');
                    res.end(
                      [
                        "self.addEventListener('install', () => { self.skipWaiting(); });",
                        "self.addEventListener('activate', (event) => {",
                        "  event.waitUntil((async () => {",
                        "    const keys = await caches.keys();",
                        "    await Promise.all(keys.filter((k) => k.includes('workbox') || k.includes('vite-pwa')).map((k) => caches.delete(k)));",
                        "    await self.clients.claim();",
                        "  })());",
                        "});",
                        "importScripts('/sync-sw-core.js');",
                      ].join('\n'),
                    );
                    return;
                  }
                  next();
                });
              },
            },
          ]
        : []),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
