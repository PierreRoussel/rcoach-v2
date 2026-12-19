import { describe, expect, it } from 'vitest'

import { describeClientPlatform, statsFromRows, submissionInput } from './roadmap-api'

describe('statsFromRows', () => {
  it('indexe les compteurs par slug', () => {
    expect(statsFromRows([{ item_slug: 'a', vote_count: 3, comment_count: 1 }])).toEqual({
      a: { votes: 3, comments: 1 },
    })
  })
})

describe('describeClientPlatform', () => {
  it('distingue l’app native du web', () => {
    const android = { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0' }
    expect(describeClientPlatform(android, true)).toBe('Application Android')
    expect(describeClientPlatform(android, false)).toBe('Web · Android · Chrome')
  })
})

describe('submissionInput', () => {
  it('ne joint plateforme et version qu’aux bugs', () => {
    const draft = { kind: 'idea' as const, title: ' Idée ', description: ' x ', expected: 'y', category: 'coach' as const, screen: 'z' }
    expect(submissionInput(draft, { platform: 'Web', appVersion: '1.3.0' })).toEqual({
      kind: 'idea', title: 'Idée', description: 'x', expected: '', category: 'coach', screen: '', platform: '', app_version: '',
    })
    expect(submissionInput({ ...draft, kind: 'bug' }, { platform: 'Web', appVersion: '1.3.0' }).platform).toBe('Web')
  })
})
