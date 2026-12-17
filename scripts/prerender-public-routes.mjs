import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

import { listPublicPrerenderPathsAsync, listSitemapLastmodByPath } from './lib/public-routes.mjs'
import { buildSitemapXml, checkPrerenderedHtml } from './lib/seo-deploy.mjs'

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
const prerenderConcurrency = Math.max(1, Number(process.env.PRERENDER_CONCURRENCY ?? 8))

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
  // Vite lancé directement par node (sans npx ni shell) : le kill atteint bien
  // le serveur, qui ne survit pas au script en gardant la sortie du build ouverte.
  const viteBin = path.resolve(__dirname, '../node_modules/vite/bin/vite.js')
  const child = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(previewPort), '--strictPort'],
    {
      cwd: path.resolve(__dirname, '..'),
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' },
    },
  )

  return child
}

/**
 * Arrête le serveur preview et ses enfants (`taskkill /T` sous Windows, par
 * sécurité si vite y a lancé des sous-processus).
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

/**
 * Polices et médias n'influent pas sur le HTML figé : les bloquer évite
 * d'attendre le réseau pour rien sur chaque page.
 */
const BLOCKED_RESOURCE_TYPES = new Set(['font', 'image', 'media'])

async function prerenderRouteOnce(context, routePath) {
  const page = await context.newPage()
  const url = routePath === '/' ? `${previewOrigin}/` : `${previewOrigin}${routePath}`

  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForFunction(
    () => {
      const root = document.querySelector('#root')
      return Boolean(root && root.children.length > 0 && root.textContent?.trim())
    },
    { timeout: 30_000 },
  )

  // Routes découpées : sous charge (rendu parallèle), `networkidle` peut tomber
  // entre le chargement du chunk de la route et sa requête de données. On attend
  // que la page pose sa propre balise canonique (sinon le contrôle ci-dessous échoue).
  if (routePath !== '/') {
    await page
      .waitForFunction(
        () => {
          const links = document.head.querySelectorAll('link[rel="canonical"]')
          const href = links[links.length - 1]?.getAttribute('href')
          return Boolean(href) && new URL(href, location.href).pathname !== '/'
        },
        { timeout: 15_000 },
      )
      .catch(() => {})
  }

  const landedPath = new URL(page.url()).pathname.replace(/(.)\/$/, '$1')
  if (landedPath !== routePath && isCatalogDetailPath(routePath)) {
    await page.close()
    console.warn(`Skipped ${routePath}: the app redirected to ${landedPath}`)
    return { rendered: false }
  }

  // Slug de fiche en double : l'app peut résoudre l'URL (ancien slug) mais
  // désigner une autre URL comme canonique. On rend la canonique à la place.
  if (isCatalogDetailPath(routePath)) {
    const canonicalPath = await page.evaluate(() => {
      const links = document.head.querySelectorAll('link[rel="canonical"]')
      const href = links[links.length - 1]?.getAttribute('href')
      return href ? new URL(href, location.href).pathname.replace(/(.)\/$/, '$1') : null
    })
    if (canonicalPath && canonicalPath !== routePath && isCatalogDetailPath(canonicalPath)) {
      await page.close()
      console.warn(`Skipped ${routePath}: its canonical page is ${canonicalPath}`)
      return { rendered: false, canonicalPath }
    }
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
    await page.close()
    throw new Error(`Prerender check failed for ${routePath}: ${problems.join('; ')}`)
  }
  const outputFile = routeToOutputFile(routePath)
  fs.mkdirSync(path.dirname(outputFile), { recursive: true })
  fs.writeFileSync(outputFile, html, 'utf8')
  await page.close()

  console.log(`Prerendered ${routePath} -> ${path.relative(distDir, outputFile)}`)
  return { rendered: true }
}

const PRERENDER_ATTEMPTS = 3

/**
 * Sous charge (pages rendues en parallèle, chunks de routes chargés à la
 * demande), une page peut ne pas avoir fini de démarrer quand on la fige : on la
 * recharge avant d'échouer.
 */
async function prerenderRoute(context, routePath) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await prerenderRouteOnce(context, routePath)
    } catch (error) {
      if (attempt >= PRERENDER_ATTEMPTS) {
        throw error
      }
      console.warn(`Retry ${routePath} (${attempt}/${PRERENDER_ATTEMPTS - 1}): ${error.message}`)
    }
  }
}

async function main() {
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ not found. Run vite build first.')
  }

  const routes = await listPublicPrerenderPathsAsync()
  const initialRoutes = new Set(routes)
  const queued = new Set(routes)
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
      const context = await browser.newContext()
      await context.route('**/*', (route) =>
        BLOCKED_RESOURCE_TYPES.has(route.request().resourceType()) ? route.abort() : route.continue(),
      )

      // Séquentiel, les ~550 pages (fiches exercices Hasura) dépassaient la limite
      // de temps des builds Cloudflare Pages : on les rend par lots en parallèle.
      const started = Date.now()
      let next = 0
      let done = 0
      const worker = async () => {
        while (next < routes.length) {
          const routePath = routes[next++]
          const result = await prerenderRoute(context, routePath)
          if (!result.rendered) {
            skipped.push(routePath)
          }
          if (result.canonicalPath && !queued.has(result.canonicalPath)) {
            queued.add(result.canonicalPath)
            routes.push(result.canonicalPath)
          }
          done += 1
          if (done % 50 === 0) {
            console.log(`… ${done}/${routes.length} pages (${Math.round((Date.now() - started) / 1000)} s)`)
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(prerenderConcurrency, routes.length) }, worker))
    } finally {
      await browser.close()
    }

    const added = routes.filter((routePath) => !initialRoutes.has(routePath) && !skipped.includes(routePath))
    if (skipped.length > 0 || added.length > 0) {
      const sitemapFile = path.join(distDir, 'sitemap.xml')
      if (fs.existsSync(sitemapFile)) {
        const siteUrl = (process.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr').replace(/\/$/, '')
        const kept = routes.filter((routePath) => !skipped.includes(routePath))
        fs.writeFileSync(
          sitemapFile,
          buildSitemapXml(siteUrl, kept, listSitemapLastmodByPath()),
          'utf8',
        )
      }
      console.warn(
        `Skipped ${skipped.length} catalog pages the app does not resolve or that duplicate a canonical page; ` +
          `added ${added.length} canonical pages (sitemap rebuilt).`,
      )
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
