import type { HeartRateSamplePoint } from '@/lib/workout/recap-metrics'

/**
 * FC moyenne de chaque minute, 0 quand rien n'a été mesuré. Contrairement au récap d'une séance
 * suivie, les trous restent visibles : la comparaison masque une courbe trop incomplète.
 */
export function measuredPerMinute(samples: readonly HeartRateSamplePoint[], durationSeconds: number): number[] {
  const minutes = Math.max(1, Math.ceil(durationSeconds / 60))
  const totals = Array.from({ length: minutes }, () => ({ sum: 0, count: 0 }))
  for (const { t, bpm } of samples) {
    if (t < 0 || t > durationSeconds || bpm <= 0) continue
    const slot = totals[Math.min(minutes - 1, Math.floor(t / 60))]
    slot.sum += bpm
    slot.count += 1
  }
  return totals.map(({ sum, count }) => (count > 0 ? Math.round(sum / count) : 0))
}
