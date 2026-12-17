import { describe, expect, it } from 'vitest'

import {
  claimDecision,
  invitationMatchesUser,
  mapMyCoachRow,
  normalizeInviteCode,
  parseInviteAction,
} from './invite-response'

describe('parseInviteAction', () => {
  it('accepts list, and accept/decline with a client id', () => {
    expect(parseInviteAction({ action: 'list' })).toEqual({ action: 'list' })
    expect(parseInviteAction({ action: 'accept', clientId: 'x' })).toEqual({ action: 'accept', clientId: 'x' })
    expect(parseInviteAction({ action: 'accept' })).toBeNull()
    expect(parseInviteAction({ action: 'drop', clientId: 'x' })).toBeNull()
    expect(parseInviteAction(null)).toBeNull()
    expect(parseInviteAction({ action: 'coaches' })).toEqual({ action: 'coaches' })
    expect(parseInviteAction({ action: 'leave', clientId: 'x' })).toEqual({ action: 'leave', clientId: 'x' })
    expect(parseInviteAction({ action: 'leave' })).toBeNull()
  })
})

describe('invitationMatchesUser', () => {
  it('matches the verified email case-insensitively', () => {
    expect(invitationMatchesUser('a@b.fr', { email: 'A@B.fr ', emailVerified: true })).toBe(true)
  })

  it('refuses unverified accounts and other emails', () => {
    expect(invitationMatchesUser('a@b.fr', { email: 'a@b.fr', emailVerified: false })).toBe(false)
    expect(invitationMatchesUser('a@b.fr', { email: 'c@b.fr', emailVerified: true })).toBe(false)
    expect(invitationMatchesUser(null, { email: 'a@b.fr', emailVerified: true })).toBe(false)
  })
})

describe('parseInviteAction — sharing', () => {
  it("n'accepte que des booléens connus, avec une relation", () => {
    expect(parseInviteAction({ action: 'sharing', clientId: 'x', sharing: { bodyMetrics: true } })).toEqual({
      action: 'sharing',
      clientId: 'x',
      sharing: { share_body_metrics: true },
    })
    expect(
      parseInviteAction({ action: 'sharing', clientId: 'x', sharing: { bodyMetrics: false, nutrition: true } }),
    ).toEqual({
      action: 'sharing',
      clientId: 'x',
      sharing: { share_body_metrics: false, share_nutrition: true },
    })
    expect(parseInviteAction({ action: 'sharing', clientId: 'x', sharing: { nutrition: 'yes' } })).toBeNull()
    expect(parseInviteAction({ action: 'sharing', clientId: 'x', sharing: { status: 'active' } })).toBeNull()
    expect(parseInviteAction({ action: 'sharing', sharing: { nutrition: true } })).toBeNull()
  })

  it('demande de partage (coach) et réponse « plus tard » (athlète) portent sur une relation', () => {
    expect(parseInviteAction({ action: 'request-sharing', clientId: 'x' })).toEqual({
      action: 'request-sharing',
      clientId: 'x',
    })
    expect(parseInviteAction({ action: 'dismiss-sharing-request', clientId: 'x' })).toEqual({
      action: 'dismiss-sharing-request',
      clientId: 'x',
    })
    expect(parseInviteAction({ action: 'request-sharing' })).toBeNull()
  })
})

describe('mapMyCoachRow — partage', () => {
  it('expose les choix de partage, désactivés par défaut', () => {
    expect(mapMyCoachRow({ id: 'l', created_at: 'd', coach: null }).sharing).toEqual({
      bodyMetrics: false,
      nutrition: false,
    })
    expect(
      mapMyCoachRow({ id: 'l', created_at: 'd', coach: null, share_body_metrics: true, share_nutrition: false })
        .sharing,
    ).toEqual({ bodyMetrics: true, nutrition: false })
    expect(
      mapMyCoachRow({ id: 'l', created_at: 'd', coach: null, sharing_requested_at: '2026-12-17T10:00:00Z' })
        .sharingRequestedAt,
    ).toBe('2026-12-17T10:00:00Z')
  })
})

