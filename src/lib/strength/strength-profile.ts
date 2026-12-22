import type { UserMeasurementsInput } from '@/lib/graphql/operations'
import type { StoredUserMeasurements } from '@/lib/measurements/types'
import type { StrengthSex } from '@/lib/strength/strength-reference'

export const MIN_BODYWEIGHT_KG = 35
export const MAX_BODYWEIGHT_KG = 250

/** Poids saisi (virgule ou point) ; null si illisible ou hors de 35 à 250 kg. */
export function parseBodyweightKg(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return null
  }
  const value = Math.round(Number(normalized) * 10) / 10
  return value >= MIN_BODYWEIGHT_KG && value <= MAX_BODYWEIGHT_KG ? value : null
}

/**
 * `UPSERT_USER_MEASUREMENTS` réécrit les quatre colonnes à chaque appel : n'envoyer que
 * le sexe effacerait l'âge, la taille et le tour de taille.
 */
export function measurementsWithSex(
  stored: StoredUserMeasurements | null,
  sex: StrengthSex,
): Required<UserMeasurementsInput> {
  return {
    sex,
    age: stored?.age ?? null,
    height_cm: stored?.height_cm ?? null,
    waist_cm: stored?.waist_cm ?? null,
  }
}
