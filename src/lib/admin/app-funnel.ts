import { z } from 'zod'

import {
  FUNNEL_PLATFORMS,
  FUNNEL_STEPS,
  type FunnelPlatform,
  type FunnelStep,
} from '@/lib/analytics/funnel-steps'

export const appFunnelSchema = z.array(
  z.object({
    platform: z.enum(FUNNEL_PLATFORMS),
    step: z.enum(FUNNEL_STEPS),
    count: z.number(),
  }),
)

export type AppFunnelCount = z.infer<typeof appFunnelSchema>[number]

const STEP_LABELS: Record<FunnelStep, string> = {
  first_open: 'Première ouverture',
  auth_started: 'Connexion ou inscription tentée',
  signed_in: 'Connecté',
  onboarding_completed: 'Onboarding terminé',
  workout_started: '1ère séance démarrée',
  workout_completed: '1ère séance terminée',
  meal_logged: '1er repas ajouté',
}

export type AppFunnelRow = { step: FunnelStep; label: string } & Record<FunnelPlatform, string>

/** Totaux de la période par étape, avec la part des premières ouvertures. */
export function buildAppFunnelRows(counts: AppFunnelCount[]): AppFunnelRow[] {
  const total = (platform: FunnelPlatform, step: FunnelStep) =>
    counts
      .filter((entry) => entry.platform === platform && entry.step === step)
      .reduce((sum, entry) => sum + entry.count, 0)

  const cell = (platform: FunnelPlatform, step: FunnelStep) => {
    const value = total(platform, step)
    const opens = total(platform, 'first_open')
    return step === 'first_open' || opens === 0
      ? String(value)
      : `${value} (${Math.round((value / opens) * 100)} %)`
  }

  return FUNNEL_STEPS.map((step) => ({
    step,
    label: STEP_LABELS[step],
    android: cell('android', step),
    web: cell('web', step),
  }))
}
