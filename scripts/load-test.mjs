/**
 * Test de charge léger : requêtes GET publiques, sans authentification ni écriture.
 *
 *   node scripts/load-test.mjs --url http://127.0.0.1:4173 --path / --path /tarifs --concurrency 20 --duration 15
 *
 * Refuse rcoach.fr et tout projet Nhost distant sans `--allow-production`.
 * Code de sortie 1 si plus de 1 % des requêtes échouent.
 */
import { isProductionTarget, parseArgs, resolveTargets, summarize } from './lib/load-test.mjs'

const MAX_ERROR_RATE = 0.01

let options
let targets
try {
  options = parseArgs(process.argv.slice(2))
  targets = resolveTargets(options)
  if (isProductionTarget(options.url) && !options.allowProduction) {
    throw new Error(
      `Refus : ${new URL(options.url).hostname} est la production. Ajoutez --allow-production si c'est vraiment voulu.`,
    )
  }
} catch (error) {
  console.error(`✗ ${error.message}`)
  process.exit(2)
}

const results = []
const startedAt = performance.now()
const deadline = startedAt + options.duration * 1000
let next = 0

async function requestOnce(url) {
  const start = performance.now()
  try {
    // Redirection non suivie : elle pourrait mener à un hôte refusé.
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(options.timeout * 1000) })
    await response.arrayBuffer()
    results.push({ status: response.status, ms: performance.now() - start })
  } catch (error) {
    results.push({ status: null, cause: error.cause?.code ?? error.name, ms: performance.now() - start })
    // Serveur injoignable : ne pas boucler à vide.
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

async function worker() {
  while (performance.now() < deadline) await requestOnce(targets[next++ % targets.length])
}

console.log(`${targets.length} URL sur ${new URL(options.url).origin}, ${options.concurrency} en parallèle, ${options.duration} s`)
await Promise.all(Array.from({ length: options.concurrency }, worker))

const summary = summarize(results, performance.now() - startedAt)
const ms = (value) => (value === null ? '—' : `${value.toFixed(1)} ms`)
console.log(`requêtes   ${summary.requests} (${summary.perSecond.toFixed(1)}/s)`)
console.log(`latence    p50 ${ms(summary.p50)} · p95 ${ms(summary.p95)} · p99 ${ms(summary.p99)} · max ${ms(summary.max)}`)
console.log(`erreurs    ${(summary.errorRate * 100).toFixed(2)} %`)
for (const [cause, count] of Object.entries(summary.causes)) console.log(`           ${cause} : ${count}`)
process.exitCode = summary.errorRate > MAX_ERROR_RATE ? 1 : 0
