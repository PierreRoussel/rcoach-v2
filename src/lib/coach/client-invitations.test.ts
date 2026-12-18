import { describe, expect, it } from 'vitest'

import {
  restoreInviteMessage,
  formatInviteCode,
  parseInviteCodeInput,
  countArchivedClients,
  filterClientsByArchive,
  findLiveClientByEmail,
  isClientRecordClosed,
  isDuplicateInviteError,
  isValidInviteEmail,
  normalizeInviteEmail,
} from './client-invitations'

const clients = [
  { id: '1', invited_email: 'Pierre.Roussel@free.fr', status: 'archived' as const },
  { id: '2', invited_email: 'pierre.roussel@free.fr ', status: 'pending' as const },
  { id: '3', invited_email: 'autre@free.fr', status: 'active' as const },
]

describe('client invitations', () => {
  it('normalizes and validates emails', () => {
    expect(normalizeInviteEmail('  A@B.FR ')).toBe('a@b.fr')
    expect(isValidInviteEmail('a@b.fr')).toBe(true)
    expect(isValidInviteEmail('pierre.roussel@01 @free.fr')).toBe(false)
  })

  it('finds the live relation for an email, ignoring archived ones', () => {
    expect(findLiveClientByEmail(clients, 'PIERRE.roussel@free.fr')?.id).toBe('2')
    expect(findLiveClientByEmail(clients.slice(0, 1), 'pierre.roussel@free.fr')).toBeNull()
    expect(findLiveClientByEmail(clients, '')).toBeNull()
  })

  it('hides archived clients unless asked', () => {
    expect(filterClientsByArchive(clients, false).map((c) => c.id)).toEqual(['2', '3'])
    expect(filterClientsByArchive(clients, true)).toHaveLength(3)
    expect(countArchivedClients(clients)).toBe(1)
  })

  it('keeps archived clients retained by the predicate (unread notification)', () => {
    expect(filterClientsByArchive(clients, false, (c) => c.id === '1').map((c) => c.id)).toEqual([
      '1',
      '2',
      '3',
    ])
    expect(filterClientsByArchive(clients, false, () => false).map((c) => c.id)).toEqual(['2', '3'])
  })

  it('closes the client record once the athlete left or was archived', () => {
    const base = { isSelf: false, hasProfile: true }
    expect(isClientRecordClosed({ ...base, relationStatus: 'active' })).toBe(false)
    expect(isClientRecordClosed({ ...base, relationStatus: 'archived' })).toBe(true)
    // Relation introuvable une fois la liste chargée (ex. profil visible en tant qu'ami).
    expect(isClientRecordClosed({ ...base, relationStatus: null })).toBe(true)
    // Liste pas encore chargée : on n'affiche pas l'impasse trop tôt.
    expect(isClientRecordClosed({ ...base, relationStatus: undefined })).toBe(false)
    expect(isClientRecordClosed({ isSelf: false, hasProfile: false, relationStatus: undefined })).toBe(true)
    expect(isClientRecordClosed({ isSelf: true, hasProfile: true, relationStatus: null })).toBe(false)
  })

  it('recognizes the unique index violation', () => {
    expect(
      isDuplicateInviteError(new Error('Uniqueness violation. duplicate key value violates unique constraint "coach_clients_coach_email_live_uidx"')),
    ).toBe(true)
    expect(isDuplicateInviteError(new Error('network'))).toBe(false)
  })
})

describe('restoreInviteMessage (P1-14)', () => {
  it('confirme le renvoi', () => {
    expect(restoreInviteMessage('a@b.fr', { sent: true })).toEqual({
      variant: 'success',
      text: 'Invitation restaurée et renvoyée à a@b.fr.',
    })
  })
  it('invite à cliquer sur Renvoyer si l’email ne part pas (cooldown)', () => {
    const message = restoreInviteMessage('a@b.fr', { sent: false, error: 'Patientez' })
    expect(message.variant).toBe('error')
    expect(message.text).toContain('« Renvoyer »')
  })
})

describe('code d’invitation (P2-02)', () => {
  it('formate et parse le code', () => {
    expect(formatInviteCode('0a1b2c3d4e')).toBe('0A1B2-C3D4E')
    expect(formatInviteCode(null)).toBeNull()
    expect(parseInviteCodeInput('0a1b2-c3d4e')).toBe('0A1B2C3D4E')
    expect(parseInviteCodeInput('0A1B2')).toBeNull()
    expect(parseInviteCodeInput('ZZZZZZZZZZ')).toBeNull()
  })
})
