import { describe, expect, it } from 'vitest'

import { invitationMatchesUser, mapMyCoachRow, parseInviteAction } from './invite-response'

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
      avatarUrl: null,
      since: '2026-01-01T00:00:00Z',
      identity: {
        firstName: 'Ana',
        lastName: 'Martin',
        birthDate: '1990-05-02',
        phone: '0600000000',
        contactEmail: 'ana@example.test',
      },
    })
    expect(JSON.stringify(mapped)).not.toContain('invite')
  })

  it('remplit des nulls quand le coach ne détient rien', () => {
    const mapped = mapMyCoachRow({ id: 'l', created_at: 'd', coach: null })
    expect(mapped.coachName).toBe('Coach')
    expect(Object.values(mapped.identity).every((value) => value === null)).toBe(true)
  })
})
