import type { HeartRateSettings } from '@/lib/graphql/operations'
import {
  MAX_MANUAL_MAX_HEART_RATE,
  MIN_MANUAL_MAX_HEART_RATE,
} from '@/lib/workout/recap-metrics'

export const MIN_BIRTH_YEAR = 1920

/** Valide la saisie du formulaire FC max (champs vides → null). */
export function parseHeartRateSettingsForm(
  input: { birthYear: string; manualMaxHeartRate: string },
  now: Date = new Date(),
): { ok: true; value: HeartRateSettings } | { ok: false; error: string } {
  const maxBirthYear = now.getFullYear() - 10
  const birthText = input.birthYear.trim()
  const manualText = input.manualMaxHeartRate.trim()

  let birthYear: number | null = null
  if (birthText) {
    birthYear = Number(birthText)
    if (!Number.isInteger(birthYear) || birthYear < MIN_BIRTH_YEAR || birthYear > maxBirthYear) {
      return {
        ok: false,
        error: `Année de naissance attendue entre ${MIN_BIRTH_YEAR} et ${maxBirthYear}.`,
      }
    }
  }

  let manual: number | null = null
  if (manualText) {
    manual = Number(manualText)
    if (
      !Number.isInteger(manual) ||
      manual < MIN_MANUAL_MAX_HEART_RATE ||
      manual > MAX_MANUAL_MAX_HEART_RATE
    ) {
      return {
        ok: false,
        error: `FC max attendue entre ${MIN_MANUAL_MAX_HEART_RATE} et ${MAX_MANUAL_MAX_HEART_RATE} bpm.`,
      }
    }
  }

  return { ok: true, value: { birth_year: birthYear, max_heart_rate_override: manual } }
}
