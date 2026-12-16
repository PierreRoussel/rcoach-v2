import { describe, expect, it } from 'vitest'

import {
  buildCoachEventEmail,
  isValidWebhookSecret,
  readCoachEventPayload,
  shouldEmailCoachEvent,
} from './event-email'

describe('emails coach (P1-12)', () => {
  const base = { kind: 'accepted' as const, emailedAt: null, emailEnabled: undefined, coachEmail: 'c@example.test' }

  it('envoie pour acceptation / départ, jamais pour une séance faite', () => {
    expect(shouldEmailCoachEvent(base)).toBe(true)
    expect(shouldEmailCoachEvent({ ...base, kind: 'relation_ended' })).toBe(true)
    expect(shouldEmailCoachEvent({ ...base, kind: 'workout_completed' })).toBe(false)
  })

  it('respecte la préférence, l’idempotence et l’absence d’email', () => {
    expect(shouldEmailCoachEvent({ ...base, emailEnabled: false })).toBe(false)
    expect(shouldEmailCoachEvent({ ...base, emailEnabled: true })).toBe(true)
    expect(shouldEmailCoachEvent({ ...base, emailedAt: '2026-12-01T00:00:00Z' })).toBe(false)
    expect(shouldEmailCoachEvent({ ...base, coachEmail: null })).toBe(false)
  })

  it('lit le payload Hasura', () => {
    expect(
      readCoachEventPayload({
        event: { data: { new: { id: 'e', coach_id: 'c', athlete_id: 'a', kind: 'accepted' } } },
      }),
    ).toEqual({ id: 'e', coach_id: 'c', athlete_id: 'a', kind: 'accepted' })
    expect(readCoachEventPayload({ event: { data: { new: { id: 'e', coach_id: 'c', kind: 'x' } } } })).toBeNull()
    expect(readCoachEventPayload(null)).toBeNull()
  })

  it('vérifie le secret du webhook', () => {
    expect(isValidWebhookSecret('s3cr3t', 's3cr3t')).toBe(true)
    expect(isValidWebhookSecret('nope', 's3cr3t')).toBe(false)
    expect(isValidWebhookSecret('x', undefined)).toBe(false)
    expect(isValidWebhookSecret(['s3cr3t'], 's3cr3t')).toBe(false)
  })

  it('construit un email échappé avec lien vers la fiche', () => {
    const email = buildCoachEventEmail({
      kind: 'accepted',
      athleteName: '<Ana>',
      athleteId: 'ath-1',
      appOrigin: 'https://app.example.test',
    })
    expect(email.subject).toBe('<Ana> a accepté votre invitation')
    expect(email.html).toContain('&lt;Ana&gt;')
    expect(email.text).toContain('https://app.example.test/coach/clients/ath-1')
    const ended = buildCoachEventEmail({ kind: 'relation_ended', athleteName: '', athleteId: null, appOrigin: 'https://x.test' })
    expect(ended.subject).toBe('Un client a mis fin au suivi')
  })
})
