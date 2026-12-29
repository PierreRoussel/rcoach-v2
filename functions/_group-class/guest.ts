/** Entrée sans compte : réserver, demander à entrer, annuler. Aucun droit Hasura pour l'invité. */
import type { SqlValue } from './sql.ts'

export type GuestDeps = {
  /** `false` : trop d'essais depuis cette adresse. */
  allow: (scope: string, limit: number) => Promise<boolean>
  guest: (action: string, input: Record<string, unknown>) => Promise<SqlValue>
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const LIMITS = { book: 20, request: 20, cancel: 30 } as const

export async function handleGuest(deps: GuestDeps, body: Record<string, unknown>) {
  const action = body.action as keyof typeof LIMITS
  if (!Object.hasOwn(LIMITS, String(action))) return { status: 400, body: { error: 'invalid_input' } }
  const field = (name: string, max: number) => {
    const value = body[name]
    return typeof value === 'string' ? value.slice(0, max) : null
  }
  const sessionId = field('session_id', 36)
  if (action !== 'cancel' && (!sessionId || !UUID.test(sessionId))) {
    return { status: 400, body: { error: 'invalid_input' } }
  }
  if (!(await deps.allow(`gc-guest-${action}`, LIMITS[action]))) {
    return { status: 429, body: { error: 'rate_limited' } }
  }
  const value = await deps.guest(action, {
    session_id: sessionId,
    share_token: field('share_token', 100),
    first_name: field('first_name', 80),
    email: field('email', 300),
    guest_token: field('guest_token', 100),
  })
  // Refus prévus : 200 avec un code, comme les fonctions SQL appelées par l'app.
  return { status: 200, body: value }
}
