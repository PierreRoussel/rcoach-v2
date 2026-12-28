import fs from 'node:fs'
import path from 'node:path'

import type { Page } from '@playwright/test'

import { guardRemoteWrites } from './write-guard'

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
 * Compte coach via variables d'environnement : `RCOACH_E2E_COACH_EMAIL` / `_PASSWORD`,
 * sinon le compte `RCOACH_E2E_EMAIL` / `_PASSWORD` (rôle « both »). Un couple coach
 * incomplet n'est jamais mélangé avec l'autre compte.
 */
export function readEnvCoachTestAccount(env: NodeJS.ProcessEnv = process.env): LocalCoachTestAccount | null {
  const email = env.RCOACH_E2E_COACH_EMAIL?.trim()
  const password = env.RCOACH_E2E_COACH_PASSWORD?.trim()
  if (email && password) return { email, password }
  return readEnvTestAccount(env)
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

/**
 * Compte coach e2e : variables d'environnement d'abord, sinon les lignes « coach » de
 * `.local/test-account.md`, sinon le compte athlète du même fichier.
 */
export function readLocalCoachTestAccount(
  cwd = process.cwd(),
): LocalCoachTestAccount | null {
  const fromEnv = readEnvCoachTestAccount()
  if (fromEnv) return fromEnv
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
  await loginWithCachedSession(page, account)
  await page.waitForURL(/\/app(\/|$)/, { timeout: 45_000 })
}

export async function loginWithLocalCoachAccount(
  page: Page,
  account: LocalCoachTestAccount,
): Promise<void> {
  await loginWithCachedSession(page, account)
}

/**
 * L'auth Nhost limite les connexions par IP (anti brute-force) : une connexion
 * par test fait échouer la suite (« An unexpected error occurred »). On se
 * connecte une fois par compte via le formulaire, puis on réinjecte le
 * localStorage capturé (session Nhost) dans les tests suivants, tant que
 * l'access token est frais (cache partagé entre workers dans `e2e/.auth/`).
 */
const SESSION_CACHE_DIR = path.join(process.cwd(), 'e2e', '.auth')
const SESSION_CACHE_TTL_MS = 8 * 60_000

type CachedSession = { savedAt: number; localStorage: Record<string, string> }

function sessionCachePath(email: string): string {
  return path.join(SESSION_CACHE_DIR, `${email.replace(/[^a-z0-9]+/gi, '_')}.json`)
}

function readCachedSession(email: string): CachedSession | null {
  try {
    const cached = JSON.parse(fs.readFileSync(sessionCachePath(email), 'utf8')) as CachedSession
    return Date.now() - cached.savedAt < SESSION_CACHE_TTL_MS ? cached : null
  } catch {
    return null
  }
}

/**
 * Le compte de test est en essai Premium : l'overlay « Rappel essai J-5/J-2 »
 * recouvre l'écran et bloque les clics. On le considère déjà fermé
 * (clé `trial-reminder:*` de `trialReminderStorageKey`).
 */
export async function suppressTrialReminders(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem
    Storage.prototype.getItem = function (key: string) {
      if (key.startsWith('trial-reminder:')) return '1'
      // Conseils « première utilisation » (TipCard) : masqués par défaut pour ne pas
      // décaler les autres specs ; `enableTips(page)` les réactive.
      if (
        key.startsWith('rcoach:tip:') &&
        original.call(sessionStorage, '__e2e_tips_enabled') !== '1'
      ) {
        return '1'
      }
      return original.call(this, key)
    }
  })
}

/** Réactive les TipCards (spec qui les teste). À appeler avant la connexion. */
export async function enableTips(page: Page): Promise<void> {
  await page.addInitScript(() => {
    sessionStorage.setItem('__e2e_tips_enabled', '1')
  })
}

