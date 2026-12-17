import fs from 'node:fs'
import path from 'node:path'

import type { Page } from '@playwright/test'

export type LocalTestAccount = {
  email: string
  password: string
}

export type LocalCoachTestAccount = LocalTestAccount

const ACCOUNT_RELATIVE = path.join('.local', 'test-account.md')

/** Compte e2e via variables d'environnement (CI / sessions cloud) ; null si incomplet. */
export function readEnvTestAccount(env: NodeJS.ProcessEnv = process.env): LocalTestAccount | null {
  const email = env.RCOACH_E2E_EMAIL?.trim()
  const password = env.RCOACH_E2E_PASSWORD?.trim()
  if (!email || !password) return null
  return { email, password }
}

/**
 * Compte athlète e2e : `RCOACH_E2E_EMAIL` / `RCOACH_E2E_PASSWORD` d'abord, sinon
 * `.local/test-account.md` (table Email / Mot de passe). Null si aucun des deux.
 */
export function readLocalTestAccount(
  cwd = process.cwd(),
): LocalTestAccount | null {
  const fromEnv = readEnvTestAccount()
  if (fromEnv) return fromEnv
  const filePath = path.join(cwd, ACCOUNT_RELATIVE)
  if (!fs.existsSync(filePath)) return null

  const text = fs.readFileSync(filePath, 'utf8')
  const email =
    matchTableCell(text, /Email\s*\|\s*`?([^`|\n]+)`?/i) ??
    matchLabeled(text, /Email\s*[:=]\s*`?([^\s`|]+)`?/i)
  const password =
    matchTableCell(text, /Mot de passe\s*\|\s*`?([^`|\n]+)`?/i) ??
    matchLabeled(text, /(?:Mot de passe|Password)\s*[:=]\s*`?([^\s`|]+)`?/i)

  if (!email || !password) return null
  return { email: email.trim(), password: password.trim() }
}

/** Coach ERP e2e — optional dedicated rows, else same as athlete test account. */
export function readLocalCoachTestAccount(
  cwd = process.cwd(),
): LocalCoachTestAccount | null {
  const filePath = path.join(cwd, ACCOUNT_RELATIVE)
  if (!fs.existsSync(filePath)) return null

  const text = fs.readFileSync(filePath, 'utf8')
  const email =
    matchTableCell(text, /Email coach\s*\|\s*`?([^`|\n]+)`?/i) ??
    matchLabeled(text, /Email coach\s*[:=]\s*`?([^\s`|]+)`?/i)
  const password =
    matchTableCell(text, /Mot de passe coach\s*\|\s*`?([^`|\n]+)`?/i) ??
    matchLabeled(text, /(?:Mot de passe coach|Coach password)\s*[:=]\s*`?([^\s`|]+)`?/i)

  if (email && password) {
    return { email: email.trim(), password: password.trim() }
  }

  return readLocalTestAccount(cwd)
}

function matchTableCell(text: string, re: RegExp): string | null {
  const m = text.match(re)
  return m?.[1]?.trim() ? m[1].trim() : null
}

function matchLabeled(text: string, re: RegExp): string | null {
  const m = text.match(re)
  return m?.[1]?.trim() ? m[1].trim() : null
}

export async function loginWithLocalAccount(
  page: Page,
  account: LocalTestAccount,
): Promise<void> {
  await page.goto('/auth/login')
  await page.locator('#email').fill(account.email)
  await page.locator('#password').fill(account.password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
  await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 })
}

export async function loginWithLocalCoachAccount(
  page: Page,
  account: LocalCoachTestAccount,
): Promise<void> {
  await page.goto('/auth/login')
  await page.locator('#email').fill(account.email)
  await page.locator('#password').fill(account.password)
  await page.getByRole('button', { name: 'Se connecter' }).click()
}

/**
 * Paire coach ↔ athlète réelle (seed `scripts/seed-e2e-coach.mjs`, audit P0-08).
 * Lignes attendues dans `.local/test-account.md` :
 * `Email coach`, `Mot de passe coach`, `Email athlète coaché`, `Mot de passe athlète coaché`.
 */
export function readLocalCoachPair(
  cwd = process.cwd(),
): { coach: LocalTestAccount; athlete: LocalTestAccount } | null {
  const filePath = path.join(cwd, ACCOUNT_RELATIVE)
  if (!fs.existsSync(filePath)) return null
  const text = fs.readFileSync(filePath, 'utf8')
  const cell = (label: string) =>
    matchTableCell(text, new RegExp(`${label}\\s*\\|\\s*\`?([^\`|\\n]+)\`?`, 'i'))
  const coachEmail = cell('Email coach')
  const coachPassword = cell('Mot de passe coach')
  const athleteEmail = cell('Email athlète coaché')
  const athletePassword = cell('Mot de passe athlète coaché')
  if (!coachEmail || !coachPassword || !athleteEmail || !athletePassword) return null
  return {
    coach: { email: coachEmail, password: coachPassword },
    athlete: { email: athleteEmail, password: athletePassword },
  }
}
