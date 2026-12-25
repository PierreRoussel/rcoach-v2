import type { WorkoutSummary } from '@/lib/graphql/operations'
import type { MuscleGroup } from '@/lib/workout/exercise-meta'
import {
  MUSCLE_GROUP_LABELS,
  normalizeMuscleGroup,
  RADAR_MUSCLE_GROUPS,
} from '@/lib/stats/muscle-groups'
import { getWeightedMuscles, readExerciseMuscles } from '@/lib/stats/muscle-weights'
import { isWorkingSet, liftsFullBodyweight, metricValue } from '@/lib/stats/exercise-metric'
import {
  exerciseInstanceKey,
  normalizeInstanceEquipment,
} from '@/lib/workout/exercise-instance-key'

export type MuscleVolumeStat = {
  muscle: MuscleGroup
  label: string
  volume: number
  sets: number
  sessions: number
  intensity: number
}

export type RadarMusclePoint = {
  muscle: string
  label: string
  value: number
  fullMark: number
}

export type TopExerciseByZone = {
  muscle: MuscleGroup
  label: string
  exerciseId: string | null
  /** Équipement de l'instance retenue (lien stats `?equipment=`). */
  equipment?: string | null
  exerciseName: string
  exerciseNameFr?: string | null
  sets: number
  volume: number
  totalReps: number
  /** Meilleur 1RM estimé ; null sans série chargée, et pour les tractions et dips. */
  oneRmKg: number | null
  /** Meilleure série sans charge. */
  maxReps: number | null
  maxDurationSeconds: number | null
}

type ExerciseAccumulator = {
  exerciseId: string
  equipment: string
  name: string
  nameFr: string | null
  sets: number
  volume: number
  totalReps: number
  oneRmKg: number | null
  maxReps: number | null
  maxDurationSeconds: number | null
}

function scoreSet(weightKg: number | null, reps: number | null) {
  return (weightKg ?? 0) * (reps ?? 0)
}

export function computeMuscleVolumeStats(
  workouts: WorkoutSummary[] | undefined,
): MuscleVolumeStat[] {
  const totals = new Map<MuscleGroup, { volume: number; sets: number; sessions: Set<string> }>()

  for (const workout of workouts ?? []) {
    const musclesInSession = new Set<MuscleGroup>()

    for (const entry of workout.workout_exercises) {
      const muscles = getWeightedMuscles(readExerciseMuscles(entry.exercise))

      for (const set of entry.sets) {
        if (!isWorkingSet(set)) {
          continue
        }

        // Principal = 1 série, secondaire = poids relatif (MUSCLE_ROLE_WEIGHTS).
        for (const { muscle, weight } of muscles) {
          const current = totals.get(muscle) ?? { volume: 0, sets: 0, sessions: new Set() }
          current.volume += scoreSet(set.weight_kg, set.reps) * weight
          current.sets += weight
          musclesInSession.add(muscle)
          totals.set(muscle, current)
        }
      }
    }

    for (const muscle of musclesInSession) {
      totals.get(muscle)?.sessions.add(workout.id)
    }
  }

  // En séries et non en kg : une traction sollicite autant qu'un tirage à la poulie.
  const maxSets = Math.max(...[...totals.values()].map((item) => item.sets), 0)

  return RADAR_MUSCLE_GROUPS.map((muscle) => {
    const data = totals.get(muscle) ?? { volume: 0, sets: 0, sessions: new Set() }

    return {
      muscle,
      label: MUSCLE_GROUP_LABELS[muscle],
      volume: data.volume,
      sets: data.sets,
      sessions: data.sessions.size,
      intensity: maxSets > 0 ? data.sets / maxSets : 0,
    }
  })
}

export function computeRadarData(
  muscleStats: MuscleVolumeStat[],
): RadarMusclePoint[] {
  const maxSets = Math.max(...muscleStats.map((item) => item.sets), 1)

  return muscleStats.map((item) => ({
    muscle: item.muscle,
    label: item.label,
    value: Math.round((item.sets / maxSets) * 100),
    fullMark: 100,
  }))
}

