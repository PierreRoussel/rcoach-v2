import path from 'node:path'
import mdx from '@mdx-js/rollup'
import tailwindcss from '@tailwindcss/vite'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

import { ANDROID_SHELL_ROUTE_IGNORE_PATTERN } from './scripts/vite/android-shell-constants'
import { androidShellHtmlPlugin } from './scripts/vite/android-shell-html-plugin'
import { seoDevServerPlugin } from './scripts/vite/seo-dev-server-plugin'

export default defineConfig(({ mode }) => {
  const isAndroidShell = mode === 'android'

  return {
  plugins: [
    TanStackRouterVite({
      routesDirectory: './src/routes',
      generatedRouteTree: isAndroidShell
        ? './src/routeTree.android.gen.ts'
        : './src/routeTree.gen.ts',
      routeFileIgnorePattern: isAndroidShell ? ANDROID_SHELL_ROUTE_IGNORE_PATTERN : undefined,
    }),
    {
      enforce: 'pre',
      ...mdx({
        providerImportSource: path.resolve(__dirname, './src/mdx-components.tsx'),
      }),
    },
    react({ include: /\.(mdx|js|jsx|ts|tsx)$/ }),
    tailwindcss(),
    ...(isAndroidShell ? [] : [seoDevServerPlugin()]),
    ...(isAndroidShell ? [androidShellHtmlPlugin()] : []),
    ...(isAndroidShell ? [] : [VitePWA({
      registerType: 'autoUpdate',
      devOptions: {
        enabled: false,
      },
      includeAssets: [
        'favicon.svg',
        'favicon-16x16.png',
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'logo.png',
        'logo.svg',
        'logo-light.svg',
        'pwa-192.png',
        'pwa-512.png',
        'pwa-maskable-512.png',
        'icons.svg',
      ],
      manifest: {
        name: 'RCoach',
        short_name: 'RCoach',
        description: 'Coach sportif et suivi athlete',
        theme_color: '#F7F5FB',
        // Fond de l'écran de lancement PWA, assorti à l'icône (Obsidienne).
        background_color: '#1E232C',
        display: 'standalone',
        start_url: '/app',
        // Keep share routes (/share/…) inside the installed PWA scope.
        scope: '/',
        // Prefer opening in-scope links in the installed PWA when the OS allows it.
        handle_links: 'preferred',
        launch_handler: {
          client_mode: ['navigate-existing', 'auto'],
        },
        icons: [
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Main bundle (~3.2 MB) exceeds Workbox default precache limit (2 MiB) ;
        // il doit rester précaché pour l'usage hors ligne. Marge jusqu'au code-splitting.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/llms\.txt$/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.graphql\..*\.nhost\.run\/v1$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'nhost-graphql',
              networkTimeoutSeconds: 10,
            },
          },
        ],
      },
    })]),
  ],
  resolve: {
    dedupe: ['@capacitor/core'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@rcoach/capacitor-health-connect': path.resolve(
        __dirname,
        './packages/capacitor-health-connect/src/index.ts',
      ),
      '@rcoach/capacitor-wear-bridge': path.resolve(
        __dirname,
        './packages/capacitor-wear-bridge/src/index.ts',
      ),
    },
  },
  server: {
    proxy: {
      '/api/open-food-facts': {
        target: 'https://world.openfoodfacts.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/api\/open-food-facts/, ''),
        headers: {
          'User-Agent': 'RCoach/0.1 (contact: app@rcoach.local)',
        },
      },
      '/api/open-food-facts-search': {
        target: 'https://search.openfoodfacts.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/api\/open-food-facts-search/, ''),
        headers: {
          'User-Agent': 'RCoach/0.1 (contact: app@rcoach.local)',
        },
      },
    },
  },
  preview: {
    proxy: {
      '/api/open-food-facts': {
        target: 'https://world.openfoodfacts.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/api\/open-food-facts/, ''),
        headers: {
          'User-Agent': 'RCoach/0.1 (contact: app@rcoach.local)',
        },
      },
      '/api/open-food-facts-search': {
        target: 'https://search.openfoodfacts.org',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/api\/open-food-facts-search/, ''),
        headers: {
          'User-Agent': 'RCoach/0.1 (contact: app@rcoach.local)',
        },
      },
    },
  },
  }
})
