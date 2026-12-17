import { describe, expect, it } from 'vitest'

import {
  athleteFirstSteps,
  markFirstStepsSeen,
  resolveFirstStepsDisplay,
  wasFirstStepsSeen,
} from '@/lib/app/athlete-first-steps'

const base = { today: '2026-12-18', mealType: 'lunch' as const }

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('athleteFirstSteps', () => {
  it('nouvel utilisateur : 3 étapes à faire, dans l’ordre', () => {
    const steps = athleteFirstSteps({ ...base, onboarded: false, hasMeal: false, hasWorkout: false })
    expect(steps.map((s) => [s.id, s.done])).toEqual([
      ['goals', false],
      ['meal', false],
      ['workout', false],
    ])
  })

  it('état fait dérivé de chaque signal', () => {
    const steps = athleteFirstSteps({ ...base, onboarded: true, hasMeal: false, hasWorkout: true })
    expect(steps.map((s) => s.done)).toEqual([true, false, true])
  })

  it('premier repas : ajout direct une fois les objectifs configurés, sinon le journal', () => {
    const before = athleteFirstSteps({ ...base, onboarded: false, hasMeal: false, hasWorkout: false })[1]
    expect(before?.to).toBe('/app/diet')
    expect(before?.search).toEqual({ date: '2026-12-18' })
    const after = athleteFirstSteps({ ...base, onboarded: true, hasMeal: false, hasWorkout: false })[1]
    expect(after?.to).toBe('/app/diet/add')
    expect(after?.search).toEqual({ date: '2026-12-18', mealType: 'lunch' })
  })

  it('première séance : catalogue de séances prêtes à l’emploi', () => {
    const workout = athleteFirstSteps({ ...base, onboarded: false, hasMeal: false, hasWorkout: false })[2]
    expect(workout?.to).toBe('/app/sessions')
  })
})

describe('resolveFirstStepsDisplay', () => {
  const state = { visible: true, loading: false, allDone: false, seenIncomplete: false }

  it('masquée, ou en chargement : rien', () => {
    expect(resolveFirstStepsDisplay({ ...state, visible: false })).toBe('hidden')
    expect(resolveFirstStepsDisplay({ ...state, loading: true })).toBe('hidden')
  })

  it('au moins une étape restante : la liste', () => {
    expect(resolveFirstStepsDisplay(state)).toBe('checklist')
  })

  it('tout fait après l’avoir vue incomplète : petit bravo', () => {
    expect(resolveFirstStepsDisplay({ ...state, allDone: true, seenIncomplete: true })).toBe('celebrate')
  })

  it('compte existant déjà complet : retirée sans fête', () => {
    expect(resolveFirstStepsDisplay({ ...state, allDone: true })).toBe('retire')
  })
})

describe('mémoire « déjà vue »', () => {
  it('par utilisateur', () => {
    const storage = memoryStorage()
    expect(wasFirstStepsSeen('u1', storage)).toBe(false)
    markFirstStepsSeen('u1', storage)
    expect(wasFirstStepsSeen('u1', storage)).toBe(true)
    expect(wasFirstStepsSeen('u2', storage)).toBe(false)
  })

  it('sans utilisateur ni stockage : jamais vue', () => {
    expect(wasFirstStepsSeen(null, memoryStorage())).toBe(false)
    expect(wasFirstStepsSeen('u1', null)).toBe(false)
    markFirstStepsSeen('u1', null)
  })
})
