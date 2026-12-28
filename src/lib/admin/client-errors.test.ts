import { describe, expect, it } from 'vitest'

import { describeClientError, type ClientErrorEntry } from './client-errors'

const entry: ClientErrorEntry = {
  fingerprint: 'f',
  platform: 'android',
  source: 'window',
  message: 'Error: x',
  stack: '',
  route: '/app',
  app_version: '1.3.1',
  count: 3,
  first_seen_at: '2026-12-27T07:00:00Z',
  last_seen_at: '2026-12-28T09:00:00Z',
}

describe('describeClientError', () => {
  it('résume plateforme, route, nombre et période', () => {
    expect(describeClientError(entry)).toBe('Android 1.3.1 · /app · 3 fois · du 27/12 08:00 au 28/12 10:00')
  })

  it('omet ce qui est inconnu', () => {
    expect(
      describeClientError({ ...entry, platform: 'web', app_version: '', route: '', last_seen_at: entry.first_seen_at }),
    ).toBe('Web · 3 fois · le 27/12 08:00')
  })
})
