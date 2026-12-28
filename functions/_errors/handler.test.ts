import { describe, expect, it } from 'vitest'

import { buildClientErrorRecord } from './handler'

const base = { platform: 'web', source: 'window', message: 'Error: x', stack: '', route: '/app', version: 'a' }

describe('buildClientErrorRecord', () => {
  it('nettoie côté serveur, même si l’appelant ne l’a pas fait', () => {
    const record = buildClientErrorRecord({ ...base, message: 'Error: a@b.fr', userId: 'u' })
    expect(record?.message).toBe('Error: <email>')
    expect(record).not.toHaveProperty('userId')
    expect(record?.fingerprint).toMatch(/^[0-9a-f]{32}$/)
  })

  it('regroupe par message et plateforme, pas par version ni route', () => {
    const first = buildClientErrorRecord(base)?.fingerprint
    expect(buildClientErrorRecord({ ...base, version: 'b', route: '/coach' })?.fingerprint).toBe(first)
    expect(buildClientErrorRecord({ ...base, platform: 'android' })?.fingerprint).not.toBe(first)
    expect(buildClientErrorRecord({ ...base, message: 'Error: y' })?.fingerprint).not.toBe(first)
  })

  it('refuse un signalement inexploitable', () => {
    expect(buildClientErrorRecord({})).toBeNull()
  })
})
