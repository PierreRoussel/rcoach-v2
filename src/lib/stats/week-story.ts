import { countLabel } from '@/lib/i18n/plural'
import type { PersonalRecordHit } from '@/lib/stats/personal-records'
import { weekStoryLabel, type RecapWeek } from '@/lib/stats/recap-week'
import type { TrainingTotals } from '@/lib/stats/weekly-stats'
import type { WeekNutrition, WeekTraining } from '@/lib/stats/week-recap'
import { formatPerformance, formatSignedPct, formatTonnes } from '@/lib/workout/recap-metrics'

export type WeekStoryMode = 'training' | 'food'

/** Mesure de travail affichée : volume, sinon reps, sinon séries ; null sans série. */
export function weekWorkStat(totals: TrainingTotals): { label: string; value: string } | null {
  if (totals.volume > 0) return { label: 'Volume', value: formatTonnes(totals.volume) }
  if (totals.reps > 0) return { label: 'Reps', value: totals.reps.toLocaleString('fr-FR') }
  return totals.sets > 0 ? { label: 'Séries', value: String(totals.sets) } : null
}

/** Contenu exact de l'image. Aucun champ pour poids, calories, FC, nom, heure ou titre de séance. */
export type WeekStoryModel = {
  range: string
  eyebrow: string
  headline: string
  days: number[]
  stats: Array<{ label: string; value: string; change: string | null }>
  records: { title: string; rows: Array<{ name: string; value: string }> } | null
  muscles: string | null
  food: string | null
}

const RECORD_ROWS = 3
/** En dessous, une moyenne ne dit rien de la semaine. */
export const FOOD_MIN_DAYS = 3

/** 45 min, 1 h 05, 12 h */
export function formatWeekDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${String(rest).padStart(2, '0')}` : ''}`
}

/** « 85 kg × 5 », « +20 kg × 5 », « 14 reps », « 1:10 ». */
export function formatWeekRecord(hit: PersonalRecordHit) {
  const { value, unit } = formatPerformance(hit)
  const base = [value, unit].filter(Boolean).join(' ')
  return hit.weightKg != null ? `${base} × ${hit.reps}` : base
}

/** L'alimentation n'est proposée qu'avec au moins 3 jours suivis. */
export function canShareFood(nutrition: WeekNutrition | null): nutrition is WeekNutrition {
  return nutrition != null && nutrition.loggedDays >= FOOD_MIN_DAYS
}

export function buildWeekStory(input: {
  week: RecapWeek
  training: WeekTraining
  /** null : historique illisible, le bloc est retiré. */
  records: readonly PersonalRecordHit[] | null
  nutrition: WeekNutrition | null
  mode: WeekStoryMode
  recordName: (hit: PersonalRecordHit) => string
}): WeekStoryModel {
  const { week, training, records, nutrition, mode } = input
  const { totals } = training
  const work = weekWorkStat(totals)
  const change = totals.volume > 0 && (training.volumeChangePct ?? 0) > 0 ? formatSignedPct(training.volumeChangePct!) : null
  return {
    range: weekStoryLabel(week),
    eyebrow: week.isCurrent ? 'Ma semaine en cours' : 'Ma semaine',
    headline: countLabel(training.sessions, 'séance'),
    days: training.perDay,
    stats: [
      ...(training.durationMinutes ? [{ label: 'Durée', value: formatWeekDuration(training.durationMinutes), change: null }] : []),
      ...(work ? [{ ...work, change }] : []),
    ],
    records: records?.length
      ? {
          title: records.length === 1 ? '1 nouveau record' : `${records.length} nouveaux records`,
          rows: records.slice(0, RECORD_ROWS).map((hit) => ({ name: input.recordName(hit), value: formatWeekRecord(hit) })),
        }
      : null,
    muscles: training.topMuscles.length > 0 ? training.topMuscles.join(' · ') : null,
    food:
      mode === 'food' && canShareFood(nutrition)
        ? [
            `${nutrition.loggedDays} jours suivis sur 7`,
            nutrition.avgProteinG ? `${nutrition.avgProteinG} g de protéines/j` : null,
          ].filter(Boolean).join(' · ')
        : null,
  }
}
