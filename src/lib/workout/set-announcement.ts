import type { ActiveSet } from '@/lib/workout/active-store'
import type { ExerciseKind } from '@/lib/workout/progressive-overload'
import { setMetrics } from '@/lib/workout/session-view'

const plural = (count: number, word: string) => `${String(count).replace('.', ',')} ${word}${count >= 2 ? 's' : ''}`

function spokenDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (!minutes) return plural(seconds, 'seconde')
  return rest ? `${plural(minutes, 'minute')} ${rest}` : plural(minutes, 'minute')
}

/** « Pompes | Inclinées », « Shrug assis (trapèzes moyens) » : sans signes que la voix lirait. */
export const spokenName = (name: string) =>
  name.replace(/\([^)]*\)/g, '').replace(/\s*[|—+/]\s*/g, ', ').replace(/\s+/g, ' ').trim()

/** Charge et répétitions en toutes lettres. Un chiffre non prévu n'est pas dit. */
export function spokenPrescription(set: ActiveSet, kind: ExerciseKind): string {
  const fields = setMetrics(set, kind).filter((metric) => metric.value !== '?')
  const has = (field: string) => fields.some((metric) => metric.field === field)
  const weight = has('weightKg') && set.weightKg ? plural(set.weightKg, 'kilo') + (kind === 'bodyweight' ? ' de lest' : '') : ''
  if (has('durationSeconds') && set.durationSeconds) {
    return [weight, spokenDuration(set.durationSeconds)].filter(Boolean).join(' pendant ')
  }
  if (!has('reps')) return weight
  if (set.isAmrap) return [weight, 'le plus de répétitions possible'].filter(Boolean).join(', ')
  return [weight, plural(set.reps ?? 0, 'répétition')].filter(Boolean).join(' pour ')
}

type SetAnnouncement = {
  name: string
  set: ActiveSet
  kind: ExerciseKind
  setCount: number
  /** Vrai si l'annonce précédente portait déjà sur cet exercice. */
  sameExercise: boolean
}

/** « Maintenant, développé couché, 60 kilos pour 10 répétitions ! » puis « Série 2, … ». */
export function setAnnouncement({ name, set, kind, setCount, sameExercise }: SetAnnouncement): string {
  const last = setCount > 1 && set.setIndex === setCount - 1
  const intro = sameExercise
    ? last ? 'Dernière série' : `Série ${set.setIndex + 1}`
    : `Maintenant, ${spokenName(name)}`
  return `${[intro, set.setType === 'warmup' ? 'échauffement' : '', spokenPrescription(set, kind)].filter(Boolean).join(', ')} !`
}
