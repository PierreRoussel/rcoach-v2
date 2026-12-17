import { describe, expect, it, vi } from 'vitest'

import {
  buildInviteEmail,
  inviteCooldownRemainingMs,
  readInviteEmailConfig,
  sanitizeInviteCoachName,
  sendInviteEmail,
} from './invite-email'

describe('readInviteEmailConfig', () => {
  it('returns null when the provider is not configured', () => {
    expect(readInviteEmailConfig({})).toBeNull()
    expect(readInviteEmailConfig({ RESEND_API_KEY: 'k' })).toBeNull()
  })

  it('reads key, sender and app origin', () => {
    expect(
      readInviteEmailConfig({
        RESEND_API_KEY: ' k ',
        INVITE_EMAIL_FROM: 'RCoach <coach@rcoach.fr>',
        RCOACH_APP_ORIGIN: 'https://app.test/',
      }),
    ).toEqual({ apiKey: 'k', from: 'RCoach <coach@rcoach.fr>', appOrigin: 'https://app.test' })
  })
})

describe('inviteCooldownRemainingMs', () => {
  it('is 0 without a previous send or after a minute', () => {
    expect(inviteCooldownRemainingMs(null)).toBe(0)
    expect(inviteCooldownRemainingMs('2026-01-01T00:00:00Z', Date.parse('2026-01-01T00:02:00Z'))).toBe(0)
  })

  it('blocks a resend within a minute', () => {
    expect(
      inviteCooldownRemainingMs('2026-01-01T00:00:00Z', Date.parse('2026-01-01T00:00:20Z')),
    ).toBe(40_000)
  })
})

describe('buildInviteEmail', () => {
  it('escapes the coach name and links to signup with the email', () => {
    const mail = buildInviteEmail({
      coachName: '<b>Max</b>',
      to: 'a+b@free.fr',
      appOrigin: 'https://rcoach.fr',
    })
    expect(mail.subject).toBe('<b>Max</b> vous invite sur RCoach')
    expect(mail.html).toContain('&lt;b&gt;Max&lt;/b&gt;')
    expect(mail.text).toContain('https://rcoach.fr/auth/register?email=a%2Bb%40free.fr')
  })

  it('propose aussi la connexion pour un athlète déjà inscrit (P2-03)', () => {
    const mail = buildInviteEmail({ coachName: 'Max', to: 'a@b.fr', appOrigin: 'https://rcoach.fr' })
    expect(mail.text).toContain('https://rcoach.fr/auth/login?returnTo=%2Fapp')
    expect(mail.html).toContain('Se connecter')
  })
})

describe('sendInviteEmail', () => {
  const config = { apiKey: 'k', from: 'f@x.fr', appOrigin: 'https://x' }
  const message = { to: 'a@b.fr', subject: 's', html: 'h', text: 't' }

  it('posts to the provider', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    await sendInviteEmail(config, message, fetchMock)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('throws when the provider refuses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('bad domain', { status: 403 }))
    await expect(sendInviteEmail(config, message, fetchMock)).rejects.toThrow('403')
  })
})

describe('sanitizeInviteCoachName', () => {
  it('garde un nom normal', () => {
    expect(sanitizeInviteCoachName('  Camille   Dupont ')).toBe('Camille Dupont')
  })

  it('refuse les liens et domaines dans le nom affiché (relais de spam)', () => {
    expect(sanitizeInviteCoachName('Gagnez 1000€ sur https://evil.example')).toBe('Votre coach')
    expect(sanitizeInviteCoachName('Promo www.evil.example')).toBe('Votre coach')
    expect(sanitizeInviteCoachName('evil.com/promo')).toBe('Votre coach')
  })

  it('supprime les sauts de ligne et borne la longueur', () => {
    expect(sanitizeInviteCoachName('Max\r\nDupont\t')).toBe('Max Dupont')
    const long = sanitizeInviteCoachName('A'.repeat(200))
    expect(long.length).toBeLessThanOrEqual(60)
    expect(long.endsWith('…')).toBe(true)
  })

  it('nom vide : « Votre coach » dans l’objet', () => {
    expect(sanitizeInviteCoachName('   ')).toBe('Votre coach')
    const mail = buildInviteEmail({ coachName: 'https://x.io', to: 'a@b.fr', appOrigin: 'https://rcoach.fr' })
    expect(mail.subject).toBe('Votre coach vous invite sur RCoach')
  })
})
