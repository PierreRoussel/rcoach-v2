import { describe, expect, it } from 'vitest'

import {
  canonicalExerciseKey,
  canonicalizeExerciseName,
} from '@/lib/workout/exercise-canonical-name'

describe('canonicalizeExerciseName', () => {
  it.each([
    ['Dumbbell Squat', 'Squat', 'dumbbell'],
    ['Squat (Dumbbell)', 'Squat', 'dumbbell'],
    ['Squat (Barbell)', 'Squat', 'barbell'],
    ['Squat haltère', 'Squat', 'dumbbell'],
    ['Shoulder Press, Dumbbells (Dumbbell)', 'Shoulder Press', 'dumbbell'],
    ['Dumbbell Curl', 'Curl', 'dumbbell'],
    ['Bicep Curl (Dumbbell)', 'Bicep Curl', 'dumbbell'],
    ['EZ Bar Curl', 'Curl', 'ez_bar'],
    ['Smith Machine Squat', 'Squat', 'smith_machine'],
    ['Trap Bar Deadlift', 'Deadlift', 'trap_bar'],
    ['Tirage à la poulie', 'Tirage', 'cable'],
    ['Leg Press (Machine)', 'Leg Press', 'machine'],
  ])('%s → %s + %s', (raw, name, equipment) => {
    const result = canonicalizeExerciseName(raw)
    expect(result.name).toBe(name)
    expect(result.equipment).toBe(equipment)
    expect(result.protected).toBe(false)
  })

  it('laisse intacts les noms sans jeton', () => {
    expect(canonicalizeExerciseName('Bench Press')).toEqual({
      name: 'Bench Press',
      equipment: null,
      weighted: false,
      protected: false,
    })
  })

  it('protège les mouvements dont le jeton fait partie du nom', () => {
    const swing = canonicalizeExerciseName('Kettlebell Swing')
    expect(swing.name).toBe('Kettlebell Swing')
    expect(swing.protected).toBe(true)
    expect(canonicalizeExerciseName('Cable Crossover').name).toBe('Cable Crossover')
  })

  it('ne coupe pas un préfixe français (« Barre au front »)', () => {
    expect(canonicalizeExerciseName('Barre au front').name).toBe('Barre au front')
  })

  it('signale le jeton weighted sans le retirer', () => {
    const result = canonicalizeExerciseName('Weighted Pull Up')
    expect(result.weighted).toBe(true)
    expect(result.name).toBe('Weighted Pull Up')
  })

  it('clé canonique commune aux doublons', () => {
    const keys = ['Squat haltère', 'Dumbbell Squat', 'Squat (Dumbbell)', 'Squat (Barbell)'].map(
      canonicalExerciseKey,
    )
    expect(new Set(keys)).toEqual(new Set(['squat']))
  })
})
