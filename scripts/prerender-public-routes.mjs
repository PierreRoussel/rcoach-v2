import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

import { listPublicPrerenderPathsAsync } from './lib/public-routes.mjs'
import { checkPrerenderedHtml, removeSitemapPaths } from './lib/seo-deploy.mjs'

// Miroir de src/lib/seo/static-head.ts (script Node sans alias TS).
const STATIC_HEAD_ATTRIBUTE = 'data-static-head'
const PAGE_META_HEAD_SELECTOR = [
  'title:not([data-default-title])',
  'meta[name="description"]',
  'meta[name="keywords"]',
  'meta[name="robots"]',
  'meta[name^="twitter:"]',
  'meta[property^="og:"]',
  'link[rel="canonical"]',
  'link[rel="alternate"][type="text/plain"]',
].join(', ')

/**
 * Pages issues du catalogue Hasura : si l’app ne les résout pas (slug divergent,
 * contenu dépublié) elle redirige ; on les saute au lieu de figer une copie d’une autre page.
 */
function isCatalogDetailPath(routePath) {
  return /^\/exercices\/[^/]+\/[^/]+$/.test(routePath) || /^\/modeles-seance\/[^/]+$/.test(routePath)
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '../dist')
const previewPort = Number(process.env.PRERENDER_PORT ?? 4173)
const previewOrigin = `http://127.0.0.1:${previewPort}`

function waitForServer(url, timeoutMs = 60_000) {
  const started = Date.now()

  return new Promise((resolve, reject) => {
    const tick = () => {
      const request = http.get(url, (response) => {
        response.resume()
        if (response.statusCode && response.statusCode >= 200 && response.statusCode < 500) {
          resolve(undefined)
          return
        }
        retry()
      })

      request.on('error', retry)

      function retry() {
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`Preview server not ready at ${url}`))
          return
        }
        setTimeout(tick, 400)
      }
    }

    tick()
  })
}

function startPreview() {
  const child = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'], {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' },
      shell: process.platform === 'win32',
    },
  )

  return child
}

/**
 * Arrête le serveur preview et ses enfants. Sous Windows (`shell: true`),
 * `child.kill()` ne tue que cmd.exe : vite reste vivant et garde le pipe
 * stdout ouvert, ce qui bloque `npm run build:web`.
 */
function stopPreview(child) {
  if (child.exitCode !== null || child.pid === undefined) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    child.kill('SIGTERM')
  }
}

function routeToOutputFile(routePath) {
  if (routePath === '/') {
    return path.join(distDir, 'index.html')
  }

  const normalized = routePath.replace(/^\//, '').replace(/\/$/, '')
  return path.join(distDir, normalized, 'index.html')
}

async function prerenderRoute(browser, routePath) {
  const page = await browser.newPage()
  const url = routePath === '/' ? `${previewOrigin}/` : `${previewOrigin}${routePath}`

  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForFunction(
    () => {
      const root = document.querySelector('#root')
      return Boolean(root && root.children.length > 0 && root.textContent?.trim())
    },
    { timeout: 30_000 },
  )

  const landedPath = new URL(page.url()).pathname.replace(/(.)\/$/, '$1')
  if (landedPath !== routePath && isCatalogDetailPath(routePath)) {
    await page.close()
    console.warn(`Skipped ${routePath}: the app redirected to ${landedPath}`)
    return false
  }

  // Les balises de PageMeta figées ici doivent céder la place à celles que React
  // reposera au chargement : même marqueur que les défauts de index.html.
  await page.evaluate(
    ({ selector, attribute }) => {
      for (const element of document.head.querySelectorAll(selector)) {
        element.setAttribute(attribute, '')
      }
    },
    { selector: PAGE_META_HEAD_SELECTOR, attribute: STATIC_HEAD_ATTRIBUTE },
  )

  const html = await page.content()
  const problems = checkPrerenderedHtml(routePath, html)
  if (problems.length > 0) {
    throw new Error(`Prerender check failed for ${routePath}: ${problems.join('; ')}`)
  }
  const outputFile = routeToOutputFile(routePath)
  fs.mkdirSync(path.dirname(outputFile), { recursive: true })
  fs.writeFileSync(outputFile, html, 'utf8')
  await page.close()

  console.log(`Prerendered ${routePath} -> ${path.relative(distDir, outputFile)}`)
  return true
}

async function main() {
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ not found. Run vite build first.')
  }

  const routes = await listPublicPrerenderPathsAsync()
  let preview = null
  let startedPreview = false
  const skipped = []

  try {
    await waitForServer(`${previewOrigin}/`)
  } catch {
    preview = startPreview()
    startedPreview = true
    await waitForServer(`${previewOrigin}/`)
  }

  try {
    const browser = await chromium.launch({
      headless: true,
      // Builds CI / Cloudflare Pages tournent en root : le bac à sable Chromium y est indisponible.
      args: process.env.CI || process.env.CF_PAGES ? ['--no-sandbox'] : [],
    })

    try {
      for (const routePath of routes) {
        if (!(await prerenderRoute(browser, routePath))) {
          skipped.push(routePath)
        }
      }
    } finally {
      await browser.close()
    }

    if (skipped.length > 0) {
      const sitemapFile = path.join(distDir, 'sitemap.xml')
      if (fs.existsSync(sitemapFile)) {
        const siteUrl = process.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr'
        const sitemap = fs.readFileSync(sitemapFile, 'utf8')
        fs.writeFileSync(sitemapFile, removeSitemapPaths(sitemap, siteUrl, skipped), 'utf8')
      }
      console.warn(`Skipped ${skipped.length} catalog pages the app does not resolve (removed from sitemap).`)
    }

    console.log(`Prerendered ${routes.length - skipped.length} public routes.`)
  } finally {
    if (startedPreview && preview) {
      stopPreview(preview)
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
