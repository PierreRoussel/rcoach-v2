import {
  isFunnelPlatform,
  isFunnelStep,
  type FunnelPlatform,
  type FunnelStep,
} from '../../src/lib/analytics/funnel-steps.ts'

export type FunnelEvent = { step: FunnelStep; platform: FunnelPlatform }

export function parseFunnelEvent(body: unknown): FunnelEvent | null {
  let payload = body
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload)
    } catch {
      return null
    }
  }
  if (!payload || typeof payload !== 'object') return null
  const { step, platform } = payload as Record<string, unknown>
  return isFunnelStep(step) && isFunnelPlatform(platform) ? { step, platform } : null
}

/** Adresse de l'appelant, pour la limite de débit en mémoire uniquement (jamais stockée). */
export function readClientAddress(headers: Record<string, string | string[] | undefined>): string {
  const forwarded = headers['x-forwarded-for']
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded
  return value?.split(',')[0]?.trim() || 'unknown'
}
