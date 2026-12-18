import { describe, expect, it } from 'vitest'

import {
  FEED_QUERY_KEY,
  feedRefreshPredicateAfterPublish,
  myFeedPostQueryKey,
} from './feed-query-keys'

describe('clés de requête du fil', () => {
  it('la clé de ma publication est sous la clé du fil', () => {
    expect(myFeedPostQueryKey('w1')).toEqual([...FEED_QUERY_KEY, 'workout', 'w1'])
  })

  it('après publication : recharge le fil mais pas la séance publiée', () => {
    const refresh = feedRefreshPredicateAfterPublish('w1')
    expect(refresh({ queryKey: [...FEED_QUERY_KEY] })).toBe(true)
    expect(refresh({ queryKey: myFeedPostQueryKey('w2') })).toBe(true)
    expect(refresh({ queryKey: myFeedPostQueryKey('w1') })).toBe(false)
  })
})
