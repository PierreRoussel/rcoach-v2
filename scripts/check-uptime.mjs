#!/usr/bin/env node
/**
 * Contrôle de disponibilité du site et du backend (SPEC-DISP-001), lancé par
 * .github/workflows/uptime.yml. Lecture seule, sans secret : adresses publiques.
 * Usage : node scripts/check-uptime.mjs
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const NHOST = (service) => `https://knnxqdyuwqvdrupkbvgr.${service}.eu-central-1.nhost.run`

export const UPTIME_CHECKS = [
  // La protection anti-robots de Cloudflare filtre les machines de GitHub sur rcoach.fr : le
  // domaine est joignable, mais son contenu se contrôle sur l'adresse Cloudflare Pages.
  {
    name: 'Domaine rcoach.fr',
    url: 'https://rcoach.fr/',
    allowChallenge: true,
    expect: (body) => body.includes('id="root"') && body.includes('RCoach'),
  },
  {
    name: 'Site',
    url: 'https://rcoach-v2.pages.dev/',
    expect: (body) => body.includes('id="root"') && body.includes('RCoach'),
  },
  {
    name: 'Confidentialité',
    url: 'https://rcoach-v2.pages.dev/legal/privacy',
    expect: (body) => body.includes('id="root"'),
  },
  { name: 'Authentification', url: `${NHOST('auth')}/healthz`, expect: (body) => body.includes('ok') },
  {
    name: 'GraphQL (et base)',
    url: `${NHOST('graphql')}/v1`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '{ __typename }' }),
    },
    expect: (body) => JSON.parse(body)?.data?.__typename === 'query_root',
  },
  { name: 'Fonctions', url: `${NHOST('functions')}/v1/mcp`, expect: (body) => Boolean(JSON.parse(body)?.name) },
]

/** Un essai : `null` si tout va bien, sinon la raison. */
export async function runCheckOnce(check, { fetchImpl = fetch, timeoutMs = 15_000 } = {}) {
  try {
    const response = await fetchImpl(check.url, { ...check.init, signal: AbortSignal.timeout(timeoutMs) })
    if (check.allowChallenge && response.headers.get('cf-mitigated') === 'challenge') return null
    if (response.status !== 200) return `HTTP ${response.status}`
    return check.expect(await response.text()) ? null : 'contenu inattendu'
  } catch (error) {
    return error instanceof Error ? `${error.name} : ${error.message}` : String(error)
  }
}

/** Plusieurs essais espacés : une coupure de quelques secondes ne déclenche pas d'alerte. */
export async function runCheck(check, { attempts = 4, delayMs = 20_000, ...options } = {}) {
  let failure = null
  for (let attempt = 1; attempt <= attempts; attempt++) {
    failure = await runCheckOnce(check, options)
    if (!failure) return { name: check.name, ok: true, attempts: attempt }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  return { name: check.name, ok: false, attempts, failure }
}

async function main() {
  const results = await Promise.all(UPTIME_CHECKS.map((check) => runCheck(check)))
  for (const result of results) {
    console.log(
      result.ok
        ? `OK     ${result.name}${result.attempts > 1 ? ` (au ${result.attempts}e essai)` : ''}`
        : `ÉCHEC  ${result.name} : ${result.failure} (${result.attempts} essais)`,
    )
  }
  if (results.some((result) => !result.ok)) process.exitCode = 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
