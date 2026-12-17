/**
 * P1-07 — score d'extraction de l'import IA.
 * Compare une sortie (ImportedSession[]) à une vérité terrain minimale :
 * exercices retrouvés (nom normalisé), nombre de séries, reps et charges.
 * Score global 0..1 = moyenne des scores par exercice attendu (exercice absent = 0).
 */
import type { ImportedSession } from '../schema'

export type ExpectedExercise = {
  /** Nom attendu (comparaison insensible à la casse et aux accents, inclusion). */
  name: string
  sets: number
  reps?: number | null
  weightKg?: number | null
}

export type ExpectedSession = { exercises: ExpectedExercise[] }

export type EvalCase = {
  id: string
  source: 'text' | 'table' | 'image'
  /** Texte collé ou tableau Markdown ; chemin relatif de l'image pour `image`. */
  input: string
  expected: ExpectedSession[]
}

export type ExerciseScore = { name: string; found: boolean; score: number }
export type CaseScore = { id: string; score: number; sessionsOk: boolean; exercises: ExerciseScore[] }

export function normalizeExerciseName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function flatten(sessions: ImportedSession[]) {
  return sessions.flatMap((session) => session.blocks.flatMap((block) => block.exercises))
}

export function scoreExtraction(evalCase: EvalCase, actual: ImportedSession[]): CaseScore {
  const pool = flatten(actual)
  const used = new Set<number>()
  const exercises = evalCase.expected.flatMap((session) => session.exercises).map((expected) => {
    const target = normalizeExerciseName(expected.name)
    const index = pool.findIndex((exercise, i) => {
      if (used.has(i)) return false
      const name = normalizeExerciseName(exercise.raw_name)
      return name.includes(target) || target.includes(name)
    })
    if (index < 0) return { name: expected.name, found: false, score: 0 }
    used.add(index)
    const exercise = pool[index]!
    const checks: boolean[] = [exercise.sets.length === expected.sets]
    if (expected.reps !== undefined) {
      checks.push(exercise.sets.length > 0 && exercise.sets.every((set) => set.reps === expected.reps))
    }
    if (expected.weightKg !== undefined) {
      checks.push(exercise.sets.length > 0 && exercise.sets.every((set) => set.weight_kg === expected.weightKg))
    }
    // Trouvé = 0.5, puis 0.5 répartis sur les vérifications de valeurs.
    const valueScore = checks.filter(Boolean).length / checks.length
    return { name: expected.name, found: true, score: 0.5 + 0.5 * valueScore }
  })
  const score = exercises.length ? exercises.reduce((sum, item) => sum + item.score, 0) / exercises.length : 1
  return {
    id: evalCase.id,
    score,
    sessionsOk: actual.length === evalCase.expected.length,
    exercises,
  }
}

export function summarizeScores(scores: CaseScore[]) {
  const mean = scores.length ? scores.reduce((sum, item) => sum + item.score, 0) / scores.length : 0
  return {
    cases: scores.length,
    meanScore: Math.round(mean * 1000) / 1000,
    sessionCountOk: scores.filter((item) => item.sessionsOk).length,
    missingExercises: scores.flatMap((item) =>
      item.exercises.filter((exercise) => !exercise.found).map((exercise) => `${item.id}: ${exercise.name}`),
    ),
  }
}
