/** Étapes de l'entonnoir d'arrivée, partagées entre l'app, `funnel-event` et l'admin. */
export const FUNNEL_STEPS = [
  'first_open',
  'auth_started',
  'signed_in',
  'onboarding_completed',
  'workout_started',
  'workout_completed',
  'meal_logged',
] as const

export type FunnelStep = (typeof FUNNEL_STEPS)[number]

export const FUNNEL_PLATFORMS = ['android', 'web'] as const

export type FunnelPlatform = (typeof FUNNEL_PLATFORMS)[number]

export function isFunnelStep(value: unknown): value is FunnelStep {
  return FUNNEL_STEPS.includes(value as FunnelStep)
}

export function isFunnelPlatform(value: unknown): value is FunnelPlatform {
  return FUNNEL_PLATFORMS.includes(value as FunnelPlatform)
}
