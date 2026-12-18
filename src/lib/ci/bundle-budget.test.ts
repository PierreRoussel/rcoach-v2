import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import {
  budgetsFromMetrics,
  compareToBudget,
  formatReport,
  gzipSize,
  measureDist,
  parseIndexHtmlAssets,
} from '../../../scripts/lib/bundle-budget.mjs'

const INDEX_HTML = `<!doctype html><html><head>
<link rel="icon" href="/favicon.svg" />
<script>console.log('inline')</script>
<script type="module" crossorigin src="/assets/index-abc.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-def.js">
<link rel="stylesheet" crossorigin href="/assets/index-ghi.css">
<link rel="alternate" href="https://rcoach.fr/llms.txt">
</head><body></body></html>`

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function makeDist(files: Record<string, string>) {
  const dir = mkdtempSync(path.join(tmpdir(), 'bundle-budget-'))
  dirs.push(dir)
  mkdirSync(path.join(dir, 'assets'))
  for (const [rel, content] of Object.entries(files)) writeFileSync(path.join(dir, rel), content)
  return dir
}

describe('parseIndexHtmlAssets', () => {
  it('extrait entrée module, modulepreload et CSS locaux', () => {
    expect(parseIndexHtmlAssets(INDEX_HTML)).toEqual({
      entryJs: ['assets/index-abc.js'],
      preloadJs: ['assets/vendor-def.js'],
      css: ['assets/index-ghi.css'],
    })
  })
})

describe('measureDist', () => {
  it('mesure les tailles gzip et repère le plus gros chunk', () => {
    const big = 'x'.repeat(10) + Array.from({ length: 4000 }, (_, i) => i.toString(36)).join(',')
    const files = {
      'index.html': INDEX_HTML,
      'assets/index-abc.js': 'console.log("entry")',
      'assets/vendor-def.js': 'export const a = 1',
      'assets/lazy-xyz.js': big,
      'assets/index-ghi.css': 'body{color:red}',
    }
    const dist = makeDist(files)
    const { metrics, largestChunkName, entryName } = measureDist(dist)
    const entry = gzipSize(files['assets/index-abc.js'])
    const vendor = gzipSize(files['assets/vendor-def.js'])
    const lazy = gzipSize(big)

    expect(entryName).toBe('assets/index-abc.js')
    expect(largestChunkName).toBe('lazy-xyz.js')
    expect(metrics).toEqual({
      entryJs: entry,
      initialJs: entry + vendor,
      entryCss: gzipSize(files['assets/index-ghi.css']),
      largestChunk: lazy,
      totalJs: entry + vendor + lazy,
    })
  })

  it('échoue sans script module dans index.html', () => {
    const dist = makeDist({ 'index.html': '<html></html>' })
    expect(() => measureDist(dist)).toThrow(/script type="module"/)
  })
})

describe('budgets', () => {
  const metrics = { entryJs: 1000, initialJs: 5000, entryCss: 300, largestChunk: 9000, totalJs: 20000 }

  it('ajoute 10 % de marge arrondie au Ko supérieur', () => {
    expect(budgetsFromMetrics(metrics)).toEqual({
      entryJs: 2048,
      initialJs: 6144,
      entryCss: 1024,
      largestChunk: 10240,
      totalJs: 22528,
    })
  })

  it('signale un dépassement métrique par métrique', () => {
    const result = compareToBudget(metrics, { ...budgetsFromMetrics(metrics), entryJs: 999 })
    expect(result.ok).toBe(false)
    expect(result.rows.filter((row) => !row.ok).map((row) => row.metric)).toEqual(['entryJs'])
    expect(formatReport('web', result)).toContain('KO  entryJs')
  })

  it('accepte une mesure égale au plafond', () => {
    expect(compareToBudget(metrics, metrics).ok).toBe(true)
  })
})
