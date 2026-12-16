import { describe, expect, it } from 'vitest'

import { invitationMatchesUser, parseInviteAction } from './invite-response'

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
