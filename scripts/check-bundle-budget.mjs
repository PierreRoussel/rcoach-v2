#!/usr/bin/env node
/**
 * Contrôle du budget de bundle (SPEC-PERF-002) sur `dist/` après `vite build`.
 *
 *   node scripts/check-bundle-budget.mjs web        # après `npx vite build`
 *   node scripts/check-bundle-budget.mjs android    # après `npx vite build --mode android`
 *   node scripts/check-bundle-budget.mjs web --update   # réécrit les plafonds (mesure + 10 %)
 *
 * Les plafonds sont versionnés dans `bundle-budgets.json` : les relever est une décision
 * explicite, visible en revue.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  budgetsFromMetrics,
  compareToBudget,
  formatKiB,
  formatReport,
  measureDist,
} from './lib/bundle-budget.mjs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const budgetsPath = path.join(root, 'bundle-budgets.json')
const TARGETS = ['web', 'android']

const [target, ...flags] = process.argv.slice(2)
if (!TARGETS.includes(target)) {
  console.error(`Usage : node scripts/check-bundle-budget.mjs <${TARGETS.join('|')}> [--update]`)
  process.exit(2)
}

const { metrics, largestChunkName, entryName } = measureDist(path.join(root, 'dist'))
const budgets = existsSync(budgetsPath) ? JSON.parse(readFileSync(budgetsPath, 'utf8')) : {}

if (flags.includes('--update')) {
  budgets[target] = budgetsFromMetrics(metrics)
  writeFileSync(budgetsPath, `${JSON.stringify(budgets, null, 2)}\n`)
  console.log(`bundle-budgets.json : plafonds « ${target} » mis à jour (mesure + 10 %).`)
}

const result = compareToBudget(metrics, budgets[target])
console.log(formatReport(target, result))
console.log(`  entrée : ${entryName} — plus gros chunk : ${largestChunkName} (${formatKiB(metrics.largestChunk)})`)

if (!budgets[target]) {
  console.error(`ÉCHEC : aucun budget « ${target} » dans bundle-budgets.json (lancez avec --update).`)
  process.exit(1)
}
if (!result.ok) {
  console.error(
    'ÉCHEC : budget de bundle dépassé. Allégez le bundle (import dynamique, dépendance plus légère) ' +
      'ou relevez le plafond explicitement avec --update et justifiez-le en revue.',
  )
  process.exit(1)
}
