import { describe, expect, it } from 'vitest'

import { getExerciseIllustration } from './exercise-illustrations'

describe('getExerciseIllustration', () => {
  it('retourne les 2 étapes du développé incliné haltères', () => {
    const illustration = getExerciseIllustration('Incline Chest Press DB (Dumbbell)')
    expect(illustration?.steps.map((s) => s.label)).toEqual(['Position haute', 'Position basse'])
  })

  it('ignore la casse et les espaces', () => {
    expect(getExerciseIllustration('  incline chest press   DB (dumbbell) ')).not.toBeNull()
  })

  it('retourne null sans illustration', () => {
    expect(getExerciseIllustration('Squat (Barbell)')).toBeNull()
    expect(getExerciseIllustration(null)).toBeNull()
  })

  it('SVG thémables : couleurs via variables CSS uniquement', () => {
    for (const step of getExerciseIllustration('Incline Chest Press DB (Dumbbell)')!.steps) {
      expect(step.svg.startsWith('<svg')).toBe(true)
      expect(step.svg).toContain('var(--ex-muscle')
      expect(step.svg).not.toMatch(/fill="rgb\(/)
    }
  })
})
