import type { CompletedPrescription } from '@/lib/coach/client-insights'

export type CoachPrescriptionListItem = {
  id: string
  title: string
  athlete_id: string | null
  updated_at: string
}

export type ClientPrescriptionRow = CoachPrescriptionListItem & {
  completedAt: string | null
}

/** Prescriptions d'un client, avec la date de réalisation si connue (P1-03). */
export function clientPrescriptionRows(
  prescriptions: CoachPrescriptionListItem[],
  athleteId: string,
  completed: CompletedPrescription[],
): ClientPrescriptionRow[] {
  const doneAt = new Map(completed.map((item) => [item.prescriptionId, item.completedAt]))
  return prescriptions
    .filter((item) => item.athlete_id === athleteId)
    .map((item) => ({ ...item, completedAt: doneAt.get(item.id) ?? null }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
}
