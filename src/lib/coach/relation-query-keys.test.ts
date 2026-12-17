import { describe, expect, it } from 'vitest'

import { COACH_RELATION_QUERY_KEYS } from '@/lib/coach/relation-query-keys'

describe('COACH_RELATION_QUERY_KEYS', () => {
  it('covers the athlete-side coach plan caches', () => {
    const serialized = COACH_RELATION_QUERY_KEYS.map((key) => key.join('/'))
    expect(serialized).toContain('coach-programs')
    expect(serialized).toContain('athlete/coach-prescriptions')
    expect(serialized).toContain('coach-invitations')
  })
})