export function computeTopExerciseByZone(
  workouts: WorkoutSummary[] | undefined,
): TopExerciseByZone[] {
  const byMuscle = new Map<MuscleGroup, Map<string, ExerciseAccumulator>>()

  for (const workout of workouts ?? []) {
    for (const entry of workout.workout_exercises) {
      const exercise = entry.exercise
      if (!exercise) {
        continue
      }
      const muscle = normalizeMuscleGroup(exercise.muscle_group)
      const exerciseMap = byMuscle.get(muscle) ?? new Map<string, ExerciseAccumulator>()
      // Top par instance : Squat barre et Squat haltères comptés séparément.
      const equipment = normalizeInstanceEquipment(entry.equipment ?? exercise.equipment)
      const instanceKey = exerciseInstanceKey(exercise.id, equipment)
      const current = exerciseMap.get(instanceKey) ?? {
        exerciseId: exercise.id,
        equipment,
        name: exercise.name,
        nameFr: exercise.name_fr ?? null,
        sets: 0,
        volume: 0,
        totalReps: 0,
        oneRmKg: null,
        maxReps: null,
        maxDurationSeconds: null,
      }

      for (const set of entry.sets) {
        if (!isWorkingSet(set)) {
          continue
        }

        current.sets += 1
        current.volume += scoreSet(set.weight_kg, set.reps)
        current.totalReps += set.reps ?? 0
      }

      const best = (metric: 'oneRm' | 'maxReps' | 'duration', previous: number | null) =>
        Math.max(previous ?? 0, metricValue(metric, entry.sets)?.value ?? 0) || null
      if (!liftsFullBodyweight(exercise)) {
        current.oneRmKg = best('oneRm', current.oneRmKg)
      }
      current.maxReps = best('maxReps', current.maxReps)
      current.maxDurationSeconds = best('duration', current.maxDurationSeconds)

      exerciseMap.set(instanceKey, current)
      byMuscle.set(muscle, exerciseMap)
    }
  }

  return RADAR_MUSCLE_GROUPS.map((muscle) => {
    const exercises = [...(byMuscle.get(muscle)?.values() ?? [])]
    const top = exercises.sort((left, right) => {
      if (right.sets !== left.sets) {
        return right.sets - left.sets
      }
      return right.volume - left.volume
    })[0]

    if (!top) {
      return {
        muscle,
        label: MUSCLE_GROUP_LABELS[muscle],
        exerciseId: null,
        exerciseName: '—',
        sets: 0,
        volume: 0,
        totalReps: 0,
        oneRmKg: null,
        maxReps: null,
        maxDurationSeconds: null,
      }
    }

    return {
      muscle,
      label: MUSCLE_GROUP_LABELS[muscle],
      exerciseId: top.exerciseId,
      equipment: top.equipment,
      exerciseName: top.name,
      exerciseNameFr: top.nameFr,
      sets: top.sets,
      volume: top.volume,
      totalReps: top.totalReps,
      oneRmKg: top.oneRmKg,
      maxReps: top.maxReps,
      maxDurationSeconds: top.maxDurationSeconds,
    }
  }).filter((item) => item.sets > 0)
}

export function getBodyRegionIntensity(
  muscleStats: MuscleVolumeStat[],
): Record<string, number> {
  const map = Object.fromEntries(muscleStats.map((item) => [item.muscle, item.intensity])) as Record<
    MuscleGroup,
    number
  >

  return {
    chest: map.chest ?? 0,
    abs: map.abs ?? 0,
    shoulders: map.shoulders ?? 0,
    biceps: map.biceps ?? 0,
    triceps: map.triceps ?? 0,
    back: map.back ?? 0,
    glutes: map.glutes ?? 0,
    legs: map.legs ?? 0,
    forearms: Math.max(map.biceps ?? 0, map.triceps ?? 0) * 0.35,
    calves: (map.legs ?? 0) * 0.45,
  }
}
