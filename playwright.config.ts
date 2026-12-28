import { defineConfig, devices } from '@playwright/test'

/** `PLAYWRIGHT_PREVIEW=1` : teste le build de production déjà présent dans `dist/` (CI). */
const preview = process.env.PLAYWRIGHT_PREVIEW === '1'
/** `PLAYWRIGHT_CROSS_BROWSER=1` : Firefox et WebKit sur les seuls parcours publics critiques. */
const crossBrowser = process.env.PLAYWRIGHT_CROSS_BROWSER === '1'

const port = preview ? 4173 : 5173
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  // Modules `/src/…` et aperçus `import.meta.env.DEV` : absents du build de production.
  grepInvert: preview ? /@serveur-dev/ : undefined,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: {
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
      animations: 'disabled',
    },
  },
  use: {
    baseURL,
    trace: 'on-first-retry',
    reducedMotion: 'reduce',
    // Le service worker (build de production) ferait ses requêtes sans passer par `page.route` :
    // les simulations et le blocage des écritures seraient contournés.
    serviceWorkers: 'block',
  },
  webServer: {
    command: preview
      ? `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`
      : `npm run dev -- --host 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      ...process.env,
      VITE_NHOST_SUBDOMAIN: process.env.VITE_NHOST_SUBDOMAIN ?? 'e2e-nhost',
      VITE_NHOST_REGION: process.env.VITE_NHOST_REGION ?? 'eu-central-1',
    },
  },
  projects: crossBrowser
    ? [
        { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit-desktop', use: { ...devices['Desktop Safari'] } },
        { name: 'webkit-iphone', use: { ...devices['iPhone 15'] } },
      ].map((project) => ({ ...project, testMatch: 'cross-browser/**/*.spec.ts' }))
    : [
        {
          name: 'chromium-desktop',
          use: { ...devices['Desktop Chrome'] },
        },
        {
          name: 'chromium-mobile',
          use: { ...devices['Pixel 7'] },
        },
      ],
})
