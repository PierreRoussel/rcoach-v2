import { describe, expect, it } from 'vitest'

import {
  programDraftLeaveDescription,
  shouldWarnBeforeLeavingProgramDraft,
} from './program-builder'

describe('shouldWarnBeforeLeavingProgramDraft', () => {
  const base = {
    sessionCount: 2,
    published: false,
    currentPathname: '/coach/programs/new',
    nextPathname: '/coach/programs',
  }

  it('avertit quand des séances non publiées seraient perdues', () => {
    expect(shouldWarnBeforeLeavingProgramDraft(base)).toBe(true)
  })

  it('laisse passer sans séance, après publication ou sur la même page', () => {
    expect(shouldWarnBeforeLeavingProgramDraft({ ...base, sessionCount: 0 })).toBe(false)
    expect(shouldWarnBeforeLeavingProgramDraft({ ...base, published: true })).toBe(false)
    expect(
      shouldWarnBeforeLeavingProgramDraft({ ...base, nextPathname: '/coach/programs/new' }),
    ).toBe(false)
  })
})

describe('programDraftLeaveDescription', () => {
  it('accorde le message au nombre de séances', () => {
    expect(programDraftLeaveDescription(1)).toBe('La séance posée sur le calendrier sera perdue.')
    expect(programDraftLeaveDescription(3)).toBe(
      'Les 3 séances posées sur le calendrier seront perdues.',
    )
  })
})
