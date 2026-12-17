import { describe, expect, it } from 'vitest'

import { importedSessionSchema, type ImportedSession } from '../schema'
import { SESSION_IMPORT_EVAL_CORPUS } from './corpus'
import { normalizeExerciseName, scoreExtraction, summarizeScores, type EvalCase } from './score-extraction'

function session(exercises: Array<{ name: string; sets: Array<{ reps: number | null; weight_kg: number | null }> }>) {
  return importedSessionSchema.parse({
    blocks: exercises.map((exercise) => ({
      exercises: [{ raw_name: exercise.name, sets: exercise.sets }],
    })),
  }) as ImportedSession
}

const evalCase: EvalCase = SESSION_IMPORT_EVAL_CORPUS[0]!

describe('scoreExtraction', () => {
  it('sortie parfaite = 1', () => {
    const actual = session([
      { name: 'Developpe couche', sets: Array.from({ length: 4 }, () => ({ reps: 8, weight_kg: 80 })) },
      { name: 'Écarté haltères', sets: Array.from({ length: 3 }, () => ({ reps: 12, weight_kg: 14 })) },
      { name: 'Dips', sets: Array.from({ length: 3 }, () => ({ reps: 10, weight_kg: null })) },
    ])
    const score = scoreExtraction(evalCase, [actual])
    expect(score.score).toBe(1)
    expect(score.sessionsOk).toBe(true)
  })

  it('exercice manquant et charge fausse pénalisés', () => {
    const actual = session([
      { name: 'Développé couché', sets: Array.from({ length: 4 }, () => ({ reps: 8, weight_kg: 70 })) },
      { name: 'Dips', sets: Array.from({ length: 3 }, () => ({ reps: 10, weight_kg: null })) },
    ])
    const score = scoreExtraction(evalCase, [actual])
    expect(score.score).toBeCloseTo((0.5 + 0.5 * (2 / 3) + 0 + 1) / 3)
    expect(summarizeScores([score]).missingExercises).toEqual(['text-basic-fr: Écarté'])
  })

  it('normalise accents et casse', () => {
    expect(normalizeExerciseName('Soulevé  de Terre')).toBe('souleve de terre')
  })

  it('le corpus est bien formé (ids uniques, attentes non vides)', () => {
    const ids = SESSION_IMPORT_EVAL_CORPUS.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const item of SESSION_IMPORT_EVAL_CORPUS) {
      expect(item.expected.length).toBeGreaterThan(0)
      expect(item.expected.every((s) => s.exercises.length > 0)).toBe(true)
    }
  })
})

describe('corpus photo (P1-07)', () => {
  it('chaque cas image pointe vers un JPEG présent', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const images = SESSION_IMPORT_EVAL_CORPUS.filter((item) => item.source === 'image')
    expect(images.length).toBeGreaterThanOrEqual(3)
    for (const item of images) {
      const bytes = readFileSync(join(__dirname, item.input))
      expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8])
    }
  })
})
