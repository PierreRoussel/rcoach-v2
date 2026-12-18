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
    expect(getExerciseIllustration('Exercice inconnu')).toBeNull()
    expect(getExerciseIllustration(null)).toBeNull()
  })

  it('génère les étapes des exercices du modèle articulé', () => {
    const squat = getExerciseIllustration('Squat (Barbell)')
    expect(squat?.steps.map((s) => s.label)).toEqual(['Position haute', 'Position basse'])
    // Rendu mis en cache : même objet au second appel.
    expect(getExerciseIllustration('squats (barbell)')).toBe(squat)
    // Debout : étapes côte à côte ; allongé : étapes empilées.
    expect(squat?.wide).toBe(false)
    expect(getExerciseIllustration('Bench Press (Barbell)')?.wide).toBe(true)
    expect(getExerciseIllustration('Push Up')?.wide).toBe(true)
  })

  it('l’équipement de la fiche précise la charge quand le nom ne la dit pas', () => {
    const barbell = getExerciseIllustration('Squat', 'barbell')
    expect(barbell).toBe(getExerciseIllustration('Squat (Barbell)'))
    expect(barbell?.steps[0].svg).toContain('<circle r="60"')
    const bodyweight = getExerciseIllustration('Squat', 'bodyweight')
    expect(bodyweight).not.toBe(barbell)
    expect(bodyweight?.steps[0].svg).not.toContain('<circle r="60"')
  })

  it('mouvements latéraux : figure vue de face', () => {
    const raise = getExerciseIllustration('Lateral Raise', 'dumbbell')
    expect(raise?.steps.map((s) => s.label)).toEqual(['Position basse', 'Position haute'])
    expect(raise?.generated).toBe(true)
    // Deltoïdes des deux bras.
    expect(raise!.steps[0].svg.split('--ex-muscle').length - 1).toBe(2)
    // Couché sur le côté : étapes empilées.
    expect(getExerciseIllustration('Side Lying Hip Abduction')?.wide).toBe(true)
  })

  it('SVG thémables : couleurs via variables CSS uniquement', () => {
    for (const step of getExerciseIllustration('Incline Chest Press DB (Dumbbell)')!.steps) {
      expect(step.svg.startsWith('<svg')).toBe(true)
      expect(step.svg).toContain('var(--ex-muscle')
      expect(step.svg).not.toMatch(/fill="rgb\(/)
    }
  })
})
