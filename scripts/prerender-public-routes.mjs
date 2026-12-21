import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

import {
  MARKETING_STATIC_PATHS,
  listPublicPrerenderPathsAsync,
  listSitemapLastmodByPath,
} from './lib/public-routes.mjs'
import { loadEnvLocal } from './lib/load-env-local.mjs'
import {
  createResponseCache,
  installPrerenderNetwork,
  publicGraphqlOrigin,
} from './lib/prerender-network.mjs'
import { listStaticPageLastmodByPath } from './lib/static-lastmod.mjs'
import {
  appendLlmsFullCalculatorText,
  buildSitemapXml,
  checkPrerenderedHtml,
  isNoIndexHtml,
  prerenderOutputRelativePath,
} from './lib/seo-deploy.mjs'

/** Page 404 du site public (NotFoundContent), figée en `dist/404.html`. */
const NOT_FOUND_ROUTE = '/404'

// Miroir de src/lib/seo/static-head.ts (script Node sans alias TS).
const STATIC_HEAD_ATTRIBUTE = 'data-static-head'
const PAGE_META_HEAD_SELECTOR = [
  'title:not([data-default-title])',
  'meta[name="description"]',
  'meta[name="keywords"]',
  'meta[name="robots"]',
  'meta[name^="twitter:"]',
  'meta[property^="og:"]',
  'meta[property^="article:"]',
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

/** Pages calculateur : leur méthode et leur FAQ sont reprises dans llms-full.txt. */
function isCalculatorPath(routePath) {
  return /^\/outils\/[^/]+$/.test(routePath)
}

/**
 * Méthode d'un calculateur (section `calculator-method`) en Markdown, et FAQ lue
 * dans son JSON-LD FAQPage : le texte publié est la seule source.
 */
async function extractCalculatorForLlms(page, routePath) {
  const extracted = await page.evaluate(() => {
    const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim()
    const section = document.querySelector('[data-testid="calculator-method"]')
    if (!section) return null
    const lines = []
    for (const element of section.querySelectorAll('h3, p, li, table')) {
      if (element.closest('table') && element.tagName !== 'TABLE') continue
      const text = clean(element.textContent)
      // Ligne vide après une liste : sinon le paragraphe suivant s'y rattache en Markdown.
      if (element.tagName !== 'LI' && /^(-|1\.) /.test(lines[lines.length - 1] ?? '')) lines.push('')
      if (element.tagName === 'H3') {
        lines.push('', `### ${text}`, '')
      } else if (element.tagName === 'P') {
        lines.push(text, '')
      } else if (element.tagName === 'LI') {
        const link = element.querySelector('a[href^="/"]')
        const marker = element.parentElement?.tagName === 'OL' ? '1.' : '-'
        lines.push(link ? `${marker} [${text}](${link.getAttribute('href')})` : `${marker} ${text}`)
      } else {
        const rows = [...element.querySelectorAll('tr')].map(
          (row) => `| ${[...row.cells].map((cell) => clean(cell.textContent).replace(/\|/g, '\\|')).join(' | ')} |`,
        )
        if (rows.length > 0) {
          const columns = element.querySelector('tr')?.cells.length ?? 1
          rows.splice(1, 0, `| ${Array.from({ length: columns }, () => '---').join(' | ')} |`)
        }
        lines.push('', ...rows, '')
      }
    }
    const faq = []
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent ?? '')
        for (const entry of Array.isArray(data) ? data : [data]) {
          if (entry?.['@type'] !== 'FAQPage') continue
          for (const question of entry.mainEntity ?? []) {
            faq.push({ question: question.name, answer: question.acceptedAnswer?.text ?? '' })
          }
        }
      } catch {
        // JSON-LD illisible : on garde la méthode sans FAQ.
      }
    }
    return {
      title: clean(document.querySelector('h1')?.textContent),
      description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
      markdown: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
      faq,
    }
  })
  return extracted ? { path: routePath, ...extracted } : null
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '../dist')
const previewPort = Number(process.env.PRERENDER_PORT ?? 4173)
const previewOrigin = `http://127.0.0.1:${previewPort}`
/**
 * Pages rendues en parallèle : chaque page passe surtout du temps à attendre
 * (`networkidle`), on dépasse donc le nombre de cœurs. 8 au minimum (machines
 * de build Cloudflare), 12 au plus (au-delà, plus lent en local sur 20 cœurs).
 */
const prerenderConcurrency = Math.max(
  1,
  Number(process.env.PRERENDER_CONCURRENCY ?? Math.min(12, Math.max(8, os.availableParallelism()))),
)
/**
 * Au-delà de ce nombre de pages en échec (après essais), on arrête le rendu :
 * Nhost ou l'app est cassé, inutile d'attendre la fin pour échouer.
 */
