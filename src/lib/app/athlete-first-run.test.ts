import { describe, expect, it } from 'vitest'

import {
  feedEmptyCopy,
  hasNeverTrained,
  historyCountLabel,
  shouldShowStreaks,
  templateQuotaLabel,
} from './athlete-first-run'

describe('hasNeverTrained', () => {
  it('vrai seulement une fois chargé, sans erreur et sans dernière séance', () => {
    expect(hasNeverTrained({ loading: false, error: null, lastWorkout: null })).toBe(true)
    expect(hasNeverTrained({ loading: false, error: null, lastWorkout: undefined })).toBe(true)
  })

  it('faux pendant le chargement ou en erreur (pas d’état vide trompeur)', () => {
    expect(hasNeverTrained({ loading: true, error: null, lastWorkout: null })).toBe(false)
    expect(hasNeverTrained({ loading: false, error: new Error('x'), lastWorkout: null })).toBe(false)
  })

  it('faux dès qu’une séance existe', () => {
    expect(hasNeverTrained({ loading: false, error: null, lastWorkout: { id: 'w1' } })).toBe(false)
  })
})

describe('templateQuotaLabel', () => {
  const base = { unlimited: false, max: 6, frozen: 0 }

  it('rien tant qu’aucun modèle n’existe (pas de « 0/6 »)', () => {
    expect(templateQuotaLabel({ ...base, used: 0 })).toBeNull()
  })

  it('quota affiché dès le premier modèle', () => {
    expect(templateQuotaLabel({ ...base, used: 2 })).toBe('(2/6)')
  })

  it('modèles gelés comptés, au singulier et au pluriel', () => {
    expect(templateQuotaLabel({ ...base, used: 6, frozen: 1 })).toBe('(6/6, 1 gelé)')
    expect(templateQuotaLabel({ ...base, used: 6, frozen: 2 })).toBe('(6/6, 2 gelés)')
    expect(templateQuotaLabel({ ...base, used: 0, frozen: 1 })).toBe('(0/6, 1 gelé)')
  })

  it('rien en Premium', () => {
    expect(templateQuotaLabel({ ...base, unlimited: true, used: 9 })).toBeNull()
  })
})

describe('historyCountLabel', () => {
  it('aucun compteur à 0', () => {
    expect(historyCountLabel(0, false)).toBeNull()
  })

  it('compte, avec « + » quand d’autres pages restent à charger', () => {
    expect(historyCountLabel(3, false)).toBe('3')
    expect(historyCountLabel(20, true)).toBe('20+')
  })
})

describe('shouldShowStreaks', () => {
  it('masquées tant qu’aucune série n’a démarré', () => {
    expect(shouldShowStreaks({ workoutStreak: 0, nutritionStreak: 0 })).toBe(false)
  })

  it('affichées dès qu’une des deux séries démarre', () => {
    expect(shouldShowStreaks({ workoutStreak: 1, nutritionStreak: 0 })).toBe(true)
    expect(shouldShowStreaks({ workoutStreak: 0, nutritionStreak: 3 })).toBe(true)
  })
})

describe('feedEmptyCopy', () => {
  it('sans ami : inviter d’abord', () => {
    const copy = feedEmptyCopy(false)
    expect(copy.action).toBe('invite')
    expect(copy.body).toContain('code ami')
  })

  it('avec des amis : publier une séance', () => {
    const copy = feedEmptyCopy(true)
    expect(copy.action).toBe('workout')
    expect(copy.body).toContain('Publier dans mon fil')
  })
})
