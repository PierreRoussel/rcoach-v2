import { DEFAULT_EXERCISE_LOCALE, resolveExerciseDisplayName } from '@/lib/workout/translate-exercise-name'
import type { CoachPrescription } from '@/lib/coach/prescription-types'
import { formatRpeDisplay } from '@/lib/workout/rpe-values'
import { ambiguousExerciseIds, formatExerciseInstanceLabel } from '@/lib/workout/exercise-labels'

export type SessionPdfExerciseRow = {
  order: number
  name: string
  setsSummary: string
  targetRpeLines: string[]
  coachComment: string | null
  hasImage: boolean
}

export type SessionPdfHeader = {
  title: string
  coachName: string | null
  athleteName: string | null
  dateLabel: string
}

export function buildSessionPdfHeader(
  prescription: CoachPrescription,
  generatedAt = new Date(),
): SessionPdfHeader {
  const coachName = prescription.coach?.display_name?.trim() || null
  const athleteName = prescription.athlete?.display_name?.trim() || null
  const dateLabel = generatedAt.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return {
    title: prescription.title,
    coachName,
    athleteName,
    dateLabel,
  }
}

function formatSetSummary(
  reps: number | null | undefined,
  weightKg: number | null | undefined,
  restSeconds: number,
): string {
  const repsLabel = reps != null ? `${reps}` : '—'
  const weightLabel =
    weightKg != null && weightKg > 0 ? ` @ ${weightKg} kg` : ''
  return `${repsLabel}${weightLabel} · repos ${restSeconds}s`
}

export function buildSessionPdfExerciseRows(
  prescription: CoachPrescription,
): SessionPdfExerciseRow[] {
  const lines = [...prescription.coach_prescription_exercises].sort(
    (a, b) => a.sort_order - b.sort_order,
  )

  const ambiguousIds = ambiguousExerciseIds(lines)

  return lines.map((line, index) => {
    const name = formatExerciseInstanceLabel(
      resolveExerciseDisplayName(
        {
          name: line.exercise?.name ?? 'Exercice',
          name_fr: line.exercise?.name_fr ?? null,
        },
        DEFAULT_EXERCISE_LOCALE,
      ),
      line.equipment ?? line.exercise?.equipment,
      { disambiguate: ambiguousIds.has(line.exercise_id) },
    )
    const sets = [...(line.coach_prescription_sets ?? [])].sort(
      (a, b) => a.set_index - b.set_index,
    )
    const setsSummary = sets
      .map((set) =>
        formatSetSummary(set.reps, set.weight_kg, set.rest_seconds),
      )
      .join(' · ')
    const targetRpeLines = sets
      .map((set, setIndex) => {
        if (set.target_rpe == null) {
          return null
        }
        return `S${setIndex + 1} RPE cible ${formatRpeDisplay(Number(set.target_rpe))}`
      })
      .filter((value): value is string => Boolean(value))

    return {
      order: index + 1,
      name,
      setsSummary: setsSummary || '—',
      targetRpeLines,
      coachComment: line.coach_comment?.trim() || null,
      hasImage: Boolean(line.illustration_file_id),
    }
  })
}

export function buildSessionPdfFilename(
  prescription: CoachPrescription,
  generatedAt = new Date(),
): string {
  const slugSource =
    prescription.athlete?.display_name?.trim() ||
    prescription.title.trim() ||
    'seance'
  const slug = slugSource
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  const date = generatedAt.toISOString().slice(0, 10)
  return `${slug || 'seance'}-${date}.pdf`
}