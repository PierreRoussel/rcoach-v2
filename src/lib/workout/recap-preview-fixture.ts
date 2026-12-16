/**
 * Séance factice « Bas du corps — lourd » des maquettes, pour `?previewRecap=wear|nowear`,
 * les tests unitaires et les captures e2e. Passe par le vrai `buildRecapModel`.
 */
import {
  buildRecapModel,
  type HeartRateHistoryEntry,
  type HeartRateSamplePoint,
  type RecapExerciseInput,
  type RecapHistoryWorkout,
  type RecapModel,
  type RecapWorkoutInput,
} from '@/lib/workout/recap-metrics'

const START = '2026-12-15T17:44:00.000Z'
const DURATION_SECONDS = 58 * 60 + 12
const TEMPLATE_ID = 'preview-template'

type Plan = {
  key: string
  name: string
  sets: Array<[number, number]>
  restSeconds: number
}

const PLAN: Plan[] = [
  {
    key: 'squat',
    name: 'Squat',
    sets: [
      [100, 5],
      [110, 5],
      [120, 3],
      [125, 3],
      [130, 2],
      [135, 1],
    ],
    restSeconds: 150,
  },
  { key: 'rdl', name: 'Soulevé roumain', sets: [[80, 8], [80, 8], [80, 8], [80, 8]], restSeconds: 120 },
  { key: 'press', name: 'Presse', sets: [[50, 10], [50, 10], [50, 10], [50, 10]], restSeconds: 110 },
  { key: 'lunge', name: 'Fentes bulgares', sets: [[24, 10], [24, 10], [24, 10]], restSeconds: 120 },
  {
    key: 'finisher',
    name: 'Finisher',
    sets: [[16, 12], [16, 12], [16, 12], [16, 12], [16, 12]],
    restSeconds: 45,
  },
]

/** Facteur de charge par exercice pour la séance précédente (progression variée). */
const PREVIOUS_SCALE: Record<string, number> = {
  squat: 0.963,
  rdl: 0.885,
  press: 1,
  lunge: 0.75,
  finisher: 1,
}

function iso(offsetSeconds: number, base = START) {
  return new Date(new Date(base).getTime() + offsetSeconds * 1000).toISOString()
}

function buildExercises(base: string, scale: (key: string) => number, withTimestamps: boolean) {
  let cursor = 120
  return PLAN.map((plan): RecapExerciseInput => {
    const sets = plan.sets.map(([weight, reps]) => {
      cursor += reps * 3
      const completedAt = withTimestamps ? iso(cursor, base) : null
      cursor += plan.restSeconds
      return {
        weightKg: Math.round(weight * scale(plan.key) * 2) / 2,
        reps,
        setType: 'normal',
        completedAt,
      }
    })
    cursor += 60
    return { key: plan.key, exerciseId: plan.key, name: plan.name, sets }
  })
}

function previewWorkout(): RecapWorkoutInput {
  return {
    id: 'preview-current',
    title: 'Bas du corps — lourd',
    startedAt: START,
    endedAt: iso(DURATION_SECONDS),
    sessionMode: 'circuit',
    templateId: TEMPLATE_ID,
    exercises: buildExercises(START, () => 1, true),
  }
}

function previewHistory(): RecapHistoryWorkout[] {
  const ratios = [0.843, 0.876, 0.86, 0.913]
  const older = ratios.map((ratio, index) => {
    const startedAt = new Date(new Date(START).getTime() - (5 - index) * 7 * 86_400_000).toISOString()
    return {
      id: `preview-h${index}`,
      title: 'Bas du corps — lourd',
      startedAt,
      endedAt: iso(DURATION_SECONDS, startedAt),
      templateId: TEMPLATE_ID,
      exercises: buildExercises(startedAt, (key) => (key === 'squat' ? Math.min(ratio, 0.95) : ratio), false),
    }
  })
  const lastStart = new Date(new Date(START).getTime() - 7 * 86_400_000).toISOString()
  return [
    ...older,
    {
      id: 'preview-last',
      title: 'Bas du corps — lourd',
      startedAt: lastStart,
      endedAt: iso(DURATION_SECONDS, lastStart),
      templateId: TEMPLATE_ID,
      exercises: buildExercises(lastStart, (key) => PREVIOUS_SCALE[key] ?? 1, false),
    },
  ]
}

/** FC simulée : montée progressive, pics pendant les séries, finisher en zone 4–5. */
export function previewHeartSamples(workout: RecapWorkoutInput): HeartRateSamplePoint[] {
  const start = new Date(workout.startedAt).getTime()
  const windows = workout.exercises.flatMap((exercise, exerciseIndex) =>
    exercise.sets.map((set) => {
      const end = (new Date(set.completedAt as string).getTime() - start) / 1000
      return { t0: end - (set.reps ?? 0) * 3, t1: end, finisher: exerciseIndex === 4 }
    }),
  )
  const samples: HeartRateSamplePoint[] = []
  for (let t = 0; t < DURATION_SECONDS; t += 10) {
    const warm = Math.min(1, t / 420)
    let bpm = 92 + warm * 30
    for (const window of windows) {
      if (t >= window.t0 && t <= window.t1 + 60) {
        const sinceStart = t - window.t0
        bpm += window.finisher ? 30 + Math.min(20, sinceStart / 3) : 20 + Math.min(12, sinceStart / 6)
        break
      }
      if (t > window.t1 + 60 && t <= window.t1 + 120) {
        bpm += 8
        break
      }
    }
    samples.push({ t, bpm: Math.round(Math.min(bpm, 172)) })
  }
  return samples
}

/** FC de 3 séances passées (plus calmes) pour la comparaison Effort sur 4 semaines. */
export function previewHeartRateHistory(workout: RecapWorkoutInput): HeartRateHistoryEntry[] {
  const start = new Date(workout.startedAt).getTime()
  return [7, 14, 21].map((days, index) => ({
    workoutId: `preview-hr-${days}`,
    startedAt: new Date(start - days * 86_400_000).toISOString(),
    perMinute: Array.from({ length: 55 }, (_, minute) => (minute < 10 ? 110 : 128 + index * 4)),
  }))
}

export function buildPreviewRecapModel(wear: boolean): RecapModel {
  const workout = previewWorkout()
  const samples = previewHeartSamples(workout)
  const avg = Math.round(samples.reduce((sum, sample) => sum + sample.bpm, 0) / samples.length)
  const max = Math.max(...samples.map((sample) => sample.bpm))

  return buildRecapModel({
    workout,
    history: previewHistory(),
    records: [
      { exerciseId: 'squat', weightKg: 135, reps: 1 },
      { exerciseId: 'lunge', weightKg: 24, reps: 10 },
    ],
    bodyIntensities: {
      legs: 0.92,
      glutes: 0.81,
      back: 0.64,
      abs: 0.38,
      calves: 0.22,
    },
    kcal: 512,
    heartRate: wear ? { avgBpm: avg, maxBpm: max, samples } : null,
    heartRateHistory: wear ? previewHeartRateHistory(workout) : [],
  })
}
