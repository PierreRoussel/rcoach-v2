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
      // Chaque route charge son composant à la demande : le chunk d'entrée ne
      // contient plus l'admin, le coach, le marketing ni recharts.
      autoCodeSplitting: true,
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
      // `registerSW.js` en `defer` : il ne bloque plus le premier rendu.
      injectRegister: 'script-defer',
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
        // woff2 : police auto-hébergée, disponible hors ligne dès l'installation du SW.
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // Modules lourds réservés à des usages ponctuels (export PDF coach, détecteur
        // de code-barres de repli, import Excel) : hors précache, mis en cache à la
        // première utilisation par la règle `lazy-assets` ci-dessous.
        globIgnores: [
          '**/node_modules/**/*',
          '**/session-pdf-*.js',
          '**/ponyfill-*.js',
          '**/universal-*.js',
        ],
        // Garde-fou : tout fichier précaché au-delà de cette taille est ignoré par
        // Workbox (avertissement au build). Le chunk d'entrée doit rester en dessous.
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/llms\.txt$/, /^\/materiel(\/|$)/],
        runtimeCaching: [
          {
            // Fichiers hachés (immuables) non précachés : servis depuis le cache
            // après le premier chargement, y compris hors ligne.
            urlPattern: ({ sameOrigin, url }) =>
              sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'lazy-assets',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 60,
              },
            },
          },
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
  build: {
    rolldownOptions: {
      output: {
        // Regroupement des micro-chunks (sans toucher au découpage par route) : sans
        // groupes, Rolldown éclate le code commun en ~100 fichiers de quelques centaines
        // d'octets (icônes, fonctions date-fns, hooks), soit autant de requêtes.
        // - `$initial` : modules chargés au démarrage de toute façon → un chunk vendor
        //   (node_modules, stable d'une version à l'autre) + le reste fusionné à l'entrée ;
        // - icônes lucide et date-fns des routes paresseuses : un chunk chacun (< 10 Ko gzip).
        codeSplitting: {
          groups: [
            { name: 'vendor', tags: ['$initial'], test: /node_modules[\\/]/, priority: 4 },
            { name: 'app-initial', tags: ['$initial'], priority: 3 },
            { name: 'lucide', test: /node_modules[\\/]lucide-react[\\/]/, priority: 2 },
            { name: 'date-fns', test: /node_modules[\\/]date-fns[\\/]/, priority: 2 },
          ],
        },
      },
    },
  },
  resolve: {
    dedupe: ['@capacitor/core'],
    alias: [
      // Shell Android : main.tsx importe « @/routeTree.gen » ; en mode android on le
      // remplace par l'arbre réduit pour que Rollup n'embarque ni le blog, ni l'aide,
      // ni les pages marketing (les deux arbres ont des effets de bord à l'import,
      // un simple ternaire ne suffit pas à éliminer l'autre branche).
      ...(isAndroidShell
        ? [
            {
              find: /^@\/routeTree\.gen$/,
              replacement: path.resolve(__dirname, './src/routeTree.android.gen.ts'),
            },
          ]
        : []),
      { find: '@', replacement: path.resolve(__dirname, './src') },
      // `@react-pdf/reconciler` embarque un moteur par génération de React et choisit au
      // démarrage : seul celui de React 19.2+ sert ici (voir react-pdf-reconciler.test.ts).
      {
        find: /^\.\/reconciler-(23|31)\.js$/,
        replacement: path.resolve(__dirname, './scripts/vite/unused-react-pdf-reconciler.ts'),
      },
      {
        find: '@rcoach/capacitor-activity-tracker',
        replacement: path.resolve(__dirname, './packages/capacitor-activity-tracker/src/index.ts'),
      },
      {
        find: '@rcoach/capacitor-health-connect',
        replacement: path.resolve(__dirname, './packages/capacitor-health-connect/src/index.ts'),
      },
      {
        find: '@rcoach/capacitor-session-notification',
        replacement: path.resolve(__dirname, './packages/capacitor-session-notification/src/index.ts'),
      },
      {
        find: '@rcoach/capacitor-wear-bridge',
        replacement: path.resolve(__dirname, './packages/capacitor-wear-bridge/src/index.ts'),
      },
    ],
  },
  server: {
    // Sorties Playwright (rapport HTML, traces, sessions e2e) : sans cela, l'écriture
    // de `playwright-report/index.html` recharge toutes les pages ouvertes en plein test.
    watch: {
      ignored: ['**/playwright-report/**', '**/test-results/**', '**/e2e/.auth/**'],
    },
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