export async function loginWithCachedSession(
  page: Page,
  account: LocalTestAccount,
): Promise<void> {
  await guardRemoteWrites(page)
  await suppressTrialReminders(page)
  const cached = readCachedSession(account.email)
  if (cached) {
    await page.addInitScript((entries) => {
      if (sessionStorage.getItem('__e2e_session_seeded')) return
      sessionStorage.setItem('__e2e_session_seeded', '1')
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v)
    }, cached.localStorage)
    await page.goto('/app')
    return
  }

  await submitLogin(page, account)
  await page.waitForURL((url) => !url.pathname.startsWith('/auth/login'), { timeout: 45_000 })
  const storage = await page.evaluate(() => {
    const out: Record<string, string> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (k && /nhost/i.test(k)) out[k] = localStorage.getItem(k) ?? ''
    }
    return out
  })
  if (Object.keys(storage).length > 0) {
    fs.mkdirSync(SESSION_CACHE_DIR, { recursive: true })
    const payload: CachedSession = { savedAt: Date.now(), localStorage: storage }
    fs.writeFileSync(sessionCachePath(account.email), JSON.stringify(payload))
  }
}

/**
 * Parcours qui passent par le formulaire de connexion (redirection `returnTo`…) :
 * si une session de ce compte est en cache, la réponse de `signin/email-password`
 * la renvoie sans solliciter l'auth Nhost, limitée par IP (la suite complète
 * dépassait la limite). Le reste du parcours (profil, redirection) reste réel.
 * Renvoie `false` sans cache : la connexion réelle s'applique alors.
 */
export async function answerSignInFromCachedSession(page: Page, account: LocalTestAccount): Promise<boolean> {
  const raw = readCachedSession(account.email)?.localStorage.nhostSession
  if (!raw) return false
  const { decodedToken: _decoded, ...session } = JSON.parse(raw) as Record<string, unknown>
  await page.route(/\/v1\/signin\/email-password$/, (route) => route.fulfill({ json: { session, mfa: null } }))
  return true
}

/**
 * Remplit et soumet le formulaire de connexion. Nhost renvoie parfois une erreur
 * transitoire (rate limit quand plusieurs workers se connectent en même temps) :
 * on ressoumet tant qu'on reste sur /auth/login avec une erreur affichée. Chaque
 * essai s'arrête dès que l'erreur s'affiche (pas d'attente fixe de 15 s), puis
 * l'essai suivant attend un peu plus longtemps que la limite se lève.
 */
export async function submitLogin(
  page: Page,
  account: LocalTestAccount,
  attempts = 6,
): Promise<void> {
  await guardRemoteWrites(page)
  if (!/\/auth\/login/.test(page.url())) await page.goto('/auth/login')
  await page.locator('#email').fill(account.email)
  await page.locator('#password').fill(account.password)
  const submit = page.getByRole('button', { name: 'Se connecter' })
  const error = page.locator('[data-slot="form-message"]')
  const leftLogin = (url: URL) => !url.pathname.startsWith('/auth/login')
  for (let i = 1; i <= attempts; i++) {
    await submit.click()
    // L'erreur de l'essai précédent est effacée à la soumission.
    await error.waitFor({ state: 'hidden', timeout: 2_000 }).catch(() => undefined)
    const outcome = await Promise.race([
      page.waitForURL(leftLogin, { timeout: 20_000 }).then(() => 'left' as const),
      error.waitFor({ state: 'visible', timeout: 20_000 }).then(() => 'error' as const),
    ]).catch(() => 'timeout' as const)
    if (outcome === 'left' || leftLogin(new URL(page.url())) || i === attempts) return
    await page.waitForTimeout(2_000 * i)
  }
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

/** Identifiant Hasura de l'utilisateur connecté, lu dans le JWT de la requête. */
export function userIdFromAuthorization(header: string | undefined): string | null {
  const token = header?.replace(/^Bearer\s+/i, '')
  const payload = token?.split('.')[1]
  if (!payload) return null
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    sub?: string
    'https://hasura.io/jwt/claims'?: { 'x-hasura-user-id'?: string }
  }
  return claims['https://hasura.io/jwt/claims']?.['x-hasura-user-id'] ?? claims.sub ?? null
}