const maxPrerenderFailures = Math.max(1, Number(process.env.PRERENDER_MAX_FAILURES ?? 20))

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
  return path.join(distDir, prerenderOutputRelativePath(routePath))
}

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

  // Fiche en double (homonyme suffixé, ancien slug) : l'app résout l'URL mais
  // désigne une autre fiche comme canonique. On fige la page telle quelle (son
  // canonical pointe vers l'autre fiche), hors sitemap, et on rend la canonique.
  let expectedCanonicalPath = routePath
  if (isCatalogDetailPath(routePath)) {
    const canonicalPath = await page.evaluate(() => {
      const links = document.head.querySelectorAll('link[rel="canonical"]')
      const href = links[links.length - 1]?.getAttribute('href')
      return href ? new URL(href, location.href).pathname.replace(/(.)\/$/, '$1') : null
    })
    // Fiche dépubliée ou slug inconnu : l'app affiche la page 404 à cette URL.
    if (canonicalPath === NOT_FOUND_ROUTE) {
      await page.close()
      console.warn(`Skipped ${routePath}: the app shows the 404 page`)
      return { rendered: false }
    }
    if (canonicalPath && canonicalPath !== routePath && isCatalogDetailPath(canonicalPath)) {
      console.warn(`Unlisted ${routePath}: its canonical page is ${canonicalPath}`)
      expectedCanonicalPath = canonicalPath
    }
  }

  // Les balises de PageMeta figées ici doivent céder la place à celles que React
  // reposera au chargement : même marqueur que les défauts de index.html.
  await page.evaluate(
    ({ selector, attribute }) => {
      for (const element of document.head.querySelectorAll(selector)) {
        element.setAttribute(attribute, '')
      }
      // Un seul <title> dans le HTML figé : le titre de la page remplace le texte
      // du titre par défaut de index.html. Celui-ci garde `data-default-title`
      // (non retiré au démarrage), il reste le repli des routes sans PageMeta.
      const defaultTitle = document.head.querySelector('title[data-default-title]')
      const pageTitles = [...document.head.querySelectorAll('title:not([data-default-title])')]
      const pageTitle = pageTitles[pageTitles.length - 1]
      if (defaultTitle && pageTitle) {
        defaultTitle.textContent = pageTitle.textContent
        for (const title of pageTitles) title.remove()
      }
      // Le préchargement des imports dynamiques de Vite pose des `modulepreload`
      // en URL absolue (origine du serveur preview local) : relatives, elles
      // pointent vers le site déployé au lieu d'échouer (console, CSP, LCP).
      for (const element of document.querySelectorAll('[href], [src]')) {
        for (const name of ['href', 'src']) {
          const value = element.getAttribute(name)
          if (value?.startsWith(`${location.origin}/`)) {
            element.setAttribute(name, value.slice(location.origin.length))
          }
        }
      }
    },
    { selector: PAGE_META_HEAD_SELECTOR, attribute: STATIC_HEAD_ATTRIBUTE },
  )

  const calculator = isCalculatorPath(routePath) ? await extractCalculatorForLlms(page, routePath) : null
  const html = await page.content()
  const problems = checkPrerenderedHtml(expectedCanonicalPath, html)
  if (problems.length > 0) {
    await page.close()
    throw new Error(`Prerender check failed for ${routePath}: ${problems.join('; ')}`)
  }
  const outputFile = routeToOutputFile(routePath)
  fs.mkdirSync(path.dirname(outputFile), { recursive: true })
  fs.writeFileSync(outputFile, html, 'utf8')
  await page.close()

  console.log(`Prerendered ${routePath} -> ${path.relative(distDir, outputFile)}`)
  // Une page noindex (fiche sans contenu) ou non canonique reste servie mais
  // ne figure pas dans le sitemap.
  const inSitemap = expectedCanonicalPath === routePath && !isNoIndexHtml(html)
  return {
    rendered: true,
    inSitemap,
    ...(calculator ? { calculator } : {}),
    ...(expectedCanonicalPath !== routePath ? { canonicalPath: expectedCanonicalPath } : {}),
  }
}

