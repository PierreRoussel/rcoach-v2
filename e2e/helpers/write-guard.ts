import { appendFileSync } from 'node:fs'

import type { BrowserContext, Page } from '@playwright/test'

/**
 * Filet de sécurité : le compte de test vit dans la vraie base (il n'y en a pas d'autre).
 * Toute requête authentifiée qui écrirait et qu'aucune spec n'intercepte s'arrête ici.
 */

/** Fonctions serverless qui ne font que lire (tout le reste est supposé écrire ou coûter). */
const READ_ONLY_FUNCTIONS = /^(open-food-facts|admin-kpi)$/
/** Fonctions qui mêlent lectures et écritures selon `action` (`quota` : compteur IA restant). */
const READ_ONLY_ACTIONS = new Set([
  'coach-invite-respond:list',
  'coach-invite-respond:coaches',
  'session-import:quota',
  'analyze-meal-photo:quota',
])
/** Auth : se connecter et renouveler la session, rien d'autre (ni inscription, ni mot de passe). */
const ALLOWED_AUTH_PATHS = /^\/v1\/(signin\/email-password|token|user)$/

export type RemoteRequest = { url: string; method: string; body: string | null }

function parseBody(body: string | null): Record<string, unknown> {
  try {
    return (JSON.parse(body ?? '') as Record<string, unknown> | null) ?? {}
  } catch {
    return {}
  }
}

/** Nom de l'écriture que cette requête ferait sur Nhost, ou `null` si elle ne fait que lire. */
export function remoteWriteName({ url, method, body }: RemoteRequest): string | null {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return null
  const { hostname, pathname } = new URL(url)
  const service = hostname.match(/\.(graphql|functions|storage|auth)\.[^.]+\.nhost\.run$/)?.[1]
  if (!service) return null

  if (service === 'graphql') {
    const query = String(parseBody(body).query ?? '')
    if (!/^\s*mutation\b/m.test(query)) return null
    return `graphql:${query.match(/mutation\s+(\w+)/)?.[1] ?? 'mutation'}`
  }
  if (service === 'functions') {
    const name = pathname.replace(/^\/v1\//, '')
    if (READ_ONLY_FUNCTIONS.test(name)) return null
    const action = String(parseBody(body).action ?? '')
    if (READ_ONLY_ACTIONS.has(`${name}:${action}`)) return null
    return `function:${name}${action ? `:${action}` : ''}`
  }
  if (service === 'auth' && ALLOWED_AUTH_PATHS.test(pathname)) return null
  return `${service}:${method} ${pathname}`
}

const guardedContexts = new WeakSet<BrowserContext>()

/**
 * Bloque les écritures non interceptées, pour tout le contexte. Les `page.route` d'une
 * spec passent toujours avant ; elles doivent finir par `route.fallback()` (et non
 * `route.fallback()`, qui part au réseau sans passer par ici).
 *
 * `E2E_WRITE_LOG=<fichier>` y consigne les écritures arrêtées.
 */
export async function guardRemoteWrites(page: Page): Promise<void> {
  const context = page.context()
  if (guardedContexts.has(context)) return
  guardedContexts.add(context)
  await context.route(/\.nhost\.run\//, async (route) => {
    const request = route.request()
    const write = remoteWriteName({ url: request.url(), method: request.method(), body: request.postData() })
    if (!write) {
      await route.fallback()
      return
    }
    if (process.env.E2E_WRITE_LOG) appendFileSync(process.env.E2E_WRITE_LOG, `${write}\n`)
    if (write.startsWith('graphql:')) await route.fulfill({ json: { data: {} } })
    else if (write.startsWith('auth:')) await route.fulfill({ json: 'OK' })
    else await route.fulfill({ status: 503, json: { error: 'Écriture bloquée par les tests e2e' } })
  })
}
