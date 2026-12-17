import type { ActiveSetDraft } from '@/lib/db/dexie'
import { getExerciseTrackingKind, type ExerciseTrackingSource } from '@/lib/workout/exercise-tracking'
import { isWorkingSet } from '@/lib/workout/progressive-overload'

/**
 * Spec workout-warmup-generator (Resolution 2026-12-17) :
 * 40 % × 5, 60 % × 3, 80 % × 1 de la charge de la 1re série de travail ;
 * étape sautée sous la barre vide (20 kg).
 */
export const WARMUP_LADDER = [
  { percent: 0.4, reps: 5 },
  { percent: 0.6, reps: 3 },
  { percent: 0.8, reps: 1 },
] as const

export const MIN_WARMUP_KG = 20

export type GeneratedWarmupSet = {
  setType: 'warmup'
  weightKg: number
  reps: number
}

/** Pas d'arrondi : 1 kg aux haltères / kettlebell, 2,5 kg sinon (barre, machine, poulie). */
export function warmupRoundingKg(equipment: string | null | undefined): number {
  const value = equipment?.toLowerCase()
  return value === 'dumbbell' || value === 'kettlebell' ? 1 : 2.5
}

function roundTo(weight: number, step: number) {
  return Math.round(Math.round(weight / step) * step * 100) / 100
}

export function generateWarmupSets({
  targetWeightKg,
  equipment,
  minWarmupKg = MIN_WARMUP_KG,
}: {
  targetWeightKg: number
  equipment?: string | null
  minWarmupKg?: number
}): GeneratedWarmupSet[] {
  if (!Number.isFinite(targetWeightKg) || targetWeightKg <= 0) {
    return []
  }

  const step = warmupRoundingKg(equipment)
  const sets: GeneratedWarmupSet[] = []

  for (const rung of WARMUP_LADDER) {
    const weightKg = roundTo(targetWeightKg * rung.percent, step)
    if (weightKg < minWarmupKg || weightKg >= targetWeightKg) {
      continue
    }
    if (sets.some((set) => set.weightKg === weightKg)) {
      continue
    }
    sets.push({ setType: 'warmup', weightKg, reps: rung.reps })
  }

  return sets
}

/** Cible = 1re série de travail avec une charge ; sinon la dernière série de travail chargée. */
export function resolveWarmupTargetKg(sets: readonly Pick<ActiveSetDraft, 'setType' | 'weightKg'>[]) {
  const working = sets.filter((set) => isWorkingSet(set) && set.weightKg != null && set.weightKg > 0)
  return working[0]?.weightKg ?? null
}

/** Bouton proposé seulement pour un exercice chargé (pas PDC, élastique, temps, cardio). */
export function isWarmupGeneratorEligible(exercise: ExerciseTrackingSource): boolean {
  return getExerciseTrackingKind(exercise) === 'weighted'
}

export type WarmupInsertResult =
  | { status: 'ok'; sets: ActiveSetDraft[]; generatedCount: number }
  | { status: 'no_target' | 'too_light' | 'already_started' }

/**
 * Insère les échauffements générés avant la 1re série de travail.
 * Les échauffements déjà validés sont conservés ; ceux non validés en tête sont remplacés.
 * Refusé si une série de travail est déjà validée (on n'insère pas avant du travail fait).
 */
export function insertGeneratedWarmups(
  sets: readonly ActiveSetDraft[],
  options: { equipment?: string | null; restSeconds: number | null },
): WarmupInsertResult {
  const firstWorkingIndex = sets.findIndex((set) => isWorkingSet(set))
  if (firstWorkingIndex === -1) {
    return { status: 'no_target' }
  }
  if (sets.some((set) => isWorkingSet(set) && set.completedAt)) {
    return { status: 'already_started' }
  }

  const targetWeightKg = resolveWarmupTargetKg(sets)
  if (targetWeightKg == null) {
    return { status: 'no_target' }
  }

  const generated = generateWarmupSets({ targetWeightKg, equipment: options.equipment })
  if (generated.length === 0) {
    return { status: 'too_light' }
  }

  const leading = sets.slice(0, firstWorkingIndex)
  const keptWarmups = leading.filter((set) => set.completedAt)
  const rest = sets.slice(firstWorkingIndex)
  const inserted: ActiveSetDraft[] = generated.map((warmup) => ({
    setIndex: 0,
    setType: 'warmup',
    weightKg: warmup.weightKg,
    reps: warmup.reps,
    durationSeconds: null,
    restSeconds: options.restSeconds,
    completedAt: null,
  }))

  return {
    status: 'ok',
    sets: [...keptWarmups, ...inserted, ...rest].map((set, index) => ({ ...set, setIndex: index })),
    generatedCount: generated.length,
  }
}

export const WARMUP_RESULT_MESSAGES: Record<Exclude<WarmupInsertResult['status'], 'ok'>, string> = {
  no_target: 'Indiquez une charge sur la première série de travail pour générer l’échauffement.',
  too_light: `Charge trop légère : aucun échauffement à partir de ${MIN_WARMUP_KG} kg.`,
  already_started: 'Les séries de travail ont commencé : échauffement non généré.',
}
