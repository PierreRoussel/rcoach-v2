import { describe, expect, it } from 'vitest'

import { feelingAfterStart } from './feeling'

const state = { ready: true, feelingHidden: false, feelingIgnored: 0, feelingDate: null, feeling: null }

describe('question sur la forme', () => {
  it('s’efface après 5 séances de suite sans réponse', () => {
    expect(feelingAfterStart(state, '2026-12-28')).toEqual({ feelingIgnored: 1 })
    expect(feelingAfterStart({ ...state, feelingIgnored: 4 }, '2026-12-28')).toEqual({ feelingIgnored: 0, feelingHidden: true })
  })
  it('repart de zéro dès qu’on répond', () => {
    const answered = { ...state, feeling: 'ok' as const, feelingDate: '2026-12-28' }
    expect(feelingAfterStart({ ...answered, feelingIgnored: 3 }, '2026-12-28')).toEqual({ feelingIgnored: 0 })
    expect(feelingAfterStart(answered, '2026-12-29')).toEqual({ feelingIgnored: 1 })
  })
  it('ne fait rien si elle est masquée', () => {
    expect(feelingAfterStart({ ...state, feelingHidden: true }, '2026-12-28')).toBeNull()
  })
})
