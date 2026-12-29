import { describe, expect, it } from 'vitest'

import { buildFriendInviteEmail } from './friend-invite-email'

const base = { senderName: 'Camille', to: 'a+b@free.fr', appOrigin: 'https://rcoach.fr' }

describe('buildFriendInviteEmail', () => {
  it('sans compte : lien d’inscription avec l’adresse invitée', () => {
    const mail = buildFriendInviteEmail({ ...base, hasAccount: false })
    expect(mail.subject).toBe('Camille vous invite sur RCoach')
    expect(mail.text).toContain('https://rcoach.fr/auth/register?email=a%2Bb%40free.fr')
  })

  it('avec compte : lien vers la demande dans « Mon cercle »', () => {
    const mail = buildFriendInviteEmail({ ...base, hasAccount: true })
    expect(mail.subject).toBe('Camille vous ajoute en ami sur RCoach')
    expect(mail.text).toContain('returnTo=%2Fapp%2Ffriends%3Ftab%3Dcercle')
    expect(mail.text).not.toContain('/auth/register')
  })

  it('échappe le nom et refuse les liens (relais de spam)', () => {
    expect(buildFriendInviteEmail({ ...base, senderName: '<b>Max</b>', hasAccount: false }).html).toContain(
      '&lt;b&gt;Max&lt;/b&gt;',
    )
    expect(buildFriendInviteEmail({ ...base, senderName: 'www.evil.example', hasAccount: false }).subject).toBe(
      'Un ami vous invite sur RCoach',
    )
  })
})
