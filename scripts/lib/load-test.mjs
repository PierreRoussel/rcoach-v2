/** Helpers purs de `scripts/load-test.mjs`, testés par src/lib/ci/load-test.test.ts. */

/** Cibles de production : refusées sans `--allow-production`. */
const PRODUCTION_HOSTS = [/(^|\.)rcoach\.fr$/, /(^|\.)nhost\.run$/]

export const DEFAULTS = { url: '', concurrency: 10, duration: 10, timeout: 10, paths: ['/'], allowProduction: false }
const LIMITS = { concurrency: 200, duration: 300, timeout: 60 }

/** Arguments `--nom valeur` (ou `--nom=valeur`) ; lève une erreur lisible si l'un est invalide. */
export function parseArgs(argv) {
  const options = { ...DEFAULTS }
  const paths = []
  const args = argv.flatMap((arg) => (/^--[a-z-]+=/.test(arg) ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg]))
  for (let i = 0; i < args.length; i += 1) {
    const name = args[i].replace(/^--/, '')
    if (name === 'allow-production') {
      options.allowProduction = true
      continue
    }
    const value = args[(i += 1)]
    if (value === undefined) throw new Error(`Valeur manquante pour --${name}.`)
    if (name === 'url') options.url = value
    else if (name === 'path') paths.push(value)
    else if (name in LIMITS) {
      const number = Number(value)
      if (!Number.isInteger(number) || number < 1 || number > LIMITS[name]) {
        throw new Error(`--${name} doit être un entier entre 1 et ${LIMITS[name]}.`)
      }
      options[name] = number
    } else throw new Error(`Option inconnue : --${name}.`)
  }
  if (!options.url) throw new Error('--url est requis (ex. --url http://127.0.0.1:4173).')
  if (paths.length > 0) options.paths = paths
  return options
}

/** Vrai si `url` vise le site ou un projet Nhost (seule la production existe aujourd'hui). */
export function isProductionTarget(url) {
  const host = new URL(url).hostname.toLowerCase().replace(/\.$/, '')
  return host !== 'local.nhost.run' && !host.endsWith('.local.nhost.run') && PRODUCTION_HOSTS.some((re) => re.test(host))
}

/** URL à appeler, toutes sur l'origine de `url` : un chemin absolu ne peut pas viser un autre hôte. */
export function resolveTargets({ url, paths }) {
  const base = new URL(url)
  if (!['http:', 'https:'].includes(base.protocol)) throw new Error('--url doit être en http ou https.')
  return paths.map((item) => {
    const target = new URL(item, base)
    if (target.origin !== base.origin) throw new Error(`--path ${item} sort de ${base.origin}.`)
    return target.href
  })
}

/** Percentile (rang le plus proche) d'une liste triée. */
export function percentile(sorted, p) {
  if (sorted.length === 0) return null
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]
}

/** Résumé : la latence ne compte que les réponses reçues ; une réponse >= 400 est une erreur. */
export function summarize(results, elapsedMs) {
  const latencies = results.filter((r) => r.status !== null).map((r) => r.ms).sort((a, b) => a - b)
  const errors = results.filter((r) => r.status === null || r.status >= 400)
  const causes = {}
  for (const { status, cause } of errors) {
    const key = status === null ? cause : `HTTP ${status}`
    causes[key] = (causes[key] ?? 0) + 1
  }
  return {
    requests: results.length,
    perSecond: elapsedMs > 0 ? (results.length * 1000) / elapsedMs : 0,
    p50: percentile(latencies, 50),
    p95: percentile(latencies, 95),
    p99: percentile(latencies, 99),
    max: latencies.at(-1) ?? null,
    errorRate: results.length > 0 ? errors.length / results.length : 0,
    causes,
  }
}
