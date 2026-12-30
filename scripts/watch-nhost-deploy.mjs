#!/usr/bin/env node
/**
 * Attend le check « Nhost » d'un commit de main et réveille Claude s'il a échoué
 * (.github/workflows/nhost-deploy-watch.yml). Voir docs/reparation-nhost.md.
 * Usage : GITHUB_REPOSITORY=… GITHUB_SHA=… GITHUB_TOKEN=… node scripts/watch-nhost-deploy.mjs
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { wakeClaude } from '../workers/nhost-watch/watch.mjs'

const FAILED = new Set(['failure', 'timed_out', 'startup_failure'])

/** `null` tant que le déploiement n'est pas terminé. */
export function deployOutcome(checkRuns) {
  const run = checkRuns
    .filter((entry) => entry.name === 'Nhost' && entry.app?.slug === 'nhost')
    .sort((a, b) => b.id - a.id)[0]
  if (!run || run.status !== 'completed') return null
  return { failed: FAILED.has(run.conclusion), conclusion: run.conclusion, url: run.details_url }
}

/** Un correctif posé par Claude qui échoue ne relance pas Claude : la session qui l'a posé le suit déjà. */
export const isRepairCommit = (message) => /^Reparation-Auto: oui$/m.test(message)

export async function waitForDeploy(readCheckRuns, { attempts = 60, delayMs = 30_000 } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const outcome = deployOutcome(await readCheckRuns().catch(() => []))
    if (outcome) return outcome
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  return null
}

async function main() {
  const { GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_TOKEN, COMMIT_MESSAGE = '' } = process.env
  const { CLAUDE_REPAIR_URL, CLAUDE_REPAIR_TOKEN } = process.env
  const outcome = await waitForDeploy(async () => {
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_REPOSITORY}/commits/${GITHUB_SHA}/check-runs?check_name=Nhost`,
      { headers: { Authorization: `Bearer ${GITHUB_TOKEN}` }, signal: AbortSignal.timeout(15_000) },
    )
    if (!response.ok) throw new Error(`GitHub : HTTP ${response.status}`)
    return (await response.json()).check_runs
  })

  if (!outcome) return console.log('::warning::Aucun résultat de déploiement Nhost après 30 minutes.')
  console.log(`Déploiement Nhost : ${outcome.conclusion}`)
  if (!outcome.failed) return

  // L'échec du job reste visible (et envoyé par e-mail) même si Claude est bien réveillé.
  process.exitCode = 1
  if (isRepairCommit(COMMIT_MESSAGE)) return console.log('Commit de réparation : Claude n’est pas relancé.')
  if (!CLAUDE_REPAIR_URL || !CLAUDE_REPAIR_TOKEN) return console.log('::warning::Secrets CLAUDE_REPAIR_* absents.')
  await wakeClaude({
    url: CLAUDE_REPAIR_URL,
    token: CLAUDE_REPAIR_TOKEN,
    text: `Déploiement Nhost en échec sur main, commit ${GITHUB_SHA}. Journal : ${outcome.url}. Source : GitHub Actions.`,
  })
  console.log('Claude est réveillé.')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