describe('mapMyCoachRow', () => {
  it("expose à l'athlète l'identité que son coach détient (accès RGPD), sans métadonnées d'invitation", () => {
    const mapped = mapMyCoachRow({
      id: 'link',
      created_at: '2026-01-01T00:00:00Z',
      first_name: 'Ana',
      last_name: 'Martin',
      birth_date: '1990-05-02',
      phone: '0600000000',
      contact_email: 'ana@example.test',
      coach: { id: 'c', display_name: 'Coach Léa', avatar_url: null },
      // Champs coach-only : ne doivent jamais ressortir même si présents.
      ...({ invited_email: 'x@example.test', invite_count: 3 } as object),
    })
    expect(mapped).toEqual({
      id: 'link',
      coachName: 'Coach Léa',
      businessName: null,
      avatarUrl: null,
      since: '2026-01-01T00:00:00Z',
      identity: {
        firstName: 'Ana',
        lastName: 'Martin',
        birthDate: '1990-05-02',
        phone: '0600000000',
        contactEmail: 'ana@example.test',
      },
      sharing: { bodyMetrics: false, nutrition: false },
      sharingRequestedAt: null,
    })
    expect(JSON.stringify(mapped)).not.toContain('invite')
  })

  it('remplit des nulls quand le coach ne détient rien', () => {
    const mapped = mapMyCoachRow({ id: 'l', created_at: 'd', coach: null })
    expect(mapped.coachName).toBe('Coach')
    expect(Object.values(mapped.identity).every((value) => value === null)).toBe(true)
  })
})

describe('mapMyCoachRow — profil pro', () => {
  it('préfère le nom pro et expose la structure, rien d’autre du profil coach', () => {
    const mapped = mapMyCoachRow({
      id: 'l',
      created_at: 'd',
      coach: {
        id: 'c',
        display_name: 'lea',
        avatar_url: null,
        coach_profile: { display_name_pro: 'Léa Martin', business_name: 'Studio Kinetic' },
        ...({ coach_profile_extra: { specialties: ['force'] } } as object),
      },
    })
    expect(mapped.coachName).toBe('Léa Martin')
    expect(mapped.businessName).toBe('Studio Kinetic')
    expect(JSON.stringify(mapped)).not.toContain('force')
  })

  it('retombe sur display_name si le nom pro est vide', () => {
    const mapped = mapMyCoachRow({
      id: 'l',
      created_at: 'd',
      coach: { id: 'c', display_name: 'Léa', avatar_url: null, coach_profile: { display_name_pro: ' ', business_name: null } },
    })
    expect(mapped.coachName).toBe('Léa')
  })
})

describe('invitation par code (P2-02)', () => {
  it('parse claim / confirm-claim / reject-claim', () => {
    expect(parseInviteAction({ action: 'claim', code: 'ab12-cd 34ef' })).toEqual({ action: 'claim', code: 'AB12CD34EF' })
    expect(parseInviteAction({ action: 'claim', code: 'trop-court' })).toBeNull()
    expect(parseInviteAction({ action: 'claim' })).toBeNull()
    expect(parseInviteAction({ action: 'confirm-claim', clientId: 'x' })).toEqual({ action: 'confirm-claim', clientId: 'x' })
    expect(parseInviteAction({ action: 'reject-claim' })).toBeNull()
  })

  it('normalise le code', () => {
    expect(normalizeInviteCode(' 0a1b2c3d4e ')).toBe('0A1B2C3D4E')
    expect(normalizeInviteCode('0A1B2C3D4G')).toBeNull()
    expect(normalizeInviteCode(42)).toBeNull()
  })

  const pending = { coach_id: 'coach', status: 'pending', claimed_by: null }
  const athlete = { id: 'ath', emailVerified: true }

  it('autorise la réclamation d’une invitation en attente, sans créer la relation', () => {
    expect(claimDecision(pending, athlete)).toEqual({ ok: true })
    // Re-saisie par le même athlète : idempotent.
    expect(claimDecision({ ...pending, claimed_by: 'ath' }, athlete)).toEqual({ ok: true })
  })

  it('refuse email non vérifié, code inconnu, invitation traitée, soi-même, déjà réclamée par un autre', () => {
    expect(claimDecision(pending, { ...athlete, emailVerified: false })).toMatchObject({ ok: false, status: 403 })
    expect(claimDecision(null, athlete)).toMatchObject({ ok: false, status: 404 })
    expect(claimDecision({ ...pending, status: 'active' }, athlete)).toMatchObject({ ok: false, status: 404 })
    expect(claimDecision({ ...pending, coach_id: 'ath' }, athlete)).toMatchObject({ ok: false, status: 409 })
    expect(claimDecision({ ...pending, claimed_by: 'other' }, athlete)).toMatchObject({ ok: false, status: 409 })
  })
})
