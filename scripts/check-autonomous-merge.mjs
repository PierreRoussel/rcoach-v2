#!/usr/bin/env node
/**
 * Garde-fou : dit si une réparation peut être mergée sans l'accord de ppro
 * (docs/reparation-nhost.md). Liste blanche : ce qui n'est pas prévu est refusé.
 * Usage : node scripts/check-autonomous-merge.mjs [base]   (défaut : origin/main)
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Paiement, comptes, accès des agents et code partagé d'authentification : jamais sans accord. */
const SENSITIVE_FUNCTIONS =
  /^functions\/(_billing|_account|_agent|_shared|_share|account-|admin-|agent-|auth-|mcp|play-|stripe-)/
const SENSITIVE_LINES = /process\.env|secret|x-hasura|authorization|bearer|jwt|token|role|permission/i

const withoutComments = (yaml) =>
  yaml
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.trim().startsWith('#'))
    .join('\n')

/** Raison du refus d'un fichier, ou `null`. `before`/`after` valent `null` si le fichier n'existe pas. */
export function refusal({ file, before, after, changedLines }) {
  if (/^docs\/.+\.md$/.test(file) || /^(src|functions)\/.+\.test\.ts$/.test(file)) return null
  if (/^nhost\/metadata\/.+\.ya?ml$/.test(file)) {
    const onlyComments = before !== null && after !== null && withoutComments(before) === withoutComments(after)
    return onlyComments ? null : 'metadata (permissions possibles)'
  }
  if (!/^functions\/.+\.ts$/.test(file)) return 'hors des fichiers autorisés'
  if (SENSITIVE_FUNCTIONS.test(file)) return 'fonction sensible'
  if (after === null) return 'fonction supprimée'
  if (changedLines.some((line) => SENSITIVE_LINES.test(line))) return 'ligne liée à un secret ou à un droit'
  return null
}

export function refusals(changes) {
  if (changes.length === 0) return [{ file: '(aucun)', reason: 'aucune modification' }]
  return changes.flatMap((change) => {
    const reason = refusal(change)
    return reason ? [{ file: change.file, reason }] : []
  })
}

function readChanges(base) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const from = git('merge-base', base, 'HEAD').trim()
  const show = (ref, file) => {
    try {
      return execFileSync('git', ['show', `${ref}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      return null
    }
  }
  // --no-renames : un fichier déplacé compte comme une suppression et un ajout.
  return git('diff', '--name-only', '--no-renames', '-z', from, 'HEAD')
    .split('\0')
    .filter(Boolean)
    .map((file) => ({
      file,
      before: show(from, file),
      after: show('HEAD', file),
      changedLines: git('diff', '--no-renames', '-U0', from, 'HEAD', '--', file)
        .split('\n')
        .filter((line) => /^[+-](?![+-]{2} )/.test(line)),
    }))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const refused = refusals(readChanges(process.argv[2] ?? 'origin/main'))
  for (const { file, reason } of refused) console.log(`REFUS  ${file} : ${reason}`)
  console.log(refused.length ? 'Merge autonome interdit : laisser la PR à ppro.' : 'Merge autonome possible.')
  if (refused.length) process.exitCode = 1
}
