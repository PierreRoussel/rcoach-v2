/**
 * Budget de bundle (SPEC-PERF-002) : mesure gzip des assets d'un `dist/` Vite et
 * comparaison à des plafonds versionnés (`bundle-budgets.json`).
 *
 * Métriques (octets gzip, niveau 9) :
 * - entryJs      : script module référencé par `dist/index.html` ;
 * - initialJs    : entrée + chunks `modulepreload` de `index.html` (JS chargé au démarrage) ;
 * - entryCss     : feuilles de style liées par `index.html` ;
 * - largestChunk : plus gros fichier JS de `dist/assets` ;
 * - totalJs      : somme de tous les JS de `dist/assets`.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

export const BUDGET_METRICS = ['entryJs', 'initialJs', 'entryCss', 'largestChunk', 'totalJs']

/** Marge appliquée par `--update` au-dessus de la mesure courante. */
export const DEFAULT_HEADROOM = 0.1

export function gzipSize(buffer) {
  return gzipSync(buffer, { level: 9 }).length
}

/** Chemins `/assets/…` (sans slash initial) référencés par `index.html`. */
export function parseIndexHtmlAssets(html) {
  const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]+)"`))?.[1]
  const local = (href) => (href && href.startsWith('/') ? href.slice(1) : href)
  const entryJs = []
  const preloadJs = []
  const css = []
  for (const tag of html.match(/<(script|link)\b[^>]*>/g) ?? []) {
    if (tag.startsWith('<script')) {
      const src = attr(tag, 'src')
      if (src && /type="module"/.test(tag)) entryJs.push(local(src))
      continue
    }
    const rel = attr(tag, 'rel')
    const href = attr(tag, 'href')
    if (!href || !href.startsWith('/assets/')) continue
    if (rel === 'modulepreload') preloadJs.push(local(href))
    else if (rel === 'stylesheet') css.push(local(href))
  }
  return { entryJs, preloadJs, css }
}

/**
 * @param {string} distDir
 * @returns {{ metrics: Record<string, number>, largestChunkName: string, entryName: string }}
 */
export function measureDist(distDir) {
  const html = readFileSync(path.join(distDir, 'index.html'), 'utf8')
  const refs = parseIndexHtmlAssets(html)
  if (refs.entryJs.length === 0) {
    throw new Error(`aucun <script type="module" src> dans ${path.join(distDir, 'index.html')}`)
  }
  const cache = new Map()
  const sizeOf = (rel) => {
    if (!cache.has(rel)) cache.set(rel, gzipSize(readFileSync(path.join(distDir, rel))))
    return cache.get(rel)
  }
  const sum = (list) => [...new Set(list)].reduce((acc, rel) => acc + sizeOf(rel), 0)

  let largestChunk = 0
  let largestChunkName = ''
  let totalJs = 0
  for (const file of readdirSync(path.join(distDir, 'assets'))) {
    if (!file.endsWith('.js')) continue
    const size = sizeOf(`assets/${file}`)
    totalJs += size
    if (size > largestChunk) {
      largestChunk = size
      largestChunkName = file
    }
  }

  return {
    metrics: {
      entryJs: sum(refs.entryJs),
      initialJs: sum([...refs.entryJs, ...refs.preloadJs]),
      entryCss: sum(refs.css),
      largestChunk,
      totalJs,
    },
    largestChunkName,
    entryName: refs.entryJs.join(', '),
  }
}

/** Plafonds = mesure × (1 + marge), arrondis au Ko supérieur. */
export function budgetsFromMetrics(metrics, headroom = DEFAULT_HEADROOM) {
  const out = {}
  for (const key of BUDGET_METRICS) {
    out[key] = Math.ceil((metrics[key] * (1 + headroom)) / 1024) * 1024
  }
  return out
}

/**
 * @returns {{ ok: boolean, rows: Array<{ metric: string, actual: number, budget: number | undefined, ok: boolean }> }}
 */
export function compareToBudget(metrics, budget) {
  const rows = BUDGET_METRICS.map((metric) => {
    const actual = metrics[metric]
    const limit = budget?.[metric]
    return { metric, actual, budget: limit, ok: typeof limit !== 'number' || actual <= limit }
  })
  return { ok: rows.every((row) => row.ok), rows }
}

export function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} Ko`
}

export function formatReport(target, result) {
  const lines = [`Budget de bundle « ${target} » (gzip) :`]
  for (const row of result.rows) {
    const limit = typeof row.budget === 'number' ? formatKiB(row.budget) : '—'
    const pct =
      typeof row.budget === 'number' ? ` (${Math.round((row.actual / row.budget) * 100)} %)` : ''
    lines.push(
      `  ${row.ok ? 'OK ' : 'KO '} ${row.metric.padEnd(13)} ${formatKiB(row.actual).padStart(10)} / ${limit}${pct}`,
    )
  }
  return lines.join('\n')
}