async function prerenderNotFoundPage(context) {
  const result = await prerenderRoute(context, NOT_FOUND_ROUTE)
  const html = fs.readFileSync(routeToOutputFile(NOT_FOUND_ROUTE), 'utf8')
  if (!result.rendered || !isNoIndexHtml(html) || !html.includes('Page introuvable')) {
    throw new Error('404 page check failed: expected a noindex "Page introuvable" page')
  }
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

  const started = Date.now()
  loadEnvLocal()
  const routes = await listPublicPrerenderPathsAsync()
  const graphqlOrigin = publicGraphqlOrigin()
  // Sans les fiches du catalogue (Nhost injoignable au build), le site serait
  // déployé sans elles et sans erreur : on échoue plutôt.
  if (graphqlOrigin && !routes.some((routePath) => /^\/exercices\/[^/]+\/[^/]+$/.test(routePath))) {
    throw new Error('Exercise catalog unavailable: no exercise sheet to prerender (Nhost unreachable?).')
  }
  const initialRoutes = new Set(routes)
  const queued = new Set(routes)
  let preview = null
  let startedPreview = false
  let network = null
  const skipped = []
  const unlisted = []
  const calculators = []
  const failures = []

  // Simple sonde : un preview déjà lancé répond tout de suite. Attendre ici le
  // délai complet (60 s) retardait d'autant chaque build où on le lance nous-mêmes.
  try {
    await waitForServer(`${previewOrigin}/`, 1_000)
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
      // Service worker bloqué : ses requêtes échapperaient à `context.route`.
      const context = await browser.newContext({ serviceWorkers: 'block' })
      network = await installPrerenderNetwork(context, {
        cacheableOrigins: new Set(graphqlOrigin ? [graphqlOrigin] : []),
        cache: createResponseCache(),
      })

      // Séquentiel, les ~550 pages (fiches exercices Hasura) dépassaient la limite
      // de temps des builds Cloudflare Pages : on les rend par lots en parallèle.
      let next = 0
      let done = 0
      const worker = async () => {
        while (next < routes.length && failures.length < maxPrerenderFailures) {
          const routePath = routes[next++]
          let result
          try {
            result = await prerenderRoute(context, routePath)
          } catch (error) {
            console.error(`Failed ${routePath}: ${error.message}`)
            failures.push({ routePath, message: error.message })
            continue
          }
          if (result.calculator) {
            calculators.push(result.calculator)
          }
          if (!result.rendered) {
            skipped.push(routePath)
          } else if (!result.inSitemap) {
            unlisted.push(routePath)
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

      // Page 404 : une URL inconnue rend NotFoundContent. Figée en `404.html`,
      // Cloudflare Pages la sert avec le statut 404 (et non plus l'accueil en 200).
      // Les espaces connectés gardent leur repli via les réécritures de `_redirects`.
      try {
        await prerenderNotFoundPage(context)
      } catch (error) {
        failures.push({ routePath: NOT_FOUND_ROUTE, message: error.message })
      }
    } finally {
      await browser.close()
    }

    if (network) {
      const { stats } = network.cache
      console.log(
        `Network: ${stats.upstream} requests to Nhost for ${stats.requests} data requests ` +
          `(${stats.hits} served from cache, ${stats.retries} retries), ` +
          `${network.counters.passthroughExternal} other external requests, ` +
          `${network.counters.blocked} fonts/images blocked.`,
      )
    }

    // Site partiel interdit : une page en échec fait échouer le build (code non
    // nul), avec la liste des routes concernées.
    if (failures.length > 0) {
      const stopped = failures.length >= maxPrerenderFailures ? ' (stopped early)' : ''
      throw new Error(
        `Prerender failed for ${failures.length} routes${stopped}:\n` +
          failures.map(({ routePath, message }) => `  - ${routePath}: ${message}`).join('\n'),
      )
    }

    const llmsFullFile = path.join(distDir, 'llms-full.txt')
    if (calculators.length > 0 && fs.existsSync(llmsFullFile)) {
      const siteUrl = (process.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr').replace(/\/$/, '')
      fs.writeFileSync(
        llmsFullFile,
        appendLlmsFullCalculatorText(fs.readFileSync(llmsFullFile, 'utf8'), siteUrl, calculators),
        'utf8',
      )
      console.log(`Added ${calculators.length} calculator pages to llms-full.txt`)
    }

    const added = routes.filter((routePath) => !initialRoutes.has(routePath) && !skipped.includes(routePath))
    if (skipped.length > 0 || added.length > 0 || unlisted.length > 0) {
      const sitemapFile = path.join(distDir, 'sitemap.xml')
      if (fs.existsSync(sitemapFile)) {
        const siteUrl = (process.env.VITE_LEGAL_BASE_URL ?? 'https://rcoach.fr').replace(/\/$/, '')
        const kept = routes.filter(
          (routePath) => !skipped.includes(routePath) && !unlisted.includes(routePath),
        )
        fs.writeFileSync(
          sitemapFile,
          buildSitemapXml(siteUrl, kept, {
            ...listStaticPageLastmodByPath(MARKETING_STATIC_PATHS),
            ...listSitemapLastmodByPath(),
          }),
          'utf8',
        )
      }
      console.warn(
        `Skipped ${skipped.length} catalog pages the app does not resolve; ` +
          `${unlisted.length} pages kept out of the sitemap (noindex or duplicate of a canonical page); ` +
          `added ${added.length} canonical pages (sitemap rebuilt).`,
      )
    }

    console.log(
      `Prerendered ${routes.length - skipped.length} public routes in ${Math.round((Date.now() - started) / 1000)} s.`,
    )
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
